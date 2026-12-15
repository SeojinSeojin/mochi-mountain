# Status — Mochi Mountain

**State: VERIFIED** (automated gate). Human playtesting not done.

| Gate item | Result | Evidence |
|---|---|---|
| `npm ci` / lockfile | PASS (matter-js 0.20.0 pinned) | `package-lock.json` |
| `npm test` | PASS: 14 tests (+1 opt-in report) | Triple clear and score, no clear for pairs or mixed flavours, a collider gap blocks connection, a transient contact doesn't clear, simultaneous groups get a bonus, cascade wave² scoring, wave reset on drop, a falling mochi never counts, overflow only after age + grace, the warning resets below the line, determinism, cooldown and clamping, the supply end, builder > 1.3× random |
| `npm run build` | PASS | `dist/` |
| `npm run smoke` | PASS on desktop (mouse + keyboard) and 390×844 touch drag; 3 consecutive passes | `docs/screenshots/` |
| Full day | Careful real-input play to the end of the day; the day ends by itself (done or overflow) | `*-05-day-done.png` |
| Loss / retry | Overflow after a visible warning (up to 3 tries, since browser physics varies), result card, best score saved, retry, new batch, restart | `*-06-danger.png`, `*-07-overflow.png` |
| Errors | none | smoke report |

Known issues / unverified:
- Browser physics depends on frame timing, so replays of a seed are not identical in the browser. Headless runs are deterministic.
- The rabbit model has no rig. Its hops are whole-model movements.
- Only Chromium emulation was tested. Audio was checked only for the absence of errors.
