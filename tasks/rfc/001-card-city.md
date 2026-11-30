# RFC 001 — Card City table engines

## Problem

Three games need fair dealing, a shared wallet, and charts, without a server.

## Proposal

Keep rules in pure functions. React only renders and sends actions. A session module is the only writer of chips and history.

- Blackjack and hold'em consume one shuffled shoe.
- Roulette selects `entropyUniform(source, 38)` and pays the standard American table.
- The CPU in hold'em is a threshold policy plus a small jitter. It is allowed to be beatable.
- The vault is versioned JSON. Version mismatches reset to $1,000 rather than guessing.

## Alternatives

- Two decks, one per seat. Rejected. Duplicate cards break the game.
- A weighted wheel "randomized a bit." Rejected. The requirement for fair odds wins. Unpredictability comes from fresh entropy, not from changing the probabilities.
- Server-side dealing. Rejected. The app is local and must run as a static Mac bundle.

## Rollout

Ship all three games together. Tests pin the payouts and the shoe. The Mac app is an Electron window over the static export.
