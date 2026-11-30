import {
  cardKey,
  cardLabel,
  findCard,
  isJoker,
  isStandardCard,
  rankValue,
  removeCard,
  shuffledJokerShoe,
  type Card,
  type Rank,
  type StandardCard,
  type Suit,
} from "@/lib/cards";
import { bestFiveFrom, type HandRank } from "@/games/poker/evaluator";
import type { RandomSource } from "@/lib/random";

export type Seat = 0 | 1;
export type BonanzaPhase = "widow" | "claims" | "poker" | "michigan" | "done";

export const POT_IDS = [
  "joker",
  "queenJack",
  "sequence",
  "tenTwo",
  "poker",
  "aceSpades",
  "kingHearts",
  "queenDiamonds",
  "jackClubs",
  "kitty",
] as const;

export type PotId = (typeof POT_IDS)[number];

export const MONEY_CARDS: ReadonlyArray<{ pot: PotId; suit: Suit; rank: Rank; label: string }> = [
  { pot: "aceSpades", suit: "spades", rank: "A", label: "A♠" },
  { pot: "kingHearts", suit: "hearts", rank: "K", label: "K♥" },
  { pot: "queenDiamonds", suit: "diamonds", rank: "Q", label: "Q♦" },
  { pot: "jackClubs", suit: "clubs", rank: "J", label: "J♣" },
];

export interface SequenceClaim {
  cards: StandardCard[];
  high: number;
  suitRank: number;
  natural: boolean;
}

export interface BonanzaState {
  phase: BonanzaPhase;
  dealer: Seat;
  ante: number;
  pots: Record<PotId, number>;
  hands: [Card[], Card[]];
  widow: Card[];
  discarded: Card[];
  /** Seat to act in Michigan, or null outside Michigan. */
  turn: Seat | null;
  lead: { suit: Suit; next: number } | null;
  pokerHands: [HandRank | null, HandRank | null];
  claims: string[];
  paid: boolean;
  startingChips: number;
  profit: number;
  message: string;
}

const SUIT_RANK: Record<Suit, number> = {
  spades: 4,
  hearts: 3,
  diamonds: 2,
  clubs: 1,
};

function emptyPots(): Record<PotId, number> {
  return Object.fromEntries(POT_IDS.map((id) => [id, 0])) as Record<PotId, number>;
}

function cloneHands(hands: readonly [readonly Card[], readonly Card[]]): [Card[], Card[]] {
  return [hands[0].map((card) => ({ ...card })), hands[1].map((card) => ({ ...card }))];
}

function takePot(pots: Record<PotId, number>, id: PotId): { pots: Record<PotId, number>; amount: number } {
  const amount = pots[id];
  return { pots: { ...pots, [id]: 0 }, amount };
}

function addClaim(state: BonanzaState, line: string): BonanzaState {
  return { ...state, claims: [...state.claims, line] };
}

function sortHand(hand: readonly Card[]): Card[] {
  return [...hand].sort((left, right) => {
    if (isJoker(left)) return 1;
    if (isJoker(right)) return -1;
    return rankValue(left.rank) - rankValue(right.rank) || SUIT_RANK[right.suit] - SUIT_RANK[left.suit];
  });
}

