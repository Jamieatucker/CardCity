import { BIG_BLIND, SMALL_BLIND } from "@config/table";
import { shuffledShoe, type Card } from "@/lib/cards";
import type { RandomSource } from "@/lib/random";
import { bestHand, type HandRank } from "@/games/poker/evaluator";

export type Seat = 0 | 1;
export type Street = "preflop" | "flop" | "turn" | "river" | "complete";

export interface PokerPlayer {
  id: "user" | "cpu";
  hole: Card[];
  stack: number;
  committed: number;
  folded: boolean;
  allIn: boolean;
  acted: boolean;
}

export interface PokerState {
  deck: Card[];
  players: [PokerPlayer, PokerPlayer];
  button: Seat;
  community: Card[];
  pot: number;
  street: Street;
  toAct: Seat;
  currentBet: number;
  minRaise: number;
  sb: number;
  bb: number;
  /** User stack before blinds. Profit is measured against this. */
  startingStack: number;
  message: string;
  hands: [HandRank | null, HandRank | null];
  winners: Seat[] | null;
  paid: boolean;
}

export type PokerAction =
  | { type: "fold" }
  | { type: "check" }
  | { type: "call" }
  | { type: "raiseTo"; amount: number };

function other(seat: Seat): Seat {
  return seat === 0 ? 1 : 0;
}

function livePlayers(state: PokerState): PokerPlayer[] {
  return state.players.filter((player) => !player.folded);
}

export function streetTarget(state: PokerState): number {
  const live = livePlayers(state);
  if (live.length === 0) return 0;
  return Math.max(...live.map((player) => player.committed));
}

export function bettingComplete(state: PokerState): boolean {
  if (state.street === "complete") return true;
  const live = livePlayers(state);
  if (live.length < 2) return true;
  const target = Math.max(...live.map((player) => player.committed));
  return live.every((player) => player.allIn || (player.acted && player.committed === target));
}

export function actorToMove(state: PokerState): Seat | null {
  if (state.street === "complete" || bettingComplete(state)) return null;
  const target = streetTarget(state);
  const order: Seat[] = [state.toAct, other(state.toAct)];
  for (const seat of order) {
    const player = state.players[seat];
    if (player.folded || player.allIn) continue;
    if (!player.acted || player.committed < target) return seat;
  }
  return null;
}

function draw(state: PokerState): Card {
  const card = state.deck.shift();
  if (!card) throw new Error("The deck ran out");
  return card;
}

function burn(state: PokerState): void {
  draw(state);
}

function pay(state: PokerState, seat: Seat, amount: number): number {
  const player = state.players[seat];
  const paid = Math.min(player.stack, amount);
  player.stack -= paid;
  player.committed += paid;
  state.pot += paid;
  if (player.stack === 0) player.allIn = true;
  return paid;
}

function handOrNull(state: PokerState, seat: Seat): HandRank | null {
  if (state.players[seat].folded) return null;
  const cards = [...state.players[seat].hole, ...state.community];
  if (cards.length < 5) return null;
  return bestHand(cards);
}

function finish(state: PokerState, winners: Seat[], message: string): void {
  state.winners = winners;
  state.street = "complete";
  state.message = message;
  state.hands = [handOrNull(state, 0), handOrNull(state, 1)];
  state.pot = 0;
}

function award(state: PokerState, seat: Seat, message: string): void {
  state.players[seat].stack += state.pot;
  finish(state, [seat], message);
}

function showdown(state: PokerState): void {
  const user = bestHand([...state.players[0].hole, ...state.community]);
  const cpu = bestHand([...state.players[1].hole, ...state.community]);
  state.hands = [user, cpu];
  if (user.score === cpu.score) {
    const bigBlind = other(state.button);
    const share = Math.floor(state.pot / 2);
    const odd = state.pot % 2;
    state.players[0].stack += share + (bigBlind === 0 ? odd : 0);
    state.players[1].stack += share + (bigBlind === 1 ? odd : 0);
    finish(state, [0, 1], "Split pot.");
    return;
  }
  const seat: Seat = user.score > cpu.score ? 0 : 1;
  const label = seat === 0 ? user.label : cpu.label;
  const winnerStack = state.players[seat].stack + state.pot;
  state.players[seat].stack = winnerStack;
  finish(state, [seat], seat === 0 ? `You win with ${label}.` : `CPU wins with ${label}.`);
}

function dealCommunity(state: PokerState): void {
  if (state.community.length === 0) {
    burn(state);
    state.community.push(draw(state), draw(state), draw(state));
    state.street = "flop";
    return;
  }
  if (state.community.length === 3) {
    burn(state);
    state.community.push(draw(state));
    state.street = "turn";
    return;
  }
  if (state.community.length === 4) {
    burn(state);
    state.community.push(draw(state));
    state.street = "river";
  }
}

function openStreet(state: PokerState): void {
  for (const player of state.players) {
    player.committed = 0;
    player.acted = false;
  }
  state.currentBet = 0;
  state.minRaise = state.bb;
  const bigBlind = other(state.button);
  state.toAct = bigBlind;
  const next = actorToMove(state);
  if (next !== null) state.toAct = next;
}

function closeOrContinue(state: PokerState): void {
  if (state.street === "complete" || state.players.some((player) => player.folded)) return;
  if (!bettingComplete(state)) {
    const next = actorToMove(state);
    if (next !== null) state.toAct = next;
    return;
  }
  const unmatched = livePlayers(state).filter((player) => !player.allIn);
  const bettingLeft = unmatched.length >= 2;
  if (state.street === "river") {
    showdown(state);
    return;
  }
  dealCommunity(state);
  if (!bettingLeft) {
    while (state.community.length < 5) dealCommunity(state);
    showdown(state);
    return;
  }
  openStreet(state);
}

