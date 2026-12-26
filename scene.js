// 3D sahne: dev ağacın içindeki büyücü kulesi, taşlar, büyü savaşları ve kamera.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';

const canvas = document.getElementById('view');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#0d1a14');
const camera = new THREE.PerspectiveCamera(36, 1, 0.3, 200);
const time = { value: 0 };

function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.02, envMapIntensity: 0.6, ...o });
const lit = (color, power = 1.2) => std(color, { emissive: color, emissiveIntensity: power });
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // her cihazda aynı dekor
function merge(list) { // aynı malzemeli parçaları tek çizime indirir
  const pos = [], nor = [], idx = [];
  for (const g of list) {
    const base = pos.length / 3, p = g.attributes.position;
    for (const v of p.array) pos.push(v);
    for (const v of g.attributes.normal.array) nor.push(v);
    if (g.index) for (const i of g.index.array) idx.push(i + base); else for (let i = 0; i < p.count; i++) idx.push(i + base);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setIndex(idx);
  return out;
}
const lathe = (...p) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0], q[1])), 24);
const ball = (r, x = 0, y = 0, z = 0) => new THREE.SphereGeometry(r, 16, 12).translate(x, y, z);
const hoop = (r, t, y) => new THREE.TorusGeometry(r, t, 8, 28).rotateX(Math.PI / 2).translate(0, y, 0);
function horn(points, radii, seg = 20, sides = 9) { // kalınlığı değişen tüp
  const curve = new THREE.CatmullRomCurve3(points), g = new THREE.TubeGeometry(curve, seg, 1, sides), a = g.attributes.position, c = V(), v = V();
  for (let i = 0; i <= seg; i++) {
    const k = i / seg * (radii.length - 1), j = Math.min(Math.floor(k), radii.length - 2), r = radii[j] + (radii[j + 1] - radii[j]) * (k - j);
    curve.getPointAt(i / seg, c);
    for (let s = 0; s <= sides; s++) { const n = i * (sides + 1) + s; v.fromBufferAttribute(a, n).sub(c).multiplyScalar(r).add(c); a.setXYZ(n, v.x, v.y, v.z); }
  }
  g.computeVertexNormals(); return g;
}

