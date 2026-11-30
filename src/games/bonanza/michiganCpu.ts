import type { RandomSource } from "@/lib/random";
import type { Card, StandardCard } from "@/lib/cards";
import {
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

/** Pure decision for the house seat in Michigan. Fixtures assert this without mutating pots. */
export function chooseMichiganPlay(state: BonanzaState, seat: 0 | 1 = 1): MichiganCpuChoice {
  if (state.phase !== "michigan" || state.turn !== seat) return { type: "noop" };

  const continues = legalMichiganPlays(state, seat);
  if (continues.length > 0) return { type: "continue", card: continues[0] };

  if (canStartNewMichiganRun(state, seat)) {
    const starter = lowestStarter(state, seat);
    if (!starter) return { type: "noop" };
    return { type: "new-run", card: starter };
  }

  const starter = lowestAny(state.hands[seat]);
  if (!starter) return { type: "empty" };
  return { type: "force-lead", card: starter };
}

export function applyMichiganChoice(state: BonanzaState, choice: MichiganCpuChoice, seat: 0 | 1 = 1): BonanzaState {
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

/** One house Michigan action using the greedy continue / opposite-color lead policy. */
export function cpuMichigan(state: BonanzaState): BonanzaState {
  return applyMichiganChoice(state, chooseMichiganPlay(state, 1), 1);
}

export function advanceCpu(state: BonanzaState, source: RandomSource): BonanzaState {
  let next = state;
  if (next.phase === "widow" && next.dealer === 1) next = cpuWidow(next, source);
  while (next.phase === "michigan" && next.turn === 1 && !next.paid) {
    next = cpuMichigan(next);
  }
  return next;
}

export type { Card };
