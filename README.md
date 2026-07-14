# Civica DAO

> On-chain token-based governance built on **Stellar Soroban**.  
> Create proposals, vote with governance tokens, and execute decisions transparently.

[![CI](https://github.com/your-org/civica/actions/workflows/ci.yml/badge.svg)](https://github.com/your-org/civica/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](LICENSE)

---

## Overview

Civica DAO is a production-ready governance system deployed as a Soroban smart contract on the Stellar blockchain. It ships with:

- **Governance token** (CVT) — ERC-20-style with mint, transfer, approve, and allowance
- **Proposal lifecycle** — create → vote → timelock → execute
- **Admin controls** — quorum threshold, voting period, timelock delay, and in-place WASM upgrade
- **Next.js 15 frontend** — glass-morphic UI with Freighter wallet integration
- **GitHub Actions CI** — lint, test, build, and optional testnet deployment

---

## Repository Structure

```
Civica-/
├── contracts/
│   └── civica-dao/
│       ├── Cargo.toml
│       ├── src/
│       │   └── lib.rs          ← Soroban smart contract
│       └── tests/
│           └── tests.rs        ← Unit + integration tests
├── frontend/
│   ├── package.json
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx        ← Landing page
│   │   │   └── dao/
│   │   │       ├── page.tsx    ← Proposal list
│   │   │       ├── create/page.tsx
│   │   │       └── [id]/page.tsx
│   │   ├── components/
│   │   │   ├── Navbar.tsx
│   │   │   ├── TokenBalance.tsx
│   │   │   ├── ProposalCard.tsx
│   │   │   ├── ProposalList.tsx
│   │   │   ├── ProposalForm.tsx
│   │   │   ├── VoteButtons.tsx
│   │   │   └── ExecutionStatus.tsx
│   │   ├── lib/
│   │   │   ├── soroban.ts      ← Contract API wrapper
│   │   │   ├── wallet-context.tsx
│   │   │   └── utils.ts
│   │   └── types/
│   │       └── dao.ts          ← All TypeScript types
├── scripts/
│   ├── deploy_testnet.sh       ← Build + deploy to testnet
│   └── upgrade_contract.sh     ← Upgrade deployed contract
├── docs/
│   ├── architecture.md
│   └── api_reference.md
├── .github/
│   └── workflows/
│       └── ci.yml
└── Cargo.toml                  ← Workspace manifest
```

---

## Quick Start

### Prerequisites

| Tool | Version | Install |
|------|---------|---------|
| Rust | stable + `wasm32-unknown-unknown` | `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \| sh` |
| soroban-cli | ≥ 20.x | `cargo install --locked soroban-cli` |
| Node.js | ≥ 20 | [nodejs.org](https://nodejs.org) |
| Freighter | browser extension | [freighter.app](https://freighter.app) |

### 1. Clone & install

```bash
git clone https://github.com/your-org/civica.git
cd civica
```

### 2. Run contract tests

```bash
cargo test --package civica-dao --features testutils
```

### 3. Deploy to testnet

```bash
cp .env.example .env          # fill in ADMIN_SECRET (or leave blank for auto-gen)
chmod +x scripts/deploy_testnet.sh
./scripts/deploy_testnet.sh
```

This will:
1. Build the WASM with `cargo build --release --target wasm32-unknown-unknown`
2. Fund the admin account via Friendbot
3. Upload the WASM and deploy the contract
4. Initialise with your configured token supply and governance parameters
5. Write `scripts/deployment.env` with the contract ID

### 4. Start the frontend

```bash
cd frontend
cp .env.local.example .env.local
# Edit .env.local — paste CONTRACT_ID from scripts/deployment.env
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Environment Variables

### Deployment (`.env` in root)

| Variable | Default | Description |
|----------|---------|-------------|
| `ADMIN_SECRET` | *(auto-generated)* | Stellar secret key for admin account |
| `INITIAL_SUPPLY` | `1000000` | Governance tokens minted to admin at deploy |
| `QUORUM` | `1000` | Minimum `for_votes` (raw units) to pass a proposal |
| `VOTING_PERIOD` | `86400` | Voting window in seconds (1 day) |
| `TIMELOCK_DELAY` | `3600` | Seconds between vote end and execution (1 hour) |
| `NETWORK` | `testnet` | `testnet` or `mainnet` |

### Frontend (`frontend/.env.local`)

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_CONTRACT_ID` | Deployed Soroban contract address |
| `NEXT_PUBLIC_NETWORK` | `testnet` \| `mainnet` \| `futurenet` |
| `NEXT_PUBLIC_RPC_URL` | Optional RPC override |

---

## Contract Functions

| Function | Caller | Description |
|----------|--------|-------------|
| `initialize` | deployer | Deploy with admin, supply, quorum, vp, timelock |
| `create_proposal` | token holder | Create a new proposal |
| `vote` | token holder | Cast for/against vote |
| `execute_proposal` | anyone | Execute passed + unlocked proposal |
| `set_quorum` | admin | Update quorum threshold |
| `set_voting_period` | admin | Update default voting period |
| `set_timelock_delay` | admin | Update timelock delay |
| `transfer_admin` | admin | Transfer admin to new address |
| `upgrade` | admin | Upgrade contract WASM in-place |
| `balance_of` | anyone | Query token balance |
| `transfer` | token owner | Transfer tokens |
| `mint` | admin | Mint new tokens |

Full parameter and return-type documentation: [docs/api_reference.md](docs/api_reference.md)

---

## Security Notes

- **Quorum**: Proposals that don't reach the `for_votes` threshold cannot be executed, preventing minority capture.
- **Timelock**: Mandatory delay between vote end and execution gives the community time to respond to unexpected outcomes.
- **Upgrade path**: Only the admin key can upgrade the contract. In production, the admin should be a multisig or a separate governance contract.
- **Re-entrancy guard**: A storage flag prevents recursive calls during `vote` and `execute_proposal`.
- **Checked arithmetic**: Soroban SDK panics on overflow; all vote accumulation uses `checked_add`.
- **Auth**: Every state-mutating function calls `addr.require_auth()` — Soroban enforces this on-chain.

See [docs/architecture.md](docs/architecture.md) for a full threat model and design rationale.

---

## Contributing

1. Fork the repository and create a feature branch.
2. `cargo fmt && cargo clippy` before committing.
3. All PRs must pass CI (`contract` + `frontend` jobs).
4. Open a PR against `main`.

---

## License

MIT © Civica DAO contributors
