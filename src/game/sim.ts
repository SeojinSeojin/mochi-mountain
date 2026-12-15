/**
 * Mochi Mountain simulation: Matter.js rigid circles in a tray, contact-cluster clears,
 * cascade waves and a fill line with a grace period. Pure (no DOM) so it runs in tests/bots.
 * Units are Matter "pixels", y grows downward.
 */
import Matter from 'matter-js';
import { Rng } from '../engine/rng';

export const TRAY = { left: 0, right: 340, floor: 560, wallTop: 110 } as const;
export const FILL_LINE = 205; // a settled mochi whose top is above this (smaller y) is overflowing
export const SPAWN_Y = 80;
export const FLAVORS = 4;
export const STEP = 1000 / 60; // ms per fixed physics step

export interface SimConfig {
  supply: number;
  minR: number;
  maxR: number;
  contactSlack: number; // extra px allowed between surfaces to count as touching
  holdTime: number; // seconds a group must persist before it clears
  graceTime: number; // seconds above the line before the day ends
  settleAge: number; // seconds after release before a mochi can count as overflowing
  dropCooldown: number; // seconds between drops
  minGroup: number;
}

export const DEFAULT_CONFIG: SimConfig = {
  supply: 70,
  minR: 30,
  maxR: 40,
  contactSlack: 2.5,
  holdTime: 0.25,
  graceTime: 2.0,
  settleAge: 1.0,
  dropCooldown: 0.55,
  minGroup: 3,
};

export interface Mochi {
  id: number;
  flavor: number;
  r: number;
  body: Matter.Body;
  age: number; // seconds since release
  hold: number; // seconds continuously in a qualifying group
  over: number; // seconds continuously above the fill line while counted
  impact: number; // last impact strength 0..1 (visual squash)
}

export type SimEvent =
  | { kind: 'drop'; id: number; flavor: number; x: number }
  | { kind: 'clear'; wave: number; groups: { flavor: number; ids: number[]; points: number; x: number; y: number }[] }
  | { kind: 'land'; id: number; strength: number }
  | { kind: 'end'; reason: 'overflow' | 'done' };

export interface Piece { flavor: number; r: number }

export class Sim {
  readonly engine: Matter.Engine;
  readonly cfg: SimConfig;
  readonly seed: number;
  readonly sequence: Piece[];
  mochi: Mochi[] = [];
  used = 0;
  score = 0;
  wave = 0; // cascade wave counter for the current drop
  bestWave = 0;
  cleared = 0;
  biggestGroup = 0;
  over = false;
  endReason: 'overflow' | 'done' | null = null;
  time = 0;
  cooldown = 0;
  dangerLevel = 0; // 0..1 max over-line progress (for the warning visuals)
  private nextId = 1;
  private quiet = 0; // seconds with nothing moving (used for the 'done' end)
  private sinceLast = 0; // seconds since the last drop

  constructor(seed: number, cfg: Partial<SimConfig> = {}) {
    this.seed = seed;
    this.cfg = { ...DEFAULT_CONFIG, ...cfg };
    const rng = new Rng(seed);
    this.sequence = [];
    let last = -1, streak = 0;
    for (let i = 0; i < this.cfg.supply; i++) {
      let f = rng.int(FLAVORS);
      if (f === last && streak >= 2) f = (f + 1 + rng.int(FLAVORS - 1)) % FLAVORS; // no 4-in-a-row
      streak = f === last ? streak + 1 : 1;
      last = f;
      const r = this.cfg.minR + rng.float() * (this.cfg.maxR - this.cfg.minR);
      this.sequence.push({ flavor: f, r: Math.round(r * 10) / 10 });
    }
    this.engine = Matter.Engine.create({ gravity: { x: 0, y: 1, scale: 0.0012 }, positionIterations: 8, velocityIterations: 6 });
    const wall = { isStatic: true, friction: 0.4, restitution: 0.05 };
    const t = 60;
    Matter.Composite.add(this.engine.world, [
      Matter.Bodies.rectangle((TRAY.left + TRAY.right) / 2, TRAY.floor + t / 2, TRAY.right - TRAY.left + 2 * t, t, wall),
      Matter.Bodies.rectangle(TRAY.left - t / 2, (TRAY.wallTop + TRAY.floor) / 2 - 200, t, TRAY.floor - TRAY.wallTop + 400, wall),
      Matter.Bodies.rectangle(TRAY.right + t / 2, (TRAY.wallTop + TRAY.floor) / 2 - 200, t, TRAY.floor - TRAY.wallTop + 400, wall),
    ]);
  }

