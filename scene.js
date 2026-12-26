// 3D sahne: dev ağacın içindeki savaş alanı, eklemli savaşçılar, dövüş ve kamera.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';

const canvas = document.getElementById('view');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#0a1418');
scene.fog = new THREE.Fog('#0e161b', 34, 95);
const camera = new THREE.PerspectiveCamera(36, 1, 0.3, 200);
const time = { value: 0 }, TAU = Math.PI * 2;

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
const ball = (r, x = 0, y = 0, z = 0) => new THREE.SphereGeometry(r, 12, 7).translate(x, y, z);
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

// ---- Savaş alanı: oyulmuş dev ağacın içi ----
const backdrop = new THREE.Group(); // Bakan oyuncuyla birlikte döner, pencere hep karşıda kalır.
scene.add(backdrop);
const add = (geo, mat, o = {}) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = !!o.shadow; m.castShadow = !!o.cast; if (o.at) m.position.set(...o.at); (o.to || backdrop).add(m); return m; };
const grain = (size, n, draw) => { const t = paint(size, size, g => { g.fillStyle = '#808080'; g.fillRect(0, 0, size, size); for (let i = 0; i < n; i++) draw(g, size); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; return t; };
const grey = (a = 0.35) => { const v = rnd() < 0.5 ? 0 : 255; return `rgba(${v},${v},${v},${rnd() * a})`; };
const flames = [];
{
  const bark = paint(1024, 1024, (g, w, h) => {
    g.fillStyle = '#33261d'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = rnd() * w, y = rnd() * h, l = 90 + rnd() * 380; g.strokeStyle = rnd() < 0.6 ? `rgba(9,7,6,${0.25 + rnd() * 0.5})` : `rgba(128,98,72,${0.08 + rnd() * 0.22})`; g.lineWidth = 1 + rnd() * 7;
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + rnd() * 26 - 13, y + l * 0.3, x + rnd() * 26 - 13, y + l * 0.7, x + rnd() * 16 - 8, y + l); g.stroke();
    }
  });
  bark.wrapS = bark.wrapT = THREE.RepeatWrapping; bark.repeat.set(5, 2);
  add(new THREE.CylinderGeometry(34, 38, 60, 48, 1, true), std('#d8cec4', { map: bark, bumpMap: bark, bumpScale: 1.6, emissive: '#c07038', emissiveMap: bark, emissiveIntensity: 0.5, side: THREE.BackSide, roughness: 1 }), { at: [0, 26, 0] });
  const soil = paint(1024, 1024, (g, w) => {
    g.fillStyle = '#26241d'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 9000; i++) { g.fillStyle = [`rgba(66,70,44,${rnd() * 0.4})`, `rgba(10,10,9,${rnd() * 0.5})`, `rgba(108,88,62,${rnd() * 0.3})`, `rgba(120,60,28,${rnd() * 0.25})`][i % 4]; g.beginPath(); g.ellipse(rnd() * w, rnd() * w, 1 + rnd() * 6, 1 + rnd() * 3, rnd() * 3, 0, 7); g.fill(); }
  });
  soil.wrapS = soil.wrapT = THREE.RepeatWrapping; soil.repeat.set(4, 4);
  add(new THREE.CircleGeometry(38, 48).rotateX(-Math.PI / 2), std('#a4a49c', { map: soil, bumpMap: soil, bumpScale: 0.8, roughness: 1 }), { at: [0, -1.7, 0], shadow: true });
  const wood = paint(1024, 1024, (g, w) => {
    const k = g.createLinearGradient(0, 0, 0, w); k.addColorStop(0, '#0a1b2c'); k.addColorStop(0.65, '#35566a'); k.addColorStop(1, '#8fa5a8'); g.fillStyle = k; g.fillRect(0, 0, w, w);
    const m = g.createRadialGradient(560, 560, 40, 560, 560, 330); m.addColorStop(0, 'rgba(235,238,225,.75)'); m.addColorStop(0.18, 'rgba(190,210,212,.3)'); m.addColorStop(1, 'rgba(160,190,200,0)'); g.fillStyle = m; g.fillRect(0, 0, w, w);
    g.fillStyle = '#e9e8d8'; g.beginPath(); g.arc(560, 560, 74, 0, 7); g.fill(); g.fillStyle = 'rgba(150,150,140,.35)'; [[540, 540, 20], [585, 585, 26], [575, 520, 12]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
    [[60, 'rgba(60,88,102,.75)', 9], [34, 'rgba(28,48,60,.9)', 17], [15, '#0a141b', 32]].forEach(([n, c, t]) => { g.strokeStyle = c; for (let i = 0; i < n; i++) { const x = rnd() * w; g.lineWidth = t * (0.5 + rnd()); g.beginPath(); g.moveTo(x, w); g.quadraticCurveTo(x + rnd() * 40 - 20, w / 2, x + rnd() * 60 - 30, 0); g.stroke(); for (let b = 0; b < 7; b++) { const y = rnd() * w * 0.7, d = rnd() < 0.5 ? -1 : 1; g.lineWidth = t * 0.16; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + d * 50, y - 20, x + d * (70 + rnd() * 80), y - 60 - rnd() * 60); g.stroke(); } } });
  });
  add(new THREE.CircleGeometry(8.4, 40), new THREE.MeshBasicMaterial({ map: wood, fog: false }), { at: [0, 8, -34.6] });
  const woodMat = std('#d9c4ae', { map: bark, bumpMap: bark, bumpScale: 1.4, emissive: '#b06a38', emissiveMap: bark, emissiveIntensity: 0.4, roughness: 1 });
  for (let i = 0; i < 4; i++) { const pts = []; for (let a = 0; a <= 20; a++) { const q = a / 20 * TAU, r = 8.7 + i * 0.8 + Math.sin(q * 3 + i * 2) * 0.45; pts.push(V(Math.cos(q) * r, 8 + Math.sin(q) * r, -34.2 + i * 0.35 + Math.sin(q * 5 + i) * 0.4)); } add(horn(pts, [0.7, 1.05, 0.6, 0.95, 0.7], 120, 9), woodMat); }
  for (let i = 0; i < 17; i++) { const a = i / 17 * TAU + 0.1, c = Math.sin(a), s = Math.cos(a); if (Math.abs(a - Math.PI) > 0.4) add(horn([V(c * 36, 9, s * 36), V(c * 28, 0.5, s * 28), V(c * 20 + s * (2 + rnd() * 3), -1.3, s * 20 - c * 3), V(c * 14 - s * 2, -1.5, s * 14 + c * 2), V(c * 9.5, -1.95, s * 9.5)], [1.8, 1.1, 0.65, 0.35, 0.05], 40, 9), woodMat, { shadow: true }); }
  // Ot kümeleri, saplanmış mızraklar ve yırtık sancaklar
  const blade = new THREE.ConeGeometry(0.035, 0.7, 3).translate(0, 0.35, 0), grass = new THREE.InstancedMesh(blade, std('#4d5638', { roughness: 1 }), 900), o = new THREE.Object3D();
  for (let i = 0; i < 900; i++) { const c = Math.floor(i / 9) * 2.4, r = 7.8 + (Math.floor(i / 9) % 11) * 1.4; o.position.set(Math.cos(c) * r + rnd() * 0.9, -1.72, Math.sin(c) * r + rnd() * 0.9); o.rotation.set(rnd() * 0.7 - 0.35, rnd() * 6, rnd() * 0.7 - 0.35); o.scale.setScalar(0.5 + rnd()); o.updateMatrix(); grass.setMatrixAt(i, o.matrix); }
  grass.receiveShadow = true; backdrop.add(grass);
  const iron = std('#57534f', { metalness: 0.8, roughness: 0.55 }), pole = std('#3a2a1f', { roughness: 0.9 });
  for (let i = 0; i < 12; i++) { const a = i * 0.55 + 0.3, r = 8.6 + (i % 3) * 1.6, g = new THREE.Group(); g.position.set(Math.cos(a) * r, -1.8, Math.sin(a) * r); g.rotation.set(rnd() * 0.5 - 0.25, rnd() * 6, rnd() * 0.5 - 0.25); backdrop.add(g);
    add(new THREE.CylinderGeometry(0.035, 0.035, 3, 6).translate(0, 1.5, 0), pole, { to: g, cast: true }); add(new THREE.ConeGeometry(0.08, 0.42, 4).translate(0, 3.2, 0), iron, { to: g, cast: true });
    if (i % 3 === 0) { const f = new THREE.PlaneGeometry(0.95, 1.5, 6, 8), p = f.attributes.position; for (let j = 0; j < p.count; j++) { const x = p.getX(j), y = p.getY(j); p.setZ(j, Math.sin(x * 5 + y * 2) * 0.1); if (y < -0.7) p.setY(j, y + rnd() * 0.5); } f.computeVertexNormals(); add(f.translate(0.5, 2.1, 0), std(i % 2 ? '#3a4f66' : '#5a2219', { roughness: 1, side: THREE.DoubleSide }), { to: g }); } }
  // Mangallar
  const tex = paint(64, 128, g => { const k = g.createRadialGradient(32, 90, 2, 32, 78, 46); k.addColorStop(0, 'rgba(255,236,170,1)'); k.addColorStop(0.35, 'rgba(255,140,40,.75)'); k.addColorStop(1, 'rgba(160,30,5,0)'); g.fillStyle = k; g.beginPath(); g.moveTo(32, 0); g.quadraticCurveTo(66, 74, 46, 118); g.quadraticCurveTo(32, 130, 18, 118); g.quadraticCurveTo(-2, 74, 32, 0); g.fill(); });
  for (const [x, z] of [[-9.6, -7.5], [9.6, -7.5], [-10.4, 5], [10.4, 5]]) {
    add(lathe([0.1, 0], [0.12, 1.5], [0.62, 1.8], [0.7, 2.15], [0.6, 2.15], [0.5, 1.95], [0, 1.9]), iron, { at: [x, -1.7, z], cast: true });
    for (let i = 0; i < 4; i++) { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); f.position.set(x + (i % 2 - 0.5) * 0.35, 1.05, z + (i > 1 ? 0.2 : -0.2)); f.center.set(0.5, 0.15); f.userData.p = 0; f.userData.k = i * 1.9 + x; backdrop.add(f); flames.push(f); }
  }
}
const mist = [], flies = [];
{
  const tex = paint(256, 256, g => { for (let i = 0; i < 26; i++) { const x = 60 + rnd() * 136, y = 60 + rnd() * 136, r = 24 + rnd() * 40, k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, 'rgba(165,180,190,.13)'); k.addColorStop(1, 'rgba(165,180,190,0)'); g.fillStyle = k; g.fillRect(0, 0, 256, 256); } });
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.6 }), geo = new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2);
  for (let i = 0; i < 14; i++) { const m = add(geo, mat); m.userData = { a: i * 0.47, r: 10.5 + (i % 4) * 2.6 }; m.position.y = -1.4 + i * 0.04; mist.push(m); }
  const dot = new THREE.SphereGeometry(0.014, 8, 6), hot = new THREE.MeshBasicMaterial({ color: '#ff9a45' }), cold = new THREE.MeshBasicMaterial({ color: '#dfeef8' });
  for (let i = 0; i < 70; i++) { const m = add(dot, i % 2 ? hot : cold); m.userData = { x: (i * 7.3) % 20 - 10, z: (i * 4.7) % 18 - 9, v: 0.25 + (i % 5) * 0.09, up: i % 2, k: i }; flies.push(m); }
}

