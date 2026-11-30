/**
 * Unbiased integers and shuffles.
 *
 * `uniformInt` uses rejection sampling on a 32-bit source so modulo bias never
 * favors low residues. Card shoes and the roulette wheel both draw indexes
 * from this helper, which is what keeps the published odds exact.
 */

const UINT32 = 2 ** 32;

export interface RandomSource {
  nextUint32(): number;
}

export function cryptoSource(): RandomSource {
  return {
    nextUint32() {
      const buffer = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buffer);
      return buffer[0];
    },
  };
}

/** Deterministic source for tests and scripted shoes. */
export function sequenceSource(values: readonly number[]): RandomSource {
  let index = 0;
  return {
    nextUint32() {
      if (index >= values.length) {
        throw new Error("Random sequence exhausted");
      }
      const value = values[index] >>> 0;
      index += 1;
      return value;
    },
  };
}

export function mulberry32(seed: number): RandomSource {
  let state = seed >>> 0;
  return {
    nextUint32() {
      state = (state + 0x6d2b79f5) >>> 0;
      let mixed = state;
      mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
      mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
      return (mixed ^ (mixed >>> 14)) >>> 0;
    },
  };
}

export function uniformInt(source: RandomSource, count: number): number {
  if (!Number.isInteger(count) || count <= 0 || count > UINT32) {
    throw new Error("count must be a positive integer within 32 bits");
  }
  if (count === 1) return 0;
  const limit = UINT32 - (UINT32 % count);
  let value = source.nextUint32();
  while (value >= limit) {
    value = source.nextUint32();
  }
  return value % count;
}

/**
 * Uniform index with an extra entropy word mixed in.
 * XOR of a fresh draw with an independent salt is still uniform, and the
 * rejection loop removes the tiny modulo bias. The salt makes the raw stream
 * harder to predict; it does not change the 1/N probability of any index.
 */
export function entropyUniform(source: RandomSource, count: number): number {
  if (!Number.isInteger(count) || count <= 0 || count > UINT32) {
    throw new Error("count must be a positive integer within 32 bits");
  }
  if (count === 1) return 0;
  const limit = UINT32 - (UINT32 % count);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const salt = source.nextUint32();
    const draw = source.nextUint32();
    const mixed = (draw ^ salt) >>> 0;
    if (mixed < limit) return mixed % count;
  }
  return uniformInt(source, count);
}

export function shuffle<T>(items: readonly T[], source: RandomSource): T[] {
  const copy = items.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = uniformInt(source, index + 1);
    const current = copy[index];
    copy[index] = copy[swap];
    copy[swap] = current;
  }
  return copy;
}
