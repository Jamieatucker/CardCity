import { MIN_BET } from "@config/table";
import { isTenValue, shuffledShoe, type Card } from "@/lib/cards";
import type { RandomSource } from "@/lib/random";

export interface HandTotal {
  best: number;
  soft: boolean;
  bust: boolean;
}

export type BjResult = "win" | "loss" | "push" | "blackjack";

export interface BjHand {
  cards: Card[];
  bet: number;
  stood: boolean;
  result: BjResult | null;
  /** Chips returned to the player, including the stake. Zero on a loss. */
  payout: number;
}

export interface BlackjackState {
  deck: Card[];
  hands: BjHand[];
  /** Index of the hand waiting for a decision. -1 when the round is over. */
  active: number;
  dealer: Card[];
  phase: "player" | "done";
  paid: boolean;
  /** Naturals pay 3:2 only on the original two cards, never after a split. */
  canNatural: boolean;
  message: string;
}

export type BjAction = "hit" | "stand" | "double" | "split";

export function blackjackTotal(cards: readonly Card[]): HandTotal {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.rank === "A") {
      aces += 1;
      total += 1;
    } else if (isTenValue(card)) {
      total += 10;
    } else {
      total += Number(card.rank);
    }
  }
  let soft = false;
  if (aces > 0 && total + 10 <= 21) {
    total += 10;
    soft = true;
  }
  return { best: total, soft, bust: total > 21 };
}

export function totalLabel(cards: readonly Card[]): string {
  const total = blackjackTotal(cards);
  if (total.bust) return `Bust ${total.best}`;
  if (total.soft) return `Soft ${total.best}`;
  return String(total.best);
}

export function sumBets(state: BlackjackState): number {
  return state.hands.reduce((sum, hand) => sum + hand.bet, 0);
}

function draw(deck: Card[]): Card {
  const card = deck.shift();
  if (!card) throw new Error("The shoe is empty");
  return card;
}

function isNatural(cards: readonly Card[]): boolean {
  return cards.length === 2 && blackjackTotal(cards).best === 21;
}

function settle(state: BlackjackState, message?: string): void {
  const dealerTotal = blackjackTotal(state.dealer);
  const dealerNatural = state.canNatural && isNatural(state.dealer);
  const notes: string[] = [];

  for (const hand of state.hands) {
    const total = blackjackTotal(hand.cards);
    const playerNatural = state.canNatural && isNatural(hand.cards);
    if (total.bust) {
      hand.result = "loss";
      hand.payout = 0;
      notes.push("Bust");
    } else if (playerNatural && dealerNatural) {
      hand.result = "push";
      hand.payout = hand.bet;
      notes.push("Push");
    } else if (playerNatural) {
      hand.result = "blackjack";
      hand.payout = (hand.bet * 5) / 2;
      notes.push("Blackjack");
    } else if (dealerNatural || (!dealerTotal.bust && dealerTotal.best > total.best)) {
      hand.result = "loss";
      hand.payout = 0;
      notes.push("Lose");
    } else if (dealerTotal.bust || total.best > dealerTotal.best) {
      hand.result = "win";
      hand.payout = hand.bet * 2;
      notes.push("Win");
    } else {
      hand.result = "push";
      hand.payout = hand.bet;
      notes.push("Push");
    }
    hand.stood = true;
  }

  state.phase = "done";
  state.active = -1;
  state.message = message ?? notes.join(" · ");
}

function playDealer(state: BlackjackState): void {
  const everyHandBusted = state.hands.every((hand) => blackjackTotal(hand.cards).bust);
  if (!everyHandBusted) {
    while (blackjackTotal(state.dealer).best < 17) {
      state.dealer.push(draw(state.deck));
    }
  }
  settle(state);
}

function advance(state: BlackjackState): void {
  let index = state.active;
  while (index < state.hands.length && state.hands[index].stood) index += 1;
  if (index < state.hands.length) {
    state.active = index;
    state.message = state.hands.length > 1 ? `Playing hand ${index + 1}.` : "Your move.";
    return;
  }
  state.active = -1;
  playDealer(state);
}

function peek(state: BlackjackState): void {
  const playerNatural = isNatural(state.hands[0].cards);
  const dealerNatural = isNatural(state.dealer);
  if (dealerNatural) {
    settle(state, playerNatural ? "Two blackjacks. Push." : "Dealer blackjack.");
    return;
  }
  if (playerNatural) settle(state, "Blackjack pays 3 to 2.");
}