// ---- Işık ----
scene.add(new THREE.HemisphereLight('#9fb6c8', '#4a3a2c', 1.25));
const sun = new THREE.DirectionalLight('#bdd2ea', 2.3);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const hearth = new THREE.SpotLight('#ffb066', 300, 26, 0.62, 0.8, 1.7); hearth.position.set(3.5, 10.5, 2); scene.add(hearth, hearth.target);
const flash = new THREE.PointLight('#fff', 0, 9, 1.6); scene.add(flash);
{ // zırhlarda yansıyacak ortam: karanlık salon, ateş ve ay ışığı şeritleri
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20), new THREE.MeshBasicMaterial({ color: '#1c242b', side: THREE.BackSide })));
  [[0, 12, -12, 9, 3, '#b9d4ee', 5], [14, 3, 4, 2.5, 7, '#ff9a4a', 7], [-14, 3, 4, 2.5, 7, '#ff9a4a', 5], [0, 17, 4, 7, 7, '#dfe8f0', 2.6]].forEach(([x, y, z, w, h, c, k]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); });
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(room, 0.02).texture;
}

// ---- Tahta: yıpranmış kütük ----
const at = (s, y = 0) => V((s & 7) - 3.5, y, 3.5 - (s >> 3));
{
  const rings = paint(1024, 1024, (g, w) => {
    g.fillStyle = '#54402f'; g.fillRect(0, 0, w, w);
    for (let r = 14; r < 740; r += 4 + rnd() * 5) { g.strokeStyle = rnd() < 0.6 ? `rgba(22,14,9,${0.2 + rnd() * 0.4})` : `rgba(160,124,88,${rnd() * 0.25})`; g.lineWidth = 1 + rnd() * 3; g.beginPath(); for (let a = 0; a <= 90; a++) { const t = a / 90 * TAU, q = r + Math.sin(t * 5 + 1) * 5 + Math.sin(t * 3) * 7 + Math.sin(t * 17) * 1.5; g.lineTo(512 + Math.cos(t) * q, 512 + Math.sin(t) * q); } g.stroke(); }
    for (let i = 0; i < 16; i++) { const a = rnd() * TAU; g.strokeStyle = 'rgba(8,5,4,.7)'; g.lineWidth = 2 + rnd() * 3; g.beginPath(); g.moveTo(512 + Math.cos(a) * 420, 512 + Math.sin(a) * 420); g.lineTo(512 + Math.cos(a + 0.03) * 520, 512 + Math.sin(a + 0.03) * 520); g.stroke(); }
  });
  add(new THREE.CylinderGeometry(6.75, 7.4, 1.7, 26, 3), std('#3a2b21', { roughness: 1, flatShading: true }), { at: [0, -0.88, 0], to: scene });
  add(new THREE.CircleGeometry(6.7, 48).rotateX(-Math.PI / 2), std('#c0b4aa', { map: rings, bumpMap: rings, bumpScale: 0.5, roughness: 0.85 }), { at: [0, -0.02, 0], to: scene, shadow: true });
  const top = paint(2048, 2048, g => {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const light = (x + y) % 2 === 0, k = rnd() * 14 - 7, base = light ? [152, 136, 112] : [62, 48, 39], X = x * 256, Y = y * 256; g.save(); g.beginPath(); g.rect(X, Y, 256, 256); g.clip();
      g.fillStyle = `rgb(${base.map(v => v + k | 0)})`; g.fillRect(X, Y, 256, 256);
      for (let i = 0; i < 70; i++) { const q = rnd() * 256, d = rnd() * 14 - 7; g.strokeStyle = rnd() < 0.7 ? `rgba(30,18,10,${rnd() * (light ? 0.2 : 0.4)})` : `rgba(235,210,170,${rnd() * 0.16})`; g.lineWidth = 0.6 + rnd() * 2.4; g.beginPath(); if ((x + y) % 2) { g.moveTo(X, Y + q); g.bezierCurveTo(X + 90, Y + q + d, X + 170, Y + q - d, X + 256, Y + q); } else { g.moveTo(X + q, Y); g.bezierCurveTo(X + q + d, Y + 90, X + q - d, Y + 170, X + q, Y + 256); } g.stroke(); }
      for (let i = 0; i < 4; i++) { const a = rnd() * TAU, u = X + rnd() * 256, v = Y + rnd() * 256, l = 20 + rnd() * 90; g.strokeStyle = 'rgba(15,9,6,.35)'; g.lineWidth = 1 + rnd() * 1.6; g.beginPath(); g.moveTo(u, v); g.lineTo(u + Math.cos(a) * l, v + Math.sin(a) * l); g.stroke(); }
      g.strokeStyle = 'rgba(10,6,4,.75)'; g.lineWidth = 5; g.strokeRect(X, Y, 256, 256); g.restore();
    }
  });
  add(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), std('#fff', { map: top, bumpMap: top, bumpScale: 0.22, roughness: 0.72 }), { to: scene, shadow: true });
  const edge = []; for (const s of [-1, 1]) edge.push(new THREE.BoxGeometry(8.36, 0.1, 0.12).translate(0, 0, s * 4.09), new THREE.BoxGeometry(0.12, 0.1, 8.36).translate(s * 4.09, 0, 0));
  add(merge(edge), std('#4c443d', { metalness: 0.8, roughness: 0.5 }), { to: scene });
  for (let i = 0; i < 8; i++) for (const side of [0, 1]) for (const file of [0, 1]) {
    const tex = paint(64, 64, g => { g.fillStyle = '#d8c3a0'; g.font = '700 46px "Nunito Sans",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(file ? 'abcdefgh'[i] : i + 1, 32, 34); });
    const l = add(new THREE.PlaneGeometry(0.4, 0.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true }), { to: scene });
    if (file) l.position.set(i - 3.5, 0.02, side ? 4.45 : -4.45); else l.position.set(side ? 4.45 : -4.45, 0.02, 3.5 - i);
    if (file ? !side : side) l.rotation.y = Math.PI;
  }
}

