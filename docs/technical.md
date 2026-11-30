# Card City — Technical Notes

## Stack

- Next.js 16, React 19, TypeScript 7, static export (`output: "export"`, `trailingSlash: true`)
- D3 7 for the stats marks
- Vitest 5 for engine tests
- Electron 45 and electron-builder for the Mac app

Path aliases: `@/` is `src/`, `@config/` is `config/`, `@data/` is `data/`, `@utils/` is `utils/`. TypeScript 7 does not accept `baseUrl`. Paths are written with a `./` prefix.

## Setup

```bash
npm install
npm test
npm run dev
```

Open `http://localhost:3000`. In development, Next blocks some dev assets when the host is `127.0.0.1` unless `allowedDevOrigins` includes it. `localhost` is the reliable dev URL. `next.config.ts` already allows `127.0.0.1`.

```bash
npm run build
npm run pack:mac
```

On Apple silicon the bundle is `dist/mac-arm64/Card City.app`. The pack script turns off automatic code-sign discovery. Gatekeeper can still warn on first launch. Right-click the app and choose Open, or ad-hoc sign it:

```bash
codesign --force --deep --sign - "dist/mac-arm64/Card City.app"
```

## Decisions

- **One shoe.** User and CPU are dealt from the same shuffled deck. That is the fair algorithm for both card games.
- **Rejection sampling.** `uniformInt` and `entropyUniform` in `src/lib/random.ts` avoid modulo bias. Roulette calls `entropyUniform(source, 38)`.
- **Even blackjack bets.** Denominations are $10, $50, $100, and $500 so a 3:2 payout is a whole number of chips. Roulette also offers $25 because 35:1 and 2:1 stay whole.
- **Wallet writes are absolute.** A screen computes the next vault, then replaces state with that object. Chip math is not applied twice if React calls the updater twice.
- **CPU poker.** `preflopStrength` and `postflopStrength` map a hand to 0–1. A ±0.05 jitter from the random source changes borderline calls. It does not change the cards.
- **Charts.** `StatsBoard` uses `d3-shape`, `d3-scale`, and `d3-axis` inside effects. The SVG also has an `aria-label` with the same numbers, and a table lists recent hands.
- **SVG coordinates are rounded** to three decimals so the roulette wheel hydrates. Unrounded `Math.cos` output can differ by one ulp between server and browser.
- **Card motion** is CSS on newly mounted cards. A face-down card and its later face-up reveal use different keys so the flip plays once. `prefers-reduced-motion` turns the deal, the flip, the status line, the result banner, the confetti, and the wheel spin off.
- **Results** use the newest history line for that table. Every win or loss gets a large banner. A chip change past $500 in that one hand also throws confetti, and the banner says what share of the pre-hand stack moved. The wallet key is `card-city-v1`. An older save is read once, then rewritten under the new key.
- **Roulette** stacks the wheel above the number grid at every width. From 840px the numbers run in twelve columns. Below that they stay in three columns so each pocket stays a 48px target.

## Patterns

Engines throw on programmer mistakes and on illegal scripted actions. `src/games/session.ts` catches those and returns a notice for the banner. Tests call the engines directly so the error text stays covered.

History is capped at 400 entries (`config/table.ts`). The vault version is `1`. A JSON parse failure or a wrong version loads a new wallet.

## Tests

`npm test` runs Vitest from `tests/`:

- `rng.test.ts` — rejection sampling, entropy mix, shuffle as a permutation
- `blackjack.test.ts` — soft totals, 3:2, dealer peek, soft 17, bust, double, split aces, wallet
- `poker.test.ts` — category order, wheel, kickers, check-down, fold, odd-chip split, CPU aces and 7-2
- `roulette.test.ts` — 38 pockets, payouts, green numbers, session wallet
- `stats.test.ts` — win percentage, mode, corrupt saves, poker history

## Constraints

No network calls at runtime except the Google fonts downloaded at build time and self-hosted by Next. The packaged app can run offline after it is built.
