import { describe, expect, it } from "vitest";
import { POCKETS, WHEEL_ORDER } from "@data/wheel";
import {
  columnBet,
  dozenBet,
  formatPocket,
  outsideBet,
  pocketColor,
  resolveBets,
  spinWheel,
  straightBet,
  theoreticalProbability,
  winningPockets,
} from "@/games/roulette/engine";
import { playRoulette } from "@/games/session";
import { sequenceSource } from "@/lib/random";
import { emptyVault } from "@/lib/vault";

describe("American roulette odds", () => {
  it("covers 38 unique pockets and keeps the published probabilities", () => {
    expect(new Set(POCKETS).size).toBe(38);
    expect(new Set(WHEEL_ORDER).size).toBe(38);
    expect(POCKETS).toHaveLength(38);
    const red = outsideBet("red", 10);
    const straight = straightBet(17, 10);
    const dozen = dozenBet(1, 10);
    const column = columnBet(1, 10);
    expect(winningPockets(red)).toHaveLength(18);
    expect(winningPockets(dozen)).toHaveLength(12);
    expect(winningPockets(column)).toHaveLength(12);
    expect(theoreticalProbability(straight)).toBeCloseTo(1 / 38);
    expect(theoreticalProbability(red)).toBeCloseTo(18 / 38);
    expect(theoreticalProbability(dozen)).toBeCloseTo(12 / 38);
    expect(pocketColor(0)).toBe("green");
    expect(pocketColor("00")).toBe("green");
  });

  it("pays 35 to 1 on a straight and takes even-money bets on 0 and 00", () => {
    const straight = resolveBets([straightBet(8, 10)], 8);
    expect(straight.profit).toBe(350);
    expect(straight.returned).toBe(360);

    const zero = resolveBets([outsideBet("red", 10), outsideBet("even", 10), outsideBet("low", 10)], 0);
    expect(zero.profit).toBe(-30);
    const doubleZero = resolveBets([outsideBet("black", 25)], "00");
    expect(doubleZero.profit).toBe(-25);
    expect(formatPocket("00")).toBe("00 green");
  });

  it("pays 1 to 1 and 2 to 1, and spins from the uniform pocket list", () => {
    expect(resolveBets([outsideBet("red", 10)], 21).profit).toBe(10);
    expect(resolveBets([dozenBet(2, 10)], 20).profit).toBe(20);
    expect(resolveBets([columnBet(2, 10)], 2).profit).toBe(20);
    expect(resolveBets([columnBet(2, 10)], 1).profit).toBe(-10);

    expect(spinWheel(sequenceSource([0, 0]))).toBe(0);
    expect(spinWheel(sequenceSource([0, 5]))).toBe(4);

    const vault = playRoulette(emptyVault(), [straightBet(0, 10)], sequenceSource([0, 0]));
    expect(vault.chips).toBe(1350);
    expect(vault.history[0]).toMatchObject({ game: "roulette", result: "win", detail: "0 green", profit: 350 });
  });
});
