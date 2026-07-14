// src/app/dao/create/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import ProposalForm from "@/components/ProposalForm";

export const metadata: Metadata = {
  title: "Create Proposal — Civica DAO",
  description: "Submit a new governance proposal to the Civica DAO",
};

export default function CreateProposalPage() {
  return (
    <div className="page-container max-w-2xl">
      <div className="mb-6">
        <Link href="/dao" className="text-sm text-white/40 hover:text-white/70 transition-colors">
          ← Back to proposals
        </Link>
      </div>

      <div className="mb-8">
        <h1 className="section-heading">Create Proposal</h1>
        <p className="text-white/40 mt-2 text-sm">
          You need at least 1 governance token (CVT) to create a proposal.
          Voting weight is proportional to token holdings at vote time.
        </p>
      </div>

      <ProposalForm />
    </div>
  );
}