/** Best natural or joker-assisted 3-card same-suit run. */
export function bestSequence(hand: readonly Card[]): SequenceClaim | null {
  const standards = hand.filter(isStandardCard);
  const hasJoker = hand.some(isJoker);
  let best: SequenceClaim | null = null;

  const consider = (cards: StandardCard[], natural: boolean) => {
    const high = Math.max(...cards.map((card) => rankValue(card.rank)));
    const suitRank = SUIT_RANK[cards[0].suit];
    const claim: SequenceClaim = { cards, high, suitRank, natural };
    if (!best) {
      best = claim;
      return;
    }
    if (claim.high !== best.high) {
      if (claim.high > best.high) best = claim;
      return;
    }
    if (claim.suitRank !== best.suitRank) {
      if (claim.suitRank > best.suitRank) best = claim;
      return;
    }
    if (claim.natural && !best.natural) best = claim;
  };

  for (const suit of Object.keys(SUIT_RANK) as Suit[]) {
    const values = [...new Set(standards.filter((card) => card.suit === suit).map((card) => rankValue(card.rank)))].sort(
      (a, b) => a - b,
    );
    for (let i = 0; i < values.length; i += 1) {
      for (let j = i + 2; j < values.length; j += 1) {
        const window = values.slice(i, j + 1);
        if (window[window.length - 1] - window[0] + 1 !== window.length) continue;
        if (window.length < 3) continue;
        const cards = window.map((value) => standards.find((card) => card.suit === suit && rankValue(card.rank) === value)!);
        consider(cards.slice(0, 3), true);
      }
    }
    if (!hasJoker) continue;
    for (let low = 2; low <= 12; low += 1) {
      const needed = [low, low + 1, low + 2];
      const present = needed.filter((value) => values.includes(value));
      if (present.length !== 2) continue;
      const cards = present.map((value) => standards.find((card) => card.suit === suit && rankValue(card.rank) === value)!);
      consider(cards, false);
    }
  }
  return best;
}

function compareSequences(left: SequenceClaim | null, right: SequenceClaim | null): Seat | null {
  if (!left && !right) return null;
  if (left && !right) return 0;
  if (!left && right) return 1;
  if (!left || !right) return null;
  if (left.high !== right.high) return left.high > right.high ? 0 : 1;
  if (left.suitRank !== right.suitRank) return left.suitRank > right.suitRank ? 0 : 1;
  if (left.natural !== right.natural) return left.natural ? 0 : 1;
  return null;
}

export function dealBonanza(input: {
  ante: number;
  dealer: Seat;
  startingChips: number;
  source: RandomSource;
  deck?: Card[];
}): BonanzaState {
  const ante = Math.floor(input.ante);
  if (!Number.isFinite(ante) || ante < 1) throw new Error("Ante must be a positive chip amount.");
  const cost = ante * POT_IDS.length;
  if (input.startingChips < cost) throw new Error("Not enough chips to fill the Bonanza board.");

  const shoe = input.deck ? [...input.deck] : shuffledJokerShoe(input.source);
  if (shoe.length !== 53) throw new Error("Bonanza needs a 53-card shoe with one joker.");

  // Deal left of dealer, dealer, widow, repeat until the shoe is empty.
  const hands: [Card[], Card[]] = [[], []];
  const widow: Card[] = [];
  const order: Array<Seat | "widow"> = [input.dealer === 0 ? 1 : 0, input.dealer, "widow"];
  let cursor = 0;
  while (shoe.length > 0) {
    const target = order[cursor % order.length];
    const card = shoe.shift()!;
    if (target === "widow") widow.push(card);
    else hands[target].push(card);
    cursor += 1;
  }

  const pots = emptyPots();
  for (const id of POT_IDS) pots[id] = ante * 2;

  return {
    phase: "widow",
    dealer: input.dealer,
    ante,
    pots,
    hands: [sortHand(hands[0]), sortHand(hands[1])],
    widow: sortHand(widow),
    discarded: [],
    turn: null,
    lead: null,
    pokerHands: [null, null],
    claims: [],
    paid: false,
    startingChips: input.startingChips,
    profit: -cost,
    message: input.dealer === 0 ? "You deal. Keep your hand or take the widow." : "House deals. Waiting on the widow.",
  };
}

export function keepHand(state: BonanzaState): BonanzaState {
  if (state.phase !== "widow") throw new Error("Widow choice is already settled.");
  if (state.dealer !== 0) throw new Error("Only the dealer chooses the widow.");
  return resolveClaims({
    ...state,
    widow: [],
    discarded: [...state.discarded, ...state.widow],
    message: "You kept your hand. The widow is discarded.",
  });
}

