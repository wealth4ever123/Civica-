"use client";
/**
 * src/components/TokenBalance.tsx
 * Displays the governance token balance for a wallet address.
 */

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { fetchBalance } from "@/lib/soroban";
import { shortenAddress } from "@/lib/utils";
import type { TokenBalance as TokenBalanceType } from "@/types/dao";

interface Props {
  address: string;
}

export default function TokenBalance({ address }: Props) {
  const [data, setData] = useState<TokenBalanceType | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!address) return;
    setLoading(true);
    fetchBalance(address)
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [address]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card p-5 flex items-center justify-between gap-4"
    >
      <div className="flex flex-col gap-1">
        <span className="text-xs text-indigo-300 font-medium uppercase tracking-widest">
          Your Balance
        </span>
        {loading ? (
          <span className="h-7 w-28 rounded bg-white/10 animate-pulse" />
        ) : (
          <span className="text-2xl font-bold text-white">
            {data?.formatted ?? "0.00"}
            <span className="ml-2 text-sm font-normal text-indigo-300">CVT</span>
          </span>
        )}
      </div>
      <div className="text-right">
        <span className="text-xs text-white/40">
          {shortenAddress(address)}
        </span>
      </div>
    </motion.div>
  );
}
