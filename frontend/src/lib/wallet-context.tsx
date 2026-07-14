"use client";
/**
 * src/lib/wallet-context.tsx
 * React context that tracks Freighter wallet connection state.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { getPublicKey, isConnected, setAllowed } from "@stellar/freighter-api";
import type { WalletState } from "@/types/dao";

interface WalletContextValue extends WalletState {
  connect: () => Promise<void>;
  disconnect: () => void;
}

const WalletContext = createContext<WalletContextValue>({
  connected: false,
  publicKey: null,
  network: null,
  error: null,
  connect: async () => {},
  disconnect: () => {},
});

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<WalletState>({
    connected: false,
    publicKey: null,
    network: process.env.NEXT_PUBLIC_NETWORK ?? "testnet",
    error: null,
  });

  // Attempt to restore session on mount
  useEffect(() => {
    (async () => {
      try {
        const connected = await isConnected();
        if (connected) {
          const publicKey = await getPublicKey();
          setState((s) => ({ ...s, connected: true, publicKey }));
        }
      } catch {
        // Freighter not installed — silently skip
      }
    })();
  }, []);

  const connect = useCallback(async () => {
    try {
      const allowed = await setAllowed();
      if (!allowed) {
        setState((s) => ({ ...s, error: "Freighter permission denied" }));
        return;
      }
      const publicKey = await getPublicKey();
      setState((s) => ({
        ...s,
        connected: true,
        publicKey,
        error: null,
      }));
    } catch (err) {
      setState((s) => ({
        ...s,
        error: err instanceof Error ? err.message : "Failed to connect wallet",
      }));
    }
  }, []);

  const disconnect = useCallback(() => {
    setState((s) => ({ ...s, connected: false, publicKey: null }));
  }, []);

  return (
    <WalletContext.Provider value={{ ...state, connect, disconnect }}>
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  return useContext(WalletContext);
}