  get queue(): Piece[] { return this.sequence.slice(this.used, this.used + 3); }
  get current(): Piece | undefined { return this.sequence[this.used]; }
  get supplyLeft(): number { return this.cfg.supply - this.used; }
  get canDrop(): boolean { return !this.over && this.used < this.cfg.supply && this.cooldown <= 0; }

  clampX(x: number, r = this.current?.r ?? this.cfg.maxR): number {
    return Math.max(TRAY.left + r + 1, Math.min(TRAY.right - r - 1, x));
  }

  drop(x: number): SimEvent[] {
    const p = this.current;
    if (!p || !this.canDrop) return [];
    const cx = this.clampX(x, p.r);
    const m = this.spawnAt(p.flavor, p.r, cx, SPAWN_Y);
    Matter.Body.setVelocity(m.body, { x: 0, y: 2 });
    this.used++;
    this.wave = 0;
    this.cooldown = this.cfg.dropCooldown;
    this.quiet = 0;
    this.sinceLast = 0;
    return [{ kind: 'drop', id: m.id, flavor: p.flavor, x: cx }];
  }

  /** Add a mochi body directly (used by drop and by tests). */
  spawnAt(flavor: number, r: number, x: number, y: number): Mochi {
    const body = Matter.Bodies.circle(x, y, r, { friction: 0.3, frictionStatic: 0.6, restitution: 0.08, density: 0.0015, frictionAir: 0.012 });
    Matter.Composite.add(this.engine.world, body);
    const m: Mochi = { id: this.nextId++, flavor, r, body, age: 0, hold: 0, over: 0, impact: 0 };
    this.mochi.push(m);
    return m;
  }

