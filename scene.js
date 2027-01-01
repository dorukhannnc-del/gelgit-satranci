// 3D sahne: yıkık taş avlu, iskeletli taş savaşçılar, çelik silahlar, dövüş ve kamera.
// Karakter modelleri: mint.gg (CC0). Gece göğü: polyhaven.com (CC0).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
import { ConvexGeometry } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/geometries/ConvexGeometry.js';

import { pieceAssets } from './pieces.js';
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
scene.fog = new THREE.Fog('#1b2126', 22, 68);
const camera = new THREE.PerspectiveCamera(36, 1, 0.3, 200);
const time = { value: 0 }, TAU = Math.PI * 2;

// ---- Dosyalar: karakterler ve dokular oyundan önce iner ----
const touch = matchMedia('(pointer: coarse)').matches; // telefon ve tablet: daha az bellek ve piksel
const big = touch ? 1 : 2; // bilgisayarda 2048, dokunmatik cihazda 1024 doku
const KINDS = ['wp', 'wr', 'wn', 'wb', 'wq', 'wk', 'bp', 'br', 'bn', 'bb', 'bq', 'bk'], shared = k => k[1] === 'n' ? 'n' : k;
const file = k => k === 'n' ? pieceAssets.n.model.shape : pieceAssets[k[1]].model[k[0]]; // dosya adları pieces.js tablosundan
const TEX = {}, BIN = {};
{
  const jobs = [], bar = document.getElementById('load'), loader = new THREE.TextureLoader(); let ready = 0;
  const tex = (name, file, color, flip) => jobs.push(() => loader.loadAsync('m/' + file + '.jpg').then(t => { t.flipY = !!flip; t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); TEX[name] = t; }));
  for (const k of KINDS) tex(k + '_c', file(k) + '_c' + big, true);
  for (const k of new Set(KINDS.map(shared))) { tex(k + '_n', file(k) + '_n'); jobs.push(() => fetch('m/' + file(k) + '.bin').then(r => { if (!r.ok) throw new Error(k); return r.arrayBuffer(); }).then(b => { BIN[k] = b; })); }
  tex('sky', 'sky', true, true);
  const step = () => { ready++; if (bar) bar.lastElementChild.textContent = 'Savaşçılar hazırlanıyor %' + Math.round(ready / jobs.length * 100); };
  const load = (job, left = 3) => job().then(step, e => { if (left) return new Promise(r => setTimeout(r, 700)).then(() => load(job, left - 1)); throw e; });
  try { await Promise.all(jobs.map(j => load(j))); }
  catch (e) { if (bar) { bar.lastElementChild.textContent = 'Savaşçılar indirilemedi. Bağlantını kontrol edip buraya dokun.'; bar.onclick = () => location.reload(); } throw e; }
}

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

// ---- Taş: kodla üretilen, kenarları birleşen kaya deseni (ton, çatlak ve yüzey eğimi) ----
const ROCK = (() => {
  const n = 512, out = new Uint8Array(n * n * 4), high = new Float32Array(n * n), grids = {};
  const noise = (x, y, f, k) => { // f periyotlu değer gürültüsü
    const g = grids[f + '-' + k] || (grids[f + '-' + k] = Float32Array.from({ length: f * f }, rnd)), u = x * f / n, v = y * f / n, i = u | 0, j = v | 0, a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i1 = (i + 1) % f, j1 = (j + 1) % f;
    return (g[j * f + i] * (1 - s) + g[j * f + i1] * s) * (1 - t) + (g[j1 * f + i] * (1 - s) + g[j1 * f + i1] * s) * t;
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const low = noise(x, y, 5, 0) * 0.45 + noise(x, y, 11, 0) * 0.3 + noise(x, y, 26, 0) * 0.25, fine = noise(x, y, 64, 0) * 0.45 + noise(x, y, 128, 0) * 0.35 + noise(x, y, 256, 0) * 0.2;
    const r = Math.abs(noise(x, y, 4, 1) * 0.6 + noise(x, y, 9, 1) * 0.28 + noise(x, y, 40, 1) * 0.12 - 0.5), crack = Math.max(0, 1 - r / 0.011) * Math.min(1, Math.max(0, noise(x, y, 6, 2) * 4 - 1.9)), pit = Math.max(0, noise(x, y, 80, 3) * noise(x, y, 37, 3) * 3.2 - 1.75);
    out[(y * n + x) * 4] = (low * 0.7 + fine * 0.3) * 255; out[(y * n + x) * 4 + 1] = Math.min(1, crack + pit * 0.5) * 255; high[y * n + x] = low * 0.45 + fine * 0.55 - crack * 0.4 - pit * 0.35;
  }
  const slope = d => Math.max(1, Math.min(255, Math.round(128 + d * 2 * 127)));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; out[i * 4 + 2] = slope(high[y * n + (x + 1) % n] - high[y * n + (x + n - 1) % n]); out[i * 4 + 3] = slope(high[(y + 1) % n * n + x] - high[(y + n - 1) % n * n + x]); }
  const t = new THREE.DataTexture(out, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return { value: t };
})();
// base: taşın rengini veren GLSL ifadesi; wp: çelik sayılan silah kemiği; raw: desenin yapıştığı konum
function stone(m, { base = 'diffuseColor.rgb', scale = 1.7, bump = 0.012, wp = -1, raw = 'position', steel = 0, dust = 0.25, foot = 0, level = false, rim = '' } = {}) {
  const f = x => Number(x).toFixed(4);
  m.onBeforeCompile = s => {
    s.uniforms.uRock = ROCK;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vRaw, vRn; varying float vSteel;${raw === 'raw' ? ' attribute vec3 raw;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vRaw = ${raw}; vRn = normal; vSteel = ${f(steel)};
      #ifdef USE_SKINNING
      vSteel = dot(skinWeight, vec4(equal(skinIndex, vec4(${f(wp)}))));
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uRock; varying vec3 vRaw, vRn; varying float vSteel;
      vec3 slope; // desenin üç eksendeki eğimi
      vec2 rock(float k, vec3 w, float amp) {
        ${level ? `vec4 b = texture2D(uRock, vRaw.xz * k); vec2 q = (b.zw * 255. - 128.) / 127.; slope += vec3(q.x, 0., q.y) * k * 128. * amp; return b.xy;` : `vec4 a = texture2D(uRock, vRaw.zy * k), b = texture2D(uRock, vRaw.xz * k), c = texture2D(uRock, vRaw.xy * k); vec2 p = (a.zw * 255. - 128.) / 127., q = (b.zw * 255. - 128.) / 127., r = (c.zw * 255. - 128.) / 127.;
        slope += (w.x * vec3(0., p.y, p.x) + w.y * vec3(q.x, 0., q.y) + w.z * vec3(r.x, r.y, 0.)) * k * 128. * amp; return a.xy * w.x + b.xy * w.y + c.xy * w.z;`} }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 tw = pow(abs(normalize(vRn)) + .001, vec3(4.)); tw /= tw.x + tw.y + tw.z;
      slope = vec3(0.); vec2 t1 = rock(${f(scale)}, tw, 1.), t2 = rock(${f(scale * 0.29)}, tw, 1.6);
      float lum = dot(diffuseColor.rgb, vec3(.3, .55, .15)), steelOn = smoothstep(.4, .6, vSteel);
      vec3 cut = ${base}; cut *= (.45 + 1.1 * t1.r) * (.55 + .9 * t2.r) * (1. - .75 * t1.g) * (1. - .5 * t2.g);
      ${foot ? `cut *= mix(.45, 1., smoothstep(0., ${f(foot)}, vRaw.y + t1.r * .12 - .06));` : ''}
      diffuseColor.rgb = mix(cut, vec3(.42, .43, .45) * (.55 + .75 * t1.r) * (.7 + .5 * t2.r), steelOn);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.72 + .28 * t1.r, .26 + .4 * t2.r, steelOn);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = .95 * steelOn;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float amp = ${f(bump)} * (1. - steelOn * .8), det = dot(px, r1);
        vec3 g = sign(det) * amp * (dot(slope, dFdx(vRaw)) * r1 + dot(slope, dFdy(vRaw)) * r2), bent = abs(det) * normal - g; float len = length(bent); if (len > 1e-12) normal = bent / len; }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .185, .16), ${f(dust)} * (1. - steelOn) * smoothstep(.55, 1., inverseTransformDirection(normal, viewMatrix).y) * t2.r);`);
    if (rim) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float edge = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 4.); totalEmissiveRadiance += ${rim} * edge * (.35 + .65 * smoothstep(-.3, .8, inverseTransformDirection(normal, viewMatrix).y)) * smoothstep(0., .5, vRaw.y); }`);
  };
  m.customProgramCacheKey = () => 'tas' + [base, scale, bump, wp, raw, steel, dust, foot, level, rim].join(); return m;
}
const slab = (color, o, more) => stone(new THREE.MeshLambertMaterial({ color, ...more }), o); // yansımasız mat taş: ekranın çoğunu kapladığı için ucuz ışık modeli

