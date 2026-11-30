import { describe, expect, it } from "vitest";
import {
  bestSequence,
  dealBonanza,
  keepHand,
  playMichiganCard,
  takeWidow,
} from "@/games/bonanza/engine";
import { advanceCpu } from "@/games/bonanza/michiganCpu";
import { startBonanza, bonanzaKeepHand } from "@/games/session";
import { createJokerDeck, type Card, type Rank, type Suit } from "@/lib/cards";
import { emptyVault } from "@/lib/vault";
import { mulberry32, sequenceSource } from "@/lib/random";

function c(suit: Suit, rank: Rank): Card {
  return { suit, rank };
}

const joker: Card = { suit: "joker", rank: "joker" };

describe("bonanza board game", () => {
  it("antes ten pots and deals every card including the widow", () => {
    const state = dealBonanza({
      ante: 10,
      dealer: 0,
      startingChips: 1000,
      source: sequenceSource([1]),
      deck: createJokerDeck(),
    });
    expect(state.pots.joker).toBe(20);
    expect(state.pots.kitty).toBe(20);
    expect(state.profit).toBe(-100);
    expect(state.hands[0].length + state.hands[1].length + state.widow.length).toBe(53);
    expect(state.widow.length).toBeGreaterThan(0);
    expect(state.phase).toBe("widow");
  });

  it("ranks a natural sequence ahead of a joker-assisted sequence of the same high card", () => {
    const natural = bestSequence([c("spades", "9"), c("spades", "10"), c("spades", "J")]);
    const assisted = bestSequence([c("hearts", "10"), c("hearts", "J"), joker]);
    expect(natural?.natural).toBe(true);
    expect(assisted?.natural).toBe(false);
    expect(natural!.high).toBe(assisted!.high);
  });

  it("lets the dealer keep the widow choice, then reaches Michigan", () => {
    let state = dealBonanza({
      ante: 10,
      dealer: 0,
      startingChips: 1000,
      source: sequenceSource([1]),
      deck: createJokerDeck(),
    });
    state = keepHand(state);
    expect(state.phase).toBe("michigan");
    expect(state.claims.length).toBeGreaterThan(0);
    expect(state.pokerHands[0]).not.toBeNull();
  });

  it("pays a money card pot during Michigan", () => {
    const state = {
      ...dealBonanza({
        ante: 10,
        dealer: 0,
        startingChips: 1000,
        source: sequenceSource([1]),
        deck: createJokerDeck(),
      }),
      phase: "michigan" as const,
      turn: 0 as const,
      lead: null,
      hands: [
        [c("spades", "A")],
        [c("clubs", "3"), c("clubs", "4"), c("clubs", "5")],
      ] as [Card[], Card[]],
      pots: {
        joker: 0,
        queenJack: 0,
        sequence: 0,
        tenTwo: 0,
        poker: 0,
        aceSpades: 20,
        kingHearts: 20,
        queenDiamonds: 20,
        jackClubs: 20,
        kitty: 20,
      },
      claims: [] as string[],
      profit: -100,
      discarded: [] as Card[],
      widow: [] as Card[],
      pokerHands: [null, null] as [null, null],
      paid: false,
      message: "test",
    };

    const afterAce = playMichiganCard(state, c("spades", "A"));
    expect(afterAce.pots.aceSpades).toBe(0);
    expect(afterAce.pots.kitty).toBe(0);
    // -100 ante, +20 A♠, +20 kitty, +30 for three house cards left.
    expect(afterAce.profit).toBe(-30);
    expect(afterAce.hands[0]).toHaveLength(0);
    expect(afterAce.phase).toBe("done");
  });

  it("updates the vault wallet when Bonanza is dealt", () => {
    const source = mulberry32(42);
    let vault = startBonanza(emptyVault(), source);
    expect(vault.bonanza).not.toBeNull();
    expect(vault.chips).toBe(900);
    if (vault.bonanza?.phase === "widow" && vault.bonanza.dealer === 0) {
      vault = bonanzaKeepHand(vault, source);
    } else if (vault.bonanza?.phase === "widow" && vault.bonanza.dealer === 1) {
      vault = { ...vault, bonanza: advanceCpu(vault.bonanza, source) };
    }
    expect(["michigan", "done"]).toContain(vault.bonanza?.phase);
  });

  it("rejects a deal when the wallet cannot cover the board ante", () => {
    const vault = { ...emptyVault(), chips: 50 };
    const next = startBonanza(vault, sequenceSource([1]));
    expect(next.notice).toMatch(/enough chips/i);
    expect(next.bonanza).toBeNull();
  });

  it("discards the previous hand when the dealer takes the widow", () => {
    let state = dealBonanza({
      ante: 10,
      dealer: 0,
      startingChips: 1000,
      source: sequenceSource([1]),
      deck: createJokerDeck(),
    });
    const originalCount = state.hands[0].length;
    const widowCount = state.widow.length;
    state = takeWidow(state);
    expect(state.hands[0].length).toBe(widowCount);
    expect(state.discarded.length).toBeGreaterThanOrEqual(originalCount);
    expect(state.phase).toBe("michigan");
  });
});
