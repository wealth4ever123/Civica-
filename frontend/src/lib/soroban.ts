/**
 * src/lib/soroban.ts
 * Civica DAO — Soroban contract API wrapper
 *
 * All contract calls go through this module.  It handles:
 *   - Building XDR transactions via stellar-sdk
 *   - Signing via Freighter wallet
 *   - Submitting to the RPC and polling for confirmation
 *   - Deserialising contract return values into typed TS objects
 */

import {
  Contract,
  Networks,
  SorobanRpc,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
  Keypair,
} from "@stellar/stellar-sdk";
import { signTransaction, getPublicKey, isConnected } from "@stellar/freighter-api";
import type {
  Proposal,
  ProposalStatus,
  DaoConfig,
  TxResult,
  CreateProposalResult,
  CreateProposalParams,
  VoteParams,
  ExecuteParams,
  FetchProposalsParams,
  TokenBalance,
  NetworkConfig,
  StellarNetwork,
} from "@/types/dao";

// ─── Network configuration ────────────────────────────────────────────────────

const NETWORK_CONFIGS: Record<StellarNetwork, NetworkConfig> = {
  testnet: {
    network: "testnet",
    rpcUrl: process.env.NEXT_PUBLIC_RPC_URL ?? "https://soroban-testnet.stellar.org",
    passphrase: Networks.TESTNET,
    explorerBase: "https://stellar.expert/explorer/testnet",
  },
  mainnet: {
    network: "mainnet",
    rpcUrl: process.env.NEXT_PUBLIC_RPC_URL ?? "https://soroban-mainnet.stellar.org",
    passphrase: Networks.PUBLIC,
    explorerBase: "https://stellar.expert/explorer/public",
  },
  futurenet: {
    network: "futurenet",
    rpcUrl: process.env.NEXT_PUBLIC_RPC_URL ?? "https://rpc-futurenet.stellar.org",
    passphrase: Networks.FUTURENET,
    explorerBase: "https://stellar.expert/explorer/futurenet",
  },
};

function getNetworkConfig(): NetworkConfig {
  const network = (process.env.NEXT_PUBLIC_NETWORK ?? "testnet") as StellarNetwork;
  return NETWORK_CONFIGS[network];
}

function getContractId(): string {
  const id = process.env.NEXT_PUBLIC_CONTRACT_ID;
  if (!id) throw new Error("NEXT_PUBLIC_CONTRACT_ID is not set");
  return id;
}

// ─── RPC helpers ─────────────────────────────────────────────────────────────

function getRpcServer(): SorobanRpc.Server {
  const { rpcUrl } = getNetworkConfig();
  return new SorobanRpc.Server(rpcUrl, { allowHttp: false });
}

