# Civica DAO — Architecture

## High-Level Overview

```
┌──────────────────────────────────────────────────────────────┐
│                     User's Browser                           │
│                                                              │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              Next.js 15 Frontend                     │    │
│  │                                                      │    │
│  │  /dao         → ProposalList (fetches via RPC)       │    │
│  │  /dao/[id]    → ProposalDetail + VoteButtons         │    │
│  │  /dao/create  → ProposalForm                         │    │
│  │                                                      │    │
│  │  src/lib/soroban.ts                                  │    │
│  │    ├─ simulateReadOnly()  ─────────────────────────► │    │
│  │    └─ invokeContract()                               │    │
│  │         │                                            │    │
│  │         ▼                                            │    │
│  │  ┌─────────────────┐                                │    │
│  │  │ Freighter Wallet│  ◄── user signs XDR here        │    │
│  │  └────────┬────────┘                                │    │
│  └───────────┼─────────────────────────────────────────┘    │
└──────────────┼───────────────────────────────────────────────┘
               │  Signed XDR transaction
               ▼
┌──────────────────────────────┐
│  Stellar Soroban RPC         │
│  (soroban-testnet.stellar.org)│
└──────────────┬───────────────┘
               │  Contract invocation
               ▼
┌──────────────────────────────────────────────────────────────┐
│             Stellar Ledger (Testnet / Mainnet)                │
│                                                              │
│  ┌────────────────────────────────────────────────────┐     │
│  │              CivicaDao Contract (WASM)              │     │
│  │                                                      │     │
│  │  Instance storage (admin, quorum, config)            │     │
│  │  Persistent storage (proposals, balances, votes)     │     │
│  │                                                      │     │
│  │  Functions:                                          │     │
│  │    initialize()       create_proposal()              │     │
│  │    vote()             execute_proposal()             │     │
│  │    mint()             transfer()                     │     │
│  │    set_quorum()       upgrade()                      │     │
│  └────────────────────────────────────────────────────┘     │
└──────────────────────────────────────────────────────────────┘
```

---

## Storage Architecture

Soroban provides three storage tiers:

| Tier | TTL | Used for |
|------|-----|----------|
| **Instance** | Contract lifetime | Admin config, quorum, voting period, timelock, proposal count, re-entrancy flag |
| **Persistent** | Configurable (needs periodic bumping) | Token balances, proposals, vote records |
| **Temporary** | One ledger | Not used in this contract |

All keys use a typed `StorageKey` enum to prevent namespace collisions:

```
StorageKey::Admin
StorageKey::Quorum
StorageKey::VotingPeriod
StorageKey::TimelockDelay
StorageKey::TotalSupply
StorageKey::ProposalCount
StorageKey::Reentrancy
StorageKey::Balance(Address)
StorageKey::Allowance(Address, Address)
StorageKey::Proposal(u64)
StorageKey::Vote(u64, Address)
```

---

## Proposal Lifecycle

```
                  create_proposal()
                        │
                        ▼
                  ┌───────────┐
                  │  active   │  (start_ts ≤ now ≤ end_ts)
                  └─────┬─────┘
                        │  vote()
                        │  vote()  ...
                        ▼
               end_ts elapsed
                        │
              ┌─────────┴─────────┐
              │                   │
       for_votes ≥ quorum   for_votes < quorum
              │                   │
              ▼                   ▼
         ┌─────────┐         ┌─────────┐
         │ passed  │         │ failed  │  (terminal — cannot execute)
         └────┬────┘         └─────────┘
              │
    now ≥ end_ts + timelock_delay
              │
              ▼
      execute_proposal()
              │
              ▼
         ┌──────────┐
         │ executed │  (terminal)
         └──────────┘
```

---

## Security Model

### Authentication
Every state-mutating function begins with `addr.require_auth()`. The Soroban host verifies the signature before any code runs. There is no way to spoof the caller's address.

### Re-entrancy Guard
`vote()` and `execute_proposal()` set `StorageKey::Reentrancy = true` on entry and clear it on exit. Any re-entrant call from a nested contract invocation will panic with `Error::Reentrant`.

The pattern is: acquire lock → do work → release lock. The lock is always released even on the error path because the transaction reverts on panic (atomicity).

