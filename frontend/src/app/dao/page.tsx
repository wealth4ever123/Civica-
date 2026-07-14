"use client";
// src/app/dao/page.tsx — Proposal list page

import Link from "next/link";
import { motion } from "framer-motion";
import ProposalList from "@/components/ProposalList";
import { useWallet } from "@/lib/wallet-context";
import TokenBalance from "@/components/TokenBalance";

export default function DaoPage() {
  const { connected, publicKey } = useWallet();

  return (
    <div className="page-container">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8"
      >
        <div>
          <h1 className="section-heading">Proposals</h1>
          <p className="text-white/40 mt-1 text-sm">
            Vote on active proposals or create a new one
          </p>
        </div>
        <Link
          href="/dao/create"
          className="self-start sm:self-auto px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors"
        >
          + New Proposal
        </Link>
      </motion.div>

      {/* Balance card (only when wallet connected) */}
      {connected && publicKey && (
        <div className="mb-6">
          <TokenBalance address={publicKey} />
        </div>
      )}

      {/* Proposals */}
      <ProposalList />
    </div>
  );
}