/** Simulate → sign → submit → poll for final result */
async function invokeContract(
  method: string,
  args: xdr.ScVal[],
  signerPublicKey: string
): Promise<TxResult & { returnValue?: xdr.ScVal }> {
  const server = getRpcServer();
  const { passphrase } = getNetworkConfig();
  const contractId = getContractId();

  // Load account
  const account = await server.getAccount(signerPublicKey);
  const contract = new Contract(contractId);

  const tx = new TransactionBuilder(account, {
    fee: "100000", // 0.01 XLM base fee
    networkPassphrase: passphrase,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(180)
    .build();

  // Simulate to get footprint + auth
  const simResult = await server.simulateTransaction(tx);
  if (SorobanRpc.Api.isSimulationError(simResult)) {
    return { hash: "", success: false, error: simResult.error };
  }

  // Assemble the final transaction with simulation data
  const preparedTx = SorobanRpc.assembleTransaction(tx, simResult).build();

  // Sign via Freighter
  const signedXdr = await signTransaction(preparedTx.toXDR(), {
    network: getNetworkConfig().network,
    networkPassphrase: passphrase,
  });

  // Submit
  const submitResult = await server.sendTransaction(
    TransactionBuilder.fromXDR(signedXdr, passphrase)
  );

  if (submitResult.status === "ERROR") {
    return { hash: submitResult.hash, success: false, error: JSON.stringify(submitResult.errorResult) };
  }

  // Poll for confirmation
  const hash = submitResult.hash;
  let attempts = 0;
  while (attempts < 30) {
    await sleep(2_000);
    const status = await server.getTransaction(hash);
    if (status.status === SorobanRpc.Api.GetTransactionStatus.SUCCESS) {
      return {
        hash,
        ledger: status.ledger,
        success: true,
        returnValue: status.returnValue,
      };
    }
    if (status.status === SorobanRpc.Api.GetTransactionStatus.FAILED) {
      return { hash, success: false, error: "Transaction failed on-chain" };
    }
    attempts++;
  }
  return { hash, success: false, error: "Transaction confirmation timeout" };
}

/** Read-only simulation (no signing required) */
async function simulateReadOnly(
  method: string,
  args: xdr.ScVal[]
): Promise<xdr.ScVal | null> {
  const server = getRpcServer();
  const { passphrase } = getNetworkConfig();
  const contractId = getContractId();

  // Use a dummy account for read-only calls
  const dummyKeypair = Keypair.random();
  const dummyAccount = await server
    .getAccount(dummyKeypair.publicKey())
    .catch(() => {
      // If dummy doesn't exist, use a known funded testnet account for simulation
      return { id: dummyKeypair.publicKey(), sequence: "0" } as ReturnType<typeof server.getAccount> extends Promise<infer T> ? T : never;
    });

  const contract = new Contract(contractId);
  const tx = new TransactionBuilder(dummyAccount, {
    fee: "100",
    networkPassphrase: passphrase,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();

  const simResult = await server.simulateTransaction(tx);
  if (SorobanRpc.Api.isSimulationError(simResult) || !SorobanRpc.Api.isSimulationSuccess(simResult)) {
    return null;
  }
  return simResult.result?.retval ?? null;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/** Create a new governance proposal. Returns proposal ID on success. */
export async function createProposal(
  params: CreateProposalParams,
  signerPublicKey: string
): Promise<CreateProposalResult> {
  const votingPeriod = params.votingPeriod ?? BigInt(86_400);

  const result = await invokeContract(
    "create_proposal",
    [
      nativeToScVal(signerPublicKey, { type: "address" }),
      nativeToScVal(params.title, { type: "string" }),
      nativeToScVal(params.description, { type: "string" }),
      nativeToScVal(votingPeriod, { type: "u64" }),
    ],
    signerPublicKey
  );

  if (!result.success) {
    return { ...result, proposalId: BigInt(0) };
  }

  const proposalId = result.returnValue
    ? BigInt(scValToNative(result.returnValue) as number)
    : BigInt(0);

  return { ...result, proposalId };
}

/** Cast a vote on a proposal. */
export async function vote(
  params: VoteParams,
  signerPublicKey: string
): Promise<TxResult> {
  return invokeContract(
    "vote",
    [
      nativeToScVal(signerPublicKey, { type: "address" }),
      nativeToScVal(params.proposalId, { type: "u64" }),
      nativeToScVal(params.support, { type: "bool" }),
    ],
    signerPublicKey
  );
}

/** Execute a passed proposal. */
export async function execute(
  params: ExecuteParams,
  signerPublicKey: string
): Promise<TxResult> {
  return invokeContract(
    "execute_proposal",
    [
      nativeToScVal(signerPublicKey, { type: "address" }),
      nativeToScVal(params.proposalId, { type: "u64" }),
    ],
    signerPublicKey
  );
}

/** Fetch a paginated list of proposals. */
export async function fetchProposals(
  params: FetchProposalsParams = {}
): Promise<Proposal[]> {
  const count = params.count ?? BigInt(10);
  // First get the total count to know endId
  const totalRaw = await simulateReadOnly("proposal_count", []);
  const total = totalRaw ? BigInt(scValToNative(totalRaw) as number) : BigInt(0);
  if (total === BigInt(0)) return [];

  const endId = params.endId ?? total;
  const scVal = await simulateReadOnly("get_proposals", [
    nativeToScVal(endId, { type: "u64" }),
    nativeToScVal(count, { type: "u64" }),
  ]);

  if (!scVal) return [];

  const raw = scValToNative(scVal) as Array<Record<string, unknown>>;
  return raw.map(deserializeProposal);
}

/** Fetch a single proposal by ID. */
export async function fetchProposal(id: bigint): Promise<Proposal | null> {
  const scVal = await simulateReadOnly("get_proposal", [
    nativeToScVal(id, { type: "u64" }),
  ]);
  if (!scVal) return null;
  return deserializeProposal(scValToNative(scVal) as Record<string, unknown>);
}

/** Fetch the token balance for an address. */
export async function fetchBalance(address: string): Promise<TokenBalance> {
  const scVal = await simulateReadOnly("balance_of", [
    nativeToScVal(address, { type: "address" }),
  ]);
  const balance = scVal ? BigInt(scValToNative(scVal) as number) : BigInt(0);
  return {
    address,
    balance,
    formatted: formatTokens(balance),
  };
}

/** Fetch full DAO configuration. */
export async function fetchDaoConfig(): Promise<DaoConfig | null> {
  const [adminVal, quorumVal, vpVal, tlVal, supplyVal, countVal] =
    await Promise.all([
      simulateReadOnly("admin", []),
      simulateReadOnly("quorum", []),
      simulateReadOnly("voting_period", []),
      simulateReadOnly("timelock_delay", []),
      simulateReadOnly("total_supply", []),
      simulateReadOnly("proposal_count", []),
    ]);

  if (!adminVal) return null;

  return {
    admin: scValToNative(adminVal) as string,
    quorum: BigInt(scValToNative(quorumVal!) as number),
    votingPeriod: BigInt(scValToNative(vpVal!) as number),
    timelockDelay: BigInt(scValToNative(tlVal!) as number),
    totalSupply: BigInt(scValToNative(supplyVal!) as number),
    proposalCount: BigInt(scValToNative(countVal!) as number),
  };
}

// ─── Freighter helpers ────────────────────────────────────────────────────────

/** Check whether Freighter is installed and connected. */
export async function checkWalletConnection(): Promise<{ connected: boolean; publicKey: string | null }> {
  try {
    const connected = await isConnected();
    if (!connected) return { connected: false, publicKey: null };
    const publicKey = await getPublicKey();
    return { connected: true, publicKey };
  } catch {
    return { connected: false, publicKey: null };
  }
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function deserializeProposal(raw: Record<string, unknown>): Proposal {
  const now = BigInt(Math.floor(Date.now() / 1000));
  const startTs = BigInt(raw.start_ts as number);
  const endTs = BigInt(raw.end_ts as number);
  const executed = raw.executed as boolean;
  const forVotes = BigInt(raw.for_votes as number);
  const quorum = BigInt(0); // quorum check is done server-side; client shows status heuristically

  let status: ProposalStatus;
  if (executed) {
    status = "executed";
  } else if (now < startTs) {
    status = "pending";
  } else if (now <= endTs) {
    status = "active";
  } else if (forVotes > BigInt(0)) {
    status = "passed";
  } else {
    status = "failed";
  }

  return {
    id: BigInt(raw.id as number),
    proposer: raw.proposer as string,
    title: raw.title as string,
    description: raw.description as string,
    startTs,
    endTs,
    executed,
    forVotes,
    againstVotes: BigInt(raw.against_votes as number),
    status,
  };
}

function formatTokens(amount: bigint, decimals = 7): string {
  const divisor = BigInt(10 ** decimals);
  const whole = amount / divisor;
  const frac = amount % divisor;
  return `${whole.toLocaleString()}.${frac.toString().padStart(decimals, "0").slice(0, 2)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Return a link to stellar.expert for a transaction hash */
export function explorerTxUrl(hash: string): string {
  return `${getNetworkConfig().explorerBase}/tx/${hash}`;
}

/** Return a link to stellar.expert for an account */
export function explorerAccountUrl(address: string): string {
  return `${getNetworkConfig().explorerBase}/account/${address}`;
}
