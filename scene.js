// 3D sahne: deniz, ay, tahta, taşlar, hareket ve parçacıklar.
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
const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 400);

// ---- Gökyüzü, ay, deniz ----
const backdrop = new THREE.Group(); // Ay her zaman bakan oyuncunun karşısında dursun diye tarafla birlikte döner.
scene.add(backdrop);
const time = { value: 0 };
backdrop.add(new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 p;
    float h(vec3 q){return fract(sin(dot(q,vec3(12.9,78.2,37.7)))*43758.5);}
    void main(){float y=p.y;vec3 c=mix(vec3(.09,.36,.40),vec3(.015,.075,.13),smoothstep(-.02,.5,y));
    float m=max(dot(p,normalize(vec3(0.,.18,-1.))),0.);c+=vec3(.55,.42,.30)*pow(m,14.)*.5+vec3(.9,.75,.6)*pow(m,120.)*.35;
    vec3 g=floor(p*90.);float s=step(.9965,h(g));c+=s*smoothstep(.05,.3,y)*.7*(1.-smoothstep(.0,.5,length(fract(p*90.)-.5)));
    gl_FragColor=vec4(c,1.);}`,
})));
const moonTex = paint(256, 256, g => {
  const k = g.createRadialGradient(100, 90, 20, 128, 128, 128);
  k.addColorStop(0, '#fff6e2'); k.addColorStop(1, '#f0c9a4');
  g.fillStyle = k; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill();
  g.fillStyle = 'rgba(190,140,115,.28)';
  [[90, 100, 30], [150, 80, 18], [165, 150, 34], [100, 175, 22], [60, 140, 12], [130, 125, 10]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
});
const moon = new THREE.Mesh(new THREE.CircleGeometry(17, 48), new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, toneMapped: false }));
moon.position.set(0, 25, -140);
moon.lookAt(0, 0, 0);
backdrop.add(moon);
const sea = new THREE.Mesh(new THREE.CircleGeometry(178, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: { t: time },
  vertexShader: 'varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float t;varying vec3 w;
    float n(vec2 p){return sin(p.x*1.3+t*.7)*sin(p.y*1.7-t*.5)+.6*sin(p.x*2.9-p.y*2.1+t*1.1)+.4*sin(p.y*5.3+p.x*3.7-t*1.6);}
    void main(){float d=length(w.xz);vec2 q=w.xz*.55;float a=n(q)+.5*n(q*2.3+4.);
    vec3 c=mix(vec3(.015,.15,.19),vec3(.07,.31,.35),smoothstep(5.,170.,d));
    c+=vec3(.03,.13,.13)*smoothstep(.3,1.9,a)*(1.-smoothstep(15.,70.,d));
    float lane=exp(-pow(w.x/(3.+abs(w.z)*.13),2.))*smoothstep(4.,-30.,w.z);
    c+=vec3(1.,.74,.52)*lane*smoothstep(.55,1.5,n(vec2(w.x*.5,w.z*1.6)))*.85;
    float ring=abs(sin(d*2.2-t*1.1));c+=vec3(.1,.42,.4)*smoothstep(.93,1.,ring)*smoothstep(11.,6.,d)*.7;
    gl_FragColor=vec4(c,1.);}`,
}));
sea.position.y = -1.6;
backdrop.add(sea);

// ---- Işık ve yansıma ----
scene.add(new THREE.HemisphereLight('#cfeff0', '#174650', 1.5));
const sun = new THREE.DirectionalLight('#ffe6c8', 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
{
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20), new THREE.MeshBasicMaterial({ color: '#1f5560', side: THREE.BackSide })));
  [[0, 14, 0, '#fff0d8', 5], [-12, 5, 6, '#ffb39c', 3], [12, 5, -6, '#8ff0ea', 3]].forEach(([x, y, z, c, r]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(3) }));
    m.position.set(x, y, z); room.add(m);
  });
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(room, 0.03).texture;
}

function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.05, envMapIntensity: 0.7, ...o });

