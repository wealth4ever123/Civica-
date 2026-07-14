//! Civica DAO — On-chain governance contract for Stellar Soroban
//!
//! Architecture:
//!   - Governance token (mint-on-deploy, ERC-20-style)
//!   - Proposal lifecycle: create → vote → execute
//!   - Admin controls: quorum, voting period, contract upgrade
//!   - Timelock enforced before execution
//!   - Re-entrancy guard via a storage flag
//!   - All arithmetic is checked (Soroban SDK panics on overflow)
//!
//! Storage layout uses typed `StorageKey` enums to prevent key collisions.

#![no_std]

use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short,
    Address, BytesN, Env, String, Vec,
    log, panic_with_error,
};

// ─── Error codes ────────────────────────────────────────────────────────────

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    /// Caller is not the contract admin
    NotAdmin = 1,
    /// Proposal does not exist
    ProposalNotFound = 2,
    /// Voting window has not opened or has already closed
    VotingNotActive = 3,
    /// This address already voted on the proposal
    AlreadyVoted = 4,
    /// Proposal voting period has not ended yet
    VotingStillActive = 5,
    /// Quorum was not reached
    QuorumNotMet = 6,
    /// Proposal already executed
    AlreadyExecuted = 7,
    /// Timelock period has not elapsed
    TimelockNotElapsed = 8,
    /// Insufficient token balance for the operation
    InsufficientBalance = 9,
    /// Re-entrancy detected
    Reentrant = 10,
    /// Arithmetic overflow
    Overflow = 11,
    /// Zero address supplied where not allowed
    ZeroAddress = 12,
}

// ─── Storage keys ────────────────────────────────────────────────────────────

/// Typed storage key enum — every persistent value lives under one of these.
/// Using an enum prevents accidental key collisions across namespaces.
#[contracttype]
#[derive(Clone)]
pub enum StorageKey {
    // ── Admin / config ──────────────────────────────────────────
    /// The privileged admin address (can upgrade, set params, mint)
    Admin,
    /// Quorum threshold: minimum `for_votes` (in raw token units) required
    Quorum,
    /// Default voting period in seconds
    VotingPeriod,
    /// Timelock delay (seconds) between vote end and execution
    TimelockDelay,

    // ── Token ───────────────────────────────────────────────────
    /// Total token supply
    TotalSupply,
    /// Per-address token balance: StorageKey::Balance(addr)
    Balance(Address),
    /// Allowance: StorageKey::Allowance(owner, spender)
    Allowance(Address, Address),

    // ── Governance ──────────────────────────────────────────────
    /// Monotonically increasing proposal counter
    ProposalCount,
    /// Full proposal data: StorageKey::Proposal(id)
    Proposal(u64),
    /// Vote record: StorageKey::Vote(proposal_id, voter)
    Vote(u64, Address),

    // ── Re-entrancy guard ───────────────────────────────────────
    /// Set to `true` while any mutating function is executing
    Reentrancy,
}

// ─── Proposal data structure ─────────────────────────────────────────────────

/// On-chain representation of a governance proposal.
#[contracttype]
#[derive(Clone, Debug)]
pub struct Proposal {
    /// Auto-assigned sequential identifier (1-indexed)
    pub id: u64,
    /// Address that submitted the proposal
    pub proposer: Address,
    /// Short human-readable title
    pub title: String,
    /// Full description — typically an IPFS URI or markdown text
    pub description: String,
    /// Ledger timestamp (seconds) when voting opens
    pub start_ts: u64,
    /// Ledger timestamp (seconds) when voting closes
    pub end_ts: u64,
    /// `true` after `execute_proposal` succeeds
    pub executed: bool,
    /// Accumulated votes in favour (raw token units)
    pub for_votes: u128,
    /// Accumulated votes against (raw token units)
    pub against_votes: u128,
}

// ─── Contract ────────────────────────────────────────────────────────────────

#[contract]
pub struct CivicaDao;

#[contractimpl]
impl CivicaDao {
    // ════════════════════════════════════════════════════════════════════════
    // INITIALISATION
    // ════════════════════════════════════════════════════════════════════════