// ---- Kule: oyulmuş dev ağaç ----
const backdrop = new THREE.Group(); // Bakan oyuncuyla birlikte döner, pencere hep karşıda kalır.
scene.add(backdrop);
const add = (geo, mat, o = {}) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = !!o.shadow; if (o.at) m.position.set(...o.at); (o.to || backdrop).add(m); return m; };
{
  const bark = paint(1024, 512, (g, w, h) => {
    g.fillStyle = '#4b3527'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = rnd() * w, b = rnd(); g.strokeStyle = b < 0.55 ? 'rgba(24,17,14,.5)' : 'rgba(150,108,70,.28)'; g.lineWidth = 2 + rnd() * 9;
      g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + rnd() * 50 - 25, h * 0.3, x + rnd() * 50 - 25, h * 0.6, x, h); g.stroke();
    }
  });
  bark.wrapS = THREE.RepeatWrapping; bark.repeat.set(3, 1);
  add(new THREE.CylinderGeometry(34, 38, 60, 48, 1, true), std('#fff', { map: bark, side: THREE.BackSide, roughness: 1 }), { at: [0, 26, 0] });
  const moss = paint(1024, 1024, (g, w) => {
    g.fillStyle = '#22382a'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 2600; i++) { g.fillStyle = ['rgba(74,112,62,.35)', 'rgba(20,34,26,.45)', 'rgba(120,150,74,.18)'][i % 3]; g.beginPath(); g.arc(rnd() * w, rnd() * w, 3 + rnd() * 16, 0, 7); g.fill(); }
  });
  add(new THREE.CircleGeometry(38, 48).rotateX(-Math.PI / 2), std('#fff', { map: moss, roughness: 1 }), { at: [0, -1.7, 0], shadow: true });
  // Budak penceresi: dışarıda gece ormanı
  const wood = paint(512, 512, (g, w) => {
    const k = g.createLinearGradient(0, 0, 0, w); k.addColorStop(0, '#1c5a63'); k.addColorStop(0.7, '#8fc7a2'); k.addColorStop(1, '#e7e2a4'); g.fillStyle = k; g.fillRect(0, 0, w, w);
    g.fillStyle = '#f3f1cf'; for (let i = 0; i < 50; i++) g.fillRect(rnd() * w, rnd() * w * 0.5, 2, 2);
    [['#4f957f', 13, 20], ['#2c6656', 9, 32], ['#143a33', 6, 50]].forEach(([c, n, t]) => { g.fillStyle = c; for (let i = 0; i < n; i++) { const x = (i + rnd()) * w / n; g.beginPath(); g.moveTo(x - t * 0.2, 0); g.lineTo(x + t * 0.3, 0); g.quadraticCurveTo(x + t * 0.3, w * 0.8, x + t, w); g.lineTo(x - t, w); g.quadraticCurveTo(x - t * 0.2, w * 0.8, x - t * 0.2, 0); g.fill(); } });
  });
  add(new THREE.CircleGeometry(8.4, 40), new THREE.MeshBasicMaterial({ map: wood }), { at: [0, 8, -34.6] });
  const ring = []; for (let i = 0; i < 3; i++) ring.push(new THREE.TorusGeometry(8.6 + i * 0.9, 0.75 - i * 0.15, 8, 40).scale(1, 1 + i * 0.03, 1).translate(0, 8, -34.4 + i * 0.3));
  add(merge(ring), std('#75502f', { roughness: 0.9 }));
  // Kökler, raflar, kitaplar, şişeler, mantarlar
  const roots = [], shelf = [], books = [[], [], []], glass = [[], [], []], stems = [], caps = [[], []];
  for (let i = 0; i < 13; i++) { const a = i / 13 * 6.28 + 0.2, c = Math.sin(a), s = Math.cos(a); if (Math.abs(a - Math.PI) > 0.5) roots.push(horn([V(c * 36, 7, s * 36), V(c * 27, -0.6, s * 27), V(c * 19 + s * 3, -1.5, s * 19 - c * 3), V(c * 12, -1.9, s * 12)], [1.9, 1.2, 0.7, 0.1])); }
  for (const side of [-1, 1]) for (let row = 0; row < 3; row++) {
    const y = 3 + row * 4, turn = side * 0.62, put = g => g.translate(0, y, -33.4).rotateY(-turn);
    shelf.push(put(new THREE.BoxGeometry(10, 0.35, 2.4)));
    for (let i = 0; i < 9; i++) { const x = -4.3 + i * 1.08; if (rnd() < 0.6) { const h = 1.5 + rnd(); books[i % 3].push(put(new THREE.BoxGeometry(0.55 + rnd() * 0.35, h, 1.3).translate(x, h / 2 + 0.2, 0))); } else glass[(i + row) % 3].push(put(lathe([0, 0], [0.45, 0.05], [0.5, 0.45], [0.18, 0.9], [0.18, 1.3], [0, 1.3]).translate(x, 0.2, 0))); }
  }
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4, r = 8.6 + (i % 7) * 1.9 + rnd(), k = 0.45 + rnd() * 0.9, x = Math.cos(a) * r, z = Math.sin(a) * r;
    stems.push(lathe([0.2, 0], [0.13, 0.5], [0.16, 1]).scale(k, k, k).translate(x, -1.7, z));
    caps[i % 2].push(lathe([0.1, 0.85], [0.62, 0.8], [0.6, 0.98], [0.34, 1.3], [0, 1.4]).scale(k, k, k).translate(x, -1.7, z));
  }
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.35, r = 8.3 + (i % 3); books[i % 3].push(new THREE.BoxGeometry(1.2, 0.3, 0.9).rotateY(i * 1.3).translate(Math.cos(a) * r, -1.52, Math.sin(a) * r)); }
  add(merge(roots), std('#5e432e', { roughness: 0.95 }), { shadow: true }); add(merge(shelf), std('#8a5c34', { roughness: 0.8 }));
  ['#a33b3b', '#d6a548', '#6a7f4a'].forEach((c, i) => add(merge(books[i]), std(c, { roughness: 0.8 })));
  ['#ff8f4a', '#74dcc0', '#e06fa8'].forEach((c, i) => glass[i].length && add(merge(glass[i]), lit(c, 0.7)));
  add(merge(stems), std('#e9dfbf')); add(merge(caps[0]), lit('#46c7a0', 0.65)); add(merge(caps[1]), lit('#e98a4a', 0.6));
}
// Uçuşan sayfalar ve ateş böcekleri
const pages = [], flies = [];
{
  const page = paint(64, 80, g => { g.fillStyle = '#f4e8c8'; g.fillRect(0, 0, 64, 80); g.fillStyle = '#9b8256'; for (let i = 0; i < 8; i++) g.fillRect(8, 10 + i * 8, 30 + (i * 17) % 20, 2); });
  const mat = std('#fff', { map: page, side: THREE.DoubleSide }), geo = new THREE.PlaneGeometry(0.62, 0.8), dot = new THREE.SphereGeometry(0.07, 8, 6), glow = new THREE.MeshBasicMaterial({ color: '#ffe48a' });
  for (let i = 0; i < 11; i++) { const m = add(geo, mat); m.userData = { a: i * 0.9, r: 7.6 + (i % 4) * 1.6, h: 0.5 + (i % 5) * 1.4 }; pages.push(m); }
  for (let i = 0; i < 22; i++) { const m = add(dot, glow); m.userData = { a: i * 2.1, r: 6.8 + (i % 6) * 1.5, h: -0.8 + (i % 7) * 0.9 }; flies.push(m); }
}

// ---- Işık ----
scene.add(new THREE.HemisphereLight('#dcefd4', '#4b3a2a', 1.5));
const sun = new THREE.DirectionalLight('#ffe3b0', 2.7);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const flash = new THREE.PointLight('#fff', 0, 9, 1.6); scene.add(flash);
{
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20), new THREE.MeshBasicMaterial({ color: '#4a5c44', side: THREE.BackSide })));
  const m = new THREE.Mesh(new THREE.SphereGeometry(5), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe9c0').multiplyScalar(3) })); m.position.set(3, 14, 4); room.add(m);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(room, 0.03).texture;
}

