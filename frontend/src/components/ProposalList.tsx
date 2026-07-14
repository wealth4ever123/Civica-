"use client";
/**
 * src/components/ProposalList.tsx
 * Fetches and renders a paginated list of proposals.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { fetchProposals } from "@/lib/soroban";
import ProposalCard from "./ProposalCard";
import type { Proposal } from "@/types/dao";

const PAGE_SIZE = BigInt(10);

export default function ProposalList() {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchProposals({ count: PAGE_SIZE })
      .then((data) => {
        setProposals(data.reverse()); // newest first
        setHasMore(data.length === Number(PAGE_SIZE));
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (error) {
    return (
      <div className="glass-card p-8 text-center text-red-400">
        <p className="text-lg font-medium">Failed to load proposals</p>
        <p className="text-sm mt-2 text-red-400/70">{error}</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="grid gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="glass-card p-6 animate-pulse">
            <div className="h-4 w-24 bg-white/10 rounded mb-3" />
            <div className="h-6 w-64 bg-white/10 rounded mb-4" />
            <div className="h-3 w-full bg-white/10 rounded mb-2" />
            <div className="h-3 w-3/4 bg-white/10 rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (proposals.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="glass-card p-12 text-center"
      >
        <p className="text-white/40 text-lg mb-4">No proposals yet</p>
        <Link
          href="/dao/create"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors"
        >
          + Create the first proposal
        </Link>
      </motion.div>
    );
  }

  return (
    <div className="grid gap-4">
      <AnimatePresence>
        {proposals.map((p, i) => (
          <ProposalCard key={p.id.toString()} proposal={p} index={i} />
        ))}
      </AnimatePresence>
    </div>
  );
}
