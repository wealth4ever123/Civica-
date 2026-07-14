// src/lib/utils.ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Format a bigint token amount as a readable string */
export function formatTokenAmount(amount: bigint, decimals = 7): string {
  if (amount === BigInt(0)) return "0";
  const divisor = BigInt(10 ** decimals);
  const whole = amount / divisor;
  const frac = ((amount % divisor) * BigInt(100)) / divisor;
  return `${whole.toLocaleString()}.${frac.toString().padStart(2, "0")}`;
}

/** Format a unix timestamp to a locale date string */
export function formatDate(ts: bigint): string {
  return new Date(Number(ts) * 1000).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Shorten a Stellar address for display */
export function shortenAddress(address: string, chars = 6): string {
  if (!address) return "";
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}

/** Calculate vote percentage */
export function votePercentage(votes: bigint, total: bigint): number {
  if (total === BigInt(0)) return 0;
  return Number((votes * BigInt(10_000)) / total) / 100;
}