// ---- Savaşçılar: tek iskelet, üç malzeme. Hepsi +z yönüne bakar, boy 1 birim. ----
const scratch = grain(256, 900, (g, w) => { const a = rnd() * TAU, x = rnd() * w, y = rnd() * w, l = 4 + rnd() * 40; g.strokeStyle = grey(0.4); g.lineWidth = 0.5 + rnd() * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); });
const weave = grain(256, 5000, (g, w) => { g.fillStyle = grey(0.5); g.fillRect(rnd() * w, rnd() * w, 1 + rnd() * 2, 2 + rnd() * 9); });
const MAT = {
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.88, roughness: 0.4, bumpMap: scratch, bumpScale: 0.35, roughnessMap: scratch, envMapIntensity: 1.5 }),
  cloth: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.95, bumpMap: weave, bumpScale: 0.6, side: THREE.DoubleSide, envMapIntensity: 0.6 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
};
const TINT = {
  w: { steel: '#7a706b', dark: '#3b3533', trim: '#c08347', cloth: '#7c1a12', deep: '#3a0f0c', hide: '#38251b', fur: '#2b211c', horn: '#6a5543', glow: '#ff6a1c' },
  b: { steel: '#b4c0cb', dark: '#5d6b79', trim: '#dfe6ec', cloth: '#214a78', deep: '#122a47', hide: '#4a4640', fur: '#aeb4b6', horn: '#59636b', glow: '#7fe6ff' },
};
const BONES = { base: [null, 0, 0, 0], ring: [null, 0, 0, 0], root: ['base', 0, 0, 0], hips: ['root', 0, 0.5, 0], chest: ['hips', 0, 0.6, 0], head: ['chest', 0, 0.86, 0], aR: ['chest', -0.15, 0.8, 0], fR: ['aR', -0.16, 0.63, 0], wp: ['fR', -0.16, 0.46, 0], aL: ['chest', 0.15, 0.8, 0], fL: ['aL', 0.16, 0.63, 0], lR: ['hips', -0.066, 0.49, 0], sR: ['lR', -0.068, 0.27, 0.005], lL: ['hips', 0.066, 0.49, 0], sL: ['lL', 0.068, 0.27, 0.005], cp: ['chest', 0, 0.82, -0.075], cq: ['cp', 0, 0.52, -0.12] };
const limb = (a, b, r, q, n = 10) => horn([V(...a), V((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), V(...b)], [r, (r + q) / 2 * 1.06, q], 3, Math.min(n, 9));
const slab = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
function ripple(g, n, amp, y0, y1) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), k = 1 + amp * Math.sin(Math.atan2(x, z) * n) * THREE.MathUtils.clamp((y0 - a.getY(i)) / (y0 - y1), 0, 1); a.setX(i, x * k); a.setZ(i, z * k); } g.computeVertexNormals(); return g; }
const skirt = (y0, r0, y1, r1, n = 11, amp = 0.09, from = 0, len = TAU) => ripple(new THREE.LatheGeometry([[r1, y1], [r1 * 0.96, y1 + (y0 - y1) * 0.35], [(r0 + r1) / 2, y1 + (y0 - y1) * 0.7], [r0, y0]].map(q => new THREE.Vector2(...q)), len < TAU ? 24 : 36, from, len), n, amp, y0, y1);
const sword = (len, w, x = -0.16, y = 0.455) => ({ blade: new THREE.CylinderGeometry(0.004, w, len, 4).scale(1, 1, 0.28).rotateY(0).rotateX(Math.PI / 2).translate(x, y, 0.06 + len / 2), guard: slab(w * 6, 0.018, 0.022, x, y, 0.055), grip: new THREE.CylinderGeometry(0.012, 0.012, 0.13, 8).rotateX(Math.PI / 2).translate(x, y, -0.01), knob: ball(0.02, x, y, -0.085) });

