import { BONANZA_ANTE } from "@config/table";
import { useVault } from "@/components/VaultProvider";
import { CardRow, PlayingCard } from "@/components/PlayingCard";
import { RoundResult } from "@/components/RoundResult";
import { isFreshest, latestEntry } from "@/lib/outcome";
import {
  bonanzaKeepHand,
  bonanzaPlayCard,
  bonanzaTakeWidow,
  clearBonanza,
  startBonanza,
} from "@/games/session";
import {
  canStartNewMichiganRun,
  legalMichiganPlays,
  POT_IDS,
  potLabel,
  type PotId,
} from "@/games/bonanza/engine";
import { cardKey, isStandardCard, rankValue, type Card } from "@/lib/cards";
import { cryptoSource } from "@/lib/random";
import { formatChips } from "@utils/format";

export function BonanzaTable() {
  const { vault, hydrated, update } = useVault();
  const state = vault.bonanza;
  const live = Boolean(state && !state.paid);
  const settled = state?.paid ? latestEntry(vault.history, "bonanza") : null;
  const anteCost = BONANZA_ANTE * 10;
  const highlighted = playableKeys(state);

  return (
    <section className="game">
      <header className="game-head">
        <div>
          <p className="eyebrow">Board game</p>
          <h1>Bonanza</h1>
        </div>
        <p>
          Ante {formatChips(BONANZA_ANTE)} on each of ten pots ({formatChips(anteCost)} total). Claim the upper board,
          compare poker hands, then play Michigan for the kitty.
        </p>
      </header>

      <div className="felt poker-felt">
        {settled ? <RoundResult entry={settled} balance={isFreshest(vault.history, settled) ? vault.chips : undefined} /> : null}

        <div className="bonanza-board" aria-label="Bonanza pots">
          {POT_IDS.map((id) => (
            <div key={id} className={`bonanza-pot ${id === "kitty" ? "kitty" : ""}`}>
              <span>{potLabel(id as PotId)}</span>
              <strong>{formatChips(state?.pots[id] ?? BONANZA_ANTE * 2)}</strong>
            </div>
          ))}
        </div>

        <p className="table-message" role="status" key={state?.message ?? "ready"}>
          {state?.message ?? "Ante the board and deal when you are ready."}
        </p>

        {state ? (
          <>
            <div className="seat">
              <h2>House · {state.hands[1].length} cards</h2>
              <CardRow>
                {state.hands[1].slice(0, 8).map((card, index) => (
                  <PlayingCard key={`cpu-${cardKey(card)}-${index}`} hidden={state.phase !== "done"} card={card} />
                ))}
                {state.hands[1].length > 8 ? <span className="hand-label">+{state.hands[1].length - 8} more</span> : null}
              </CardRow>
            </div>

            {state.claims.length > 0 ? (
              <ul className="claim-log">
                {state.claims.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : null}

            <div className="seat active-hand">
              <h2>You · {state.hands[0].length} cards</h2>
              <CardRow>
                {state.hands[0].map((card, index) => {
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
            </div>
          </>
        ) : null}
      </div>

      <div className="controls">
        <div className="action-row">
          {!live ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!hydrated || vault.chips < anteCost}
              onClick={() => update((current) => startBonanza(clearBonanza(current), cryptoSource()))}
            >
              Deal Bonanza · {formatChips(anteCost)}
            </button>
          ) : null}
          {state?.phase === "widow" && state.dealer === 0 ? (
            <>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => update((current) => bonanzaKeepHand(current, cryptoSource()))}
              >
                Keep hand
              </button>
              <button
                type="button"
                className="btn btn-cyan"
                onClick={() => update((current) => bonanzaTakeWidow(current, cryptoSource()))}
              >
                Take widow
              </button>
            </>
          ) : null}
        </div>
      </div>

      <details className="rules">
        <summary>Bonanza rules</summary>
        <p>
          Each player antes on Joker, Q♠/J♦, Sequence, 10♦/2♠, Poker, A♠, K♥, Q♦, J♣, and the Kitty. The dealer may keep
          their hand or swap for the unseen widow. Upper pots pay for matching cards, the best three-card suit sequence,
          and the best five-card poker hand. Michigan plays ascending suits; money cards pay their pots; first player out
          wins the kitty plus one ante per card left in the other hand.
        </p>
      </details>
    </section>
  );
}

function playableKeys(state: ReturnType<typeof useVault>["vault"]["bonanza"]): Set<string> {
  const keys = new Set<string>();
  if (!state || state.phase !== "michigan" || state.turn !== 0) return keys;
  for (const card of legalMichiganPlays(state, 0)) keys.add(cardKey(card));
  if (keys.size > 0 || !canStartNewMichiganRun(state, 0)) return keys;
  const lead = state.lead;
  const standards = state.hands[0].filter(isStandardCard);
  if (!lead) {
    const lowest = [...standards].sort((a, b) => rankValue(a.rank) - rankValue(b.rank))[0];
    if (lowest) keys.add(cardKey(lowest));
    return keys;
  }
  const red = lead.suit === "hearts" || lead.suit === "diamonds";
  const opposites = red ? (["spades", "clubs"] as const) : (["hearts", "diamonds"] as const);
  for (const suit of opposites) {
    const suited = standards.filter((card) => card.suit === suit).sort((a, b) => rankValue(a.rank) - rankValue(b.rank));
    if (suited[0]) {
      keys.add(cardKey(suited[0]));
      return keys;
    }
  }
  const lowest = [...standards].sort((a, b) => rankValue(a.rank) - rankValue(b.rank))[0];
  if (lowest) keys.add(cardKey(lowest));
  return keys;
}
