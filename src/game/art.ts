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
/** Kawaii face + a small flavour mark near the top, drawn on a transparent canvas. */
export function faceTexture(f: number): THREE.CanvasTexture {
  let t = faceCache.get(f);
  if (t) return t;
  const p = FLAVOR_INFO[f];
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d')!;
  // flavour mark: a small white symbol on a deeper-coloured dot at the top
  g.fillStyle = p.deep;
  g.beginPath(); g.arc(128, 52, 30, 0, Math.PI * 2); g.fill();
  g.save();
  g.translate(128, 52); g.scale(0.46, 0.46); g.translate(-50, -50);
  g.fillStyle = '#fffaf3'; g.strokeStyle = '#fffaf3';
  if (p.symbol === 'flower') {
    for (const [x, y] of [[50, 30], [70, 45], [62, 70], [38, 70], [30, 45]]) { g.beginPath(); g.arc(x, y, 14, 0, Math.PI * 2); g.fill(); }
  } else if (p.symbol === 'leaf') {
    g.fill(new Path2D('M20 80C20 40 45 18 84 16c-2 40-24 64-64 64z'));
  } else g.fill(new Path2D(PATHS[p.symbol]));
  g.restore();
  // eyes: simple dark dots, wide apart and low
  g.fillStyle = '#5a3e36';
  for (const x of [88, 168]) { g.beginPath(); g.ellipse(x, 148, 10, 12, 0, 0, Math.PI * 2); g.fill(); }
  // tiny smile
  g.strokeStyle = '#5a3e36'; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.arc(128, 160, 12, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
  // blush
  g.fillStyle = 'rgba(244,120,140,0.42)';
  for (const x of [66, 190]) { g.beginPath(); g.ellipse(x, 172, 20, 11, 0, 0, Math.PI * 2); g.fill(); }
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  faceCache.set(f, t);
  return t;
}

const bodyGeo = new THREE.SphereGeometry(1, 40, 28);
const faceGeo = new THREE.CircleGeometry(0.95, 40);
const bodyMats = FLAVOR_INFO.map((p) => new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.95, metalness: 0, emissive: new THREE.Color(p.color), emissiveIntensity: 0.32 }));
const faceMat = new Map<number, THREE.MeshBasicMaterial>();

/** A mochi of radius 1 (scale it to the collider radius). `inner` takes the squash. */
export function buildMochi(f: number): THREE.Group {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo, bodyMats[f]);
  // daifuku: a soft dome, a little wider than tall, sitting low
  body.scale.set(1.02, 0.94, 0.6);
  body.castShadow = true;
  let fm = faceMat.get(f);
  if (!fm) { fm = new THREE.MeshBasicMaterial({ map: faceTexture(f), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); faceMat.set(f, fm); }
  const face = new THREE.Mesh(faceGeo, fm);
  face.position.z = 0.61;
  inner.add(body, face);
  g.add(inner);
  g.userData.inner = inner;
  return g;
}
