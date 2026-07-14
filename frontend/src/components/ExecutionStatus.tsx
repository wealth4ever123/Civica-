"use client";
/**
 * src/components/ExecutionStatus.tsx
 * Shows whether a proposal can be executed and provides the execute button.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { execute, explorerTxUrl } from "@/lib/soroban";
import { useWallet } from "@/lib/wallet-context";
import { formatDate } from "@/lib/utils";
import type { Proposal } from "@/types/dao";

interface Props {
  proposal: Proposal;
  quorum: bigint;
  timelockDelay: bigint;
  onExecuted?: () => void;
}

export default function ExecutionStatus({ proposal, quorum, timelockDelay, onExecuted }: Props) {
  const { publicKey, connect } = useWallet();
  const [loading, setLoading] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const now = BigInt(Math.floor(Date.now() / 1000));
  const timelockEnd = proposal.endTs + timelockDelay;
  const canExecute =
    !proposal.executed &&
    now > proposal.endTs &&
    now >= timelockEnd &&
    proposal.forVotes >= quorum;

  async function handleExecute() {
    if (!publicKey) { await connect(); return; }
    setLoading(true);
    setError(null);
    try {
      const result = await execute({ proposalId: proposal.id }, publicKey);
      if (result.success) {
        setTxHash(result.hash);
        onExecuted?.();
      } else {
        setError(result.error ?? "Execution failed");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Execution failed");
    } finally {
      setLoading(false);
    }
  }

  if (proposal.executed) {
    return (
      <div className="glass-card p-5 border-emerald-500/30">
        <div className="flex items-center gap-3">
          <span className="text-2xl">✅</span>
          <div>
            <p className="text-emerald-300 font-semibold">Proposal Executed</p>
            <p className="text-xs text-white/40 mt-0.5">This proposal has been carried out on-chain</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="glass-card p-5 space-y-4">
      <h3 className="text-sm font-semibold text-white/60 uppercase tracking-widest">Execution</h3>

      {/* Status rows */}
      <div className="space-y-2">
        <StatusRow label="Voting ended" met={now > proposal.endTs} value={formatDate(proposal.endTs)} />
        <StatusRow
          label="Timelock elapsed"
          met={now >= timelockEnd}
          value={formatDate(timelockEnd)}
        />
        <StatusRow
          label={`Quorum met (${quorum.toLocaleString()} CVT)`}
          met={proposal.forVotes >= quorum}
          value={`${proposal.forVotes.toLocaleString()} for votes`}
        />
      </div>

      {canExecute && (
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          disabled={loading || !!txHash}
          onClick={handleExecute}
          className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50
                     text-white font-semibold text-sm transition-colors"
        >
          {loading ? "Executing…" : txHash ? "Executed ✓" : "Execute Proposal"}
        </motion.button>
      )}

      <AnimatePresence>
        {txHash && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-xs text-emerald-400"
          >
            <a href={explorerTxUrl(txHash)} target="_blank" rel="noopener noreferrer" className="underline">
              View transaction ↗
            </a>
          </motion.p>
        )}
        {error && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-xs text-red-400">
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function StatusRow({ label, met, value }: { label: string; met: boolean; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-center gap-2">
        <span className={`text-lg leading-none ${met ? "text-emerald-400" : "text-white/20"}`}>
          {met ? "✓" : "○"}
        </span>
        <span className={`text-sm ${met ? "text-white/70" : "text-white/30"}`}>{label}</span>
      </div>
      <span className="text-xs text-white/30 text-right">{value}</span>
    </div>
  );
}
