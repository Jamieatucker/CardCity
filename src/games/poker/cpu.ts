import { rankValue, type Card } from "@/lib/cards";
import type { RandomSource } from "@/lib/random";
import { clamp } from "@utils/format";
import { bestHand } from "@/games/poker/evaluator";
import {
  actorToMove,
  applyAction,
  maxCommit,
  minRaiseTo,
  streetTarget,
  type PokerAction,
  type PokerState,
  type Seat,
} from "@/games/poker/engine";

/** Chen-style preflop estimate scaled to 0–1. Pairs and suited broadways rate highest. */
export function preflopStrength(first: Card, second: Card): number {
  const high = Math.max(rankValue(first.rank), rankValue(second.rank));
  const low = Math.min(rankValue(first.rank), rankValue(second.rank));
  const suited = first.suit === second.suit;
  const gap = high - low;
  if (first.rank === second.rank) {
    return clamp(0.5 + ((high - 2) / 12) * 0.48, 0, 0.99);
  }
  let score = (high + low) / 32;
  if (suited) score += 0.08;
  if (gap === 1) score += 0.06;
  else if (gap === 2) score += 0.03;
  else if (gap >= 5) score -= 0.08;
  if (high >= 13 && low >= 10) score += 0.1;
  return clamp(score, 0.04, 0.9);
}

const MADE: Record<string, number> = {
  "high-card": 0.28,
  pair: 0.5,
  "two-pair": 0.68,
  "three-of-a-kind": 0.78,
  straight: 0.84,
  flush: 0.88,
  "full-house": 0.94,
  "four-of-a-kind": 0.98,
  "straight-flush": 1,
};

export function postflopStrength(hole: readonly Card[], community: readonly Card[]): number {
  const cards = [...hole, ...community];
  if (cards.length < 5) return preflopStrength(hole[0], hole[1]);
  const rank = bestHand(cards);
  return MADE[rank.category] ?? 0.3;
}

export function chooseAction(state: PokerState, seat: Seat, source: RandomSource): PokerAction {
  const player = state.players[seat];
  const target = streetTarget(state);
  const owed = target - player.committed;
  const base =
    state.community.length >= 3
      ? postflopStrength(player.hole, state.community)
      : preflopStrength(player.hole[0], player.hole[1]);
  const jitter = ((source.nextUint32() % 11) - 5) / 100;
  const strength = clamp(base + jitter, 0, 1);
  const raiseFloor = minRaiseTo(state, seat);
  const allIn = maxCommit(state, seat);

  const raiseTo = (mode: "half" | "pot"): number | null => {
    if (raiseFloor === null) return null;
    const potAfterCall = state.pot + Math.max(0, owed);
    const extra = mode === "half" ? Math.max(state.bb, Math.floor(potAfterCall / 2)) : Math.max(state.bb, potAfterCall);
    const desired = Math.min(allIn, target + extra);
    if (desired <= target) return null;
    if (desired < raiseFloor && desired !== allIn) return raiseFloor <= allIn ? raiseFloor : null;
    return desired;
  };

  if (owed <= 0) {
    if (strength >= 0.78) {
      const amount = raiseTo("pot");
      if (amount) return { type: "raiseTo", amount };
    }
    if (strength >= 0.64) {
      const amount = raiseTo("half");
      if (amount) return { type: "raiseTo", amount };
    }
    return { type: "check" };
  }

  const potOdds = owed / (state.pot + owed);
  if (strength >= 0.86) {
    const amount = raiseTo("pot");
    if (amount && amount > target) return { type: "raiseTo", amount };
  }
  if (strength >= Math.max(0.4, potOdds + 0.04) || (owed <= state.bb && strength >= 0.26)) {
    return { type: "call" };
  }
  return { type: "fold" };
}

/** Plays every CPU decision until the user must act or the hand ends. */
export function withCpu(state: PokerState, source: RandomSource): PokerState {
  let next = state;
  for (let guard = 0; guard < 16; guard += 1) {
    if (next.street === "complete" || actorToMove(next) !== 1) return next;
    next = applyAction(next, 1, chooseAction(next, 1, source));
  }
  return next;
}
