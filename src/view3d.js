// 3D view of the game world. The game logic stays in game.js and hands this
// module a snapshot every frame; labels and HUD are drawn on the 2D canvas on top.
import * as THREE from '../vendor/three.module.min.js';

const TAU = Math.PI * 2;
const TILT = 0.78;                // camera angle from straight down, in radians
const FOV = 40;
const SECTOR_HUES = [228, 268, 195, 330, 160, 20, 290, 210];

let renderer, scene, camera;
let ok = false;
let vw = 0, vh = 0, ppu = 1;
let worldId = -1, stationKey = '', padKey = '';
const tmp = new THREE.Vector3();
const dummy = new THREE.Object3D();
const UP = new THREE.Vector3(0, 1, 0);

const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };

// low-poly lump with the same offset on shared corners, so faces stay closed
function lumpy(detail, amount) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const key = Math.round(x * 1000) + ',' + Math.round(y * 1000) + ',' + Math.round(z * 1000);
    let s = seen.get(key);
    if (!s) { s = 1 + (Math.random() - 0.5) * amount; seen.set(key, s); }
    p.setXYZ(i, x * s, y * s, z * s);
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- shared shapes
const G = {};
const M = {};
function makeShared() {
  G.sphere = new THREE.SphereGeometry(1, 24, 16);
  G.sphereLo = new THREE.SphereGeometry(1, 12, 8);
  G.cyl = new THREE.CylinderGeometry(1, 1, 1, 24);
  G.box = new THREE.BoxGeometry(1, 1, 1);
  G.cone = new THREE.ConeGeometry(1, 1, 16);
  G.rocks = [lumpy(1, 0.45), lumpy(1, 0.55), lumpy(1, 0.4)];
  G.scrap = new THREE.TorusGeometry(8, 3.6, 6, 8);
  G.ore = lumpy(0, 0.35); G.ore.scale(10, 10, 10);
  G.ice = new THREE.BoxGeometry(15, 15, 15);
  G.crystal = new THREE.OctahedronGeometry(9); G.crystal.scale(1, 1.7, 1);
  G.gift = new THREE.BoxGeometry(18, 16, 18);
  G.ribA = new THREE.BoxGeometry(18.8, 16.8, 4.5);
  G.ribB = new THREE.BoxGeometry(4.5, 16.8, 18.8);
  G.bow = new THREE.SphereGeometry(4.2, 10, 8); G.bow.translate(0, 10, 0);
  G.spike = new THREE.OctahedronGeometry(1);

  M.white = lam('#f4f6fb');
  M.grey = lam('#9aa7bd');
  M.dark = lam('#24365e');
  M.orange = lam('#ff8a5c');
  M.cyan = lam('#35c8f5', { emissive: '#0b5a78' });
  M.glass = lam('#9be8ff', { transparent: true, opacity: 0.55 });
  M.yellow = lam('#ffd84d');
  M.rock = lam('#a9826a', { flatShading: true });
  M.scrap = lam('#c3ccdb', { flatShading: true });
  M.ore = lam('#c98a4e', { flatShading: true, emissive: '#3a1d08' });
  M.ice = lam('#a9ecff', { transparent: true, opacity: 0.85, emissive: '#1a5a70' });
  M.crystal = lam('#c98bff', { flatShading: true, emissive: '#5a2a90' });
  M.gift = lam('#ff5d73');
  M.ribbon = lam('#ffd84d', { emissive: '#6a5200' });
  M.eye = basic('#ffffff');
  M.pupil = basic('#1c2444');
  M.flame = basic('#ffb02e');
  M.bullet = basic('#fff36b');
}

// ---------------------------------------------------------------- scene parts
let stars, nebulae = [], planet, planetRing, border;
let wallMat, domeMat, doors = [], padFrame, padSolid;
let station, bubble, bubbleRing, coreRing, padGroup, padDisc, padRing, padProgress, moduleSpin = [];
let playerG, flame, shieldMesh, droneG;
let inst = {};
let rockMeshes = [], foeObjs = [], zoneObjs = [], bulletPool = [];
let partPoints, partPos, partCol;
const MAX_PARTS = 340, MAX_ITEMS = 420;
const colorCache = new Map();
function col(css) {
  let c = colorCache.get(css);
  if (!c) { c = new THREE.Color(css); colorCache.set(css, c); }
  return c;
}

