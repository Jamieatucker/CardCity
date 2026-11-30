import { nextCardLabel, type BonanzaState } from "@/games/bonanza/engine";
import { cardLabel } from "@/lib/cards";

interface MichiganHudProps {
  state: BonanzaState;
}

/** Michigan round HUD: last card played, next expected card, and whose turn it is. */
export function MichiganHud({ state }: MichiganHudProps) {
  const next =
    nextCardLabel(state) ?? (state.lead?.next === 99 ? "New color" : "Lead");
  const turn = state.turn === null ? "—" : (state.names[state.turn] ?? "—");

  return (
    <div className="michigan-hud" aria-live="polite">
      <div>
        <span className="hud-label">Played</span>
        <strong>{state.lastPlayed ? cardLabel(state.lastPlayed) : "—"}</strong>
      </div>
      <div>
        <span className="hud-label">Next</span>
        <strong>{next}</strong>
      </div>
      <div>
        <span className="hud-label">Turn</span>
        <strong>{turn}</strong>
      </div>
    </div>
  );
}
