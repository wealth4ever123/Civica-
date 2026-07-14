// src/types/dao.ts
// Full TypeScript typings for all Civica DAO contract interactions

// ─── Proposal ────────────────────────────────────────────────────────────────

/** On-chain status derived from timestamps and executed flag */
export type ProposalStatus =
  | "active"     // voting window open
  | "passed"     // ended, quorum met, not yet executed
  | "failed"     // ended, quorum not met
  | "executed"   // execute_proposal called
  | "pending";   // timelock elapsed but not executed yet

export interface Proposal {
  id: bigint;
  proposer: string;          // Stellar public key (G...)
  title: string;
  description: string;       // IPFS URI or markdown
  startTs: bigint;           // unix timestamp seconds
  endTs: bigint;             // unix timestamp seconds
  executed: boolean;
  forVotes: bigint;          // raw token units
  againstVotes: bigint;      // raw token units
  /** Derived client-side */
  status?: ProposalStatus;
}

// ─── Token ────────────────────────────────────────────────────────────────────

export interface TokenBalance {
  address: string;
  balance: bigint;
  /** Formatted display string, e.g. "1,000.00" */
  formatted: string;
}

// ─── Contract config ──────────────────────────────────────────────────────────

export interface DaoConfig {
  admin: string;
  quorum: bigint;
  votingPeriod: bigint;  // seconds
  timelockDelay: bigint; // seconds
  totalSupply: bigint;
  proposalCount: bigint;
}

// ─── Transaction results ──────────────────────────────────────────────────────

export interface TxResult {
  /** Stellar transaction hash */
  hash: string;
  /** Ledger the transaction was included in */
  ledger?: number;
  /** Whether the transaction succeeded */
  success: boolean;
  /** Error message if success === false */
  error?: string;
}

export interface CreateProposalResult extends TxResult {
  proposalId: bigint;
}

// ─── Freighter / wallet ───────────────────────────────────────────────────────

export interface WalletState {
  connected: boolean;
  publicKey: string | null;
  network: string | null;
  error: string | null;
}

// ─── API wrapper input types ──────────────────────────────────────────────────

export interface CreateProposalParams {
  title: string;
  description: string;
  /** Voting window override in seconds; 0 uses contract default */
  votingPeriod?: bigint;
}

export interface VoteParams {
  proposalId: bigint;
  support: boolean;
}

export interface ExecuteParams {
  proposalId: bigint;
}

export interface FetchProposalsParams {
  /** End of the range (most recent ID to fetch) */
  endId?: bigint;
  /** How many proposals to fetch */
  count?: bigint;
}

// ─── Network config ───────────────────────────────────────────────────────────

export type StellarNetwork = "testnet" | "mainnet" | "futurenet";

export interface NetworkConfig {
  network: StellarNetwork;
  rpcUrl: string;
  passphrase: string;
  explorerBase: string;
}
