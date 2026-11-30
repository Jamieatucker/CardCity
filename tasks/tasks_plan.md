# Card City — Task Plan

## Status

The first playable version is in the repo. Blackjack, heads-up hold'em, and American roulette run from one wallet. Stats charts render with D3. Unit tests cover the engines. A Mac app bundle is produced by `npm run pack:mac` at `dist/mac-arm64/Card City.app`.

## What works

- [x] Fair shared shoe for blackjack and hold'em
- [x] Unbiased roulette spin with an extra entropy mix that keeps 1/38 odds
- [x] Blackjack: hit, stand, double, split, dealer peek, soft 17, 3:2
- [x] Hold'em: blinds, streets, showdown, odd chip, CPU decisions
- [x] Roulette: straight, outside bets, dozens, columns
- [x] Wallet, history, rebuy, and refresh resume
- [x] D3 win rate, win/loss bars, and most-common bars
- [x] Vice City layout for phone, tablet, and desktop widths
- [x] Static export and Electron Mac app
- [x] 22 unit tests in `tests/`

## Left to build

- [ ] Stronger poker CPU, or a difficulty setting
- [ ] Inside roulette bets (split, street, corner)
- [ ] Pass-and-play for a second person on the same device
- [ ] A signed and notarized Mac build for distribution outside this machine
- [ ] Schema validation on the saved vault so a damaged hand cannot crash a table

## Known issues

- The Mac app is ad-hoc signed at best. Gatekeeper may ask for a right-click Open on the first launch.
- The poker CPU can be exploited by a patient player. It is a house opponent for a local game, not a solver.
- Win-percentage ties in the "most common" chart break alphabetically when every detail has been seen once.

## Verification

`npm test` and `npm run build` pass. Browser play covered a blackjack hand, a hold'em all-in that the CPU folded, a red roulette bet that lost on 33 black, and the stats page (1 win, 2 losses, 33.3%, net $0). Phone width 390 had no horizontal overflow and 48px pockets.
