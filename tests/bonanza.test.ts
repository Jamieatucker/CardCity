import { describe, expect, it } from "vitest";
import {
  beginClaims,
  bestSequence,
  callClaim,
  dealBonanza,
  keepHand,
  normalizeBonanzaState,
  nextCardAlreadyPlayed,
  playMichiganCard,
  snoozeClaim,
  takeWidow,
} from "@/games/bonanza/engine";
import { advanceCpu } from "@/games/bonanza/michiganCpu";
import { startBonanza, bonanzaKeepHand, setBonanzaPlayers } from "@/games/session";
import { createJokerDeck, type Card, type Rank, type Suit } from "@/lib/cards";
import { emptyVault } from "@/lib/vault";
import { mulberry32, sequenceSource } from "@/lib/random";

function c(suit: Suit, rank: Rank): Card {
  return { suit, rank };
}

const joker: Card = { suit: "joker", rank: "joker" };

describe("bonanza board game", () => {
  it("requires 4–6 players and antes every pot from each seat", () => {
    const state = dealBonanza({
      ante: 10,
      dealer: 0,
      playerCount: 4,
      startingChips: 1000,
      source: sequenceSource([1]),
      deck: createJokerDeck(),
    });
    expect(state.playerCount).toBe(4);
    expect(state.hands).toHaveLength(4);
    expect(state.pots.joker).toBe(40);
    expect(state.pots.kitty).toBe(40);
    expect(state.profit).toBe(-100);
    expect(state.hands.reduce((sum, hand) => sum + hand.length, 0) + state.widow.length).toBe(53);
  });

  it("rejects tables smaller than four", () => {
    expect(() =>
      dealBonanza({
        ante: 10,
        dealer: 0,
        playerCount: 3 as 4,
        startingChips: 1000,
        source: sequenceSource([1]),
        deck: createJokerDeck(),
      }),
    ).toThrow(/4 to 6/);
  });

  it("normalizes a saved mid-claims hand (playerCount + claimStep)", () => {
    const dealt = dealBonanza({
      ante: 10,
      dealer: 1,
      playerCount: 5,
      startingChips: 1000,
      source: sequenceSource([1]),
      deck: createJokerDeck(),
    });
    const raw = {
      ...dealt,
      phase: "claims" as const,
      claimStep: 3,
      claimWaiting: true,
      playerCount: undefined,
    };
    const normalized = normalizeBonanzaState(raw);
    expect(normalized?.playerCount).toBe(5);
    expect(normalized?.claimStep).toBe(3);
    expect(normalized?.claimWaiting).toBe(true);
    expect(normalizeBonanzaState(null)).toBeNull();
  });

  it("ranks a natural sequence ahead of a joker-assisted sequence of the same high card", () => {
    const natural = bestSequence([c("spades", "9"), c("spades", "10"), c("spades", "J")]);
    const assisted = bestSequence([c("hearts", "10"), c("hearts", "J"), joker]);
    expect(natural?.natural).toBe(true);
    expect(assisted?.natural).toBe(false);
    expect(natural!.high).toBe(assisted!.high);
  });

  it("paces claim pots so the user can call or snooze", () => {
    let state = dealBonanza({
      ante: 10,
      dealer: 0,
      playerCount: 4,
      startingChips: 1000,
      source: sequenceSource([1]),
      deck: createJokerDeck(),
    });
    // Force joker into user hand for a waiting claim.
    state = {
      ...keepHand(state),
      hands: state.hands.map((hand, seat) => (seat === 0 ? [joker, ...hand.filter((card) => card.rank !== "joker")] : hand)),
    };
    state = beginClaims(state);
    expect(state.phase).toBe("claims");
    expect(state.claimWaiting).toBe(true);
    state = snoozeClaim(state);
    expect(state.claims.some((line) => /Joker/i.test(line))).toBe(true);
  });

  it("lets the dealer keep the widow, then reaches claims or Michigan", () => {
    let state = dealBonanza({
      ante: 10,
      dealer: 0,
      playerCount: 4,
      startingChips: 1000,
      source: sequenceSource([1]),
      deck: createJokerDeck(),
    });
    state = keepHand(state);
    expect(["claims", "michigan"]).toContain(state.phase);
  });

  it("returns the same seat when the next Michigan card was already played", () => {
    const state = {
      ...dealBonanza({
        ante: 10,
        dealer: 0,
        playerCount: 4,
        startingChips: 1000,
        source: sequenceSource([1]),
        deck: createJokerDeck(),
      }),
      phase: "michigan" as const,
      turn: 0,
      lead: { suit: "spades" as const, next: 4 },
      awaiting: { suit: "spades" as const, next: 4 },
      hands: [
        [c("spades", "4"), c("hearts", "2")],
        [c("clubs", "3")],
        [c("diamonds", "6")],
        [c("hearts", "9")],
      ],
      discarded: [c("spades", "5")],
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
      claims: [] as string[],
      profit: -100,
      widow: [] as Card[],
      pokerHands: [null, null, null, null],
      paid: false,
      message: "test",
      lastPlayed: null,
      claimStep: 5,
      claimWaiting: false,
    };
    expect(nextCardAlreadyPlayed({ ...state, lead: { suit: "spades", next: 5 } })).toBe(true);
    const after = playMichiganCard(state, c("spades", "4"));
    expect(after.turn).toBe(0);
    expect(after.lead?.next).toBe(99);
  });

  it("updates the vault wallet when Bonanza is dealt for four players", () => {
    const source = mulberry32(42);
    let vault = setBonanzaPlayers(emptyVault(), 4);
    vault = startBonanza(vault, source, undefined, 4);
    expect(vault.bonanza).not.toBeNull();
    expect(vault.chips).toBe(900);
    expect(vault.bonanza?.playerCount).toBe(4);
    if (vault.bonanza?.phase === "widow" && vault.bonanza.dealer === 0) {
      vault = bonanzaKeepHand(vault, source);
    } else if (vault.bonanza?.phase === "widow") {
      vault = { ...vault, bonanza: advanceCpu(vault.bonanza, source) };
    }
    expect(["claims", "michigan", "done", "widow"]).toContain(vault.bonanza?.phase);
  });

  it("rejects a deal when the wallet cannot cover the board ante", () => {
    const vault = { ...emptyVault(), chips: 50, bonanzaPlayers: 4 as const };
    const next = startBonanza(vault, sequenceSource([1]), undefined, 4);
    expect(next.notice).toMatch(/enough chips/i);
    expect(next.bonanza).toBeNull();
  });

  it("discards the previous hand when the dealer takes the widow", () => {
    let state = dealBonanza({
      ante: 10,
      dealer: 0,
      playerCount: 4,
      startingChips: 1000,
      source: sequenceSource([1]),
      deck: createJokerDeck(),
    });
    const originalCount = state.hands[0].length;
    const widowCount = state.widow.length;
    state = takeWidow(state);
    expect(state.hands[0].length).toBe(widowCount);
    expect(state.discarded.length).toBeGreaterThanOrEqual(originalCount);
  });

  it("awards a called joker pot to the user", () => {
    let state = dealBonanza({
      ante: 10,
      dealer: 1,
      playerCount: 4,
      startingChips: 1000,
      source: mulberry32(7),
      deck: createJokerDeck(),
    });
    state = {
      ...state,
      phase: "claims",
      claimStep: 0,
      claimWaiting: true,
      hands: state.hands.map((hand, seat) => {
        const without = hand.filter((card) => card.rank !== "joker");
        return seat === 0 ? [joker, ...without] : without;
      }),
      pots: { ...state.pots, joker: 40 },
      profit: -100,
    };
    state = callClaim(state);
    expect(state.pots.joker).toBe(0);
    expect(state.profit).toBe(-60);
  });
});
