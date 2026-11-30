import { describe, expect, it } from "vitest";
import { isBigSwing, isFreshest, latestEntry, stackBefore, swingShare } from "@/lib/outcome";
import type { HistoryEntry } from "@/lib/stats";

function entry(id: string, game: HistoryEntry["game"], profit: number): HistoryEntry {
  return { id, game, result: profit > 0 ? "win" : profit < 0 ? "loss" : "push", detail: id, profit, at: 1 };
}

describe("round results", () => {
  it("treats a swing past $500 as a big hand and leaves $500 itself ordinary", () => {
    expect(isBigSwing(500)).toBe(false);
    expect(isBigSwing(-500)).toBe(false);
    expect(isBigSwing(501)).toBe(true);
    expect(isBigSwing(-750)).toBe(true);
    expect(isBigSwing(0)).toBe(false);
  });

  it("measures the swing against the stack from before the hand", () => {
    expect(stackBefore(750, 1750)).toBe(1000);
    expect(stackBefore(-600, 400)).toBe(1000);
    expect(swingShare(750, 1750)).toBeCloseTo(0.75);
    expect(swingShare(-600, 400)).toBeCloseTo(0.6);
    expect(swingShare(100, 100)).toBeNull();
  });

  it("finds the newest entry for one game", () => {
    const history = [entry("a", "blackjack", 10), entry("b", "roulette", -10), entry("c", "blackjack", 20)];
    expect(latestEntry(history, "blackjack")?.id).toBe("c");
    expect(latestEntry(history, "poker")).toBeNull();
    expect(isFreshest(history, history[2])).toBe(true);
    expect(isFreshest(history, history[0])).toBe(false);
  });
});