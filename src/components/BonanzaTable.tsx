import { useEffect, useState } from "react";
import { BONANZA_ANTE } from "@config/table";
import { useVault } from "@/components/VaultProvider";
import { ClaimBanner } from "@/components/bonanza/ClaimBanner";
import { MichiganHud } from "@/components/bonanza/MichiganHud";
import { CardRow, PlayingCard } from "@/components/PlayingCard";
import { RoundResult } from "@/components/RoundResult";
import { isFreshest, latestEntry } from "@/lib/outcome";
import {
  bonanzaCallClaim,
  bonanzaKeepHand,
  bonanzaPlayCard,
  bonanzaSnoozeClaim,
  bonanzaTakeWidow,
  bonanzaTickClaims,
  clearBonanza,
  setBonanzaPlayers,
  startBonanza,
} from "@/games/session";
import {
  activeClaimPot,
  canStartNewMichiganRun,
  legalMichiganPlays,
  lowestStarter,
  POT_IDS,
  potLabel,
  userCanClaim,
  type PlayerCount,
  type PotId,
} from "@/games/bonanza/engine";
import { cardKey } from "@/lib/cards";
import { cryptoSource } from "@/lib/random";
import { formatChips } from "@utils/format";

const PLAYER_OPTIONS: PlayerCount[] = [4, 5, 6];

export function BonanzaTable() {
  const { vault, hydrated, update } = useVault();
  const state = vault.bonanza;
  const live = Boolean(state && !state.paid);
  const [players, setPlayers] = useState<PlayerCount>(vault.bonanzaPlayers);
  const settled = state?.paid ? latestEntry(vault.history, "bonanza") : null;
  const anteCost = BONANZA_ANTE * 10;
  const highlighted = playableKeys(state);
  const claim = state ? activeClaimPot(state) : null;
  const tablePlayers = live && state ? state.playerCount : players;

  /** Keep the seat picker aligned with vault preference / live hand after hydrate or refresh. */
  useEffect(() => {
    if (!hydrated) return;
    if (state && !state.paid) setPlayers(state.playerCount);
    else setPlayers(vault.bonanzaPlayers);
  }, [hydrated, vault.bonanzaPlayers, state, state?.playerCount, state?.paid]);

  useEffect(() => {
    if (!state || state.phase !== "claims" || state.claimWaiting || state.paid) return;
    const timer = window.setTimeout(() => {
      update((current) => bonanzaTickClaims(current, cryptoSource()));
    }, 900);
    return () => window.clearTimeout(timer);
  }, [state, update]);

  return (
    <section className="game game-compact">
      <header className="game-head game-head-compact">
        <div>
          <p className="eyebrow">Board game</p>
          <h1>Bonanza</h1>
        </div>
        <p className="compact-copy">
          {tablePlayers} players · ante {formatChips(anteCost)}. Call pots, then Michigan for the kitty.
        </p>
      </header>

      <div className="felt poker-felt bonanza-felt">
        {settled ? <RoundResult entry={settled} balance={isFreshest(vault.history, settled) ? vault.chips : undefined} /> : null}

        <div className="bonanza-board" aria-label="Bonanza pots">
          {POT_IDS.map((id) => (
            <div
              key={id}
              className={`bonanza-pot ${id === "kitty" ? "kitty" : ""} ${claim === id ? "pot-active" : ""}`}
            >
              <span>{potLabel(id as PotId)}</span>
              <strong>{formatChips(state?.pots[id] ?? BONANZA_ANTE * tablePlayers)}</strong>
            </div>
          ))}
        </div>

        {state?.phase === "claims" && claim ? <ClaimBanner pot={claim} message={state.message} /> : null}
        {state?.phase === "michigan" ? <MichiganHud state={state} /> : null}

        <p className="table-message" role="status" key={state?.message ?? "ready"}>
          {state?.message ?? "Pick a table size and deal."}
        </p>

        {state ? (
          <div className="bonanza-seats">
            {state.hands.map((hand, seat) => (
              <div key={seat} className={`seat seat-compact ${state.turn === seat ? "active-hand" : ""}`}>
                <h2>
                  {state.names[seat]} · {hand.length}
                  {state.dealer === seat ? " · deal" : ""}
                </h2>
                {seat === 0 ? (
                  <CardRow>
                    {hand.map((card, index) => {
                      const key = cardKey(card);
                      const canPlay = highlighted.has(key);
                      return (
                        <PlayingCard
                          key={`you-${key}-${index}`}
                          card={card}
                          selected={canPlay}
                          onSelect={canPlay ? () => update((current) => bonanzaPlayCard(current, card, cryptoSource())) : undefined}
                        />
                      );
                    })}
                  </CardRow>
                ) : (
                  <p className="hand-label">{hand.length} cards hidden</p>
                )}
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <div className="controls controls-compact">
        {!live ? (
          <div className="chip-row" role="group" aria-label="Players">
            {PLAYER_OPTIONS.map((count) => (
              <button
                key={count}
                type="button"
                className={`chip ${players === count ? "selected" : ""}`}
                aria-pressed={players === count}
                disabled={!hydrated}
                onClick={() => {
                  setPlayers(count);
                  update((current) => setBonanzaPlayers(current, count));
                }}
              >
                {count} players
              </button>
            ))}
          </div>
        ) : null}
        <div className="action-row">
          {!live ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!hydrated || vault.chips < anteCost}
              onClick={() =>
                update((current) => startBonanza(clearBonanza(setBonanzaPlayers(current, players)), cryptoSource(), undefined, players))
              }
            >
              Deal · {formatChips(anteCost)}
            </button>
          ) : null}
          {state?.phase === "widow" && state.dealer === 0 ? (
            <>
              <button type="button" className="btn btn-primary" onClick={() => update((current) => bonanzaKeepHand(current, cryptoSource()))}>
                Keep hand
              </button>
              <button type="button" className="btn btn-cyan" onClick={() => update((current) => bonanzaTakeWidow(current, cryptoSource()))}>
                Take widow
              </button>
            </>
          ) : null}
          {state && userCanClaim(state) ? (
            <>
              <button type="button" className="btn btn-primary" onClick={() => update((current) => bonanzaCallClaim(current, cryptoSource()))}>
                Call pot
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => update((current) => bonanzaSnoozeClaim(current, cryptoSource()))}>
                Snooze
              </button>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function playableKeys(state: ReturnType<typeof useVault>["vault"]["bonanza"]): Set<string> {
  const keys = new Set<string>();
  if (!state || state.phase !== "michigan" || state.turn !== 0) return keys;
  for (const card of legalMichiganPlays(state, 0)) keys.add(cardKey(card));
  if (keys.size > 0) return keys;
  if (!canStartNewMichiganRun(state, 0) && !(state.lead && state.lead.next >= 99)) return keys;
  const starter = lowestStarter(state, 0);
  if (starter) keys.add(cardKey(starter));
  return keys;
}
