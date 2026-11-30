# Fair dealing notes

These notes are the research behind the shoe and the wheel. They are not a rules reprint.

## Cards

A fair deal is a uniform random permutation of one 52-card deck. Fisher-Yates produces that permutation when each index is uniform on `0..i`. A biased index, including `random % (i + 1)` when the range does not divide the source, makes some orders slightly more likely. Card City draws the index with rejection sampling on a 32-bit source.

Both seats must use that one permutation. Dealing each seat a private deck would put two copies of a card in play and would change the odds.

## Roulette

American roulette has 38 pockets. A fair spin is a uniform index into that list. The house edge comes from the payout table (a straight pays 35 to 1 against a 37 to 1 fair price), not from a weighted wheel.

An extra random word can be mixed in with XOR. If the draw is uniform and the salt is independent, the XOR is still uniform. Rejection sampling after the mix removes the modulo bias. The salt changes the raw stream. It does not change `P(pocket) = 1/38`.

## Win percentage

The product counts a push as a hand played. Win percentage is `wins / (wins + losses + pushes)`. A separate "decisive" rate is not shown, so the chart matches the sentence on the stats page.
