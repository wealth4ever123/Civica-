# Civica DAO — API Reference

All contract functions are invoked via Soroban RPC.  
The TypeScript wrappers in `frontend/src/lib/soroban.ts` match these signatures.

---

## Initialisation

### `initialize`

Deploy and configure the DAO. Can only be called once.

| Parameter | Type | Description |
|-----------|------|-------------|
| `admin` | `Address` | Admin account address |
| `initial_supply` | `u128` | Governance tokens minted to admin (0 = no mint) |
| `quorum` | `u128` | Minimum `for_votes` required to pass a proposal |
| `voting_period` | `u64` | Default voting window in seconds |
| `timelock_delay` | `u64` | Seconds between vote end and earliest execution |

Returns: `()`

Emits: `("init", "civica")` → `(admin, initial_supply, quorum, voting_period)`

---

## Governance Token

### `total_supply`

Returns the current total token supply.

Returns: `u128`

---

### `balance_of`

| Parameter | Type | Description |
|-----------|------|-------------|
| `account` | `Address` | Address to query |

Returns: `u128` — token balance of `account`

---

### `transfer`

Transfer tokens from one address to another. Requires auth from `from`.

| Parameter | Type | Description |
|-----------|------|-------------|
| `from` | `Address` | Sender (must authorise) |
| `to` | `Address` | Recipient |
| `amount` | `u128` | Tokens to transfer |

Returns: `()`

Emits: `("transfer",)` → `(from, to, amount)`

Error codes: `InsufficientBalance`

---

### `approve`

Approve `spender` to transfer up to `amount` tokens on behalf of `owner`.

| Parameter | Type | Description |
|-----------|------|-------------|
| `owner` | `Address` | Token owner (must authorise) |
| `spender` | `Address` | Approved spender |
| `amount` | `u128` | Allowance amount |

Returns: `()`

Emits: `("approve",)` → `(owner, spender, amount)`

---

### `allowance`

| Parameter | Type | Description |
|-----------|------|-------------|
| `owner` | `Address` | Token owner |
| `spender` | `Address` | Approved spender |

Returns: `u128` — remaining allowance

---

### `transfer_from`

Transfer using a previously granted allowance. Requires auth from `spender`.

| Parameter | Type | Description |
|-----------|------|-------------|
| `spender` | `Address` | Approved spender (must authorise) |
| `from` | `Address` | Token owner |
| `to` | `Address` | Recipient |
| `amount` | `u128` | Tokens to transfer |

Returns: `()`

Error codes: `InsufficientBalance`

---

### `mint`

Admin-only: mint new tokens.

| Parameter | Type | Description |
|-----------|------|-------------|
| `to` | `Address` | Recipient of new tokens |
| `amount` | `u128` | Tokens to mint |

Returns: `()`

Emits: `("mint",)` → `(to, amount)`

Error codes: `NotAdmin`, `Overflow`

---

## Governance

### `create_proposal`

Create a new governance proposal. Requires the proposer to hold ≥ 1 token.

| Parameter | Type | Description |
|-----------|------|-------------|
| `proposer` | `Address` | Proposal author (must authorise) |
| `title` | `String` | Short title (max 120 chars recommended) |
| `description` | `String` | Full description or IPFS URI |
| `voting_period` | `u64` | Voting window in seconds |

Returns: `u64` — the new proposal ID (sequential, 1-indexed)

Emits: `("prop_new", id)` → `(proposer, title, start_ts, end_ts)`

Error codes: `InsufficientBalance`

---

### `vote`

Cast a vote on an active proposal.

| Parameter | Type | Description |
|-----------|------|-------------|
| `voter` | `Address` | Voter address (must authorise) |
| `proposal_id` | `u64` | Target proposal ID |
| `support` | `bool` | `true` = for, `false` = against |

Returns: `()`

Vote weight = `balance_of(voter)` at the time of the call.

Emits: `("vote", proposal_id)` → `(voter, support, weight)`

Error codes: `ProposalNotFound`, `VotingNotActive`, `AlreadyVoted`, `Reentrant`, `Overflow`

---

### `execute_proposal`

Execute a passed proposal after voting has ended and timelock has elapsed.

| Parameter | Type | Description |
|-----------|------|-------------|
| `caller` | `Address` | Any address that pays the fee (must authorise) |
| `proposal_id` | `u64` | Proposal to execute |

Preconditions:
- `now > proposal.end_ts`
- `now >= proposal.end_ts + timelock_delay`
- `proposal.for_votes >= quorum`
- `!proposal.executed`

Returns: `()`

Emits: `("executed", proposal_id)` → `(caller, for_votes, against_votes)`

Error codes: `ProposalNotFound`, `VotingStillActive`, `TimelockNotElapsed`, `QuorumNotMet`, `AlreadyExecuted`, `Reentrant`

---

## Query Functions

### `get_proposal`

| Parameter | Type | Description |
|-----------|------|-------------|
| `proposal_id` | `u64` | Proposal ID |

