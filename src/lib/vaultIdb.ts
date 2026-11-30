import { IDB_NAME, IDB_STORE, STORAGE_KEY } from "@config/table";

export interface VaultIdb {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available"));
      return;
    }
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open IndexedDB"));
  });
}

/** Browser IndexedDB adapter for the vault JSON string. */
export function browserVaultIdb(): VaultIdb {
  return {
    async get(key) {
      const db = await openDb();
      try {
        return await new Promise<string | null>((resolve, reject) => {
          const tx = db.transaction(IDB_STORE, "readonly");
          const request = tx.objectStore(IDB_STORE).get(key);
          request.onsuccess = () => {
            const value = request.result;
            resolve(typeof value === "string" ? value : null);
          };
          request.onerror = () => reject(request.error ?? new Error("IndexedDB read failed"));
        });
      } finally {
        db.close();
      }
    },
    async set(key, value) {
      const db = await openDb();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(IDB_STORE, "readwrite");
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed"));
          tx.objectStore(IDB_STORE).put(value, key);
        });
      } finally {
        db.close();
      }
    },
  };
}

/** In-memory stand-in for unit tests. */
export function memoryVaultIdb(seed: Record<string, string> = {}): VaultIdb {
  const map = new Map(Object.entries(seed));
  return {
    async get(key) {
      return map.get(key) ?? null;
    },
    async set(key, value) {
      map.set(key, value);
    },
  };
}

export function vaultIdbKey(): string {
  return STORAGE_KEY;
}
