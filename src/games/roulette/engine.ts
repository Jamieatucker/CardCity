import { MIN_BET } from "@config/table";
import { POCKETS, RED_NUMBERS, type Pocket } from "@data/wheel";
import { entropyUniform, type RandomSource } from "@/lib/random";

export type { Pocket };

export type BetKind = "straight" | "red" | "black" | "odd" | "even" | "low" | "high" | "dozen" | "column";

export interface RouletteBet {
  id: string;
  kind: BetKind;
  amount: number;
  pocket?: Pocket;
  dozen?: 1 | 2 | 3;
  column?: 1 | 2 | 3;
}

export interface SpinResolution {
  pocket: Pocket;
  returned: number;
  profit: number;
}

const NUMBERS = Array.from({ length: 36 }, (_, index) => index + 1);

export function pocketColor(pocket: Pocket): "red" | "black" | "green" {
  if (pocket === 0 || pocket === "00") return "green";
  return RED_NUMBERS.has(pocket) ? "red" : "black";
}

export function formatPocket(pocket: Pocket): string {
  const label = pocket === "00" ? "00" : String(pocket);
  return `${label} ${pocketColor(pocket)}`;
}

export function allPockets(): Pocket[] {
  return [...POCKETS];
}

export function winningPockets(bet: RouletteBet): Pocket[] {
  switch (bet.kind) {
    case "straight":
      if (bet.pocket === undefined) throw new Error("A straight bet needs a pocket");
      return [bet.pocket];
    case "red":
      return NUMBERS.filter((value) => RED_NUMBERS.has(value));
    case "black":
      return NUMBERS.filter((value) => !RED_NUMBERS.has(value));
    case "odd":
      return NUMBERS.filter((value) => value % 2 === 1);
    case "even":
      return NUMBERS.filter((value) => value % 2 === 0);
    case "low":
      return NUMBERS.filter((value) => value <= 18);
    case "high":
      return NUMBERS.filter((value) => value >= 19);
    case "dozen": {
      if (!bet.dozen) throw new Error("A dozen bet needs a dozen");
      const start = (bet.dozen - 1) * 12 + 1;
      return NUMBERS.filter((value) => value >= start && value < start + 12);
    }
    case "column": {
      if (!bet.column) throw new Error("A column bet needs a column");
      const remainder = bet.column === 3 ? 0 : bet.column;
      return NUMBERS.filter((value) => value % 3 === remainder);
    }
    default:
      return [];
  }
}

/** Profit multiple. A straight winner keeps the stake and is paid 35 more. */
export function netOdds(kind: BetKind): number {
  if (kind === "straight") return 35;
  if (kind === "dozen" || kind === "column") return 2;
  return 1;
}

/** Chips returned on a win, including the stake. */
export function returnMultiple(kind: BetKind): number {
  return netOdds(kind) + 1;
}

export function theoreticalProbability(bet: RouletteBet): number {
  return winningPockets(bet).length / POCKETS.length;
}

export function betLabel(bet: RouletteBet): string {
  switch (bet.kind) {
    case "straight":
      return bet.pocket === "00" ? "Straight 00" : `Straight ${bet.pocket}`;
    case "red":
      return "Red";
    case "black":
      return "Black";
    case "odd":
      return "Odd";
    case "even":
      return "Even";
    case "low":
      return "1 to 18";
    case "high":
      return "19 to 36";
    case "dozen":
      return bet.dozen === 1 ? "1st 12" : bet.dozen === 2 ? "2nd 12" : "3rd 12";
    case "column":
      return `Column ${bet.column}`;
    default:
      return "Bet";
  }
}

function assertAmount(amount: number): void {
  if (!Number.isInteger(amount) || amount < MIN_BET) {
    throw new Error("Each bet uses whole chips of at least 10");
  }
}

export function straightBet(pocket: Pocket, amount: number): RouletteBet {
  assertAmount(amount);
  if (pocket !== "00" && (typeof pocket !== "number" || pocket < 0 || pocket > 36)) {
    throw new Error("That pocket is not on the wheel");
  }
  return { id: `straight:${String(pocket)}`, kind: "straight", amount, pocket };
}

export function outsideBet(kind: Exclude<BetKind, "straight" | "dozen" | "column">, amount: number): RouletteBet {
  assertAmount(amount);
  return { id: kind, kind, amount };
}

export function dozenBet(dozen: 1 | 2 | 3, amount: number): RouletteBet {
  assertAmount(amount);
  return { id: `dozen:${dozen}`, kind: "dozen", amount, dozen };
}

export function columnBet(column: 1 | 2 | 3, amount: number): RouletteBet {
  assertAmount(amount);
  return { id: `column:${column}`, kind: "column", amount, column };
}

/**
 * Every pocket is equally likely: index = entropyUniform(source, 38).
 * The extra salt inside entropyUniform randomizes the raw stream.
 * It does not weight any number. P(pocket) stays 1/38.
 */
export function spinWheel(source: RandomSource): Pocket {
  const index = entropyUniform(source, POCKETS.length);
  return POCKETS[index];
}

export function samePocket(left: Pocket, right: Pocket): boolean {
  return left === right;
}

export function resolveBets(bets: readonly RouletteBet[], pocket: Pocket): SpinResolution {
  if (bets.length === 0) throw new Error("Place at least one bet");
  let staked = 0;
  let returned = 0;
  for (const bet of bets) {
    assertAmount(bet.amount);
    staked += bet.amount;
    const hits = winningPockets(bet).some((candidate) => samePocket(candidate, pocket));
    if (hits) returned += bet.amount * returnMultiple(bet.kind);
  }
  return { pocket, returned, profit: returned - staked };
}

export function totalStake(bets: readonly RouletteBet[]): number {
  return bets.reduce((sum, bet) => sum + bet.amount, 0);
}
