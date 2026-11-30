"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { loadVault, saveVault, type Vault } from "@/lib/vault";

interface VaultContextValue {
  vault: Vault;
  hydrated: boolean;
  update: (change: (vault: Vault) => Vault) => void;
}

const VaultContext = createContext<VaultContextValue | null>(null);

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const [vault, setVault] = useState<Vault>(() => loadVault(null));
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setVault(loadVault(window.localStorage));
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveVault(window.localStorage, vault);
  }, [hydrated, vault]);

  const update = useCallback((change: (vault: Vault) => Vault) => {
    setVault((current) => change(current));
  }, []);

  return <VaultContext.Provider value={{ vault, hydrated, update }}>{children}</VaultContext.Provider>;
}

export function useVault(): VaultContextValue {
  const context = useContext(VaultContext);
  if (!context) throw new Error("useVault must be used inside VaultProvider");
  return context;
}
