# Skills used

All skills were copied unmodified from upstream into the batch-level project folder `~/game-batch/.claude/skills/` (project-local, not global) and pinned to the upstream commit cloned on 2026-12-16. No third-party install scripts or hooks were run.

| Skill | Source (commit) | Used for | Evidence |
|---|---|---|---|
| `physics-tuning` | gamedev-skills/awesome-gamedev-agent-skills (b673603) | Fixed 60 Hz step with an accumulator capped at 4 steps per frame, 8 position and 6 velocity iterations, low restitution and air friction so piles settle. A drop cooldown bounds spawn cadence, and colliders are rigid circles. | `src/game/sim.ts`, `src/main.ts` loop |
| `procedural-gen` | same | The seeded flavour/size sequence is generated up front with a no-4-in-a-row rule, so the preview is exact and `?seed` replays it. | `Sim` constructor |
| `game-feel` | same | Visual-only squash from impact strength plus a resting squish. Faces stay upright, the next mochi grows into the rabbit's paws, and pops come with a burst, score pop-ups, a rabbit hop and rising chimes for cascades. The fill line blinks with the warning progress. | `src/main.ts` |
| `web-game-playtest` | same | The before → input → after route with real pointer/touch input, captures, and console/page/request error capture. Our `scripts/smoke.mjs` is a project-specific adaptation of its runner workflow (the bundled `playtest.mjs` was reviewed; we use the same Playwright approach with a game hook). | `scripts/play.mjs`, `artifacts/smoke-report.json`, `docs/screenshots/` |
| `test-playable-web-games` | MengTo/Skills (f83641b) | Seed 4242 and a read-only `?test` hook with `suggest`, `worst` and `pxToScreen`. The route uses real clicks and CDP touch drags: careful play until batches clear, then overflow via the grace warning, the result card, best score, retry and restart. | `scripts/play.mjs` |
| `build-mobile-threejs-games` | MengTo/Skills (f83641b) | Touch is drag-to-aim and lift-to-drop. The portrait layout puts the Next panel under the tray, and the camera fits the tray plus spawn height. | `docs/screenshots/mobile-*.png` |
| `build-game-audio-feedback` | MengTo/Skills (f83641b) | A distinct cue per event (select, drop, land, pop, cascade, overflow, end of day). Audio unlocks on first gesture; persistent mute. | `src/engine/audio.ts` |
| `threejs-qa-release` | majidmanzarpour/threejs-game-skills (def2d5b) | Release pass: relative base path, debug hook gated behind `?test`, production preview tested on two viewports. The canvas-inspector script was not run (our smoke screenshots cover non-blank rendering). | `vite.config.ts`, `src/engine/loop.ts` |
| `balance-check` | Donchitos/Claude-Code-Game-Studios (abc0de7) | Random vs heuristic vs builder bots across four configs. This found that the first designs had no skill gap and led to size-scaled scoring and more space pressure. | `docs/BALANCE.md` |

Reviewed but not used: openai/skills (deprecated repo, no `develop-web-game` skill), xikhar/papercraft (paper style didn't fit), threejs-game-director's scaffold script (we used our own smaller starter).