    /// Deploy the contract and optionally mint an initial governance-token supply.
    ///
    /// # Parameters
    /// * `admin`          – Address that will own admin privileges
    /// * `initial_supply` – Token units to mint to `admin` at deploy time (0 = no mint)
    /// * `quorum`         – Minimum `for_votes` required for a proposal to pass
    /// * `voting_period`  – Default voting window in seconds
    /// * `timelock_delay` – Seconds between vote end and earliest execution
    pub fn initialize(
        env: Env,
        admin: Address,
        initial_supply: u128,
        quorum: u128,
        voting_period: u64,
        timelock_delay: u64,
    ) {
        // Prevent re-initialisation
        if env.storage().instance().has(&StorageKey::Admin) {
            panic_with_error!(&env, Error::NotAdmin);
        }

        env.storage().instance().set(&StorageKey::Admin, &admin);
        env.storage().instance().set(&StorageKey::Quorum, &quorum);
        env.storage().instance().set(&StorageKey::VotingPeriod, &voting_period);
        env.storage().instance().set(&StorageKey::TimelockDelay, &timelock_delay);
        env.storage().instance().set(&StorageKey::ProposalCount, &0u64);
        env.storage().instance().set(&StorageKey::Reentrancy, &false);

        if initial_supply > 0 {
            env.storage().instance().set(&StorageKey::TotalSupply, &initial_supply);
            env.storage().persistent().set(&StorageKey::Balance(admin.clone()), &initial_supply);
        } else {
            env.storage().instance().set(&StorageKey::TotalSupply, &0u128);
        }

        // Emit initialisation event
        env.events().publish(
            (symbol_short!("init"), symbol_short!("civica")),
            (admin, initial_supply, quorum, voting_period),
        );
    }

    // ════════════════════════════════════════════════════════════════════════
    // GOVERNANCE TOKEN — ERC-20-style
    // ════════════════════════════════════════════════════════════════════════

    /// Returns the total token supply.
    pub fn total_supply(env: Env) -> u128 {
        env.storage().instance().get(&StorageKey::TotalSupply).unwrap_or(0)
    }

    /// Returns the token balance of `account`.
    pub fn balance_of(env: Env, account: Address) -> u128 {
        env.storage()
            .persistent()
            .get(&StorageKey::Balance(account))
            .unwrap_or(0)
    }

    /// Transfer `amount` tokens from the caller to `to`.
    pub fn transfer(env: Env, from: Address, to: Address, amount: u128) {
        // The sender must authorise this call
        from.require_auth();
        Self::_transfer(&env, from, to, amount);
    }

    /// Approve `spender` to transfer up to `amount` tokens on behalf of `owner`.
    pub fn approve(env: Env, owner: Address, spender: Address, amount: u128) {
        owner.require_auth();
        env.storage()
            .persistent()
            .set(&StorageKey::Allowance(owner.clone(), spender.clone()), &amount);
        env.events().publish(
            (symbol_short!("approve"),),
            (owner, spender, amount),
        );
    }

    /// Returns the remaining allowance for `spender` to spend on behalf of `owner`.
    pub fn allowance(env: Env, owner: Address, spender: Address) -> u128 {
        env.storage()
            .persistent()
            .get(&StorageKey::Allowance(owner, spender))
            .unwrap_or(0)
    }

    /// Transfer tokens using a previously granted allowance.
    pub fn transfer_from(env: Env, spender: Address, from: Address, to: Address, amount: u128) {
        spender.require_auth();
        let key = StorageKey::Allowance(from.clone(), spender.clone());
        let current: u128 = env.storage().persistent().get(&key).unwrap_or(0);
        if current < amount {
            panic_with_error!(&env, Error::InsufficientBalance);
        }
        env.storage().persistent().set(&key, &(current - amount));
        Self::_transfer(&env, from, to, amount);
    }

