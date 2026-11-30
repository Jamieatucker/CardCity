import { BIG_SWING } from "@config/table";
import { isBigSwing, stackBefore, swingShare } from "@/lib/outcome";
import type { HistoryEntry } from "@/lib/stats";
import { formatChips, formatPercent } from "@utils/format";

const WIN_COLORS = ["#ff2bd6", "#ffd166", "#5ef6f8", "#fff6ea", "#ff8a3d"];
const LOSS_COLORS = ["#ff5d7a", "#ffd166", "#fff6ea", "#ff2bd6", "#ffb25e"];

function pieces(seed: string, colors: string[]) {
  return Array.from({ length: 42 }, (_, index) => {
    const spin = (seed.charCodeAt(index % seed.length) + index * 17) % 100;
    return {
      left: `${(index * 17 + spin) % 100}%`,
      delay: `${(index % 14) * 0.07}s`,
      duration: `${1.8 + (index % 6) * 0.22}s`,
      color: colors[index % colors.length],
      rotate: (index * 29) % 360,
      size: 8 + (index % 4) * 3,
    };
  });
}

export function RoundResult({ entry, balance }: { entry: HistoryEntry; balance?: number }) {
  const big = isBigSwing(entry.profit);
  const before = balance === undefined ? null : stackBefore(entry.profit, balance);
  const share = balance === undefined ? null : swingShare(entry.profit, balance);
  const title = entry.result === "win" ? (big ? "Big win" : "You win") : entry.result === "loss" ? (big ? "Big loss" : "You lose") : "Push";
  const amount = entry.profit > 0 ? `+${formatChips(entry.profit)}` : formatChips(entry.profit);

  return (
    <div className={`round-result ${entry.result}${big ? " big" : ""}`} role="status" aria-live="assertive" key={entry.id}>
      {big ? (
        <div className="confetti" aria-hidden="true">
          {pieces(entry.id, entry.result === "loss" ? LOSS_COLORS : WIN_COLORS).map((piece, index) => (
            <i
              key={index}
              style={{
                left: piece.left,
                background: piece.color,
                animationDelay: piece.delay,
                animationDuration: piece.duration,
                width: piece.size,
                height: piece.size * 1.6,
                transform: `rotate(${piece.rotate}deg)`,
              }}
            />
          ))}
        </div>
      ) : null}
      <p className="round-kicker">{big ? `Over ${formatChips(BIG_SWING)} this hand` : "Hand over"}</p>
      <p className="round-title">{title}</p>
      <p className="round-amount">{amount}</p>
      {big && before !== null && share !== null ? (
        <p className="round-share">
          {formatPercent(share * 100)} of the {formatChips(before)} you sat down with.
        </p>
      ) : null}
    </div>
  );
}