// ---- Tahta: kesilmiş kütük ----
const at = (s, y = 0) => V((s & 7) - 3.5, y, 3.5 - (s >> 3));
{
  const rings = paint(1024, 1024, (g, w) => {
    g.fillStyle = '#b98650'; g.fillRect(0, 0, w, w);
    for (let r = 20; r < 740; r += 9) { g.strokeStyle = r % 4 ? 'rgba(92,54,28,.4)' : 'rgba(240,200,140,.3)'; g.lineWidth = 2 + rnd() * 3; g.beginPath(); for (let a = 0; a <= 64; a++) { const t = a / 64 * 6.2832, q = r + Math.sin(t * 5 + 1) * 5 + Math.sin(t * 3) * 6; g.lineTo(512 + Math.cos(t) * q, 512 + Math.sin(t) * q); } g.stroke(); }
  });
  add(new THREE.CylinderGeometry(6.75, 7.2, 1.7, 40), std('#5b3f2a', { roughness: 0.95, flatShading: true }), { at: [0, -0.88, 0], to: scene });
  add(new THREE.CircleGeometry(6.7, 48).rotateX(-Math.PI / 2), std('#fff', { map: rings, roughness: 0.7 }), { at: [0, -0.02, 0], to: scene, shadow: true });
  const top = paint(1024, 1024, g => {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const light = (x + y) % 2 === 0; g.fillStyle = light ? '#ecd9ab' : '#456b4b'; g.fillRect(x * 128, y * 128, 128, 128);
      g.strokeStyle = light ? 'rgba(150,105,55,.2)' : 'rgba(200,230,160,.13)'; g.lineWidth = 3;
      for (let i = 0; i < 5; i++) { const q = y * 128 + 14 + i * 25; g.beginPath(); g.moveTo(x * 128, q); g.bezierCurveTo(x * 128 + 40, q + rnd() * 16 - 8, x * 128 + 85, q + rnd() * 16 - 8, x * 128 + 128, q); g.stroke(); }
    }
  });
  add(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), std('#fff', { map: top }), { to: scene, shadow: true });
  const edge = []; for (const s of [-1, 1]) edge.push(new THREE.BoxGeometry(8.3, 0.12, 0.13).translate(0, 0, s * 4.08), new THREE.BoxGeometry(0.13, 0.12, 8.3).translate(s * 4.08, 0, 0));
  add(merge(edge), std('#5a3620'), { to: scene });
  for (let i = 0; i < 8; i++) for (const side of [0, 1]) for (const file of [0, 1]) {
    const tex = paint(64, 64, g => { g.fillStyle = '#3b2010'; g.font = '700 46px "Nunito Sans",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(file ? 'abcdefgh'[i] : i + 1, 32, 34); });
    const l = add(new THREE.PlaneGeometry(0.42, 0.42).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true }), { to: scene });
    if (file) l.position.set(i - 3.5, 0.02, side ? 4.45 : -4.45); else l.position.set(side ? 4.45 : -4.45, 0.02, 3.5 - i);
    if (file ? !side : side) l.rotation.y = Math.PI;
  }
}

