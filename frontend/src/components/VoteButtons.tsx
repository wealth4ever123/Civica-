"use client";
/**
 * src/components/VoteButtons.tsx
 * For/Against vote buttons with loading state and result feedback.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { vote, explorerTxUrl } from "@/lib/soroban";
import { useWallet } from "@/lib/wallet-context";
import type { Proposal } from "@/types/dao";

interface Props {
  proposal: Proposal;
  onVoted?: () => void;
}

type VoteState = "idle" | "loading" | "success" | "error";

export default function VoteButtons({ proposal, onVoted }: Props) {
  const { connected, publicKey, connect } = useWallet();
  const [state, setState] = useState<VoteState>("idle");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canVote = proposal.status === "active";

  async function handleVote(support: boolean) {
    if (!publicKey) {
      await connect();
      return;
    }

    setState("loading");
    setErrorMsg(null);

    try {
      const result = await vote({ proposalId: proposal.id, support }, publicKey);
      if (result.success) {
        setTxHash(result.hash);
        setState("success");
        onVoted?.();
      } else {
        setErrorMsg(result.error ?? "Unknown error");
        setState("error");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Transaction failed");
      setState("error");
    }
  }

  if (!canVote) {
    return (
      <p className="text-sm text-white/30 italic">
        {proposal.status === "active" ? null : "Voting is closed for this proposal"}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-3">
        {/* Vote FOR */}
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          disabled={state === "loading" || state === "success"}
          onClick={() => handleVote(true)}
          className="flex-1 py-3 rounded-xl bg-emerald-600/80 hover:bg-emerald-500 disabled:opacity-50
                     text-white font-semibold text-sm border border-emerald-500/40 transition-colors"
          aria-label="Vote in favour"
        >
          {state === "loading" ? "Signing…" : "✓  Vote For"}
        </motion.button>

        {/* Vote AGAINST */}
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          disabled={state === "loading" || state === "success"}
          onClick={() => handleVote(false)}
          className="flex-1 py-3 rounded-xl bg-red-600/80 hover:bg-red-500 disabled:opacity-50
                     text-white font-semibold text-sm border border-red-500/40 transition-colors"
          aria-label="Vote against"
        >
          {state === "loading" ? "Signing…" : "✗  Vote Against"}
        </motion.button>
      </div>

      {/* Feedback */}
      <AnimatePresence>
        {state === "success" && txHash && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="text-sm text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-4 py-3"
          >
            Vote cast!{" "}
            <a
              href={explorerTxUrl(txHash)}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-emerald-300"
            >
              View transaction ↗
            </a>
          </motion.div>
        )}
        {state === "error" && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3"
          >
            {errorMsg}
          </motion.div>
        )}
      </AnimatePresence>

      {!connected && (
        <p className="text-xs text-white/40 text-center">
          Connect your Freighter wallet to vote
        </p>
      )}
    </div>
  );
}
