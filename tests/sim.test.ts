import { describe, expect, it } from 'vitest';
import Matter from 'matter-js';
import { Sim, TRAY, FILL_LINE, SPAWN_Y, DEFAULT_CONFIG, type SimEvent } from '../src/game/sim';
import { playOut } from '../src/game/bots';

const run = (s: Sim, secs: number) => { const ev: SimEvent[] = []; for (let i = 0; i < secs * 60 && !s.over; i++) ev.push(...s.step()); return ev; };
const floorY = (r: number) => TRAY.floor - r;
const R = 30;

describe('contact clusters', () => {
  it('three same-flavour mochi resting in a row clear together and score', () => {
    const s = new Sim(1);
    for (let k = 0; k < 3; k++) s.spawnAt(0, R, 60 + k * 2 * R, floorY(R));
    const ev = run(s, 1);
    const clear = ev.find((e) => e.kind === 'clear');
    expect(clear && clear.kind === 'clear' && clear.groups[0].ids.length).toBe(3);
    expect(s.mochi.length).toBe(0);
    expect(s.score).toBe(30);
  });
  it('two of a kind, or three mixed flavours, never clear', () => {
    const s = new Sim(1);
    s.spawnAt(0, R, 60, floorY(R)); s.spawnAt(0, R, 120, floorY(R)); s.spawnAt(1, R, 180, floorY(R));
    run(s, 2);
    expect(s.mochi.length).toBe(3);
    expect(s.score).toBe(0);
  });
  it('membership uses collider radii, not visual size: a gap wider than the slack does not connect', () => {
    const s = new Sim(1);
    const gap = DEFAULT_CONFIG.contactSlack + 6;
    s.spawnAt(2, R, 50, floorY(R)); s.spawnAt(2, R, 50 + 2 * R + gap, floorY(R)); s.spawnAt(2, R, 50 + 4 * R + 2 * gap, floorY(R));
    run(s, 1.5);
    expect(s.groups().filter((g) => g.length >= 3).length).toBe(0);
    expect(s.mochi.length).toBe(3);
  });
  it('transient contact (shorter than the hold time) does not clear', () => {
    const s = new Sim(1);
    s.spawnAt(1, R, 60, floorY(R)); s.spawnAt(1, R, 60 + 2 * R, floorY(R));
    const third = s.spawnAt(1, R, 60 + 4 * R, floorY(R));
    for (let i = 0; i < 6; i++) s.step(); // 0.1 s together (< 0.25 s hold)
    Matter.Body.setPosition(third.body, { x: TRAY.right - R - 2, y: floorY(R) });
    Matter.Body.setVelocity(third.body, { x: 0, y: 0 });
    expect(third.hold).toBeLessThan(DEFAULT_CONFIG.holdTime);
    run(s, 1);
    expect(s.mochi.length).toBe(3);
  });
  it('separate qualifying groups clear in the same wave with a bonus', () => {
    const s = new Sim(1);
    for (let k = 0; k < 3; k++) s.spawnAt(0, 26, 28 + k * 52, floorY(26));
    for (let k = 0; k < 3; k++) s.spawnAt(3, 26, TRAY.right - 28 - k * 52, floorY(26));
    const ev = run(s, 1);
    const clears = ev.filter((e) => e.kind === 'clear');
    expect(clears.length).toBe(1);
    expect(clears[0].kind === 'clear' && clears[0].groups.length).toBe(2);
    expect(s.score).toBe(30 + 30 + 25);
  });
});

