import '@fontsource/fredoka/400.css';
import '@fontsource/fredoka/600.css';
import './engine/styles.css';
import './game/game.css';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Stage } from './engine/stage';
import { Shell } from './engine/ui';
import { Tweens, ease } from './engine/tween';
import { Particles } from './engine/particles';
import { runLoop, exposeTestHook, urlSeed } from './engine/loop';
import { randomSeed } from './engine/rng';
import { audio } from './engine/audio';
import { modelInstance, assetUrl } from './engine/models';
import { Sim, TRAY, FILL_LINE, SPAWN_Y, DEFAULT_CONFIG, type SimEvent } from './game/sim';
import { buildMochi, flavorSvg, FLAVOR_INFO } from './game/art';
import { pickX, worstX } from './game/bots';

// physics px → world units
const K = 40;
const CX = (TRAY.left + TRAY.right) / 2;
const wx = (px: number) => (px - CX) / K;
const wy = (py: number) => (TRAY.floor - py) / K;
const pxOf = (x: number) => x * K + CX;
const TRAY_W = (TRAY.right - TRAY.left) / K;
const WALL_H = wy(TRAY.wallTop);
const LINE_Y = wy(FILL_LINE);
const SPAWN_WY = wy(SPAWN_Y);

// ------------------------------------------------------------------ shell
const shell = new Shell({ title: 'Mochi Mountain', ns: 'mochi-mountain' });
shell.stat('score', 'Score', 0);
shell.stat('left', 'Mochi', DEFAULT_CONFIG.supply);
shell.stat('best', 'Best', shell.store.get('best', 0));
const panel = document.createElement('div');
panel.className = 'panel';
panel.innerHTML = '<div class="box"><div class="cap">Next</div><div class="q" id="queue"></div></div>';
shell.root.appendChild(panel);
const queueEl = panel.querySelector('#queue') as HTMLElement;
const popLayer = document.createElement('div');
popLayer.className = 'pops';
shell.root.appendChild(popLayer);

// ------------------------------------------------------------------ stage
const stage = new Stage(document.getElementById('app')!, { background: '#f7ecdf', pitch: 8, sunIntensity: 1.8, hemiIntensity: 1.8, shadowSize: 10, skyColor: '#fff6ea', groundColor: '#c8a27a' });
stage.sun.position.set(-4, 14, 12);
function layout(): void {
  const wide = window.innerWidth / window.innerHeight > 1.05;
  document.body.classList.toggle('wide', wide);
  stage.insets.bottom = wide ? 20 : 120;
  stage.insets.right = wide ? 190 : 12;
  stage.focus.set(new THREE.Vector3(-TRAY_W / 2 - (wide ? 3.4 : 0.6), -0.6, -0.5), new THREE.Vector3(TRAY_W / 2 + 0.6, SPAWN_WY + 1.9, 0.8));
}
stage.onResize(layout);
layout();
stage.resize();
const tweens = new Tweens();
const fx = new Particles(stage.scene);
const applyMotion = (r: boolean) => { tweens.reduced = r; fx.reduced = r; };
applyMotion(shell.reducedMotion);
shell.onMotionChange = applyMotion;

