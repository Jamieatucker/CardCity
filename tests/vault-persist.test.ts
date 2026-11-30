import { describe, expect, it } from "vitest";
import { STORAGE_KEY } from "@config/table";
import { dealBonanza, keepHand } from "@/games/bonanza/engine";
import { createJokerDeck } from "@/lib/cards";
import { sequenceSource } from "@/lib/random";
import { deserializeVault, emptyVault, loadVaultAsync, persistVault, serializeVault } from "@/lib/vault";
import { memoryVaultIdb } from "@/lib/vaultIdb";

function memoryStorage(seed: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(seed));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key) {
      map.delete(key);
    },
    setItem(key, value) {
      map.set(key, value);
    },
  } as Storage;
}

describe("vault localStorage + IndexedDB persistence", () => {
  it("mirrors saves into IndexedDB while localStorage works", async () => {
    const storage = memoryStorage();
    const idb = memoryVaultIdb();
    const vault = { ...emptyVault(), chips: 777 };
    const result = await persistVault(storage, vault, idb);
    expect(result).toEqual({ localStorage: true, indexedDB: true });
    expect(storage.getItem(STORAGE_KEY)).toBe(serializeVault(vault));
    expect(await idb.get(STORAGE_KEY)).toBe(serializeVault(vault));
  });

  it("falls back to IndexedDB when localStorage is empty", async () => {
    const storage = memoryStorage();
    const idb = memoryVaultIdb({ [STORAGE_KEY]: serializeVault({ ...emptyVault(), chips: 424 }) });
    const loaded = await loadVaultAsync(storage, idb);
    expect(loaded.chips).toBe(424);
  });

  it("restores Bonanza seat count and claim step after a mid-claims refresh", async () => {
    const dealt = dealBonanza({
      ante: 10,
      dealer: 0,
      playerCount: 6,
      startingChips: 1000,
      source: sequenceSource([1]),
      deck: createJokerDeck(),
    });
    const claims = {
      ...keepHand(dealt),
      claimStep: 2,
      claimWaiting: true,
      message: "Calling Sequence.",
    };
    const vault = {
      ...emptyVault(),
      bonanzaPlayers: 4 as const,
      bonanza: claims,
    };
    const storage = memoryStorage({ [STORAGE_KEY]: serializeVault(vault) });
    const loaded = deserializeVault(storage.getItem(STORAGE_KEY));
    expect(loaded.bonanzaPlayers).toBe(6);
    expect(loaded.bonanza?.playerCount).toBe(6);
    expect(loaded.bonanza?.phase).toBe("claims");
    expect(loaded.bonanza?.claimStep).toBe(2);
    expect(loaded.bonanza?.claimWaiting).toBe(true);

    const idb = memoryVaultIdb();
    await persistVault(storage, loaded, idb);
    const again = await loadVaultAsync(memoryStorage(), idb);
    // localStorage empty → IndexedDB fallback still restores claim progress
    expect(again.bonanza?.claimStep).toBe(2);
    expect(again.bonanzaPlayers).toBe(6);
  });

  it("still saves to IndexedDB when localStorage throws a quota error", async () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("QuotaExceededError");
      },
      removeItem: () => undefined,
    } as Pick<Storage, "getItem" | "setItem" | "removeItem">;
    const idb = memoryVaultIdb();
    const vault = { ...emptyVault(), chips: 333 };
    const result = await persistVault(storage, vault, idb);
    expect(result.localStorage).toBe(false);
    expect(result.indexedDB).toBe(true);
    const loaded = await loadVaultAsync(memoryStorage(), idb);
    expect(loaded.chips).toBe(333);
  });
});
