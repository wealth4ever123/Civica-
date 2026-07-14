"use client";
/**
 * src/components/ProposalForm.tsx
 * Form for creating a new governance proposal.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { createProposal } from "@/lib/soroban";
import { useWallet } from "@/lib/wallet-context";

const DEFAULT_VOTING_PERIOD_DAYS = 3;

export default function ProposalForm() {
  const router = useRouter();
  const { connected, publicKey, connect } = useWallet();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [votingDays, setVotingDays] = useState(DEFAULT_VOTING_PERIOD_DAYS);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!publicKey) {
      await connect();
      return;
    }

    if (!title.trim() || !description.trim()) {
      setError("Title and description are required.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const votingPeriod = BigInt(votingDays * 86_400);
      const result = await createProposal(
        { title: title.trim(), description: description.trim(), votingPeriod },
        publicKey
      );

      if (result.success) {
        router.push(`/dao/${result.proposalId.toString()}`);
      } else {
        setError(result.error ?? "Failed to create proposal");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <motion.form
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      onSubmit={handleSubmit}
      className="glass-card p-8 space-y-6"
      noValidate
    >
      {/* Title */}
      <div className="space-y-2">
        <label htmlFor="title" className="block text-sm font-medium text-white/70">
          Proposal Title <span className="text-red-400">*</span>
        </label>
        <input
          id="title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Fund open-source development grant"
          maxLength={120}
          className="form-input"
          required
          aria-required="true"
        />
        <p className="text-xs text-white/30">{title.length}/120</p>
      </div>

      {/* Description */}
      <div className="space-y-2">
        <label htmlFor="description" className="block text-sm font-medium text-white/70">
          Description <span className="text-red-400">*</span>
        </label>
        <textarea
          id="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Detailed proposal description or IPFS URI (ipfs://Qm...)"
          rows={6}
          className="form-input resize-none"
          required
          aria-required="true"
        />
        <p className="text-xs text-white/30">
          You can use Markdown or paste an IPFS URI for off-chain content.
        </p>
      </div>

      {/* Voting Period */}
      <div className="space-y-2">
        <label htmlFor="votingDays" className="block text-sm font-medium text-white/70">
          Voting Period (days)
        </label>
        <input
          id="votingDays"
          type="number"
          value={votingDays}
          onChange={(e) => setVotingDays(Math.max(1, Math.min(30, Number(e.target.value))))}
          min={1}
          max={30}
          className="form-input w-32"
          aria-describedby="vp-hint"
        />
        <p id="vp-hint" className="text-xs text-white/30">
          Between 1 and 30 days. Contract timelock applies after voting ends.
        </p>
      </div>

      {/* Error */}
      {error && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3"
          role="alert"
        >
          {error}
        </motion.div>
      )}

      {/* Submit */}
      <div className="flex items-center gap-4">
        <motion.button
          type="submit"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          disabled={submitting}
          className="px-8 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50
                     text-white font-semibold text-sm transition-colors"
          aria-live="polite"
        >
          {submitting
            ? "Submitting…"
            : !connected
            ? "Connect Wallet to Submit"
            : "Create Proposal"}
        </motion.button>
      </div>
    </motion.form>
  );
}
