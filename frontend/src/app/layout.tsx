// src/app/layout.tsx
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { WalletProvider } from "@/lib/wallet-context";
import Navbar from "@/components/Navbar";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Civica DAO — On-Chain Governance on Stellar",
  description:
    "Decentralised autonomous organisation built on Stellar Soroban. Create proposals, vote with governance tokens, and execute on-chain decisions.",
  keywords: ["DAO", "Stellar", "Soroban", "governance", "blockchain", "Civica"],
  openGraph: {
    title: "Civica DAO",
    description: "Token-based DAO governance on Stellar Soroban",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <WalletProvider>
          <Navbar />
          <main>{children}</main>
        </WalletProvider>
      </body>
    </html>
  );
}