function body(c, o = {}) { // ortak zırhlı gövde
  const p = [], add = (bone, mat, tint, ...geo) => geo.forEach(g => p.push([bone, mat, tint, g])), b = o.bulk || 1;
  if (!o.mounted && !(o.robe < 0.1)) for (const [s, l, k] of [[-1, 'lR', 'sR'], [1, 'lL', 'sL']]) {
    const x = s * 0.066;
    add(l, 'cloth', c.hide, limb([x, 0.5, 0], [s * 0.068, 0.27, 0.005], 0.062 * b, 0.045 * b)); add(l, 'metal', c.steel, limb([x, 0.45, 0.014], [s * 0.068, 0.3, 0.016], 0.06 * b, 0.049 * b));
    add(k, 'metal', c.trim, ball(0.044 * b).scale(1, 1, 1.1).translate(s * 0.068, 0.275, 0.02)); add(k, 'metal', c.steel, limb([s * 0.068, 0.255, 0.01], [s * 0.07, 0.07, 0], 0.05 * b, 0.036 * b));
    add(k, 'metal', c.dark, ball(0.045 * b).scale(0.95, 0.62, 1.75).translate(s * 0.07, 0.03, 0.032));
  }
  add('hips', 'cloth', c.deep, ball(0.1).scale(1.05 * b, 0.75, 0.8).translate(0, 0.52, 0));
  add('hips', 'metal', c.trim, new THREE.TorusGeometry(0.1 * b, 0.014, 4, 18).rotateX(Math.PI / 2).scale(1, 1, 0.8).translate(0, 0.575, 0));
  if (o.robe) add('hips', 'cloth', c.cloth, skirt(0.57, 0.1, o.robe, 0.2, 13, 0.13).scale(1, 1, 0.92));
  else if (!o.mounted) { add('hips', 'cloth', c.cloth, skirt(0.56, 0.105 * b, 0.35, 0.145 * b, 11, 0.1).scale(1, 1, 0.88)); for (const a of [-1.15, -0.55, 0.55, 1.15, 2.4, -2.4]) add('hips', 'metal', c.steel, slab(0.062 * b, 0.13, 0.012, 0, 0, 0).rotateX(-0.2).translate(0, 0.485, 0.125 * b).rotateY(a).scale(1, 1, 0.92)); }
  add('chest', 'metal', c.steel, new THREE.LatheGeometry([[0.082, 0.56], [0.09, 0.62], [0.118, 0.7], [0.124, 0.77], [0.1, 0.82], [0.05, 0.85]].map(q => new THREE.Vector2(...q)), 28).scale(1.12 * b, 1, 0.8 * b));
  add('chest', 'metal', c.trim, horn([V(0, 0.83, 0.066 * b), V(0, 0.75, 0.112 * b), V(0, 0.6, 0.082 * b)], [0.006, 0.011, 0.006], 10, 6), new THREE.TorusGeometry(0.052, 0.016, 5, 14).rotateX(Math.PI / 2).translate(0, 0.845, 0));
  for (const y of [0.6, 0.635]) add('chest', 'metal', c.dark, new THREE.TorusGeometry(0.09 * b, 0.009, 3, 16).rotateX(Math.PI / 2).scale(1.12, 1, 0.8).translate(0, y, 0));
  for (const [s, a, f] of [[-1, 'aR', 'fR'], [1, 'aL', 'fL']]) {
    const dome = (r, y, x) => new THREE.SphereGeometry(r, 12, 5, 0, TAU, 0, 1.75).scale(1.05, 0.8, 1.1).rotateZ(-s * 0.5).translate(s * x, y, 0);
    add(a, 'metal', c.steel, dome(0.066 * b, 0.795, 0.155 * b), dome(0.06 * b, 0.765, 0.168 * b)); add(a, 'metal', c.trim, dome(0.05 * b, 0.822, 0.147 * b));
    add(a, 'cloth', c.hide, limb([s * 0.15, 0.8, 0], [s * 0.16, 0.63, 0], 0.04 * b, 0.034 * b)); add(f, 'metal', c.trim, ball(0.037 * b, s * 0.16, 0.63, -0.004));
    add(f, 'metal', c.steel, limb([s * 0.16, 0.615, 0], [s * 0.16, 0.49, 0], 0.041 * b, 0.031 * b)); add(f, 'metal', c.dark, ball(0.034 * b).scale(0.85, 1.15, 1).translate(s * 0.16, 0.46, 0.004));
  }
  if (o.cape) { const w = o.cape; for (const [bone, y0, y1, r0, r1] of [['cp', 0.835, 0.5, 0.115, 0.155], ['cq', 0.52, w, 0.153, 0.215]]) add(bone, 'cloth', bone === 'cp' ? c.cloth : c.cloth, skirt(y0, r0 * b, y1, r1 * b, 9, 0.07, Math.PI - 1.25, 2.5)); add('chest', 'cloth', c.fur, new THREE.TorusGeometry(0.1 * b, 0.034, 8, 22, 3.9).rotateX(Math.PI / 2).rotateY(2.75).translate(0, 0.835, -0.01)); }
  return { p, add };
}
function helm(add, c, kind) { // yüzler çelik maskenin ardında
  add('head', 'metal', c.steel, new THREE.LatheGeometry([[0.05, 0.845], [0.062, 0.87], [0.066, 0.925], [0.06, 0.965], [0.034, 0.995], [0, 1.005]].map(q => new THREE.Vector2(...q)), 24).scale(0.92, 1, 1.1));
  add('head', 'metal', c.dark, new THREE.CylinderGeometry(0.067, 0.045, 0.085, 18, 1, true, -1.1, 2.2).scale(0.95, 1, 1.17).translate(0, 0.893, 0.004)); add('head', 'metal', c.trim, horn([V(0, 0.985, 0.045), V(0, 0.93, 0.08), V(0, 0.855, 0.062)], [0.006, 0.009, 0.005], 8, 6));
  for (const s of [-1, 1]) add('head', 'cloth', '#020202', slab(0.036, 0.01, 0.012, 0, 0, 0).rotateY(s * 0.42).translate(s * 0.027, 0.931, 0.07));
  if (kind === 'p') add('head', 'metal', c.steel, new THREE.CylinderGeometry(0.066, 0.108, 0.026, 24, 1, true).translate(0, 0.957, 0));
  if (kind === 'crest') add('head', 'cloth', c.cloth, ...[0, 1, 2, 3, 4, 5].map(i => limb([0, 1.0 - i * 0.012, 0.03 - i * 0.02], [0, 1.09 - i * 0.03, -0.02 - i * 0.05], 0.014, 0.004, 5)));
}
const spear = (c, add) => { add('wp', 'cloth', c.hide, new THREE.CylinderGeometry(0.012, 0.012, 1.0, 7).rotateX(Math.PI / 2).translate(-0.16, 0.455, 0.08)); add('wp', 'metal', c.trim, new THREE.ConeGeometry(0.03, 0.15, 4).scale(1, 1, 0.35).rotateX(Math.PI / 2).translate(-0.16, 0.455, 0.65)); };
const blade = (c, add, len, w, burn) => { const s = sword(len, w); add('wp', 'metal', c.trim, s.blade); add('wp', 'metal', c.dark, s.guard, s.knob); add('wp', 'cloth', c.hide, s.grip); if (burn) add('wp', 'glow', c.glow, slab(0.006, 0.013, len * 0.72, -0.16, 0.455, 0.08 + len * 0.38)); };
const FIG = {
  p(c) { const { p, add } = body(c); helm(add, c, 'p'); spear(c, add); // piyade: mızrak ve yuvarlak kalkan
    add('fL', 'metal', c.dark, new THREE.SphereGeometry(0.3, 24, 6, 0, TAU, 0, 0.48).translate(0, -0.3, 0).rotateX(Math.PI).translate(0.17, 0.405, 0.03)); add('fL', 'cloth', c.hide, new THREE.CircleGeometry(0.135, 24).rotateX(-Math.PI / 2).translate(0.17, 0.436, 0.03)); add('fL', 'metal', c.trim, new THREE.TorusGeometry(0.137, 0.01, 4, 24).rotateX(Math.PI / 2).translate(0.17, 0.438, 0.03), ball(0.03, 0.17, 0.4, 0.03)); return p; },
  r(c) { const { p, add } = body(c, { bulk: 1.38 }); helm(add, c); // kale muhafızı: burçlu miğfer, kule kalkanı, gürz
    add('head', 'metal', c.dark, new THREE.CylinderGeometry(0.1, 0.088, 0.075, 20, 1).translate(0, 1.0, 0)); for (let i = 0; i < 6; i++) add('head', 'metal', c.trim, slab(0.046, 0.055, 0.03, 0, 1.062, 0.086).rotateY(i * TAU / 6));
    add('fL', 'metal', c.dark, slab(0.34, 0.03, 0.62, 0.19, 0.4, 0.0)); add('fL', 'metal', c.trim, ...[-1, 0, 1].map(i => slab(0.08, 0.034, 0.08, 0.19 + i * 0.125, 0.4, 0.345)), slab(0.03, 0.045, 0.64, 0.19, 0.4, 0), slab(0.34, 0.045, 0.03, 0.19, 0.4, 0.08), ball(0.045, 0.19, 0.385, 0.08));
    add('wp', 'cloth', c.hide, new THREE.CylinderGeometry(0.017, 0.017, 0.62, 8).rotateX(Math.PI / 2).translate(-0.18, 0.455, 0.14)); add('wp', 'metal', c.steel, slab(0.11, 0.2, 0.12, -0.18, 0.455, 0.45)); add('wp', 'metal', c.trim, slab(0.125, 0.05, 0.135, -0.18, 0.53, 0.45), slab(0.125, 0.05, 0.135, -0.18, 0.38, 0.45)); return p; },
  b(c) { const { p, add } = body(c, { robe: 0.03, cape: 0.06 }); helm(add, c); // savaş büyücüsü: kapüşon ve uzun asa
    add('head', 'cloth', c.cloth, new THREE.LatheGeometry([[0.13, 0.81], [0.09, 0.87], [0.087, 0.95], [0.074, 1.0], [0.042, 1.03], [0, 1.038]].map(q => new THREE.Vector2(...q)), 26, 0.72, TAU - 1.44).translate(0, 0, -0.012));
    add('wp', 'cloth', c.hide, horn([V(-0.16, 0.455, -0.5), V(-0.15, 0.462, 0), V(-0.165, 0.45, 0.4), V(-0.16, 0.455, 0.62)], [0.012, 0.015, 0.014, 0.018], 8, 6)); add('wp', 'metal', c.trim, ...[0, 1, 2, 3].map(i => { const a = i * 1.571, x = Math.cos(a), y = Math.sin(a); return horn([V(-0.16, 0.455, 0.58), V(-0.16 + x * 0.055, 0.455 + y * 0.055, 0.67), V(-0.16 + x * 0.02, 0.455 + y * 0.02, 0.79)], [0.011, 0.012, 0.002], 10, 5); })); add('wp', 'glow', c.glow, new THREE.OctahedronGeometry(0.036).scale(0.8, 0.8, 1.6).translate(-0.16, 0.455, 0.69)); return p; },
  q(c) { const { p, add } = body(c, { cape: 0.07, robe: 0.2 }); helm(add, c); blade(c, add, 0.66, 0.022, true); // vezir: yelpaze taçlı kılıç ustası
    for (let i = -3; i <= 3; i++) add('head', 'metal', i % 2 ? c.steel : c.trim, horn([V(Math.sin(i * 0.32) * 0.05, 0.965, -0.03), V(Math.sin(i * 0.32) * 0.13, 0.97 + Math.cos(i * 0.32) * 0.13, -0.045), V(Math.sin(i * 0.32) * 0.17, 0.97 + Math.cos(i * 0.32) * 0.24, -0.02)], [0.014, 0.012, 0.002], 8, 5)); add('head', 'glow', c.glow, ball(0.012, 0, 0.978, 0.062)); return p; },
  k(c) { const { p, add } = body(c, { cape: 0.03, bulk: 1.14 }); helm(add, c); blade(c, add, 0.82, 0.03, true); // şah: demir taç, kürklü pelerin, büyük kılıç
    add('head', 'metal', c.trim, new THREE.CylinderGeometry(0.082, 0.072, 0.036, 24, 1, true).translate(0, 0.968, 0)); for (let i = 0; i < 8; i++) { const a = i * TAU / 8, h = i % 2 ? 0.08 : 0.15; add('head', 'metal', c.trim, new THREE.ConeGeometry(0.016, h, 4).translate(Math.sin(a) * 0.08, 0.98 + h / 2, Math.cos(a) * 0.08)); } add('chest', 'glow', c.glow, new THREE.OctahedronGeometry(0.02).translate(0, 0.77, 0.115)); return p; },
  n(c) { // koç binicisi
    const { p: rider, add: on } = body(c, { mounted: true, cape: 0.34 }); helm(on, c, 'crest'); spear(c, on); const p = rider.map(([b, m, t, g]) => [b, m, t, g.scale(0.74, 0.74, 0.74).translate(0, 0.37, -0.06)]);
    const add = (b, m, t, ...gs) => gs.forEach(g => p.push([b, m, t, g]));
    for (const s of [-1, 1]) add('hips', 'metal', c.steel, limb([s * 0.06, 0.74, -0.03], [s * 0.175, 0.62, 0.1], 0.045, 0.036), limb([s * 0.175, 0.62, 0.1], [s * 0.18, 0.44, 0.05], 0.035, 0.026), ball(0.034).scale(0.8, 0.6, 1.7).translate(s * 0.18, 0.41, 0.08));
    add('hips', 'cloth', c.fur, horn([V(0, 0.56, -0.36), V(0, 0.58, -0.22), V(0, 0.55, 0), V(0, 0.57, 0.18), V(0, 0.6, 0.3)], [0.07, 0.165, 0.175, 0.18, 0.1], 14, 14), limb([0, 0.62, -0.34], [0, 0.5, -0.42], 0.035, 0.015));
    add('hips', 'cloth', c.cloth, skirt(0.72, 0.1, 0.36, 0.225, 12, 0.06).scale(0.92, 1, 1.28).translate(0, 0, -0.03)); add('hips', 'metal', c.steel, new THREE.SphereGeometry(0.19, 20, 8, 0, TAU, 0.2, 1.1).rotateX(Math.PI / 2).scale(1, 1, 0.8).translate(0, 0.57, 0.17));
    for (const [s, z, l, k] of [[-1, 0.2, 'lR', 'sR'], [1, 0.2, 'lL', 'sL'], [-1, -0.24, 'bR', 'tR'], [1, -0.24, 'bL', 'tL']]) { add(l, 'cloth', c.fur, limb([s * 0.09, 0.52, z], [s * 0.09, 0.28, z - 0.015], 0.075, 0.036)); add(k, 'cloth', c.fur, limb([s * 0.09, 0.29, z - 0.015], [s * 0.09, 0.06, z + 0.01], 0.034, 0.026)); add(k, 'metal', c.dark, new THREE.CylinderGeometry(0.03, 0.042, 0.06, 8).translate(s * 0.09, 0.03, z + 0.015)); add(k, 'metal', c.steel, limb([s * 0.09, 0.26, z], [s * 0.09, 0.13, z + 0.01], 0.037, 0.031)); }
    add('nk', 'cloth', c.fur, horn([V(0, 0.55, 0.2), V(0, 0.7, 0.32), V(0, 0.84, 0.38)], [0.16, 0.12, 0.085], 14, 14)); add('nk', 'metal', c.steel, ...[0, 1, 2].map(i => slab(0.1 - i * 0.012, 0.02, 0.1, 0, 0.72 + i * 0.055, 0.24 + i * 0.03).rotateX(0)));
    add('nk', 'cloth', c.fur, horn([V(0, 0.88, 0.34), V(0, 0.84, 0.45), V(0, 0.73, 0.59)], [0.078, 0.074, 0.042], 12, 12)); add('nk', 'metal', c.steel, limb([0, 0.915, 0.4], [0, 0.8, 0.575], 0.045, 0.028));
    for (const s of [-1, 1]) { add('nk', 'metal', c.horn, horn([V(s * 0.04, 0.92, 0.37), V(s * 0.14, 1.0, 0.27), V(s * 0.23, 0.9, 0.2), V(s * 0.24, 0.75, 0.28), V(s * 0.21, 0.72, 0.41), V(s * 0.25, 0.8, 0.48)], [0.05, 0.055, 0.048, 0.038, 0.024, 0.004], 26, 8)); add('nk', 'glow', c.glow, ball(0.009, s * 0.062, 0.86, 0.46)); }
    return p; },
};
const SIZE = { p: 1.16, r: 1.3, b: 1.28, q: 1.36, k: 1.42, n: 1.24 }, TOP = { p: 1.15, r: 1.4, b: 1.4, q: 1.6, k: 1.55, n: 1.45 };
function forge(kind, side) { // parçaları malzemeye göre tek geometride toplar, her köşe bir kemiğe bağlı
  const c = TINT[side], list = [...FIG[kind](c), ['ring', 'glow', c.glow, new THREE.TorusGeometry(0.27, 0.0055, 3, 36).rotateX(Math.PI / 2).translate(0, 0.006, 0)]];
  const spec = kind === 'n' ? Object.fromEntries(Object.entries(BONES).map(([k, [up, x, y, z]]) => [k, ['chest', 'head', 'aR', 'fR', 'wp', 'aL', 'fL', 'cp', 'cq'].includes(k) ? [up, x * 0.74, y * 0.74 + 0.37, z * 0.74 - 0.06] : [up, x, y, z]])) : { ...BONES };
  if (kind === 'n') Object.assign(spec, { lR: ['hips', -0.09, 0.52, 0.2], sR: ['lR', -0.09, 0.28, 0.185], lL: ['hips', 0.09, 0.52, 0.2], sL: ['lL', 0.09, 0.28, 0.185], bR: ['hips', -0.09, 0.52, -0.24], tR: ['bR', -0.09, 0.28, -0.255], bL: ['hips', 0.09, 0.52, -0.24], tL: ['bL', 0.09, 0.28, -0.255], nk: ['hips', 0, 0.58, 0.22] });
  const names = Object.keys(spec), geos = {};
  for (const mat of Object.keys(MAT)) {
    const pos = [], nor = [], uv = [], col = [], si = [], sw = [], idx = [];
    for (const [bone, m, tint, g] of list) {
      if (m !== mat) continue;
      const at0 = pos.length / 3, P = g.attributes.position, t = new THREE.Color(tint), b = names.indexOf(bone); if (b < 0) throw new Error('kemik yok: ' + bone);
      for (const v of P.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); for (const v of g.attributes.uv.array) uv.push(v);
      for (let i = 0; i < P.count; i++) { const k = 0.8 + 0.2 * Math.min(1, P.getY(i) * 1.6); col.push(t.r * k, t.g * k, t.b * k); si.push(b, 0, 0, 0); sw.push(1, 0, 0, 0); }
      if (g.index) for (const i of g.index.array) idx.push(i + at0); else for (let i = 0; i < P.count; i++) idx.push(i + at0);
    }
    const G = new THREE.BufferGeometry(), F = (n, a, s) => G.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); F('position', pos, 3); F('normal', nor, 3); F('uv', uv, 2); F('color', col, 3); F('skinWeight', sw, 4); G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); G.setIndex(idx); geos[mat] = G;
  }
  return { spec, names, geos };
}
const KIT = {}; for (const k of 'prbqkn') for (const s of 'wb') KIT[s + k] = forge(k, s);
const STAND = { aR: [-0.3, 0, -0.14], fR: [-1.05, 0, 0], aL: [-0.4, 0, 0.12], fL: [-1.0, 0, 0], lR: [0.1, 0, -0.07], sR: [0.1, 0, 0], lL: [-0.16, 0, 0.07], sL: [0.14, 0, 0], cp: [0.05, 0, 0] };
const RIDE = { aR: [-0.3, 0, -0.14], fR: [-1.05, 0, 0], aL: [-0.6, 0, 0], fL: [-0.8, 0, 0] };

