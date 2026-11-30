# Changelog

## 2026-11-13

- Initialized Card City as a Next.js app with blackjack, heads-up Texas hold'em, and American roulette.
- Added a shared Fisher-Yates shoe and a uniform American wheel. The wheel mixes extra entropy without changing 1/38 odds.
- Added a Vice City night UI that works from phone width up, plus D3 charts for wins, losses, win percentage, and common hands.
- Stored the wallet and hand history in `localStorage`.
- Added 22 unit tests under `tests/`.
- Added the Electron shell and `npm run pack:mac` for `dist/mac-arm64/Card City.app`.
- Removed the palm silhouettes and replaced the hard sunset band with a blended night so cream type stays readable.
- Added deal and reveal motion on blackjack and hold'em, and stacked the roulette wheel above the betting grid.
- Wrapped the phone navigation so every tab stays on screen.
- Wrote the memory files, the feature overview, and `diagrams/card-city.md`.
- Renamed the product to Card City. A finished hand now shows a large win or loss, and a swing over $500 throws confetti.
- Centered the blackjack and hold'em tables the same way the roulette wheel is centered.
