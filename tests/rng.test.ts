import { describe, expect, it } from "vitest";
import { createDeck, sameMultiset, shuffledShoe } from "@/lib/cards";
import { entropyUniform, mulberry32, sequenceSource, shuffle, uniformInt } from "@/lib/random";

describe("fair random helpers", () => {
  it("rejects values in the biased modulo tail and redraws", () => {
    const count = 3;
    const limit = 2 ** 32 - (2 ** 32 % count);
    expect(uniformInt(sequenceSource([limit, 1]), count)).toBe(1);
  });

  it("mixes an extra entropy word without leaving the pocket range", () => {
    expect(entropyUniform(sequenceSource([0, 5]), 38)).toBe(5);
    const index = entropyUniform(mulberry32(99), 38);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(38);
  });

  it("shuffles a shoe without adding or dropping cards", () => {
    const deck = createDeck();
    const shuffled = shuffle(deck, mulberry32(7));
    expect(shuffled).toHaveLength(52);
    expect(sameMultiset(deck, shuffled)).toBe(true);
    expect(shuffledShoe(mulberry32(7))).toEqual(shuffled);
  });

  it("is deterministic for a fixed seed and can swap the ends of a two-card list", () => {
    const items = ["AS", "KD"];
    expect(shuffle(items, sequenceSource([0]))).toEqual(["KD", "AS"]);
    expect(shuffle(items, sequenceSource([1]))).toEqual(["AS", "KD"]);
    expect(shuffle(createDeck(), mulberry32(4))).toEqual(shuffle(createDeck(), mulberry32(4)));
  });
});
