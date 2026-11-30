
import { useState } from "react";
import { CHIP_DENOMS } from "@config/table";
import { WHEEL_ORDER, type Pocket } from "@data/wheel";
import { RoundResult } from "@/components/RoundResult";
import { useVault } from "@/components/VaultProvider";
import { isFreshest, latestEntry } from "@/lib/outcome";
import { playRoulette } from "@/games/session";
import {
  betLabel,
  columnBet,
  dozenBet,
  formatPocket,
  outsideBet,
  pocketColor,
  spinWheel,
  straightBet,
  totalStake,
  type RouletteBet,
} from "@/games/roulette/engine";
import { cryptoSource } from "@/lib/random";
import { formatChips } from "@utils/format";

const SEGMENT = 360 / WHEEL_ORDER.length;

export function RouletteTable() {
  const { vault, hydrated, update } = useVault();
  const [chip, setChip] = useState<number>(CHIP_DENOMS[0]);
  const [bets, setBets] = useState<RouletteBet[]>([]);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [landed, setLanded] = useState<string | null>(null);
  const stake = totalStake(bets);
  const settled = !spinning && landed ? latestEntry(vault.history, "roulette") : null;
  const showResult = Boolean(settled && settled.detail === landed);

  const toggle = (next: RouletteBet) => {
    setBets((current) => {
      const existing = current.find((bet) => bet.id === next.id);
      if (!existing) return [...current, next];
      if (existing.amount === next.amount) return current.filter((bet) => bet.id !== next.id);
      return current.map((bet) => (bet.id === next.id ? next : bet));
    });
  };

  const selected = (id: string) => bets.some((bet) => bet.id === id);

  const spin = () => {
    if (spinning || bets.length === 0) return;
    const pocket = spinWheel(cryptoSource());
    const index = WHEEL_ORDER.indexOf(pocket);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setRotation((current) => {
      const desired = -((index + 0.5) * SEGMENT);
      const currentMod = ((current % 360) + 360) % 360;
      const desiredMod = ((desired % 360) + 360) % 360;
      let delta = desiredMod - currentMod;
      if (delta <= 0) delta += 360;
      return current + delta + (reduce ? 0 : 360 * 5);
    });
    setSpinning(!reduce);
    setLanded(formatPocket(pocket));
    setBets([]);
    const next = playRoulette(vault, bets, cryptoSource(), pocket);
    update(() => next);
    if (!reduce) window.setTimeout(() => setSpinning(false), 2700);
  };

  return (
    <section className="game game-compact">
      <header className="game-head game-head-compact">
        <div>
          <p className="eyebrow">Table three</p>
          <h1>American Roulette</h1>
        </div>
        <p className="compact-copy">0 / 00 · straight 35:1 · dozens/columns 2:1 · even money loses on green.</p>
      </header>
      <div className="roulette-layout">
        <div className="wheel-wrap">
          <div className="wheel-pointer" />
          <svg
            className="wheel-svg"
            viewBox="0 0 200 200"
            style={{ transform: `rotate(${rotation}deg)` }}
            role="img"
            aria-label={landed ? `Wheel landed on ${landed}` : "American roulette wheel"}
          >
            <g transform="translate(100 100)">
              {WHEEL_ORDER.map((pocket, index) => {
                const start = -Math.PI / 2 + index * ((Math.PI * 2) / WHEEL_ORDER.length);
                const end = start + (Math.PI * 2) / WHEEL_ORDER.length;
                const color = pocketColor(pocket);
                const mid = start + (end - start) / 2;
                return (
                  <g key={`${String(pocket)}-${index}`}>
                    <path d={wedge(92, start, end)} fill={color === "red" ? "#e23b6a" : color === "black" ? "#1a1224" : "#0c8f62"} />
                    <text
                      x={roundCoord(Math.cos(mid) * 74)}
                      y={roundCoord(Math.sin(mid) * 74)}
                      fill="#fff6ea"
                      fontSize="6.5"
                      textAnchor="middle"
                      dominantBaseline="middle"
                    >
                      {pocket === "00" ? "00" : pocket}
                    </text>
                  </g>
                );
              })}
              <circle r="34" fill="#14081f" stroke="#ffd166" strokeWidth="3" />
            </g>
          </svg>
          {showResult && settled ? (
            <RoundResult entry={settled} balance={isFreshest(vault.history, settled) ? vault.chips : undefined} />
          ) : (
            <p className="table-message" role="status">
              {spinning ? "The ball is still moving." : landed ? `Landed on ${landed}` : "Place a bet, then spin."}
            </p>
          )}
        </div>
        <div className="layout-board">
          <div className="zero-row">
            <PocketButton pocket="00" selected={selected("straight:00")} onClick={() => toggle(straightBet("00", chip))} />
            <PocketButton pocket={0} selected={selected("straight:0")} onClick={() => toggle(straightBet(0, chip))} />
          </div>
          <div className="number-grid">
            {Array.from({ length: 12 }, (_, row) =>
              [1, 2, 3].map((column) => {
                const pocket = row * 3 + column;
                return (
                  <PocketButton
                    key={pocket}
                    pocket={pocket}
                    selected={selected(`straight:${pocket}`)}
                    onClick={() => toggle(straightBet(pocket, chip))}
                  />
                );
              }),
            )}
          </div>
          <div className="outside-row">
            <Outside label="1st 12" selected={selected("dozen:1")} onClick={() => toggle(dozenBet(1, chip))} />
            <Outside label="2nd 12" selected={selected("dozen:2")} onClick={() => toggle(dozenBet(2, chip))} />
            <Outside label="3rd 12" selected={selected("dozen:3")} onClick={() => toggle(dozenBet(3, chip))} />
          </div>
          <div className="outside-row">
            <Outside label="1–18" selected={selected("low")} onClick={() => toggle(outsideBet("low", chip))} />
            <Outside label="Even" selected={selected("even")} onClick={() => toggle(outsideBet("even", chip))} />
            <Outside label="Red" selected={selected("red")} onClick={() => toggle(outsideBet("red", chip))} />
            <Outside label="Black" selected={selected("black")} onClick={() => toggle(outsideBet("black", chip))} />
            <Outside label="Odd" selected={selected("odd")} onClick={() => toggle(outsideBet("odd", chip))} />
            <Outside label="19–36" selected={selected("high")} onClick={() => toggle(outsideBet("high", chip))} />
          </div>
          <div className="outside-row column-row">
            <Outside label="Column 1" selected={selected("column:1")} onClick={() => toggle(columnBet(1, chip))} />
            <Outside label="Column 2" selected={selected("column:2")} onClick={() => toggle(columnBet(2, chip))} />
            <Outside label="Column 3" selected={selected("column:3")} onClick={() => toggle(columnBet(3, chip))} />
          </div>
        </div>
      </div>
      <div className="controls controls-compact roulette-controls">
        <div className="chip-row roulette-chip-row" role="group" aria-label="Chip size">
          {CHIP_DENOMS.map((amount) => (
            <button
              key={amount}
              type="button"
              className={`chip roulette-chip ${chip === amount ? "selected" : ""}`}
              aria-pressed={chip === amount}
              onClick={() => setChip(amount)}
            >
              {formatChips(amount)}
            </button>
          ))}
        </div>
        <p className="stake-line">
          On the layout: {stake ? bets.map((bet) => `${betLabel(bet)} ${formatChips(bet.amount)}`).join(" · ") : "nothing yet"} ·{" "}
          {formatChips(stake)}
        </p>
        <div className="action-row">
          <button type="button" className="btn btn-ghost" disabled={bets.length === 0 || spinning} onClick={() => setBets([])}>
            Clear
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!hydrated || spinning || stake === 0 || stake > vault.chips}
            onClick={spin}
          >
            Spin
          </button>
        </div>
      </div>
      <details className="rules">
        <summary>How the odds work</summary>
        <p>
          The spin draws a uniform index across 38 pockets, then mixes in an extra random word so the sequence is hard
          to guess. That mix does not change the math: a straight is 1/38 and pays 35 to 1, a dozen or column is 12/38
          and pays 2 to 1, and red, black, odd, even, low, and high are 18/38 and pay 1 to 1. Zero and double-zero lose
          those even-money bets. Tap a spot to add the selected chip. Tap it again to take the chip back.
        </p>
      </details>
    </section>
  );
}

/** Keep SVG geometry identical on the server and in the browser. */
function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function wedge(radius: number, start: number, end: number): string {
  const x1 = roundCoord(Math.cos(start) * radius);
  const y1 = roundCoord(Math.sin(start) * radius);
  const x2 = roundCoord(Math.cos(end) * radius);
  const y2 = roundCoord(Math.sin(end) * radius);
  return `M 0 0 L ${x1} ${y1} A ${radius} ${radius} 0 0 1 ${x2} ${y2} Z`;
}

function PocketButton({ pocket, selected, onClick }: { pocket: Pocket; selected: boolean; onClick: () => void }) {
  const color = pocketColor(pocket);
  return (
    <button type="button" className={`pocket ${color} ${selected ? "selected" : ""}`} onClick={onClick}>
      {pocket === "00" ? "00" : pocket}
    </button>
  );
}

function Outside({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`pocket outside ${selected ? "selected" : ""}`} onClick={onClick}>
      {label}
    </button>
  );
}