function nebulaTexture(hue) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  for (let i = 0; i < 10; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, r = 90 + Math.random() * 130;
    const h = hue + (Math.random() * 105 - 35);
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, `hsla(${h},80%,60%,0.13)`);
      gr.addColorStop(1, `hsla(${h},80%,60%,0)`);
      g.fillStyle = gr;
      g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildStatic() {
  scene.add(new THREE.HemisphereLight('#dff0ff', '#2a2a66', 2.0));
  const sun = new THREE.DirectionalLight('#ffffff', 2.2);
  sun.position.set(300, 700, 350);
  scene.add(sun);

  // stars at many depths below the play plane: moving the camera gives real parallax
  const n = 1600, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 12000;
    pos[i * 3 + 1] = -300 - Math.random() * 2600;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 12000;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 7, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false }));
  stars.frustumCulled = false;
  scene.add(stars);

  for (const [y, rep, op] of [[-900, 5, 0.7], [-1900, 3, 0.55]]) {
    const m = new THREE.MeshBasicMaterial({ transparent: true, opacity: op, depthWrite: false });
    const p = mesh(new THREE.PlaneGeometry(16000, 16000), m, 0, y, 0);
    p.rotation.x = -Math.PI / 2;
    p.userData.rep = rep;
    p.renderOrder = -2;
    nebulae.push(p);
    scene.add(p);
  }

  planet = mesh(new THREE.SphereGeometry(330, 40, 24), lam('#c07a6a'));
  planetRing = mesh(new THREE.RingGeometry(430, 600, 72), basic('#e8c9a0', { transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
  planetRing.rotation.set(-Math.PI / 2 + 0.35, 0, 0.25);
  planet.add(planetRing);
  scene.add(planet);

  // player
  playerG = new THREE.Group();
  const body = new THREE.Group();
  const legs = [], arms = [];
  for (const sx of [-6, 6]) {
    const hip = new THREE.Group(); hip.position.set(sx, 17, 0);
    hip.add(mesh(new THREE.CapsuleGeometry(5, 9, 4, 10), M.white, 0, -8, 0));
    const foot = mesh(G.sphereLo, M.grey, 0, -14.5, 1.5); foot.scale.set(5.6, 4, 7);
    hip.add(foot);
    legs.push(hip); body.add(hip);
  }
  body.add(mesh(new THREE.CapsuleGeometry(11, 11, 6, 14), M.white, 0, 27, 0));
  const stripe = mesh(G.cyl, M.orange, 0, 24, 0); stripe.scale.set(11.4, 3.2, 11.4); body.add(stripe);
  for (const sx of [-15, 15]) {
    const sh = new THREE.Group(); sh.position.set(sx, 33, 0);
    const arm = mesh(new THREE.CapsuleGeometry(4, 9, 4, 8), M.white, 0, -7, 0);
    sh.add(arm);
    sh.rotation.z = sx > 0 ? 0.25 : -0.25;
    arms.push(sh); body.add(sh);
  }
  const helmet = mesh(G.sphere, M.white, 0, 45, 0); helmet.scale.setScalar(12.5); body.add(helmet);
  const visor = mesh(G.sphere, new THREE.MeshStandardMaterial({ color: '#24365e', roughness: 0.15, metalness: 0.3 }), 0, 45.5, 5.5);
  visor.scale.set(9.5, 8, 8.6); body.add(visor);
  const pack = mesh(G.box, M.grey, 0, 27, -12.5); pack.scale.set(18, 20, 9); body.add(pack);
  const tank = mesh(G.cyl, M.cyan, 0, 28, -18.5); tank.scale.set(4.4, 16, 4.4); body.add(tank);
  flame = mesh(G.cone, M.flame, 0, 7, -13); flame.rotation.x = Math.PI; flame.scale.set(5, 18, 5); body.add(flame);
  body.scale.setScalar(0.82);
  playerG.add(body);
  playerG.userData.body = body;
  playerG.userData.legs = legs;
  playerG.userData.arms = arms;
  const hammer = new THREE.Group(); hammer.position.set(0, -15, 0);
  const handle = mesh(G.box, lam('#b07a45'), 0, 0, 8); handle.scale.set(2.6, 2.6, 18);
  const head = mesh(G.box, M.grey, 0, 0, 17); head.scale.set(11, 6.5, 6.5);
  hammer.add(handle, head); arms[1].add(hammer);
  playerG.userData.hammer = hammer;
  shieldMesh = mesh(G.sphere, basic('#8cbeff', { transparent: true, opacity: 0.22, depthWrite: false }), 0, 22, 0);
  shieldMesh.scale.setScalar(30);
  playerG.add(shieldMesh);
  scene.add(playerG);

  // drone
  droneG = new THREE.Group();
  const saucer = mesh(G.sphere, M.grey); saucer.scale.set(15, 4.5, 15);
  const dome = mesh(G.sphere, M.glass, 0, 3, 0); dome.scale.setScalar(7);
  const lamp = mesh(G.sphereLo, basic('#7ee58a'), 0, -4, 0); lamp.scale.setScalar(3);
  droneG.add(saucer, dome, lamp);
  scene.add(droneG);

  // items, instanced: one draw call per kind
  const mk = (g, m) => { const o = new THREE.InstancedMesh(g, m, MAX_ITEMS); o.frustumCulled = false; o.count = 0; scene.add(o); return o; };
  inst.scrap = [mk(G.scrap, M.scrap)];
  inst.ore = [mk(G.ore, M.ore)];
  inst.ice = [mk(G.ice, M.ice)];
  inst.crystal = [mk(G.crystal, M.crystal)];
  inst.gift = [mk(G.gift, M.gift), mk(G.ribA, M.ribbon), mk(G.ribB, M.ribbon), mk(G.bow, M.ribbon)];

  for (let i = 0; i < 8; i++) {
    const b = mesh(G.sphereLo, M.bullet); b.scale.setScalar(6); b.visible = false;
    bulletPool.push(b); scene.add(b);
  }

  // particles
  partPos = new Float32Array(MAX_PARTS * 3);
  partCol = new Float32Array(MAX_PARTS * 3);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(partPos, 3));
  pg.setAttribute('color', new THREE.BufferAttribute(partCol, 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  const dg = dot.getContext('2d'), grd = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, '#fff'); grd.addColorStop(0.5, 'rgba(255,255,255,0.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  dg.fillStyle = grd; dg.fillRect(0, 0, 32, 32);
  const dotTex = new THREE.CanvasTexture(dot);
  stars.material.map = dotTex; stars.material.size = 11; stars.material.needsUpdate = true;
  partPoints = new THREE.Points(pg, new THREE.PointsMaterial({ map: dotTex, size: 20, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  partPoints.frustumCulled = false;
  scene.add(partPoints);

  // station frame (filled by rebuildStation)
  station = new THREE.Group();
  scene.add(station);
  bubble = mesh(new THREE.SphereGeometry(1, 48, 24), basic('#8fe0ff', { transparent: true, opacity: 0.13, depthWrite: false }));
  bubble.renderOrder = 3;
  bubbleRing = mesh(new THREE.TorusGeometry(1, 0.012, 6, 96), basic('#c8f5ff', { transparent: true, opacity: 0.8 }));
  bubbleRing.rotation.x = Math.PI / 2;
  scene.add(bubble, bubbleRing);

  padGroup = new THREE.Group();
  padDisc = mesh(new THREE.CircleGeometry(34, 40), basic('#ffffff', { transparent: true, opacity: 0.18, depthWrite: false }), 0, 1, 0);
  padDisc.rotation.x = -Math.PI / 2;
  padRing = mesh(new THREE.TorusGeometry(34, 1.8, 6, 48), basic('#ffffff'), 0, 2, 0);
  padRing.rotation.x = Math.PI / 2;
  padProgress = mesh(new THREE.BufferGeometry(), basic('#7ee58a', { side: THREE.DoubleSide }), 0, 3, 0);
  padProgress.rotation.x = -Math.PI / 2;
  padFrame = mesh(new THREE.CylinderGeometry(30, 30, 1, 10, 3, true), basic('#ffd84d', { wireframe: true }));
  padSolid = mesh(new THREE.CylinderGeometry(26, 26, 1, 20), lam('#ffffff', { transparent: true, opacity: 0.8 }));
  padGroup.add(padDisc, padRing, padProgress, padFrame, padSolid);
  scene.add(padGroup);
}

function moduleMesh(m) {
  const g = new THREE.Group();
  const mat = lam(m.color);
  const base = mesh(G.cyl, mat, 0, 0, 0); base.scale.set(30, 18, 30);
  const rim = mesh(G.cyl, M.white, 0, -8, 0); rim.scale.set(33, 5, 33);
  g.add(base, rim);
  let spin = null, speed = 0;
  if (m.id === 'oxygen') {
    const t = mesh(G.sphere, M.glass, 0, 18, 0); t.scale.setScalar(20); g.add(t);
    const c = mesh(G.sphere, M.cyan, 0, 18, 0); c.scale.setScalar(10); g.add(c);
  } else if (m.id === 'recycler') {
    spin = mesh(new THREE.TorusGeometry(15, 5, 8, 6), lam('#3fae52', { flatShading: true }), 0, 16, 0);
    spin.rotation.x = Math.PI / 2; speed = 1.2; g.add(spin);
  } else if (m.id === 'radar') {
    const mast = mesh(G.cyl, M.grey, 0, 17, 0); mast.scale.set(3, 18, 3); g.add(mast);
    spin = new THREE.Group(); spin.position.y = 28;
    const dish = mesh(new THREE.ConeGeometry(17, 9, 20, 1, true), lam('#f4f6fb', { side: THREE.DoubleSide }));
    dish.rotation.x = -Math.PI / 2 - 0.5; spin.add(dish); speed = 1.6; g.add(spin);
  } else if (m.id === 'turret') {
    spin = new THREE.Group(); spin.position.y = 16;
    const head = mesh(G.sphere, M.grey); head.scale.setScalar(13);
    const barrel = mesh(G.cyl, M.dark, 0, 2, 16); barrel.rotation.x = Math.PI / 2; barrel.scale.set(3.4, 26, 3.4);
    spin.add(head, barrel); speed = 0.7; g.add(spin);
  } else if (m.id === 'shield') {
    spin = mesh(new THREE.IcosahedronGeometry(16, 0), lam('#bcd0ff', { flatShading: true, transparent: true, opacity: 0.8, emissive: '#2a3f8a' }), 0, 30, 0);
    speed = 1; g.add(spin);
  } else if (m.id === 'drone') {
    const pad = mesh(G.cyl, M.dark, 0, 10, 0); pad.scale.set(22, 3, 22); g.add(pad);
    const h = mesh(new THREE.TorusGeometry(14, 2, 6, 24), M.yellow, 0, 12, 0); h.rotation.x = Math.PI / 2; g.add(h);
  } else if (m.id === 'gate') {
    spin = new THREE.Group(); spin.position.y = 40;
    spin.add(mesh(new THREE.TorusGeometry(27, 5, 10, 36), lam('#ff8ad1', { emissive: '#8a1f5f' })));
    spin.add(mesh(new THREE.CircleGeometry(24, 32), basic('#ffd0f0', { transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })));
    speed = 2; g.add(spin);
  }
  const light = mesh(G.sphereLo, basic('#7ee58a'), 24, 10, 0); light.scale.setScalar(3.5); g.add(light);
  if (spin) moduleSpin.push({ o: spin, speed });
  return g;
}

function rebuildStation(D) {
  station.clear();
  moduleSpin = [];
  // the whole deck under the air bubble is the station: floor, low rim wall, eight wide gates
  const R = D.bubbleR, GATES = 8, GAP = 0.21, WH = 22, seg = TAU / GATES;
  const hull = mesh(G.cyl, M.white, 0, -10, 0); hull.scale.set(R + 8, 16, R + 8);
  const hub = mesh(G.cyl, M.grey, 0, -22, 0); hub.scale.set(R * 0.7, 10, R * 0.7);
  const floor = mesh(new THREE.CircleGeometry(R + 2, 64), lam('#c9d4ea'), 0, -1.8, 0); floor.rotation.x = -Math.PI / 2;
  const inner = mesh(new THREE.CircleGeometry(84, 48), lam('#dfe6f5'), 0, -1.5, 0); inner.rotation.x = -Math.PI / 2;
  const stripe = mesh(new THREE.RingGeometry(47, 53, 48), lam('#ffb59a'), 0, -1.2, 0); stripe.rotation.x = -Math.PI / 2;
  const edge = mesh(new THREE.RingGeometry(84, 88, 48), lam('#ff8a5c'), 0, -1.3, 0); edge.rotation.x = -Math.PI / 2;
  station.add(hull, hub, floor, inner, stripe, edge);
  wallMat = lam('#f4f6fb', { side: THREE.DoubleSide, transparent: true });
  const topMat = lam('#ff8a5c', { side: THREE.DoubleSide });
  doors = [];
  for (let i = 0; i < GATES; i++) {
    const c = (i + 0.5) * seg, h = seg / 2 - GAP;
    for (const r of [R - 4, R + 4]) {
      station.add(mesh(new THREE.CylinderGeometry(r, r, WH, 10, 1, true, Math.PI / 2 - c - h, 2 * h), wallMat, 0, WH / 2 - 2, 0));
    }
    const top = mesh(new THREE.RingGeometry(R - 4, R + 4, 10, 1, -c - h, 2 * h), topMat, 0, WH - 2, 0);
    top.rotation.x = -Math.PI / 2;
    station.add(top);
    // gate: two posts with lamps, a green mat on the floor and a soft force field
    const g = i * seg;
    for (const s2 of [-1, 1]) {
      const a = g + s2 * GAP;
      const post = mesh(G.cyl, M.grey, Math.cos(a) * R, 20, Math.sin(a) * R); post.scale.set(6, 46, 6);
      const lamp = mesh(G.sphereLo, basic('#7ee58a'), Math.cos(a) * R, 46, Math.sin(a) * R); lamp.scale.setScalar(5.5);
      station.add(post, lamp);
    }
    const mat3 = mesh(new THREE.RingGeometry(R - 16, R + 16, 8, 1, -g - GAP + 0.03, 2 * GAP - 0.06), lam('#7ee58a', { emissive: '#1d6a2a' }), 0, -1.1, 0);
    mat3.rotation.x = -Math.PI / 2;
    const fm = basic('#7ee58a', { transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false });
    const field = mesh(new THREE.CylinderGeometry(R, R, 40, 8, 1, true, Math.PI / 2 - g - GAP, 2 * GAP), fm, 0, 20, 0);
    station.add(mat3, field);
    doors.push({ x: Math.cos(g) * R, z: Math.sin(g) * R, fm });
  }

  // inside: console in the middle and a few things along the wall
  const desk = mesh(G.cyl, M.grey, 0, 6, 0); desk.scale.set(15, 16, 15);
  const crate = mesh(G.box, M.yellow, 0, 21, 0); crate.scale.set(15, 14, 15); crate.rotation.y = 0.5;
  station.add(desk, crate);
  const at = (o, ang, r) => { o.position.x = Math.cos(ang) * r; o.position.z = Math.sin(ang) * r; o.rotation.y = -ang + Math.PI / 2; station.add(o); return o; };
  const bed = new THREE.Group();
  const mattress = mesh(G.box, M.white, 0, 6, 0); mattress.scale.set(30, 7, 15);
  const pillow = mesh(G.box, M.cyan, -10, 11, 0); pillow.scale.set(8, 4, 11);
  const blanket = mesh(G.box, M.orange, 5, 10.5, 0); blanket.scale.set(18, 3, 15.5);
  bed.add(mattress, pillow, blanket); at(bed, 0.55, 68);
  const term = new THREE.Group();
  const tb = mesh(G.box, M.dark, 0, 9, 0); tb.scale.set(22, 20, 9);
  const screen = mesh(G.box, basic('#7ee58a'), 0, 13, -4.8); screen.scale.set(17, 9, 1);
  term.add(tb, screen); at(term, 2.55, 69);
  const plant = new THREE.Group();
  const pot = mesh(G.cyl, M.orange, 0, 5, 0); pot.scale.set(6, 10, 6);
  const leaf = mesh(G.sphereLo, lam('#3fae52', { flatShading: true }), 0, 18, 0); leaf.scale.set(9, 11, 9);
  plant.add(pot, leaf); at(plant, 1.57, 70);
  for (const a2 of [3.9, 4.15]) {
    const tk = mesh(G.cyl, M.cyan, 0, 12, 0); tk.scale.set(5, 26, 5); at(tk, a2 + 1.6, 71);
  }

  coreRing = new THREE.Group();
  coreRing.position.y = -12;
  const outer = mesh(new THREE.TorusGeometry(R + 16, 3.2, 6, 72), M.grey); outer.rotation.x = Math.PI / 2; coreRing.add(outer);
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    const w = mesh(G.sphereLo, M.cyan, Math.cos(a) * (R + 16), 0, Math.sin(a) * (R + 16)); w.scale.setScalar(6.5); coreRing.add(w);
  }
  station.add(coreRing);

  D.S.modules.forEach((id, i) => {
    const m = D.MODULES[i], p = D.padPos(i);
    const dir = tmp.set(p.x, 0, p.y).normalize().clone();
    const tube = mesh(G.cyl, M.grey, p.x * 0.74, -4, p.y * 0.74);
    tube.scale.set(7, 22, 7);
    tube.quaternion.setFromUnitVectors(UP, dir);
    const mm = moduleMesh(m);
    mm.position.set(p.x, 0, p.y);
    station.add(tube, mm);
  });
}

function rebuildWorld(D) {
  worldId = D.worldId;
  const hue = SECTOR_HUES[(D.S.sector - 1) % SECTOR_HUES.length];
  scene.background = new THREE.Color().setHSL(hue / 360, 0.6, 0.065);
  for (const p of nebulae) {
    if (p.material.map) p.material.map.dispose();
    const t = nebulaTexture(hue);
    t.repeat.set(p.userData.rep, p.userData.rep);
    p.material.map = t; p.material.needsUpdate = true;
  }
  planet.material.color.setHSL(((hue + 150) % 360) / 360, 0.45, 0.36);
  planetRing.material.color.setHSL(((hue + 185) % 360) / 360, 0.55, 0.72);

  for (const o of [...rockMeshes, ...zoneObjs, ...foeObjs.map(f => f.g)]) scene.remove(o);
  if (border) { scene.remove(border); border.geometry.dispose(); }
  for (const z of zoneObjs) z.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  rockMeshes = []; zoneObjs = []; foeObjs = [];

  border = mesh(new THREE.TorusGeometry(D.worldR + 22, 5, 6, 160), basic('#ffffff', { transparent: true, opacity: 0.35 }));
  border.rotation.x = Math.PI / 2;
  scene.add(border);

  D.rocks.forEach((r, i) => {
    const o = mesh(G.rocks[i % G.rocks.length], M.rock);
    o.scale.setScalar(r.r);
    rockMeshes.push(o); scene.add(o);
  });

  for (const z of D.zones) {
    const g = new THREE.Group();
    const disc = mesh(new THREE.CylinderGeometry(z.r, z.r, 4, 56), basic('#ff50c8', { transparent: true, opacity: 0.16, depthWrite: false }), 0, -6, 0);
    const haze = mesh(new THREE.SphereGeometry(z.r, 32, 12, 0, TAU, 0, Math.PI / 2), basic('#ff50c8', { transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }), 0, -6, 0);
    haze.scale.y = 0.3;
    const edge = mesh(new THREE.TorusGeometry(z.r, 2.5, 6, 72), basic('#ff96e1', { transparent: true, opacity: 0.85 }), 0, -4, 0);
    edge.rotation.x = Math.PI / 2;
    g.add(disc, haze, edge);
    g.position.set(z.x, 0, z.y);
    g.renderOrder = 1;
    zoneObjs.push(g); scene.add(g);
  }

  for (const e of D.foes) {
    const g = new THREE.Group();
    const mat = lam('#8fe56b', { flatShading: e.type === 'dash' });
    const body = e.type === 'dash' ? mesh(G.spike, mat) : mesh(G.sphere, mat);
    if (e.type === 'dash') body.scale.set(20, 15, 24); else body.scale.set(21, 17, 21);
    g.add(body);
    for (const sx of [-8, 8]) {
      const eye = mesh(G.sphereLo, M.eye, sx, 7, 14); eye.scale.setScalar(6);
      const pupil = mesh(G.sphereLo, M.pupil, sx, 7, 19); pupil.scale.setScalar(3);
      g.add(eye, pupil);
    }
    foeObjs.push({ g, body, mat });
    scene.add(g);
  }
}

function updatePad(D) {
  const n = D.nextModule();
  padGroup.visible = !!n && D.mode !== 'done';
  if (!padGroup.visible) return;
  const cost = D.modCost(n.m);
  let need = 0, got = 0;
  for (const id in cost) { need += cost[id]; got += Math.min(cost[id], D.S.pad[id] || 0); }
  const ready = D.canAffordNext();
  padGroup.position.set(n.pos.x, 0, n.pos.y);
  const pulse = 1 + Math.sin(D.time * (ready ? 8 : 4)) * (ready ? 0.1 : 0.05);
  padDisc.scale.setScalar(pulse); padRing.scale.setScalar(pulse);
  padDisc.material.color.set(ready ? '#7ee58a' : '#ffffff');
  padDisc.material.opacity = ready ? 0.34 : 0.18;
  padRing.material.color.set(ready ? '#7ee58a' : '#ffffff');
  padRing.rotation.z = D.time * 0.6;
  // the module grows inside a scaffold while material is delivered
  const prog = need ? got / need : 0, busy = D.player.buildT > 0;
  padFrame.visible = padSolid.visible = prog > 0;
  const fh = 10 + 40 * prog, sh2 = Math.max(1, 34 * prog);
  padFrame.scale.y = fh; padFrame.position.y = fh / 2;
  padFrame.rotation.y = D.time * 0.5;
  padSolid.scale.set(1, sh2, 1); padSolid.position.y = sh2 / 2 + (busy ? Math.abs(Math.sin(D.time * 22)) * 1.5 : 0);
  padSolid.material.color.set(n.m.color);
  const key = got + '/' + need;
  if (key !== padKey) {
    padKey = key;
    padProgress.geometry.dispose();
    padProgress.geometry = new THREE.RingGeometry(38, 44, 48, 1, Math.PI / 2, -TAU * (got / need) || -0.0001);
  }
}

function resize(D) {
  const w = D.W, h = D.H;
  if (w === vw && h === vh) return;
  vw = w; vh = h;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function render(D) {
  if (!ok) return;
  resize(D);
  if (D.worldId !== worldId) { rebuildWorld(D); stationKey = ''; }
  const key = D.S.sector + ':' + D.S.modules.length + ':' + D.bubbleR;
  if (key !== stationKey) { stationKey = key; rebuildStation(D); }
  const t = D.time;

  // camera: tilted view from above, following the astronaut
  const dist = (D.H / D.zoom) / (2 * Math.tan(FOV * Math.PI / 360)) * 1.0;
  const sh = D.shake;
  camera.position.set(D.cam.x + sh.x, dist * Math.cos(TILT), D.cam.y + sh.y + dist * Math.sin(TILT));
  camera.lookAt(D.cam.x + sh.x, 0, D.cam.y + sh.y);
  camera.rotation.z += sh.roll;
  camera.updateMatrixWorld();

  planet.position.set(D.cam.x * 0.96 + 2000, -3300, D.cam.y * 0.96 - 3500);
  planet.rotation.y = t * 0.03;

  // station
  const br = D.bubbleR;
  bubble.scale.set(br, br * 0.5, br);
  bubbleRing.scale.set(br, br, br);
  bubble.material.opacity = 0.12 + Math.sin(t * 1.5) * 0.02;
  if (coreRing) coreRing.rotation.y = t * 0.25;
  // roof and hull turn see-through while the astronaut is inside; doors open as they come near
  const wk = D.player.walkK || 0;
  if (wallMat) wallMat.opacity = 1 - 0.4 * wk;
  bubbleRing.visible = false;
  for (const d of doors) {
    const near = Math.hypot(D.player.x - d.x, D.player.y - d.z);
    d.fm.opacity = 0.28 * Math.min(1, Math.max(0, (near - 40) / 70)) * (0.8 + 0.2 * Math.sin(t * 3));
  }
  updatePad(D);

  // items
  const counts = { scrap: 0, ore: 0, ice: 0, crystal: 0, gift: 0 };
  for (const it of D.items) {
    const kind = it.kind === 'mat' ? it.id : 'gift';
    if (counts[kind] >= MAX_ITEMS) continue;
    dummy.position.set(it.x, 16 + Math.sin(t * 2.5 + it.bob) * 4, it.y);
    if (kind === 'gift') { dummy.rotation.set(0, t * 1.4 + it.bob, 0); dummy.scale.setScalar(1.15 + Math.sin(t * 5 + it.bob) * 0.06); }
    else if (kind === 'crystal') { dummy.rotation.set(0.25, t * 1.6 + it.bob, 0); dummy.scale.setScalar(1.25); }
    else { dummy.rotation.set(t * 0.9 + it.bob, t * 1.3 + it.bob * 2, 0); dummy.scale.setScalar(1.25); }
    dummy.updateMatrix();
    const i = counts[kind]++;
    for (const m of inst[kind]) m.setMatrixAt(i, dummy.matrix);
  }
  for (const kind in inst) for (const m of inst[kind]) { m.count = counts[kind]; m.instanceMatrix.needsUpdate = true; }

  // asteroids
  for (let i = 0; i < rockMeshes.length; i++) {
    const r = D.rocks[i], o = rockMeshes[i];
    if (!r) { o.visible = false; continue; }
    o.position.set(r.x, 8, r.y);
    o.rotation.set(r.rot * 0.7, r.rot, r.rot * 0.3);
  }

  // aliens
  for (let i = 0; i < foeObjs.length; i++) {
    const e = D.foes[i], f = foeObjs[i];
    if (!e || e.state === 'dead') { f.g.visible = false; continue; }
    f.g.visible = true;
    f.g.position.set(e.x, 20 + Math.sin(e.wob) * 2.5, e.y);
    f.g.rotation.y = Math.atan2(D.player.x - e.x, D.player.y - e.y);
    const angry = e.state === 'chase' || e.state === 'aim' || e.state === 'dash';
    const c = e.state === 'stun' ? '#b9c2d6' : e.type === 'dash' ? (angry ? '#ff7b3a' : '#ffb347') : (angry ? '#ff7676' : '#8fe56b');
    f.mat.color.set(c);
    const sq = 1 + Math.sin(e.wob * 1.3) * 0.06;
    f.g.scale.set(1 / sq, sq, e.state === 'dash' ? 1.45 : 1 / sq);
  }

  for (let i = 0; i < bulletPool.length; i++) {
    const b = D.bullets[i], o = bulletPool[i];
    o.visible = !!b;
    if (b) o.position.set(b.x, 22, b.y);
  }

  droneG.visible = D.hasDrone;
  if (D.hasDrone) {
    droneG.position.set(D.drone.x, 34 + Math.sin(t * 6) * 2, D.drone.y);
    droneG.rotation.y = t * 3;
  }

  // astronaut
  const p = D.player;
  const blink = p.inv > 0 && Math.floor(t * 16) % 2 === 1;
  playerG.visible = !blink;
  playerG.position.set(p.x, (6 + Math.sin(t * 3) * 2.5) * (1 - wk), p.y);
  playerG.rotation.order = 'YXZ';
  playerG.rotation.y = Math.PI / 2 - p.ang;
  const sp = Math.min(1, Math.hypot(p.vx, p.vy) / 200);
  playerG.rotation.x += (sp * 0.6 * (1 - wk) - playerG.rotation.x) * 0.2;      // lean into the flight
  const swing = Math.sin((p.walkT || 0) * 0.2) * 0.75 * wk * Math.min(1, sp * 3);
  const { legs, arms } = playerG.userData;
  legs[0].rotation.x = swing; legs[1].rotation.x = -swing;
  arms[0].rotation.x = -0.5 * (1 - wk) - swing * 0.8; arms[1].rotation.x = -0.5 * (1 - wk) + swing * 0.8;
  const building = p.buildT > 0;
  playerG.userData.hammer.visible = building;
  if (building) {
    arms[1].rotation.x = -1.5 + Math.sin(t * 22) * 0.75;       // hammering
    playerG.position.y += Math.abs(Math.sin(t * 22)) * 1.5;
  }
  const body = playerG.userData.body;
  body.scale.set(0.82 * (1 + 0.14 * p.pop), 0.82 * (1 - 0.14 * p.pop), 0.82 * (1 + 0.14 * p.pop));
  flame.visible = p.thrust && D.mode === 'play';
  if (flame.visible) flame.scale.y = 16 + Math.sin(t * 40) * 5;
  shieldMesh.visible = p.shield > 0;

  // particles
  const n = Math.min(D.parts.length, MAX_PARTS);
  for (let i = 0; i < n; i++) {
    const q = D.parts[i], k = 1 - q.t / q.life, c = col(q.color);
    partPos[i * 3] = q.x; partPos[i * 3 + 1] = 14 + q.size * 3 + (1 - k) * 14; partPos[i * 3 + 2] = q.y;
    partCol[i * 3] = c.r * k; partCol[i * 3 + 1] = c.g * k; partCol[i * 3 + 2] = c.b * k;
  }
  partPoints.geometry.setDrawRange(0, n);
  partPoints.geometry.attributes.position.needsUpdate = true;
  partPoints.geometry.attributes.color.needsUpdate = true;

  // how many screen pixels one world unit covers next to the astronaut
  const a = project(p.x, p.y, 0), b = project(p.x + 10, p.y, 0);
  ppu = Math.abs(b[0] - a[0]) / 10;

  renderer.render(scene, camera);
}

function project(x, y, h = 0) {
  tmp.set(x, h, y).project(camera);
  return [(tmp.x + 1) / 2 * vw, (1 - tmp.y) / 2 * vh, tmp.z];
}

function init() {
  const canvas = document.getElementById('gl');
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    return;                         // no WebGL: the game keeps its flat view
  }
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(FOV, 1, 10, 14000);
  makeShared();
  buildStatic();
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ok = false; });
  canvas.addEventListener('webglcontextrestored', () => { ok = true; });
  ok = true;
}

init();
window.View3D = {
  get ok() { return ok; },
  get ppu() { return ppu; },
  render,
  project
};
