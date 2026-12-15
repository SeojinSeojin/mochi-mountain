# Mochi Mountain

<!-- play -->
**▶ Play in your browser: [https://seojinseojin.github.io/mochi-mountain/](https://seojinseojin.github.io/mochi-mountain/)** (desktop or phone)

<p>
  <img src="docs/screenshots/desktop-04-scoring.png" alt="Desktop gameplay" width="620">
  <img src="docs/screenshots/mobile-03-pile.png" alt="Phone gameplay" width="200">
</p>


A cozy physics drop game. A tiny rabbit baker drops squishy mochi into a wooden tray. Three or more mochi of the same flavour touching each other pop away. Keep the pile under the fill line.

**Rule in one sentence:** aim and drop mochi so that same-flavour mochi touch in batches of three or more, and never let the pile rest above the pink fill line.

## Rules
- **Flavours:** four, each with its own colour and symbol: Strawberry (heart), Matcha (leaf), Yuzu (star), Ube (flower). You see the next two.
- **Physics:** mochi are rigid Matter.js circles in slightly different sizes. The squish is purely visual, so collisions stay stable.
- **Batches:**
  - Same-flavour mochi are "touching" when their collider circles are within 2.5 px. This uses the collider radii, not the drawn size.
  - A connected group of 3 or more pops once every member has stayed in the group for 0.25 s, so brief bumps don't count.
  - All ready groups pop at the same moment.
- **Scoring:** a batch of n scores 10·n·(n−2), so 3 → 30, 4 → 80, 5 → 150 and 6 → 240. Batches made while the pile settles after a pop are cascades: wave w multiplies by w². Several batches in the same wave add a bonus.
- **Fill line:**
  - The day ends if a mochi rests above the line for 2 s. The line blinks red as a warning.
  - A mochi only counts after it has been out of the rabbit's paws for 1 s and is nearly still, so a falling mochi never counts.
  - Dropping back below the line drains the warning.
- **End:** the day also ends when all 110 mochi are served and the pile has settled. Best score is saved locally.

## Controls
- **Mouse:** move to aim, click to drop.
- **Touch:** drag to aim, lift your finger to drop.
- **Keyboard:** ←/→ (A/D) to aim, then Space / Enter / ↓ to drop. R starts a new batch.

## Run, build, test
```bash
npm ci
npm run dev       # http://127.0.0.1:5309
npm test
npm run build
npm run smoke     # serves dist on :4309; real mouse/keyboard and touch in Chromium
BALANCE=1 npx vitest run tests/balance.test.ts --silent=false
```
`?seed=N` fixes the mochi order.

## Deploy
`dist/` is a relative-path static site. `.github/workflows/deploy.yml` deploys to GitHub Pages when you run it by hand, after Pages is enabled. Live at https://seojinseojin.github.io/mochi-mountain/.

## Credits
- Cute Rabbit model by Grab3D, CC0.
- Mochi faces, symbols, tray and icons were made for this game.
- Physics: matter-js 0.20.0 (MIT).
- Sounds are synthesised. Font: Fredoka (OFL). Code: MIT.