// ------------------------------------------------------------------ scene
const mat = (c: string, r = 0.85, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
const backWall = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), mat('#f1e2cf', 1));
backWall.position.z = -1.6; backWall.receiveShadow = true;
stage.scene.add(backWall);
const counter = new THREE.Mesh(new RoundedBoxGeometry(40, 0.8, 4, 2, 0.2), mat('#e6cfae'));
counter.position.set(0, -0.75, 0); counter.receiveShadow = true;
stage.scene.add(counter);
// wooden tray: floor board + two side boards + a light back panel
const wood = mat('#c98f5c');
const floorB = new THREE.Mesh(new RoundedBoxGeometry(TRAY_W + 0.7, 0.36, 2.2, 2, 0.12), wood);
floorB.position.set(0, -0.18, 0); floorB.receiveShadow = true; floorB.castShadow = true;
stage.scene.add(floorB);
for (const s of [-1, 1]) {
  const side = new THREE.Mesh(new RoundedBoxGeometry(0.34, WALL_H + 0.36, 2.2, 2, 0.12), wood);
  side.position.set(s * (TRAY_W / 2 + 0.17), WALL_H / 2 - 0.18, 0); side.castShadow = true; side.receiveShadow = true;
  stage.scene.add(side);
}
const backPanel = new THREE.Mesh(new THREE.PlaneGeometry(TRAY_W, WALL_H), mat('#f8efe2', 1));
backPanel.position.set(0, WALL_H / 2, -1.05); backPanel.receiveShadow = true;
stage.scene.add(backPanel);
// fill line
const lineMat = new THREE.MeshBasicMaterial({ color: '#e58fa3', transparent: true, opacity: 0.85 });
const lineGroup = new THREE.Group();
for (let k = 0; k < 14; k++) {
  const dash = new THREE.Mesh(new THREE.PlaneGeometry(TRAY_W / 14 * 0.6, 0.07), lineMat);
  dash.position.set(-TRAY_W / 2 + (k + 0.5) * (TRAY_W / 14), 0, 0);
  lineGroup.add(dash);
}
lineGroup.position.set(0, LINE_Y, 1.0);
stage.scene.add(lineGroup);
const lineLabel = document.createElement('div');
lineLabel.className = 'line-label';
lineLabel.textContent = 'fill line';
shell.root.appendChild(lineLabel);
// aim guide
const guide = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 }));
guide.position.z = 0.9;
stage.scene.add(guide);

// rabbit baker
let rabbit: THREE.Group | null = null;
modelInstance(assetUrl('cute-rabbit.glb'), 1.7).then((r) => { rabbit = r; stage.scene.add(r); });

// ------------------------------------------------------------------ state
let sim: Sim;
let seedForRetry = 0;
let aimPx = CX;
let held: THREE.Group | null = null;
let acc = 0;
let ended = false;
let hop = 0;
const views = new Map<number, THREE.Group>();

function newGame(seed = urlSeed() ?? randomSeed()): void {
  seedForRetry = seed;
  views.forEach((v) => stage.scene.remove(v));
  views.clear();
  sim = new Sim(seed);
  ended = false; acc = 0; aimPx = CX;
  refreshHeld();
  updateHud();
}

function refreshHeld(): void {
  if (held) stage.scene.remove(held);
  const p = sim.current;
  held = p ? buildMochi(p.flavor) : null;
  if (held && p) { held.scale.setScalar(0.001); stage.scene.add(held); }
  queueEl.innerHTML = sim.queue.slice(1).map((p2) => flavorSvg(p2.flavor, 34)).join('');
}

function updateHud(): void {
  shell.stat('score', 'Score', sim.score);
  shell.stat('left', 'Mochi', sim.supplyLeft);
  shell.setHint(sim.used === 0 ? (matchMedia('(pointer: coarse)').matches ? 'Drag to aim, lift your finger to drop' : 'Move to aim, click to drop · ←/→ and Space work too') : '');
}

function pop(px: number, py: number, text: string, big = false): void {
  const p = stage.toScreen(new THREE.Vector3(wx(px), wy(py), 1));
  const el = document.createElement('div');
  el.className = big ? 'pop big' : 'pop'; el.textContent = text;
  el.style.left = `${p.x}px`; el.style.top = `${p.y}px`;
  popLayer.appendChild(el);
  setTimeout(() => el.remove(), 1100);
}

function tryDrop(): void {
  if (shell.modalOpen || ended || !sim.canDrop) return;
  const ev = sim.drop(aimPx);
  if (!ev.length) return;
  const e = ev[0];
  if (e.kind === 'drop') {
    const m = sim.mochi[sim.mochi.length - 1];
    if (held) { held.position.x = wx(m.body.position.x); views.set(m.id, held); held = null; }
    audio.swish();
    hop = 1;
  }
  refreshHeld();
  updateHud();
}

