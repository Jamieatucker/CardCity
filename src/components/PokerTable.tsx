import { useEffect, useState } from "react";
import { useVault } from "@/components/VaultProvider";
import { CardRow, PlayingCard } from "@/components/PlayingCard";
import { RoundResult } from "@/components/RoundResult";
import { isFreshest, latestEntry } from "@/lib/outcome";
import { actPoker, clearPoker, startPoker } from "@/games/session";
import { actorToMove, minRaiseTo, raisePresets, streetTarget, type PokerAction } from "@/games/poker/engine";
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
  const target = state ? streetTarget(state) : 0;
  const tableMin = state && userTurn ? minRaiseTo(state, 0) : null;
  /** Custom raise must clear the current bet by at least $10, and still meet the table minimum. */
  const minCustom = Math.max(target + 10, tableMin ?? target + 10);
  const maxCustom = user ? user.committed + user.stack : 0;
  const [customRaise, setCustomRaise] = useState(minCustom);

  useEffect(() => {
    setCustomRaise(minCustom);
  }, [minCustom, state?.street, state?.pot]);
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

  const customLegal = userTurn && Number.isInteger(customRaise) && customRaise >= minCustom && customRaise <= maxCustom;

  return (
    <section className="game game-compact">
      <header className="game-head game-head-compact">
        <div>
          <p className="eyebrow">Table two</p>
          <h1>Texas Hold&apos;em</h1>
        </div>
        <p className="compact-copy">Heads-up. Blinds 10/20. Raise at least $10 over the current bet.</p>
      </header>
      <div className="felt poker-felt">
        {settled ? <RoundResult entry={settled} balance={isFreshest(vault.history, settled) ? vault.chips : undefined} /> : null}
        <div className="seat seat-compact">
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
          <p>{state ? `${state.street} · pot ${formatChips(state.pot)}` : "Waiting for a deal"}</p>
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
        <div className="seat seat-compact active-hand">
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
      <div className="controls controls-compact">
        <div className="action-row">
          {!state || state.paid ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!hydrated || vault.chips < 10}
              onClick={() => {
                const next = startPoker(clearPoker(vault), cryptoSource());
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
        </div>
        {userTurn && maxCustom > target ? (
          <div className="raise-custom" role="group" aria-label="Custom raise">
            <label htmlFor="custom-raise">
              Raise to (min {formatChips(minCustom)})
            </label>
            <input
              id="custom-raise"
              type="number"
              min={minCustom}
              max={maxCustom}
              step={10}
              value={customRaise}
              onChange={(event) => setCustomRaise(Number(event.target.value))}
            />
            <button
              type="button"
              className="btn btn-cyan"
              disabled={!customLegal}
              onClick={() => send({ type: "raiseTo", amount: customRaise })}
            >
              Raise to {formatChips(customRaise)}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