// ---- Tahta ----
const at = (s, y = 0) => V((s & 7) - 3.5, y, 3.5 - (s >> 3));
{
  const shape = new THREE.Shape(), r = 4.95, k = 0.9;
  shape.moveTo(-r + k, -r); shape.lineTo(r - k, -r); shape.quadraticCurveTo(r, -r, r, -r + k); shape.lineTo(r, r - k);
  shape.quadraticCurveTo(r, r, r - k, r); shape.lineTo(-r + k, r); shape.quadraticCurveTo(-r, r, -r, r - k); shape.lineTo(-r, -r + k); shape.quadraticCurveTo(-r, -r, -r + k, -r);
  const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 3 }).rotateX(-Math.PI / 2), std('#0f4a56', { roughness: 0.55 }));
  slab.position.y = -0.7; slab.receiveShadow = true; scene.add(slab);
  const under = new THREE.Mesh(new THREE.ConeGeometry(5.4, 3, 9, 2).rotateX(Math.PI), std('#0b3540', { roughness: 0.9, flatShading: true }));
  under.position.y = -2.2; scene.add(under);
  const top = paint(1024, 1024, g => {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const light = (x + y) % 2 === 0;
      g.fillStyle = light ? '#e9d8bb' : '#2b8389'; g.fillRect(x * 128, y * 128, 128, 128);
      g.save(); g.beginPath(); g.rect(x * 128, y * 128, 128, 128); g.clip();
      g.strokeStyle = light ? 'rgba(178,140,100,.20)' : 'rgba(180,240,235,.13)'; g.lineWidth = 3;
      for (let i = 1; i < 5; i++) { g.beginPath(); g.arc(x * 128 + (light ? 0 : 128), y * 128 + 128, i * 30, 0, 7); g.stroke(); } // istiridye halkaları
      g.restore();
    }
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), std('#fff', { map: top, roughness: 0.32 }));
  face.position.y = 0; face.receiveShadow = true; scene.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(4.09 * Math.SQRT2, 0.06, 6, 4).rotateZ(Math.PI / 4).rotateX(Math.PI / 2), std('#f3b48f', { metalness: 0.7, roughness: 0.3 }));
  rim.position.y = 0; scene.add(rim);
  for (let i = 0; i < 8; i++) for (const side of [0, 1]) for (const file of [0, 1]) {
    const tex = paint(64, 64, g => { g.fillStyle = '#f3d9bd'; g.font = '700 44px "Nunito Sans",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(file ? 'abcdefgh'[i] : i + 1, 32, 34); });
    const l = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    if (file) l.position.set(i - 3.5, 0.02, side ? 4.55 : -4.55); else l.position.set(side ? 4.55 : -4.55, 0.02, 3.5 - i);
    if (file ? !side : side) l.rotation.y = Math.PI;
    scene.add(l);
  }
}
// Suda yüzen fener kabarcıkları
const lamps = [];
for (let i = 0; i < 14; i++) {
  const a = i / 14 * Math.PI * 2 + 0.2, r = 7.6 + (i % 3) * 2.2;
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.16 + (i % 3) * 0.08, 16, 12), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ffc2a6' : '#9df5e6' }));
  m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); m.userData.p = i * 1.7; scene.add(m); lamps.push(m);
}