function handle(events: SimEvent[]): void {
  for (const e of events) {
    if (e.kind === 'land') { audio.tap(0.8 + e.strength * 0.4); }
    else if (e.kind === 'clear') {
      let total = 0;
      for (const g of e.groups) {
        total += g.points;
        const info = FLAVOR_INFO[g.flavor];
        for (const id of g.ids) {
          const v = views.get(id);
          if (!v) continue;
          views.delete(id);
          fx.burst(v.position.clone(), { count: 7, colors: [info.color, '#fffaf2', info.deep], speed: 2, up: 2, size: 0.14, life: 0.6 });
          const s0 = v.scale.x;
          tweens.add(0.22, (k) => v.scale.setScalar(s0 * (1 + 0.35 * k) * (1 - k)), { ease: ease.inCubic }).then(() => stage.scene.remove(v));
        }
        pop(g.x, g.y, `${g.ids.length >= 5 ? 'Big batch! ' : ''}+${g.points}`, g.ids.length >= 5 || e.wave > 1);
      }
      audio.pop(1 + e.wave * 0.15);
      audio.chime(4 + e.groups.length + e.wave, e.wave * 2);
      if (e.wave > 1) shell.toast(`Cascade ×${e.wave * e.wave}!`);
      hop = 1.4;
      void total;
      shell.stat('score', 'Score', sim.score);
    } else if (e.kind === 'end') endGame();
  }
}

function endGame(): void {
  if (ended) return;
  ended = true;
  const best = shell.store.get('best', 0);
  const record = sim.score > best;
  if (record) shell.store.set('best', sim.score);
  shell.stat('best', 'Best', Math.max(best, sim.score));
  if (sim.endReason === 'overflow') audio.lose(); else audio.win();
  setTimeout(() => {
    shell.card(`<h2>${sim.endReason === 'overflow' ? 'The mochi mountain spilled over!' : 'Every mochi is served!'}</h2>
      <div class="big" id="final-score">${sim.score}</div>
      <p>${sim.cleared} mochi cleared · biggest batch ${sim.biggestGroup}${sim.bestWave >= 2 ? ` · best cascade ×${sim.bestWave * sim.bestWave}` : ''}</p>
      ${record ? '<p class="record">New best!</p>' : `<p>Best: ${best}</p>`}
      <p style="font-size:12px;opacity:.7">Seed ${sim.seed}</p>`, [
      { label: 'New batch', primary: true, id: 'btn-again', onClick: () => newGame(randomSeed()) },
      { label: 'Same mochi', id: 'btn-retry', onClick: () => newGame(seedForRetry) },
    ]);
  }, tweens.reduced ? 100 : 900);
}

function showRules(first: boolean): void {
  shell.card(`<h2>Mochi Mountain</h2>
    <p>Drop squishy mochi into the tray. Three or more of the same flavour touching each other pop away.</p>
    <div class="rules-flavors">${FLAVOR_INFO.map((f, i) => `<div>${flavorSvg(i, 30)}<span>${f.name}</span></div>`).join('')}</div>
    <ul>
      <li>Bigger batches score much more: 3 → 30, 4 → 80, 5 → 150, 6 → 240.</li>
      <li>When the pile settles into a new batch, that's a cascade: ×4, ×9…</li>
      <li>Keep the pile under the pink fill line. A mochi resting above it for 2 seconds ends the day.</li>
      <li>Serve all ${DEFAULT_CONFIG.supply} mochi to finish the day.</li>
    </ul>`, [{ label: first ? 'Start baking' : 'Back to the tray', primary: true, id: 'play', onClick: () => {} }]);
}
shell.onHelp = () => showRules(false);
shell.onRestart = () => newGame(randomSeed());

// ------------------------------------------------------------------ input
function aimFrom(clientX: number, clientY: number): void {
  const p = stage.pointOnWall(clientX, clientY, 0);
  if (p) aimPx = sim.clampX(pxOf(p.x));
}
let touchDown = false;
stage.canvas.addEventListener('pointerdown', (e) => {
  if (shell.modalOpen) return;
  aimFrom(e.clientX, e.clientY);
  if (e.pointerType === 'mouse') tryDrop();
  else touchDown = true;
});
stage.canvas.addEventListener('pointermove', (e) => {
  if (shell.modalOpen) return;
  if (e.pointerType === 'mouse' || touchDown) aimFrom(e.clientX, e.clientY);
});
const release = (e: PointerEvent) => { if (touchDown && e.pointerType !== 'mouse') { touchDown = false; aimFrom(e.clientX, e.clientY); tryDrop(); } };
stage.canvas.addEventListener('pointerup', release);
stage.canvas.addEventListener('pointercancel', () => { touchDown = false; });
window.addEventListener('keydown', (e) => {
  if (shell.modalOpen) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') { aimPx = sim.clampX(aimPx - 20); e.preventDefault(); }
  else if (k === 'arrowright' || k === 'd') { aimPx = sim.clampX(aimPx + 20); e.preventDefault(); }
  else if (k === ' ' || k === 'enter' || k === 'arrowdown' || k === 's') { e.preventDefault(); tryDrop(); }
  else if (k === 'r') newGame(randomSeed());
});