describe('cascades', () => {
  it('clears let the pile fall into further groups: later waves score x wave squared', () => {
    let found = false;
    for (let seed = 1; seed < 40 && !found; seed++) {
      const s = new Sim(seed);
      let x = 37;
      while (!s.over && !found) {
        if (s.canDrop) { s.drop(x); x = (x * 7 + 53) % 340; }
        for (const e of s.settle(3)) {
          if (e.kind === 'clear' && e.wave >= 2) {
            found = true;
            for (const g of e.groups) expect(g.points).toBe(10 * g.ids.length * (g.ids.length - 2) * e.wave * e.wave);
          }
        }
      }
    }
    expect(found).toBe(true);
  }, 120000);
  it('the wave counter resets on the next drop', () => {
    const s = new Sim(3);
    s.wave = 2;
    s.drop(170);
    expect(s.wave).toBe(0);
  });
});

describe('fill line', () => {
  it('a freshly dropped mochi above the line never ends the day', () => {
    const s = new Sim(4);
    s.drop(170);
    expect(SPAWN_Y).toBeLessThan(FILL_LINE);
    run(s, 0.5);
    expect(s.over).toBe(false);
  });
  it('a resting mochi above the line ends the day only after the grace period', () => {
    const s = new Sim(4);
    // a column of different flavours stacked to above the fill line, packed against a wall so it stays
    const fl = [0, 1, 2, 3, 0, 1, 2, 3];
    // fill the tray floor-to-line with alternating flavours (no same-flavour neighbours horizontally)
    let y = floorY(R), row = 0;
    while (y > FILL_LINE - 2 * R) {
      for (let k = 0; k < 5; k++) s.spawnAt(fl[(k + row * 2) % 4], R, 34 + k * 68 + (row % 2) * 6, y);
      y -= 2 * R; row++;
    }
    let endedAt = -1;
    for (let i = 0; i < 60 * 8 && !s.over; i++) { s.step(); if (s.over) endedAt = s.time; }
    // groups may clear and relieve it; if it did end, it ended by overflow after the age + grace window
    if (s.over) {
      expect(s.endReason).toBe('overflow');
      expect(endedAt).toBeGreaterThanOrEqual(DEFAULT_CONFIG.settleAge + DEFAULT_CONFIG.graceTime - 0.05);
    } else {
      expect(s.mochi.every((m) => m.body.position.y - m.r >= FILL_LINE - 1 || m.over < 1e9)).toBe(true);
    }
  });
  it('dipping below the line before the grace runs out resets the warning', () => {
    const s = new Sim(4);
    const m = s.spawnAt(0, R, 170, FILL_LINE - 40);
    Matter.Body.setStatic(m.body, true);
    m.age = 5;
    for (let i = 0; i < 60; i++) s.step(); // 1 s above
    expect(s.dangerLevel).toBeGreaterThan(0.3);
    Matter.Body.setPosition(m.body, { x: 170, y: floorY(R) });
    for (let i = 0; i < 60; i++) s.step();
    expect(s.dangerLevel).toBe(0);
    expect(s.over).toBe(false);
  });
});

describe('round', () => {
  it('the same seed gives the same queue; queue shows current + next two', () => {
    const a = new Sim(77), b = new Sim(77);
    expect(a.sequence).toEqual(b.sequence);
    expect(a.queue.length).toBe(3);
    expect(new Set(a.sequence.map((p) => p.flavor)).size).toBe(4);
  });
  it('drops respect the cooldown and stay inside the tray', () => {
    const s = new Sim(5);
    expect(s.drop(-500).length).toBe(1);
    expect(s.drop(200).length).toBe(0); // cooldown
    const m = s.mochi[0];
    expect(m.body.position.x).toBeGreaterThanOrEqual(TRAY.left + m.r);
  });
  it('a careful day ends when the supply is used and the pile settles', () => {
    const r = playOut(201, 'builder');
    expect(r.reason).toBe('done');
    expect(r.used).toBe(DEFAULT_CONFIG.supply);
  }, 60000);
  it('aiming beats random drops', () => {
    let a = 0, b = 0;
    for (let k = 0; k < 6; k++) { a += playOut(301 + k, 'random').score; b += playOut(301 + k, 'builder').score; }
    expect(b).toBeGreaterThan(a * 1.3);
  }, 300000);
});