export function createPoker(options: {
  userStack: number;
  /** Defaults to the user's stack so both seats start even. */
  cpuStack?: number;
  button: Seat;
  source: RandomSource;
  deck?: Card[];
  sb?: number;
  bb?: number;
}): PokerState {
  const sb = options.sb ?? SMALL_BLIND;
  const bb = options.bb ?? BIG_BLIND;
  const cpuStack = options.cpuStack ?? options.userStack;
  if (!Number.isInteger(options.userStack) || options.userStack < sb) {
    throw new Error("You need at least the small blind to sit down");
  }
  const deck = options.deck ? options.deck.map((card) => ({ ...card })) : shuffledShoe(options.source);
  const state: PokerState = {
    deck,
    players: [
      { id: "user", hole: [], stack: options.userStack, committed: 0, folded: false, allIn: false, acted: false },
      { id: "cpu", hole: [], stack: cpuStack, committed: 0, folded: false, allIn: false, acted: false },
    ],
    button: options.button,
    community: [],
    pot: 0,
    street: "preflop",
    toAct: options.button,
    currentBet: 0,
    minRaise: bb,
    sb,
    bb,
    startingStack: options.userStack,
    message: "Blinds are posted.",
    hands: [null, null],
    winners: null,
    paid: false,
  };
  pay(state, options.button, sb);
  pay(state, other(options.button), bb);
  state.currentBet = streetTarget(state);
  const first = draw(state);
  const second = draw(state);
  const third = draw(state);
  const fourth = draw(state);
  state.players[0].hole = [first, third];
  state.players[1].hole = [second, fourth];
  const opener = actorToMove(state);
  if (opener !== null) state.toAct = opener;
  return state;
}

export function minRaiseTo(state: PokerState, seat: Seat): number | null {
  const player = state.players[seat];
  if (player.folded || player.allIn) return null;
  const target = streetTarget(state);
  const minimum = target === 0 ? state.bb : target + state.minRaise;
  const maximum = player.committed + player.stack;
  if (maximum <= target) return null;
  return Math.min(maximum, Math.max(minimum, target + 1));
}

export function maxCommit(state: PokerState, seat: Seat): number {
  const player = state.players[seat];
  return player.committed + player.stack;
}

export function applyAction(state: PokerState, seat: Seat, action: PokerAction): PokerState {
  const next = structuredClone(state);
  if (next.street === "complete") throw new Error("This hand is over");
  const expected = actorToMove(next);
  if (expected !== seat) throw new Error("It is not your turn");
  const player = next.players[seat];
  const target = streetTarget(next);

  if (action.type === "fold") {
    player.folded = true;
    player.acted = true;
    const winner = other(seat);
    award(next, winner, seat === 0 ? "You fold." : "CPU folds.");
    return next;
  }

  if (action.type === "check") {
    if (player.committed !== target) throw new Error("You cannot check facing a bet");
    player.acted = true;
    next.message = seat === 0 ? "You check." : "CPU checks.";
  } else if (action.type === "call") {
    const owed = target - player.committed;
    if (owed <= 0) throw new Error("There is nothing to call");
    pay(next, seat, owed);
    player.acted = true;
    next.message = seat === 0 ? "You call." : "CPU calls.";
  } else {
    const raiseTo = action.amount;
    const maximum = player.committed + player.stack;
    if (!Number.isInteger(raiseTo) || raiseTo > maximum) throw new Error("That raise does not fit the stack");
    if (raiseTo <= target) throw new Error("A raise has to be more than the current bet");
    const fullMinimum = target === 0 ? next.bb : target + next.minRaise;
    const shortAllIn = raiseTo === maximum && raiseTo < fullMinimum;
    if (raiseTo < fullMinimum && !shortAllIn) throw new Error("That raise is below the minimum");
    const increase = raiseTo - target;
    if (!shortAllIn) next.minRaise = Math.max(next.minRaise, target === 0 ? raiseTo : increase);
    pay(next, seat, raiseTo - player.committed);
    player.acted = true;
    if (!shortAllIn) {
      const opponent = next.players[other(seat)];
      if (!opponent.folded && !opponent.allIn) opponent.acted = false;
    }
    next.message = seat === 0 ? "You raise." : "CPU raises.";
  }

  next.currentBet = streetTarget(next);
  closeOrContinue(next);
  return next;
}

export function pokerDetail(state: PokerState): string {
  if (state.players[0].folded) return "Fold";
  if (state.players[1].folded) return "Opponent fold";
  return state.hands[0]?.label ?? "Showdown";
}

export function raisePresets(state: PokerState, seat: Seat): { half: number | null; pot: number | null; allIn: number | null } {
  const empty = { half: null, pot: null, allIn: null };
  if (actorToMove(state) !== seat) return empty;
  const player = state.players[seat];
  const target = streetTarget(state);
  const maximum = player.committed + player.stack;
  if (maximum <= target) return empty;
  const owed = Math.max(0, target - player.committed);
  const potAfterCall = state.pot + owed;
  const fullMinimum = target === 0 ? state.bb : target + state.minRaise;
  const legal = (amount: number) => {
    const capped = Math.min(maximum, amount);
    if (capped <= target) return null;
    if (capped < fullMinimum && capped !== maximum) return null;
    return capped;
  };
  return {
    half: legal(target + Math.max(state.bb, Math.floor(potAfterCall / 2))),
    pot: legal(target + Math.max(state.bb, potAfterCall)),
    allIn: legal(maximum),
  };
}
