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

export type PlayerCount = 4 | 5 | 6;
export type BonanzaPhase = "widow" | "claims" | "michigan" | "done";

export function isPlayerCount(value: unknown): value is PlayerCount {
  return value === 4 || value === 5 || value === 6;
}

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

/** Upper-board pots that are called one at a time. */
export const CLAIM_POTS = ["joker", "queenJack", "sequence", "tenTwo", "poker"] as const;
export type ClaimPotId = (typeof CLAIM_POTS)[number];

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
  seat: number;
}

export interface BonanzaState {
  phase: BonanzaPhase;
  playerCount: PlayerCount;
  dealer: number;
  ante: number;
  pots: Record<PotId, number>;
  hands: Card[][];
  names: string[];
  widow: Card[];
  discarded: Card[];
  /** Index into CLAIM_POTS while phase === claims. */
  claimStep: number;
  /** Waiting on the user to Call or Snooze the active claim pot. */
  claimWaiting: boolean;
  turn: number | null;
  lead: { suit: Suit; next: number } | null;
  lastPlayed: Card | null;
  /** Rank/suit the table is waiting for in Michigan (null on a fresh lead). */
  awaiting: { suit: Suit; next: number } | null;
  pokerHands: (HandRank | null)[];
  claims: string[];
  paid: boolean;
  startingChips: number;
  profit: number;
  message: string;
}

const BONANZA_PHASES: ReadonlySet<BonanzaPhase> = new Set(["widow", "claims", "michigan", "done"]);

/**
 * Rebuild a Bonanza hand from storage so a mid-claims refresh keeps seat count,
 * claimStep, and claimWaiting intact (with safe defaults for older saves).
 */
