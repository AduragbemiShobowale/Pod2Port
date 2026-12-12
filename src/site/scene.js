// Pod2Port — 3D scene: procedural cocoa pod, beans, container, Africa map.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import africa from './africa.json';

const C = {
  deep: 0x452719, cocoa: 0x7a4a32, forest: 0x285c35, terra: 0xa65e32,
  gold: 0xc6a15b, ivory: 0xf4ebdd, char: 0x1f1f1b,
};

/* ---------- small helpers ---------- */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function hash(x, y, z) { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  let r = 0;
  for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) for (let dz = 0; dz < 2; dz++) {
    r += hash(xi + dx, yi + dy, zi + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
  }
  return r;
}
const fbm = (x, y, z) => vnoise(x, y, z) * 0.6 + vnoise(x * 2.3, y * 2.3, z * 2.3) * 0.3 + vnoise(x * 5.1, y * 5.1, z * 5.1) * 0.1;

/* ---------- cocoa pod ---------- */
const POD_L = 3.0, POD_R = 0.8;
function podRadius(u) { return POD_R * Math.pow(Math.sin(Math.PI * u), 0.62 + 0.55 * (1 - u)); }
function podBendZ(u) { return 0.26 * Math.pow(1 - u, 2.6) - 0.04; }
function podSurface(u, v, out) {
  const base = podRadius(u);
  const ridge = 0.1 * Math.pow(0.5 + 0.5 * Math.cos(10 * v), 1.4);
  const furrow = -0.11 * Math.pow(0.5 + 0.5 * Math.cos(5 * v + Math.PI), 8);
  const y = (u - 0.5) * POD_L;
  const wart = (fbm(Math.cos(v) * 4.2, y * 4.2, Math.sin(v) * 4.2) - 0.5) * 0.11;
  const r = base * (1 + ridge + furrow + wart * Math.sin(Math.PI * u));
  out.set(r * Math.cos(v), y, r * Math.sin(v) + podBendZ(u));
  return { ridge, furrow, wart };
}

const cFurrow = new THREE.Color('#5e220c');
const cRidge = new THREE.Color('#e0a02a');
const cMid = new THREE.Color('#b85a1c');
const cStem = new THREE.Color('#8f8a3a');
const cTip = new THREE.Color('#6e3417');

