"use client";
// src/app/dao/[id]/page.tsx — Proposal detail page

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { fetchProposal, fetchDaoConfig } from "@/lib/soroban";
import { useWallet } from "@/lib/wallet-context";
import VoteButtons from "@/components/VoteButtons";
import ExecutionStatus from "@/components/ExecutionStatus";
import TokenBalance from "@/components/TokenBalance";
import { formatDate, shortenAddress, votePercentage } from "@/lib/utils";
import type { Proposal, DaoConfig } from "@/types/dao";

export default function ProposalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { connected, publicKey } = useWallet();

  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [config, setConfig] = useState<DaoConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const [p, cfg] = await Promise.all([
        fetchProposal(BigInt(id)),
        fetchDaoConfig(),
      ]);
      setProposal(p);
      setConfig(cfg);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load proposal");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [id]);

  if (loading) {
    return (
      <div className="page-container max-w-3xl">
        <div className="glass-card p-8 animate-pulse space-y-4">
          <div className="h-4 w-20 bg-white/10 rounded" />
          <div className="h-8 w-3/4 bg-white/10 rounded" />
          <div className="h-4 w-full bg-white/10 rounded" />
          <div className="h-4 w-2/3 bg-white/10 rounded" />
        </div>
      </div>
    );
  }

  if (error || !proposal) {
    return (
      <div className="page-container max-w-3xl">
        <div className="glass-card p-8 text-center">
          <p className="text-red-400 mb-4">{error ?? "Proposal not found"}</p>
          <Link href="/dao" className="text-indigo-400 hover:underline">← Back to proposals</Link>
        </div>
      </div>
    );
  }

  const total = proposal.forVotes + proposal.againstVotes;
  const forPct = votePercentage(proposal.forVotes, total);
  const quorum = config?.quorum ?? BigInt(0);
  const timelockDelay = config?.timelockDelay ?? BigInt(3600);

  return (
    <div className="page-container max-w-3xl space-y-6">
      {/* Back */}
      <Link href="/dao" className="text-sm text-white/40 hover:text-white/70 transition-colors">
        ← All Proposals
      </Link>

      {/* Main card */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-8 space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs text-white/30 mb-1">Proposal #{proposal.id.toString()}</p>
            <h1 className="text-2xl font-bold text-white">{proposal.title}</h1>
          </div>
          <StatusBadge status={proposal.status ?? "pending"} />
        </div>

        <p className="text-white/60 leading-relaxed">{proposal.description}</p>

        <div className="grid sm:grid-cols-2 gap-3 text-sm text-white/40">
          <div>Proposer: <span className="text-white/60">{shortenAddress(proposal.proposer)}</span></div>
          <div>Voting ends: <span className="text-white/60">{formatDate(proposal.endTs)}</span></div>
        </div>

        {/* Vote tally */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-emerald-400">{proposal.forVotes.toLocaleString()} For ({forPct.toFixed(1)}%)</span>
            <span className="text-red-400">{proposal.againstVotes.toLocaleString()} Against</span>
          </div>
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <motion.div
              className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${forPct}%` }}
              transition={{ duration: 0.8, ease: "easeOut" }}
            />
          </div>
          <p className="text-xs text-white/30">
            Quorum: {quorum.toLocaleString()} CVT required | Total votes: {total.toLocaleString()}
          </p>
        </div>

        {/* Vote buttons */}
        {connected && proposal.status === "active" && (
          <VoteButtons proposal={proposal} onVoted={load} />
        )}
        {!connected && proposal.status === "active" && (
          <p className="text-sm text-white/40 italic">Connect your wallet to vote</p>
        )}
      </motion.div>

      {/* Balance card */}
      {connected && publicKey && <TokenBalance address={publicKey} />}

      {/* Execution status */}
      {(proposal.status === "passed" || proposal.status === "executed" || proposal.status === "pending") && (
        <ExecutionStatus
          proposal={proposal}
          quorum={quorum}
          timelockDelay={timelockDelay}
          onExecuted={load}
        />
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    active:   "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
    passed:   "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
    failed:   "bg-red-500/20 text-red-300 border-red-500/40",
    executed: "bg-slate-500/20 text-slate-300 border-slate-500/40",
    pending:  "bg-yellow-500/20 text-yellow-300 border-yellow-500/40",
  };
  return (
    <span className={`px-3 py-1 rounded-full text-xs font-medium border ${styles[status] ?? styles.pending}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}
