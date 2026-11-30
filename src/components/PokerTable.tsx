"use client";

import { useVault } from "@/components/VaultProvider";
import { CardRow, PlayingCard } from "@/components/PlayingCard";
import { RoundResult } from "@/components/RoundResult";
import { isFreshest, latestEntry } from "@/lib/outcome";
import { actPoker, clearPoker, startPoker } from "@/games/session";
import { actorToMove, raisePresets, streetTarget, type PokerAction } from "@/games/poker/engine";
import { cryptoSource } from "@/lib/random";
import { formatChips } from "@utils/format";

export function PokerTable() {
  const { vault, hydrated, update } = useVault();
  const state = vault.poker;
  const seat = state ? actorToMove(state) : null;
  const userTurn = seat === 0 && state?.street !== "complete";
  const user = state?.players[0];
  const cpu = state?.players[1];
  const owed = state && user ? streetTarget(state) - user.committed : 0;
  const presets = state && userTurn ? raisePresets(state, 0) : { half: null, pot: null, allIn: null };
  const revealCpu = Boolean(state && state.street === "complete" && !state.players[1].folded && state.community.length === 5);
  const settled = state?.paid ? latestEntry(vault.history, "poker") : null;

  const send = (action: PokerAction) => {
    const next = actPoker(vault, action, cryptoSource());
    update(() => next);
  };

  const raises = [
    ["Half pot", presets.half],
    ["Pot", presets.pot],
    ["All-in", presets.allIn],
  ].filter((item, index, list): item is [string, number] => {
    const amount = item[1];
    if (typeof amount !== "number") return false;
    return list.findIndex((candidate) => candidate[1] === amount) === index;
  });

  return (
    <section className="game">
      <header className="game-head">
        <div>
          <p className="eyebrow">Table two</p>
          <h1>Texas Hold&apos;em</h1>
        </div>
        <p>Heads-up no-limit. The button posts 10 and acts first before the flop. After that, the big blind acts first.</p>
      </header>
      <div className="felt poker-felt">
        {settled ? <RoundResult entry={settled} balance={isFreshest(vault.history, settled) ? vault.chips : undefined} /> : null}
        <div className="seat">
          <h2>
            House {cpu ? `· ${formatChips(cpu.stack)}` : ""} {state?.button === 1 ? "· button" : ""}
          </h2>
          <CardRow>
            {(cpu?.hole ?? [undefined, undefined]).map((card, index) => (
              <PlayingCard key={index} card={card} hidden={!revealCpu} />
            ))}
          </CardRow>
          {revealCpu && state?.hands[1] ? <p className="hand-label">{state.hands[1].label}</p> : null}
        </div>
        <div className="board">
          <p>
            {state ? `${state.street} · pot ${formatChips(state.pot)}` : "Waiting for a deal"}
          </p>
          <CardRow>
            {(state?.community ?? []).map((card, index) => (
              <PlayingCard key={`${card.rank}${card.suit}${index}`} card={card} />
            ))}
            {Array.from({ length: Math.max(0, 5 - (state?.community.length ?? 0)) }).map((_, index) => (
              <PlayingCard key={`empty-${index}`} hidden />
            ))}
          </CardRow>
        </div>
        <p className="table-message" role="status" key={state?.message ?? "ready"}>
          {state?.message ?? "Deal to post the blinds."}
        </p>
        <div className="seat active-hand">
          <h2>
            You {user ? `· ${formatChips(user.stack)}` : ""} {state?.button === 0 ? "· button" : ""}
          </h2>
          <CardRow>
            {(user?.hole.length ? user.hole : [undefined, undefined]).map((card, index) => (
              <PlayingCard key={index} card={card} hidden={!card} />
            ))}
          </CardRow>
          {state?.hands[0] && state.street === "complete" ? <p className="hand-label">{state.hands[0].label}</p> : null}
        </div>
      </div>
      <div className="controls">
        <div className="action-row">
          {!state || state.paid ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!hydrated || vault.chips < 10}
              onClick={() => {
                const next = startPoker(vault, cryptoSource());
                update(() => next);
              }}
            >
              {state?.paid ? "Next hand" : "Deal"}
            </button>
          ) : null}
          {userTurn ? (
            <>
              {owed > 0 ? (
                <button type="button" className="btn btn-ghost" onClick={() => send({ type: "fold" })}>
                  Fold
                </button>
              ) : null}
              <button type="button" className="btn btn-primary" onClick={() => send(owed > 0 ? { type: "call" } : { type: "check" })}>
                {owed > 0 ? `Call ${formatChips(Math.min(owed, user?.stack ?? owed))}` : "Check"}
              </button>
              {raises.map(([label, amount]) => (
                <button key={label} type="button" className="btn btn-cyan" onClick={() => send({ type: "raiseTo", amount })}>
                  {label} {formatChips(amount)}
                </button>
              ))}
            </>
          ) : null}
          {state?.paid ? (
            <button type="button" className="btn btn-ghost" onClick={() => update(clearPoker)}>
              Leave table
            </button>
          ) : null}
        </div>
      </div>
      <details className="rules">
        <summary>House rules</summary>
        <p>
          Both players get two cards from one shuffled deck. The best five-card hand using the hole cards and the board
          wins. A tie splits the pot, and the extra chip goes to the big blind. The CPU plays a simple hand-strength
          strategy with a little random jitter. It is not a solver.
        </p>
      </details>
    </section>
  );
}