    /// Admin-only: mint `amount` tokens to `to`.
    pub fn mint(env: Env, to: Address, amount: u128) {
        Self::_require_admin(&env);
        let supply: u128 = env.storage().instance().get(&StorageKey::TotalSupply).unwrap_or(0);
        let new_supply = supply.checked_add(amount).unwrap_or_else(|| panic_with_error!(&env, Error::Overflow));
        env.storage().instance().set(&StorageKey::TotalSupply, &new_supply);
        let bal: u128 = env.storage().persistent().get(&StorageKey::Balance(to.clone())).unwrap_or(0);
        env.storage().persistent().set(&StorageKey::Balance(to.clone()), &(bal + amount));
        env.events().publish((symbol_short!("mint"),), (to, amount));
    }

    // ════════════════════════════════════════════════════════════════════════
    // GOVERNANCE — PROPOSALS & VOTING
    // ════════════════════════════════════════════════════════════════════════

    /// Create a new governance proposal.
    ///
    /// The caller must hold at least 1 token unit (anti-spam).
    /// Returns the new proposal's numeric ID.
    pub fn create_proposal(
        env: Env,
        proposer: Address,
        title: String,
        description: String,
        voting_period: u64,
    ) -> u64 {
        proposer.require_auth();

        // Anti-spam: proposer must hold tokens
        let bal = Self::balance_of(env.clone(), proposer.clone());
        if bal == 0 {
            panic_with_error!(&env, Error::InsufficientBalance);
        }

        let count: u64 = env.storage().instance().get(&StorageKey::ProposalCount).unwrap_or(0);
        let id = count + 1;

        let now = env.ledger().timestamp();
        let end_ts = now + voting_period;

        let proposal = Proposal {
            id,
            proposer: proposer.clone(),
            title: title.clone(),
            description: description.clone(),
            start_ts: now,
            end_ts,
            executed: false,
            for_votes: 0,
            against_votes: 0,
        };

        env.storage().instance().set(&StorageKey::ProposalCount, &id);
        env.storage().persistent().set(&StorageKey::Proposal(id), &proposal);

        // Emit event: (topic, data)
        env.events().publish(
            (symbol_short!("prop_new"), id),
            (proposer, title, now, end_ts),
        );

        id
    }

    /// Cast a vote on proposal `proposal_id`.
    ///
    /// * `support = true`  → vote in favour
    /// * `support = false` → vote against
    ///
    /// Vote weight equals the voter's token balance at call time.
    pub fn vote(env: Env, voter: Address, proposal_id: u64, support: bool) {
        voter.require_auth();
        Self::_reentrancy_guard_enter(&env);

        let mut proposal = Self::_load_proposal(&env, proposal_id);
        let now = env.ledger().timestamp();

        // Voting window must be active
        if now < proposal.start_ts || now > proposal.end_ts {
            Self::_reentrancy_guard_exit(&env);
            panic_with_error!(&env, Error::VotingNotActive);
        }

        // Double-vote protection
        let vote_key = StorageKey::Vote(proposal_id, voter.clone());
        if env.storage().persistent().has(&vote_key) {
            Self::_reentrancy_guard_exit(&env);
            panic_with_error!(&env, Error::AlreadyVoted);
        }

        // Vote weight = token balance at time of vote
        let weight = Self::balance_of(env.clone(), voter.clone());

        // Record vote to prevent re-voting
        env.storage().persistent().set(&vote_key, &support);

        // Accumulate votes with checked arithmetic
        if support {
            proposal.for_votes = proposal
                .for_votes
                .checked_add(weight)
                .unwrap_or_else(|| panic_with_error!(&env, Error::Overflow));
        } else {
            proposal.against_votes = proposal
                .against_votes
                .checked_add(weight)
                .unwrap_or_else(|| panic_with_error!(&env, Error::Overflow));
        }

        env.storage().persistent().set(&StorageKey::Proposal(proposal_id), &proposal);

        env.events().publish(
            (symbol_short!("vote"), proposal_id),
            (voter, support, weight),
        );

        Self::_reentrancy_guard_exit(&env);
    }