const men = Array(64).fill(null);
const home = side => (side === 'w' ? Math.PI : 0) + 0.3;
function build(p) {
  const side = p < 'a' ? 'w' : 'b', kind = p.toLowerCase(), kit = KIT[side + kind], g = new THREE.Group(), rig = {};
  const bones = kit.names.map(n => { const b = new THREE.Bone(), [up, x, y, z] = kit.spec[n], u = up && kit.spec[up]; b.position.set(x - (u ? u[1] : 0), y - (u ? u[2] : 0), z - (u ? u[3] : 0)); rig[n] = b; (up ? rig[up] : g).add(b); return b; });
  g.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(bones);
  for (const [mat, geo] of Object.entries(kit.geos)) { const m = new THREE.SkinnedMesh(geo, MAT[mat]); m.castShadow = mat !== 'glow'; m.receiveShadow = true; m.frustumCulled = false; m.userData.mat = mat; g.add(m); m.bind(skeleton, new THREE.Matrix4()); }
  g.userData = { p, rig, rest: kind === 'n' ? RIDE : STAND, was: V(), seed: Math.random() * 9 };
  for (const [n, r] of Object.entries(g.userData.rest)) rig[n].rotation.set(...r);
  g.rotation.y = home(side); g.scale.setScalar(SIZE[kind]); scene.add(g); return g;
}
function put(p, s) { const g = build(p); g.position.copy(at(s)); g.userData.was.copy(g.position); men[s] = g; return g; }
const free = g => { scene.remove(g); g.children.find(o => o.isSkinnedMesh)?.skeleton.dispose(); };
const extras = new Set();
export function setBoard(b) {
  tweens.length = 0; queue.length = 0; busy = false; cam.focus = null; shake = slow = 0; flash.intensity = 0;
  extras.forEach(o => scene.remove(o)); extras.clear();
  scene.children.filter(o => o.userData.p).forEach(free);
  for (let s = 0; s < 64; s++) { men[s] = null; if (b[s] !== '.') put(b[s], s); }
  wake();
}

