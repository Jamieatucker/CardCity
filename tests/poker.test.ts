import { describe, expect, it } from "vitest";
import { chooseAction, preflopStrength, withCpu } from "@/games/poker/cpu";
import { applyAction, createPoker } from "@/games/poker/engine";
import { bestHand, straightHigh } from "@/games/poker/evaluator";
import { sequenceSource } from "@/lib/random";
import type { Card, Rank, Suit } from "@/lib/cards";

function c(rank: Rank, suit: Suit): Card {
  return { rank, suit };
}

const quiet = sequenceSource([]);
const flat = sequenceSource([5, 5, 5, 5, 5, 5, 5, 5]);

describe("poker hand rankings", () => {
  it("orders the categories and the wheel", () => {
    expect(straightHigh([14, 13, 12, 11, 10])).toBe(14);
    expect(straightHigh([14, 5, 4, 3, 2])).toBe(5);
    const royal = bestHand([c("A", "hearts"), c("K", "hearts"), c("Q", "hearts"), c("J", "hearts"), c("10", "hearts")]);
    const steel = bestHand([c("A", "spades"), c("2", "spades"), c("3", "spades"), c("4", "spades"), c("5", "spades")]);
    const straight = bestHand([c("9", "clubs"), c("8", "diamonds"), c("7", "hearts"), c("6", "spades"), c("5", "clubs")]);
    const flush = bestHand([c("A", "diamonds"), c("J", "diamonds"), c("8", "diamonds"), c("4", "diamonds"), c("2", "diamonds")]);
    const quads = bestHand([c("9", "clubs"), c("9", "diamonds"), c("9", "hearts"), c("9", "spades"), c("2", "clubs")]);
    const boat = bestHand([c("K", "clubs"), c("K", "diamonds"), c("K", "hearts"), c("4", "spades"), c("4", "clubs")]);
    const worseBoat = bestHand([c("K", "clubs"), c("K", "diamonds"), c("K", "hearts"), c("3", "spades"), c("3", "clubs")]);
    expect(royal.label).toBe("Royal flush");
    expect(royal.score).toBeGreaterThan(steel.score);
    expect(steel.score).toBeGreaterThan(quads.score);
    expect(quads.score).toBeGreaterThan(boat.score);
    expect(boat.score).toBeGreaterThan(worseBoat.score);
    expect(boat.score).toBeGreaterThan(flush.score);
    expect(flush.score).toBeGreaterThan(straight.score);
    expect(straight.label).toBe("Straight");
  });

  it("uses kickers and the best five of seven, including a shared board", () => {
    const better = bestHand([c("A", "spades"), c("K", "hearts"), c("Q", "clubs"), c("J", "diamonds"), c("9", "spades")]);
    const worse = bestHand([c("A", "spades"), c("K", "hearts"), c("Q", "clubs"), c("J", "diamonds"), c("8", "spades")]);
    expect(better.score).toBeGreaterThan(worse.score);

    const twoBetter = bestHand([c("A", "spades"), c("A", "hearts"), c("K", "clubs"), c("K", "diamonds"), c("Q", "spades")]);
    const twoWorse = bestHand([c("A", "spades"), c("A", "hearts"), c("K", "clubs"), c("K", "diamonds"), c("J", "spades")]);
    expect(twoBetter.score).toBeGreaterThan(twoWorse.score);

    const board = [c("A", "hearts"), c("K", "hearts"), c("Q", "hearts"), c("J", "hearts"), c("10", "hearts")];
    const used = bestHand([c("2", "clubs"), c("3", "diamonds"), ...board]);
    expect(used.label).toBe("Royal flush");
  });
});

