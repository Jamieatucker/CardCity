import { isRedSuit, suitSymbol, type Card } from "@/lib/cards";

export function PlayingCard({ card, hidden = false }: { card?: Card; hidden?: boolean }) {
  const faceUp = Boolean(card) && !hidden;
  if (!faceUp || !card) {
    const id = card ? `${card.rank}${card.suit}` : "empty";
    return <div key={`down-${id}`} className="playing-card back deal-in" role="img" aria-label="Face-down card" />;
  }
  const symbol = suitSymbol(card.suit);
  return (
    <div
      key={`${card.rank}${card.suit}`}
      className={`playing-card face-in ${isRedSuit(card.suit) ? "red" : "black"}`}
      role="img"
      aria-label={`${card.rank} of ${card.suit}`}
    >
      <span>
        {card.rank}
        {symbol}
      </span>
      <strong>{symbol}</strong>
      <span className="flip">
        {card.rank}
        {symbol}
      </span>
    </div>
  );
}

export function CardRow({ children }: { children: React.ReactNode }) {
  return <div className="card-row">{children}</div>;
}
