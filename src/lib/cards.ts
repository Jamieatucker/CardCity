import { shuffle, type RandomSource } from "@/lib/random";

export const SUITS = ["spades", "hearts", "diamonds", "clubs"] as const;
export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;

export type Suit = (typeof SUITS)[number];
export type Rank = (typeof RANKS)[number];

export interface Card {
  suit: Suit;
  rank: Rank;
}

const SUIT_SYMBOL: Record<Suit, string> = {
  spades: "♠",
  hearts: "♥",
  diamonds: "♦",
  clubs: "♣",
};

export function suitSymbol(suit: Suit): string {
  return SUIT_SYMBOL[suit];
}

export function isRedSuit(suit: Suit): boolean {
  return suit === "hearts" || suit === "diamonds";
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ suit, rank });
    }
  }
  return deck;
}

/** One shuffled 52-card shoe. User and CPU are dealt from this same shoe. */
export function shuffledShoe(source: RandomSource): Card[] {
  return shuffle(createDeck(), source);
}

export function rankValue(rank: Rank): number {
  switch (rank) {
    case "A":
      return 14;
    case "K":
      return 13;
    case "Q":
      return 12;
    case "J":
      return 11;
    default:
      return Number(rank);
  }
}

export function isTenValue(card: Card): boolean {
  return card.rank === "10" || card.rank === "J" || card.rank === "Q" || card.rank === "K";
}

export function cardLabel(card: Card): string {
  return `${card.rank}${suitSymbol(card.suit)}`;
}

export function sameMultiset(left: readonly Card[], right: readonly Card[]): boolean {
  const key = (card: Card) => `${card.rank}-${card.suit}`;
  const tally = new Map<string, number>();
  for (const card of left) tally.set(key(card), (tally.get(key(card)) ?? 0) + 1);
  for (const card of right) {
    const next = (tally.get(key(card)) ?? 0) - 1;
    if (next < 0) return false;
    tally.set(key(card), next);
  }
  for (const count of tally.values()) {
    if (count !== 0) return false;
  }
  return true;
}