  /** Same-flavor contact groups (connected components), using collider radii + slack. */
  groups(): Mochi[][] {
    const n = this.mochi.length;
    const parent = this.mochi.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < n; i++) {
      const a = this.mochi[i];
      for (let j = i + 1; j < n; j++) {
        const b = this.mochi[j];
        if (a.flavor !== b.flavor) continue;
        const dx = a.body.position.x - b.body.position.x, dy = a.body.position.y - b.body.position.y;
        const lim = a.r + b.r + this.cfg.contactSlack;
        if (dx * dx + dy * dy <= lim * lim) parent[find(i)] = find(j);
      }
    }
    const comps = new Map<number, Mochi[]>();
    this.mochi.forEach((m, i) => { const r = find(i); if (!comps.has(r)) comps.set(r, []); comps.get(r)!.push(m); });
    return [...comps.values()];
  }

  /** Advance one fixed step. */
  step(): SimEvent[] {
    if (this.over) return [];
    const dt = STEP / 1000;
    const before = new Map(this.mochi.map((m) => [m.id, m.body.velocity.y]));
    Matter.Engine.update(this.engine, STEP);
    this.time += dt;
    this.sinceLast += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    const events: SimEvent[] = [];
    let moving = false;
    for (const m of this.mochi) {
      m.age += dt;
      const vy0 = before.get(m.id) ?? 0;
      const dv = vy0 - m.body.velocity.y;
      if (dv > 1.2) { const s = Math.min(1, dv / 8); m.impact = Math.max(m.impact, s); if (s > 0.3) events.push({ kind: 'land', id: m.id, strength: s }); }
      m.impact = Math.max(0, m.impact - dt * 3);
      if (m.body.speed > 0.6) moving = true;
      // keep anything from escaping sideways (bounded world)
      if (m.body.position.y > TRAY.floor + 100) Matter.Body.setPosition(m.body, { x: (TRAY.left + TRAY.right) / 2, y: SPAWN_Y });
    }

    // contact-cluster clears: every member must have been in a qualifying group for holdTime
    const qualifying = this.groups().filter((g) => g.length >= this.cfg.minGroup);
    const inGroup = new Set(qualifying.flatMap((g) => g.map((m) => m.id)));
    for (const m of this.mochi) m.hold = inGroup.has(m.id) ? m.hold + dt : 0;
    const ready = qualifying.filter((g) => g.every((m) => m.hold >= this.cfg.holdTime));
    if (ready.length) {
      this.wave++;
      this.bestWave = Math.max(this.bestWave, this.wave);
      const groups = ready.map((g) => {
        const n = g.length;
        const points = 10 * n * (n - 2) * this.wave * this.wave;
        this.score += points;
        this.cleared += n;
        this.biggestGroup = Math.max(this.biggestGroup, n);
        const x = g.reduce((s, m) => s + m.body.position.x, 0) / n, y = g.reduce((s, m) => s + m.body.position.y, 0) / n;
        return { flavor: g[0].flavor, ids: g.map((m) => m.id), points, x, y };
      });
      if (ready.length > 1) this.score += 25 * (ready.length - 1) * this.wave * this.wave;
      const gone = new Set(groups.flatMap((g) => g.ids));
      for (const m of this.mochi) if (gone.has(m.id)) Matter.Composite.remove(this.engine.world, m.body);
      this.mochi = this.mochi.filter((m) => !gone.has(m.id));
      // nudge the pile so it relaxes into the gaps
      for (const m of this.mochi) Matter.Sleeping.set(m.body, false);
      events.push({ kind: 'clear', wave: this.wave, groups });
      moving = true;
    }

    // fill line: only mochi that have been released long enough and are resting count
    let danger = 0;
    for (const m of this.mochi) {
      const top = m.body.position.y - m.r;
      const counts = m.age >= this.cfg.settleAge;
      if (counts && top < FILL_LINE) m.over += dt; else m.over = Math.max(0, m.over - dt * 2);
      danger = Math.max(danger, m.over / this.cfg.graceTime);
    }
    this.dangerLevel = Math.min(1, danger);
    if (danger >= 1) { this.over = true; this.endReason = 'overflow'; events.push({ kind: 'end', reason: 'overflow' }); return events; }

    this.quiet = moving || inGroup.size ? 0 : this.quiet + dt;
    if (this.used >= this.cfg.supply && this.cooldown <= 0 && (this.quiet > 0.6 || this.sinceLast > 4)) {
      this.over = true; this.endReason = 'done'; events.push({ kind: 'end', reason: 'done' });
    }
    return events;
  }

  /** True when nothing is moving and no group is pending (used by bots/tests). */
  get settled(): boolean {
    return this.mochi.every((m) => m.body.speed < 0.25) && this.mochi.every((m) => m.hold === 0);
  }

  /** Step until settled (or max seconds). Returns all events. */
  settle(maxSeconds = 4): SimEvent[] {
    const out: SimEvent[] = [];
    const n = Math.ceil(maxSeconds / (STEP / 1000));
    for (let i = 0; i < n && !this.over; i++) {
      out.push(...this.step());
      if (i > 20 && this.cooldown <= 0 && this.settled) break;
    }
    return out;
  }

  /** Surface height (smallest top y) over x, for bot heuristics. */
  surfaceAt(x: number, r: number): number {
    let y: number = TRAY.floor;
    for (const m of this.mochi) {
      const dx = Math.abs(m.body.position.x - x);
      if (dx < m.r + r) y = Math.min(y, m.body.position.y - Math.sqrt(Math.max(0, (m.r + r) ** 2 - dx * dx)) + r);
    }
    return y;
  }
}
