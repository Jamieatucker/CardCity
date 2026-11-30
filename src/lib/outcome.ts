import { BIG_SWING } from "@config/table";
import type { GameId, HistoryEntry } from "@/lib/stats";

/** One settled hand or spin whose chip change is past the big-swing line. */
export function isBigSwing(profit: number): boolean {
  return Math.abs(profit) > BIG_SWING;
}

/** Stack the player held before this result was added to the wallet. */
export function stackBefore(profit: number, balanceAfter: number): number {
  return balanceAfter - profit;
}

/**
 * How much of the pre-hand stack this one result moved.
 * Null when that stack was empty, so the share is not invented.
 */
export function swingShare(profit: number, balanceAfter: number): number | null {
  const before = stackBefore(profit, balanceAfter);
  if (before <= 0) return null;
  return Math.abs(profit) / before;
}

export function latestEntry(history: readonly HistoryEntry[], game: GameId): HistoryEntry | null {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index].game === game) return history[index];
  }
  return null;
}

/** True when this entry is the newest line in the night, so the wallet still matches it. */
export function isFreshest(history: readonly HistoryEntry[], entry: HistoryEntry): boolean {
  return history[history.length - 1]?.id === entry.id;
}
