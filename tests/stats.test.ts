import { describe, expect, it } from "vitest";
import { actPoker, startPoker } from "@/games/session";
import { summarize } from "@/lib/stats";
import { deserializeVault, emptyVault, serializeVault } from "@/lib/vault";
import { sequenceSource } from "@/lib/random";
import type { Card } from "@/lib/cards";
import type { HistoryEntry } from "@/lib/stats";

function entry(partial: Partial<HistoryEntry> & Pick<HistoryEntry, "detail" | "result" | "profit">): HistoryEntry {
  return {
    id: partial.id ?? "t",
    game: partial.game ?? "blackjack",
    result: partial.result,
    detail: partial.detail,
    profit: partial.profit,
    at: partial.at ?? 1,
  };
}

describe("progress stats and saved chips", () => {
  it("counts wins, losses, pushes, win percentage, and the most common detail", () => {
    const summary = summarize([
      entry({ result: "win", detail: "Blackjack", profit: 15 }),
      entry({ result: "win", detail: "Total 20", profit: 10 }),
      entry({ result: "loss", detail: "Bust", profit: -10 }),
      entry({ result: "push", detail: "Total 20", profit: 0 }),
      entry({ game: "roulette", result: "win", detail: "17 red", profit: 10 }),
    ]);
    expect(summary.hands).toBe(5);
    expect(summary.wins).toBe(3);
    expect(summary.losses).toBe(1);
    expect(summary.pushes).toBe(1);
    expect(summary.winPercentage).toBeCloseTo(60);
    expect(summary.net).toBe(25);
    expect(summary.mostCommon).toEqual({ detail: "Total 20", count: 2 });
    expect(summary.byGame.roulette.wins).toBe(1);

    const onlyPoker = summarize(
      [
        entry({ game: "poker", result: "loss", detail: "Fold", profit: -10 }),
        entry({ game: "poker", result: "win", detail: "Pair", profit: 20 }),
      ],
      "poker",
    );
    expect(onlyPoker.hands).toBe(2);
    expect(onlyPoker.winPercentage).toBeCloseTo(50);
    expect(onlyPoker.mostCommon?.detail).toBe("Fold");
  });

  it("returns an empty night as zero and ignores corrupt saves", () => {
    expect(summarize([]).winPercentage).toBe(0);
    expect(summarize([]).mostCommon).toBeNull();
    expect(deserializeVault("nope").chips).toBe(1000);
    expect(deserializeVault(serializeVault({ ...emptyVault(), chips: 640, notice: "hidden" })).chips).toBe(640);
    expect(deserializeVault(serializeVault(emptyVault()))).not.toHaveProperty("notice", "hidden");
  });

  it("records a poker fold from the shared wallet and alternates the button", () => {
    const deck: Card[] = [
      { rank: "A", suit: "spades" },
      { rank: "K", suit: "clubs" },
      { rank: "Q", suit: "diamonds" },
      { rank: "J", suit: "hearts" },
    ];
    const dealt = startPoker(emptyVault(), sequenceSource([]), deck);
    expect(dealt.chips).toBe(990);
    const folded = actPoker(dealt, { type: "fold" }, sequenceSource([5]));
    expect(folded.chips).toBe(990);
    expect(folded.button).toBe(1);
    expect(folded.history[0]).toMatchObject({ game: "poker", result: "loss", detail: "Fold", profit: -10 });
    expect(folded.poker?.paid).toBe(true);
  });
});
