# Active Context

## Focus

Card City Vite + React offline-first PWA for GitHub Pages (`CardCityApp`, `base: './'`). S1–S3: Bonanza mid-claim resume, maskable icons with safe padding, ClaimBanner/MichiganHud extraction.

## Decisions in force

- Vite + `vite-plugin-pwa` (Workbox `sw.js`) with relative `base: './'`.
- Manifest `start_url` / `scope` are `./`. HashRouter for subdirectory routes.
- PNG icons: apple-touch 180, purpose `any` 192/512, purpose `maskable` padded 192/512; SVG kept as source art.
- Persist vault to localStorage and mirror to IndexedDB; load falls back to IndexedDB if localStorage is empty.
- Bonanza: selectable 4–6 players; claim phase waits on user Call/Snooze; Michigan shows last played + next card; dead next keeps the same seat; `normalizeBonanzaState` on deserialize.
- Poker custom raise-to ≥ current street bet + $10 (and table min-raise).
- Compact CSS (`game-compact`) especially for Roulette and Bonanza to reduce scroll.
- Brand: `brand-mark` image left of stacked `Card City` / `Miami after dark` (no overlap).
- `npm run build` ends with `npm run verify:pwa`. GitHub Actions deploys `dist/` to orphan `gh-pages`.

## Recent changes

- S1: vault normalize restores `bonanzaPlayers` / `claimStep` / `claimWaiting` after refresh.
- S2: separate maskable PNGs with ~80% safe zone; verify-pwa asserts them.
- S3: `ClaimBanner` + `MichiganHud` components.

## Next steps

- Optional stronger poker CPU / difficulty.
- Notarize the Mac app if shared beyond this machine.

## Local server note

`npx serve .` on the repo root breaks the app (404 for `manifest.json` / icons / `sw.js`, raw TSX). Use `npm run dev` or `npm run build` then `npm run preview` / `npx serve dist`.

## GitHub Pages

Public site is https://jamieatucker.github.io/CardCityApp/. It must serve the Vite `dist/` on the `gh-pages` branch (not the `main` source tree). Deploy workflow: `.github/workflows/deploy-pages.yml` (peaceiris → orphan `gh-pages`). Pages setting: branch `gh-pages` / root.