export function takeWidow(state: BonanzaState): BonanzaState {
  if (state.phase !== "widow") throw new Error("Widow choice is already settled.");
  if (state.dealer !== 0) throw new Error("Only the dealer chooses the widow.");
  const hands = cloneHands(state.hands);
  const old = hands[0];
  hands[0] = sortHand(state.widow);
  return resolveClaims({
    ...state,
    hands,
    widow: [],
    discarded: [...state.discarded, ...old],
    message: "You took the widow.",
  });
}

/** CPU dealer keeps a strong-looking hand or swaps for the widow. */
export function cpuWidow(state: BonanzaState, source: RandomSource): BonanzaState {
  if (state.phase !== "widow") throw new Error("Widow choice is already settled.");
  if (state.dealer !== 1) throw new Error("House is not the dealer.");
  const score = handRoughScore(state.hands[1]);
  const swap = score < 8 || source.nextUint32() % 5 === 0;
  if (!swap) {
    return resolveClaims({
      ...state,
      widow: [],
      discarded: [...state.discarded, ...state.widow],
      message: "House kept its hand. The widow is discarded.",
    });
  }
  const hands = cloneHands(state.hands);
  const old = hands[1];
  hands[1] = sortHand(state.widow);
  return resolveClaims({
    ...state,
    hands,
    widow: [],
    discarded: [...state.discarded, ...old],
    message: "House took the widow.",
  });
}

function handRoughScore(hand: readonly Card[]): number {
  let score = 0;
  if (hand.some(isJoker)) score += 4;
  if (findCard(hand, "spades", "A")) score += 3;
  if (findCard(hand, "hearts", "K")) score += 3;
  if (findCard(hand, "diamonds", "Q")) score += 3;
  if (findCard(hand, "clubs", "J")) score += 3;
  if (findCard(hand, "diamonds", "J") && findCard(hand, "spades", "Q")) score += 4;
  if (findCard(hand, "diamonds", "10") && findCard(hand, "spades", "2")) score += 4;
  if (bestSequence(hand)) score += 3;
  const standards = hand.filter(isStandardCard);
  if (standards.length >= 5) {
    const poker = bestFiveFrom(standards);
    if (poker.category !== "high-card") score += 2;
  }
  return score;
}

export function resolveClaims(state: BonanzaState): BonanzaState {
  if (state.phase !== "widow" && state.phase !== "claims") {
    throw new Error("Claim pots are already settled.");
  }
  let next: BonanzaState = {
    ...state,
    phase: "claims",
    hands: cloneHands(state.hands),
    pots: { ...state.pots },
    discarded: [...state.discarded],
    claims: [...state.claims],
    profit: state.profit,
  };

  // Joker pot
  const jokerSeat = next.hands.findIndex((hand) => hand.some(isJoker)) as Seat | -1;
  if (jokerSeat === 0 || jokerSeat === 1) {
    const joker = next.hands[jokerSeat].find(isJoker)!;
    next.hands[jokerSeat] = removeCard(next.hands[jokerSeat], joker);
    next.discarded.push(joker);
    const taken = takePot(next.pots, "joker");
    next.pots = taken.pots;
    if (jokerSeat === 0) next.profit += taken.amount;
    next = addClaim(next, `${jokerSeat === 0 ? "You" : "House"} claimed the Joker pot (${taken.amount}).`);
  }

  // Queen of Spades + Jack of Diamonds
  for (const seat of [0, 1] as Seat[]) {
    if (findCard(next.hands[seat], "spades", "Q") && findCard(next.hands[seat], "diamonds", "J")) {
      const taken = takePot(next.pots, "queenJack");
      next.pots = taken.pots;
      if (seat === 0) next.profit += taken.amount;
      next = addClaim(next, `${seat === 0 ? "You" : "House"} claimed Q♠ + J♦ (${taken.amount}).`);
      break;
    }
  }

  // Sequence
  const seq0 = bestSequence(next.hands[0]);
  const seq1 = bestSequence(next.hands[1]);
  const seqWinner = compareSequences(seq0, seq1);
  if (seqWinner !== null) {
    const taken = takePot(next.pots, "sequence");
    next.pots = taken.pots;
    if (seqWinner === 0) next.profit += taken.amount;
    const winnerSeq = seqWinner === 0 ? seq0! : seq1!;
    if (!winnerSeq.natural) {
      const joker = next.hands[seqWinner].find(isJoker);
      if (joker) {
        next.hands[seqWinner] = removeCard(next.hands[seqWinner], joker);
        next.discarded.push(joker);
      }
    }
    next = addClaim(
      next,
      `${seqWinner === 0 ? "You" : "House"} won Sequence with ${winnerSeq.cards.map(cardLabel).join("-")} (${taken.amount}).`,
    );
  }

  // Ten of Diamonds + Two of Spades
  for (const seat of [0, 1] as Seat[]) {
    if (findCard(next.hands[seat], "diamonds", "10") && findCard(next.hands[seat], "spades", "2")) {
      const taken = takePot(next.pots, "tenTwo");
      next.pots = taken.pots;
      if (seat === 0) next.profit += taken.amount;
      next = addClaim(next, `${seat === 0 ? "You" : "House"} claimed 10♦ + 2♠ (${taken.amount}).`);
      break;
    }
  }

  return resolvePoker({
    ...next,
    phase: "poker",
    message: "Poker pots are compared from each hand's best five cards.",
  });
}

