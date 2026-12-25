// 3D view of the game world. The game logic stays in game.js and hands this
// module a snapshot every frame; labels and HUD are drawn on the 2D canvas on top.
import * as THREE from '../vendor/three.module.min.js';
import * as K from './scenery3d.js';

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
  G.rocks = [lumpy(2, 0.5), lumpy(2, 0.6), lumpy(2, 0.45)];
  G.scrap = new THREE.TorusGeometry(8, 3.6, 6, 8);
  G.ore = new THREE.DodecahedronGeometry(10); G.ore.scale(1, 0.8, 1);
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
  M.rock = lam('#4a3440', { flatShading: true });          // dark crust over a glowing core
  M.lava = basic('#ff6a2a');
  M.scrap = lam('#c3ccdb', { flatShading: true });
  M.ore = lam('#ffb02e', { flatShading: true, emissive: '#8a4a00' });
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
let stars, planet, planet2, planet3, planetRing, border, dustSeed;
let wallMat, domeMat, doors = [], padFrame, padSolid;
let station, bubble, bubbleRing, coreRing, padGroup, padDisc, padRing, padProgress, moduleSpin = [];
let playerG, flame, shieldMesh, droneG;
let inst = {};
let rockMeshes = [], foeObjs = [], zoneObjs = [], bulletPool = [];
let partPoints, partPos, partCol;
let farSky = [], dust, dustPos, comets = [], whale, halos, rockRings;
let wreckObjs = [], wormObjs = [], holeObjs = [], fallPool = [], bossG = null, shipG = null, sosG = null, sosBeam, rocket, tractor;
let crewObjs = [], decorTicks = [], stageAnim = [], newModule = null, builtAt = -9, lastN = -1, lastSector = -1, orbs = null, holo = null, blinkers = [];
let hospital = null, tidy = false;
let airObjs = [], streamObjs = [], embers = [], cometG, sauer;
const mateGs = [];
let hands = null, skyStars, egoOn = false;
const eyePos = new THREE.Vector3(), eyeQ = new THREE.Quaternion(), eyeE = new THREE.Euler(0, 0, 0, 'YXZ');
let quality = 1, slowSum = 0, slowN = 0, lastFrame = 0;

