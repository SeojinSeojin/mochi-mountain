import { Sim, TRAY, type SimConfig } from './sim';
import { Rng } from '../engine/rng';

const XS = Array.from({ length: 15 }, (_, i) => TRAY.left + 24 + (i * (TRAY.right - TRAY.left - 48)) / 14);

/** Heuristic: estimate the landing spot, then value the group the mochi would complete or grow. */
export function pickX(sim: Sim, builder = false): number {
  const p = sim.current!;
  const groups = sim.groups();
  const groupOf = new Map<number, number>();
  groups.forEach((g, gi) => g.forEach((m) => groupOf.set(m.id, gi)));
  let best = XS[0], bestV = -Infinity;
  for (const x0 of XS) {
    const x = sim.clampX(x0, p.r);
    const y = sim.surfaceAt(x, p.r);
    let v = y * 0.12; // keep the pile low
    const touched = new Set<number>();
    let others = 0;
    for (const m of sim.mochi) {
      const d = Math.hypot(m.body.position.x - x, m.body.position.y - y);
      if (d < m.r + p.r + 10) { if (m.flavor === p.flavor) touched.add(groupOf.get(m.id)!); else others++; }
    }
    const size = 1 + [...touched].reduce((a, gi) => a + groups[gi].length, 0);
    const high = TRAY.floor - y > 300; // pile getting tall: cash in
    if (size >= 3) v += builder && size === 3 && !high ? -10 : 10 * size * (size - 2) + (touched.size > 1 ? 40 : 0);
    else if (size === 2) v += builder ? 25 : 12;
    v -= others * 5;
    if (v > bestV) { bestV = v; best = x; }
  }
  return best;
}

export function playOut(seed: number, strategy: 'random' | 'heuristic' | 'builder', cfg: Partial<SimConfig> = {}) {
  const sim = new Sim(seed, cfg);
  const rng = new Rng(seed ^ 0x5bd1);
  while (!sim.over) {
    if (sim.canDrop) sim.drop(strategy === 'random' ? TRAY.left + rng.float() * (TRAY.right - TRAY.left) : pickX(sim, strategy === 'builder'));
    sim.settle(4);
    if (sim.used >= sim.cfg.supply) sim.settle(6);
  }
  return { score: sim.score, used: sim.used, reason: sim.endReason, cleared: sim.cleared, bestWave: sim.bestWave, time: sim.time };
}

/** Anti-heuristic for tests: the highest spot that touches no mochi of the same flavour. */
export function worstX(sim: Sim): number {
  const p = sim.current!;
  let best = XS[0], bestV = -Infinity;
  for (const x0 of XS) {
    const x = sim.clampX(x0, p.r);
    const y = sim.surfaceAt(x, p.r);
    let v = -y;
    for (const m of sim.mochi) if (m.flavor === p.flavor && Math.hypot(m.body.position.x - x, m.body.position.y - y) < m.r + p.r + 20) v -= 400;
    if (v > bestV) { bestV = v; best = x; }
  }
  return best;
}