export function resolvePoker(state: BonanzaState): BonanzaState {
  const hand0 = bestFiveFrom(state.hands[0].filter(isStandardCard));
  const hand1 = bestFiveFrom(state.hands[1].filter(isStandardCard));
  let next: BonanzaState = {
    ...state,
    pokerHands: [hand0, hand1],
    pots: { ...state.pots },
    profit: state.profit,
    claims: [...state.claims],
  };
  const taken = takePot(next.pots, "poker");
  next.pots = taken.pots;
  if (hand0.score > hand1.score) {
    next.profit += taken.amount;
    next = addClaim(next, `You won Poker with ${hand0.label} (${taken.amount}).`);
  } else if (hand1.score > hand0.score) {
    next = addClaim(next, `House won Poker with ${hand1.label} (${taken.amount}).`);
  } else {
    const half = Math.floor(taken.amount / 2);
    next.pots = { ...next.pots, poker: taken.amount - half * 2 };
    next.profit += half;
    next = addClaim(next, `Poker tied on ${hand0.label}. Pot splits.`);
  }

  return startMichigan({
    ...next,
    phase: "michigan",
    message: "Michigan: play up the suit. Money cards pay. First out takes the kitty.",
  });
}

function lowestOfSuit(hand: readonly Card[], suit: Suit): StandardCard | undefined {
  const cards = hand.filter((card): card is StandardCard => isStandardCard(card) && card.suit === suit);
  cards.sort((a, b) => rankValue(a.rank) - rankValue(b.rank));
  return cards[0];
}

function lowestAny(hand: readonly Card[]): StandardCard | undefined {
  const cards = hand.filter(isStandardCard);
  cards.sort((a, b) => rankValue(a.rank) - rankValue(b.rank) || SUIT_RANK[a.suit] - SUIT_RANK[b.suit]);
  return cards[0];
}

function colorOf(suit: Suit): "red" | "black" {
  return suit === "hearts" || suit === "diamonds" ? "red" : "black";
}

function oppositeColorSuits(suit: Suit): Suit[] {
  return colorOf(suit) === "red" ? ["spades", "clubs"] : ["hearts", "diamonds"];
}

export function startMichigan(state: BonanzaState): BonanzaState {
  const hands = cloneHands(state.hands);
  // Leftover jokers are dead for Michigan stops.
  const discarded = [...state.discarded];
  for (const seat of [0, 1] as Seat[]) {
    const joker = hands[seat].find(isJoker);
    if (joker) {
      hands[seat] = removeCard(hands[seat], joker);
      discarded.push(joker);
    }
  }
  return {
    ...state,
    phase: "michigan",
    hands: [sortHand(hands[0]), sortHand(hands[1])],
    discarded,
    turn: state.dealer,
    lead: null,
    message: state.dealer === 0 ? "Your lead. Play your lowest card of any suit." : "House leads Michigan.",
  };
}