// ---- Savaş alanı: yıkık taş avlu ----
const backdrop = new THREE.Group(); // Bakan oyuncuyla birlikte döner, pencere hep karşıda kalır.
scene.add(backdrop);
const add = (geo, mat, o = {}) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = !!o.shadow; m.castShadow = !!o.cast; if (o.at) m.position.set(...o.at); (o.to || backdrop).add(m); return m; };
const grain = (size, n, draw) => { const t = paint(size, size, g => { g.fillStyle = '#808080'; g.fillRect(0, 0, size, size); for (let i = 0; i < n; i++) draw(g, size); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; return t; };
const grey = (a = 0.35) => { const v = rnd() < 0.5 ? 0 : 255; return `rgba(${v},${v},${v},${rnd() * a})`; };
const flames = [];
{
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  add(new THREE.SphereGeometry(120, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, map: paint(2048, 1024, (g, w, h) => { // ay ışığı alan bulutlu gece
    const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#06080b'); k.addColorStop(0.36, '#0e1318'); k.addColorStop(0.5, '#1b2126'); k.addColorStop(1, '#1b2126'); g.fillStyle = k; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(215,225,240,${rnd() * 0.6})`; g.fillRect(rnd() * w, rnd() * h * 0.42, 1 + rnd(), 1 + rnd()); }
    for (let i = 0; i < 240; i++) { const y = h * (0.2 + rnd() * 0.28), x = rnd() * w, r = 30 + rnd() * 130, a = 0.03 + rnd() * 0.06, c = rnd() < 0.55 ? '9,14,21' : '88,104,122'; for (const X of [x, x - w, x + w]) { g.save(); g.translate(X, y); g.scale(1, 0.28); const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, `rgba(${c},${a * 3})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); } }
  }) }));
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ fog: false, transparent: true, depthWrite: false, map: paint(512, 512, g => {
    const k = g.createRadialGradient(256, 256, 40, 256, 256, 256); k.addColorStop(0, 'rgba(196,208,220,.55)'); k.addColorStop(0.2, 'rgba(140,156,172,.2)'); k.addColorStop(1, 'rgba(110,130,150,0)'); g.fillStyle = k; g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#dcdccf'; g.beginPath(); g.arc(256, 256, 44, 0, 7); g.fill(); g.save(); g.clip(); for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(120,122,118,${0.03 + rnd() * 0.07})`; g.beginPath(); g.arc(212 + rnd() * 88, 212 + rnd() * 88, 3 + rnd() * 17, 0, 7); g.fill(); } g.restore();
  }) })); moon.position.set(-17, 17, -84); moon.scale.setScalar(44); backdrop.add(moon);
  const flags = paint(1024, 1024, (g, w) => { // düzensiz döşeme taşları
    g.fillStyle = '#17140f'; g.fillRect(0, 0, w, w);
    for (let y = 0, r = 0; y < 8; y++, r++) for (let x = 0, a = rnd() * 60; x < w; ) { const l = Math.min(90 + rnd() * 130, w - x), v = 88 + rnd() * 62; g.fillStyle = `rgb(${v},${v * 0.96},${v * 0.88})`; g.beginPath(); g.roundRect(x + 3 + rnd() * 3, y * 128 + 3 + rnd() * 3, l - 7 - rnd() * 4, 120 - rnd() * 5, 7 + rnd() * 9); g.fill(); x += l; }
  });
  flags.wrapS = flags.wrapT = THREE.RepeatWrapping; flags.repeat.set(9, 9);
  add(new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2), slab('#8f8a80', { scale: 0.21, bump: 0.05, dust: 0.5, level: true }), { at: [0, -1.7, 0], shadow: true }).material.map = flags;
  // Sütunlar: kimi ayakta, kimi kırık; ayaktakileri kemerler bağlar
  const pillars = [], wall = [], n = 16;
  const column = (x, z, h, broken) => {
    const g = new THREE.CylinderGeometry(0.98, 1.12, h, 40, 14), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const X = p.getX(i), Z = p.getZ(i), a = Math.atan2(Z, X), k = 1 - 0.06 * Math.abs(Math.sin(a * 10)); let Y = p.getY(i); if (broken && Y > h / 2 - 1.6) Y -= (Math.sin(a + x) * 0.75 + Math.sin(a * 3 + z) * 0.22 + Math.sin(a * 9 + x) * 0.1 + 0.8) * (Y - h / 2 + 1.6) / 1.6; p.setXYZ(i, X * k, Y, Z * k); }
    g.computeVertexNormals(); pillars.push(g.translate(x, h / 2 - 1.2, z), box(3, 0.5, 3, x, -1.45, z), new THREE.CylinderGeometry(1.25, 1.42, 0.45, 32).translate(x, -0.98, z));
    if (!broken) pillars.push(new THREE.CylinderGeometry(1.5, 1.05, 0.7, 32).translate(x, h - 0.9, z), box(3.2, 0.6, 3.2, x, h - 0.25, z));
  };
  const tall = [0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1], spot = i => { const a = (i + 0.5) / n * TAU; return [Math.sin(a) * 19, Math.cos(a) * 19]; };
  for (let i = 0; i < n; i++) { const [x, z] = spot(i); column(x, z, tall[i] ? 10.5 : 2.4 + rnd() * 4, !tall[i]); }
  for (let i = 0; i < 18; i++) { const a = (i + 0.2 + rnd() * 0.4) / 18 * TAU, r = 29 + rnd() * 9; column(Math.sin(a) * r, Math.cos(a) * r, rnd() < 0.6 ? 12 + rnd() * 3 : 4 + rnd() * 4, rnd() < 0.5); }
  for (let i = 0; i < n; i++) if (tall[i] && tall[(i + 1) % n]) { // kemer taşları
    const [x, z] = spot(i), [X, Z] = spot((i + 1) % n), L = Math.hypot(X - x, Z - z), yaw = Math.atan2(x - X, z - Z) + Math.PI / 2;
    for (let k = 0; k < 11; k++) { const a = (k + 0.5) / 11 * Math.PI, R = L / 2 - 0.35; wall.push(new THREE.BoxGeometry(1.15, R * Math.PI / 11 * 1.04 + 0.12, 1.7 + rnd() * 0.12).rotateZ(a).translate(Math.cos(a) * R, 10.5 + Math.sin(a) * R, 0).rotateY(yaw).translate((x + X) / 2, 0, (z + Z) / 2)); }
    wall.push(new THREE.BoxGeometry(L, 1.6, 1.5).translate(0, 10.6 + L / 2 + 0.9, 0).rotateY(yaw).translate((x + X) / 2, 0, (z + Z) / 2));
  }
  add(merge(pillars), slab('#8b857a', { scale: 0.32, bump: 0.05 }), { shadow: true }); add(merge(wall), slab('#7d776d', { scale: 0.32, bump: 0.05 }), { shadow: true });
  // Devrik sütun parçaları ve moloz
  const drums = []; for (const [x, z, a, l] of [[-12.5, -9, 0.5, 3.2], [13, -8.5, 2.2, 2.4], [11.6, 9.5, 1.2, 3.4], [-13.4, 6.5, 2.7, 2]]) drums.push(new THREE.CylinderGeometry(1, 1.02, l, 30, 4).rotateZ(Math.PI / 2 + 0.05).rotateY(a).translate(x, -0.75, z));
  add(merge(drums), slab('#8b857a', { scale: 0.32, bump: 0.05 }), { shadow: true, cast: true });
  const lump = new THREE.IcosahedronGeometry(0.5, 1), lp = lump.attributes.position; for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), y = lp.getY(i), z = lp.getZ(i), k = 0.75 + 0.5 * Math.abs(Math.sin(x * 9 + y * 5) * Math.cos(z * 7 + x * 3)); lp.setXYZ(i, x * k, y * k * 0.75, z * k); } lump.computeVertexNormals();
  const heap = new THREE.InstancedMesh(lump, slab('#5d5850', { scale: 0.8, bump: 0.03 }), 260), q = new THREE.Object3D();
  for (let i = 0; i < 260; i++) { const a = rnd() * TAU, r = 8.4 + rnd() * rnd() * 14; q.position.set(Math.cos(a) * r, -1.66, Math.sin(a) * r); q.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); q.scale.setScalar(0.12 + rnd() * rnd() * 1.5); q.updateMatrix(); heap.setMatrixAt(i, q.matrix); }
  heap.receiveShadow = heap.castShadow = true; backdrop.add(heap);
  // Ot kümeleri, saplanmış mızraklar ve yırtık sancaklar
  const blade = new THREE.ConeGeometry(0.035, 0.7, 3).translate(0, 0.35, 0), grass = new THREE.InstancedMesh(blade, std('#3a3a26', { roughness: 1 }), 900), o = new THREE.Object3D();
  for (let i = 0; i < 900; i++) { const c = Math.floor(i / 9) * 2.4, r = 7.8 + (Math.floor(i / 9) % 11) * 1.4; o.position.set(Math.cos(c) * r + rnd() * 0.9, -1.72, Math.sin(c) * r + rnd() * 0.9); o.rotation.set(rnd() * 0.7 - 0.35, rnd() * 6, rnd() * 0.7 - 0.35); o.scale.setScalar(0.5 + rnd()); o.updateMatrix(); grass.setMatrixAt(i, o.matrix); }
  grass.receiveShadow = true; backdrop.add(grass);
  const iron = std('#57534f', { metalness: 0.8, roughness: 0.55 }), pole = std('#3a2a1f', { roughness: 0.9 });
  for (let i = 0; i < 12; i++) { const a = i * 0.55 + 0.3, r = 8.6 + (i % 3) * 1.6, g = new THREE.Group(); g.position.set(Math.cos(a) * r, -1.8, Math.sin(a) * r); g.rotation.set(rnd() * 0.5 - 0.25, rnd() * 6, rnd() * 0.5 - 0.25); backdrop.add(g);
    add(new THREE.CylinderGeometry(0.035, 0.035, 3, 6).translate(0, 1.5, 0), pole, { to: g, cast: true }); add(new THREE.ConeGeometry(0.08, 0.42, 4).translate(0, 3.2, 0), iron, { to: g, cast: true });
    if (i % 3 === 0) { const f = new THREE.PlaneGeometry(0.95, 1.5, 6, 8), p = f.attributes.position; for (let j = 0; j < p.count; j++) { const x = p.getX(j), y = p.getY(j); p.setZ(j, Math.sin(x * 5 + y * 2) * 0.1); if (y < -0.7) p.setY(j, y + rnd() * 0.5); } f.computeVertexNormals(); add(f.translate(0.5, 2.1, 0), std(i % 2 ? '#2b3036' : '#3b1a14', { roughness: 1, side: THREE.DoubleSide }), { to: g }); } }
  // Mangallar
  const tex = paint(64, 128, g => { const k = g.createRadialGradient(32, 90, 2, 32, 78, 46); k.addColorStop(0, 'rgba(255,236,170,1)'); k.addColorStop(0.35, 'rgba(255,140,40,.75)'); k.addColorStop(1, 'rgba(160,30,5,0)'); g.fillStyle = k; g.beginPath(); g.moveTo(32, 0); g.quadraticCurveTo(66, 74, 46, 118); g.quadraticCurveTo(32, 130, 18, 118); g.quadraticCurveTo(-2, 74, 32, 0); g.fill(); });
  for (const [x, z] of [[-9.6, -7.5], [9.6, -7.5], [-10.4, 5], [10.4, 5]]) {
    add(lathe([0.1, 0], [0.12, 1.5], [0.62, 1.8], [0.7, 2.15], [0.6, 2.15], [0.5, 1.95], [0, 1.9]), iron, { at: [x, -1.7, z], cast: true });
    for (let i = 0; i < 4; i++) { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); f.position.set(x + (i % 2 - 0.5) * 0.35, 0.42, z + (i > 1 ? 0.2 : -0.2)); f.center.set(0.5, 0.15); f.userData.p = 0; f.userData.k = i * 1.9 + x; backdrop.add(f); flames.push(f); }
  }
}
const glows = []; // meşalelerin sıcak ışıltısı: ek ışık kaynağı yerine ucuz ışık lekeleri
{
  const halo = (w, h, draw) => new THREE.MeshBasicMaterial({ map: paint(w, h, draw), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), soft = (g, x, y, r, a) => { const k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, `rgba(255,138,48,${a})`); k.addColorStop(0.4, `rgba(214,86,24,${a * 0.36})`); k.addColorStop(1, 'rgba(120,40,8,0)'); g.fillStyle = k; g.fillRect(0, 0, 256, 256); };
  const pool = halo(256, 256, g => soft(g, 128, 128, 128, 0.5)), disc = new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), air = new THREE.SpriteMaterial({ map: pool.map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0.55 });
  for (const [x, z] of [[-9.6, -7.5], [9.6, -7.5], [-10.4, 5], [10.4, 5]]) { add(disc, pool, { at: [x, -1.62, z] }); const s = new THREE.Sprite(air); s.position.set(x, 0.7, z); s.scale.setScalar(6.5); backdrop.add(s); }
  const rim = halo(256, 256, g => { for (const [x, y] of [[-8, 20], [264, 20], [-20, 200], [276, 200]]) soft(g, x, y, 120, 0.42); }); // tahtanın kenarına vuran pay
  add(new THREE.PlaneGeometry(9.8, 9.8).rotateX(-Math.PI / 2), rim, { at: [0, 0.012, 0] }).renderOrder = -1; glows.push(pool, air, rim);
}
const mist = [], flies = [], fly = new THREE.Matrix4(); let swarm;
{
  const tex = paint(256, 256, g => { for (let i = 0; i < 26; i++) { const x = 60 + rnd() * 136, y = 60 + rnd() * 136, r = 24 + rnd() * 40, k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, 'rgba(165,180,190,.13)'); k.addColorStop(1, 'rgba(165,180,190,0)'); g.fillStyle = k; g.fillRect(0, 0, 256, 256); } });
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.32 }), geo = new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2);
  for (let i = 0; i < 7; i++) { const m = add(geo, mat); m.userData = { a: i * 0.9, r: 10.5 + (i % 4) * 2.6 }; m.position.y = -1.4 + i * 0.04; mist.push(m); }
  const dot = new THREE.SphereGeometry(0.007, 8, 6), hot = new THREE.MeshBasicMaterial({ color: '#ff9a45' }), cold = new THREE.MeshBasicMaterial({ color: '#6a645c' });
  swarm = [hot, cold].map(m => { const s = new THREE.InstancedMesh(dot, m, 70); s.count = 0; s.frustumCulled = false; backdrop.add(s); return s; });
  for (let i = 0; i < 70; i++) { const s = swarm[i % 3 ? 1 : 0]; flies.push({ s, n: s.count++, x: (i * 7.3) % 20 - 10, z: (i * 4.7) % 18 - 9, v: 0.25 + (i % 5) * 0.09, up: i % 2, k: i }); }
}