// ---- Taşlar ----
const teams = {
  w: { body: std('#fff0df', { roughness: 0.28 }), trim: std('#f0674f', { roughness: 0.3 }), glow: std('#ffd9a0', { emissive: '#ff9a4d', emissiveIntensity: 1.3 }) },
  b: { body: std('#2a2357', { roughness: 0.25, metalness: 0.25 }), trim: std('#6d5bd0', { roughness: 0.25, metalness: 0.3 }), glow: std('#bafff4', { emissive: '#29e6cf', emissiveIntensity: 1.3 }) },
};
const lathe = (...p) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0], q[1])), 28);
const ball = (r, y, x = 0, z = 0) => new THREE.SphereGeometry(r, 20, 14).translate(x, y, z);
function horn(points, radii, seg = 28, sides = 10) { // kalınlığı değişen tüp
  const curve = new THREE.CatmullRomCurve3(points), g = new THREE.TubeGeometry(curve, seg, 1, sides), a = g.attributes.position, c = V(), v = V();
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, k = u * (radii.length - 1), j = Math.min(Math.floor(k), radii.length - 2), r = radii[j] + (radii[j + 1] - radii[j]) * (k - j);
    curve.getPointAt(u, c);
    for (let s = 0; s <= sides; s++) { const n = i * (sides + 1) + s; v.fromBufferAttribute(a, n).sub(c).multiplyScalar(r).add(c); a.setXYZ(n, v.x, v.y, v.z); }
  }
  g.computeVertexNormals(); return g;
}
const foot = lathe([0, 0], [0.35, 0], [0.38, 0.05], [0.35, 0.12], [0.27, 0.16], [0, 0.17]);
const band = new THREE.TorusGeometry(0.31, 0.035, 8, 32).rotateX(Math.PI / 2).translate(0, 0.15, 0);
const crescent = (() => {
  const s = new THREE.Shape(); s.absarc(0, 0, 0.27, -Math.PI * 1.22, Math.PI * 0.22, false); s.absarc(0, 0.12, 0.225, Math.PI * 0.08, -Math.PI * 1.08, true);
  return new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 20 }).translate(0, 0, -0.035);
})();
const fin = (() => {
  const s = new THREE.Shape(); s.moveTo(0, 0.2); s.quadraticCurveTo(-0.3, 0.14, -0.25, -0.02); s.quadraticCurveTo(-0.24, -0.17, 0, -0.16);
  return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 }).translate(-0.08, 0.62, -0.015);
})();
// Her tür: [malzeme, geometri] listesi. Denizatı +x yönüne bakar.
const KIT = {
  p: [['body', lathe([0.25, 0.15], [0.12, 0.27], [0.1, 0.36], [0.2, 0.46], [0.215, 0.56], [0.15, 0.69], [0.05, 0.8], [0, 0.86])], ['trim', new THREE.TorusGeometry(0.12, 0.035, 8, 24).rotateX(Math.PI / 2).translate(0, 0.35, 0)]],
  r: [['body', lathe([0.28, 0.15], [0.22, 0.35], [0.19, 0.7], [0.3, 0.76], [0.3, 0.83], [0, 0.83])], ['trim', lathe([0.232, 0.36], [0.222, 0.36], [0.215, 0.5], [0.225, 0.5])], ['glow', new THREE.CylinderGeometry(0.15, 0.15, 0.17, 16).translate(0, 0.91, 0)], ['trim', lathe([0.25, 0.99], [0.24, 1.04], [0.13, 1.13], [0, 1.16])]],
  n: [['body', horn([V(0.13, 0.3, 0), V(0.06, 0.2, 0), V(-0.1, 0.24, 0), V(-0.12, 0.42, 0), V(0.05, 0.62, 0), V(0.05, 0.82, 0), V(-0.06, 0.98, 0), V(0.02, 1.13, 0), V(0.15, 1.1, 0)], [0.05, 0.08, 0.12, 0.16, 0.2, 0.17, 0.12, 0.15, 0.1], 48, 14)],
    ['body', horn([V(0.1, 1.11, 0), V(0.24, 1.03, 0), V(0.36, 0.98, 0)], [0.11, 0.06, 0.065], 10, 12)], ['body', ball(0.066, 0.978, 0.36)], ['trim', fin],
    ['trim', horn([V(-0.04, 1.2, 0), V(-0.1, 1.33, 0)], [0.05, 0.008], 4, 8)], ['trim', horn([V(0.04, 1.22, 0), V(0.04, 1.37, 0)], [0.05, 0.008], 4, 8)], ['glow', ball(0.035, 1.14, 0.09, 0.115)], ['glow', ball(0.035, 1.14, 0.09, -0.115)]],
  b: [['body', lathe([0.17, 0.8], [0.29, 0.82], [0.31, 0.88], [0.27, 1.03], [0.16, 1.15], [0, 1.2])], ['glow', ball(0.075, 1.24)], ['trim', new THREE.TorusGeometry(0.29, 0.03, 8, 28).rotateX(Math.PI / 2).translate(0, 0.85, 0)],
    ...[0, 1, 2, 3, 4].map(i => { const a = i * Math.PI * 0.4, c = Math.cos(a), s = Math.sin(a), q = (r, t, y) => V(c * r - s * t, y, s * r + c * t); return ['trim', horn([q(0.18, 0, 0.14), q(0.08, 0.1, 0.36), q(0.12, -0.08, 0.6), q(0.17, 0, 0.84)], [0.06, 0.05, 0.05, 0.04], 16, 7)]; }), ['body', lathe([0.16, 0.15], [0.07, 0.4], [0.07, 0.82])]],
  q: [['body', lathe([0.29, 0.15], [0.2, 0.32], [0.12, 0.62], [0.11, 0.84], [0.22, 0.97], [0.16, 1.03], [0, 1.05])], ['trim', new THREE.TorusGeometry(0.135, 0.035, 8, 28).rotateX(Math.PI / 2).translate(0, 0.74, 0)], ['trim', crescent.clone().translate(0, 1.29, 0)], ['glow', ball(0.1, 1.36)]],
  k: [['body', lathe([0.31, 0.15], [0.25, 0.32], [0.17, 0.6], [0.15, 0.9], [0.26, 1.04], [0.25, 1.12], [0.12, 1.18], [0, 1.19])], ['trim', new THREE.TorusGeometry(0.18, 0.04, 8, 28).rotateX(Math.PI / 2).translate(0, 0.78, 0)], ['trim', new THREE.TorusGeometry(0.255, 0.035, 8, 28).rotateX(Math.PI / 2).translate(0, 1.09, 0)],
    ['trim', horn([V(0, 1.15, 0), V(0, 1.68, 0)], [0.045, 0.045, 0.045, 0.004], 8, 8)], ['trim', horn([V(0, 1.32, 0), V(0.14, 1.36, 0), V(0.17, 1.6, 0)], [0.035, 0.04, 0.005], 12, 8)], ['trim', horn([V(0, 1.32, 0), V(-0.14, 1.36, 0), V(-0.17, 1.6, 0)], [0.035, 0.04, 0.005], 12, 8)], ['glow', ball(0.065, 1.3)]],
};
Object.values(KIT).forEach(list => list.unshift(['body', foot], ['glow', band]));