// ---- Taşlar: Kor ve Ayaz büyücüleri. Hepsi +z yönüne bakar. ----
const teams = {
  w: { robe: std('#c93a25'), trim: std('#f2b441', { metalness: 0.35, roughness: 0.35 }), glow: lit('#ff8a2b', 1.5), face: std('#c98a5e'), soft: std('#4a1f1c') },
  b: { robe: std('#a9dcf0'), trim: std('#2b5fae', { roughness: 0.4 }), glow: lit('#7ff4ff', 1.2), face: std('#e3bd9c'), soft: std('#f4fbff') },
};
const robe = (h, r = 0.3) => lathe([r + 0.03, 0.12], [r, 0.2], [r * 0.72, h * 0.55], [r * 0.6, h * 0.85], [r * 0.32, h], [0, h]);
const head = y => [['face', ball(0.135, 0, y, 0)], ['face', ball(0.035, 0, y - 0.01, 0.14)], ['soft', ball(0.022, 0.055, y + 0.03, 0.118)], ['soft', ball(0.022, -0.055, y + 0.03, 0.118)]];
const base = [['trim', lathe([0, 0], [0.36, 0], [0.38, 0.05], [0.34, 0.12], [0, 0.13])], ['glow', hoop(0.35, 0.03, 0.12)]];
const curlHorn = s => horn([V(s * 0.08, 1.1, 0.12), V(s * 0.24, 1.2, 0.02), V(s * 0.34, 1.06, -0.1), V(s * 0.33, 0.88, 0.0), V(s * 0.31, 0.9, 0.16), V(s * 0.36, 1.0, 0.2)], [0.08, 0.085, 0.07, 0.055, 0.035, 0.008], 30, 9);
// Her tür: gövde parçaları, asa tutan kol (omuzdan döner), omuz yüksekliği
const KIT = {
  p: { body: [['robe', robe(0.6, 0.26)], ...head(0.7), ['robe', lathe([0.16, 0.7], [0.165, 0.78], [0.11, 0.88], [0, 1.0]).rotateX(-0.16).translate(0, 0, 0.09)], ['trim', hoop(0.15, 0.03, 0.6)]], arm: [['robe', horn([V(0, 0, 0), V(0.05, -0.1, 0.12), V(0.02, -0.08, 0.22)], [0.06, 0.07, 0.06], 8)], ['soft', horn([V(0.02, -0.12, 0.23), V(0.02, 0.22, 0.27)], [0.018, 0.012], 3, 6)], ['glow', ball(0.035, 0.02, 0.24, 0.27)]], y: 0.5, x: 0.15 },
  b: { body: [['robe', robe(0.85)], ...head(0.97), ['robe', lathe([0.18, 0.93], [0.185, 1.03], [0.12, 1.15], [0, 1.19]).translate(0, 0, -0.035)], ['trim', hoop(0.2, 0.035, 0.45)], ['glow', ball(0.19, 0, 0.62, -0.27)], ['trim', lathe([0.06, 0.78], [0.06, 0.94], [0.085, 0.96], [0, 0.97]).translate(0, 0, -0.27)]], arm: [['robe', horn([V(0, 0, 0), V(0.07, -0.13, 0.14), V(0.03, -0.1, 0.26)], [0.07, 0.08, 0.07], 8)], ['glow', ball(0.09, 0.03, -0.02, 0.3)], ['trim', lathe([0.03, 0.06], [0.03, 0.15], [0, 0.15]).translate(0.03, -0.02, 0.3)]], y: 0.75, x: 0.17 },
  q: { body: [['robe', robe(1.0, 0.33)], ...head(1.12), ['soft', horn([V(0.1, 1.15, -0.06), V(0.13, 0.95, -0.12), V(0.1, 0.72, -0.17)], [0.08, 0.09, 0.02], 10)], ['soft', horn([V(-0.1, 1.15, -0.06), V(-0.13, 0.95, -0.12), V(-0.1, 0.72, -0.17)], [0.08, 0.09, 0.02], 10)], ['trim', lathe([0, 1.21], [0.35, 1.18], [0.36, 1.21], [0.16, 1.25], [0, 1.25])], ['robe', horn([V(0, 1.22, 0), V(0, 1.42, -0.01), V(0.04, 1.58, -0.05), V(0.17, 1.62, -0.1)], [0.17, 0.12, 0.07, 0.01], 16, 14)], ['glow', hoop(0.165, 0.025, 1.27)], ['trim', hoop(0.2, 0.03, 0.62)]], arm: [['robe', horn([V(0, 0, 0), V(0.08, -0.12, 0.12), V(0.08, -0.08, 0.24)], [0.07, 0.08, 0.065], 8)], ['soft', horn([V(0.08, -0.65, 0.26), V(0.1, -0.1, 0.26), V(0.07, 0.42, 0.26)], [0.025, 0.028, 0.03], 8, 7)], ['glow', ball(0.09, 0.07, 0.5, 0.26)]], y: 0.88, x: 0.18 },
  k: { body: [['robe', robe(1.1, 0.34)], ...head(1.23), ['soft', lathe([0, 0], [0.05, 0.1], [0.125, 0.33], [0.1, 0.4], [0, 0.4]).scale(1, 1, 0.6).translate(0, 0.8, 0.13)], ['trim', hoop(0.24, 0.05, 1.0)], ['robe', lathe([0.17, 1.31], [0.13, 1.5], [0.06, 1.72], [0, 1.8])], ['trim', lathe([0.17, 1.3], [0.2, 1.3], [0.21, 1.41], [0.18, 1.41])], ...[0, 1, 2, 3, 4].map(i => ['trim', new THREE.ConeGeometry(0.055, 0.15, 6).translate(Math.sin(i * 1.257) * 0.195, 1.47, Math.cos(i * 1.257) * 0.195)]), ['glow', new THREE.OctahedronGeometry(0.1).translate(0, 1.87, 0)]], arm: [['robe', horn([V(0, 0, 0), V(0.09, -0.14, 0.12), V(0.09, -0.08, 0.25)], [0.08, 0.09, 0.07], 8)], ['soft', horn([V(0.09, -0.75, 0.27), V(0.11, 0, 0.27), V(0.08, 0.5, 0.27)], [0.03, 0.035, 0.04], 8, 7)], ['trim', new THREE.TorusGeometry(0.1, 0.03, 8, 18, 4.6).translate(0.08, 0.62, 0.27)], ['glow', ball(0.055, 0.08, 0.62, 0.27)]], y: 0.98, x: 0.2 },
  n: { body: [['soft', ball(0.3).scale(0.85, 0.9, 1.05).translate(0, 0.56, -0.04)], ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, c]) => ['trim', horn([V(a * 0.15, 0.45, c * 0.17), V(a * 0.16, 0.12, c * 0.18)], [0.08, 0.06], 4, 8)]), ['soft', horn([V(0, 0.62, 0.12), V(0, 0.88, 0.17), V(0, 1.03, 0.14)], [0.2, 0.15, 0.14], 10, 12)], ['robe', horn([V(0, 1.08, 0.06), V(0, 1.02, 0.24), V(0, 0.9, 0.38)], [0.13, 0.12, 0.065], 10, 12)], ['robe', ball(0.066, 0, 0.9, 0.38)], ['trim', curlHorn(1)], ['trim', curlHorn(-1)], ['glow', ball(0.032, 0.1, 1.06, 0.2)], ['glow', ball(0.032, -0.1, 1.06, 0.2)], ['robe', lathe([0.29, 0.5], [0.3, 0.62], [0.24, 0.76]).scale(0.9, 1, 0.6).translate(0, 0.02, -0.08)]] },
  r: { body: [['soft', lathe([0.29, 0.12], [0.23, 0.35], [0.22, 0.8], [0.3, 0.92], [0.3, 0.98], [0, 0.98])], ...[0, 1, 2, 3, 4].map(i => ['trim', horn([V(Math.sin(i * 1.257) * 0.2, 0.42, Math.cos(i * 1.257) * 0.2), V(Math.sin(i * 1.257) * 0.27, 0.22, Math.cos(i * 1.257) * 0.27), V(Math.sin(i * 1.257 + 0.2) * 0.39, 0.09, Math.cos(i * 1.257 + 0.2) * 0.39)], [0.03, 0.07, 0.03], 8, 7)]), ['robe', horn([V(0, 0.96, 0), V(0.02, 1.2, 0), V(0.12, 1.45, -0.03)], [0.35, 0.18, 0.01], 14, 16)], ['trim', hoop(0.34, 0.035, 0.97)], ...[0, 1, 2, 3].map(i => ['glow', ball(0.06, 0, 0, 0).scale(1, 1.5, 0.5).translate(0, 0.62, 0.215).rotateY(i * 1.571)]), ['glow', ball(0.045, 0.12, 1.47, -0.03)]] },
};
const pack = list => { const by = {}; for (const [m, g] of list) (by[m] = by[m] || []).push(g); return Object.entries(by).map(([m, g]) => [m, merge(g)]); };
for (const k of Object.values(KIT)) { k.body = pack([...base, ...k.body]); if (k.arm) k.arm = pack(k.arm); }