// ---- Işık ----
scene.add(new THREE.HemisphereLight('#8497ad', '#2a221b', 0.85));
const sun = new THREE.DirectionalLight('#cfdcec', 3.2);
sun.castShadow = true; sun.shadow.mapSize.setScalar(touch ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const hearth = new THREE.SpotLight('#ffd6ae', 210, 26, 0.62, 0.8, 1.7); hearth.position.set(9, 6, 3.5); scene.add(hearth, hearth.target);
const flash = new THREE.PointLight('#fff', 0, 9, 1.6); scene.add(flash);
{ // zırhlarda yansıyacak ortam: karanlık salon, ateş ve ay ışığı şeritleri
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20), new THREE.MeshBasicMaterial({ color: '#7d8b98', map: TEX.sky, side: THREE.BackSide })));
  [[0, 12, -12, 9, 3, '#b9d4ee', 5], [14, 3, 4, 2.5, 7, '#ff9a4a', 7], [-14, 3, 4, 2.5, 7, '#ff9a4a', 5], [0, 17, 4, 7, 7, '#dfe8f0', 2.6]].forEach(([x, y, z, w, h, c, k]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); });
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(room, 0.02).texture;
}

// ---- Tahta: cilalı koyu mermer ----
const at = (s, y = 0) => V((s & 7) - 3.5, y, 3.5 - (s >> 3));
{
  const tiles = paint(2048, 2048, (g, w) => {
    const c = w / 8; g.fillStyle = '#0d0b09'; g.fillRect(0, 0, w, w);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const pale = (x + y) % 2 === 0, v = (pale ? 128 : 27) + rnd() * 10 - 5, X = x * c, Y = y * c; g.fillStyle = `rgb(${v},${v * (pale ? 0.97 : 1.04)},${v * (pale ? 0.92 : 1.12)})`; g.beginPath(); g.roundRect(X + 4, Y + 4, c - 8, c - 8, 6); g.fill();
      g.save(); g.clip(); // mermer: bulutlu zemin ve çatallanan damarlar
      for (let i = 0; i < 7; i++) { const a = X + rnd() * c, b = Y + rnd() * c, r = 40 + rnd() * 90, q = g.createRadialGradient(a, b, 0, a, b, r), t = pale ? (rnd() < 0.5 ? '66,68,72' : '190,186,176') : (rnd() < 0.5 ? '4,6,9' : '74,82,92'); q.addColorStop(0, `rgba(${t},.3)`); q.addColorStop(1, `rgba(${t},0)`); g.fillStyle = q; g.fillRect(X, Y, c, c); }
      const lean = rnd() * TAU, vein = (a, b, d, w, n) => { while (n-- > 0) { const A = a + Math.cos(d) * 15, B = b + Math.sin(d) * 15; g.lineWidth = Math.max(0.5, w * (0.5 + rnd())); g.beginPath(); g.moveTo(a, b); g.lineTo(A, B); g.stroke(); a = A; b = B; d += (rnd() - 0.5) * 0.75; if (w > 1 && rnd() < 0.13) vein(a, b, d + (rnd() < 0.5 ? 0.8 : -0.8), w * 0.5, 9); } };
      g.lineCap = 'round'; for (let i = 0; i < 4; i++) { g.strokeStyle = pale ? `rgba(38,40,46,${0.25 + rnd() * 0.35})` : `rgba(188,194,200,${0.18 + rnd() * 0.34})`; vein(X + c / 2 - Math.cos(lean) * c * 0.75 + (rnd() - 0.5) * c, Y + c / 2 - Math.sin(lean) * c * 0.75 + (rnd() - 0.5) * c, lean + (rnd() - 0.5) * 0.5, 0.8 + rnd() * 2, 26); }
      g.restore();
      for (let i = 0; i < 2; i++) { const side = Math.floor(rnd() * 4), t = rnd() * c, r = 3 + rnd() * rnd() * 17; g.fillStyle = 'rgba(16,13,10,.85)'; g.beginPath(); for (let a = 0; a < 7; a++) { const k = a / 7 * TAU, q = r * (0.6 + rnd() * 0.7); g.lineTo(X + [t, t, 3, c - 3][side] + Math.cos(k) * q, Y + [3, c - 3, t, t][side] + Math.sin(k) * q); } g.fill(); } // kırık kenarlar
      if (rnd() < 0.12) { let a = X + rnd() * c, b = Y + 4, d = rnd() - 0.5; g.strokeStyle = 'rgba(12,10,8,.8)'; g.beginPath(); g.moveTo(a, b); while (b < Y + c - 8) { b += 8 + rnd() * 20; d += rnd() * 0.8 - 0.4; a = Math.max(X + 5, Math.min(X + c - 5, a + d * 16)); g.lineWidth = 1 + rnd() * 2; g.lineTo(a, b); } g.stroke(); }
    }
    for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * w, r = 60 + rnd() * 260, k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, 'rgba(38,28,18,.26)'); k.addColorStop(1, 'rgba(38,28,18,0)'); g.fillStyle = k; g.fillRect(0, 0, w, w); }
  });
  const rough = slab('#45444a', { scale: 0.42, bump: 0.02 }), block = (w, h, y) => { const g = new THREE.BoxGeometry(w, h, w, 60, 3, 60), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), Y = p.getY(i), z = p.getZ(i), e = w / 2 - 0.01, k = (Math.abs(x) > e) + (Math.abs(z) > e) + (Math.abs(Y) > h / 2 - 0.01), d = k > 1 ? 0.03 + 0.17 * (Math.abs(Math.sin(Math.round(x * 50) * 12.9898 + Math.round(z * 50) * 78.233) * 43758.5453) % 1) ** 4 : 0; p.setXYZ(i, x - Math.sign(x) * d * (Math.abs(x) > e), Y - d * 0.7 * (Y > h / 2 - 0.01), z - Math.sign(z) * d * (Math.abs(z) > e)); } g.computeVertexNormals(); return g.translate(0, y, 0); };
  add(merge([block(9.9, 0.55, -0.295), block(11.2, 0.55, -0.85), block(12.6, 0.62, -1.42)]), rough, { to: scene, shadow: true, cast: true });
  add(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), stone(new THREE.MeshPhongMaterial({ map: tiles, specular: '#3a3d43', shininess: 60 }), { scale: 0.43, bump: 0.0015, dust: 0.04, level: true }), { to: scene, shadow: true });
  for (let i = 0; i < 8; i++) for (const side of [0, 1]) for (const file of [0, 1]) {
    const tex = paint(64, 64, g => { g.fillStyle = 'rgba(222,206,178,.8)'; g.font = '700 46px "Nunito Sans",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(file ? 'abcdefgh'[i] : i + 1, 32, 34); });
    const l = add(new THREE.PlaneGeometry(0.4, 0.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true }), { to: scene });
    if (file) l.position.set(i - 3.5, 0.02, side ? 4.45 : -4.45); else l.position.set(side ? 4.45 : -4.45, 0.02, 3.5 - i);
    if (file ? !side : side) l.rotation.y = Math.PI;
  }
}