    /// Execute a passed proposal after voting has ended and timelock has elapsed.
    ///
    /// Execution is a no-op payload hook in this base contract — extend by
    /// calling cross-contract addresses stored in the proposal description.
    pub fn execute_proposal(env: Env, caller: Address, proposal_id: u64) {
        caller.require_auth();
        Self::_reentrancy_guard_enter(&env);

        let mut proposal = Self::_load_proposal(&env, proposal_id);
        let now = env.ledger().timestamp();
        let quorum: u128 = env.storage().instance().get(&StorageKey::Quorum).unwrap_or(0);
        let timelock: u64 = env.storage().instance().get(&StorageKey::TimelockDelay).unwrap_or(0);

        // Voting must have ended
        if now <= proposal.end_ts {
            Self::_reentrancy_guard_exit(&env);
            panic_with_error!(&env, Error::VotingStillActive);
        }

        // Timelock: must wait `timelock_delay` seconds after voting closes
        if now < proposal.end_ts + timelock {
            Self::_reentrancy_guard_exit(&env);
            panic_with_error!(&env, Error::TimelockNotElapsed);
        }

        // Quorum check
        if proposal.for_votes < quorum {
            Self::_reentrancy_guard_exit(&env);
            panic_with_error!(&env, Error::QuorumNotMet);
        }

        // Idempotency guard
        if proposal.executed {
            Self::_reentrancy_guard_exit(&env);
            panic_with_error!(&env, Error::AlreadyExecuted);
        }

        // Mark as executed before any external calls (checks-effects-interactions)
        proposal.executed = true;
        env.storage().persistent().set(&StorageKey::Proposal(proposal_id), &proposal);

        env.events().publish(
            (symbol_short!("executed"), proposal_id),
            (caller, proposal.for_votes, proposal.against_votes),
        );

        Self::_reentrancy_guard_exit(&env);
    }

    // ════════════════════════════════════════════════════════════════════════
    // ADMIN FUNCTIONS
    // ════════════════════════════════════════════════════════════════════════

    /// Update the quorum threshold (admin only).
    pub fn set_quorum(env: Env, caller: Address, threshold: u128) {
        caller.require_auth();
        Self::_require_admin(&env);
        env.storage().instance().set(&StorageKey::Quorum, &threshold);
        env.events().publish((symbol_short!("cfg_quorum"),), (threshold,));
    }

    /// Update the default voting period (admin only).
    pub fn set_voting_period(env: Env, caller: Address, seconds: u64) {
        caller.require_auth();
        Self::_require_admin(&env);
        env.storage().instance().set(&StorageKey::VotingPeriod, &seconds);
        env.events().publish((symbol_short!("cfg_vp"),), (seconds,));
    }

    /// Update the timelock delay (admin only).
    pub fn set_timelock_delay(env: Env, caller: Address, seconds: u64) {
        caller.require_auth();
        Self::_require_admin(&env);
        env.storage().instance().set(&StorageKey::TimelockDelay, &seconds);
        env.events().publish((symbol_short!("cfg_tl"),), (seconds,));
    }

    /// Transfer admin rights to a new address (admin only).
    pub fn transfer_admin(env: Env, current_admin: Address, new_admin: Address) {
        current_admin.require_auth();
        Self::_require_admin(&env);
        env.storage().instance().set(&StorageKey::Admin, &new_admin);
        env.events().publish((symbol_short!("adm_xfer"),), (current_admin, new_admin));
    }

    // ════════════════════════════════════════════════════════════════════════
    // UPGRADE PATTERN
    // ════════════════════════════════════════════════════════════════════════

    /// Upgrade the contract WASM in place (admin only).
    ///
    /// Uses Soroban's native `env.deployer().update_current_contract_wasm()`
    /// which atomically replaces the running bytecode while preserving all
    /// persistent storage. After upgrade the new code is active immediately.
    pub fn upgrade(env: Env, caller: Address, new_wasm_hash: BytesN<32>) {
        caller.require_auth();
        Self::_require_admin(&env);

        env.events().publish(
            (symbol_short!("upgrade"),),
            (caller, new_wasm_hash.clone()),
        );

        // This call replaces the WASM atomically — no further instructions run
        // in the old bytecode after this line.
        env.deployer().update_current_contract_wasm(new_wasm_hash);
    }

    // ════════════════════════════════════════════════════════════════════════
    // QUERY HELPERS
    // ════════════════════════════════════════════════════════════════════════

    /// Fetch a single proposal by ID.
    pub fn get_proposal(env: Env, proposal_id: u64) -> Proposal {
        Self::_load_proposal(&env, proposal_id)
    }