const TALL = 0.92; // uzun taşlar arkadaki kareleri örtmesin
const men = Array(64).fill(null);
const home = side => (side === 'w' ? Math.PI : 0) + 0.22;
function build(p) {
  const side = p < 'a' ? 'w' : 'b', kit = KIT[p.toLowerCase()], g = new THREE.Group();
  const fill = (parts, to) => { for (const [mat, geo] of parts) { const m = new THREE.Mesh(geo, teams[side][mat]); m.castShadow = m.receiveShadow = true; to.add(m); } };
  fill(kit.body, g);
  if (kit.arm) { const a = new THREE.Group(); a.position.set(-kit.x, kit.y, 0); fill(kit.arm, a); g.add(a); g.userData.arm = a; }
  g.rotation.y = home(side); g.scale.set(1.06, TALL, 1.06); g.userData.p = p; scene.add(g); return g;
}
function put(p, s) { const g = build(p); g.position.copy(at(s)); men[s] = g; return g; }
const extras = new Set(); // büyü topları ve kırıklar
export function setBoard(b) {
  tweens.length = 0; queue.length = 0; busy = false; cam.focus = null; shake = 0; flash.intensity = 0;
  extras.forEach(o => scene.remove(o)); extras.clear();
  scene.children.filter(o => o.userData.p).forEach(o => scene.remove(o));
  for (let s = 0; s < 64; s++) { men[s] = null; if (b[s] !== '.') put(b[s], s); }
  wake();
}