function makePodHalf(side) {
  // side = +1 → x ≥ 0 half (v in [-π/2, π/2]); side = -1 → other half
  const v0 = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  const SU = 150, SV = 80;
  const pos = [], col = [], idx = [];
  const p = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i <= SU; i++) {
    const u = i / SU;
    for (let j = 0; j <= SV; j++) {
      const v = v0 + (j / SV) * Math.PI;
      const { ridge, furrow, wart } = podSurface(u, v, p);
      pos.push(p.x, p.y, p.z);
      const h = clamp(ridge / 0.1 * 0.75 + 0.25 + furrow / 0.11 + wart * 3);
      c.copy(cFurrow).lerp(cMid, sstep(0, 0.5, h)).lerp(cRidge, sstep(0.45, 1, h));
      c.lerp(cStem, sstep(0.8, 1, u) * 0.45).lerp(cTip, sstep(0.18, 0, u) * 0.6);
      const spot = fbm(u * 18, v * 3, 7.3);
      c.multiplyScalar(0.85 + spot * 0.3);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < SU; i++) for (let j = 0; j < SV; j++) {
    const a = i * (SV + 1) + j, b = a + SV + 1, cc = a + 1, d = b + 1;
    if (side > 0) idx.push(a, b, cc, b, d, cc); else idx.push(a, b, cc, b, d, cc);
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shell.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  shell.setIndex(idx);
  shell.computeVertexNormals();

  // cut face: plane x = 0, rows of [edgeA, rindA, centre, rindB, edgeB]
  const fp = [], fc = [], fi = [];
  const rindOut = new THREE.Color('#b8702a'), rindIn = new THREE.Color('#dcb36a'), pulpEdge = new THREE.Color('#d9c6a2'), pulp = new THREE.Color('#efe6d6');
  const T_LEN = 9;
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const N = 120;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    podSurface(u, -Math.PI / 2, e1);
    podSurface(u, Math.PI / 2, e2);
    const cz = podBendZ(u), y = (u - 0.5) * POD_L;
    const T = [0, 0.1, 0.2, 0.32, 0.5, 0.68, 0.8, 0.9, 1];
    const D = [0, 0, 0, 0.05, 0.13, 0.05, 0, 0, 0];
    const K = [rindOut, rindOut, rindIn, pulpEdge, pulp, pulpEdge, rindIn, rindOut, rindOut];
    const half = Math.abs(e2.z - e1.z) / 2;
    T.forEach((t, k) => {
      const z = lerp(e1.z, e2.z, t);
      const d = D[k] * Math.min(1, half / 0.35);
      fp.push(side * d, y, z);
      const kc = K[k].clone().lerp(rindOut, 1 - Math.min(1, half / 0.3));
      fc.push(kc.r, kc.g, kc.b);
    });
  }
  const W = T_LEN;
  for (let i = 0; i < N; i++) for (let k = 0; k < W - 1; k++) {
    const a = i * W + k, b = a + W;
    fi.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const face = new THREE.BufferGeometry();
  face.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  face.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
  face.setIndex(fi);
  face.computeVertexNormals();
  return { shell, face };
}

/* ---------- bean ---------- */
function makeBeanGeometry() {
  const g = new THREE.SphereGeometry(1, 28, 18);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // almond: long along x, flattened in z, slightly tapered at one end
    const taper = 1 - 0.18 * (v.x * 0.5 + 0.5);
    const crease = 1 - 0.08 * Math.exp(-Math.pow(v.y * 6, 2)) * (v.z > 0 ? 1 : 0.3);
    p.setXYZ(i, v.x * 0.15, v.y * 0.09 * taper * crease, v.z * 0.07 * taper);
  }
  g.computeVertexNormals();
  return g;
}

