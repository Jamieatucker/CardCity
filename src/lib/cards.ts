import { shuffle, type RandomSource } from "@/lib/random";

export const SUITS = ["spades", "hearts", "diamonds", "clubs"] as const;
export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;

export type Suit = (typeof SUITS)[number];
export type Rank = (typeof RANKS)[number];

export interface StandardCard {
  suit: Suit;
  rank: Rank;
}

export interface JokerCard {
  suit: "joker";
  rank: "joker";
}

export type Card = StandardCard | JokerCard;

const SUIT_SYMBOL: Record<Suit, string> = {
  spades: "♠",
  hearts: "♥",
  diamonds: "♦",
  clubs: "♣",
};

export function isJoker(card: Card): card is JokerCard {
  return card.rank === "joker";
}

export function isStandardCard(card: Card): card is StandardCard {
  return !isJoker(card);
}

export function suitSymbol(suit: Suit | "joker"): string {
  if (suit === "joker") return "★";
  return SUIT_SYMBOL[suit];
}

export function isRedSuit(suit: Suit | "joker"): boolean {
  return suit === "hearts" || suit === "diamonds";
}

export function createDeck(): StandardCard[] {
  const deck: StandardCard[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ suit, rank });
    }
  }
  return deck;
}

export function createJokerDeck(): Card[] {
  return [...createDeck(), { suit: "joker", rank: "joker" }];
}

/** One shuffled 52-card shoe. User and CPU are dealt from this same shoe. */
export function shuffledShoe(source: RandomSource): StandardCard[] {
  return shuffle(createDeck(), source);
}

/** 52 cards plus one joker, shuffled once for Bonanza. */
export function shuffledJokerShoe(source: RandomSource): Card[] {
  return shuffle(createJokerDeck(), source);
}

export function rankValue(rank: Rank | "joker"): number {
  switch (rank) {
    case "joker":
      return 0;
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
  if (isJoker(card)) return false;
  return card.rank === "10" || card.rank === "J" || card.rank === "Q" || card.rank === "K";
}

export function cardLabel(card: Card): string {
  if (isJoker(card)) return "Joker";
  return `${card.rank}${suitSymbol(card.suit)}`;
}

export function cardKey(card: Card): string {
  return `${card.rank}-${card.suit}`;
}

export function sameMultiset(left: readonly Card[], right: readonly Card[]): boolean {
  const tally = new Map<string, number>();
  for (const card of left) tally.set(cardKey(card), (tally.get(cardKey(card)) ?? 0) + 1);
  for (const card of right) {
    const next = (tally.get(cardKey(card)) ?? 0) - 1;
    if (next < 0) return false;
    tally.set(cardKey(card), next);
  }
  for (const count of tally.values()) {
    if (count !== 0) return false;
  }
  return true;
}

export function findCard(hand: readonly Card[], suit: Suit, rank: Rank): Card | undefined {
  return hand.find((card) => isStandardCard(card) && card.suit === suit && card.rank === rank);
}

export function removeCard(hand: readonly Card[], target: Card): Card[] {
  const key = cardKey(target);
  let removed = false;
  return hand.filter((card) => {
    if (!removed && cardKey(card) === key) {
      removed = true;
      return false;
    }
    return true;
  });
}