// ---- Parçacıklar ----
const N = 420, dots = { pos: new Float32Array(N * 3), col: new Float32Array(N * 3), v: new Float32Array(N * 3), life: new Float32Array(N), base: new Float32Array(N * 3), next: 0, live: 0 };
const dotGeo = new THREE.BufferGeometry();
dotGeo.setAttribute('position', new THREE.BufferAttribute(dots.pos, 3)); dotGeo.setAttribute('color', new THREE.BufferAttribute(dots.col, 3));
const dotTex = paint(64, 64, g => { const k = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, '#fff'); k.addColorStop(0.35, 'rgba(255,255,255,.7)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); });
const cloud = new THREE.Points(dotGeo, new THREE.PointsMaterial({ size: 0.2, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
cloud.frustumCulled = false; scene.add(cloud);
function spark(x, y, z, vx, vy, vz, color, life) {
  const i = dots.next = (dots.next + 1) % N;
  dots.pos.set([x, y, z], i * 3); dots.v.set([vx, vy, vz], i * 3); dots.base.set([color.r, color.g, color.b], i * 3); dots.life[i] = life;
}
const HUE = { w: new THREE.Color('#ff7a22'), b: new THREE.Color('#6fdcff') }, ASH = new THREE.Color('#8a6a55');
function burst(pos, side, n = 110) {
  if (calm) return;
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = 0.1 + Math.random() * 0.25, s = 0.6 + Math.random() * 1.5; spark(pos.x + Math.cos(a) * r, Math.random() * 1.1, pos.z + Math.sin(a) * r, Math.cos(a + 1) * s, 1.5 + Math.random() * 2.6, Math.sin(a + 1) * s, HUE[side], 0.7 + Math.random() * 0.7); }
}

// ---- İşaretler ----
const marks = new THREE.Group(); scene.add(marks);
const flat = (geo, color, opacity) => [geo.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false })];
const MARK = {
  last: flat(new THREE.PlaneGeometry(0.98, 0.98), '#ffc46b', 0.42), pick: flat(new THREE.PlaneGeometry(0.98, 0.98), '#ffffff', 0.55),
  move: flat(new THREE.CircleGeometry(0.17, 28), '#ffe14d', 0.95), take: flat(new THREE.RingGeometry(0.39, 0.48, 36), '#ff3d2e', 1), check: flat(new THREE.CircleGeometry(0.5, 32), '#ff2f2f', 0.7),
};
MARK.move[1].depthTest = MARK.take[1].depthTest = false; // hedefler öndeki taşların arkasında kaybolmasın
export function setMarks(list) {
  marks.clear();
  list.forEach(([kind, s], i) => { const m = new THREE.Mesh(...MARK[kind]); m.position.copy(at(s, 0.008 + i * 0.0005)); m.renderOrder = kind === 'move' || kind === 'take' ? 5 : 1; marks.add(m); });
  wake();
}

// ---- Hareket ve büyü savaşı ----
const tweens = [], queue = [];
let busy = false, shake = 0, onFx = () => {};
export const effects = fn => { onFx = fn; };
const run = (ms, step = () => {}) => new Promise(done => { tweens.push({ t: 0, ms: calm ? 1 : ms, step, done }); wake(); });
const ease = u => u * u * (3 - 2 * u);
const heading = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
async function turn(g, to) { const from = g.rotation.y, d = ((to - from) % TAU + TAU * 1.5) % TAU - Math.PI; if (Math.abs(d) > 0.05) await run(170, u => { g.rotation.y = from + d * ease(u); }); }
async function walk(g, to, leap) { // sağa sola salınan adımlar; koç sıçrar
  const from = g.position.clone(), len = from.distanceTo(to); if (len < 0.01) return;
  const steps = Math.max(1, Math.round(len * 1.6)); let last = -1;
  await run(leap ? 520 : 200 + len * 190, u => {
    const e = leap ? ease(u) : u, w = u * steps; g.position.lerpVectors(from, to, e);
    g.position.y = leap ? Math.sin(u * Math.PI) * 1.5 : Math.abs(Math.sin(w * Math.PI)) * 0.13;
    g.rotation.z = leap || u === 1 ? 0 : Math.sin(w * Math.PI) * 0.11 * (Math.floor(w) % 2 ? 1 : -1);
    if (!leap && Math.floor(w) !== last && u < 1) { last = Math.floor(w); onFx('step'); }
  });
  g.position.copy(to); g.rotation.z = 0; if (leap) { onFx('land'); shake = 0.08; }
}
// Türe göre büyü: kaç top, ne kadar yay çizer, ne kadar büyük
const SPELL = { p: [1, 0.15, 0.11], b: [1, 1.3, 0.17], r: [1, 1.9, 0.26], q: [3, 0.5, 0.14], k: [2, 0.25, 0.2] };
const orbGeo = new THREE.IcosahedronGeometry(1, 1), shardGeo = new THREE.TetrahedronGeometry(0.16);
const orbMat = { w: new THREE.MeshBasicMaterial({ color: '#ffb347', toneMapped: false }), b: new THREE.MeshBasicMaterial({ color: '#c4fbff', toneMapped: false }) };
const doomed = { w: std('#2a1510', { emissive: '#ff4a12', emissiveIntensity: 1.2, roughness: 1 }), b: std('#d4f6ff', { emissive: '#3aa6d8', emissiveIntensity: 0.45, roughness: 0.08, transparent: true, opacity: 0.86 }) };
const orb = (side, size) => { const o = new THREE.Mesh(orbGeo, orbMat[side]); o.scale.setScalar(size); scene.add(o); extras.add(o); return o; };
const drop = o => { scene.remove(o); extras.delete(o); };
async function cast(g, side, kind, target) {
  const [count, arc, size] = SPELL[kind], dir = target.clone().sub(g.position).setY(0).normalize(), arm = g.userData.arm;
  const tip = g.position.clone().addScaledVector(dir, 0.4).setY(kind === 'r' ? 1.5 : KIT[kind].y * TALL + 0.65);
  onFx('charge', side);
  const ball0 = orb(side, 0.01);
  await run(430, u => {
    if (arm) arm.rotation.x = -0.75 * ease(u); g.rotation.x = -0.12 * u; ball0.position.copy(tip); ball0.scale.setScalar(size * u); ball0.rotation.y += 0.3;
    flash.color.copy(HUE[side]); flash.position.copy(tip); flash.intensity = 9 * u;
    if (!calm) { const a = Math.random() * TAU; spark(tip.x + Math.cos(a) * 0.5, tip.y + Math.sin(a) * 0.5, tip.z, -Math.cos(a) * 1.4, -Math.sin(a) * 1.4 + 0.8, 0, HUE[side], 0.32); }
  });
  drop(ball0);
  const hit = target.clone().setY(0.65), across = V(-dir.z, 0, dir.x);
  for (let i = 0; i < count; i++) {
    const o = orb(side, size), bend = count > 1 ? (i - (count - 1) / 2) * 1.1 : 0; onFx('cast', side);
    await run(210 + tip.distanceTo(hit) * 38 + arc * 90, u => {
      if (arm) arm.rotation.x = -0.75 + 1.1 * Math.min(1, u * 2); g.rotation.x = 0.1 * (1 - u);
      o.position.lerpVectors(tip, hit, u).addScaledVector(across, Math.sin(u * Math.PI) * bend); o.position.y += Math.sin(u * Math.PI) * arc; o.rotation.x += 0.4;
      flash.position.copy(o.position); flash.intensity = 11;
      if (!calm) for (let k = 0; k < 2; k++) spark(o.position.x, o.position.y, o.position.z, Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5, HUE[side], 0.45);
    });
    drop(o); if (i < count - 1) { shake = 0.08; burst(hit, side, 22); }
  }
  if (arm) arm.rotation.x = 0; g.rotation.x = 0;
}
async function perish(v, side) { // side: saldıran. Kor küle çevirir, Ayaz dondurup parçalar.
  const pos = v.position.clone(); v.traverse(o => { if (o.isMesh) o.material = doomed[side]; });
  shake = 0.2; flash.color.copy(HUE[side]); flash.position.copy(pos).setY(1.2); burst(pos, side, 60);
  if (side === 'w') {
    onFx('burn');
    await run(620, u => {
      v.scale.set(1.06 * (1 - u * 0.55), TALL * (1 - u) + 0.01, 1.06 * (1 - u * 0.55)); v.position.x = pos.x + Math.sin(u * 60) * 0.025 * (1 - u); flash.intensity = 26 * (1 - u);
      if (!calm) for (let k = 0; k < 3; k++) { const a = Math.random() * TAU, r = Math.random() * 0.3; spark(pos.x + Math.cos(a) * r, Math.random() * (1.2 - u), pos.z + Math.sin(a) * r, Math.cos(a) * 0.4, 1.8 + Math.random() * 1.8, Math.sin(a) * 0.4, k ? HUE.w : ASH, 0.7); }
    });
    scene.remove(v);
  } else {
    onFx('freeze');
    await run(380, u => { v.position.x = pos.x + Math.sin(u * 70) * 0.03 * u; flash.intensity = 8; });
    scene.remove(v); onFx('shatter'); shake = 0.24; burst(pos, side, 60);
    const bits = calm ? [] : Array.from({ length: 24 }, () => { const m = new THREE.Mesh(shardGeo, doomed.b), a = Math.random() * TAU; m.position.set(pos.x + Math.cos(a) * 0.2, 0.2 + Math.random(), pos.z + Math.sin(a) * 0.2); m.userData.v = V(Math.cos(a) * (1 + Math.random() * 2.4), 1 + Math.random() * 2.6, Math.sin(a) * (1 + Math.random() * 2.4)); m.scale.setScalar(0.5 + Math.random()); scene.add(m); extras.add(m); return m; });
    let was = 0;
    await run(650, u => {
      const dt = (u - was) * 0.65; was = u; flash.intensity = 22 * (1 - u) ** 2;
      for (const m of bits) { m.userData.v.y -= 9 * dt; m.position.addScaledVector(m.userData.v, dt); if (m.position.y < 0.08) { m.position.y = 0.08; m.userData.v.y *= -0.35; } m.rotation.x += 0.2; m.rotation.z += 0.15; if (u > 0.6) m.scale.multiplyScalar(0.86); }
    });
    bits.forEach(drop);
  }
  flash.intensity = 0;
}
async function perform({ m, before, after, done }) {
  const g = men[m.f], side = before.t, end = at(m.t), kind = g.userData.p.toLowerCase(), leap = kind === 'n';
  const victimAt = m.ep ? m.t + (side === 'w' ? -8 : 8) : m.t, victim = men[victimAt];
  men[m.f] = null; men[victimAt] = null; men[m.t] = g;
  let escort = null;
  if (m.castle) {
    const right = m.t > m.f, rf = right ? m.f + 3 : m.f - 4, rt = right ? m.f + 1 : m.f - 1, r = men[rf], a = at(rf), b = at(rt);
    men[rf] = null; men[rt] = r;
    escort = run(800, u => { r.position.lerpVectors(a, b, ease(u)); r.position.y = Math.sin(u * Math.PI) * 2; });
  }
  if (victim) {
    const foe = at(victimAt), start = g.position.clone(), gap = start.distanceTo(foe), dir = foe.clone().sub(start).normalize();
    cam.focus = { mid: start.clone().lerp(foe, 0.7).setY(0.6) };
    await Promise.all([turn(g, heading(start, foe)), turn(victim, heading(foe, start))]);
    if (leap) { // koç gerilir ve toslar
      onFx('charge', side);
      await run(320, u => { g.position.copy(start).addScaledVector(dir, -0.22 * ease(u)); g.rotation.x = 0.28 * u; });
      const from = g.position.clone(), to = foe.clone().addScaledVector(dir, -0.55); onFx('cast', side);
      await run(300, u => { g.position.lerpVectors(from, to, u * u); g.position.y = Math.sin(u * Math.PI) * 0.7; if (!calm) spark(g.position.x, g.position.y + 0.5, g.position.z, 0, 0.5, 0, HUE[side], 0.5); });
      g.rotation.x = 0;
    } else {
      if (gap > 1.9) await walk(g, foe.clone().addScaledVector(dir, -1.5));
      await cast(g, side, kind, foe);
    }
    await perish(victim, side);
  }
  await turn(g, heading(g.position, end) || g.rotation.y);
  await walk(g, end, leap && !victim);
  if (escort) await escort;
  if (m.p) { scene.remove(g); put(after.b[m.t], m.t); burst(end, side, 90); onFx('rise'); await run(250); }
  else await turn(g, home(side));
  cam.focus = null; done && done();
}
async function pump() { if (busy) return; busy = true; const epoch = queue; while (epoch.length) await perform(epoch.shift()); busy = false; }
export function animate(m, before, after, done) { queue.push({ m, before, after, done }); pump(); }
export const isBusy = () => busy;
export function finale(side) { for (const g of men) if (g && (g.userData.p < 'a' ? 'w' : 'b') === side) burst(g.position, side, 26); shake = 0.15; wake(); }

// ---- Kamera ----
const cam = { side: 0, theta: 0, turn: 0, pitch: 0.95, zoom: 1, look: 0, menu: true, focus: null }, eye = { theta: 0.5, pitch: 0.5, dist: 26, y: 0, x: 0, z: 0 };
let W = 1, H = 1;
export function resize() {
  W = innerWidth; H = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(W, H, false);
  camera.aspect = W / H; camera.updateProjectionMatrix();
  if (cam.look !== 2) cam.pitch = defaultPitch();
  wake();
}
// look: 0 genel, 1 taş gözü, 2 üstten
const defaultPitch = () => cam.look === 2 ? 1.565 : cam.look === 1 ? 0.27 : (W < H * 0.8 ? 0.98 : 0.92);
export function view(o) {
  Object.assign(cam, o);
  if ('side' in o || 'menu' in o || 'look' in o) { cam.turn = 0; cam.zoom = 1; cam.pitch = defaultPitch(); }
  wake();
}
const probe = V();
function aim(theta, pitch, dist, y, x = 0, z = 0) {
  camera.position.set(x + Math.sin(theta) * Math.cos(pitch) * dist, y + Math.sin(pitch) * dist, z + Math.cos(theta) * Math.cos(pitch) * dist);
  camera.up.set(-Math.sin(theta) * Math.sin(pitch), Math.cos(pitch), -Math.cos(theta) * Math.sin(pitch));
  camera.lookAt(x, y, z); camera.updateMatrixWorld();
}
function fit(pitch) { // tahtanın tamamı ve taş tepeleri çubukların arasına sığsın
  let lo = 8, hi = 60;
  const mx = 0.97, my = 1 - 2 * 74 / H;
  for (let i = 0; i < 14; i++) {
    const d = (lo + hi) / 2; aim(0, pitch, d, 0);
    let ok = true;
    for (const x of [-4.75, 4.75]) for (const [z, y] of [[4.8, 0], [-4.8, 0], [-3.6, 1.6]]) { probe.set(x, y, z).project(camera); if (Math.abs(probe.x) > mx || Math.abs(probe.y) > my) ok = false; }
    ok ? hi = d : lo = d;
  }
  return hi;
}
const TAU = Math.PI * 2;
function moveCamera(dt) {
  let theta, pitch, dist, y, x = 0, z = 0;
  if (cam.menu) { theta = Math.sin(time.value * 0.12) * 0.35; pitch = 0.2; dist = W < H ? 25 : 18; y = W < H ? 2.2 : 1.5; }
  else { theta = cam.side * Math.PI + cam.turn; pitch = cam.pitch; y = 0;
    const tall = W < H;
    if (cam.look !== 1) dist = fit(pitch) * cam.zoom;
    else if (cam.focus) { ({ x, y, z } = cam.focus.mid); dist = tall ? 9.5 : 7; theta += 0.55; pitch = Math.max(pitch, 0.5); } // savaşı yakından izle
    else { const s = cam.side ? -1 : 1; z = s * (tall ? 0.4 : 1.2); y = 0.5; dist = (tall ? 15 : 9.5) * cam.zoom; }
  }
  const k = calm ? 1 : 1 - Math.exp(-dt * 5.5);
  let d = ((theta - eye.theta) % TAU + TAU * 1.5) % TAU - Math.PI;
  eye.theta += d * k; eye.pitch += (pitch - eye.pitch) * k; eye.dist += (dist - eye.dist) * k; eye.y += (y - eye.y) * k; eye.x += (x - eye.x) * k; eye.z += (z - eye.z) * k;
  backdrop.rotation.y = eye.theta - (cam.menu ? 0 : cam.turn) * 0.8;
  sun.position.set(-5, 12, -3).applyAxisAngle(V(0, 1, 0), cam.side * Math.PI);
  shake = calm || shake < 0.004 ? 0 : shake * Math.exp(-dt * 6);
  const jolt = () => (Math.random() - 0.5) * shake;
  aim(eye.theta, eye.pitch, eye.dist, eye.y + jolt(), eye.x + jolt(), eye.z + jolt());
  return Math.abs(d) + Math.abs(pitch - eye.pitch) + Math.abs(dist - eye.dist) > 0.01;
}

// ---- Dokunma ----
const ray = new THREE.Raycaster(), board = new THREE.Plane(V(0, 1, 0), 0);
function hits(x, y) {
  ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, 1 - y / H * 2), camera);
  const found = ray.intersectObjects(men.filter(Boolean), true)[0], p = ray.ray.intersectPlane(board, V());
  let owner = found && found.object;
  while (owner && !owner.userData.p) owner = owner.parent;
  const piece = owner ? men.indexOf(owner) : -1;
  const sq = p && Math.abs(p.x) < 4 && Math.abs(p.z) < 4 ? Math.floor(p.x + 4) + 8 * Math.floor(4 - p.z) : -1;
  const near = sq >= 0 && p.distanceTo(at(sq)) < 0.33;
  return { piece, square: sq, near };
}
let onTap = () => {};
export const tapped = fn => { onTap = fn; };
const touches = new Map();
let moved = false, pinch = 0;
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  if (!touches.size) moved = false;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); pinch = 0;
  if (touches.size > 1) moved = true;
});
canvas.addEventListener('pointermove', e => {
  const p = touches.get(e.pointerId); if (!p || cam.menu) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  if (!moved && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 9) return;
  moved = true; p.x = e.clientX; p.y = e.clientY;
  if (touches.size === 1) { cam.turn -= dx * 0.007; if (cam.look !== 2) cam.pitch = Math.min(1.5, Math.max(0.18, cam.pitch + dy * 0.005)); }
  else { const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom(pinch / d); pinch = d; }
  wake();
});
const zoom = k => { cam.zoom = Math.min(1.5, Math.max(0.55, cam.zoom * k)); wake(); };
canvas.addEventListener('pointerup', e => { const one = touches.size === 1; touches.delete(e.pointerId); pinch = 0; if (one && !moved && !cam.menu) onTap(hits(e.clientX, e.clientY)); });
canvas.addEventListener('pointercancel', e => { touches.delete(e.pointerId); pinch = 0; });
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault());
export function screenOf(s, y = 0) { const p = at(s, y).project(camera); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H]; }

