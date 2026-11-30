# Active Context

## Focus

Card City is a Vite + React offline-first PWA for GitHub Pages (`CardCityApp`, `base: './'`). Local preview verified online and offline. Vault now mirrors to IndexedDB. CI verifies `sw.js` and relative asset URLs.

## Decisions in force

- Vite + `vite-plugin-pwa` (Workbox `sw.js`) with relative `base: './'`.
- Manifest `start_url` / `scope` are `./`. HashRouter for subdirectory routes.
- Persist vault to localStorage and mirror to IndexedDB; load falls back to IndexedDB if localStorage is empty.
- Bonanza Michigan house logic lives in `src/games/bonanza/michiganCpu.ts` with scripted fixtures.
- `npm run build` ends with `npm run verify:pwa`. GitHub Actions runs the same checks.

## Recent changes

- Verified production preview: SW activated, 18+ precache entries, relative assets, Bonanza + Blackjack routes.
- Verified offline: `navigator.onLine === false`, cached fetches 200, deal blackjack while offline.
- S1 IndexedDB vault backup; S2 `scripts/verify-pwa.mjs` + CI; S3 Michigan CPU module + fixtures.
- Fixed Michigan `startNewMichiganRun` to use the active seat; opposite-color lead picks the true lowest card.

## Next steps

- Optional PNG icons for older install prompts.
- Notarize the Mac app if shared beyond this machine.

## Local server note

`npx serve .` on the repo root breaks the app (404 for `manifest.json` / icons / `sw.js`, raw TSX). Use `npm run dev` or `npm run build` then `npm run preview` / `npx serve dist`.

## GitHub Pages

Public site is https://jamieatucker.github.io/CardCityApp/. It must serve the Vite `dist/` on the `gh-pages` branch (not the `main` source tree). Deploy workflow: `.github/workflows/deploy-pages.yml` (peaceiris → orphan `gh-pages`). Pages setting: branch `gh-pages` / root.