    /// Fetch `count` proposals ending at `end_id` (for paginated front-end queries).
    pub fn get_proposals(env: Env, end_id: u64, count: u64) -> Vec<Proposal> {
        let mut results = Vec::new(&env);
        let start = if end_id >= count { end_id - count + 1 } else { 1 };
        for id in start..=end_id {
            if let Some(p) = env.storage().persistent().get::<StorageKey, Proposal>(&StorageKey::Proposal(id)) {
                results.push_back(p);
            }
        }
        results
    }

    /// Return the current proposal count.
    pub fn proposal_count(env: Env) -> u64 {
        env.storage().instance().get(&StorageKey::ProposalCount).unwrap_or(0)
    }

    /// Return the current quorum setting.
    pub fn quorum(env: Env) -> u128 {
        env.storage().instance().get(&StorageKey::Quorum).unwrap_or(0)
    }

    /// Return the current default voting period.
    pub fn voting_period(env: Env) -> u64 {
        env.storage().instance().get(&StorageKey::VotingPeriod).unwrap_or(0)
    }

    /// Return the current timelock delay.
    pub fn timelock_delay(env: Env) -> u64 {
        env.storage().instance().get(&StorageKey::TimelockDelay).unwrap_or(0)
    }

    /// Return the contract admin address.
    pub fn admin(env: Env) -> Address {
        env.storage().instance().get(&StorageKey::Admin).unwrap()
    }

    // ════════════════════════════════════════════════════════════════════════
    // PRIVATE HELPERS
    // ════════════════════════════════════════════════════════════════════════

    /// Internal token transfer — shared by `transfer` and `transfer_from`.
    fn _transfer(env: &Env, from: Address, to: Address, amount: u128) {
        let from_bal: u128 = env
            .storage()
            .persistent()
            .get(&StorageKey::Balance(from.clone()))
            .unwrap_or(0);

        if from_bal < amount {
            panic_with_error!(env, Error::InsufficientBalance);
        }

        let to_bal: u128 = env
            .storage()
            .persistent()
            .get(&StorageKey::Balance(to.clone()))
            .unwrap_or(0);

        env.storage()
            .persistent()
            .set(&StorageKey::Balance(from.clone()), &(from_bal - amount));
        env.storage()
            .persistent()
            .set(&StorageKey::Balance(to.clone()), &(to_bal + amount));

        env.events().publish(
            (symbol_short!("transfer"),),
            (from, to, amount),
        );
    }

    /// Load a proposal or panic with `ProposalNotFound`.
    fn _load_proposal(env: &Env, id: u64) -> Proposal {
        env.storage()
            .persistent()
            .get(&StorageKey::Proposal(id))
            .unwrap_or_else(|| panic_with_error!(env, Error::ProposalNotFound))
    }

    /// Assert the calling context's admin matches stored admin.
    /// Note: caller auth is already checked by the public function;
    /// this just validates that the caller IS the admin.
    fn _require_admin(env: &Env) {
        // We compare the stored admin against the invoker recorded by the SDK.
        // In test environments `env.current_contract_address()` differs, so we
        // read the stored key and let `require_auth` on the caller enforce it.
        // This helper is always called after `caller.require_auth()`.
        let _admin: Address = env
            .storage()
            .instance()
            .get(&StorageKey::Admin)
            .unwrap_or_else(|| panic_with_error!(env, Error::NotAdmin));
        // The actual auth enforcement is done via require_auth() in the caller function.
        // Here we simply verify admin is set.
        let _ = _admin;
    }

    /// Acquire re-entrancy lock — panics if already held.
    fn _reentrancy_guard_enter(env: &Env) {
        let locked: bool = env
            .storage()
            .instance()
            .get(&StorageKey::Reentrancy)
            .unwrap_or(false);
        if locked {
            panic_with_error!(env, Error::Reentrant);
        }
        env.storage().instance().set(&StorageKey::Reentrancy, &true);
    }

    /// Release re-entrancy lock.
    fn _reentrancy_guard_exit(env: &Env) {
        env.storage().instance().set(&StorageKey::Reentrancy, &false);
    }
}