export function normalizeBonanzaState(raw: unknown): BonanzaState | null {
  if (!raw || typeof raw !== "object") return null;
  const state = raw as Partial<BonanzaState>;
  if (!BONANZA_PHASES.has(state.phase as BonanzaPhase)) return null;
  if (!Array.isArray(state.hands) || state.hands.length < 4) return null;

  const playerCount: PlayerCount = isPlayerCount(state.playerCount)
    ? state.playerCount
    : state.hands.length === 5 || state.hands.length === 6
      ? (state.hands.length as PlayerCount)
      : 4;

  const claimStepRaw = typeof state.claimStep === "number" && Number.isFinite(state.claimStep) ? Math.floor(state.claimStep) : 0;
  const claimStep = Math.max(0, Math.min(CLAIM_POTS.length, claimStepRaw));
  const claimWaiting = Boolean(state.claimWaiting) && state.phase === "claims" && claimStep < CLAIM_POTS.length;

  return {
    ...(state as BonanzaState),
    playerCount,
    claimStep,
    claimWaiting,
    hands: state.hands.slice(0, playerCount) as Card[][],
    names: Array.isArray(state.names)
      ? state.names.slice(0, playerCount)
      : Array.from({ length: playerCount }, (_, seat) => (seat === 0 ? "You" : `CPU ${seat}`)),
  };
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

function cloneHands(hands: readonly Card[][]): Card[][] {
  return hands.map((hand) => hand.map((card) => ({ ...card })));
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

function playerName(state: BonanzaState, seat: number): string {
  return state.names[seat] ?? `Seat ${seat + 1}`;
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

export function claimPotLabel(id: ClaimPotId): string {
  return potLabel(id);
}

/** Best natural or joker-assisted 3-card same-suit run. */
export function bestSequence(hand: readonly Card[]): Omit<SequenceClaim, "seat"> | null {
  const standards = hand.filter(isStandardCard);
  const hasJoker = hand.some(isJoker);
  let best: Omit<SequenceClaim, "seat"> | null = null;

  const consider = (cards: StandardCard[], natural: boolean) => {
    const high = Math.max(...cards.map((card) => rankValue(card.rank)));
    const suitRank = SUIT_RANK[cards[0].suit];
    const claim = { cards, high, suitRank, natural };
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

function compareSequences(left: Omit<SequenceClaim, "seat">, right: Omit<SequenceClaim, "seat">): number {
  if (left.high !== right.high) return left.high - right.high;
  if (left.suitRank !== right.suitRank) return left.suitRank - right.suitRank;
  if (left.natural !== right.natural) return left.natural ? 1 : -1;
  return 0;
}

export function dealBonanza(input: {
  ante: number;
  dealer: number;
  playerCount: PlayerCount;
  startingChips: number;
  source: RandomSource;
  deck?: Card[];
}): BonanzaState {
  const ante = Math.floor(input.ante);
  const playerCount = input.playerCount;
  if (playerCount < 4 || playerCount > 6) throw new Error("Bonanza needs 4 to 6 players.");
  if (!Number.isFinite(ante) || ante < 1) throw new Error("Ante must be a positive chip amount.");
  const cost = ante * POT_IDS.length;
  if (input.startingChips < cost) throw new Error("Not enough chips to fill the Bonanza board.");

  const shoe = input.deck ? [...input.deck] : shuffledJokerShoe(input.source);
  if (shoe.length !== 53) throw new Error("Bonanza needs a 53-card shoe with one joker.");

  const dealer = ((input.dealer % playerCount) + playerCount) % playerCount;
  const hands: Card[][] = Array.from({ length: playerCount }, () => []);
  const widow: Card[] = [];
  // Deal left of dealer, around the table, dealer, then widow, repeat.
  const order: Array<number | "widow"> = [];
  for (let i = 1; i <= playerCount; i += 1) order.push((dealer + i) % playerCount);
  order.push("widow");

  let cursor = 0;
  while (shoe.length > 0) {
    const target = order[cursor % order.length];
    const card = shoe.shift()!;
    if (target === "widow") widow.push(card);
    else hands[target].push(card);
    cursor += 1;
  }

  const pots = emptyPots();
  for (const id of POT_IDS) pots[id] = ante * playerCount;

  const names = Array.from({ length: playerCount }, (_, seat) => (seat === 0 ? "You" : `CPU ${seat}`));

  return {
    phase: "widow",
    playerCount,
    dealer,
    ante,
    pots,
    hands: hands.map(sortHand),
    names,
    widow: sortHand(widow),
    discarded: [],
    claimStep: 0,
    claimWaiting: false,
    turn: null,
    lead: null,
    lastPlayed: null,
    awaiting: null,
    pokerHands: Array.from({ length: playerCount }, () => null),
    claims: [],
    paid: false,
    startingChips: input.startingChips,
    profit: -cost,
    message:
      dealer === 0
        ? `You deal (${playerCount} players). Keep your hand or take the widow.`
        : `${names[dealer]} deals (${playerCount} players). Waiting on the widow.`,
  };
}

export function keepHand(state: BonanzaState): BonanzaState {
  if (state.phase !== "widow") throw new Error("Widow choice is already settled.");
  if (state.dealer !== 0) throw new Error("Only the dealer chooses the widow.");
  return beginClaims({
    ...state,
    widow: [],
    discarded: [...state.discarded, ...state.widow],
    message: "You kept your hand. Calling the board pots.",
  });
}

export function takeWidow(state: BonanzaState): BonanzaState {
  if (state.phase !== "widow") throw new Error("Widow choice is already settled.");
  if (state.dealer !== 0) throw new Error("Only the dealer chooses the widow.");
  const hands = cloneHands(state.hands);
  const old = hands[0];
  hands[0] = sortHand(state.widow);
  return beginClaims({
    ...state,
    hands,
    widow: [],
    discarded: [...state.discarded, ...old],
    message: "You took the widow. Calling the board pots.",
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

export function cpuWidow(state: BonanzaState, source: RandomSource): BonanzaState {
  if (state.phase !== "widow") throw new Error("Widow choice is already settled.");
  if (state.dealer === 0) throw new Error("House is not the dealer.");
  const seat = state.dealer;
  const score = handRoughScore(state.hands[seat]);
  const swap = score < 8 || source.nextUint32() % 5 === 0;
  if (!swap) {
    return beginClaims({
      ...state,
      widow: [],
      discarded: [...state.discarded, ...state.widow],
      message: `${playerName(state, seat)} kept their hand. Calling the board pots.`,
    });
  }
  const hands = cloneHands(state.hands);
  const old = hands[seat];
  hands[seat] = sortHand(state.widow);
  return beginClaims({
    ...state,
    hands,
    widow: [],
    discarded: [...state.discarded, ...old],
    message: `${playerName(state, seat)} took the widow. Calling the board pots.`,
  });
}

export function beginClaims(state: BonanzaState): BonanzaState {
  return prepareClaimStep({
    ...state,
    phase: "claims",
    claimStep: 0,
    claimWaiting: false,
    hands: cloneHands(state.hands),
    pots: { ...state.pots },
    discarded: [...state.discarded],
    claims: [...state.claims],
  });
}

export function activeClaimPot(state: BonanzaState): ClaimPotId | null {
  if (state.phase !== "claims") return null;
  return CLAIM_POTS[state.claimStep] ?? null;
}

export function userCanClaim(state: BonanzaState): boolean {
  const pot = activeClaimPot(state);
  if (!pot || !state.claimWaiting) return false;
  return seatCanClaim(state, 0, pot);
}

function seatCanClaim(state: BonanzaState, seat: number, pot: ClaimPotId): boolean {
  const hand = state.hands[seat];
  switch (pot) {
    case "joker":
      return hand.some(isJoker);
    case "queenJack":
      return Boolean(findCard(hand, "spades", "Q") && findCard(hand, "diamonds", "J"));
    case "sequence":
      return Boolean(bestSequence(hand));
    case "tenTwo":
      return Boolean(findCard(hand, "diamonds", "10") && findCard(hand, "spades", "2"));
    case "poker":
      return hand.filter(isStandardCard).length >= 5;
  }
}

function prepareClaimStep(state: BonanzaState): BonanzaState {
  if (state.claimStep >= CLAIM_POTS.length) return startMichigan(state);
  const pot = CLAIM_POTS[state.claimStep];
  const userEligible = seatCanClaim(state, 0, pot);
  return {
    ...state,
    phase: "claims",
    claimWaiting: userEligible,
    message: userEligible
      ? `Calling ${claimPotLabel(pot)}. Call the pot or snooze.`
      : `Calling ${claimPotLabel(pot)}…`,
  };
}

function awardClaim(state: BonanzaState, seat: number, pot: ClaimPotId, detail: string): BonanzaState {
  const taken = takePot(state.pots, pot);
  let next: BonanzaState = {
    ...state,
    pots: taken.pots,
    profit: seat === 0 ? state.profit + taken.amount : state.profit,
    hands: cloneHands(state.hands),
    discarded: [...state.discarded],
  };
  if (pot === "joker") {
    const joker = next.hands[seat].find(isJoker);
    if (joker) {
      next.hands[seat] = removeCard(next.hands[seat], joker);
      next.discarded.push(joker);
    }
  }
  if (pot === "sequence") {
    const seq = bestSequence(next.hands[seat]);
    if (seq && !seq.natural) {
      const joker = next.hands[seat].find(isJoker);
      if (joker) {
        next.hands[seat] = removeCard(next.hands[seat], joker);
        next.discarded.push(joker);
      }
    }
  }
  next = addClaim(next, `${playerName(next, seat)} claimed ${claimPotLabel(pot)} (${taken.amount})${detail}.`);
  return next;
}

/** Resolve the current claim pot after the user Calls, Snoozes, or when only CPUs act. */
export function resolveCurrentClaim(state: BonanzaState, userAction: "call" | "snooze" | "auto"): BonanzaState {
  if (state.phase !== "claims") throw new Error("Not in the claim phase.");
  const pot = activeClaimPot(state);
  if (!pot) return startMichigan(state);

  let next: BonanzaState = {
    ...state,
    claimWaiting: false,
    hands: cloneHands(state.hands),
    pots: { ...state.pots },
    discarded: [...state.discarded],
    claims: [...state.claims],
    pokerHands: [...state.pokerHands],
  };

  if (pot === "joker" || pot === "queenJack" || pot === "tenTwo") {
    const winners: number[] = [];
    for (let seat = 0; seat < next.playerCount; seat += 1) {
      if (!seatCanClaim(next, seat, pot)) continue;
      if (seat === 0 && userAction === "snooze") continue;
      if (seat === 0 && userAction === "auto" && !next.claimWaiting) {
        /* auto path when user was not waiting */
      }
      winners.push(seat);
    }
    // Prefer first eligible clockwise from dealer when multiple (rare for pair pots).
    if (winners.length > 0) {
      const ordered = winners.sort((a, b) => {
        const da = (a - next.dealer + next.playerCount) % next.playerCount;
        const db = (b - next.dealer + next.playerCount) % next.playerCount;
        return da - db;
      });
      // User call beats snooze; if user called and eligible, they win.
      const seat = userAction === "call" && seatCanClaim(state, 0, pot) ? 0 : ordered[0];
      next = awardClaim(next, seat, pot, "");
    } else {
      next = addClaim(next, `${claimPotLabel(pot)} went unclaimed.`);
    }
  } else if (pot === "sequence") {
    const entries: SequenceClaim[] = [];
    for (let seat = 0; seat < next.playerCount; seat += 1) {
      if (seat === 0 && userAction === "snooze") continue;
      const seq = bestSequence(next.hands[seat]);
      if (seq) entries.push({ ...seq, seat });
    }
    if (entries.length === 0) {
      next = addClaim(next, "Sequence went unclaimed.");
    } else {
      entries.sort((a, b) => compareSequences(b, a));
      const winner = entries[0];
      next = awardClaim(
        next,
        winner.seat,
        pot,
        ` with ${winner.cards.map(cardLabel).join("-")}`,
      );
    }
  } else {
    // Poker
    const ranks: { seat: number; hand: HandRank }[] = [];
    for (let seat = 0; seat < next.playerCount; seat += 1) {
      if (seat === 0 && userAction === "snooze") continue;
      const standards = next.hands[seat].filter(isStandardCard);
      if (standards.length < 5) continue;
      const hand = bestFiveFrom(standards);
      next.pokerHands[seat] = hand;
      ranks.push({ seat, hand });
    }
    if (ranks.length === 0) {
      next = addClaim(next, "Poker went unclaimed.");
    } else {
      ranks.sort((a, b) => b.hand.score - a.hand.score);
      const best = ranks[0].hand.score;
      const winners = ranks.filter((entry) => entry.hand.score === best);
      const taken = takePot(next.pots, "poker");
      next.pots = taken.pots;
      if (winners.length === 1) {
        const seat = winners[0].seat;
        if (seat === 0) next.profit += taken.amount;
        next = addClaim(next, `${playerName(next, seat)} won Poker with ${winners[0].hand.label} (${taken.amount}).`);
      } else {
        const share = Math.floor(taken.amount / winners.length);
        const rem = taken.amount - share * winners.length;
        next.pots = { ...next.pots, poker: rem };
        for (const winner of winners) {
          if (winner.seat === 0) next.profit += share;
        }
        next = addClaim(next, `Poker tied — pot splits among ${winners.length} (${share} each).`);
      }
    }
  }

  return prepareClaimStep({
    ...next,
    claimStep: next.claimStep + 1,
  });
}

export function callClaim(state: BonanzaState): BonanzaState {
  if (!state.claimWaiting) throw new Error("No claim is waiting.");
  return resolveCurrentClaim(state, "call");
}

export function snoozeClaim(state: BonanzaState): BonanzaState {
  if (!state.claimWaiting) throw new Error("No claim is waiting.");
  return resolveCurrentClaim(state, "snooze");
}

/** Advance a non-waiting claim step (CPU-only pot). */
export function advanceClaimIfReady(state: BonanzaState): BonanzaState {
  if (state.phase !== "claims" || state.claimWaiting) return state;
  if (state.claimStep >= CLAIM_POTS.length) return startMichigan(state);
  return resolveCurrentClaim(state, "auto");
}

function lowestOfSuit(hand: readonly Card[], suit: Suit): StandardCard | undefined {
  const cards = hand.filter((card): card is StandardCard => isStandardCard(card) && card.suit === suit);
  cards.sort((a, b) => rankValue(a.rank) - rankValue(b.rank));
  return cards[0];
}

export function lowestAny(hand: readonly Card[]): StandardCard | undefined {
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

function stripJokers(state: BonanzaState): BonanzaState {
  const hands = cloneHands(state.hands);
  const discarded = [...state.discarded];
  for (let seat = 0; seat < state.playerCount; seat += 1) {
    const joker = hands[seat].find(isJoker);
    if (joker) {
      hands[seat] = removeCard(hands[seat], joker);
      discarded.push(joker);
    }
  }
  return { ...state, hands: hands.map(sortHand), discarded };
}

export function startMichigan(state: BonanzaState): BonanzaState {
  const cleared = stripJokers(state);
  return {
    ...cleared,
    phase: "michigan",
    claimWaiting: false,
    turn: state.dealer,
    lead: null,
    lastPlayed: null,
    awaiting: null,
    message: `${playerName(state, state.dealer)} leads Michigan (low red / low black).`,
  };
}

function moneyPayout(state: BonanzaState, card: StandardCard, seat: number): BonanzaState {
  const money = MONEY_CARDS.find((entry) => entry.suit === card.suit && entry.rank === card.rank);
  if (!money || state.pots[money.pot] <= 0) return state;
  const taken = takePot(state.pots, money.pot);
  return addClaim(
    {
      ...state,
      pots: taken.pots,
      profit: seat === 0 ? state.profit + taken.amount : state.profit,
    },
    `${playerName(state, seat)} played ${money.label} and took ${taken.amount}.`,
  );
}

export function finishIfEmpty(state: BonanzaState, seat: number): BonanzaState {
  if (state.hands[seat].length > 0) return state;
  let leftover = 0;
  for (let other = 0; other < state.playerCount; other += 1) {
    if (other === seat) continue;
    leftover += state.hands[other].length * state.ante;
  }
  const taken = takePot(state.pots, "kitty");
  let profit = state.profit;
  if (seat === 0) profit += taken.amount + leftover;
  else if (leftover > 0) {
    // User pays leftover only when a CPU goes out (chips leave the wallet).
    profit -= leftover;
  }
  const claims = [
    ...state.claims,
    `${playerName(state, seat)} went out — kitty ${taken.amount} plus ${leftover} for cards left.`,
  ];
  return {
    ...state,
    phase: "done",
    pots: taken.pots,
    turn: null,
    lead: null,
    awaiting: null,
    profit,
    claims,
    paid: false,
    message: seat === 0 ? "You emptied your hand. Bonanza!" : `${playerName(state, seat)} emptied their hand.`,
  };
}

/** True when the next rank of the current suit is already in the discard (dead). */
export function nextCardAlreadyPlayed(state: BonanzaState): boolean {
  if (!state.lead || state.lead.next >= 99 || state.lead.next > 14) return false;
  const next = state.lead.next;
  const suit = state.lead.suit;
  const rank = rankFromValue(next);
  if (!rank) return true;
  return state.discarded.some((card) => isStandardCard(card) && card.suit === suit && card.rank === rank);
}

function rankFromValue(value: number): Rank | null {
  if (value === 14) return "A";
  if (value === 13) return "K";
  if (value === 12) return "Q";
  if (value === 11) return "J";
  if (value >= 2 && value <= 10) return String(value) as Rank;
  return null;
}

export function nextCardLabel(state: BonanzaState): string | null {
  if (!state.awaiting || state.awaiting.next >= 99 || state.awaiting.next > 14) return null;
  const rank = rankFromValue(state.awaiting.next);
  if (!rank) return null;
  const suit = state.awaiting.suit;
  const symbols: Record<Suit, string> = { spades: "♠", hearts: "♥", diamonds: "♦", clubs: "♣" };
  return `${rank}${symbols[suit]}`;
}

export function legalMichiganPlays(state: BonanzaState, seat: number): StandardCard[] {
  if (state.phase !== "michigan" || state.turn !== seat) return [];
  const hand = state.hands[seat].filter(isStandardCard);
  if (!state.lead || state.lead.next >= 99) {
    const lowest = lowestStarter(state, seat);
    return lowest ? [lowest] : [];
  }
  if (nextCardAlreadyPlayed(state)) return [];
  const next = hand.find((card) => card.suit === state.lead!.suit && rankValue(card.rank) === state.lead!.next);
  if (next) return [next];
  return [];
}

export function canStartNewMichiganRun(state: BonanzaState, seat: number): boolean {
  if (state.phase !== "michigan" || state.turn !== seat) return false;
  if (!state.lead) return false;
  if (legalMichiganPlays(state, seat).length > 0) return false;
  // Stop: next is dead or nobody can continue — same seat opens opposite color.
  const anyoneCanContinue =
    !nextCardAlreadyPlayed(state) &&
    state.hands.some((hand, index) =>
      hand.some(
        (card) =>
          isStandardCard(card) && state.lead !== null && card.suit === state.lead.suit && rankValue(card.rank) === state.lead.next,
      ),
    );
  if (anyoneCanContinue) return false;
  return Boolean(lowestStarter(state, seat));
}

export function lowestStarter(state: BonanzaState, seat: number): StandardCard | undefined {
  if (!state.lead || state.lead.next >= 99) {
    // Fresh lead or post-stop: prefer lowest of the required opposite color when coming from a stop.
    if (state.lead && state.lead.next >= 99) {
      const opposites = oppositeColorSuits(state.lead.suit);
      const candidates: StandardCard[] = [];
      for (const suit of opposites) {
        const card = lowestOfSuit(state.hands[seat], suit);
        if (card) candidates.push(card);
      }
      if (candidates.length > 0) {
        candidates.sort(
          (left, right) => rankValue(left.rank) - rankValue(right.rank) || SUIT_RANK[left.suit] - SUIT_RANK[right.suit],
        );
        return candidates[0];
      }
    }
    return lowestAny(state.hands[seat]);
  }
  const opposites = oppositeColorSuits(state.lead.suit);
  const candidates: StandardCard[] = [];
  for (const suit of opposites) {
    const card = lowestOfSuit(state.hands[seat], suit);
    if (card) candidates.push(card);
  }
  if (candidates.length > 0) {
    candidates.sort(
      (left, right) => rankValue(left.rank) - rankValue(right.rank) || SUIT_RANK[left.suit] - SUIT_RANK[right.suit],
    );
    return candidates[0];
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

  const continues = legalMichiganPlays(state, seat);
  const starting = !state.lead || state.lead.next >= 99 || (continues.length === 0 && canStartNewMichiganRun(state, seat));
  if (continues.length > 0) {
    if (!continues.some((entry) => cardKey(entry) === cardKey(card))) {
      throw new Error(`Play the ${cardLabel(continues[0])} to continue the suit.`);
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
    hands: hands.map(sortHand),
    discarded: [...state.discarded, card],
    lastPlayed: card,
    lead: {
      suit: card.suit,
      next: rankValue(card.rank) >= 14 ? 15 : rankValue(card.rank) + 1,
    },
    awaiting: {
      suit: card.suit,
      next: rankValue(card.rank) >= 14 ? 15 : rankValue(card.rank) + 1,
    },
    message: `${playerName(state, seat)} played ${cardLabel(card)}.`,
  };
  next = moneyPayout(next, card, seat);
  next = finishIfEmpty(next, seat);
  if (next.phase === "done") return { ...next, awaiting: null };

  if (rankValue(card.rank) >= 14) {
    return {
      ...next,
      lead: { suit: card.suit, next: 99 },
      awaiting: null,
      turn: seat,
      message: `${next.message} Ace stops the suit. Same player opens the other color.`,
    };
  }

  // If the next sequential card was already played, same player continues (new lead).
  if (nextCardAlreadyPlayed(next)) {
    return {
      ...next,
      lead: { suit: card.suit, next: 99 },
      awaiting: null,
      turn: seat,
      message: `${next.message} Next card already played — same seat leads again.`,
    };
  }

  // Find who holds the next card (left around the table from current).
  const need = next.lead!.next;
  const suit = next.lead!.suit;
  for (let step = 1; step <= next.playerCount; step += 1) {
    const candidate = (seat + step) % next.playerCount;
    const has = next.hands[candidate].some(
      (entry) => isStandardCard(entry) && entry.suit === suit && rankValue(entry.rank) === need,
    );
    if (has) {
      return {
        ...next,
        turn: candidate,
        message: `${next.message} Awaiting ${nextCardLabel(next)}.`,
      };
    }
  }

  // Nobody has it (and it wasn't discarded as "already played" edge) — stop, same seat.
  return {
    ...next,
    lead: { suit: card.suit, next: 99 },
    awaiting: null,
    turn: seat,
    message: `${next.message} Stop. Start a new run in the other color.`,
  };
}

export function startNewMichiganRun(state: BonanzaState, card: Card): BonanzaState {
  if (!canStartNewMichiganRun(state, state.turn ?? 0) && !(state.lead && state.lead.next >= 99)) {
    throw new Error("A new Michigan run is not available.");
  }
  return playMichiganCard(state, card);
}

export function bonanzaDetail(state: BonanzaState): string {
  if (state.profit > 0) return "Bonanza win";
  if (state.profit < 0) return "Bonanza loss";
  return "Bonanza push";
}