// ---- Döngü: hareket yokken 30 kare/sn, pil dostu ----
let last = performance.now(), awake = 0;
function wake() { awake = performance.now() + 600; }
function frame(now) {
  requestAnimationFrame(frame);
  const active = now < awake || tweens.length || dots.live;
  if (now - last < (active ? 12 : 31)) return;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!calm) time.value += dt;
  for (const t of tweens.slice()) { t.t += dt * 1000; const u = Math.min(1, t.t / t.ms); t.step(u); if (u === 1) { const i = tweens.indexOf(t); if (i >= 0) { tweens.splice(i, 1); t.done && t.done(); } } }
  dots.live = 0;
  for (let i = 0; i < N; i++) {
    if (dots.life[i] <= 0) continue;
    dots.life[i] -= dt; dots.live++; const k = Math.max(0, Math.min(1, dots.life[i] * 2)), j = i * 3;
    dots.v[j + 1] -= dt * 4.5;
    for (let a = 0; a < 3; a++) { dots.pos[j + a] += dots.v[j + a] * dt; dots.col[j + a] = dots.base[j + a] * k; }
  }
  dotGeo.attributes.position.needsUpdate = dotGeo.attributes.color.needsUpdate = true;
  const t = time.value;
  for (const m of pages) { const { a, r, h } = m.userData, q = a + t * 0.09; m.position.set(Math.cos(q) * r, h + Math.sin(t * 0.7 + a * 3) * 0.5, Math.sin(q) * r); m.rotation.set(t * 0.5 + a, t * 0.35 + a * 2, Math.sin(t + a)); }
  for (const m of flies) { const { a, r, h } = m.userData; m.position.set(Math.cos(a + Math.sin(t * 0.2 + a) * 0.3) * r, h + Math.sin(t * 0.8 + a * 2) * 0.4, Math.sin(a + Math.sin(t * 0.2 + a) * 0.3) * r); m.scale.setScalar(0.6 + 0.6 * Math.abs(Math.sin(t * 1.3 + a))); }
  if (moveCamera(dt)) wake();
  renderer.render(scene, camera);
}
addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);