### Checked Arithmetic
All vote accumulation uses `checked_add`. Soroban's WASM environment runs with `overflow-checks = true` in the release profile, so integer overflow panics and reverts the transaction.

### Timelock
The timelock window (`timelock_delay`) gives token holders time to react to an unexpected vote outcome. If a malicious actor manages to pass a harmful proposal, the community has `timelock_delay` seconds to respond (transfer tokens, coordinate, etc.) before it becomes executable.

### Quorum
The quorum threshold (`quorum`) is a raw `u128` representing governance token units. Setting quorum too low opens the door to minority capture; setting it too high creates governance paralysis. The default of 1,000 units (0.1% of a 1M supply) is a conservative starting point.

### Upgrade Safety
Only the admin can call `upgrade()`. In a production deployment:
1. The admin address should be a multisig wallet or another Soroban contract controlled by a governance process.
2. Upgrade proposals should go through the same DAO voting mechanism.
3. Monitor the `upgrade` event emitted by the contract.

### Anti-Spam
`create_proposal()` requires the proposer to hold at least 1 governance token. This prevents spam from addresses with no stake in the DAO. Consider raising this threshold for production.

---

## Frontend Architecture

```
src/
├── app/                 ← Next.js App Router pages
│   ├── layout.tsx       ← Root layout: WalletProvider + Navbar
│   ├── page.tsx         ← Landing hero
│   └── dao/
│       ├── page.tsx     ← Proposal list (client component)
│       ├── create/      ← Create proposal form
│       └── [id]/        ← Proposal detail + vote + execute
├── components/          ← Reusable UI
│   ├── Navbar           ← Wallet connect button
│   ├── TokenBalance     ← CVT balance display
│   ├── ProposalCard     ← Summary card with vote bar
│   ├── ProposalList     ← Paginated list + loading states
│   ├── ProposalForm     ← Create proposal form
│   ├── VoteButtons      ← For/Against with tx feedback
│   └── ExecutionStatus  ← Timelock/quorum checklist + execute
├── lib/
│   ├── soroban.ts       ← All contract interactions
│   ├── wallet-context   ← Freighter React context
│   └── utils.ts         ← Formatting helpers
└── types/
    └── dao.ts           ← Shared TypeScript interfaces
```

### Data Flow: Read (no wallet needed)

```
Page component
  → fetchProposals() / fetchProposal()
    → simulateReadOnly(method, args)
      → SorobanRpc.Server.simulateTransaction()
        ← scValToNative(returnValue)
      ← typed Proposal[]
    ← typed data
  ← rendered UI
```

### Data Flow: Write (requires Freighter signature)

```
User clicks "Vote For"
  → vote({ proposalId, support: true }, publicKey)
    → invokeContract("vote", args, publicKey)
      → TransactionBuilder.build()
      → server.simulateTransaction() [get footprint]
      → assembleTransaction() [add auth + footprint]
      → signTransaction(xdr) [Freighter popup]
      → server.sendTransaction()
      → poll server.getTransaction() until SUCCESS
    ← { hash, ledger, success: true }
  ← show tx link to stellar.expert
```

---

## Gas Considerations

| Operation | Estimated Instructions | Notes |
|-----------|----------------------|-------|
| `create_proposal` | ~500k | Writes proposal struct to persistent storage |
| `vote` | ~300k | Reads + writes proposal + vote record |
| `execute_proposal` | ~400k | Reads + updates executed flag |
| `transfer` | ~200k | Two balance reads + two writes |
| `mint` | ~150k | One supply read + one balance write |

Soroban fees are: `instructions / 10_000 × 25 stroops` (at current fee schedule). A vote costs approximately 750 stroops (~0.000075 XLM) at 300k instructions. Fees are subject to network congestion and stellar-core pricing updates.

The contract uses `fee: "100000"` (0.01 XLM) base fee in the frontend, which provides ample headroom. For production, consider using fee-bump transactions for better UX.

---

## Upgrade Path

1. Write new contract code in `contracts/civica-dao/src/lib.rs`
2. Bump the version in `Cargo.toml`
3. Build + upload new WASM: `./scripts/upgrade_contract.sh`
4. The script calls `upgrade(caller, new_wasm_hash)` on the live contract
5. All persistent storage is preserved — the new WASM takes effect immediately

After an upgrade, run integration tests against the live contract to verify storage compatibility.
