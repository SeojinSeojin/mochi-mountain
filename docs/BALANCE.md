# Balance notes

Bots are in `src/game/bots.ts`, run headless with Matter.js at a fixed 60 Hz:
- **random:** uniform random x.
- **heuristic:** picks the landing spot by surface height, the same-flavour group it would join (valued by points) and how many other flavours it would touch.
- **builder:** like heuristic, but it grows pairs and only cashes in triples when the pile is tall. This rewards big batches.
- **worst** (smoke only): mismatched mochi on the highest spot, to force an overflow.

## Iterations (seeds 201–208 or 301–316)
| Config | random | heuristic | builder | Notes |
|---|---|---|---|---|
| r22–28, 70 mochi, flat 30 + 20/extra | 681 (0 overflows) | 713 | – | Too roomy, and skill barely mattered. |
| r28–36, 90 mochi | 922 (1/16) | 912 | – | Random ≈ aim. Triples pop instantly, so it's all luck. |
| + 10·n·(n−2)·wave² | 1562 (1/16) | 1101 | 1551 | Bigger batches are worth chasing, but the tray is too roomy to punish random play. |
| **r30–40, 110 mochi (current)** | **1078, overflows 10/12** | **1320, 0/12** | **2033, 0/12** | Space management matters. The builder scores +89% over random. |

| **r30–40, 70 mochi, lower fill line (current, after playtest feedback)** | **558, overflows 9/12** | – | **1033, 1/12** | The day was too long and rarely ended. Shorter day, more pressure; builder +85%. |

`tests/sim.test.ts` guards this: the builder must score more than 1.3× random over 6 seeds.

The bots' simulated playtime is about 2 minutes with no aiming time, so a person should take an estimated 3–5 minutes. Unverified with real players.