// Slow device: draw the 3D picture with fewer pixels instead of stuttering.
function watchSpeed() {
  const now = performance.now(), ms = now - lastFrame; lastFrame = now;
  if (ms < 2 || ms > 200) return;                          // paused, hidden or throttled window
  slowSum += ms;
  if (++slowN < 90) return;
  const avg = slowSum / slowN; slowSum = slowN = 0;
  if (avg > 25 && quality > 0.5) { quality = Math.max(0.5, quality - 0.17); vw = -1; }
}
const MAX_PARTS = 340, MAX_ITEMS = 420;
const colorCache = new Map();
function col(css) {
  let c = colorCache.get(css);
  if (!c) { c = new THREE.Color(css); colorCache.set(css, c); }
  return c;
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
  // stars in every direction, for looking around in first person
  const sp = new Float32Array(1500 * 3);
  for (let i = 0; i < 1500; i++) { const u = Math.random() * 2 - 1, a = Math.random() * TAU, q = Math.sqrt(1 - u * u); sp[i * 3] = Math.cos(a) * q * 9500; sp[i * 3 + 1] = u * 9500; sp[i * 3 + 2] = Math.sin(a) * q * 9500; }
  const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  skyStars = new THREE.Points(sgeo, new THREE.PointsMaterial({ color: '#dfe8ff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false }));
  skyStars.frustumCulled = false; skyStars.visible = false; scene.add(skyStars);

  // far sky: clouds, a galaxy and planets hang at fixed places and drift slowly with the camera
  const far = (o, depth, x, y, par, spin = 0) => { farSky.push({ o, depth, x, y, par, spin }); scene.add(o); return o; };
  const card = (tex, w, h, op) => { const o = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: op, depthWrite: false, dithering: true, blending: THREE.AdditiveBlending })); o.renderOrder = -3; o.userData.card = true; return o; };
  far(card(null, 5600, 4400, 0.85), 8200, -0.75, 0.35, 0.95).userData.cloud = 0;
  far(card(null, 6400, 4600, 0.8), 8600, 0.7, -0.55, 0.95).userData.cloud = 70;
  far(card(null, 4600, 3800, 0.7), 8000, 0.95, 0.8, 0.94).userData.cloud = -50;
  far(card(null, 5200, 4200, 0.6), 8400, -0.6, -0.95, 0.94).userData.cloud = 120;
  far(card(K.galaxyTexture, 2300, 2300, 1), 7800, -0.62, 0.72, 0.95, 0.012);
  planet = far(mesh(new THREE.SphereGeometry(420, 48, 32), new THREE.MeshLambertMaterial({ color: '#ffffff' })), 6400, 0.72, 0.42, 0.93);
  planetRing = mesh(new THREE.RingGeometry(540, 800, 96), basic('#e8c9a0', { transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }));
  planetRing.rotation.set(-Math.PI / 2 + 0.35, 0, 0.25);
  planet.add(planetRing);
  const atmo = K.glow('#8fc8ff', 1500, 0.35); planet.add(atmo); planet.userData.atmo = atmo;
  planet2 = far(mesh(new THREE.SphereGeometry(210, 36, 24), new THREE.MeshLambertMaterial({ color: '#ffffff' })), 6800, -0.88, -0.35, 0.93);
  planet3 = far(mesh(new THREE.SphereGeometry(95, 24, 16), new THREE.MeshLambertMaterial({ color: '#ffffff' })), 6000, 0.4, 0.75, 0.92);
  planet2.add(K.glow('#ffb0d8', 720, 0.25));

  // bright coloured stars with a soft halo
  const bc = ['#ffffff', '#9fd4ff', '#ffd9a0', '#ffb0d0', '#b8a6ff'];
  for (let i = 0; i < 46; i++) {
    const q = K.glow(bc[i % 5], 70 + Math.random() * 150, 0.9);
    q.userData.tw = Math.random() * 9;
    far(q, 7600, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.6, 0.93).userData.star = true;
  }

  // a belt of small dim boulders far below: depth, never in the way
  const belt = new THREE.InstancedMesh(lumpy(1, 0.55), lam('#3a4278', { flatShading: true }), 220);
  for (let i = 0; i < 220; i++) {
    const a = Math.random() * TAU, r = 500 + Math.pow(Math.random(), 0.6) * 4600;
    dummy.position.set(Math.cos(a) * r, -1100 - Math.random() * 1500, Math.sin(a) * r);
    dummy.rotation.set(Math.random() * 6, Math.random() * 6, 0); dummy.scale.setScalar(5 + Math.pow(Math.random(), 3) * 26);
    dummy.updateMatrix(); belt.setMatrixAt(i, dummy.matrix);
  }
  belt.frustumCulled = false; scene.add(belt);

  // fine dust around the camera: gives a feeling for speed
  dustPos = new Float32Array(260 * 3);
  dustSeed = Array.from({ length: 260 }, () => [Math.random() * 1900, -90 + Math.random() * 60, Math.random() * 1900]);
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ map: K.glowTex, color: '#a9c8ff', size: 9, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
  dust.frustumCulled = false; scene.add(dust);

  for (let i = 0; i < 3; i++) {                            // comets in the distance
    const g = new THREE.Group(), tail = mesh(new THREE.ConeGeometry(26, 760, 12, 1, true), basic('#9fe8ff', { transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }), -380, 0, 0);
    tail.rotation.z = Math.PI / 2; g.add(tail, K.glow('#d8f8ff', 210, 1)); g.rotation.y = -0.5 - i * 0.4;
    comets.push(g); scene.add(g);
  }
  whale = K.makeWhale(); scene.add(whale);

  // player
  playerG = K.bake(K.makeAstro());
  flame = playerG.userData.flame;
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

  // one visual language: things worth collecting glow in their colour, danger wears a red ring
  halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: K.glowTex, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }), 700);
  halos.setColorAt(0, new THREE.Color('#ffffff')); halos.frustumCulled = false; halos.renderOrder = 1; scene.add(halos);
  rockRings = new THREE.InstancedMesh(new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2), basic('#ff3b2f', { transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }), 120);
  rockRings.frustumCulled = false; scene.add(rockRings);

  for (let i = 0; i < 26; i++) {                           // shooting stars that can be caught
    const g = new THREE.Group(), c = mesh(new THREE.OctahedronGeometry(10), basic('#fff3a6'));
    const tail = mesh(new THREE.ConeGeometry(9, 120, 10, 1, true), basic('#ffd84d', { transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }), -62, 0, 0); tail.rotation.z = Math.PI / 2;
    g.add(c, tail, K.glow('#ffd84d', 90, 1)); g.visible = false; g.userData.c = c; fallPool.push(g); scene.add(g);
  }
  shipG = K.bake(K.makeFreighter()); shipG.visible = false; scene.add(shipG);
  sosBeam = mesh(new THREE.CylinderGeometry(9, 26, 900, 16, 1, true), basic('#ff6b6b', { transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  sosBeam.visible = false; scene.add(sosBeam);
  for (let i = 0; i < 6; i++) { const o = K.makeEmber(); o.visible = false; embers.push(o); scene.add(o); }
  cometG = K.makeComet(); cometG.visible = false; scene.add(cometG);
  sauer = K.makeSauerstern(); sauer.visible = false; scene.add(sauer);
  rocket = K.makeRescueRocket(); rocket.visible = false; scene.add(rocket);
  tractor = mesh(new THREE.ConeGeometry(34, 90, 24, 1, true), basic('#9be8ff', { transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  tractor.visible = false; scene.add(tractor);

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

// every sector has its own look for the station
const THEMES = [
  { accent: '#ff8a5c', hull: '#f4f6fb', floor: '#c9d4ea' }, { accent: '#b98bff', hull: '#eee8ff', floor: '#cfc8ec' },
  { accent: '#35c8f5', hull: '#e6f8ff', floor: '#b9dcec' }, { accent: '#ff6bb0', hull: '#fff0f7', floor: '#e6c6da' },
  { accent: '#3fd08a', hull: '#eafff3', floor: '#bfe3d0' }, { accent: '#ff6b3d', hull: '#ffe9d8', floor: '#dfc4b4' },
  { accent: '#8f7bff', hull: '#ebe9ff', floor: '#bfbfe8' }, { accent: '#ffc23d', hull: '#fff8e0', floor: '#ddd2b4' }
];

function rebuildStation(D) {
  station.traverse(o => { if (o.geometry && o.isMesh && !o.userData.keep) o.geometry.dispose(); if (o.userData.tex) o.userData.tex.dispose(); });
  station.clear();
  moduleSpin = []; decorTicks = []; stageAnim = []; crewObjs = []; blinkers = []; orbs = null; holo = null; newModule = null;
  const stage = D.S.modules.length, th = THEMES[(D.S.sector - 1) % THEMES.length];
  const justBuilt = D.S.sector === lastSector && stage === lastN + 1;
  if (justBuilt) { builtAt = D.time; tidy = true; }
  lastN = stage; lastSector = D.S.sector;
  // parts of the newest stage grow in after the module has landed
  const add = (n, ...o) => { if (stage < n) return; for (const q of o) { station.add(q); if (justBuilt && n === stage) stageAnim.push(q); } };
  // the whole deck under the air bubble is the station: floor, low rim wall, eight wide gates
  const R = D.bubbleR, GATES = 8, GAP = 0.21, WH = 22, seg = TAU / GATES;
  const hullMat = lam(th.hull), accMat = lam(th.accent, { emissive: th.accent, emissiveIntensity: 0.25 });
  const hull = mesh(G.cyl, hullMat, 0, -10, 0); hull.scale.set(R + 8, 16, R + 8);
  const hub = mesh(G.cyl, M.grey, 0, -22, 0); hub.scale.set(R * 0.7, 10, R * 0.7);
  const ftex = K.floorTexture(stage, th.accent, th.floor);
  const floor = mesh(new THREE.CircleGeometry(R + 2, 72), new THREE.MeshLambertMaterial({ map: ftex }), 0, -1.8, 0); floor.userData.tex = ftex; floor.rotation.x = -Math.PI / 2;
  station.add(hull, hub, floor);
  wallMat = lam(th.hull, { side: THREE.DoubleSide, transparent: true });
  const topMat = stage >= 4 ? new THREE.MeshPhongMaterial({ color: '#ffc23d', emissive: '#6a4300', shininess: 70, side: THREE.DoubleSide }) : lam(th.accent, { side: THREE.DoubleSide });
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
      const post = mesh(G.cyl, stage >= 4 ? K.gold : M.grey, Math.cos(a) * R, 20, Math.sin(a) * R); post.scale.set(6, 46, 6);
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

  // ---- the station gets grander with every module
  const mid = i => (i + 0.5) * seg, P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  const flat = o => { o.rotation.x = Math.PI / 2; return o; };
  add(1, flat(mesh(new THREE.TorusGeometry(R + 9, 2.6, 8, 96), basic(th.accent), 0, 0, 0)));
  for (let i = 0; i < GATES; i++) {
    const [x, z] = P(mid(i), R);
    const [ox, oz] = P(mid(i), R + 30);
    const pole = new THREE.Group(); pole.position.set(x, 0, z);                         // 2: lamps on the wall
    const gl = K.glow(th.accent, 75, 0.5); gl.position.y = 56;
    pole.add(K.can(M.grey, 2.6, 36, 0, 38, 0), K.ball(basic('#fff6dc'), 7, 0, 56, 0), gl); add(2, pole);
    if (i % 2 === 0) {                                                                     // 3: antenna spires
      const sp = new THREE.Group(); sp.position.set(ox, -10, oz);
      const l = K.glow('#ff5d73', 46, 1); l.position.y = 122;
      sp.add(K.can(hullMat, 11, 26, 0, 6, 0), K.can(M.grey, 4, 66, 0, 48, 0), K.can(accMat, 7, 5, 0, 60, 0), K.can(accMat, 5.5, 4, 0, 76, 0), K.spike(M.grey, 3, 40, 0, 100, 0), l);
      blinkers.push(l); add(3, sp);
    } else {                                                                               // 3: solar wings
      const w = new THREE.Group(); w.position.set(ox, -8, oz); w.rotation.y = -mid(i);
      for (const q of [0, 1]) w.add(K.block(lam('#2f55c8', { emissive: '#10245e' }), 44, 2.5, 84, 38 + q * 50, 0, 0), K.block(M.white, 2, 3.4, 84, 38 + q * 50, 0, 0), K.block(M.white, 44, 3.4, 2, 38 + q * 50, 0, 0));
      w.add(K.block(M.grey, 112, 4, 5, 44, -2, 0)); add(3, w);
    }
    const g = i * seg, half = R * Math.sin(GAP);                                          // 4: golden arches over the gates
    const arch = mesh(new THREE.TorusGeometry(half, 4, 8, 28, Math.PI), K.gold, Math.cos(g) * R * Math.cos(GAP), 42, Math.sin(g) * R * Math.cos(GAP));
    arch.rotation.y = -g + Math.PI / 2; arch.scale.y = 0.55; add(4, arch);
  }
  holo = new THREE.Group(); holo.position.y = 62;                                          // 5: hologram of a planet
  const hg = K.glow('#59c8ff', 120, 0.35);
  holo.add(mesh(new THREE.SphereGeometry(24, 18, 12), basic('#7df0ff', { wireframe: true, transparent: true, opacity: 0.55 })), mesh(new THREE.SphereGeometry(21, 24, 16), basic('#1f7ac8', { transparent: true, opacity: 0.4, depthWrite: false })), flat(mesh(new THREE.TorusGeometry(35, 1.4, 6, 48), K.gold)), hg);
  add(5, holo);
  orbs = new THREE.Group();                                                                // 6: floating lights
  for (let i = 0; i < 12; i++) { const [x, z] = P(i * TAU / 12, R - 62), o = new THREE.Group(); o.position.set(x, 88, z); const c = ['#ffd84d', '#ff8ad1', '#7df0ff'][i % 3]; o.add(mesh(new THREE.OctahedronGeometry(6), basic(c)), K.glow(c, 50, 0.55)); orbs.add(o); }
  add(6, orbs);
  add(6, flat(mesh(new THREE.TorusGeometry(R + 118, 5, 8, 110), hullMat, 0, -26, 0)), flat(mesh(new THREE.TorusGeometry(R + 118, 2.2, 8, 110), basic('#7df0ff'), 0, -19, 0)));
  add(7, mesh(new THREE.CylinderGeometry(16, 34, 1500, 24, 1, true), basic('#ffe9a8', { transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), 0, 740, 0));   // 7: beacon

  // ---- showpieces bought by the player; they need the big deck
  if (stage >= 1) {
    const spots = { garden: [0, 4], fountain: [1], crystals: [2, 6], aquarium: [3], telescope: [5], statue: [7] };
    for (const id of D.S.decor) {
      if (id === 'lights') {
        const c = ['#ff5d73', '#ffd84d', '#7ee58a', '#59c8ff', '#ff8ad1'];
        for (let i = 0; i < 56; i++) { const a = i * TAU / 56, k = (i % 7) / 7, y = 50 - Math.sin(k * Math.PI) * 13; const [x, z] = P(a, R); station.add(K.ball(basic(c[i % 5]), 3.6, x, y, z)); }
      } else if (id === 'flags') {
        for (let i = 0; i < 8; i++) {
          const [x, z] = P(mid(i), R + 13), f = new THREE.Group(); f.position.set(x, 0, z);
          const cloth = K.block(lam(i % 2 ? th.accent : '#ffd84d', { side: THREE.DoubleSide }), 30, 19, 1.6, 17, 78, 0);
          f.add(K.can(K.gold, 1.9, 92, 0, 44, 0), cloth, K.ball(K.gold, 3.4, 0, 91, 0)); station.add(f);
          K.dyn(cloth); decorTicks.push(t => { cloth.rotation.y = Math.sin(t * 3 + i) * 0.35; cloth.position.z = -Math.sin(t * 3 + i) * 5; });
        }
      } else if (id === 'halo') { const d = K.makeDecor(id); d.o.scale.setScalar(R * 0.92); d.o.position.y = 118; station.add(d.o); decorTicks.push(d.tick); }
      else if (id === 'crown') { const d = K.makeDecor(id), q = new THREE.Group(); q.position.y = 150; q.add(d.o); station.add(q); decorTicks.push(d.tick); }
      else for (const i of spots[id] || []) { const d = K.makeDecor(id), [x, z] = P(mid(i), R - 48); d.o.position.set(x, 0, z); d.o.rotation.y = -mid(i) - Math.PI / 2; station.add(d.o); if (d.tick) decorTicks.push(d.tick); }
    }
    // trophy shelf along the wall: every find has its place, empty ones stay visible
    const ids = Object.keys(D.CURIOS).sort((a, b) => D.CURIOS[b][1] - D.CURIOS[a][1]);
    ids.forEach((id, i) => {
      const [x, z] = P(mid(i % 8) + (Math.floor(i / 8) - 1) * 0.105, R - 17), have = D.S.seen.includes(id);
      const c = D.RARITY[D.CURIOS[id][1]].color;
      station.add(K.can(have ? lam(c) : M.grey, 6.5, have ? 13 : 7, x, 3, z));
      if (have) { const q = K.emojiSprite(D.CURIOS[id][0], 19); q.position.set(x, 20, z); station.add(q); if (D.CURIOS[id][1] >= 3) { const w = K.glow(c, 58, 0.7); w.position.set(x, 18, z); station.add(w); } }
    });
  }
  D.S.crew.forEach((id, i) => {                            // rescued astronauts stroll around
    const o = K.makeAstro(D.CREW.find(c => c.id === id).color); o.userData.flame.visible = false; o.scale.setScalar(0.86);
    station.add(o); K.dyn(o); crewObjs.push({ o, i });
  });

  K.dyn(holo, orbs, ...orbs.children, coreRing = new THREE.Group());
  // inside: console in the middle and a few things along the wall
  const desk = mesh(G.cyl, M.grey, 0, 6, 0); desk.scale.set(15, 16, 15);
  const crate = mesh(G.box, M.yellow, 0, 21, 0); crate.scale.set(15, 14, 15); crate.rotation.y = 0.5;
  desk.material = stage >= 4 ? K.gold : M.grey;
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
    const ml = K.glow(m.color, 95, 0.3); ml.position.y = 14; mm.add(ml);
    if (D.S.sector > 1) mm.add(flat(mesh(new THREE.TorusGeometry(31, 2.4, 8, 40), K.gold, 0, 9, 0)));     // finer trim in later sectors
    if (justBuilt && i === stage - 1) newModule = mm;
    station.add(tube, mm);
  });
}

function finishStation() {                                // after everything is placed: merge the still parts
  for (const s of moduleSpin) K.dyn(s.o);
  for (const o of stageAnim) K.dyn(o);
  if (newModule) K.dyn(newModule);
  K.bake(station);
}

function rebuildWorld(D) {
  worldId = D.worldId;
  const hue = SECTOR_HUES[(D.S.sector - 1) % SECTOR_HUES.length];
  scene.background = new THREE.Color().setHSL(hue / 360, 0.6, 0.065);
  const skin = (o, h, kind) => { if (o.material.map) o.material.map.dispose(); o.material.map = K.planetTexture(h % 360, kind); o.material.needsUpdate = true; };
  skin(planet, hue + 150, 'gas'); skin(planet2, hue + 60, 'rock'); skin(planet3, hue + 230, 'rock');
  planetRing.material.color.setHSL(((hue + 185) % 360) / 360, 0.6, 0.75);
  planet.userData.atmo.material.color.setHSL(((hue + 165) % 360) / 360, 0.8, 0.7);
  for (const f of farSky) if (f.o.userData.cloud !== undefined) { if (f.o.material.map) f.o.material.map.dispose(); f.o.material.map = K.cloudTexture(hue + f.o.userData.cloud, 60); f.o.material.needsUpdate = true; }

  for (const o of [...rockMeshes, ...zoneObjs, ...foeObjs.map(f => f.g), ...wreckObjs, ...wormObjs, ...holeObjs, ...airObjs, ...streamObjs]) scene.remove(o);
  airObjs = D.airs.map(() => { const o = K.bake(K.makeAirBlossom()); scene.add(o); return o; });
  streamObjs = D.streams.map(q => { const o = K.makeStream(q); scene.add(o); return o; });
  wreckObjs = []; wormObjs = []; holeObjs = [];
  if (bossG) { scene.remove(bossG); bossG = null; }
  if (sosG) { scene.remove(sosG); sosG = null; }
  if (border) { scene.remove(border); border.geometry.dispose(); }
  for (const z of zoneObjs) z.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  rockMeshes = []; zoneObjs = []; foeObjs = [];

  border = mesh(new THREE.TorusGeometry(D.worldR + 22, 5, 6, 160), basic('#ffffff', { transparent: true, opacity: 0.35 }));
  border.rotation.x = Math.PI / 2;
  scene.add(border);

  D.rocks.forEach((r, i) => {
    const o = mesh(G.rocks[i % G.rocks.length], M.rock);
    o.add(K.ball(M.lava, 0.94, 0, 0, 0));                 // glows through the cracks
    o.add(K.glow('#ff5a1f', 3.6, 0.55));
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

  for (const w of D.wrecks) {
    const g = K.bake(K.makeWreck(w.type)); g.scale.setScalar(1.15);
    const ring = mesh(new THREE.RingGeometry(72, 75, 48), basic('#ffd27a', { transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2;
    const o = new THREE.Group(); o.add(g, ring); o.userData = { g, type: w.type }; wreckObjs.push(o); scene.add(o);
  }
  const swirl = (c, size, op) => { const o = mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: K.spiralTexture, color: c, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); return o; };
  for (const w of D.worms) {
    const o = new THREE.Group(), a = swirl('#a36bff', 190, 1), b = swirl('#59e0ff', 125, 1), r = mesh(new THREE.TorusGeometry(62, 5, 10, 48), lam('#c98bff', { emissive: '#6a2fd0' })); r.rotation.x = Math.PI / 2;
    b.position.y = -14; a.position.y = -4; o.add(a, b, r, K.glow('#a36bff', 330, 0.7)); o.position.set(w.x, 0, w.y); o.userData = { a, b }; wormObjs.push(o); scene.add(o);
  }
  for (const h of D.holes) {
    const o = new THREE.Group(), a = swirl('#ff9d3c', 330, 1), b = swirl('#ff5a8a', 660, 0.4), r = mesh(new THREE.TorusGeometry(41, 3, 10, 48), basic('#fff0c8')); r.rotation.x = Math.PI / 2;
    const lim = mesh(new THREE.RingGeometry(326, 330, 72), basic('#ff9d3c', { transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false })); lim.rotation.x = -Math.PI / 2;
    b.position.y = -6; o.add(a, b, r, lim, K.ball(basic('#000000'), 38, 0, 4, 0)); o.position.set(h.x, 0, h.y); o.userData = { a, b }; holeObjs.push(o); scene.add(o);
  }
  if (D.boss) { bossG = K.makeGuardian(); scene.add(bossG); }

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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * quality);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function render(D) {
  if (!ok) return;
  watchSpeed();
  resize(D);
  if (D.worldId !== worldId) { rebuildWorld(D); stationKey = ''; }
  if (D.cut && D.cut.t >= D.cut.A && D.cut.t < D.cut.B) {       // the hospital is its own room
    if (!hospital) hospital = K.makeHospital();
    hospital.tick((D.cut.t - D.cut.A) / (D.cut.B - D.cut.A), D.cut.t - D.cut.A, D.W / D.H);
    renderer.render(hospital.scene, hospital.cam);
    return;
  }
  const key = [D.S.sector, D.S.modules.length, D.bubbleR, D.S.decor.length, D.S.crew.length, D.S.seen.length].join(':');
  if (key !== stationKey) { stationKey = key; rebuildStation(D); finishStation(); }
  const t = D.time;
  if (tidy && t - builtAt > 5) { tidy = false; stationKey = ''; }     // once the show is over, merge the new parts too

  // camera: tilted view from above, following the astronaut
  const base = (D.H / D.zoom) / (2 * Math.tan(FOV * Math.PI / 360));
  const sh = D.shake, title = D.mode === 'title', c = D.cut;
  let dist = base, tilt = TILT, cx = D.cam.x + sh.x, cz = D.cam.y + sh.y, cy = 0, az = 0;
  const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  if (D.show > 0) {                                        // pull back until the whole station fits
    const need = 2.75 * D.bubbleR / Math.min(D.W / D.zoom, D.H / D.zoom);
    dist *= 1 + (Math.max(1.05, need) - 1) * smooth(D.show); az = Math.sin(D.showT * 0.9) * 0.16 * smooth(D.show);
    if (D.star && D.mode === 'done') { cy = 95 * smooth(D.show); dist *= 1 + 0.45 * smooth(D.show); tilt += 0.2 * smooth(D.show); }     // room for the rising star
  }
  if (c) {
    if (c.t < c.A) { const k = smooth(c.t / 0.5); cx += (D.player.x - cx) * k; cz += (D.player.y - cz) * k; }
    if (c.t < c.F) { const k = smooth(c.t / c.F); dist *= 1 - 0.62 * k; tilt += 0.18 * k; cy = 22 * k; az = 0.35 * k; }
    else if (c.t < c.A) { const k = smooth((c.t - c.F) / 0.9); dist *= 0.38 + 0.4 * k; tilt += 0.18; cy = 22; az = 0.35 * (1 - k); }
    else { const k = smooth((c.t - c.B) / (c.END - c.B)); dist *= 1.35 - 0.35 * k; cx = 0; cz = -40 * k; az = -0.45 * (1 - k); }
  }
  if (title) {
    const portrait = D.W < D.H;
    dist = (portrait ? 1650 : 1180) + Math.sin(D.time * 0.2) * 40; tilt = 0.98; az = D.time * 0.07;
    cx = 0; cz = 0; cy = portrait ? 40 : -15;
  }
  const hd = dist * Math.sin(tilt);
  camera.position.set(cx + Math.sin(az) * hd, cy + dist * Math.cos(tilt), cz + Math.cos(az) * hd);
  camera.lookAt(cx, cy, cz);
  camera.rotation.z += sh.roll;
  // first person: the camera sits in the helmet and leaves it only while the station is shown off
  const ego = D.ego && !title && !c ? D.ego : null, inHelmet = ego ? 1 - smooth(D.show) : 0;
  if (ego) {
    const pl = D.player, wk0 = pl.walkK || 0, sp0 = Math.min(1, Math.hypot(pl.vx, pl.vy) / 170);
    const bob = ego.bob * (wk0 * Math.sin((pl.walkT || 0) * 0.2) * 1.3 * sp0 + (1 - wk0) * Math.sin(t * 1.3) * 1.1);
    eyePos.set(pl.x + sh.x * 0.3, 25 + 17 * wk0 + bob + sh.y * 0.3, pl.y);
    eyeE.set(ego.pitch, -ego.yaw - Math.PI / 2, sh.roll * 1.5); eyeQ.setFromEuler(eyeE);
    camera.position.lerp(eyePos, inHelmet); camera.quaternion.slerp(eyeQ, inHelmet);
  }
  const fov = FOV + ((D.W < D.H ? 78 : 66) - FOV) * inHelmet, near = ego ? 3 : 10;
  if (Math.abs(camera.fov - fov) > 0.01 || camera.near !== near) { camera.fov = fov; camera.near = near; camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();

  // far sky hangs in front of the camera and shifts a little with the flight
  const e = camera.matrixWorld.elements, half = Math.tan(FOV * Math.PI / 360), asp = Math.max(0.62, camera.aspect);
  skyStars.visible = !!ego;
  if (ego) skyStars.position.copy(camera.position);
  if (!!ego !== egoOn) { egoOn = !!ego; for (const f of farSky) if (!f.o.userData.star) f.o.scale.setScalar(egoOn ? 1.7 : 1); }
  if (ego) for (const f of farSky) {                       // the same sky, but spread all around the horizon
    const a = f.x * 2.6 - 1.2, h = f.y * 0.5 + 0.2, r = f.depth * Math.cos(h);
    f.o.position.set(camera.position.x + Math.cos(a) * r, camera.position.y + Math.sin(h) * f.depth, camera.position.z + Math.sin(a) * r);
    if (f.o.userData.card) { f.o.lookAt(camera.position); if (f.spin) f.o.rotateZ(t * f.spin * 3); }
    if (f.o.userData.star) f.o.material.opacity = 0.55 + 0.4 * Math.sin(t * 1.7 + f.o.userData.tw);
  }
  else for (const f of farSky) {
    const h = f.depth * half, x = f.x * h * asp - cx * (1 - f.par) * 2.2, y = f.y * h + cz * (1 - f.par) * 2.2;
    f.o.position.set(e[12] + e[0] * x + e[4] * y - e[8] * f.depth, e[13] + e[1] * x + e[5] * y - e[9] * f.depth, e[14] + e[2] * x + e[6] * y - e[10] * f.depth);
    if (f.o.userData.card) { f.o.quaternion.copy(camera.quaternion); if (f.spin) f.o.rotateZ(t * f.spin * 3); }
    if (f.o.userData.star) f.o.material.opacity = 0.55 + 0.4 * Math.sin(t * 1.7 + f.o.userData.tw);
  }
  planet.rotation.y = t * 0.03; planet2.rotation.y = -t * 0.02; planet3.rotation.y = t * 0.05;
  for (let i = 0; i < 260; i++) {
    const q = dustSeed[i], w = 1900;
    dustPos[i * 3] = cx - w / 2 + (((q[0] - cx) % w) + w) % w; dustPos[i * 3 + 1] = q[1]; dustPos[i * 3 + 2] = cz - w / 2 + (((q[2] - cz) % w) + w) % w;
  }
  dust.geometry.attributes.position.needsUpdate = true;
  comets.forEach((g, i) => { const k = ((t * 0.035 + i * 0.37) % 1) * 2 - 1, a = 0.5 + i * 0.4; g.position.set(cx + Math.cos(a) * k * 5200 - Math.sin(a) * (i - 1) * 1300, -1300 - i * 260, cz + Math.sin(a) * k * 5200 + Math.cos(a) * (i - 1) * 1300 - 500); });
  { const a = t * 0.045, r = 760 + 160 * Math.sin(t * 0.05); whale.position.set(Math.cos(a) * r, -330 + Math.sin(t * 0.3) * 40, Math.sin(a) * r); whale.rotation.y = -a - Math.PI / 2;
    whale.userData.tail.rotation.y = Math.sin(t * 1.1) * 0.3; whale.userData.fins.forEach((f, i) => { f.rotation.x = Math.sin(t * 1.1 + i * Math.PI) * 0.3; }); }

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
  if (title) padGroup.visible = false;
  for (const s2 of moduleSpin) s2.o.rotation.y = t * s2.speed;
  for (const f of decorTicks) f(t);
  if (holo) holo.rotation.y = t * 0.5;
  if (orbs) { orbs.rotation.y = -t * 0.12; orbs.children.forEach((o, i) => { o.position.y = 88 + Math.sin(t * 1.4 + i) * 9; }); }
  blinkers.forEach((b, i) => { b.material.opacity = 0.35 + 0.65 * Math.max(0, Math.sin(t * 2.4 + i * 1.6)); });
  // the new module drops in with a bounce, then the station upgrade grows around it
  const since = t - builtAt, elastic = x => (x <= 0 ? 0.001 : x >= 1 ? 1 : 1 + Math.pow(2, -9 * x) * Math.sin((x * 9 - 0.75) * TAU / 3));
  if (newModule) { newModule.scale.setScalar(elastic(since / 0.9)); newModule.position.y = 160 * Math.pow(Math.max(0, 1 - since / 0.35), 2); }
  stageAnim.forEach((o, i) => { if (!o.userData.s0) o.userData.s0 = o.scale.clone(); o.scale.copy(o.userData.s0).multiplyScalar(elastic((since - 0.75 - (i % 16) * 0.05) / 0.9)); });
  for (const { o, i } of crewObjs) {
    const dir = i % 2 ? 1 : -1, sp2 = 0.09 + 0.02 * (i % 3), w = t * sp2 - Math.sin(t * 0.7 + i) * 0.09, a = i * 0.79 + dir * w, r = Math.min(D.bubbleR - 82, 178) + (i % 3) * 7;
    const moving = Math.max(0, sp2 - Math.cos(t * 0.7 + i) * 0.063) * 10;
    o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); o.rotation.y = -a + (dir > 0 ? 0 : Math.PI);
    K.walkPose(o, w * r * 0.2, Math.min(0.7, moving));
    if (D.show > 0) { o.userData.arms[0].rotation.x = o.userData.arms[1].rotation.x = -2.7; o.position.y = Math.abs(Math.sin(t * 8 + i)) * 9; }   // everyone cheers
  }

  // items
  const counts = { scrap: 0, ore: 0, ice: 0, crystal: 0, gift: 0 };
  let hn = 0;
  const HC = { scrap: '#8fb4e8', ore: '#ff9d1f', ice: '#59dcff', crystal: '#b35cff', gift: '#ffd84d' };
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
    if (hn < 700) {
      const hs = (kind === 'gift' ? 130 : kind === 'scrap' ? 58 : 78) * (1 + Math.sin(t * 3 + it.bob) * 0.1);
      dummy.position.y = 4; dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(hs); dummy.updateMatrix();
      halos.setMatrixAt(hn, dummy.matrix); halos.setColorAt(hn, col(HC[kind])); hn++;
    }
  }
  halos.count = hn; halos.instanceMatrix.needsUpdate = true; halos.instanceColor.needsUpdate = true;
  for (const kind in inst) for (const m of inst[kind]) { m.count = counts[kind]; m.instanceMatrix.needsUpdate = true; }

  // meteorites
  let rn = 0;
  for (let i = 0; i < rockMeshes.length; i++) {
    const r = D.rocks[i], o = rockMeshes[i];
    o.visible = !!r && !(r.dead > 0) && !title;
    if (!o.visible) continue;
    o.position.set(r.x, 8, r.y);
    o.rotation.set(r.rot * 0.7, r.rot, r.rot * 0.3);
    if (rn < 120) {
      dummy.position.set(r.x, 2, r.y); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(r.r * 1.45 + 5 + Math.sin(t * 5 + i) * 2.5); dummy.updateMatrix();
      rockRings.setMatrixAt(rn++, dummy.matrix);
    }
  }
  rockRings.count = rn; rockRings.instanceMatrix.needsUpdate = true;
  M.lava.color.setHSL(0.012, 1, 0.5 + Math.sin(t * 4) * 0.06);

  wreckObjs.forEach((o, i) => {
    const w = D.wrecks[i]; o.visible = !(w.wait > 0) && !title;
    o.position.set(w.x, 0, w.y); o.userData.g.rotation.set(Math.sin(t * 0.3 + i) * 0.25, w.rot + t * 0.12, Math.cos(t * 0.25 + i) * 0.2);
    o.userData.g.position.y = 6 + (w.prog > 0 ? Math.sin(t * 40) * 1.5 : 0); o.userData.g.userData.light.material.opacity = 0.5 + 0.5 * Math.sin(t * 4 + i);
  });
  for (const o of wormObjs) { o.userData.a.rotation.y = -t * 1.6; o.userData.b.rotation.y = -t * 2.6; }
  for (const o of holeObjs) { o.userData.a.rotation.y = -t * 2; o.userData.b.rotation.y = -t * 0.7; }
  for (let i = 0; i < fallPool.length; i++) {
    const f = D.falling[i], o = fallPool[i]; o.visible = !!f;
    if (f) { const k = Math.min(1, f.t / 0.5), out = Math.min(1, (f.life - f.t) / 0.5); o.position.set(f.x - f.vx * (1 - k), 18 + 260 * (1 - k), f.y - f.vy * (1 - k)); o.rotation.y = -Math.atan2(f.vy, f.vx); o.scale.setScalar(out); o.userData.c.rotation.x = t * 5; }
  }
  airObjs.forEach((o, i) => {
    const a = D.airs[i]; o.visible = !(a.wait > 0) && !title;
    o.position.set(a.x, 10 + Math.sin(t * 1.6 + a.bob) * 6, a.y); o.userData.petals.rotation.y = t * 0.6; o.scale.setScalar(1 + Math.sin(t * 2.2 + a.bob) * 0.06);
  });
  for (const o of streamObjs) { o.visible = !title; o.userData.map.offset.x = -(t * 0.9) % 1; }
  embers.forEach((o, i) => {
    const q = D.storm[i]; o.visible = !!q; if (!q) return;
    const k = Math.min(1, q.t / 1.4);
    o.position.set(q.x, 0, q.y); o.userData.rock.position.y = 10 + 620 * (1 - k); o.userData.rock.rotation.y = t * 5;
    o.userData.ring.scale.setScalar(62); o.userData.disc.scale.setScalar(Math.max(0.01, 62 * k));
  });
  cometG.visible = !!D.comet;
  if (D.comet) { cometG.position.set(D.comet.x, 16, D.comet.y); cometG.rotation.y = -Math.atan2(D.comet.vy, D.comet.vx); cometG.userData.core.rotation.x = t * 3; cometG.userData.ring.material.opacity = D.comet.near ? 0.95 : 0.35 + 0.2 * Math.sin(t * 6); }
  // the Sauerstern: rises over the station when it is lit and stays there for good
  sauer.visible = (D.star || D.won > 0) && !title && !c;
  if (sauer.visible) {
    const rise = D.star && D.mode === 'done' && D.show > 0 ? smooth((D.showT - 0.9) / 2.6) : 1, u = sauer.userData, big = D.star && D.show > 0 ? 1 + 0.9 * smooth(D.show) * rise : 1;
    sauer.position.set(0, 20 + 235 * rise, -60); sauer.scale.setScalar(Math.max(0.01, 0.62 * big * rise)); sauer.quaternion.copy(camera.quaternion);
    u.star.rotation.y = Math.sin(t * 0.9) * 0.7 + (1 - rise) * 12; u.rays.rotation.z = t * 0.12;
    u.a.material.opacity = 0.6 + 0.2 * Math.sin(t * 2.2);
  }
  shipG.visible = !!D.ship;
  if (D.ship) { shipG.position.set(D.ship.x, 34 + Math.sin(t) * 4, D.ship.y); shipG.rotation.y = -Math.atan2(D.ship.vy, D.ship.vx); }
  if (!D.sos && sosG) { scene.remove(sosG); sosG = null; }
  if (D.sos && !sosG) { sosG = K.bake(K.makeAstro(D.sos.crew.color)); sosG.userData.flame.visible = false; scene.add(sosG); }
  sosBeam.visible = !!D.sos && !D.sos.follow && !title;
  if (D.sos) {
    sosG.visible = !title;
    sosG.position.set(D.sos.x, 8 + Math.sin(t * 2) * 3, D.sos.y);
    if (D.sos.follow) sosG.rotation.set(0.35, Math.atan2(D.player.x - D.sos.x, D.player.y - D.sos.y), 0); else sosG.rotation.set(t * 0.5, t * 0.35, t * 0.4);
    sosBeam.position.set(D.sos.x, 440, D.sos.y); sosBeam.material.opacity = 0.2 + 0.14 * Math.sin(t * 5);
  }
  if (bossG) {
    bossG.visible = !!D.boss && !title;
    if (D.boss) {
      const b = D.boss, wild = b.state === 'aim' || b.state === 'dash';
      bossG.position.set(b.x, 14 + Math.sin(b.wob) * 5, b.y);
      bossG.rotation.set(0, wild ? Math.atan2(b.ax, b.ay) : Math.atan2(D.player.x - b.x, D.player.y - b.y), b.state === 'stun' ? Math.sin(t * 9) * 0.2 : 0);
      bossG.userData.arms.forEach((seg, i) => seg.forEach((q, j) => { q.position.y = 4 + Math.sin(t * (wild ? 9 : 2.6) + i + j * 0.7) * j * 3.4; }));
      bossG.userData.skin.color.set(b.state === 'stun' ? '#9aa7bd' : wild ? '#ff4f8a' : '#9a5cff');
      bossG.scale.setScalar(b.state === 'aim' ? 1 + Math.sin(t * 28) * 0.03 : 1);
    }
  }

  // aliens
  for (let i = 0; i < foeObjs.length; i++) {
    const e = D.foes[i], f = foeObjs[i];
    if (!e || e.state === 'dead' || title) { f.g.visible = false; continue; }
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

  droneG.visible = D.hasDrone && !c;
  if (D.hasDrone) {
    if (title) droneG.position.set(Math.cos(-t * 0.5) * 380, 60, Math.sin(-t * 0.5) * 380);
    else droneG.position.set(D.drone.x, 34 + Math.sin(t * 6) * 2, D.drone.y);
    droneG.rotation.y = t * 3;
  }

  // astronaut
  const p = D.player;
  const blink = p.inv > 0 && Math.floor(t * 16) % 2 === 1;
  playerG.visible = !blink && inHelmet < 0.7;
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
  shieldMesh.visible = p.shield > 0 && !c && inHelmet < 0.7;
  rocket.visible = tractor.visible = false;
  const ud = playerG.userData; ud.alarm.visible = false; playerG.scale.setScalar(1); playerG.rotation.z = 0;
  if (title) {                                             // circles the station on the title screen
    const a = t * 0.32; playerG.position.set(Math.cos(a) * 400, 40 + Math.sin(t * 0.9) * 24, Math.sin(a) * 400);
    playerG.rotation.set(0.55, -a, 0); flame.visible = true; flame.scale.y = 18 + Math.sin(t * 40) * 5;
  }
  if (c) filmPose(D, c, p, t, smooth);

  // the others, each in a suit of their own colour
  for (const m of D.mates) {
    if (mateGs[m.slot]) continue;
    const g = mateGs[m.slot] = K.bake(K.makeAstro(D.mateColors[m.slot])); g.rotation.order = 'YXZ'; scene.add(g);
    const sh = g.userData.bubble = mesh(G.sphere, basic('#8cbeff', { transparent: true, opacity: 0.22, depthWrite: false }), 0, 22, 0); sh.scale.setScalar(30); g.add(sh);
  }
  mateGs.forEach((mateG, slot) => {
    const m = D.mates.find(q => q.slot === slot);
    mateG.visible = !!m && !(m.inv > 0 && Math.floor(t * 16) % 2 === 1);
    if (!m) return;
    const u = mateG.userData, k = m.walkK, v = Math.min(1, Math.hypot(m.vx, m.vy) / 200), sw = Math.sin(m.walkT * 0.2) * 0.75 * k * Math.min(1, v * 3), b = m.buildT > 0;
    mateG.position.set(m.x, (6 + Math.sin(t * 3 + 2 + slot) * 2.5) * (1 - k) + (b ? Math.abs(Math.sin(t * 22)) * 1.5 : 0), m.y);
    mateG.rotation.y = Math.PI / 2 - m.ang; mateG.rotation.x += (v * 0.6 * (1 - k) - mateG.rotation.x) * 0.2;
    u.legs[0].rotation.x = sw; u.legs[1].rotation.x = -sw;
    u.arms[0].rotation.x = -0.5 * (1 - k) - sw * 0.8; u.arms[1].rotation.x = b ? -1.5 + Math.sin(t * 22) * 0.75 : -0.5 * (1 - k) + sw * 0.8;
    if (D.show > 0 && k > 0.5) { u.arms[0].rotation.x = u.arms[1].rotation.x = -2.7; mateG.position.y = Math.abs(Math.sin(t * 8)) * 9; }
    u.hammer.visible = b; u.flame.visible = m.thrust && k < 0.5; u.flame.scale.y = 16 + Math.sin(t * 40) * 5; u.bubble.visible = m.shield > 0;
  });

  // particles
  const n = Math.min(D.parts.length, MAX_PARTS);
  for (let i = 0; i < n; i++) {
    const q = D.parts[i], k = 1 - q.t / q.life, c = col(q.color);
    partPos[i * 3] = q.x; partPos[i * 3 + 1] = q.h !== undefined ? q.h : 14 + q.size * 3 + (1 - k) * 14; partPos[i * 3 + 2] = q.y;
    if (inHelmet > 0.5 && Math.hypot(q.x - p.x, q.y - p.y) < 55) partPos[i * 3 + 1] = -9000;       // a spark right at the visor would fill the screen
    partCol[i * 3] = c.r * k; partCol[i * 3 + 1] = c.g * k; partCol[i * 3 + 2] = c.b * k;
  }
  partPoints.geometry.setDrawRange(0, n);
  partPoints.geometry.attributes.position.needsUpdate = true;
  partPoints.geometry.attributes.color.needsUpdate = true;

  // how many screen pixels one world unit covers next to the astronaut
  const a = project(p.x, p.y, 0), b = project(p.x + 10, p.y, 0);
  ppu = inHelmet > 0.5 ? Math.min(1.2, D.zoom) : Math.abs(b[0] - a[0]) / 10;

  renderer.render(scene, camera);
  if (inHelmet > 0.65) {                                   // the hands are drawn on top, they never poke into walls
    if (!hands) hands = K.makeHands();
    hands.tick(D, t, sp);
    renderer.autoClear = false; renderer.clearDepth();
    renderer.render(hands.scene, hands.cam);
    renderer.autoClear = true;
  }
}

// the short film: running out of air, the rescue, and the way home
function filmPose(D, c, p, t, smooth) {
  const g = playerG, u = g.userData, r = rocket.userData;
  playerG.visible = true; flame.visible = false; u.hammer.visible = false;
  const siren = () => { const q = D.reduceFlash || Math.floor(t * 4) % 2 ? '#4d7dff' : '#ff4f4f'; r.siren.material.color.set(q); r.sg.material.color.set(q); r.flame.scale.y = 44 + Math.sin(t * 40) * 9; };
  if (c.t < c.F) {
    // kicks and grabs for air, then goes limp
    const k = c.t / c.F, wild = Math.pow(1 - k, 1.4), q = c.t * 15;
    g.position.y = 6 + smooth(k) * 16;
    g.rotation.set(-0.1 - smooth(k) * 0.75, (1 - smooth(k * 2.5)) * Math.atan2(Math.sin(Math.PI / 2 - p.ang), Math.cos(Math.PI / 2 - p.ang)) + smooth(k) * 0.7, Math.sin(c.t * 5) * 0.25 * wild + smooth(k) * 0.6);
    u.legs[0].rotation.x = Math.sin(q) * 0.9 * wild - 0.35 * k; u.legs[1].rotation.x = -Math.sin(q) * 0.9 * wild + 0.2 * k;
    u.arms[0].rotation.x = -2.2 * wild + Math.sin(q * 1.2) * 0.5 * wild - 0.7 * k; u.arms[1].rotation.x = -2.2 * wild - Math.sin(q * 1.2) * 0.5 * wild - 0.4 * k;
    u.alarm.visible = D.reduceFlash || Math.floor(c.t * 5) % 2 === 0;
    return;
  }
  siren();
  if (c.t < c.A) {
    const k = c.t - c.F, inn = 1 - Math.pow(1 - Math.min(1, k / 1.1), 3), grab = smooth((k - 1.05) / 0.75), out = Math.pow(Math.max(0, k - 2.0), 2);
    rocket.visible = true;
    rocket.position.set(p.x - 900 * (1 - inn) + out * 900, 92 + 130 * (1 - inn) + out * 150, p.y - 30 - 260 * (1 - inn));
    rocket.rotation.set(Math.sin(t * 2) * 0.05, -0.28 * (1 - inn), out * 0.35 + (1 - inn) * -0.15);
    tractor.visible = k > 0.95 && k < 1.9;
    tractor.position.set(p.x, 48, p.y - 16); tractor.scale.set(1, 1, 1);
    g.position.set(p.x, 22 + 66 * grab, p.y - 24 * grab); g.scale.setScalar(Math.max(0.01, 1 - 0.85 * grab)); g.visible = grab < 0.98;
    g.rotation.set(-0.85, 0.7 + k, 0.6);
    u.legs[0].rotation.x = -0.35; u.legs[1].rotation.x = 0.2; u.arms[0].rotation.x = -0.7; u.arms[1].rotation.x = -0.4;
    return;
  }
  // back home: the rocket hovers over the deck and lets the astronaut down
  const k = c.t - c.B, inn = 1 - Math.pow(1 - Math.min(1, k / 1.1), 3), down = smooth((k - 1.05) / 0.9), out = Math.pow(Math.max(0, k - 2.1), 2);
  rocket.visible = true;
  rocket.position.set(-1000 * (1 - inn) + out * 1300, 140 + 160 * (1 - inn) + out * 260, -40 - 200 * (1 - inn)); rocket.rotation.set(0, 0, out * 0.4 - (1 - inn) * 0.15);
  tractor.visible = k > 0.95 && k < 2.1; tractor.position.set(0, 74, -40); tractor.scale.set(1.2, 1.5, 1.2);
  g.visible = k > 1.05; g.position.set(0, 100 * (1 - down), -40); g.scale.setScalar(0.3 + 0.7 * down); g.rotation.set(0, (1 - down) * 3, 0);
  K.walkPose(g, 0, 0);
  if (down >= 1) u.arms[1].rotation.x = -2.7 + Math.sin(t * 13) * 0.35;      // waves goodbye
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
  camera = new THREE.PerspectiveCamera(FOV, 1, 10, 16000);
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
  get info() { return renderer.info.render; },
  render,
  project,
  get scene() { return scene; }
};
