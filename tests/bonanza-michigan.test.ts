import { describe, expect, it } from "vitest";
import {
  canStartNewMichiganRun,
  dealBonanza,
  legalMichiganPlays,
  playMichiganCard,
  type BonanzaState,
} from "@/games/bonanza/engine";
import { applyMichiganChoice, chooseMichiganPlay, cpuMichigan } from "@/games/bonanza/michiganCpu";
import { createJokerDeck, type Card, type Rank, type Suit } from "@/lib/cards";
import { sequenceSource } from "@/lib/random";

function c(suit: Suit, rank: Rank): Card {
  return { suit, rank };
}

function baseMichigan(partial: Partial<BonanzaState> & Pick<BonanzaState, "hands" | "turn" | "lead">): BonanzaState {
  const dealt = dealBonanza({
    ante: 10,
    dealer: 1,
    playerCount: 4,
    startingChips: 1000,
    source: sequenceSource([1]),
    deck: createJokerDeck(),
  });
  return {
    ...dealt,
    phase: "michigan",
    claimStep: 5,
    claimWaiting: false,
    lastPlayed: null,
    awaiting: partial.lead && partial.lead.next < 99 ? { suit: partial.lead.suit, next: partial.lead.next } : null,
    pots: {
      joker: 0,
      queenJack: 0,
      sequence: 0,
      tenTwo: 0,
      poker: 0,
      aceSpades: 0,
      kingHearts: 0,
      queenDiamonds: 0,
      jackClubs: 0,
      kitty: 40,
    },
    claims: [],
    profit: -100,
    discarded: [],
    widow: [],
    pokerHands: [null, null, null, null],
    paid: false,
    message: "fixture",
    ...partial,
  };
}

describe("bonanza Michigan CPU fixtures", () => {
  it("continues the suit when the house holds the next rank", () => {
    const state = baseMichigan({
      turn: 1,
      lead: { suit: "spades", next: 5 },
      hands: [[c("hearts", "2")], [c("spades", "5"), c("clubs", "9")], [c("diamonds", "3")], [c("hearts", "8")]],
    });
    const choice = chooseMichiganPlay(state, 1);
    expect(choice).toEqual({ type: "continue", card: c("spades", "5") });
    const next = applyMichiganChoice(state, choice, 1);
    expect(next.hands[1]).toHaveLength(1);
  });

  it("opens the opposite color after a stop marker (next: 99)", () => {
    const state = baseMichigan({
      turn: 1,
      lead: { suit: "spades", next: 99 },
      hands: [
        [c("clubs", "4")],
        [c("hearts", "3"), c("hearts", "8"), c("spades", "2")],
        [c("diamonds", "5")],
        [c("clubs", "9")],
      ],
    });
    expect(legalMichiganPlays(state, 1)[0]).toEqual(c("hearts", "3"));
    const choice = chooseMichiganPlay(state, 1);
    expect(["new-run", "continue"]).toContain(choice.type);
    if (choice.type !== "new-run" && choice.type !== "continue") throw new Error("expected lead");
    expect(choice.card).toEqual(c("hearts", "3"));
    const next = cpuMichigan(state);
    expect(next.lastPlayed).toEqual(c("hearts", "3"));
  });

  it("leads the lowest card when Michigan has no lead yet", () => {
    const state = baseMichigan({
      turn: 1,
      lead: null,
      hands: [[c("diamonds", "K")], [c("clubs", "7"), c("spades", "2"), c("hearts", "9")], [c("hearts", "4")], [c("diamonds", "5")]],
    });
    const choice = chooseMichiganPlay(state, 1);
    expect(choice).toEqual({ type: "continue", card: c("spades", "2") });
  });

  it("keeps the same seat when the next card was already discarded", () => {
    const state = baseMichigan({
      turn: 0,
      lead: { suit: "hearts", next: 5 },
      discarded: [c("hearts", "6")],
      hands: [[c("hearts", "5"), c("clubs", "2")], [c("spades", "3")], [c("diamonds", "4")], [c("clubs", "9")]],
    });
    const next = playMichiganCard(state, c("hearts", "5"));
    expect(next.turn).toBe(0);
    expect(next.lead?.next).toBe(99);
  });

  it("rejects continuing with the wrong suit on a live lead", () => {
    const state = baseMichigan({
      turn: 0,
      lead: { suit: "diamonds", next: 8 },
      hands: [[c("clubs", "8"), c("diamonds", "8")], [c("spades", "2")], [c("hearts", "3")], [c("clubs", "4")]],
    });
    expect(() => playMichiganCard(state, c("clubs", "8"))).toThrow(/8♦|Play the/);
    const legal = legalMichiganPlays(state, 0);
    expect(legal).toEqual([c("diamonds", "8")]);
  });
});
