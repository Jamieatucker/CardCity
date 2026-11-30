import { describe, expect, it } from "vitest";
import {
  canStartNewMichiganRun,
  legalMichiganPlays,
  playMichiganCard,
  type BonanzaState,
} from "@/games/bonanza/engine";
import { applyMichiganChoice, chooseMichiganPlay, cpuMichigan } from "@/games/bonanza/michiganCpu";
import type { Card, Rank, Suit } from "@/lib/cards";

function c(suit: Suit, rank: Rank): Card {
  return { suit, rank };
}

function baseMichigan(partial: Partial<BonanzaState> & Pick<BonanzaState, "hands" | "turn" | "lead">): BonanzaState {
  return {
    phase: "michigan",
    dealer: 1,
    ante: 10,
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
      kitty: 20,
    },
    widow: [],
    discarded: [],
    pokerHands: [null, null],
    claims: [],
    paid: false,
    startingChips: 1000,
    profit: -100,
    message: "fixture",
    ...partial,
  };
}

describe("bonanza Michigan CPU fixtures", () => {
  it("continues the suit when the house holds the next rank", () => {
    const state = baseMichigan({
      turn: 1,
      lead: { suit: "spades", next: 5 },
      hands: [[c("hearts", "2")], [c("spades", "5"), c("clubs", "9")]],
    });
    const choice = chooseMichiganPlay(state, 1);
    expect(choice).toEqual({ type: "continue", card: c("spades", "5") });
    const next = applyMichiganChoice(state, choice, 1);
    expect(next.hands[1]).toHaveLength(1);
    // Neither seat holds 6♠, so the run stops and the house must open a new color.
    expect(next.lead).toEqual({ suit: "spades", next: 99 });
    expect(next.turn).toBe(1);
  });

  it("opens the opposite color after a stop marker (next: 99)", () => {
    const state = baseMichigan({
      turn: 1,
      lead: { suit: "spades", next: 99 },
      hands: [
        [c("clubs", "4")],
        [c("hearts", "3"), c("hearts", "8"), c("spades", "2")],
      ],
    });
    expect(legalMichiganPlays(state, 1)).toEqual([]);
    expect(canStartNewMichiganRun(state, 1)).toBe(true);
    const choice = chooseMichiganPlay(state, 1);
    expect(choice.type).toBe("new-run");
    if (choice.type !== "new-run") throw new Error("expected new-run");
    // Lowest red opposite of black spades is 3♥, not 8♥.
    expect(choice.card).toEqual(c("hearts", "3"));
    const next = cpuMichigan(state);
    // 3♥ plays; nobody holds 4♥, so the suit stops again on hearts.
    expect(next.lead).toEqual({ suit: "hearts", next: 99 });
    expect(next.hands[1]).toHaveLength(2);
    expect(next.hands[1].some((card) => card.rank === "3" && card.suit === "hearts")).toBe(false);
  });

  it("leads the lowest card when Michigan has no lead yet", () => {
    const state = baseMichigan({
      turn: 1,
      lead: null,
      hands: [[c("diamonds", "K")], [c("clubs", "7"), c("spades", "2"), c("hearts", "9")]],
    });
    const choice = chooseMichiganPlay(state, 1);
    expect(choice).toEqual({ type: "continue", card: c("spades", "2") });
  });

  it("force-leads after a dead stop when no opposite-color card exists", () => {
    const state = baseMichigan({
      turn: 1,
      // Stop on hearts, but house only has black cards — opposite color unavailable,
      // so lowestStarter falls back to lowest any; canStartNewMichiganRun stays true.
      lead: { suit: "hearts", next: 99 },
      hands: [[c("diamonds", "4")], [c("spades", "6"), c("clubs", "3")]],
    });
    const choice = chooseMichiganPlay(state, 1);
    expect(choice.type).toBe("new-run");
    if (choice.type !== "new-run") throw new Error("expected new-run");
    expect(choice.card).toEqual(c("clubs", "3"));
  });

  it("marks empty when the house hand is already clear", () => {
    const state = baseMichigan({
      turn: 1,
      lead: { suit: "clubs", next: 99 },
      hands: [[c("spades", "A")], []],
    });
    const choice = chooseMichiganPlay(state, 1);
    expect(choice).toEqual({ type: "empty" });
    const next = applyMichiganChoice(state, choice, 1);
    expect(next.phase).toBe("done");
  });

  it("rejects continuing with the wrong suit on a live lead", () => {
    const state = baseMichigan({
      turn: 0,
      lead: { suit: "diamonds", next: 8 },
      hands: [[c("clubs", "8"), c("diamonds", "8")], [c("spades", "2")]],
    });
    expect(() => playMichiganCard(state, c("clubs", "8"))).toThrow(/8♦|Play the/);
    const legal = legalMichiganPlays(state, 0);
    expect(legal).toEqual([c("diamonds", "8")]);
  });
});