export function createBlackjack(bet: number, source: RandomSource, deck?: Card[]): BlackjackState {
  if (!Number.isInteger(bet) || bet < MIN_BET || bet % 2 !== 0) {
    throw new Error("Blackjack bets are even integers of at least 10");
  }
  const shoe = deck ? deck.map((card) => ({ ...card })) : shuffledShoe(source);
  const playerFirst = draw(shoe);
  const dealerUp = draw(shoe);
  const playerSecond = draw(shoe);
  const dealerHole = draw(shoe);
  const state: BlackjackState = {
    deck: shoe,
    hands: [{ cards: [playerFirst, playerSecond], bet, stood: false, result: null, payout: 0 }],
    active: 0,
    dealer: [dealerUp, dealerHole],
    phase: "player",
    paid: false,
    canNatural: true,
    message: "Your move.",
  };
  peek(state);
  return state;
}

function requireLive(state: BlackjackState): BjHand {
  if (state.phase !== "player" || state.active < 0) throw new Error("This hand is already over");
  return state.hands[state.active];
}

export function legalActions(state: BlackjackState, availableChips: number): BjAction[] {
  if (state.phase !== "player" || state.active < 0) return [];
  const hand = state.hands[state.active];
  if (hand.stood) return [];
  const actions: BjAction[] = ["hit", "stand"];
  if (hand.cards.length === 2 && availableChips >= hand.bet) actions.push("double");
  if (
    state.hands.length === 1 &&
    hand.cards.length === 2 &&
    hand.cards[0].rank === hand.cards[1].rank &&
    availableChips >= hand.bet
  ) {
    actions.push("split");
  }
  return actions;
}

export function hit(state: BlackjackState): BlackjackState {
  const next = structuredClone(state);
  const hand = requireLive(next);
  hand.cards.push(draw(next.deck));
  const total = blackjackTotal(hand.cards);
  if (total.bust || total.best === 21) {
    hand.stood = true;
    next.message = total.bust ? "Bust." : "Twenty-one.";
    advance(next);
  } else {
    next.message = "Hit or stand.";
  }
  return next;
}

export function stand(state: BlackjackState): BlackjackState {
  const next = structuredClone(state);
  const hand = requireLive(next);
  hand.stood = true;
  next.message = "Stand.";
  advance(next);
  return next;
}

export function doubleDown(state: BlackjackState, availableChips: number): BlackjackState {
  const next = structuredClone(state);
  const hand = requireLive(next);
  if (hand.cards.length !== 2) throw new Error("You can double the first two cards only");
  if (availableChips < hand.bet) throw new Error("Not enough chips to double");
  hand.bet *= 2;
  hand.cards.push(draw(next.deck));
  hand.stood = true;
  const total = blackjackTotal(hand.cards);
  next.message = total.bust ? "Doubled and bust." : "Doubled.";
  advance(next);
  return next;
}

export function splitHand(state: BlackjackState, availableChips: number): BlackjackState {
  const next = structuredClone(state);
  const hand = requireLive(next);
  if (next.hands.length !== 1) throw new Error("Only one split per hand");
  if (hand.cards.length !== 2 || hand.cards[0].rank !== hand.cards[1].rank) {
    throw new Error("Split two cards of the same rank");
  }
  if (availableChips < hand.bet) throw new Error("Not enough chips to split");

  const moved = hand.cards.pop();
  if (!moved) throw new Error("Split failed");
  const second: BjHand = { cards: [moved], bet: hand.bet, stood: false, result: null, payout: 0 };
  hand.cards.push(draw(next.deck));
  second.cards.push(draw(next.deck));
  next.hands.push(second);
  next.canNatural = false;
  next.active = 0;

  if (moved.rank === "A") {
    hand.stood = true;
    second.stood = true;
    next.message = "Split aces each get one card.";
    advance(next);
  } else {
    next.message = "Playing hand 1.";
  }
  return next;
}

export function blackjackDetail(state: BlackjackState): string {
  const natural = state.hands.some(
    (hand) => state.canNatural && hand.cards.length === 2 && blackjackTotal(hand.cards).best === 21,
  );
  if (natural || state.hands.some((hand) => hand.result === "blackjack")) return "Blackjack";
  return state.hands
    .map((hand) => (blackjackTotal(hand.cards).bust ? "Bust" : `Total ${blackjackTotal(hand.cards).best}`))
    .join(", ");
}