Returns: `Proposal` struct (see below)

Error codes: `ProposalNotFound`

---

### `get_proposals`

Paginated fetch of proposals.

| Parameter | Type | Description |
|-----------|------|-------------|
| `end_id` | `u64` | Last proposal ID to include |
| `count` | `u64` | Number of proposals to return |

Returns: `Vec<Proposal>`

---

### `proposal_count`

Returns: `u64` — total number of proposals ever created

---

### `quorum`

Returns: `u128` — current quorum setting

---

### `voting_period`

Returns: `u64` — current default voting period (seconds)

---

### `timelock_delay`

Returns: `u64` — current timelock delay (seconds)

---

### `admin`

Returns: `Address` — current admin address

---

## Admin Functions

### `set_quorum`

| Parameter | Type | Description |
|-----------|------|-------------|
| `caller` | `Address` | Must be admin |
| `threshold` | `u128` | New quorum value |

Returns: `()`

Emits: `("cfg_quorum",)` → `(threshold,)`

---

### `set_voting_period`

| Parameter | Type | Description |
|-----------|------|-------------|
| `caller` | `Address` | Must be admin |
| `seconds` | `u64` | New default voting period |

Returns: `()`

Emits: `("cfg_vp",)` → `(seconds,)`

---

### `set_timelock_delay`

| Parameter | Type | Description |
|-----------|------|-------------|
| `caller` | `Address` | Must be admin |
| `seconds` | `u64` | New timelock delay |

Returns: `()`

Emits: `("cfg_tl",)` → `(seconds,)`

---

### `transfer_admin`

| Parameter | Type | Description |
|-----------|------|-------------|
| `current_admin` | `Address` | Current admin (must authorise) |
| `new_admin` | `Address` | New admin address |

Returns: `()`

Emits: `("adm_xfer",)` → `(current_admin, new_admin)`

---

### `upgrade`

Replace the contract WASM in-place. All storage is preserved.

| Parameter | Type | Description |
|-----------|------|-------------|
| `caller` | `Address` | Must be admin |
| `new_wasm_hash` | `BytesN<32>` | Hash of the new WASM (already uploaded) |

Returns: `()` (new bytecode runs from the next instruction)

Emits: `("upgrade",)` → `(caller, new_wasm_hash)`

---

## Data Types

### `Proposal`

```rust
pub struct Proposal {
    pub id: u64,
    pub proposer: Address,
    pub title: String,
    pub description: String,
    pub start_ts: u64,      // unix timestamp (seconds)
    pub end_ts: u64,        // unix timestamp (seconds)
    pub executed: bool,
    pub for_votes: u128,    // raw token units
    pub against_votes: u128,
}
```

TypeScript equivalent (in `src/types/dao.ts`):

```typescript
interface Proposal {
  id: bigint;
  proposer: string;
  title: string;
  description: string;
  startTs: bigint;
  endTs: bigint;
  executed: boolean;
  forVotes: bigint;
  againstVotes: bigint;
  status?: ProposalStatus;  // derived client-side
}
```

---

## Error Codes

| Code | Value | Meaning |
|------|-------|---------|
| `NotAdmin` | 1 | Caller is not the contract admin |
| `ProposalNotFound` | 2 | Proposal with the given ID does not exist |
| `VotingNotActive` | 3 | Voting window has not opened or has closed |
| `AlreadyVoted` | 4 | This address already voted on the proposal |
| `VotingStillActive` | 5 | Voting period has not ended yet |
| `QuorumNotMet` | 6 | `for_votes` < `quorum` threshold |
| `AlreadyExecuted` | 7 | Proposal has already been executed |
| `TimelockNotElapsed` | 8 | Timelock delay has not passed |
| `InsufficientBalance` | 9 | Token balance too low for the operation |
| `Reentrant` | 10 | Re-entrancy detected |
| `Overflow` | 11 | Arithmetic overflow |
| `ZeroAddress` | 12 | Zero address supplied where not allowed |

---

## TypeScript API (`src/lib/soroban.ts`)

```typescript
// Create a proposal
createProposal(params: CreateProposalParams, signerPublicKey: string): Promise<CreateProposalResult>

// Cast a vote
vote(params: VoteParams, signerPublicKey: string): Promise<TxResult>

// Execute a passed proposal
execute(params: ExecuteParams, signerPublicKey: string): Promise<TxResult>

// Fetch paginated proposals
fetchProposals(params?: FetchProposalsParams): Promise<Proposal[]>

// Fetch a single proposal
fetchProposal(id: bigint): Promise<Proposal | null>

// Fetch token balance
fetchBalance(address: string): Promise<TokenBalance>

// Fetch full DAO config
fetchDaoConfig(): Promise<DaoConfig | null>

// Check wallet connection
checkWalletConnection(): Promise<{ connected: boolean; publicKey: string | null }>

// Explorer URLs
explorerTxUrl(hash: string): string
explorerAccountUrl(address: string): string
```
