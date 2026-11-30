import { HISTORY_LIMIT, LEGACY_STORAGE_KEY, STARTING_CHIPS, STORAGE_KEY } from "@config/table";
import type { BlackjackState } from "@/games/blackjack/engine";
import { isPlayerCount, normalizeBonanzaState, type BonanzaState } from "@/games/bonanza/engine";
import type { Seat, PokerState } from "@/games/poker/engine";
import type { HistoryEntry } from "@/lib/stats";
import { browserVaultIdb, vaultIdbKey, type VaultIdb } from "@/lib/vaultIdb";

export interface Vault {
  version: 1;
  chips: number;
  history: HistoryEntry[];
  /** Button seat for the next poker hand. 0 is the user. */
  button: Seat;
  /** Dealer seat for the next Bonanza deal. 0 is the user. */
  bonanzaDealer: number;
  /** Preferred Bonanza table size (4–6). */
  bonanzaPlayers: 4 | 5 | 6;
  blackjack: BlackjackState | null;
  poker: PokerState | null;
  bonanza: BonanzaState | null;
  notice: string | null;
}

export function emptyVault(): Vault {
  return {
    version: 1,
    chips: STARTING_CHIPS,
    history: [],
    button: 0,
    bonanzaDealer: 0,
    bonanzaPlayers: 4,
    blackjack: null,
    poker: null,
    bonanza: null,
    notice: null,
  };
}

export function serializeVault(vault: Vault): string {
  const { notice: _notice, ...stored } = vault;
  return JSON.stringify(stored);
}

function isSeat(value: unknown): value is Seat {
  return value === 0 || value === 1;
}

export function deserializeVault(raw: string | null): Vault {
  if (!raw) return emptyVault();
  try {
    const parsed = JSON.parse(raw) as Partial<Vault>;
    if (!parsed || parsed.version !== 1 || typeof parsed.chips !== "number" || !Number.isFinite(parsed.chips)) {
      return emptyVault();
    }
    const bonanza = normalizeBonanzaState(parsed.bonanza);
    const preferredPlayers = isPlayerCount(parsed.bonanzaPlayers) ? parsed.bonanzaPlayers : 4;
    /** Live hand wins: resume the same seat count after a refresh mid-claims. */
    const bonanzaPlayers =
      bonanza && !bonanza.paid && isPlayerCount(bonanza.playerCount) ? bonanza.playerCount : preferredPlayers;

    return {
      version: 1,
      chips: Math.max(0, Math.floor(parsed.chips)),
      history: Array.isArray(parsed.history) ? parsed.history.slice(-HISTORY_LIMIT) : [],
      button: isSeat(parsed.button) ? parsed.button : 0,
      bonanzaDealer: typeof parsed.bonanzaDealer === "number" ? Math.max(0, Math.floor(parsed.bonanzaDealer)) : 0,
      bonanzaPlayers,
      blackjack: parsed.blackjack ?? null,
      poker: parsed.poker ?? null,
      bonanza,
      notice: null,
    };
  } catch {
    return emptyVault();
  }
}

export function loadVault(storage: Pick<Storage, "getItem"> | null): Vault {
  if (!storage) return emptyVault();
  const current = storage.getItem(STORAGE_KEY);
  if (current) return deserializeVault(current);
  return deserializeVault(storage.getItem(LEGACY_STORAGE_KEY));
}

/**
 * Prefer localStorage. If it is empty or unreadable, fall back to the IndexedDB mirror
 * so a quota eviction of localStorage does not wipe the night.
 */
export async function loadVaultAsync(
  storage: Pick<Storage, "getItem"> | null,
  idb: VaultIdb | null = typeof indexedDB === "undefined" ? null : browserVaultIdb(),
): Promise<Vault> {
  const fromStorage = loadVault(storage);
  if (storage?.getItem(STORAGE_KEY) || storage?.getItem(LEGACY_STORAGE_KEY)) {
    return fromStorage;
  }
  if (!idb) return fromStorage;
  try {
    const raw = await idb.get(vaultIdbKey());
    if (raw) return deserializeVault(raw);
  } catch {
    /* IndexedDB may be blocked in private mode; keep the empty/local vault. */
  }
  return fromStorage;
}

export function saveVault(storage: Pick<Storage, "setItem" | "removeItem">, vault: Vault): void {
  storage.setItem(STORAGE_KEY, serializeVault(vault));
  storage.removeItem(LEGACY_STORAGE_KEY);
}

export interface PersistResult {
  localStorage: boolean;
  indexedDB: boolean;
}

/**
 * Write the vault to localStorage when possible and always mirror to IndexedDB.
 * If localStorage throws (quota), IndexedDB remains the durable copy.
 */
export async function persistVault(
  storage: Pick<Storage, "setItem" | "removeItem">,
  vault: Vault,
  idb: VaultIdb | null = typeof indexedDB === "undefined" ? null : browserVaultIdb(),
): Promise<PersistResult> {
  const raw = serializeVault(vault);
  let localOk = false;
  try {
    storage.setItem(STORAGE_KEY, raw);
    storage.removeItem(LEGACY_STORAGE_KEY);
    localOk = true;
  } catch {
    localOk = false;
  }

  let idbOk = false;
  if (idb) {
    try {
      await idb.set(vaultIdbKey(), raw);
      idbOk = true;
    } catch {
      idbOk = false;
    }
  }

  if (!localOk && !idbOk) {
    throw new Error("Could not save the wallet to localStorage or IndexedDB.");
  }
  return { localStorage: localOk, indexedDB: idbOk };
}

export { STORAGE_KEY };