function moneyPayout(state: BonanzaState, card: StandardCard): BonanzaState {
  const money = MONEY_CARDS.find((entry) => entry.suit === card.suit && entry.rank === card.rank);
  if (!money || state.pots[money.pot] <= 0) return state;
  const taken = takePot(state.pots, money.pot);
  const seat = state.turn!;
  return addClaim(
    {
      ...state,
      pots: taken.pots,
      profit: seat === 0 ? state.profit + taken.amount : state.profit,
    },
    `${seat === 0 ? "You" : "House"} played ${money.label} and took ${taken.amount}.`,
  );
}

function finishIfEmpty(state: BonanzaState, seat: Seat): BonanzaState {
  if (state.hands[seat].length > 0) return state;
  const other = (seat === 0 ? 1 : 0) as Seat;
  const leftover = state.hands[other].length * state.ante;
  const taken = takePot(state.pots, "kitty");
  let profit = state.profit;
  if (seat === 0) profit += taken.amount + leftover;
  else profit -= leftover;
  const claims = [
    ...state.claims,
    `${seat === 0 ? "You" : "House"} went out and took the kitty (${taken.amount}) plus ${leftover} for cards left.`,
  ];
  return {
    ...state,
    phase: "done",
    pots: taken.pots,
    turn: null,
    lead: null,
    profit,
    claims,
    paid: false,
    message: seat === 0 ? "You emptied your hand. Bonanza!" : "House emptied its hand.",
  };
}

export function legalMichiganPlays(state: BonanzaState, seat: Seat = 0): StandardCard[] {
  if (state.phase !== "michigan" || state.turn !== seat) return [];
  const hand = state.hands[seat].filter(isStandardCard);
  if (!state.lead) {
    const lowest = lowestAny(hand);
    return lowest ? [lowest] : [];
  }
  const next = hand.find((card) => card.suit === state.lead!.suit && rankValue(card.rank) === state.lead!.next);
  if (next) return [next];
  return [];
}

export function canStartNewMichiganRun(state: BonanzaState, seat: Seat = 0): boolean {
  if (state.phase !== "michigan" || state.turn !== seat || !state.lead) return false;
  const continuing = legalMichiganPlays(state, seat);
  if (continuing.length > 0) return false;
  return Boolean(lowestStarter(state, seat));
}

function lowestStarter(state: BonanzaState, seat: Seat): StandardCard | undefined {
  if (!state.lead) return lowestAny(state.hands[seat]);
  const opposites = oppositeColorSuits(state.lead.suit);
  for (const suit of opposites) {
    const card = lowestOfSuit(state.hands[seat], suit);
    if (card) return card;
  }
  return lowestAny(state.hands[seat]);
}

