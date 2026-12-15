import { it } from 'vitest';
import { playOut } from '../src/game/bots';
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
/** Opt-in report: BALANCE=1 npx vitest run tests/balance.test.ts --silent=false */
it.skipIf(!env.BALANCE)('balance report', () => {
  for (const s of ['random', 'heuristic', 'builder'] as const) {
    const rs = Array.from({ length: 12 }, (_, i) => playOut(301 + i, s));
    const avg = (f: (r: typeof rs[0]) => number) => (rs.reduce((a, r) => a + f(r), 0) / rs.length).toFixed(1);
    console.log(s, 'score', avg((r) => r.score), 'used', avg((r) => r.used), 'overflow', rs.filter((r) => r.reason === 'overflow').length, '/12 maxwave', Math.max(...rs.map((r) => r.bestWave)), 'simsecs', avg((r) => r.time));
  }
}, 900000);
