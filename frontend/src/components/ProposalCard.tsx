"use client";
/**
 * src/components/ProposalCard.tsx
 * Glass-morphic card for a single proposal summary.
 */

import Link from "next/link";
import { motion } from "framer-motion";
import { formatDate, shortenAddress, votePercentage } from "@/lib/utils";
import type { Proposal } from "@/types/dao";

const STATUS_STYLES: Record<string, string> = {
  active:   "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  passed:   "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
  failed:   "bg-red-500/20 text-red-300 border-red-500/40",
  executed: "bg-slate-500/20 text-slate-300 border-slate-500/40",
  pending:  "bg-yellow-500/20 text-yellow-300 border-yellow-500/40",
};

interface Props {
  proposal: Proposal;
  index?: number;
}

export default function ProposalCard({ proposal, index = 0 }: Props) {
  const total = proposal.forVotes + proposal.againstVotes;
  const forPct = votePercentage(proposal.forVotes, total);
  const status = proposal.status ?? "pending";

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.07, duration: 0.35, ease: "easeOut" }}
    >
      <Link href={`/dao/${proposal.id.toString()}`} className="block group">
        <div className="glass-card p-6 hover:border-indigo-500/50 transition-colors duration-200 cursor-pointer">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex-1 min-w-0">
              <p className="text-xs text-white/40 mb-1">#{proposal.id.toString()}</p>
              <h3 className="text-lg font-semibold text-white truncate group-hover:text-indigo-300 transition-colors">
                {proposal.title}
              </h3>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-medium border shrink-0 ${STATUS_STYLES[status]}`}
            >
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </span>
          </div>

          {/* Description preview */}
          <p className="text-sm text-white/50 line-clamp-2 mb-5">
            {proposal.description.startsWith("ipfs://")
              ? `IPFS: ${proposal.description}`
              : proposal.description}
          </p>

          {/* Vote bar */}
          <div className="mb-4">
            <div className="flex justify-between text-xs text-white/40 mb-1.5">
              <span>For {forPct.toFixed(1)}%</span>
              <span>Against {(100 - forPct).toFixed(1)}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500"
                initial={{ width: 0 }}
                animate={{ width: `${forPct}%` }}
                transition={{ delay: index * 0.07 + 0.2, duration: 0.6, ease: "easeOut" }}
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-between text-xs text-white/30">
            <span>Proposer: {shortenAddress(proposal.proposer)}</span>
            <span>Ends {formatDate(proposal.endTs)}</span>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