/* ---------- container textures ---------- */
function corrugated(w, h, bars, base, label) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const bw = w / bars;
  for (let i = 0; i < bars; i++) {
    const gr = g.createLinearGradient(i * bw, 0, (i + 1) * bw, 0);
    gr.addColorStop(0, 'rgba(0,0,0,.28)'); gr.addColorStop(0.35, 'rgba(255,230,190,.14)');
    gr.addColorStop(0.6, 'rgba(0,0,0,.05)'); gr.addColorStop(1, 'rgba(0,0,0,.32)');
    g.fillStyle = gr; g.fillRect(i * bw, 0, bw, h);
  }
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, w, h * 0.045); g.fillRect(0, h * 0.955, w, h * 0.045);
  if (label) {
    g.font = `800 ${h * 0.25}px Montserrat, Arial, sans-serif`;
    g.textBaseline = 'middle';
    const parts = [['POD', '#f4ebdd'], ['2', '#c6a15b'], ['PORT', '#f4ebdd']];
    let total = parts.reduce((s, [t]) => s + g.measureText(t).width, 0);
    let x = (w - total) / 2;
    for (const [t, c] of parts) { g.fillStyle = c; g.fillText(t, x, h * 0.46); x += g.measureText(t).width; }
    g.font = `600 ${h * 0.065}px Montserrat, Arial, sans-serif`;
    g.fillStyle = 'rgba(244,235,221,.85)';
    const tag = 'FROM AFRICAN PODS TO GLOBAL MARKETS';
    g.fillText(tag, (w - g.measureText(tag).width) / 2, h * 0.7);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function doorTex(w, h, base) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.18)' : 'rgba(255,230,190,.08)'; g.fillRect(0, (i * h) / 12, w, h / 12); }
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(w / 2 - 3, 0, 6, h);
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = '#9a9a92';
  [0.18, 0.36, 0.64, 0.82].forEach((f) => g.fillRect(w * f - 4, 20, 8, h - 40));
  g.fillStyle = '#c6a15b'; g.fillRect(w * 0.5 - 18, h * 0.55, 36, 22);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function labelSprite(text, sub, color = '#f4ebdd') {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(30,17,10,.82)';
  g.beginPath(); g.roundRect(8, 20, 496, 120, 60); g.fill();
  g.strokeStyle = 'rgba(198,161,91,.8)'; g.lineWidth = 3; g.stroke();
  g.fillStyle = color; g.font = '800 46px Montserrat, Arial'; g.textBaseline = 'middle';
  g.fillText(text, 44, sub ? 66 : 80);
  if (sub) { g.fillStyle = '#c6a15b'; g.font = '600 26px Poppins, Arial'; g.fillText(sub, 46, 108); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.scale.set(0.9, 0.28, 1); s.renderOrder = 10;
  return s;
}

/* ---------- build ---------- */
export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.38;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, 9);

  const key = new THREE.DirectionalLight(0xffe0b5, 2.1); key.position.set(-4, 5, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xd9a85a, 2.2); rim.position.set(5, 2, -5); scene.add(rim);
  const fill = new THREE.HemisphereLight(0xffe9cc, 0x2a160c, 0.5); scene.add(fill);

  /* pod */
  const podGroup = new THREE.Group(); scene.add(podGroup);
  const shellMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.5, sheen: 0.15, sheenColor: new THREE.Color('#ffcf8a'), transparent: true });
  const faceMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, transparent: true, color: 0xd8d0c4 });
  const halves = [1, -1].map((side) => {
    const { shell, face } = makePodHalf(side);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(shell, shellMat), new THREE.Mesh(face, faceMat));
    podGroup.add(g);
    return g;
  });
  // stem
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, POD_L / 2 - 0.08, podBendZ(1)), new THREE.Vector3(0.02, POD_L / 2 + 0.14, -0.02), new THREE.Vector3(0.1, POD_L / 2 + 0.36, -0.08),
  ]);
  const stem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 16, 0.06, 10), new THREE.MeshStandardMaterial({ color: 0x5b4a22, roughness: 0.8, transparent: true }));
  halves[1].add(stem);

  /* beans */
  const BEANS = 40;
  const beanMat = new THREE.MeshPhysicalMaterial({ transparent: true, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.25, sheen: 0.6, sheenColor: new THREE.Color('#fff4e0') });
  const beans = new THREE.InstancedMesh(makeBeanGeometry(), beanMat, BEANS);
  beans.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(beans);
  const pulpCol = new THREE.Color('#f6eee2');
  const rejectIdx = [3, 11, 17, 26, 33, 38];
  const beanData = [];
  for (let i = 0; i < BEANS; i++) {
    const row = i % 5, k = Math.floor(i / 5);
    const u = 0.2 + (k / 7) * 0.6;
    const phi = row * (Math.PI * 2 / 5) + (k % 2) * 0.6;
    const R = podRadius(u) * 0.42;
    const inPod = new THREE.Vector3(Math.cos(phi) * R, (u - 0.5) * POD_L, Math.sin(phi) * R + podBendZ(u));
    const qPod = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -phi, 0.9 + (k % 3) * 0.2));
    const col = i % 8, r = Math.floor(i / 8);
    const grid = new THREE.Vector3((col - 3.5) * 0.36, (2 - r) * 0.3, 0);
    const qGrid = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25 + (hash(i, 1, 2) - 0.5) * 0.3, (hash(i, 3, 1) - 0.5) * 0.5, (hash(i, 2, 9) - 0.5) * 0.5));
    const rej = rejectIdx.includes(i), rejN = rejectIdx.indexOf(i);
    const dry = new THREE.Color('#4a2414').offsetHSL((hash(i, 4, 4) - 0.5) * 0.03, 0, (hash(i, 5, 5) - 0.5) * 0.06);
    const bad = new THREE.Color(i % 2 ? '#6c6862' : '#56613f');
    beanData.push({ inPod, qPod, grid, qGrid, rej, rejN, dry, bad, seed: hash(i, 9, 9) });
  }

  /* container */
  const contGroup = new THREE.Group(); scene.add(contGroup);
  const sideT = corrugated(1024, 420, 42, '#a65e32', true);
  const backT = corrugated(1024, 420, 42, '#a65e32', false);
  const endT = doorTex(420, 440, '#9a5530');
  const roofT = corrugated(1024, 400, 30, '#8f4f2a', false);
  const mats = [
    new THREE.MeshStandardMaterial({ map: endT, roughness: 0.6, metalness: 0.3, transparent: true }),
    new THREE.MeshStandardMaterial({ map: endT, roughness: 0.6, metalness: 0.3, transparent: true }),
    new THREE.MeshStandardMaterial({ map: roofT, roughness: 0.6, metalness: 0.3, transparent: true }),
    new THREE.MeshStandardMaterial({ color: 0x3a2112, roughness: 0.9, transparent: true }),
    new THREE.MeshStandardMaterial({ map: sideT, roughness: 0.55, metalness: 0.3, transparent: true }),
    new THREE.MeshStandardMaterial({ map: backT, roughness: 0.55, metalness: 0.3, transparent: true }),
  ];
  const container = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.03, 0.98), mats);
  contGroup.add(container);
  // corner castings
  const castMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.7, metalness: 0.4, transparent: true });
  for (const x of [-1.19, 1.19]) for (const y of [-0.5, 0.5]) for (const z of [-0.48, 0.48]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), castMat); m.position.set(x, y, z); contGroup.add(m);
  }

  /* Africa map */
  const mapGroup = new THREE.Group(); scene.add(mapGroup);
  const MS = 0.0195;
  const shapes = SVGLoader.createShapes(new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${africa.d}"/></svg>`).paths[0]);
  const capMat = new THREE.MeshStandardMaterial({ color: 0x1f4a2a, roughness: 0.75, metalness: 0.05, transparent: true });
  const sideMat = new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.4, metalness: 0.55, transparent: true });
  const mapInner = new THREE.Group();
  mapInner.scale.set(MS, -MS, MS);
  mapInner.position.set(-100 * MS, 100 * MS, 0);
  mapGroup.add(mapInner);
  const geo = new THREE.ExtrudeGeometry(shapes, { depth: 6, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.4, bevelSegments: 2, curveSegments: 4 });
  mapInner.add(new THREE.Mesh(geo, [sideMat, sideMat]));
  // green top cap as separate flat shape slightly above (keeps side gold, top green)
  const capGroup = new THREE.Group();
  capGroup.scale.set(MS, -MS, MS); capGroup.position.copy(mapInner.position);
  const cap = new THREE.Mesh(new THREE.ShapeGeometry(shapes, 4), capMat);
  cap.position.z = 0.7; capGroup.add(cap); mapGroup.add(capGroup);
  // Nigeria highlight
  const ngShapes = SVGLoader.createShapes(new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${africa.nigeria}"/></svg>`).paths[0]);
  const ngMat = new THREE.MeshStandardMaterial({ color: 0x8a4522, roughness: 0.6, metalness: 0.1, transparent: true });
  const ng = new THREE.Mesh(new THREE.ExtrudeGeometry(ngShapes, { depth: 3, bevelEnabled: false, curveSegments: 4 }), ngMat);
  ng.position.z = -3.6; mapInner.add(ng);
  // (MS,-MS,-MS) is a 180° turn about x: the extrusion's z=0 cap faces the camera and the body goes back
  mapInner.scale.z = -MS;
  const mapPt = (p, z = 0) => new THREE.Vector3((p[0] - 100) * MS, -(p[1] - 100) * MS, z);
  // pin
  const pinMat = new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.3, metalness: 0.7, emissive: 0x6b4a10, emissiveIntensity: 0.4, transparent: true });
  const pin = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 20), pinMat); cone.rotation.x = -Math.PI / 2; cone.position.z = 0.15;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16), pinMat); head.position.z = 0.32;
  pin.add(cone, head);
  const akure = mapPt(africa.akure, 0.09);
  pin.position.copy(akure); mapGroup.add(pin);
  const ringMat = new THREE.MeshBasicMaterial({ color: C.gold, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.11, 40), ringMat);
  ring.position.copy(akure).setZ(0.095); mapGroup.add(ring);
  const lagosDot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), pinMat);
  lagosDot.position.copy(mapPt(africa.lagos, 0.2)); mapGroup.add(lagosDot);
  const akLabel = labelSprite('AKURE', 'Pod2Port hub'); akLabel.position.copy(akure).add(new THREE.Vector3(0.95, 0.42, 0.45)); mapGroup.add(akLabel);
  const lgLabel = labelSprite('LAGOS', 'Export port'); lgLabel.position.copy(mapPt(africa.lagos)).add(new THREE.Vector3(-0.55, -0.42, 0.45)); mapGroup.add(lgLabel);
  // route
  const rp = africa.route.map((p, i) => mapPt(p, 0.16 + Math.sin((i / (africa.route.length - 1)) * Math.PI) * 0.06));
  const last = rp[rp.length - 1], prev = rp[rp.length - 2];
  rp.push(last.clone().add(last.clone().sub(prev).multiplyScalar(0.6)).setZ(0.45));
  const route = new THREE.CatmullRomCurve3(rp, false, 'catmullrom', 0.4);
  const routeGeo = new THREE.TubeGeometry(route, 260, 0.022, 8);
  const routeMat = new THREE.MeshStandardMaterial({ color: C.gold, emissive: C.gold, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.4, transparent: true });
  const routeMesh = new THREE.Mesh(routeGeo, routeMat); mapGroup.add(routeMesh);
  const routeCount = routeGeo.index.count;
  // a small container travelling along the route
  const mini = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.11), new THREE.MeshStandardMaterial({ color: C.terra, roughness: 0.5, metalness: 0.3, transparent: true }));
  mapGroup.add(mini);

  /* dust */
  const DUST = 260;
  const dpos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) { dpos[i * 3] = (Math.random() - 0.5) * 16; dpos[i * 3 + 1] = (Math.random() - 0.5) * 10; dpos[i * 3 + 2] = (Math.random() - 0.5) * 6 - 1; }
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 64;
  const dg = dot.getContext('2d'); const rg = dg.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,220,150,1)'); rg.addColorStop(1, 'rgba(255,220,150,0)'); dg.fillStyle = rg; dg.fillRect(0, 0, 64, 64);
  const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ size: 0.06, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  scene.add(dust);

  /* ---------- per-frame update ---------- */
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
  const podQ = new THREE.Quaternion(), worldQ = new THREE.Quaternion();
  const gridCenter = new THREE.Vector3(), contPos = new THREE.Vector3();
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  window.addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; });

  function setOpacity(list, o, solid = o > 0.6) { for (const m of list) { m.opacity = o; m.depthWrite = solid; } }

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  resize();

  function update(s, time, dt) {
    const mobile = camera.aspect < 0.85;
    const lx = mobile ? 0 : 1, my = mobile ? s.mY : 0, sm = mobile ? s.mS : 1;
    mouse.sx = lerp(mouse.sx, mouse.x, 1 - Math.exp(-dt * 3)); mouse.sy = lerp(mouse.sy, mouse.y, 1 - Math.exp(-dt * 3));
    camera.position.x = mouse.sx * 0.5; camera.position.y = -mouse.sy * 0.35;
    camera.lookAt(0, 0, 0);

    /* pod */
    const spinW = Math.max(clamp(1 - s.split * 1.4), s.final);
    const spin = (time * 0.32) % (Math.PI * 2);
    podGroup.position.set(s.podX * lx, s.podY + my, 0);
    podGroup.scale.setScalar(s.podS * sm);
    podGroup.rotation.set(0.12 + Math.sin(time * 0.6) * 0.03, lerp(-0.25, spin, spinW), s.tilt + Math.sin(time * 0.8) * 0.025);
    const sp = clamp(s.split);
    halves[0].position.x = sp * 1.0 + s.podFade * 2.2; halves[0].rotation.y = sp * 1.15;
    halves[1].position.x = -sp * 1.0 - s.podFade * 2.2; halves[1].rotation.y = -sp * 1.15;
    halves[0].position.y = halves[1].position.y = -s.podFade * 0.8;
    // dim: the pod sits faintly behind text in the later, text-heavy sections
    const dimK = 1 - clamp(s.dim) * (mobile ? 0.88 : 0.5);
    const podO = clamp(1 - s.podFade) * dimK;
    // keep depth while only dimmed, or the cut faces show through the shell
    setOpacity([shellMat, faceMat, stem.material], podO, clamp(1 - s.podFade) > 0.6);
    podGroup.visible = podO > 0.01;
    podGroup.updateMatrixWorld();

    /* beans */
    podGroup.matrixWorld.decompose(tmpV, podQ, tmpS);
    gridCenter.set(s.gridX * lx, mobile ? 1.45 : 0.15, 0.6);
    contPos.set(s.contX * lx, mobile ? 1.4 : -0.1, 0);
    const gridS = mobile ? 0.5 : 1;
    const dryness = clamp(s.brown);
    beanMat.roughness = lerp(0.3, 0.62, dryness); beanMat.clearcoat = lerp(0.8, 0.08, dryness); beanMat.sheen = lerp(0.6, 0.1, dryness);
    const showBeans = s.split > 0.02 || s.grid > 0 || s.orbit > 0.01;
    const orb = clamp(s.orbit);
    beanMat.opacity = lerp(1, dimK, orb); beanMat.depthWrite = true;
    beans.visible = showBeans;
    for (let i = 0; i < BEANS; i++) {
      const b = beanData[i];
      // in pod (world)
      const spread = 1 + sp * 0.15;
      const p = tmpV.copy(b.inPod).multiply(new THREE.Vector3(spread, 1, spread));
      p.y += Math.sin(time * 1.2 + b.seed * 9) * 0.02 * sp;
      podGroup.localToWorld(p);
      let q = tmpQ.copy(podQ).multiply(b.qPod);
      let scale = s.podS * sm * (0.3 + 0.7 * sstep(0, 0.6, s.split + s.grid));
      // grid
      const g = sstep(b.seed * 0.25, 0.75 + b.seed * 0.25, s.grid);
      const gp = b.grid.clone().multiplyScalar(gridS).add(gridCenter);
      gp.z += Math.sin(time + b.seed * 6) * 0.03;
      if (b.rej) {
        const r = sstep(0, 1, s.reject);
        const out = new THREE.Vector3(4.9 * 0.36, (2.4 - b.rejN * 0.62) * 0.3, -0.1).multiplyScalar(gridS).add(gridCenter);
        gp.lerp(out, r); gp.z += Math.sin(r * Math.PI) * 0.5;
      }
      p.lerp(gp, g);
      worldQ.copy(b.qGrid);
      if (g > 0) q.slerp(worldQ, g);
      scale = lerp(scale, gridS * (b.rej ? lerp(1, 0.75, s.reject) : 1), g);
      // into container
      const c = sstep(b.seed * 0.3, 0.7 + b.seed * 0.3, s.cont);
      if (c > 0) {
        const cp = contPos.clone().add(new THREE.Vector3((b.seed - 0.5) * 1.2 * sm, (hash(i, 7, 7) - 0.5) * 0.3, 0.1));
        p.lerp(cp, c);
        scale *= 1 - c;
      }
      if (b.rej) scale *= 1 - sstep(0.1, 0.5, s.cont);
      // orbit: the beans come back and circle the whole pod
      if (orb > 0) {
        const o = sstep(b.seed * 0.35, 0.65 + b.seed * 0.35, orb);
        const ang = (i / BEANS) * Math.PI * 2 + time * (0.25 + b.seed * 0.1);
        const rad = (1.3 + (b.seed - 0.5) * 0.4) * s.podS * sm;
        const op = new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang * 2 + b.seed * 6) * 0.12 * s.podS * sm, Math.sin(ang) * rad * 0.45);
        op.applyAxisAngle(new THREE.Vector3(0, 0, 1), -0.35).add(podGroup.position);
        p.lerp(op, o);
        if (o > 0) q.slerp(tmpQ.setFromAxisAngle(new THREE.Vector3(0.3, 1, 0.2).normalize(), ang * 1.5 + b.seed * 9), o);
        scale = lerp(scale, 0.8 * s.podS * sm, o);
      }
      tmpM.compose(p, q, tmpS.setScalar(Math.max(scale, 0.0001)));
      beans.setMatrixAt(i, tmpM);
      tmpC.copy(pulpCol).lerp(b.dry, dryness);
      if (b.rej) tmpC.lerp(b.bad, sstep(0.4, 1, dryness) * 0.9);
      beans.setColorAt(i, tmpC);
    }
    beans.instanceMatrix.needsUpdate = true; beans.instanceColor.needsUpdate = true;

    /* container */
    const cIn = sstep(0, 0.45, s.cont);
    const toMap = clamp(s.map);
    const contVisible = cIn * (1 - sstep(0.85, 1, toMap)) * (1 - s.final);
    contGroup.visible = contVisible > 0.01;
    contGroup.position.copy(contPos).add(new THREE.Vector3(0, (1 - cIn) * -1.5, 0));
    contGroup.rotation.set(0.28 + mouse.sy * 0.1, -0.55 + mouse.sx * 0.3 + Math.sin(time * 0.4) * 0.05, 0);
    contGroup.scale.setScalar(sm * (0.6 + 0.4 * cIn) * lerp(1, 0.1, sstep(0, 0.9, toMap)));
    setOpacity([...mats, castMat], contVisible);

    /* map */
    const mo = clamp(s.map) * (1 - s.final);
    mapGroup.visible = mo > 0.01;
    const mScale = mobile ? 0.44 : 1;
    mapGroup.position.set(s.mapX * lx, (mobile ? 1.5 : -0.15) + (1 - mo) * -0.8, 0);
    mapGroup.scale.setScalar(mScale * (0.85 + 0.15 * mo));
    mapGroup.rotation.set(lerp(-1.25, -0.42, sstep(0, 1, mo)) - mouse.sy * 0.08, mouse.sx * 0.12, lerp(0.3, 0.05, mo));
    setOpacity([capMat, sideMat, ngMat, pinMat, routeMat, mini.material], mo);
    ringMat.opacity = mo * (1 - ((time * 0.8) % 1));
    ring.scale.setScalar(1 + ((time * 0.8) % 1) * 3);
    akLabel.material.opacity = lgLabel.material.opacity = sstep(0.6, 1, mo);
    const rt = clamp(s.route);
    routeGeo.setDrawRange(0, Math.floor((routeCount * rt) / 3) * 3);
    const along = route.getPointAt(Math.max(0.001, rt * 0.999));
    const tan = route.getTangentAt(Math.max(0.001, rt * 0.999));
    mini.position.copy(along).add(new THREE.Vector3(0, 0, 0.06));
    mini.rotation.z = Math.atan2(tan.y, tan.x);
    mini.visible = rt > 0.01 && rt < 0.995;

    /* dust */
    dust.rotation.y = time * 0.01;
    dust.position.y = Math.sin(time * 0.2) * 0.2;

    renderer.render(scene, camera);
  }

  return { update, resize, renderer };
}