exposeTestHook({
  state: () => ({ score: sim.score, used: sim.used, left: sim.supplyLeft, over: sim.over, ended, endReason: sim.endReason, count: sim.mochi.length, danger: sim.dangerLevel, wave: sim.wave, bestWave: sim.bestWave, cleared: sim.cleared, canDrop: sim.canDrop, aim: aimPx, seed: sim.seed, modal: shell.modalOpen, settled: sim.settled }),
  pxToScreen: (px: number) => stage.toScreen(new THREE.Vector3(wx(px), SPAWN_WY - 1.2, 0)),
  suggest: () => pickX(sim, true),
  worst: () => worstX(sim),
});

// ------------------------------------------------------------------ loop
newGame();
showRules(true);
const STEP_S = 1 / 60;
runLoop((dt, time) => {
  tweens.update(dt);
  fx.update(dt);
  if (!shell.modalOpen && !ended) {
    acc = Math.min(acc + dt, STEP_S * 4); // bounded stepping
    while (acc >= STEP_S) { acc -= STEP_S; handle(sim.step()); if (ended) break; }
  }
  // mochi views follow bodies; faces stay upright; squash is visual only
  for (const m of sim.mochi) {
    const v = views.get(m.id);
    if (!v) continue;
    v.position.set(wx(m.body.position.x), wy(m.body.position.y), 0);
    v.scale.setScalar(m.r / K);
    const inner = v.userData.inner as THREE.Group;
    const sq = tweens.reduced ? 0 : m.impact * 0.28;
    const rest = m.body.speed < 0.5 ? 0.05 : 0;
    inner.scale.set(1 + sq + rest, 1 - sq - rest, 1);
    inner.position.y = -(sq + rest) * 0.9;
    inner.rotation.z = THREE.MathUtils.clamp(-m.body.angularVelocity * 2, -0.25, 0.25);
  }
  // held mochi + rabbit at the aim
  const ax = wx(aimPx);
  if (held) {
    held.position.x += (ax - held.position.x) * Math.min(1, dt * 16);
    held.position.y = SPAWN_WY + (tweens.reduced ? 0 : Math.sin(time * 3) * 0.05);
    const target = sim.canDrop ? (sim.current?.r ?? 34) / K : 0.001;
    held.scale.setScalar(held.scale.x + (target - held.scale.x) * Math.min(1, dt * 12));
    held.position.z = 0;
    held.visible = !ended && held.scale.x > 0.05;
  }
  hop = Math.max(0, hop - dt * 3);
  if (rabbit) {
    rabbit.position.x += (ax - rabbit.position.x) * Math.min(1, dt * 10);
    rabbit.position.y = SPAWN_WY + 0.75 + (tweens.reduced ? 0 : Math.abs(Math.sin(hop * Math.PI)) * 0.5);
    rabbit.position.z = -0.4;
    rabbit.rotation.y = Math.sin(time * 1.5) * 0.25;
  }
  guide.visible = !ended && sim.canDrop;
  const surf = wy(sim.surfaceAt(aimPx, sim.current?.r ?? 34));
  guide.scale.y = Math.max(0.1, SPAWN_WY - surf - 0.9);
  guide.position.set(ax, surf + guide.scale.y / 2, 0.9);
  // fill line warning
  const d = sim.dangerLevel;
  lineMat.color.set(d > 0 ? '#e0445f' : '#e58fa3');
  lineGroup.scale.y = 1 + d * (1 + Math.sin(time * 18)) * 1.5;
  const lp = stage.toScreen(new THREE.Vector3(TRAY_W / 2, LINE_Y, 1));
  lineLabel.style.left = `${lp.x + 8}px`; lineLabel.style.top = `${lp.y}px`;
  lineLabel.classList.toggle('danger', d > 0);
  lineLabel.style.display = shell.modalOpen ? 'none' : '';
  stage.render();
});