// ---- Savaşçılar: dokulu modeller, ortak iskelet. Hepsi +z yönüne bakar, gövde boyu 1 birim. ----
// Kemiklerin sıfır duruşu: kollar ve bacaklar aşağı, silah ileri. Dinlenme duruşu modelin kendi pozudur.
const SIZE = { p: 1.2, r: 1.32, b: 1.34, q: 1.38, k: 1.46, n: 1.28 }, TOP = { p: 1.22, r: 1.4, b: 1.45, q: 1.45, k: 1.56, n: 1.4 };
const Q = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)), IDLE = Q();
const basis = (x, y) => { const Y = y.clone().normalize(), X = x.clone().addScaledVector(Y, -x.dot(Y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, V().crossVectors(X, Y))); };
function unpack(buf) {
  const h = new DataView(buf).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, h))), n = J.n; let o = 4 + h;
  const read = (C, len) => { const a = new C(buf, o, len); o += len * C.BYTES_PER_ELEMENT; return a; };
  const p = read(Int16Array, n * 4), nor = read(Int8Array, n * 4), uv = read(Uint16Array, n * 2), si = read(Uint8Array, n * 4), sw = read(Uint8Array, n * 4), i0 = read(Uint16Array, J.i0), i1 = read(Uint16Array, J.i1), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) pos[i * 3 + a] = p[i * 4 + a] * J.scale;
  const at = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 4, true), uv: new THREE.BufferAttribute(uv, 2, true), skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true) };
  J.geo = [i0, i1].map(ix => { const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g; });
  // iskelet: [üst kemik, yerel konum, dinlenme dönüşü]
  const v = a => V(...a), hips = v(J.hips), chest = v(J.chest), neck = v(J.neck), rest = {}, spec = { root: [null, V()], hips: ['root', hips], chest: ['hips', chest.clone().sub(hips)], head: ['chest', neck.clone().sub(chest)] };
  for (const s of 'RL') {
    const [S, E, H] = J[s].map(v), up = E.clone().sub(S), fo = H.clone().sub(E), hinge = V().crossVectors(fo.clone().normalize(), up.clone().normalize()); if (hinge.length() < 0.3 || hinge.x < 0) hinge.set(1, 0, 0);
    const qa = basis(hinge, up.clone().negate()), qf = basis(hinge, fo.clone().negate());
    spec['a' + s] = ['chest', S.clone().sub(chest)]; rest['a' + s] = qa; spec['f' + s] = ['a' + s, V(0, -up.length(), 0)]; rest['f' + s] = qa.clone().invert().multiply(qf);
    if (s === 'R') { const grip = v(J.grip), z = v(J.tip).sub(grip); J.reach = z.length(); z.normalize(); const x = V(1, 0, 0).addScaledVector(z, -z.x).normalize(), qw = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, V().crossVectors(z, x), z)), inv = qf.clone().invert(); spec.wp = ['fR', grip.clone().sub(E).applyQuaternion(inv)]; rest.wp = inv.multiply(qw); J.held = [grip, qw]; }
  }
  const legs = J.horse ? [['lR', 'sR', -1, 0.2], ['lL', 'sL', 1, 0.2], ['bR', 'tR', -1, -0.19], ['bL', 'tL', 1, -0.19]] : [['lR', 'sR', -1, 0], ['lL', 'sL', 1, 0]];
  for (const [a, b, s, z] of legs) { const [A, B] = J.leg.map(v); spec[a] = ['hips', V(A.x * s, A.y - hips.y, z)]; spec[b] = [a, V(0, B.y - A.y, 0)]; }
  spec.cp = ['chest', V(0, neck.y - chest.y - 0.05, -0.07)]; spec.cq = ['cp', V(0, -0.3, -0.04)];
  if (J.horse) spec.nk = ['hips', V(0, 0.16, 0.2)];
  for (const b of J.bones) if (!spec[b]) spec[b] = ['hips', V()];
  return Object.assign(J, { spec, rest });
}
const RIG = Object.fromEntries(Object.entries(BIN).map(([k, b]) => [k, unpack(b)]));
// Kor koyu bazalt, Ayaz soluk mermer; oymalar modelin kendi dokusundan gelir, silahlar çeliktir
const VEIN = { w: 'vec3(.075,.085,.1)', b: 'vec3(.6,.6,.585)' };
const carve = k => `${VEIN[k[0]]} * mix(.55, 1.12, smoothstep(.0, ${k === 'bb' ? '.12' : k === 'bq' ? '.25' : '.42'}, lum))`;
const RIM = { w: 'vec3(1., .46, .16) * .7', b: 'vec3(.5, .72, 1.) * .3' }; // heykellerin kenar ışığı: Kor'da meşale, Ayaz'da ay
function skin(k) {
  const f = shared(k), m = new THREE.MeshStandardMaterial({ map: TEX[k + '_c'], normalMap: TEX[f + '_n'], roughness: 1, metalness: 0, envMapIntensity: k[0] === 'w' ? 0.75 : 0.5 });
  m.normalScale.set(1.35, -1.35); return stone(m, { base: carve(k), wp: RIG[f].bones.indexOf('wp'), foot: 0.3, rim: RIM[k[0]] });
}
const KIT = Object.fromEntries(KINDS.map(k => [k, { ...RIG[shared(k)], mat: skin(k) }]));
const RUBBLE = Object.fromEntries(['w', 'b'].map(s => [s, stone(new THREE.MeshStandardMaterial({ color: '#777', roughness: 1, envMapIntensity: 0.5, side: THREE.DoubleSide }), { base: VEIN[s] + " * .85", raw: 'raw', bump: 0.016, dust: 0.1 })]));
const IRON = stone(std('#fff', { envMapIntensity: 1.1, side: THREE.DoubleSide }), { steel: 1, scale: 2.4, bump: 0.004 }), HAFT = std('#2c1e14', { roughness: 0.8 });
const isArm = (J, g) => { const w = J.bones.indexOf('wp'), si = g.attributes.skinIndex, sw = g.attributes.skinWeight; return i => si.getX(i) === w && sw.getX(i) > 0.99; };
{ // kara şövalyenin kılıcı şahlara ve vezirlere, savaş baltası fillere: kabzası ele göre
  const J = KIT.wr, [grip, q] = J.held, inv = q.clone().invert(), src = J.geo[0], ok = isArm(J, src), ix = [], old = src.index.array;
  for (let i = 0; i < old.length; i += 3) if (ok(old[i]) && ok(old[i + 1]) && ok(old[i + 2])) ix.push(old[i], old[i + 1], old[i + 2]);
  const used = [...new Set(ix)], to = new Map(used.map((v, i) => [v, i])), P = [], p = V();
  for (const i of used) { p.fromBufferAttribute(src.attributes.position, i).sub(grip).applyQuaternion(inv); P.push(p.x, p.y, p.z + 0.05); }
  const sword = new THREE.BufferGeometry(); sword.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sword.setIndex(ix.map(v => to.get(v))); sword.computeVertexNormals();
  const e = new THREE.Shape(); e.moveTo(-0.045, 0.02); e.quadraticCurveTo(0.0, 0.1, -0.13, 0.21); e.quadraticCurveTo(0.03, 0.27, 0.19, 0.19); e.quadraticCurveTo(0.08, 0.1, 0.05, 0.02);
  const cutter = new THREE.ExtrudeGeometry(e, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.012, bevelSegments: 2 }).translate(0, 0, -0.006).rotateY(-Math.PI / 2).translate(0, 0, 0.6);
  const axe = merge([cutter, new THREE.BoxGeometry(0.045, 0.06, 0.12).translate(0, 0, 0.6), new THREE.CylinderGeometry(0.036, 0.022, 0.13, 8).rotateX(-Math.PI / 2 + Math.PI / 2).translate(0, -0.08, 0.6), new THREE.ConeGeometry(0.022, 0.24, 6).rotateX(Math.PI / 2).translate(0, 0, 0.79), new THREE.ConeGeometry(0.02, 0.08, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.5)]);
  const shaft = new THREE.CylinderGeometry(0.014, 0.016, 1.15, 8).rotateX(Math.PI / 2).translate(0, 0, 0.1);
  for (const k of ['bk', 'wk', 'wq', 'bq', 'wb', 'bb']) {
    const K = KIT[k], held = isArm(K, K.geo[0]), b = k[1] === 'b';
    K.geo = K.geo.map(g => { const a = g.index.array, keep = []; for (let i = 0; i < a.length; i += 3) if (!(held(a[i]) || held(a[i + 1]) || held(a[i + 2]))) keep.push(a[i], a[i + 1], a[i + 2]); const n = g.clone(); n.setIndex(keep); return n; });
    K.arms = b ? [[axe, IRON], [shaft, HAFT]] : [[k[1] === 'q' ? sword.clone().scale(0.8, 0.8, 0.86) : sword, IRON]]; K.reach = b ? 0.85 : J.reach;
  }
}
const blobGeo = new THREE.PlaneGeometry(1.05, 1.05).rotateX(-Math.PI / 2).translate(0, 0.006, 0), blobMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: paint(128, 128, g => { const k = g.createRadialGradient(64, 64, 6, 64, 64, 62); k.addColorStop(0, 'rgba(0,0,0,.8)'); k.addColorStop(0.45, 'rgba(0,0,0,.42)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); }) }); // taban gölgesi

const men = Array(64).fill(null);
const home = side => (side === 'w' ? Math.PI : 0) + 0.3;
function build(p) {
  const side = p < 'a' ? 'w' : 'b', kind = p.toLowerCase(), k = side + kind, kit = KIT[k], g = new THREE.Group(), rig = {}, rest = {};
  for (const [n, [up, pos]] of Object.entries(kit.spec)) { const b = rig[n] = new THREE.Bone(); b.position.copy(pos); rest[n] = kit.rest[n] || IDLE; b.quaternion.copy(rest[n]); (up ? rig[up] : g).add(b); }
  g.updateMatrixWorld(true);
  const mesh = new THREE.SkinnedMesh(kit.geo[1], kit.mat); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; g.add(mesh); mesh.bind(new THREE.Skeleton(kit.bones.map(n => rig[n])), new THREE.Matrix4());
  const solid = [mesh]; g.add(new THREE.Mesh(blobGeo, blobMat));
  for (const [geo, mat] of kit.arms || []) { const w = new THREE.Mesh(geo, mat); w.castShadow = true; rig.wp.add(w); solid.push(w); }
  g.userData = { p, k, rig, rest, mesh, solid, was: V(), seed: Math.random() * 9 };
  g.rotation.y = home(side); g.scale.setScalar(SIZE[kind]); scene.add(g); return g;
}
function put(p, s) { const g = build(p); g.position.copy(at(s)); g.userData.was.copy(g.position); men[s] = g; return g; }
const free = g => { scene.remove(g); g.userData.mesh.skeleton.dispose(); };
const extras = new Set();
export function setBoard(b) {
  tweens.length = 0; queue.length = 0; busy = false; cam.focus = null; shake = slow = 0; flash.intensity = 0;
  extras.forEach(o => { scene.remove(o); if (o.userData.own) o.geometry.dispose(); }); extras.clear();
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
  const { rig, rest } = g.userData, list = Object.keys(rest).filter(n => n !== 'cp' && n !== 'cq').map(n => [rig[n], rig[n].quaternion.clone(), target[n] ? Q(...target[n]) : rest[n]]);
  const y0 = rig.root.position.y, z0 = rig.root.position.z, [dy, dz] = target.shift || [0, 0];
  return run(ms, u => { const k = curve(u); for (const [b, a, c] of list) b.quaternion.slerpQuaternions(a, c, k); rig.root.position.y = y0 + (dy - y0) * k; rig.root.position.z = z0 + (dz - z0) * k; });
}
async function turn(g, to) { const from = g.rotation.y, d = ((to - from) % TAU + TAU * 1.5) % TAU - Math.PI; if (Math.abs(d) > 0.05) await run(120 + Math.abs(d) * 110, u => { g.rotation.y = from + d * ease(u); }); }
async function walk(g, to, bend = 0) {
  const from = g.position.clone(), len = from.distanceTo(to); if (len < 0.02) return;
  const { rig, rest, p } = g.userData, ram = p.toLowerCase() === 'n', big = p.toLowerCase() === 'r', strides = Math.max(1, Math.round(len * (ram ? 1.1 : 1.35))), side = V(to.z - from.z, 0, from.x - to.x).normalize(); let beat = -1;
  const q1 = Q(), X = V(1, 0, 0), swing = (n, a) => rig[n].quaternion.setFromAxisAngle(X, a).multiply(rest[n]);
  await run((ram ? 180 : 260) + len * (ram ? 170 : big ? 330 : 270), u => {
    const e = u < 0.15 ? u * u / 0.255 : u > 0.85 ? 1 - (1 - u) * (1 - u) / 0.255 : (u - 0.075) / 0.85, q = e * strides * Math.PI * 2, w = Math.min(1, u * 8, (1 - u) * 8), s = Math.sin(q), c = Math.cos(q);
    g.position.lerpVectors(from, to, e).addScaledVector(side, Math.sin(e * Math.PI) * bend);
    const set = (a, b, k, l) => { rig[a].quaternion.slerpQuaternions(rest[a], q1.setFromAxisAngle(X, k * (ram ? 0.5 : 0.55)), w); rig[b].quaternion.slerpQuaternions(rest[b], q1.setFromAxisAngle(X, 0.1 + Math.max(0, l) * 0.8), w); };
    if (ram) { set('lR', 'sR', s, -c); set('lL', 'sL', Math.sin(q + 0.6), -Math.cos(q + 0.6)); set('bR', 'tR', -s, c); set('bL', 'tL', -Math.sin(q + 0.6), Math.cos(q + 0.6)); rig.hips.rotation.x = Math.sin(q) * 0.07 * w; rig.nk.rotation.x = -Math.sin(q) * 0.12 * w; rig.root.position.y = Math.abs(s) * 0.05 * w; }
    else { set('lR', 'sR', s, c); set('lL', 'sL', -s, -c); swing('aR', -s * 0.1 * w); swing('aL', s * 0.1 * w); rig.chest.rotation.set(0.1 * w, s * 0.1 * w, 0); rig.hips.rotation.z = c * 0.035 * w; rig.root.position.y = Math.abs(s) * -0.018 * w; }
    const n = Math.floor(e * strides * 2); if (n !== beat && u < 0.98) { beat = n; onFx(big || ram ? 'heavy' : 'step'); if (big) shake = Math.max(shake, 0.025); if (n % 2) puff(g.position, 0.25); }
  });
  g.position.copy(to); for (const n in rest) if (n !== 'cp' && n !== 'cq') rig[n].quaternion.copy(rest[n]); rig.root.position.y = 0;
}
// Toz ve duman
const dustTex = paint(128, 128, g => { for (let i = 0; i < 18; i++) { const x = 38 + rnd() * 52, y = 38 + rnd() * 52, r = 14 + rnd() * 22, k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, 'rgba(255,255,255,.2)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); } });
function puff(pos, size = 0.6, color = '#a3907a', y = 0.1, n = 1) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, color, transparent: true, depthWrite: false, rotation: Math.random() * 6 })), a = Math.random() * TAU, d = size * 0.6, x = pos.x, z = pos.z; scene.add(s); extras.add(s);
    run(600 + Math.random() * 500, u => { s.scale.setScalar(size * (0.5 + snap(u) * 1.6)); s.material.opacity = 0.55 * (1 - u) ** 1.4; s.position.set(x + Math.cos(a) * d * snap(u), y + u * size * 0.6, z + Math.sin(a) * d * snap(u)); }).then(() => { scene.remove(s); extras.delete(s); s.material.dispose(); });
  }
}
function smoke(pos, color, n = 7) { // yıkılan heykelden yükselen duman
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, color, transparent: true, depthWrite: false, opacity: 0, rotation: Math.random() * 6 })), x = pos.x + vary(0.22), z = pos.z + vary(0.22), dx = vary(0.35), spin = vary(0.8), from = s.material.rotation, late = i / n * 0.35; scene.add(s); extras.add(s);
    run(1900 + Math.random() * 900, u => { const k = Math.max(0, (u - late) / (1 - late)); s.scale.setScalar(0.55 + k * 1.7); s.material.opacity = 0.62 * Math.min(1, k * 6) * (1 - k) ** 1.3; s.material.rotation = from + spin * k; s.position.set(x + dx * k, 0.15 + k * 1.9, z); }).then(() => { scene.remove(s); extras.delete(s); s.material.dispose(); });
  }
}
const STEEL = new THREE.Color('#ffd9a0');
function clash(pos, dir, n = 26) { // çelikten sıçrayan kıvılcım
  onFx('clash'); shake = Math.max(shake, 0.07); flash.color.copy(STEEL); flash.position.copy(pos); run(130, u => { flash.intensity = 10 * (1 - u); });
  for (let i = 0; i < n; i++) spark(pos.x, pos.y, pos.z, -dir.x * 1.5 + (Math.random() - 0.5) * 4, Math.random() * 3, -dir.z * 1.5 + (Math.random() - 0.5) * 4, STEEL, 0.18 + Math.random() * 0.3);
}
{ // ilk dövüşte takılma olmasın diye dokuları, gölgelendiricileri ve gölgeleri bir kez gerçekten çizdir
  for (const t of Object.values(TEX)) renderer.initTexture(t);
  const all = [...'PRNBQKprnbqk'].map(build), chip = new THREE.BoxGeometry(0.1, 0.1, 0.1); chip.setAttribute('raw', chip.attributes.position);
  const warm = [RUBBLE.w, RUBBLE.b, IRON, HAFT, ...Object.values(MARK).map(q => q[1])].map(m => new THREE.Mesh(chip, m));
  warm.push(new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, color: '#fff', transparent: true, depthWrite: false }))); // bu malzeme hiç silinmez: toz bulutlarının programı bellekte kalır
  warm.forEach(m => { m.castShadow = m.receiveShadow = !!m.isMesh; scene.add(m); });
  renderer.setSize(64, 64, false); camera.position.set(0, 6, 12); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); all.forEach(free); warm.forEach(m => scene.remove(m)); chip.dispose();
}
// Parçalanma: heykel o anki duruşunda taş bloklara ayrılır; bloklar düşer, seker, yuvarlanır
function tumble(list, ms) { // [mesh, yarıçap, hız, dönme]
  const gone = list.map(q => q[0]); let was = 0; gone.forEach(m => { scene.add(m); extras.add(m); m.castShadow = m.receiveShadow = true; m.userData.s = m.scale.clone(); });
  const spin = new THREE.Quaternion(), axis = V(), level = V(); // uzun silahlar yere yatar
  run(ms, u => {
    const now = u * ms / 1000, dt = Math.min(0.05, now - was); was = now; const sink = Math.max(0, u - 0.72) / 0.28;
    for (const q of list) {
      const [m, r, v, w, long] = q; if (sink) { m.position.y -= dt * 0.55 * sink; m.scale.copy(m.userData.s).multiplyScalar(1 - sink * 0.5); continue; }
      v.y -= 9.8 * dt; m.position.addScaledVector(v, dt); const a = w.length(); if (a > 0.01) m.quaternion.premultiply(spin.setFromAxisAngle(w.clone().divideScalar(a), a * dt));
      const edge = Math.max(Math.abs(m.position.x), Math.abs(m.position.z)), floor = edge < 4.95 ? 0 : edge < 5.6 ? -0.57 : -1.7;
      if (m.position.y < floor + r && v.y < 0) { if (v.y < -1.6 && r > 0.07) { onFx('chip'); if (Math.random() < 0.3) puff(m.position, 0.22, '#9b9186', floor + 0.05); } m.position.y = floor + r; v.y *= -0.24; v.x *= 0.62; v.z *= 0.62; w.multiplyScalar(0.5); if (Math.abs(v.y) < 0.35) v.y = 0; if (long) { axis.set(0, 0, 1).applyQuaternion(m.quaternion); level.copy(axis).setY(0).normalize(); m.quaternion.premultiply(spin.setFromUnitVectors(axis, level).slerp(IDLE, 0.7)); w.multiplyScalar(0.6); } }
    }
  }).then(() => gone.forEach(m => { scene.remove(m); extras.delete(m); if (m.userData.own) m.geometry.dispose(); }));
}
const vary = k => (Math.random() - 0.5) * 2 * k;
const shard = Object.fromEntries(['w', 'b'].map(s => { const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.7 + 0.5 * Math.abs(Math.sin(p.getX(i) * 7 + p.getY(i) * 3 + p.getZ(i) * 5)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k); } g.computeVertexNormals(); g.setAttribute('raw', p); return [s, g]; }));
function chips(pos, dir, side, n = 12, power = 1) { // darbede kopan taş kırıkları
  tumble(Array.from({ length: n }, () => { const m = new THREE.Mesh(shard[side], RUBBLE[side]), r = 0.012 + Math.random() ** 2 * 0.04; m.position.copy(pos).add(V(vary(0.12), vary(0.18), vary(0.12))); m.scale.setScalar(r); return [m, r, dir.clone().multiplyScalar(power * (0.6 + Math.random() * 2)).add(V(vary(1.2), 0.8 + Math.random() * 2.2, vary(1.2))), V(vary(9), vary(9), vary(9))]; }), 1700);
  puff(pos, 0.3, side === 'w' ? '#5d544c' : '#c9c4ba', pos.y, 3);
}
function shatter(v, dir, power = 1) {
  const { mesh, k, solid } = v.userData, side = k[0], kit = KIT[k]; v.updateMatrixWorld(true);
  const src = kit.geo[1], ix = src.index.array, held = isArm(kit, src), P = src.attributes.position, at = {}, p = V(), used = [...new Set(ix)], posed = new Float32Array(P.count * 3);
  for (const i of used) { mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld); p.toArray(posed, i * 3); }
  const whole = new THREE.BufferGeometry(); whole.setAttribute('position', new THREE.BufferAttribute(posed, 3)); whole.setIndex(src.index); whole.computeVertexNormals(); const nor = whole.attributes.normal.array;
  const seeds = Array.from({ length: 44 }, () => { const i = used[Math.floor(Math.random() * used.length)]; return [P.getX(i), P.getY(i), P.getZ(i)]; }), near = new Int16Array(P.count);
  for (const i of used) { let best = 1e9; const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (held(i)) { near[i] = 99; continue; } seeds.forEach((q, n) => { const d = (x - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2; if (d < best) { best = d; near[i] = n; } }); }
  for (let i = 0; i < ix.length; i += 3) (at[near[ix[i]]] ||= []).push(ix[i], ix[i + 1], ix[i + 2]);
  const list = [], hub = v.position.clone().setY(0.6), arm = v.userData.rig.wp.getWorldQuaternion(new THREE.Quaternion()), unarm = arm.clone().invert();
  for (const [n, tri] of Object.entries(at)) {
    const steel = n === '99', c = V(), core = V(), own = [...new Set(tri)]; for (const i of own) { c.add(p.fromArray(posed, i * 3)); core.add(p.fromArray(nor, i * 3)); } c.divideScalar(own.length);
    let g, size = 0;
    if (steel) { const a = [], b = []; for (const i of tri) { p.fromArray(posed, i * 3).sub(c).applyQuaternion(unarm); a.push(p.x, p.y, p.z); p.fromArray(nor, i * 3).applyQuaternion(unarm); b.push(p.x, p.y, p.z); } g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b, 3)); }
    else {
      if (own.length < 5) continue;
      const skip = Math.max(1, Math.floor(own.length / 60)), pts = own.filter((_, i) => i % skip === 0).map(i => V().fromArray(posed, i * 3).sub(c)); for (const q of pts) size += q.length() / pts.length;
      core.normalize().multiplyScalar(-Math.max(0.07, size * 0.9)); const flat = V(vary(1), vary(1), vary(1)).multiplyScalar(size * 0.45); pts.push(core.clone().add(flat), core.clone().sub(flat));
      try { g = new ConvexGeometry(pts); } catch { continue; }
      const q = g.attributes.position, w = new Float32Array(q.count * 3), o = Math.random() * 3; for (let i = 0; i < w.length; i++) w[i] = q.array[i] * 0.75 + o; g.setAttribute('raw', new THREE.BufferAttribute(w, 3));
    }
    const m = new THREE.Mesh(g, steel ? IRON : RUBBLE[side]); m.userData.own = true; m.position.copy(c); if (steel) m.quaternion.copy(arm);
    list.push([m, steel ? 0.03 : Math.max(0.03, size * 0.62), c.clone().sub(hub).multiplyScalar(1.5 * power).addScaledVector(dir, power * (0.7 + Math.random() * 1.5) * (0.5 + c.y)).add(V(vary(0.5), power * (0.4 + Math.random() * 1.4), vary(0.5))), V(vary(5), vary(5), vary(5)).multiplyScalar(power), steel]);
  }
  for (const o of solid.slice(1)) { const m = new THREE.Mesh(o.geometry, o.material); o.getWorldPosition(m.position); o.getWorldQuaternion(m.quaternion); m.scale.copy(v.scale); list.push([m, 0.04, dir.clone().multiplyScalar(1.1 * power).add(V(0, 1.6, 0)), V(2, 3, 1), true]); }
  whole.dispose(); free(v); onFx('crumble'); puff(hub, 0.75, side === 'w' ? '#4f4740' : '#bdb8ae', 0.45, 7); puff(hub, 0.8, '#8d8377', 0.05, 6); smoke(hub, side === 'w' ? '#7d756c' : '#b5b0a6'); tumble(list, 3000);
}
async function fall(v, side, dir, how) {
  const ram = v.userData.p.toLowerCase() === 'n', own = v.userData.k[0]; onFx('hit', side); slow = 200; shake = 0.24; chips(v.position.clone().setY(0.95), dir, own, 20, 1.3);
  if (how) { shatter(v, dir, how); shake = 0.34; await run(850); return; } // ağır darbe: olduğu yerde paramparça
  await pose(v, { chest: [-0.35, 0.25, 0.1], head: [-0.35, 0, 0], aR: [-0.2, 0, -0.7], fR: [-0.4, 0, 0], aL: [-0.2, 0, 0.7], fL: [-0.4, 0, 0], root: [ram ? 0 : -0.08, 0, ram ? 0.12 : 0], shift: [0, -0.05] }, 170, snap);
  if (!ram) { await pose(v, { chest: [0.3, 0, 0], head: [0.5, 0, 0], aR: [0.05, 0, -0.2], fR: [-0.25, 0, 0], aL: [0.05, 0, 0.2], fL: [-0.25, 0, 0], lR: [-0.35, 0, -0.1], sR: [1.75, 0, 0], lL: [-0.35, 0, 0.1], sL: [1.75, 0, 0], shift: [-0.2, 0] }, 300, heavy); onFx('thud'); shake = 0.12; chips(v.position.clone().setY(0.1), dir, own, 8, 0.5); await run(160); }
  await pose(v, ram ? { root: [0, 0, 1.2], chest: [-0.3, 0, 0], aR: [-1, 0, -0.8], nk: [0.4, 0, 0], lR: [-0.7, 0, 0], sL: [0.8, 0, 0], shift: [0.1, 0] } : { root: [-1.15, 0, 0.15], chest: [-0.15, 0, 0.1], head: [-0.3, 0, 0], aR: [-0.7, 0, -0.6], aL: [-0.6, 0, 0.6], lR: [-0.3, 0, 0], sR: [1.4, 0, 0], lL: [-0.2, 0, 0], sL: [1.3, 0, 0], shift: [0, 0] }, 330, heavy);
  shake = 0.2; shatter(v, dir, 0.55); await run(850);
}
const GUARD = v => { const k = v.userData.p.toLowerCase(); return 'pr'.includes(k) ? { aL: [-1.35, -0.45, 0], fL: [-0.45, 0, 0], aR: [0.2, 0, -0.3], fR: [-1.5, 0, 0], chest: [0.12, -0.25, 0], lL: [-0.55, 0, 0.08], sL: [0.6, 0, 0], lR: [0.35, 0, -0.08], sR: [0.35, 0, 0], shift: [-0.04, 0] } : k === 'n' ? { aR: [-1.4, 0.5, 0], fR: [-0.6, 0, 0], nk: [0.25, 0, 0], chest: [-0.1, 0, 0] } : { aR: [-1.45, 0.75, 0], fR: [-0.55, 0, 0], wp: [0.25, 0.9, 0], aL: [-1.1, -0.6, 0], fL: [-0.9, 0, 0], chest: [-0.05, 0, 0], lL: [-0.45, 0, 0.08], sL: [0.45, 0, 0], lR: [0.35, 0, -0.08], sR: [0.3, 0, 0], shift: [-0.03, 0] }; };
const LUNGE = { lL: [-0.75, 0, 0.05], sL: [0.65, 0, 0], lR: [0.6, 0, -0.05], sR: [0.2, 0, 0] }, BRACE = { lL: [-0.3, 0, 0.08], sL: [0.35, 0, 0], lR: [0.3, 0, -0.08], sR: [0.35, 0, 0] };
const off = { aL: [-0.7, -0.3, 0.1], fL: [-1.1, 0, 0] };
const BLOW = { // [hazırlık, vuruş]
  thrust: [{ ...BRACE, ...off, aR: [0.75, 0, -0.15], fR: [-1.75, 0, 0], wp: [1.05, 0, 0], chest: [0.05, -0.55, 0], shift: [-0.03, -0.1] }, { ...LUNGE, ...off, aR: [-1.25, 0.15, 0], fR: [-0.2, 0, 0], wp: [1.35, 0, 0], chest: [0.15, 0.45, 0], shift: [-0.08, 0.16] }],
  slash: [{ ...BRACE, ...off, aR: [-1.3, -0.9, -0.5], fR: [-0.9, 0, 0], wp: [0.8, 0, 0], chest: [0, -0.8, 0], shift: [-0.03, -0.06] }, { ...LUNGE, ...off, aR: [-1.35, 0.7, 0], fR: [-0.15, 0, 0], wp: [1.25, 0, 0], chest: [0.12, 0.75, 0], shift: [-0.07, 0.1] }],
  back: [{ ...BRACE, ...off, aR: [-1.4, 1.1, 0.2], fR: [-1.1, 0, 0], wp: [0.7, 0, 0], chest: [0, 0.8, 0] }, { ...LUNGE, ...off, aR: [-1.35, -0.4, -0.3], fR: [-0.15, 0, 0], wp: [1.25, 0, 0], chest: [0.1, -0.5, 0], shift: [-0.07, 0.12] }],
  cleave: [{ ...BRACE, aR: [-2.75, 0.25, 0], fR: [-0.8, 0, 0], aL: [-2.5, -0.35, 0], fL: [-1.0, 0, 0], chest: [-0.28, 0, 0], head: [-0.1, 0, 0], shift: [0, -0.08] }, { ...LUNGE, aR: [-1.15, 0.25, 0], fR: [-0.1, 0, 0], wp: [0.75, 0, 0], aL: [-0.9, -0.35, 0], fL: [-0.2, 0, 0], chest: [0.5, 0, 0], shift: [-0.12, 0.16] }],
};
const HIGH = 0.95, armsOnly = o => ({ aR: o.aR, fR: o.fR, wp: o.wp, chest: o.chest, ...(o.aL && { aL: o.aL, fL: o.fL }) });
async function blow(g, v, kind, dir, lethal) {
  const rider = g.userData.p.toLowerCase() === 'n', [ready, hit] = rider ? BLOW[kind].map(armsOnly) : BLOW[kind], big = 'rb'.includes(g.userData.p.toLowerCase());
  await pose(g, ready, big ? 400 : lethal ? 320 : 210); onFx('swing');
  await pose(g, hit, big ? 160 : 120, heavy); clash(v.position.clone().addScaledVector(dir, lethal ? 0 : -0.3).setY(HIGH), dir, lethal ? 12 : 26);
  if (lethal) return;
  chips(v.position.clone().addScaledVector(dir, -0.2).setY(0.85), dir.clone().negate(), v.userData.k[0], 7, 0.5);
  const from = v.position.clone(); await run(150, u => v.position.copy(from).addScaledVector(dir, (big ? 0.13 : 0.07) * snap(u))); // darbeyle geri kayar
}
async function shove(g, v, dir) { // omuz darbesi: rakibin savunmasını açar
  await pose(g, { ...BRACE, aL: [-1.1, -0.7, 0], fL: [-1.5, 0, 0], aR: [0.5, 0, -0.3], fR: [-1.1, 0, 0], chest: [0.1, -0.5, 0] }, 170);
  const a = g.position.clone(), b = v.position.clone(); pose(g, { ...LUNGE, aL: [-1.4, -0.5, 0], fL: [-0.9, 0, 0], aR: [0.4, 0, -0.3], fR: [-1.2, 0, 0], chest: [0.3, 0.45, 0], shift: [-0.06, 0.12] }, 120, heavy);
  await run(120, u => g.position.copy(a).addScaledVector(dir, 0.14 * u)); onFx('thud'); shake = 0.14; chips(b.clone().setY(0.8), dir, v.userData.k[0], 9, 0.8); puff(b, 0.3, '#a3907a', 0.7, 2);
  pose(v, { chest: [-0.45, 0.2, 0], head: [-0.2, 0, 0], aR: [-0.5, 0, -0.9], aL: [-0.5, 0, 0.9], lR: [0.5, 0, 0], sR: [0.3, 0, 0], lL: [-0.3, 0, 0] }, 170, snap);
  await run(190, u => v.position.copy(b).addScaledVector(dir, 0.16 * snap(u)));
}
// Her taşın dövüşü: G saldıran vurur, C savunan karşılık verir, O omuz atar, son vuruş öldürür
const SCRIPT = { p: ['Gthrust', 'Cslash', 'Gthrust'], P: ['Gslash', 'Cthrust', 'Gthrust'], r: ['Gcleave', 'Cslash', 'Gcleave'], b: ['Gslash', 'Cslash', 'Gback', 'Gcleave'], q: ['Gslash', 'Gback', 'Cslash', 'Gslash', 'Gthrust'], k: ['Gslash', 'Cslash', 'O', 'Gcleave'] };
async function duel(g, v, side, kind, foe, dir) {
  if (kind === 'n') { // atlı şövalye: geri çekilir, dörtnala mızrak hücumu
    const start = g.position.clone(); onFx('snort'); await Promise.all([pose(g, { nk: [0.55, 0, 0], chest: [0.2, 0, 0], aR: [0.5, 0, -0.2], fR: [-1.7, 0, 0], wp: [1.2, 0, 0], lR: [-0.9, 0, 0], sR: [1.2, 0, 0] }, 420), run(420, u => g.position.copy(start).addScaledVector(dir, -0.25 * ease(u))), pose(v, GUARD(v), 350)]);
    const from = g.position.clone(), to = foe.clone().addScaledVector(dir, -0.72); pose(g, { nk: [0.75, 0, 0], chest: [0.3, 0, 0], aR: [-1.0, 0, 0], fR: [-0.2, 0, 0], wp: [1.2, 0, 0], lR: [-0.8, 0, 0], sR: [0.5, 0, 0], lL: [-0.6, 0, 0], sL: [0.4, 0, 0], bR: [0.8, 0, 0], bL: [0.65, 0, 0] }, 260);
    onFx('heavy'); await run(300, u => { g.position.lerpVectors(from, to, heavy(u)); }); clash(foe.clone().setY(0.8), dir, 34); await fall(v, side, dir, 1.5); return;
  }
  const back = dir.clone().negate(), gap = { p: 1.12, k: 1.08, r: 1.08, b: 1.1, q: 1.05 }[kind];
  await walk(g, foe.clone().addScaledVector(dir, -gap)); await pose(v, GUARD(v), 170);
  const plan = SCRIPT[g.userData.k === 'bp' ? 'P' : kind];
  for (const [i, step] of plan.entries()) {
    const last = i === plan.length - 1, hit = step.slice(1);
    if (step[0] === 'O') await shove(g, v, dir);
    else if (step[0] === 'C') { pose(g, GUARD(g), 180); await blow(v, g, hit, back, false); pose(v, GUARD(v), 160); }
    else { const push = v.position.distanceTo(g.position) - gap; if (push > 0.04) { const a = g.position.clone(); run(180, u => g.position.copy(a).addScaledVector(dir, push * ease(u))); } await blow(g, v, hit, dir, last); if (!last) pose(v, GUARD(v), 140); if (kind === 'r') { onFx('quake'); shake = 0.22; puff(foe, 0.6, '#a3907a', 0.05, 3); } }
  }
  await fall(v, side, dir, kind === 'r' ? 1.2 : kind === 'b' ? 0.9 : 0);
}
async function perform({ m, before, after, done }) {
  const g = men[m.f], side = before.t, end = at(m.t), kind = g.userData.p.toLowerCase();
  const victimAt = m.ep ? m.t + (side === 'w' ? -8 : 8) : m.t, victim = men[victimAt];
  men[m.f] = null; men[victimAt] = null; men[m.t] = g;
  if (victim) {
    const foe = at(victimAt), start = g.position.clone(), dir = foe.clone().sub(start).normalize();
    cam.focus = { mid: foe.clone().addScaledVector(dir, -0.5).setY(kind === 'k' || kind === 'q' ? 0.72 : 0.64), wide: kind === 'n' || victim.userData.p.toLowerCase() === 'n' ? 1.3 : 1.05, at: heading(start, foe), t: 0, cast: [g, victim] };
    await Promise.all([turn(g, heading(start, foe)), turn(victim, heading(foe, start))]);
    await duel(g, victim, side, kind, foe, dir);
    await pose(g, {}, 300);
  }
  if (g.position.distanceTo(end) > 0.02) { await turn(g, heading(g.position, end)); await walk(g, end, kind === 'n' && !victim ? 0.35 : 0); pose(g, {}, 200); }
  if (m.castle) {
    const right = m.t > m.f, rf = right ? m.f + 3 : m.f - 4, rt = right ? m.f + 1 : m.f - 1, r = men[rf], b = at(rt); men[rf] = null; men[rt] = r;
    turn(g, home(side)); await turn(r, heading(r.position, b)); await walk(r, b, (right ? 1 : -1) * (side === 'w' ? -0.55 : 0.55)); pose(r, {}, 200); await turn(r, home(side));
  }
  if (m.p) { free(g); put(after.b[m.t], m.t); puff(end, 0.8, '#a3907a', 0.1, 7); shake = 0.12; onFx('rise'); await run(300); }
  else await turn(g, home(side));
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
const sharpest = () => Math.min(devicePixelRatio || 1, 2, Math.sqrt((touch ? 1.7e6 : 2.6e6) / (innerWidth * innerHeight))); // en çok 1,7 (dokunmatik) ya da 2,6 milyon piksel
let ratio = sharpest(), load = 0, count = 0;
export function resize() {
  W = innerWidth; H = innerHeight; ratio = Math.min(ratio, sharpest());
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
    const near = (c && c.cast.includes(g)) || camera.position.distanceTo(g.position) < 5.5; g.userData.mesh.geometry = KIT[g.userData.k].geo[near ? 0 : 1];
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
      const c = cam.focus; c.t += dt; const [m, n] = c.cast; if (n.parent) { c.mid.x = (m.position.x + n.position.x) / 2; c.mid.z = (m.position.z + n.position.z) / 2; } ({ x, y, z } = c.mid); dist = (tall ? 6.6 : 3.9) * c.wide; pitch = 0.2;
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
  scene.fog.near = eye.dist + 7; scene.fog.far = eye.dist + 54;
  backdrop.rotation.y = eye.theta - (cam.menu ? 0 : cam.turn) * 0.8;
  sun.position.set(-9, 9.5, -1.5).applyAxisAngle(V(0, 1, 0), cam.side * Math.PI);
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
  if (active && gap < 120) { // 40 kare/sn altına inerse çözünürlüğü azalt; tek tük takılmalar sayılmaz
    load += gap;
    if (++count === 20) { const mean = load / 20; load = count = 0; if (mean > 25 && ratio > 0.75) { ratio = Math.max(0.75, ratio * Math.max(0.7, Math.sqrt(20 / mean))); renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); } }
  }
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
  for (const { s, n, x, z, v, up, k } of flies) { const q = (t * v + k * 0.37) % 7; s.setMatrixAt(n, fly.setPosition(x + Math.sin(t * 0.6 + k) * 0.4, up ? q - 1.6 : 5.4 - q, z + Math.cos(t * 0.5 + k) * 0.4)); }
  for (const s of swarm) s.instanceMatrix.needsUpdate = true;
  for (const f of flames) { const n = Math.sin(t * 11 + f.userData.k) * 0.5 + Math.sin(t * 17.3 + f.userData.k * 2) * 0.5; f.scale.set(0.75 + n * 0.1, 1.5 + n * 0.3, 1); f.material.rotation = n * 0.08; }
  for (const [i, m] of glows.entries()) m.opacity = [0.85, 0.5, 0.8][i] * (1 + Math.sin(t * 7.3 + i) * 0.07 + Math.sin(t * 12.1 + i * 2) * 0.05);
  hearth.intensity = 210 + Math.sin(t * 9) * 12 + Math.sin(t * 14.7) * 10;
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
document.getElementById('load')?.remove();
requestAnimationFrame(frame);

