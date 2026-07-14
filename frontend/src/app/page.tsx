// src/app/page.tsx
import Link from "next/link";

export default function HomePage() {
  return (
    <div className="page-container flex flex-col items-center justify-center min-h-[80vh] text-center gap-8">
      {/* Hero */}
      <div className="space-y-4 max-w-2xl">
        <span className="inline-block px-3 py-1 rounded-full text-xs font-medium border border-indigo-500/40 text-indigo-300 bg-indigo-500/10 mb-2">
          Powered by Stellar Soroban
        </span>
        <h1 className="text-5xl sm:text-6xl font-extrabold tracking-tight text-gradient">
          Civica DAO
        </h1>
        <p className="text-lg text-white/50 leading-relaxed">
          Token-based on-chain governance. Create proposals, vote with your governance
          tokens, and execute decisions transparently on the Stellar blockchain.
        </p>
      </div>

      {/* CTAs */}
      <div className="flex flex-wrap gap-4 justify-center">
        <Link
          href="/dao"
          className="px-8 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition-colors"
        >
          Browse Proposals →
        </Link>
        <Link
          href="/dao/create"
          className="px-8 py-3.5 rounded-xl border border-white/15 hover:bg-white/5 text-white font-semibold transition-colors"
        >
          Create Proposal
        </Link>
      </div>

      {/* Feature cards */}
      <div className="grid sm:grid-cols-3 gap-4 w-full max-w-3xl mt-8">
        {FEATURES.map((f) => (
          <div key={f.title} className="glass-card p-5 text-left">
            <div className="text-2xl mb-3">{f.icon}</div>
            <h3 className="font-semibold text-white mb-1">{f.title}</h3>
            <p className="text-sm text-white/40">{f.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const FEATURES = [
  {
    icon: "🗳️",
    title: "Token-Weighted Voting",
    desc: "Vote weight proportional to your governance token (CVT) balance.",
  },
  {
    icon: "🔒",
    title: "Timelock Security",
    desc: "Mandatory delay between vote end and execution prevents rushed decisions.",
  },
  {
    icon: "⬆️",
    title: "Upgradeable Contract",
    desc: "Admin can upgrade contract logic while preserving all on-chain state.",
  },
];