// ---- Parçacıklar ----
const N = 900, dots = { pos: new Float32Array(N * 3), col: new Float32Array(N * 3), v: new Float32Array(N * 3), life: new Float32Array(N), base: new Float32Array(N * 3), next: 0, live: 0 };
const dotGeo = new THREE.BufferGeometry();
dotGeo.setAttribute('position', new THREE.BufferAttribute(dots.pos, 3)); dotGeo.setAttribute('color', new THREE.BufferAttribute(dots.col, 3));
const dotTex = paint(64, 64, g => { const k = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, '#fff'); k.addColorStop(0.35, 'rgba(255,255,255,.7)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); });
const cloud = new THREE.Points(dotGeo, new THREE.PointsMaterial({ size: 0.13, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
cloud.frustumCulled = false; scene.add(cloud);
function spark(x, y, z, vx, vy, vz, color, life) {
  const i = dots.next = (dots.next + 1) % N;
  dots.pos.set([x, y, z], i * 3); dots.v.set([vx, vy, vz], i * 3); dots.base.set([color.r, color.g, color.b], i * 3); dots.life[i] = life;
}
const HUE = { w: new THREE.Color('#ff7a22'), b: new THREE.Color('#6fdcff') }, ASH = new THREE.Color('#8a6a55');
function burst(pos, side, n = 110) {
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

// ---- Hareket ve dövüş ----
const tweens = [], queue = [];
let busy = false, shake = 0, slow = 0, onFx = () => {};
export const effects = fn => { onFx = fn; };
const run = (ms, step = () => {}) => new Promise(done => { tweens.push({ t: 0, ms, step, done }); wake(); });
const ease = u => u * u * (3 - 2 * u), snap = u => 1 - (1 - u) ** 3, heavy = u => u * u;
const heading = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
// Bir duruşa geçiş; belirtilmeyen eklemler dinlenme duruşuna döner.
function pose(g, target, ms, curve = ease) {
  const { rig, rest } = g.userData, list = Object.entries(rig).filter(([n]) => n !== 'base' && n !== 'ring' && n !== 'cp' && n !== 'cq').map(([n, b]) => { const to = target[n] || rest[n] || [0, 0, 0]; return [b, b.rotation.x, b.rotation.y, b.rotation.z, ...to]; });
  const y0 = rig.root.position.y, z0 = rig.root.position.z, [dy, dz] = target.shift || [0, 0];
  return run(ms, u => { const k = curve(u); for (const [b, x, y, z, X, Y, Z] of list) b.rotation.set(x + (X - x) * k, y + (Y - y) * k, z + (Z - z) * k); rig.root.position.y = y0 + (dy - y0) * k; rig.root.position.z = z0 + (dz - z0) * k; });
}
const halo = (g, on) => { const r = g.userData.rig.ring, a = r.scale.x, b = on ? 1 : 0.001; if (a !== b) run(180, u => r.scale.setScalar(a + (b - a) * u)); };
async function turn(g, to) { const from = g.rotation.y, d = ((to - from) % TAU + TAU * 1.5) % TAU - Math.PI; if (Math.abs(d) > 0.05) await run(120 + Math.abs(d) * 110, u => { g.rotation.y = from + d * ease(u); }); }
async function walk(g, to, bend = 0) {
  const from = g.position.clone(), len = from.distanceTo(to); if (len < 0.02) return;
  const { rig, rest, p } = g.userData, ram = p.toLowerCase() === 'n', big = p.toLowerCase() === 'r', strides = Math.max(1, Math.round(len * (ram ? 1.1 : 1.35))), side = V(to.z - from.z, 0, from.x - to.x).normalize(); let beat = -1;
  const R = n => (rest[n] || [0, 0, 0])[0];
  await run((ram ? 180 : 260) + len * (ram ? 170 : big ? 330 : 270), u => {
    const e = u < 0.15 ? u * u / 0.255 : u > 0.85 ? 1 - (1 - u) * (1 - u) / 0.255 : (u - 0.075) / 0.85, q = e * strides * Math.PI * 2, w = Math.min(1, u * 8, (1 - u) * 8), s = Math.sin(q), c = Math.cos(q);
    g.position.lerpVectors(from, to, e).addScaledVector(side, Math.sin(e * Math.PI) * bend);
    const set = (a, b, k, l) => { rig[a].rotation.x = R(a) * (1 - w) + k * 0.62 * w; rig[b].rotation.x = R(b) * (1 - w) + (0.12 + Math.max(0, l) * 0.95) * w; };
    if (ram) { set('lR', 'sR', s, -c); set('lL', 'sL', Math.sin(q + 0.6), -Math.cos(q + 0.6)); set('bR', 'tR', -s, c); set('bL', 'tL', -Math.sin(q + 0.6), Math.cos(q + 0.6)); rig.hips.rotation.x = Math.sin(q) * 0.07 * w; rig.nk.rotation.x = -Math.sin(q) * 0.12 * w; rig.root.position.y = Math.abs(s) * 0.05 * w; }
    else { set('lR', 'sR', s, c); set('lL', 'sL', -s, -c); rig.aR.rotation.x = R('aR') - s * 0.16 * w; rig.aL.rotation.x = R('aL') + s * 0.16 * w; rig.chest.rotation.set(0.1 * w, s * 0.1 * w, 0); rig.hips.rotation.z = c * 0.035 * w; rig.root.position.y = Math.abs(s) * -0.018 * w; }
    const n = Math.floor(e * strides * 2); if (n !== beat && u < 0.98) { beat = n; onFx(big || ram ? 'heavy' : 'step'); if (big) shake = Math.max(shake, 0.025); if (n % 2) puff(g.position, 0.25); }
  });
  g.position.copy(to); for (const n of ['chest', 'hips', 'nk']) rig[n]?.rotation.set(0, 0, 0); rig.root.position.y = 0;
}
// Toz ve duman
const dustTex = paint(128, 128, g => { for (let i = 0; i < 18; i++) { const x = 38 + rnd() * 52, y = 38 + rnd() * 52, r = 14 + rnd() * 22, k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, 'rgba(255,255,255,.2)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); } });
function puff(pos, size = 0.6, color = '#a3907a', y = 0.1, n = 1) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, color, transparent: true, depthWrite: false, rotation: Math.random() * 6 })), a = Math.random() * TAU, d = size * 0.6, x = pos.x, z = pos.z; scene.add(s); extras.add(s);
    run(600 + Math.random() * 500, u => { s.scale.setScalar(size * (0.5 + snap(u) * 1.6)); s.material.opacity = 0.55 * (1 - u) ** 1.4; s.position.set(x + Math.cos(a) * d * snap(u), y + u * size * 0.6, z + Math.sin(a) * d * snap(u)); }).then(() => { scene.remove(s); extras.delete(s); s.material.dispose(); });
  }
}
const STEEL = new THREE.Color('#ffd9a0');
function clash(pos, dir, n = 26) { // çelikten sıçrayan kıvılcım
  onFx('clash'); shake = Math.max(shake, 0.07); flash.color.copy(STEEL); flash.position.copy(pos); run(130, u => { flash.intensity = 10 * (1 - u); });
  for (let i = 0; i < n; i++) spark(pos.x, pos.y, pos.z, -dir.x * 1.5 + (Math.random() - 0.5) * 4, Math.random() * 3, -dir.z * 1.5 + (Math.random() - 0.5) * 4, STEEL, 0.18 + Math.random() * 0.3);
}
// Yenilen savaşçı kora ya da kırağıya dönüp eriyerek kaybolur
const melt = { value: 0 };
const fade = Object.fromEntries(['w', 'b'].map(side => [side, Object.fromEntries(['metal', 'cloth'].map(n => {
  const m = MAT[n].clone(), hot = side === 'w' ? 'vec3(3.2,.75,.1)' : 'vec3(.7,1.7,2.4)', tint = side === 'w' ? 'vec3(.05,.035,.03)' : 'vec3(.62,.76,.86)';
  m.onBeforeCompile = s => {
    s.uniforms.uMelt = melt; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRaw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRaw = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uMelt; varying vec3 vRaw;
      float hh(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
      float nn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat burn = nn(vRaw*16.)*.65+nn(vRaw*47.)*.35-uMelt*1.15; if(burn<0.) discard; diffuseColor.rgb = mix(diffuseColor.rgb, ${tint}, smoothstep(0.,.35,uMelt+.12)*.85);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += ${hot}*(1.-smoothstep(0.,.09,burn))*step(.001,uMelt);`);
  };
  m.customProgramCacheKey = () => 'melt' + side; return [n, m];
}))]));
{ // ilk ölümde takılma olmasın diye gölgelendiricileri önceden derle
  const all = ['w', 'b'].map(s => { const g = build('P'); g.children.forEach(o => { if (fade[s][o.userData.mat]) o.material = fade[s][o.userData.mat]; }); return g; }); renderer.compile(scene, camera); all.forEach(free);
}
async function fall(v, side, dir, hurled) { // diz çöker, devrilir, erir
  const ram = v.userData.p.toLowerCase() === 'n', size = v.scale.x; onFx('hit', side); slow = 420; shake = 0.2; puff(v.position, 0.5, '#8d8278', 0.7, 3);
  if (hurled) { const from = v.position.clone(), to = from.clone().addScaledVector(dir, 0.55), eyeAt = cam.focus?.mid, was = eyeAt?.clone(); pose(v, { chest: [-0.5, 0, 0.2], head: [-0.4, 0, 0], aR: [-1.6, 0, -1.2], aL: [-1.4, 0, 1.2], root: [-1.45, 0, 0], lR: [-0.7, 0, 0], sR: [0.8, 0, 0], shift: [0.12, 0] }, 480, u => u); await run(480, u => { v.position.lerpVectors(from, to, u); v.position.y = Math.sin(u * Math.PI) * 0.65; if (eyeAt) eyeAt.copy(was).addScaledVector(dir, 0.6 * ease(u)); }); }
  else {
    await pose(v, { chest: [-0.35, 0.25, 0.1], head: [-0.35, 0, 0], aR: [-0.2, 0, -0.7], fR: [-0.4, 0, 0], aL: [-0.2, 0, 0.7], fL: [-0.4, 0, 0], root: [ram ? 0 : -0.08, 0, ram ? 0.12 : 0], shift: [0, -0.05] }, 170, snap);
    if (!ram) { await pose(v, { chest: [0.3, 0, 0], head: [0.5, 0, 0], aR: [0.05, 0, -0.2], fR: [-0.25, 0, 0], aL: [0.05, 0, 0.2], fL: [-0.25, 0, 0], lR: [-0.35, 0, -0.1], sR: [1.75, 0, 0], lL: [-0.35, 0, 0.1], sL: [1.75, 0, 0], shift: [-0.2, 0] }, 330, heavy); onFx('thud'); puff(v.position, 0.4, '#a3907a', 0.05, 2); }
    await pose(v, ram ? { root: [0, 0, 1.35], chest: [-0.3, 0, 0], aR: [-1, 0, -0.8], nk: [0.4, 0, 0], lR: [-0.7, 0, 0], sL: [0.8, 0, 0], shift: [0.1, 0] } : { root: [0.1, 0, 1.35], chest: [0.35, 0, 0.1], head: [0.3, 0, 0], aR: [-0.7, 0, -0.2], aL: [-0.3, 0, 0.2], fL: [-0.4, 0, 0], lR: [-0.6, 0, 0], sR: [1.5, 0, 0], lL: [-0.3, 0, 0], sL: [1.1, 0, 0], shift: [0.06, 0] }, 400, heavy);
  }
  onFx('thud'); shake = 0.1; puff(v.position, 0.7, '#a3907a', 0.05, 5);
  melt.value = 0; v.children.forEach(o => { const m = fade[side][o.userData.mat]; if (m) o.material = m; else if (o.isMesh) o.visible = false; }); onFx(side === 'w' ? 'burn' : 'freeze');
  const p = v.position; flash.color.copy(HUE[side]); flash.position.copy(p).setY(0.5);
  await run(850, u => { melt.value = u; flash.intensity = 5 * Math.sin(u * Math.PI); if (Math.random() < 0.8) spark(p.x + (Math.random() - 0.5) * 0.9 * size, 0.05 + Math.random() * 0.25, p.z + (Math.random() - 0.5) * 0.9 * size, (Math.random() - 0.5) * 0.4, 1.6 + Math.random(), (Math.random() - 0.5) * 0.4, HUE[side], 0.8); });
  flash.intensity = 0; free(v);
}
const GUARD = v => { const k = v.userData.p.toLowerCase(); return 'pr'.includes(k) ? { aL: [-1.35, -0.45, 0], fL: [-0.45, 0, 0], aR: [0.2, 0, -0.3], fR: [-1.5, 0, 0], chest: [0.12, -0.25, 0], lL: [-0.55, 0, 0.08], sL: [0.6, 0, 0], lR: [0.35, 0, -0.08], sR: [0.35, 0, 0], shift: [-0.04, 0] } : k === 'n' ? { aR: [-1.4, 0.5, 0], fR: [-0.6, 0, 0], nk: [0.25, 0, 0], chest: [-0.1, 0, 0] } : { aR: [-1.45, 0.75, 0], fR: [-0.55, 0, 0], wp: [0.25, 0.9, 0], aL: [-1.1, -0.6, 0], fL: [-0.9, 0, 0], chest: [-0.05, 0, 0], lL: [-0.45, 0, 0.08], sL: [0.45, 0, 0], lR: [0.35, 0, -0.08], sR: [0.3, 0, 0], shift: [-0.03, 0] }; };
const LUNGE = { lL: [-0.75, 0, 0.05], sL: [0.65, 0, 0], lR: [0.6, 0, -0.05], sR: [0.2, 0, 0] }, BRACE = { lL: [-0.3, 0, 0.08], sL: [0.35, 0, 0], lR: [0.3, 0, -0.08], sR: [0.35, 0, 0] };
const off = { aL: [-0.7, -0.3, 0.1], fL: [-1.1, 0, 0] };
const BLOW = { // [hazırlık, vuruş]
  thrust: [{ ...BRACE, ...off, aR: [0.75, 0, -0.15], fR: [-1.75, 0, 0], wp: [1.05, 0, 0], chest: [0.05, -0.55, 0], shift: [-0.03, -0.1] }, { ...LUNGE, ...off, aR: [-1.25, 0.15, 0], fR: [-0.2, 0, 0], wp: [1.35, 0, 0], chest: [0.15, 0.45, 0], shift: [-0.08, 0.16] }],
  slash: [{ ...BRACE, ...off, aR: [-1.3, -0.9, -0.5], fR: [-0.9, 0, 0], wp: [0.8, 0, 0], chest: [0, -0.8, 0], shift: [-0.03, -0.06] }, { ...LUNGE, ...off, aR: [-1.35, 0.7, 0], fR: [-0.15, 0, 0], wp: [1.25, 0, 0], chest: [0.12, 0.75, 0], shift: [-0.07, 0.1] }],
  back: [{ ...BRACE, ...off, aR: [-1.4, 1.1, 0.2], fR: [-1.1, 0, 0], wp: [0.7, 0, 0], chest: [0, 0.8, 0] }, { ...LUNGE, ...off, aR: [-1.35, -0.4, -0.3], fR: [-0.15, 0, 0], wp: [1.25, 0, 0], chest: [0.1, -0.5, 0], shift: [-0.07, 0.12] }],
  cleave: [{ ...BRACE, aR: [-2.75, 0.25, 0], fR: [-0.8, 0, 0], aL: [-2.5, -0.35, 0], fL: [-1.0, 0, 0], chest: [-0.28, 0, 0], head: [-0.1, 0, 0], shift: [0, -0.08] }, { ...LUNGE, aR: [-0.95, 0.25, 0], fR: [-0.1, 0, 0], wp: [1.15, 0, 0], aL: [-0.9, -0.35, 0], fL: [-0.2, 0, 0], chest: [0.5, 0, 0], shift: [-0.12, 0.16] }],
};
async function blow(g, v, kind, dir, lethal) {
  const [ready, hit] = BLOW[kind], big = g.userData.p.toLowerCase() === 'r';
  await pose(g, ready, big ? 430 : lethal ? 330 : 230); onFx('swing');
  const strike = pose(g, hit, big ? 170 : 130, heavy);
  if (!lethal) { await strike; clash(v.position.clone().addScaledVector(dir, -0.3).setY(0.95), dir); const from = v.position.clone(); run(170, u => v.position.copy(from).addScaledVector(dir, 0.09 * snap(u))); await run(130); }
  else { await strike; clash(v.position.clone().setY(0.95), dir, 14); }
}
const TONGUE = { w: ['#ffcf70', '#ff6a14', '#8a1c04'], b: ['#e8fbff', '#58c8ff', '#174f8a'] };
function tongue(from, to, side) { // alev ya da ayaz dili: büyürken renk değiştirir, hedefte dağılır
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, rotation: Math.random() * 6 })), c = TONGUE[side].map(q => new THREE.Color(q)), w = V((Math.random() - 0.5) * 0.5, (Math.random() - 0.35) * 0.55, (Math.random() - 0.5) * 0.5), far = 1 + Math.random() * 0.22;
  scene.add(s); extras.add(s);
  run(300 + Math.random() * 160, u => { s.position.lerpVectors(from, to, u * far).addScaledVector(w, u * u); s.scale.setScalar(0.2 + u * 0.55); s.material.color.lerpColors(c[u < 0.5 ? 0 : 1], c[u < 0.5 ? 1 : 2], u < 0.5 ? u * 2 : u * 2 - 1).multiplyScalar(1.25 * (1 - u * 0.7)); s.material.rotation += 0.05; s.material.opacity = 1 - u ** 4; }).then(() => { scene.remove(s); extras.delete(s); s.material.dispose(); });
}
async function blast(g, v, side, dir) { // savaş büyücüsü: kesintisiz alev ya da ayaz püskürtür
  await pose(g, { ...BRACE, aR: [-2.2, 0, -0.1], fR: [-0.5, 0, 0], aL: [-1.2, 0, 0.5], fL: [-0.5, 0, 0], chest: [-0.15, -0.2, 0] }, 420); onFx('charge', side);
  const aimed = { ...LUNGE, aR: [-1.35, 0.1, 0], fR: [-0.1, 0, 0], wp: [1.25, 0, 0], aL: [-1.3, -0.35, 0], fL: [-0.2, 0, 0], chest: [0.12, 0.15, 0], shift: [-0.06, 0.08] };
  await pose(g, aimed, 200, heavy); onFx('jet', side); g.updateMatrixWorld(true);
  const tip = g.userData.rig.wp.localToWorld(V(0, -0.005, 0.8)), to = v.position.clone().setY(0.85), far = Math.max(0.5, tip.distanceTo(to)), d = to.clone().sub(tip).normalize(); flash.color.copy(HUE[side]);
  let due = 0; await run(950, u => { for (; due < u * 58; due++) tongue(tip.clone(), to, side); flash.position.lerpVectors(tip, to, 0.7); flash.intensity = 16 + Math.random() * 8; shake = Math.max(shake, 0.03); for (let i = 0; i < 4; i++) { const s = 5.5 + Math.random() * 2.5, w = 0.9; spark(tip.x, tip.y, tip.z, d.x * s + (Math.random() - 0.5) * w, d.y * s + (Math.random() - 0.3) * w + far * 0.25, d.z * s + (Math.random() - 0.5) * w, HUE[side], far / s * 2 * (0.55 + Math.random() * 0.45)); } if (Math.random() < 0.12) puff(to, 0.5, side === 'w' ? '#4a3d36' : '#c4d6e0', 0.7); });
  flash.intensity = 0;
}
async function duel(g, v, side, kind, foe, dir) {
  const reach = { p: 1.02, q: 0.98, k: 1.08, r: 0.98 }[kind];
  if (kind === 'n') { // koç: geri çekilir, dörtnala tos vurur
    const start = g.position.clone(); onFx('snort'); await Promise.all([pose(g, { nk: [0.55, 0, 0], chest: [0.2, 0, 0], aR: [0.5, 0, -0.2], fR: [-1.7, 0, 0], wp: [1.2, 0, 0], lR: [-0.9, 0, 0], sR: [1.2, 0, 0] }, 420), run(420, u => g.position.copy(start).addScaledVector(dir, -0.25 * ease(u))), pose(v, GUARD(v), 350)]);
    const from = g.position.clone(), to = foe.clone().addScaledVector(dir, -0.72); pose(g, { nk: [0.75, 0, 0], chest: [0.3, 0, 0], aR: [-1.0, 0, 0], fR: [-0.2, 0, 0], wp: [1.2, 0, 0], lR: [-0.8, 0, 0], sR: [0.5, 0, 0], lL: [-0.6, 0, 0], sL: [0.4, 0, 0], bR: [0.8, 0, 0], bL: [0.65, 0, 0] }, 260);
    onFx('heavy'); await run(300, u => { g.position.lerpVectors(from, to, heavy(u)); }); clash(foe.clone().setY(0.8), dir, 34); await fall(v, side, dir, true); return;
  }
  if (kind === 'b') { const near = foe.clone().addScaledVector(dir, -2.1); if (g.position.distanceTo(foe) > 2.2) await walk(g, near); await Promise.all([blast(g, v, side, dir), pose(v, GUARD(v), 420)]); await fall(v, side, dir); return; }
  await walk(g, foe.clone().addScaledVector(dir, -reach));
  await pose(v, GUARD(v), 190);
  for (const [i, k] of { p: ['thrust', 'thrust'], q: ['slash', 'back', 'cleave'], k: ['slash', 'cleave'], r: ['cleave', 'cleave'] }[kind].entries()) { const last = i === { p: 1, q: 2, k: 1, r: 1 }[kind]; await blow(g, v, k, dir, last); if (!last) pose(v, GUARD(v), 140); if (kind === 'r') { onFx('quake'); shake = 0.22; puff(foe, 0.7, '#a3907a', 0.05, 4); } }
  await fall(v, side, dir);
}
async function perform({ m, before, after, done }) {
  const g = men[m.f], side = before.t, end = at(m.t), kind = g.userData.p.toLowerCase();
  const victimAt = m.ep ? m.t + (side === 'w' ? -8 : 8) : m.t, victim = men[victimAt];
  men[m.f] = null; men[victimAt] = null; men[m.t] = g; halo(g, false); if (victim) halo(victim, false);
  if (victim) {
    const foe = at(victimAt), start = g.position.clone(), dir = foe.clone().sub(start).normalize();
    cam.focus = { mid: foe.clone().addScaledVector(dir, kind === 'b' ? -1 : -0.5).setY(kind === 'k' || kind === 'q' ? 0.72 : 0.64), wide: kind === 'b' || kind === 'n' ? 1.32 : 1, at: heading(start, foe), t: 0, cast: [g, victim] };
    await Promise.all([turn(g, heading(start, foe)), turn(victim, heading(foe, start))]);
    await duel(g, victim, side, kind, foe, dir);
    await pose(g, {}, 300);
  }
  if (g.position.distanceTo(end) > 0.02) { await turn(g, heading(g.position, end)); await walk(g, end, kind === 'n' && !victim ? 0.35 : 0); pose(g, {}, 200); }
  if (m.castle) {
    const right = m.t > m.f, rf = right ? m.f + 3 : m.f - 4, rt = right ? m.f + 1 : m.f - 1, r = men[rf], b = at(rt); men[rf] = null; men[rt] = r;
    turn(g, home(side)); await turn(r, heading(r.position, b)); await walk(r, b, (right ? 1 : -1) * (side === 'w' ? -0.55 : 0.55)); pose(r, {}, 200); await turn(r, home(side));
  }
  if (m.p) { free(g); put(after.b[m.t], m.t); burst(end, side, 60); puff(end, 0.8, '#a3907a', 0.1, 5); onFx('rise'); await run(300); }
  else { halo(g, true); await turn(g, home(side)); }
  cam.focus = null; done && done();
}
async function pump() { if (busy) return; busy = true; while (queue.length) await perform(queue.shift()); busy = false; }
export function animate(m, before, after, done) { queue.push({ m, before, after, done }); pump(); }
export const isBusy = () => busy;
export function finale(side) { // yenilen taraf diz çöker
  for (const g of men) if (g && (g.userData.p < 'a' ? 'w' : 'b') === side) pose(g, g.userData.p.toLowerCase() === 'n' ? { nk: [0.7, 0, 0], head: [0.5, 0, 0] } : { chest: [0.3, 0, 0], head: [0.5, 0, 0], aR: [-0.5, 0, -0.1], fR: [-0.5, 0, 0], lL: [-1.35, 0, 0.08], sL: [1.4, 0, 0], lR: [0.1, 0, -0.05], sR: [1.5, 0, 0], shift: [-0.21, 0] }, 900);
  onFx('thud');
}

// ---- Kamera ----
const cam = { side: 0, theta: 0, turn: 0, pitch: 0.95, zoom: 1, look: 0, menu: true, focus: null, cine: true }, eye = { theta: 0.5, pitch: 0.5, dist: 26, y: 0, x: 0, z: 0 };
let W = 1, H = 1;
let ratio = Math.min(devicePixelRatio || 1, 2), load = 0, count = 0;
export function resize() {
  W = innerWidth; H = innerHeight;
  renderer.setPixelRatio(ratio); renderer.setSize(W, H, false);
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
const line = V(), gapTo = V();
function clearShot() { // savaşta kamerayla dövüşenler arasına giren taşlar gizlenir
  const c = cam.focus && cam.cine && cam.look !== 2 ? cam.focus : null;
  if (c) line.copy(c.mid).sub(camera.position);
  const len = c ? line.length() : 1; if (c) line.divideScalar(len);
  for (const g of men) {
    if (!g) continue;
    if (!c || c.cast.includes(g)) { g.visible = true; continue; }
    gapTo.copy(g.position).setY(0.7).sub(camera.position); const along = gapTo.dot(line);
    g.visible = !(along < len - 0.45 && gapTo.addScaledVector(line, -along).length() < 1.5);
  }
}
function moveCamera(dt) {
  let theta, pitch, dist, y, x = 0, z = 0;
  if (cam.menu) { theta = Math.sin(time.value * 0.12) * 0.35; pitch = 0.2; dist = W < H ? 25 : 18; y = W < H ? 2.2 : 1.5; }
  else { theta = cam.side * Math.PI + cam.turn; pitch = cam.pitch; y = 0;
    const tall = W < H;
    if (cam.focus && cam.cine && cam.look !== 2) { // savaşta yandan yaklaşan ve yavaşça dönen kamera
      const c = cam.focus; c.t += dt; ({ x, y, z } = c.mid); dist = (tall ? 6.0 : 3.9) * c.wide; pitch = 0.2;
      const a = c.at + 1.15, b = c.at - 1.15, off = q => Math.abs(((q - theta) % TAU + TAU * 1.5) % TAU - Math.PI);
      if (c.side === undefined) c.side = off(a) < off(b) ? 1 : -1;
      theta = c.at + c.side * (1.15 + (calm ? 0 : c.t * 0.07));
    }
    else if (cam.look !== 1) dist = fit(pitch) * cam.zoom;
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
  // Her savaşçı için basit bir kutu; önden arkaya sıralı.
  const p = ray.ray.intersectPlane(board, V()), box = new THREE.Box3(), spot = V(), found = [];
  men.forEach((g, q) => { if (!g) return; const c = g.position, h = TOP[g.userData.p.toLowerCase()]; box.min.set(c.x - 0.24, 0, c.z - 0.24); box.max.set(c.x + 0.24, h, c.z + 0.24); if (ray.ray.intersectBox(box, spot)) found.push([spot.distanceTo(camera.position), q]); });
  const pieces = found.sort((a, b) => a[0] - b[0]).map(e => e[1]);
  const sq = p && Math.abs(p.x) < 4 && Math.abs(p.z) < 4 ? Math.floor(p.x + 4) + 8 * Math.floor(4 - p.z) : -1;
  const near = sq >= 0 && p.distanceTo(at(sq)) < 0.33;
  return { pieces, square: sq, near };
}
let onTap = () => {}, rush = 1; // dövüş sırasında dokunmak hızlandırır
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
canvas.addEventListener('pointerup', e => { const one = touches.size === 1; touches.delete(e.pointerId); pinch = 0; if (one && !moved && !cam.menu) busy ? rush = 3 : onTap(hits(e.clientX, e.clientY)); });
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
  const gap = now - last, dt = Math.min(0.09, gap / 1000); last = now;
  if (active && gap < 400) { load += gap; if (++count === 24) { if (load / 24 > 27 && ratio > 0.8) { ratio = Math.max(0.8, ratio * (load / 24 > 45 ? 0.6 : 0.8)); renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); } load = count = 0; } }
  renderer.shadowMap.needsUpdate = !!active;
  if (!calm) time.value += dt;
  const real = dt; slow = Math.max(0, slow - real * 1000);
  if (!busy) rush = 1;
  const act = dt * (rush > 1 ? rush : slow > 0 ? 0.28 : 1);
  for (const t of tweens.slice()) { t.t += act * 1000; const u = Math.min(1, t.t / t.ms); t.step(u); if (u === 1) { const i = tweens.indexOf(t); if (i >= 0) { tweens.splice(i, 1); t.done && t.done(); } } }
  dots.live = 0;
  for (let i = 0; i < N; i++) {
    if (dots.life[i] <= 0) continue;
    dots.life[i] -= act; dots.live++; const k = Math.max(0, Math.min(1, dots.life[i] * 2)), j = i * 3;
    dots.v[j + 1] -= act * 4.5;
    for (let a = 0; a < 3; a++) { dots.pos[j + a] += dots.v[j + a] * act; dots.col[j + a] = dots.base[j + a] * k; }
  }
  dotGeo.attributes.position.needsUpdate = dotGeo.attributes.color.needsUpdate = true;
  const t = time.value;
  for (const m of mist) { const { a, r } = m.userData, q = a + t * 0.02; m.position.x = Math.cos(q) * r; m.position.z = Math.sin(q) * r; }
  for (const m of flies) { const { x, z, v, up, k } = m.userData, q = (t * v + k * 0.37) % 7; m.position.set(x + Math.sin(t * 0.6 + k) * 0.4, up ? q - 1.6 : 5.4 - q, z + Math.cos(t * 0.5 + k) * 0.4); }
  for (const f of flames) { const n = Math.sin(t * 11 + f.userData.k) * 0.5 + Math.sin(t * 17.3 + f.userData.k * 2) * 0.5; f.scale.set(0.75 + n * 0.1, 1.5 + n * 0.3, 1); f.material.rotation = n * 0.08; }
  hearth.intensity = 300 + Math.sin(t * 9) * 12 + Math.sin(t * 14.7) * 10;
  for (const g of men) { // nefes alma ve pelerin
    if (!g) continue; const { rig, was, seed } = g.userData, v = Math.min(1, g.position.distanceTo(was) / Math.max(dt, 0.001) / 3); was.copy(g.position);
    if (!busy && !calm) { rig.chest.scale.setScalar(1 + Math.sin(t * 1.7 + seed) * 0.008); rig.head.rotation.y = Math.sin(t * 0.35 + seed * 3) * 0.12; }
    const sway = 0.05 + v * 0.55 + Math.sin(t * 1.4 + seed) * 0.025; rig.cp.rotation.x += (sway - rig.cp.rotation.x) * Math.min(1, dt * 7); rig.cq.rotation.x += (sway * 0.8 - rig.cq.rotation.x) * Math.min(1, dt * 4);
  }
  if (moveCamera(dt)) wake();
  clearShot();
  renderer.render(scene, camera);
}
renderer.shadowMap.autoUpdate = false;
addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);
