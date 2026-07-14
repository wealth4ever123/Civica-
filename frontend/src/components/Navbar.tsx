"use client";
/**
 * src/components/Navbar.tsx
 * Top navigation bar with wallet connect button.
 */

import Link from "next/link";
import { motion } from "framer-motion";
import { useWallet } from "@/lib/wallet-context";
import { shortenAddress } from "@/lib/utils";

export default function Navbar() {
  const { connected, publicKey, connect, disconnect } = useWallet();

  return (
    <nav className="sticky top-0 z-50 border-b border-white/10 backdrop-blur-md bg-slate-950/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 group">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold text-sm group-hover:bg-indigo-500 transition-colors">
            C
          </div>
          <span className="font-bold text-white text-lg tracking-tight">Civica</span>
          <span className="text-white/30 text-sm font-normal hidden sm:inline">DAO</span>
        </Link>

        {/* Nav links */}
        <div className="hidden sm:flex items-center gap-6 text-sm">
          <Link href="/dao" className="text-white/60 hover:text-white transition-colors">
            Proposals
          </Link>
          <Link href="/dao/create" className="text-white/60 hover:text-white transition-colors">
            Create
          </Link>
        </div>

        {/* Wallet button */}
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={connected ? disconnect : connect}
          className={`
            px-4 py-2 rounded-xl text-sm font-medium transition-colors
            ${connected
              ? "bg-white/10 hover:bg-white/15 text-white border border-white/20"
              : "bg-indigo-600 hover:bg-indigo-500 text-white"
            }
          `}
          aria-label={connected ? "Disconnect wallet" : "Connect Freighter wallet"}
        >
          {connected && publicKey ? shortenAddress(publicKey) : "Connect Wallet"}
        </motion.button>
      </div>
    </nav>
  );
}
