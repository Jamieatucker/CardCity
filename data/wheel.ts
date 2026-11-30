/** American wheel pockets. 0 and 00 are the green house numbers. */
export type Pocket = number | "00";

/**
 * Clockwise American double-zero wheel, starting at 0.
 * Colors alternate, with 00 sitting between 1 and 27 (both red).
 * This order is visual only. Spin selection uses the flat pocket list.
 */
export const WHEEL_ORDER: readonly Pocket[] = [
  0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1, "00", 27, 10, 25, 29,
  12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2,
];

export const RED_NUMBERS = new Set<number>([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

/** Equal-probability sample space: 0, 00, then 1 through 36. */
export const POCKETS: readonly Pocket[] = [
  0,
  "00",
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
  26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36,
];
