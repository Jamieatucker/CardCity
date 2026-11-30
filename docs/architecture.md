# Card City — Architecture

## Overview

The app is a static Next.js site. Game rules do not live in React. Screens call pure engines, then write a single vault. Electron serves the exported site and is the Mac app shell.

```mermaid
flowchart TD
  subgraph client [Browser or Mac app]
    Lobby[Lobby]
    BJ[Blackjack table]
    PK[Hold'em table]
    RL[Roulette table]
    Stats[D3 stats board]
  end

  subgraph engines [Pure game engines]
    Shoe[Shared shuffled shoe]
    BJEng[Blackjack rules]
    PKEng[Hand ranks and betting]
    CPU[CPU heuristic]
    Wheel[American wheel 1 in 38]
  end

  Vault[(localStorage wallet and history)]
  Electron[Electron shell serves the static export]

  Lobby --> BJ
  Lobby --> PK
  Lobby --> RL
  Lobby --> Stats
  BJ --> BJEng
  PK --> PKEng
  PKEng --> CPU
  BJEng --> Shoe
  PKEng --> Shoe
  RL --> Wheel
  BJEng --> Vault
  PKEng --> Vault
  Wheel --> Vault
  Vault --> Stats
  Electron --> Lobby
```

## Components

| Piece | Path | Role |
| --- | --- | --- |
| Randomness | `src/lib/random.ts` | Unbiased integers, Fisher-Yates, entropy mix |
| Cards | `src/lib/cards.ts` | 52-card shoe |
| Blackjack | `src/games/blackjack/engine.ts` | Deal, hit, stand, double, split, settle |
| Poker ranks | `src/games/poker/evaluator.ts` | Best five cards out of up to seven |
| Poker table | `src/games/poker/engine.ts` | Blinds, betting, showdown |
| Poker CPU | `src/games/poker/cpu.ts` | One decision at a time for the house |
| Roulette | `src/games/roulette/engine.ts` | Bets, odds, spin, payout |
| Wheel order | `data/wheel.ts` | Visual American wheel. Not the probability list |
| Session | `src/games/session.ts` | Moves chips and appends history |
| Vault | `src/lib/vault.ts` | Versioned JSON in `localStorage` |
| Stats | `src/lib/stats.ts` and `src/components/StatsBoard.tsx` | Tallies and D3 marks |
| Shell | `electron/main.cjs` | Local static server and window |

## Workflow

1. The player opens a table. If another hand is unpaid, the session refuses the new deal.
2. Card games build one shuffled shoe and deal both seats from it. Roulette draws one pocket index from 38.
3. The screen applies the returned vault in one step, so a strict-mode double render cannot charge the wallet twice.
4. On a finished hand the session stores the result, profit, and a short detail string.
5. Stats read that history. D3 draws from the summary. It does not own the numbers.

## Fairness boundary

- Blackjack and hold'em share a shoe. Separate decks would allow duplicate cards and are not used.
- `uniformInt` rejects values in the biased tail of `2^32 % n` before taking a modulo.
- Roulette's extra salt is XOR'd with a fresh draw. XOR of a uniform word with an independent word is still uniform. The published odds stay exact.

## Mac app

`next build` writes `out/`. Electron reads that folder, listens on `127.0.0.1` with an ephemeral port, and loads `http://127.0.0.1:<port>/`. Client-side routes work because each Next page is a real `index.html`. `npm run pack:mac` produces `dist/mac-arm64/Card City.app` on Apple silicon.

## Error handling

Illegal bets and illegal poker actions return the same vault plus a notice. They do not throw into the screen. A corrupt save string falls back to a fresh $1,000 wallet. A hand in progress is stored inside the vault, so a refresh resumes it instead of deleting the bet.
