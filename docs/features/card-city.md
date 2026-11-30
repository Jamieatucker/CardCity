# Card City

Card City is an offline night of blackjack, heads-up Texas hold'em, and American roulette. One wallet starts at $1,000 and moves with the player. Chips are not money. A finished round shows a large You win or You lose. A swing over $500 throws confetti. D3 charts the wins, losses, win percentage, and the hand or number that shows up most.

## What it does

Blackjack is the player against the dealer. Hit, stand, double, or split. Face cards are 10 and aces are 1 or 11. A two-card 21 pays 3 to 2. The dealer peeks for blackjack and stands on every 17, including soft 17. Split aces get one card and cannot be a blackjack.

Hold'em is heads-up and no-limit. Blinds are $10 and $20. The button posts the small blind and acts first before the flop. After the flop, the big blind acts first. The best five-card hand wins. A tie splits the pot, and the odd chip goes to the big blind. The CPU bets from hand strength. It is a house opponent, not a solver.

Roulette uses the American wheel: 0, 00, and 1 through 36. A straight pays 35 to 1. A dozen or column pays 2 to 1. Red, black, odd, even, low, and high pay 1 to 1 and lose on green.

The stats board keeps every finished hand. Win percentage is wins divided by all hands, so a push counts in the denominator. Filter the charts by game. Clear stats leaves the wallet alone.

## How it was built

The rules are pure TypeScript in `src/games`, which is why the tests do not need a browser. Both card games deal from one shuffled 52-card shoe, so the same card cannot appear in two hands. The shuffle is Fisher-Yates. Each swap index comes from rejection sampling on a 32-bit random source, which removes the small bias of a plain modulo. Roulette draws a pocket the same way, then mixes in a second random word with XOR. That mix does not change the 1-in-38 chance of any pocket.

React screens in `src/components` call those engines and store the wallet in `localStorage`. `src/components/StatsBoard.tsx` draws the donut and the bars with D3. Next.js exports a static site. Electron serves that site on localhost and packages it as a Mac app named Card City.

## How to change it

Payouts and dealer rules live in `src/games/blackjack/engine.ts`. Poker betting and hand ranks live in `src/games/poker`. Wheel odds live in `src/games/roulette/engine.ts` and the visual pocket order lives in `data/wheel.ts`. Colors, the blended night, card motion, and the phone layout live in `src/app/globals.css`. Add a case to `tests/` before trusting a rule change, then run `npm test`. `npm run dev` opens the site. `npm run build` then `npm run pack:mac` writes `dist/mac-arm64/Card City.app` on Apple silicon. An unsigned app may need a right-click and Open the first time.