describe("heads-up hold'em", () => {
  const royalDeck: Card[] = [
    c("A", "hearts"),
    c("2", "clubs"),
    c("K", "hearts"),
    c("7", "diamonds"),
    c("9", "clubs"),
    c("Q", "hearts"),
    c("J", "hearts"),
    c("10", "hearts"),
    c("4", "clubs"),
    c("2", "hearts"),
    c("3", "clubs"),
    c("3", "diamonds"),
  ];

  it("deals a shared shoe, checks down, and awards the royal to the user", () => {
    let state = createPoker({ userStack: 1000, button: 0, source: quiet, deck: royalDeck });
    expect(state.players[0].hole.map((card) => card.rank)).toEqual(["A", "K"]);
    expect(state.players[1].hole.map((card) => card.rank)).toEqual(["2", "7"]);
    expect(() => applyAction(state, 0, { type: "check" })).toThrow(/check/);
    state = applyAction(state, 0, { type: "call" });
    state = applyAction(state, 1, { type: "check" });
    expect(state.street).toBe("flop");
    state = applyAction(state, 1, { type: "check" });
    state = applyAction(state, 0, { type: "check" });
    state = applyAction(state, 1, { type: "check" });
    state = applyAction(state, 0, { type: "check" });
    state = applyAction(state, 1, { type: "check" });
    state = applyAction(state, 0, { type: "check" });
    expect(state.street).toBe("complete");
    expect(state.winners).toEqual([0]);
    expect(state.hands[0]?.label).toBe("Royal flush");
    expect(state.players[0].stack).toBe(1020);
    expect(state.players[1].stack).toBe(980);
  });

  it("gives the blinds to the opponent on a preflop fold and splits an odd pot toward the big blind", () => {
    const folded = applyAction(
      createPoker({
        userStack: 1000,
        button: 0,
        source: quiet,
        deck: [c("A", "spades"), c("K", "clubs"), c("Q", "diamonds"), c("J", "hearts")],
      }),
      0,
      { type: "fold" },
    );
    expect(folded.players[0].stack).toBe(990);
    expect(folded.players[1].stack).toBe(1010);
    expect(folded.pot).toBe(0);

    const tieDeck: Card[] = [
      c("2", "clubs"),
      c("4", "clubs"),
      c("3", "diamonds"),
      c("5", "diamonds"),
      c("6", "clubs"),
      c("A", "hearts"),
      c("K", "hearts"),
      c("Q", "hearts"),
      c("7", "clubs"),
      c("J", "hearts"),
      c("8", "clubs"),
      c("10", "hearts"),
    ];
    let tied = createPoker({ userStack: 15, cpuStack: 100, button: 0, source: quiet, deck: tieDeck });
    tied = applyAction(tied, 0, { type: "call" });
    tied = applyAction(tied, 1, { type: "check" });
    expect(tied.street).toBe("complete");
    expect(tied.winners).toEqual([0, 1]);
    expect(tied.players[0].stack).toBe(17);
    expect(tied.players[1].stack).toBe(98);
  });

  it("raises with aces and folds seven-deuce offsuit to pressure", () => {
    expect(preflopStrength(c("A", "hearts"), c("A", "diamonds"))).toBeGreaterThan(0.9);
    expect(preflopStrength(c("7", "clubs"), c("2", "diamonds"))).toBeLessThan(0.35);

    const aces = createPoker({
      userStack: 1000,
      button: 1,
      source: quiet,
      deck: [c("9", "clubs"), c("A", "spades"), c("8", "diamonds"), c("A", "hearts")],
    });
    expect(chooseAction(aces, 1, sequenceSource([5])).type).toBe("raiseTo");

    let trash = createPoker({
      userStack: 1000,
      button: 0,
      source: quiet,
      deck: [c("A", "spades"), c("7", "clubs"), c("K", "diamonds"), c("2", "diamonds")],
    });
    trash = applyAction(trash, 0, { type: "raiseTo", amount: 200 });
    const decision = chooseAction(trash, 1, sequenceSource([5]));
    expect(decision).toEqual({ type: "fold" });
    const finished = withCpu(trash, sequenceSource([5]));
    expect(finished.street).toBe("complete");
    expect(finished.winners).toEqual([0]);
    expect(finished.players[0].stack).toBe(1020);
  });
});