const men = Array(64).fill(null);
function build(p) {
  const side = p < 'a' ? 'w' : 'b', g = new THREE.Group();
  for (const [mat, geo] of KIT[p.toLowerCase()]) { const m = new THREE.Mesh(geo, teams[side][mat]); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  g.rotation.y = p.toLowerCase() === 'n' ? (side === 'w' ? Math.PI / 2 : -Math.PI / 2) - 0.45 : 0;
  g.scale.setScalar(1.08);
  g.userData.p = p; scene.add(g); return g;
}
function put(p, s) { const g = build(p); g.position.copy(at(s)); men[s] = g; return g; }
export function setBoard(b) {
  tweens.length = 0; busy = 0;
  scene.children.filter(o => o.userData.p && o.isGroup).forEach(o => scene.remove(o));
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
const HUE = { w: new THREE.Color('#ff9a78'), b: new THREE.Color('#4df0dc') };
function burst(pos, side, n = 110) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = 0.1 + Math.random() * 0.25, s = 0.6 + Math.random() * 1.5; spark(pos.x + Math.cos(a) * r, Math.random() * 1.1, pos.z + Math.sin(a) * r, Math.cos(a + 1) * s, 1.5 + Math.random() * 2.6, Math.sin(a + 1) * s, HUE[side], 0.7 + Math.random() * 0.7); }
}

// ---- İşaretler ----
const marks = new THREE.Group(); scene.add(marks);
const flat = (geo, color, opacity) => [geo.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false })];
const MARK = {
  last: flat(new THREE.PlaneGeometry(0.98, 0.98), '#ffc46b', 0.42), pick: flat(new THREE.PlaneGeometry(0.98, 0.98), '#ffffff', 0.55),
  move: flat(new THREE.CircleGeometry(0.17, 28), '#ff7a5c', 0.95), take: flat(new THREE.RingGeometry(0.39, 0.48, 36), '#ff5a3c', 1), check: flat(new THREE.CircleGeometry(0.5, 32), '#ff2f2f', 0.7),
};
MARK.move[1].depthTest = MARK.take[1].depthTest = false; // hedefler öndeki taşların arkasında kaybolmasın
export function setMarks(list) {
  marks.clear();
  list.forEach(([kind, s], i) => { const m = new THREE.Mesh(...MARK[kind]); m.position.copy(at(s, 0.008 + i * 0.0005)); m.renderOrder = kind === 'move' || kind === 'take' ? 5 : 1; marks.add(m); });
  wake();
}

