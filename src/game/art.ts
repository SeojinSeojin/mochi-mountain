/** Mochi flavours, faces and icons. */
import * as THREE from 'three';

export const FLAVOR_INFO = [
  { name: 'Strawberry', color: '#f6a9bd', deep: '#d9708e', symbol: 'heart' },
  { name: 'Matcha', color: '#a9d38f', deep: '#6fa456', symbol: 'leaf' },
  { name: 'Yuzu', color: '#f7d77a', deep: '#d6a93a', symbol: 'star' },
  { name: 'Ube', color: '#c3a8e6', deep: '#8c6bbf', symbol: 'flower' },
] as const;

const PATHS: Record<string, string> = {
  heart: 'M50 84C20 62 12 46 18 32c6-14 26-16 32 0 6-16 26-14 32 0 6 14-2 30-32 52z',
  leaf: 'M20 80C20 40 45 18 84 16c-2 40-24 64-64 64zM20 80L60 40',
  star: 'M50 10l11 26 28 2-21 18 7 28-25-15-25 15 7-28-21-18 28-2z',
  flower: 'M50 30a14 14 0 1 1 0.1 0zM70 44a14 14 0 1 1 0.1 0zM62 70a14 14 0 1 1 0.1 0zM38 70a14 14 0 1 1 0.1 0zM30 44a14 14 0 1 1 0.1 0z',
};

export function flavorSvg(f: number, size = 28): string {
  const p = FLAVOR_INFO[f];
  const sym = p.symbol === 'flower'
    ? '<g fill="#fff"><circle cx="50" cy="30" r="14"/><circle cx="70" cy="45" r="14"/><circle cx="62" cy="70" r="14"/><circle cx="38" cy="70" r="14"/><circle cx="30" cy="45" r="14"/><circle cx="50" cy="52" r="10" fill="' + p.deep + '"/></g>'
    : `<path d="${PATHS[p.symbol]}" fill="#fff" stroke="#fff" stroke-width="${p.symbol === 'leaf' ? 4 : 0}" stroke-linejoin="round"/>`;
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-label="${p.name} mochi"><circle cx="50" cy="52" r="44" fill="${p.color}" stroke="${p.deep}" stroke-width="5"/><g transform="translate(50 50) scale(0.55) translate(-50 -50)">${sym}</g></svg>`;
}

const faceCache = new Map<number, THREE.CanvasTexture>();
/** Face + flavour symbol, drawn on a transparent canvas shown on the front of the mochi. */
export function faceTexture(f: number): THREE.CanvasTexture {
  let t = faceCache.get(f);
  if (t) return t;
  const p = FLAVOR_INFO[f];
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d')!;
  // symbol on the forehead
  g.save();
  g.translate(128, 78); g.scale(0.9, 0.9); g.translate(-50, -50);
  g.fillStyle = '#fffaf3'; g.strokeStyle = '#fffaf3';
  if (p.symbol === 'flower') {
    for (const [x, y] of [[50, 30], [70, 45], [62, 70], [38, 70], [30, 45]]) { g.beginPath(); g.arc(x, y, 14, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = p.deep; g.beginPath(); g.arc(50, 52, 10, 0, Math.PI * 2); g.fill();
  } else if (p.symbol === 'leaf') {
    g.fill(new Path2D('M20 80C20 40 45 18 84 16c-2 40-24 64-64 64z'));
    g.strokeStyle = p.deep; g.lineWidth = 5; g.stroke(new Path2D('M24 76L64 36'));
  } else g.fill(new Path2D(PATHS[p.symbol]));
  g.restore();
  // eyes
  g.fillStyle = '#4a3328';
  for (const x of [98, 158]) { g.beginPath(); g.ellipse(x, 150, 9, 11, 0, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#ffffff';
  for (const x of [101, 161]) { g.beginPath(); g.arc(x, 146, 3.5, 0, Math.PI * 2); g.fill(); }
  // mouth
  g.strokeStyle = '#4a3328'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.arc(120, 166, 8, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  g.beginPath(); g.arc(136, 166, 8, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  // blush
  g.fillStyle = 'rgba(240,110,130,0.45)';
  for (const x of [76, 180]) { g.beginPath(); g.ellipse(x, 172, 16, 9, 0, 0, Math.PI * 2); g.fill(); }
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  faceCache.set(f, t);
  return t;
}

const bodyGeo = new THREE.SphereGeometry(1, 32, 20);
const faceGeo = new THREE.CircleGeometry(0.92, 32);
const bodyMats = FLAVOR_INFO.map((p) => new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.75, emissive: new THREE.Color(p.color), emissiveIntensity: 0.12 }));
const dustMat = new THREE.MeshStandardMaterial({ color: '#fffaf2', roughness: 1, transparent: true, opacity: 0.35 });

/** A mochi of radius 1 (scale it to the collider radius). `inner` takes the squash. */
export function buildMochi(f: number): THREE.Group {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo, bodyMats[f]);
  body.scale.set(1, 0.97, 0.62);
  body.castShadow = true;
  const dust = new THREE.Mesh(bodyGeo, dustMat);
  dust.scale.set(0.7, 0.35, 0.45); dust.position.set(-0.15, 0.55, 0.12);
  const face = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: faceTexture(f), transparent: true, depthWrite: false }));
  face.position.z = 0.63;
  inner.add(body, dust, face);
  g.add(inner);
  g.userData.inner = inner;
  return g;
}
