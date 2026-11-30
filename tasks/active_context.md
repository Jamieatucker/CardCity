# Active Context

## Focus

Card City is a Vite + React offline-first PWA for GitHub Pages (`CardCityApp`, `base: './'`). Games: blackjack, heads-up hold'em, American roulette, and Bonanza. Wallet and history live in `localStorage`.

## Decisions in force

- Vite + `vite-plugin-pwa` (Workbox `sw.js`) instead of Next.js or a hand-written service worker.
- Manifest uses relative `start_url` / `scope` of `./`. Icons are SVG placeholders at 192 and 512.
- HashRouter so subdirectory hosting does not need rewrite rules.
- One shuffled shoe deals both seats in blackjack and hold'em.
- American roulette. Every pocket is 1/38.
- Bonanza: ten board pots, widow, claim/poker resolution, Michigan race for the kitty. Heads-up vs house.
- Screens replace the vault with a precomputed object so chip math cannot run twice. Bonanza always uses `startingChips + profit`.

## Recent changes

- Migrated from Next.js static export to Vite React SPA + PWA.
- Added `public/manifest.json`, icon SVGs, and SW registration in `index.html`.
- Added Bonanza engine, table UI, session wiring, stats filter, and tests.
- README trimmed to game rules and local PWA run instructions.

## Next steps

- Play longer Bonanza sessions and tune CPU widow / Michigan heuristics.
- Optional: PNG raster icons alongside the SVG placeholders for older install prompts.
- Notarize the Mac app if it will be shared beyond this computer.
