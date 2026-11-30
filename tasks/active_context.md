# Active Context

## Focus

Card City is initialized. The current tree is the first complete pass: three games, stats, tests, memory files, and a Mac app script.

## Decisions in force

- One shuffled shoe deals both seats. Two decks would duplicate cards.
- American roulette. Every pocket is 1/38. Extra entropy is XOR'd in and does not weight the wheel.
- Heads-up poker. Blinds 10/20. CPU stack matches the player at the start of the hand.
- Dealer stands on soft 17. Blackjack pays 3 to 2. One split. Split aces take one card.
- Win percentage includes pushes. Wallet starts at 1000. Rebuy restores 1000 only between hands.
- Screens replace the vault with a precomputed object so chip math cannot run twice.
- SVG wheel coordinates are rounded so server and browser HTML match.
- A big hand is one settled result whose chip change is greater than $500. The share is measured against the stack from before that hand.

## Recent changes

- Added the engines, session wallet, Vice City UI, D3 stats, Electron shell, and tests.
- Fixed a roulette hydration mismatch caused by unrounded trig values.
- Allowed the Next dev server to talk to `127.0.0.1`, and turned off the dev indicator that covered buttons.
- Removed the palm silhouettes. The night is a soft blended glow, with dark panels behind the type.
- Card games animate the deal, the hole-card reveal, and the status line. The roulette wheel sits above the numbers. Phone nav wraps instead of clipping.
- The product name is Card City. Wins and losses use a large banner. Confetti plays when one hand moves more than $500. Blackjack and hold'em are centered.

## Next steps

- Play a longer session and tune the CPU thresholds if the house folds too often.
- Add inside roulette bets only if the layout still fits a phone.
- Notarize the Mac app if it will be shared beyond this computer.
