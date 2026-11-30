
import { useState } from "react";
import { BLACKJACK_DENOMS } from "@config/table";
import { useVault } from "@/components/VaultProvider";
import { CardRow, PlayingCard } from "@/components/PlayingCard";
import { RoundResult } from "@/components/RoundResult";
import { isFreshest, latestEntry } from "@/lib/outcome";
import { actBlackjack, clearBlackjack, startBlackjack } from "@/games/session";
import { legalActions, totalLabel, type BjAction } from "@/games/blackjack/engine";
import { cryptoSource } from "@/lib/random";
import { formatChips } from "@utils/format";

export function BlackjackTable() {
  const { vault, hydrated, update } = useVault();
  const [bet, setBet] = useState<number>(BLACKJACK_DENOMS[0]);
  const state = vault.blackjack;
  const live = Boolean(state && !state.paid);
  const settled = state?.paid ? latestEntry(vault.history, "blackjack") : null;
  const actions = state ? legalActions(state, vault.chips) : [];

  return (
    <section className="game game-compact">
      <header className="game-head game-head-compact">
        <div>
          <p className="eyebrow">Table one</p>
          <h1>Blackjack</h1>
        </div>
        <p className="compact-copy">Dealer stands on soft 17. Blackjack pays 3:2. Split aces get one card each.</p>
      </header>
      <div className="felt">
        {settled ? <RoundResult entry={settled} balance={isFreshest(vault.history, settled) ? vault.chips : undefined} /> : null}
        <div className="seat seat-compact">
          <h2>Dealer {state && state.phase === "done" ? `· ${totalLabel(state.dealer)}` : ""}</h2>
          <CardRow>
            {state ? (
              <>
                <PlayingCard card={state.dealer[0]} />
                <PlayingCard card={state.dealer[1]} hidden={state.phase === "player"} />
                {state.dealer.slice(2).map((card, index) => (
                  <PlayingCard key={`${card.rank}${card.suit}${index}`} card={card} />
                ))}
              </>
            ) : (
              <PlayingCard hidden />
            )}
          </CardRow>
        </div>
        <p className="table-message" role="status" key={state?.message ?? "ready"}>
          {state?.message ?? "Pick a bet and deal."}
        </p>
        {state?.hands.map((hand, index) => (
          <div key={index} className={`seat seat-compact ${state.active === index ? "active-hand" : ""}`}>
            <h2>
              You {state.hands.length > 1 ? `· hand ${index + 1}` : ""} · {totalLabel(hand.cards)} · {formatChips(hand.bet)}
            </h2>
            <CardRow>
              {hand.cards.map((card, cardIndex) => (
                <PlayingCard key={`${card.rank}${card.suit}${cardIndex}`} card={card} />
              ))}
            </CardRow>
          </div>
        ))}
      </div>
      <div className="controls controls-compact">
        <div className="chip-row" role="group" aria-label="Bet size">
          {BLACKJACK_DENOMS.map((amount) => (
            <button
              key={amount}
              type="button"
              className={`chip ${bet === amount ? "selected" : ""}`}
              aria-pressed={bet === amount}
              disabled={!hydrated || live}
              onClick={() => setBet(amount)}
            >
              {formatChips(amount)}
            </button>
          ))}
        </div>
        <div className="action-row">
          {!live ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!hydrated || vault.chips < bet}
              onClick={() => {
                const next = startBlackjack(vault, bet, cryptoSource());
                update(() => next);
              }}
            >
              {state?.paid ? "Deal next" : "Deal"}
            </button>
          ) : (
            (["hit", "stand", "double", "split"] as BjAction[]).map((action) => (
              <button
                key={action}
                type="button"
                className={action === "hit" ? "btn btn-primary" : "btn btn-cyan"}
                disabled={!actions.includes(action)}
                onClick={() => {
                  const next = actBlackjack(vault, action);
                  update(() => next);
                }}
              >
                {action === "double" ? "Double" : action === "split" ? "Split" : action === "hit" ? "Hit" : "Stand"}
              </button>
            ))
          )}
          {state?.paid ? (
            <button type="button" className="btn btn-ghost" onClick={() => update(clearBlackjack)}>
              Clear table
            </button>
          ) : null}
        </div>
      </div>
      <details className="rules">
        <summary>House rules</summary>
        <p>
          Face cards count as 10. Aces count as 1 or 11. The dealer peeks for blackjack and hits until 17, including
          soft 17. You may double the first two cards, or split one matching rank. A split hand cannot be a blackjack.
          Both seats are dealt from the same shuffled 52-card shoe.
        </p>
      </details>
    </section>
  );
}