export function playMichiganCard(state: BonanzaState, card: Card): BonanzaState {
  if (state.phase !== "michigan" || state.turn === null) throw new Error("Michigan is not in play.");
  if (!isStandardCard(card)) throw new Error("The joker does not play in Michigan.");
  const seat = state.turn;
  const hand = state.hands[seat];
  if (!hand.some((entry) => cardKey(entry) === cardKey(card))) {
    throw new Error("That card is not in the active hand.");
  }

  const legalContinue = legalMichiganPlays(state, seat);
  const starting = !state.lead || (legalContinue.length === 0 && canStartNewMichiganRun(state, seat));
  if (state.lead && legalContinue.length > 0) {
    if (!legalContinue.some((entry) => cardKey(entry) === cardKey(card))) {
      throw new Error(`Play the ${cardLabel(legalContinue[0])} to continue the suit.`);
    }
  } else if (starting) {
    const required = lowestStarter(state, seat);
    if (!required || cardKey(required) !== cardKey(card)) {
      throw new Error(required ? `Lead with ${cardLabel(required)}.` : "No legal lead.");
    }
  } else {
    throw new Error("No legal Michigan play from this seat.");
  }

  const hands = cloneHands(state.hands);
  hands[seat] = removeCard(hands[seat], card);
  let next: BonanzaState = {
    ...state,
    hands: [sortHand(hands[0]), sortHand(hands[1])],
    discarded: [...state.discarded, card],
    lead: {
      suit: card.suit,
      next: rankValue(card.rank) >= 14 ? 15 : rankValue(card.rank) + 1,
    },
    message: `${seat === 0 ? "You" : "House"} played ${cardLabel(card)}.`,
  };
  next = moneyPayout(next, card);
  next = finishIfEmpty(next, seat);
  if (next.phase === "done") return next;

  // If Ace played, suit stops. Otherwise check if anyone can continue.
  if (rankValue(card.rank) >= 14) {
    return {
      ...next,
      // next: 99 marks a stop so the same seat must open the opposite color.
      lead: { suit: card.suit, next: 99 },
      turn: seat,
      message: `${next.message} Ace stops the suit. Start a new run in the other color.`,
    };
  }

  const other = (seat === 0 ? 1 : 0) as Seat;
  const otherCan = legalMichiganPlays({ ...next, turn: other }, other).length > 0;
  if (otherCan) {
    return { ...next, turn: other };
  }
  const selfCan = legalMichiganPlays({ ...next, turn: seat }, seat).length > 0;
  if (selfCan) {
    return { ...next, turn: seat, message: `${next.message} Suit continues with you.` };
  }
  // Stop — player who played last starts a new run.
  return {
    ...next,
    lead: { suit: card.suit, next: 99 },
    turn: seat,
    message: `${next.message} Stop. Start a new run in the other color.`,
  };
}

/** After a stop with no continue card, begin a fresh lead. */
export function startNewMichiganRun(state: BonanzaState, card: Card): BonanzaState {
  if (!canStartNewMichiganRun(state)) throw new Error("A new Michigan run is not available.");
  return playMichiganCard(state, card);
}

export function cpuMichigan(state: BonanzaState): BonanzaState {
  if (state.phase !== "michigan" || state.turn !== 1) return state;
  const continues = legalMichiganPlays(state, 1);
  if (continues.length > 0) return playMichiganCard(state, continues[0]);
  if (canStartNewMichiganRun(state, 1)) {
    const starter = lowestStarter(state, 1);
    if (!starter) throw new Error("House has no Michigan lead.");
    return startNewMichiganRun(state, starter);
  }
  // No continue and cannot start — pass lead attempt with forced lowest any after clearing stop marker.
  const starter = lowestAny(state.hands[1]);
  if (!starter) {
    return finishIfEmpty(state, 1);
  }
  return playMichiganCard({ ...state, lead: null }, starter);
}

export function advanceCpu(state: BonanzaState, source: RandomSource): BonanzaState {
  let next = state;
  if (next.phase === "widow" && next.dealer === 1) next = cpuWidow(next, source);
  while (next.phase === "michigan" && next.turn === 1 && !next.paid) {
    next = cpuMichigan(next);
  }
  return next;
}

export function bonanzaDetail(state: BonanzaState): string {
  if (state.profit > 0) return "Bonanza win";
  if (state.profit < 0) return "Bonanza loss";
  return "Bonanza push";
}

export function potLabel(id: PotId): string {
  switch (id) {
    case "joker":
      return "Joker";
    case "queenJack":
      return "Q♠ / J♦";
    case "sequence":
      return "Sequence";
    case "tenTwo":
      return "10♦ / 2♠";
    case "poker":
      return "Poker";
    case "aceSpades":
      return "A♠";
    case "kingHearts":
      return "K♥";
    case "queenDiamonds":
      return "Q♦";
    case "jackClubs":
      return "J♣";
    case "kitty":
      return "Kitty";
  }
}