// ---- Hareket ----
const tweens = [];
let busy = 0;
function tween(ms, step, done) { tweens.push({ t: 0, ms: calm ? 1 : ms, step, done }); wake(); }
const ease = u => u * u * (3 - 2 * u);
export function animate(m, before, after, done) {
  const g = men[m.f], side = before.t, start = g.position.clone(), end = at(m.t), kind = g.userData.p.toLowerCase();
  const victimAt = m.ep ? m.t + (side === 'w' ? -8 : 8) : m.t, victim = men[victimAt];
  busy++;
  const ms = 380 + start.distanceTo(end) * 55, lift = kind === 'n' ? 1.5 : victim ? 0.9 : 0.35;
  men[m.f] = null; men[victimAt] = null; men[m.t] = g;
  if (m.castle) {
    const right = m.t > m.f, rf = right ? m.f + 3 : m.f - 4, rt = right ? m.f + 1 : m.f - 1, r = men[rf], a = at(rf), b = at(rt);
    men[rf] = null; men[rt] = r;
    tween(ms + 200, u => { r.position.lerpVectors(a, b, ease(u)); r.position.y = Math.sin(u * Math.PI) * 1.9; });
  }
  tween(ms, u => {
    g.position.lerpVectors(start, end, ease(u)); g.position.y = Math.sin(u * Math.PI) * lift;
    if (!calm) spark(g.position.x + (Math.random() - 0.5) * 0.3, g.position.y + 0.12, g.position.z + (Math.random() - 0.5) * 0.3, 0, 0.25, 0, HUE[side], 0.55);
  }, () => {
    g.position.copy(end);
    if (victim) { // yakalanan taş su damlalarına dönüşür
      if (!calm) burst(at(victimAt), side === 'w' ? 'b' : 'w');
      tween(420, u => { victim.scale.set(1.08 * (1 - u), 1.08 * (1 - u * 0.4), 1.08 * (1 - u)); victim.rotation.y += 0.25; victim.position.y = u * 0.5; }, () => scene.remove(victim));
    }
    if (m.p) { scene.remove(g); put(after.b[m.t], m.t); if (!calm) burst(end, side, 80); }
    busy--; done && done();
  });
}
export const isBusy = () => busy > 0;
export function finale(side) { for (let i = 0; i < 64; i++) if (men[i] && (men[i].userData.p < 'a' ? 'w' : 'b') === side) { if (!calm) burst(men[i].position, side, 26); } wake(); }

// ---- Kamera ----
const cam = { side: 0, theta: 0, turn: 0, pitch: 0.95, zoom: 1, flat: false, menu: true }, eye = { theta: 0.5, pitch: 0.5, dist: 26, y: 0 };
let W = 1, H = 1;
export function resize() {
  W = innerWidth; H = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(W, H, false);
  camera.aspect = W / H; camera.updateProjectionMatrix();
  if (!cam.flat) cam.pitch = defaultPitch();
  wake();
}
const defaultPitch = () => (W < H * 0.8 ? 0.86 : 0.74);
export function view(o) {
  Object.assign(cam, o);
  if ('side' in o || 'menu' in o || 'flat' in o) { cam.turn = 0; cam.zoom = 1; cam.pitch = cam.flat ? 1.565 : defaultPitch(); }
  wake();
}
const probe = V();
function aim(theta, pitch, dist, y) {
  camera.position.set(Math.sin(theta) * Math.cos(pitch) * dist, y + Math.sin(pitch) * dist, Math.cos(theta) * Math.cos(pitch) * dist);
  camera.up.set(-Math.sin(theta) * Math.sin(pitch), Math.cos(pitch), -Math.cos(theta) * Math.sin(pitch));
  camera.lookAt(0, y, 0); camera.updateMatrixWorld();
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
  let theta, pitch, dist, y;
  if (cam.menu) { theta = Math.sin(time.value * 0.12) * 0.35; pitch = 0.2; dist = W < H ? 25 : 18; y = W < H ? 2.2 : 1.5; }
  else { theta = cam.side * Math.PI + cam.turn; pitch = cam.pitch; dist = fit(pitch) * cam.zoom; y = 0; }
  const k = calm ? 1 : 1 - Math.exp(-dt * 5.5);
  let d = ((theta - eye.theta) % TAU + TAU * 1.5) % TAU - Math.PI;
  eye.theta += d * k; eye.pitch += (pitch - eye.pitch) * k; eye.dist += (dist - eye.dist) * k; eye.y += (y - eye.y) * k;
  backdrop.rotation.y = eye.theta - (cam.menu ? 0 : cam.turn) * 0.8;
  sun.position.set(-5, 12, -3).applyAxisAngle(V(0, 1, 0), cam.side * Math.PI);
  aim(eye.theta, eye.pitch, eye.dist, eye.y);
  return Math.abs(d) + Math.abs(pitch - eye.pitch) + Math.abs(dist - eye.dist) > 0.01;
}

// ---- Dokunma ----
const ray = new THREE.Raycaster(), board = new THREE.Plane(V(0, 1, 0), 0);
function hits(x, y) {
  ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, 1 - y / H * 2), camera);
  const found = ray.intersectObjects(men.filter(Boolean), true)[0], p = ray.ray.intersectPlane(board, V());
  const piece = found ? men.indexOf(found.object.parent) : -1;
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
  if (touches.size === 1) { cam.turn -= dx * 0.007; if (!cam.flat) cam.pitch = Math.min(1.5, Math.max(0.35, cam.pitch + dy * 0.005)); }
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
  for (const l of lamps) l.position.y = -1.3 + Math.sin(time.value * 0.9 + l.userData.p) * 0.12;
  if (moveCamera(dt)) wake();
  renderer.render(scene, camera);
}
addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);
