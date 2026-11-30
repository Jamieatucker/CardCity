# Card City — Task Plan

## Status

Offline-first PWA on Vite. Blackjack, heads-up hold'em, American roulette, and Bonanza share one wallet. Stats charts render with D3. Unit tests cover the engines. Production build emits `dist/sw.js` for offline caching.

## What works

- [x] Fair shared shoe for blackjack and hold'em
- [x] Unbiased roulette spin with an extra entropy mix that keeps 1/38 odds
- [x] Blackjack: hit, stand, double, split, dealer peek, soft 17, 3:2
- [x] Hold'em: blinds, streets, showdown, odd chip, CPU decisions
- [x] Roulette: straight, outside bets, dozens, columns
- [x] Bonanza: 4–6 players, board ante, widow, paced Call/Snooze claims, poker pot, Michigan HUD, kitty
- [x] Wallet, history, rebuy, and refresh resume via `localStorage`
- [x] D3 win rate, win/loss bars, and most-common bars (includes Bonanza)
- [x] Vite PWA with `base: './'`, relative manifest, PNG icons, `sw.js` precache
- [x] Static export suitable for GitHub Pages subdirectory (CardCityApp)
- [x] Electron can serve `dist/`
- [x] Unit tests in `tests/` (43 passing)
- [x] IndexedDB vault mirror + localStorage quota fallback
- [x] `verify:pwa` script and GitHub Actions CI
- [x] Bonanza Michigan CPU module with stop/lead fixtures
- [x] Poker custom raise (≥ $10 over current bet)
- [x] Compact table layouts + brand logo / tagline without overlap
- [x] Deploy production `dist/` to `gh-pages`
- [x] Bonanza mid-claim / seat-count resume (`normalizeBonanzaState`)
- [x] Maskable icons with safe-zone padding
- [x] Bonanza ClaimBanner + MichiganHud components

## Left to build

- [ ] Stronger poker CPU, or a difficulty setting
- [ ] Inside roulette bets (split, street, corner)
- [ ] Richer Bonanza widow auction (multi-bid) instead of keep/take only
- [ ] Pass-and-play for a second person on the same device
- [ ] A signed and notarized Mac build for distribution outside this machine
- [ ] Schema validation on the saved vault so a damaged hand cannot crash a table

## Known issues

- The Mac app is ad-hoc signed at best. Gatekeeper may ask for a right-click Open on the first launch.
- The poker CPU can be exploited by a patient player. It is a house opponent for a local game, not a solver.
- Bonanza Michigan CPU is greedy (always continues or leads lowest legal card).
- Win-percentage ties in the "most common" chart break alphabetically when every detail has been seen once.

## Verification

`npm test`, `npm run typecheck`, and `npm run build` pass. `dist/` contains `manifest.json`, `sw.js`, and `icons/`.
