import type { RandomSource } from "@/lib/random";
import type { StandardCard } from "@/lib/cards";
import {
  advanceClaimIfReady,
  canStartNewMichiganRun,
  cpuWidow,
  finishIfEmpty,
  legalMichiganPlays,
  lowestAny,
  lowestStarter,
  playMichiganCard,
  startNewMichiganRun,
  type BonanzaState,
} from "@/games/bonanza/engine";

export type MichiganCpuChoice =
  | { type: "continue"; card: StandardCard }
  | { type: "new-run"; card: StandardCard }
  | { type: "force-lead"; card: StandardCard }
  | { type: "empty" }
  | { type: "noop" };

export function chooseMichiganPlay(state: BonanzaState, seat: number): MichiganCpuChoice {
  if (state.phase !== "michigan" || state.turn !== seat) return { type: "noop" };

  const continues = legalMichiganPlays(state, seat);
  if (continues.length > 0) return { type: "continue", card: continues[0] };

  if (canStartNewMichiganRun(state, seat) || (state.lead && state.lead.next >= 99)) {
    const starter = lowestStarter(state, seat);
    if (!starter) return { type: "noop" };
    return { type: "new-run", card: starter };
  }

  const starter = lowestAny(state.hands[seat]);
  if (!starter) return { type: "empty" };
  return { type: "force-lead", card: starter };
}

export function applyMichiganChoice(state: BonanzaState, choice: MichiganCpuChoice, seat: number): BonanzaState {
  switch (choice.type) {
    case "noop":
      return state;
    case "continue":
      return playMichiganCard(state, choice.card);
    case "new-run":
      return startNewMichiganRun(state, choice.card);
    case "force-lead":
      return playMichiganCard({ ...state, lead: null }, choice.card);
    case "empty":
      return finishIfEmpty(state, seat);
  }
}

export function cpuMichigan(state: BonanzaState): BonanzaState {
  if (state.phase !== "michigan" || state.turn === null || state.turn === 0) return state;
  return applyMichiganChoice(state, chooseMichiganPlay(state, state.turn), state.turn);
}

/**
 * Advance house actions: widow (if CPU deals), claim pots that are not waiting on the user,
 * and Michigan turns for every CPU seat until the user must act or the hand ends.
 */
export function advanceCpu(state: BonanzaState, source: RandomSource): BonanzaState {
  let next = state;
  if (next.phase === "widow" && next.dealer !== 0) next = cpuWidow(next, source);

  let guard = 0;
  while (next.phase === "claims" && !next.claimWaiting && !next.paid && guard < 20) {
    guard += 1;
    const before = next.claimStep;
    next = advanceClaimIfReady(next);
    if (next.claimStep === before && next.phase === "claims" && !next.claimWaiting) break;
  }

  guard = 0;
  while (next.phase === "michigan" && next.turn !== null && next.turn !== 0 && !next.paid && guard < 400) {
    guard += 1;
    const beforeTurn = next.turn;
    const beforeLen = next.hands[beforeTurn].length;
    next = cpuMichigan(next);
    if (next.turn === beforeTurn && next.hands[beforeTurn]?.length === beforeLen && next.phase === "michigan") {
      // Stuck — force a stop lead if possible.
      const choice = chooseMichiganPlay(next, beforeTurn);
      if (choice.type === "noop") break;
      next = applyMichiganChoice(next, choice, beforeTurn);
      if (next.turn === beforeTurn && next.hands[beforeTurn]?.length === beforeLen) break;
    }
  }
  return next;
}
