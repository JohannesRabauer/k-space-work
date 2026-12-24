// Building blocks for the 3D view: textures, characters, ships, decorations and the hospital room.
import * as THREE from '../vendor/three.module.min.js';

export const TAU = Math.PI * 2;
export const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
export const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });
export const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };

const sphere = new THREE.SphereGeometry(1, 24, 16);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 24);
const box = new THREE.BoxGeometry(1, 1, 1);
const cone = new THREE.ConeGeometry(1, 1, 20);
export const ball = (m, r, x, y, z) => { const o = mesh(sphere, m, x, y, z); o.scale.setScalar(r); return o; };
export const can = (m, r, h, x, y, z) => { const o = mesh(cyl, m, x, y, z); o.scale.set(r, h, r); return o; };
export const block = (m, w, h, d, x, y, z) => { const o = mesh(box, m, x, y, z); o.scale.set(w, h, d); return o; };
export const spike = (m, r, h, x, y, z) => { const o = mesh(cone, m, x, y, z); o.scale.set(r, h, r); return o; };

const white = lam('#f4f6fb'), grey = lam('#9aa7bd'), dark = lam('#24365e'), orange = lam('#ff8a5c');
const cyan = lam('#35c8f5', { emissive: '#0b5a78' }), glass = lam('#9be8ff', { transparent: true, opacity: 0.45, depthWrite: false });
export const gold = new THREE.MeshPhongMaterial({ color: '#ffc23d', emissive: '#6a4300', specular: '#fff2b8', shininess: 60 });

// ---------------------------------------------------------------- textures
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const glowTex = canvasTex(128, 128, g => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});
export function glow(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(size, size, 1);
  return s;
}
const emojiCache = new Map();
export function emojiSprite(icon, size) {
  if (!emojiCache.has(icon)) emojiCache.set(icon, canvasTex(96, 96, g => {
    g.font = '72px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(icon, 48, 53);
  }));
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiCache.get(icon), transparent: true, alphaTest: 0.1 }));
  s.scale.set(size, size, 1);
  return s;
}
// wispy nebula from layered noise, coloured between two hues and faded out towards the edge
export function cloudTexture(hue, spread) {
  const N = 256, grid = Array.from({ length: 64 * 64 }, Math.random);
  const at = (x, y) => grid[(y & 63) * 64 + (x & 63)];
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return (at(xi, yi) * (1 - a) + at(xi + 1, yi) * a) * (1 - b) + (at(xi, yi + 1) * (1 - a) + at(xi + 1, yi + 1) * a) * b;
  };
  const fbm = (x, y) => { let s = 0, k = 0.5; for (let o = 0; o < 5; o++) { s += noise(x, y) * k; x = x * 2.03 + 7; y = y * 2.03 + 3; k *= 0.5; } return s; };
  const c1 = new THREE.Color().setHSL((((hue - spread / 2) % 360) + 360) % 360 / 360, 0.85, 0.5), c2 = new THREE.Color().setHSL((((hue + spread / 2) % 360) + 360) % 360 / 360, 0.9, 0.62);
  return canvasTex(N, N, g => {
    const im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const px = x / N * 5, py = y / N * 5, wx = fbm(px + 9, py), wy = fbm(px, py + 17);
      const d = Math.hypot(x / N - 0.5, y / N - 0.5) * 2, edge = Math.max(0, 1 - d * d);
      const n = Math.max(0, fbm(px + wx * 2.6, py + wy * 2.6) - 0.36) * 2.3 * edge * edge, m = Math.min(1, wx * 1.3), i = (y * N + x) * 4;
      const l = Math.min(1, n * 1.15) * 255, j = Math.random() - 0.5;
      im.data[i] = l * (c1.r + (c2.r - c1.r) * m) + n * n * 40 + j; im.data[i + 1] = l * (c1.g + (c2.g - c1.g) * m) + n * n * 40 + j; im.data[i + 2] = l * (c1.b + (c2.b - c1.b) * m) + n * n * 40 + j; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  });
}
export const galaxyTexture = canvasTex(512, 512, g => {
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2600; i++) {
    const d = Math.pow(Math.random(), 0.7) * 235, arm = Math.floor(Math.random() * 3) * TAU / 3;
    const a = arm + d * 0.021 + (Math.random() - 0.5) * (0.9 - d / 420);
    g.fillStyle = `hsla(${d < 60 ? 45 : 215 + Math.random() * 90},90%,${68 + Math.random() * 25}%,${0.2 + Math.random() * 0.5})`;
    g.beginPath(); g.arc(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 0.6 + Math.random() * 1.7, 0, TAU); g.fill();
  }
  const r = g.createRadialGradient(256, 256, 0, 256, 256, 105);
  r.addColorStop(0, 'rgba(255,240,205,0.95)'); r.addColorStop(0.4, 'rgba(255,205,155,0.28)'); r.addColorStop(1, 'rgba(255,190,150,0)');
  g.fillStyle = r; g.fillRect(0, 0, 512, 512);
});
export function planetTexture(hue, kind) {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = `hsl(${hue},50%,42%)`; g.fillRect(0, 0, w, h);
    if (kind === 'gas') {
      for (let y = 0; y < h;) {
        const b = 6 + Math.random() * 22;
        g.fillStyle = `hsla(${hue + (Math.random() - 0.5) * 50},${45 + Math.random() * 35}%,${30 + Math.random() * 38}%,0.85)`;
        g.beginPath(); g.moveTo(0, y);
        for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / w * TAU * 3 + y) * 3);
        g.lineTo(w, y + b + 4); g.lineTo(0, y + b + 4); g.fill();
        y += b;
      }
      g.fillStyle = `hsla(${hue + 20},80%,72%,0.8)`; g.beginPath(); g.ellipse(180, 165, 34, 15, 0, 0, TAU); g.fill();
    } else {
      for (let i = 0; i < 60; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 5 + Math.random() * 34;
        g.fillStyle = `hsla(${hue + (Math.random() - 0.5) * 60},55%,${22 + Math.random() * 45}%,0.45)`;
        for (const o of [-w, 0, w]) { g.beginPath(); g.ellipse(x + o, y, r * 1.5, r, 0, 0, TAU); g.fill(); }
      }
    }
  });
}
export const spiralTexture = canvasTex(256, 256, g => {
  g.translate(128, 128);
  for (let k = 0; k < 4; k++) {
    g.rotate(TAU / 4);
    for (let i = 0; i < 90; i++) {
      const d = 8 + i * 1.25, a = i * 0.055;
      g.fillStyle = `rgba(255,255,255,${0.55 * (1 - i / 90)})`;
      g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 4 + i * 0.13, 0, TAU); g.fill();
    }
  }
});

// deck floor: gets richer with every stage of the station
export function floorTexture(stage, accent, base) {
  return canvasTex(1024, 1024, g => {
    const C = 512;
    g.fillStyle = base; g.fillRect(0, 0, 1024, 1024);
    const v = g.createRadialGradient(C, C, 80, C, C, C);
    v.addColorStop(0, 'rgba(255,255,255,0.35)'); v.addColorStop(1, 'rgba(20,30,80,0.32)');
    g.fillStyle = v; g.fillRect(0, 0, 1024, 1024);
    // panels
    g.strokeStyle = 'rgba(40,55,110,0.22)'; g.lineWidth = 3;
    for (const r of [170, 250, 330, 410, 480]) { g.beginPath(); g.arc(C, C, r, 0, TAU); g.stroke(); }
    for (let i = 0; i < 32; i++) {
      const a = i * TAU / 32, r0 = i % 4 ? (i % 2 ? 330 : 250) : 170;
      g.beginPath(); g.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0); g.lineTo(C + Math.cos(a) * 505, C + Math.sin(a) * 505); g.stroke();
    }
    const ring = (r, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(C, C, r, 0, TAU); g.stroke(); };
    ring(165, 9, accent);
    if (stage >= 2) {                                     // coloured tiles
      for (let i = 0; i < 32; i++) {
        if (i % 2) continue;
        g.fillStyle = accent; g.globalAlpha = 0.24;
        g.beginPath(); g.arc(C, C, 480, i * TAU / 32, (i + 1) * TAU / 32); g.arc(C, C, 410, (i + 1) * TAU / 32, i * TAU / 32, true); g.fill();
        g.globalAlpha = 1;
      }
    }
    if (stage >= 3) { ring(492, 8, '#7df0ff'); ring(405, 5, '#7df0ff'); }
    if (stage >= 4) {                                     // golden star
      g.strokeStyle = '#ffc23d'; g.lineWidth = 9; g.lineJoin = 'round';
      g.beginPath();
      for (let i = 0; i <= 16; i++) { const a = i * TAU / 16, r = i % 2 ? 185 : 318; g[i ? 'lineTo' : 'moveTo'](C + Math.cos(a) * r, C + Math.sin(a) * r); }
      g.stroke();
      if (stage >= 5) { g.fillStyle = 'rgba(255,194,61,0.2)'; g.fill(); }
    }
    if (stage >= 6) for (let i = 0; i < 48; i++) {        // gems in the floor
      const a = i * TAU / 48;
      g.fillStyle = i % 3 ? '#fff3c4' : '#ffc23d';
      g.beginPath(); g.arc(C + Math.cos(a) * 445, C + Math.sin(a) * 445, i % 3 ? 5 : 10, 0, TAU); g.fill();
    }
    if (stage >= 7) { ring(150, 6, '#ffc23d'); ring(350, 6, '#ff8ad1'); ring(362, 4, '#c98bff'); }
  });
}

// ---------------------------------------------------------------- characters
export function makeAstro(suitColor) {
  const G = new THREE.Group(), body = new THREE.Group(), legs = [], arms = [];
  const suit = suitColor ? lam(suitColor) : white, trim = suitColor ? white : orange;
  for (const sx of [-6, 6]) {
    const hip = new THREE.Group(); hip.position.set(sx, 17, 0);
    hip.add(mesh(new THREE.CapsuleGeometry(5, 9, 4, 10), suit, 0, -8, 0));
    const foot = ball(grey, 1, 0, -14.5, 1.5); foot.scale.set(5.6, 4, 7);
    hip.add(foot); legs.push(hip); body.add(hip);
  }
  body.add(mesh(new THREE.CapsuleGeometry(11, 11, 6, 14), suit, 0, 27, 0), can(trim, 11.4, 3.2, 0, 24, 0));
  for (const sx of [-15, 15]) {
    const sh = new THREE.Group(); sh.position.set(sx, 33, 0);
    sh.add(mesh(new THREE.CapsuleGeometry(4, 9, 4, 8), suit, 0, -7, 0));
    sh.rotation.z = sx > 0 ? 0.25 : -0.25;
    arms.push(sh); body.add(sh);
  }
  body.add(ball(white, 12.5, 0, 45, 0));
  const visorMat = new THREE.MeshPhongMaterial({ color: '#24365e', specular: '#ffffff', shininess: 90 });
  const visor = ball(visorMat, 1, 0, 45.5, 5.5); visor.scale.set(9.5, 8, 8.6); body.add(visor);
  body.add(block(grey, 18, 20, 9, 0, 27, -12.5), can(cyan, 4.4, 16, 0, 28, -18.5));
  const flame = spike(basic('#ffb02e'), 5, 18, 0, 7, -13); flame.rotation.x = Math.PI; body.add(flame);
  const alarm = ball(basic('#ff3b3b'), 2.6, 0, 58.5, 0); alarm.visible = false; body.add(alarm);
  const hammer = new THREE.Group(); hammer.position.set(0, -15, 0);
  hammer.add(block(lam('#b07a45'), 2.6, 2.6, 18, 0, 0, 8), block(grey, 11, 6.5, 6.5, 0, 0, 17));
  hammer.visible = false; arms[1].add(hammer);
  body.scale.setScalar(0.82);
  G.add(body);
  dyn(body, ...legs, ...arms, flame, hammer, alarm);
  G.userData = { body, legs, arms, flame, hammer, alarm, visorMat };
  G.rotation.order = 'YXZ';
  return G;
}
export function walkPose(g, phase, amp) {
  const { legs, arms } = g.userData, s = Math.sin(phase) * amp;
  legs[0].rotation.x = s; legs[1].rotation.x = -s; arms[0].rotation.x = -s * 0.8; arms[1].rotation.x = s * 0.8;
}

export function makeRescueRocket() {                      // nose points to +x
  const g = new THREE.Group(), b = new THREE.Group();
  const red = lam('#ff4f4f');
  const hull = can(white, 26, 92, 0, 0, 0); hull.rotation.z = Math.PI / 2;
  const nose = spike(red, 26, 40, 66, 0, 0); nose.rotation.z = -Math.PI / 2;
  const band = can(red, 26.6, 8, 38, 0, 0); band.rotation.z = Math.PI / 2;
  const jet = can(dark, 17, 14, -52, 0, 0); jet.rotation.z = Math.PI / 2;
  b.add(hull, nose, band, jet, ball(glass, 11, 30, 17, 0), ball(cyan, 9, 30, 15, 0));
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Group(); f.rotation.x = i * TAU / 3;
    const fin = block(red, 30, 30, 4, -38, 32, 0); fin.rotation.z = 0.5; f.add(fin); b.add(f);
  }
  for (const z of [-26, 26]) b.add(block(red, 26, 8, 2, -8, 2, z), block(red, 8, 26, 2, -8, 2, z));
  b.add(block(red, 26, 2, 8, -8, 26, 0), block(red, 8, 2, 26, -8, 26, 0));
  const flame = spike(basic('#ffb02e'), 14, 50, -84, 0, 0); flame.rotation.z = Math.PI / 2;
  const core = spike(basic('#fff3a6'), 7, 30, -74, 0, 0); core.rotation.z = Math.PI / 2;
  const siren = ball(basic('#4d7dff'), 6, 14, 28, 0), sg = glow('#4d7dff', 130, 0.8); sg.position.set(14, 30, 0);
  const fg = glow('#ff9d3c', 170, 0.7); fg.position.set(-85, 0, 0);
  b.add(flame, core, siren, sg, fg);
  g.add(b);
  g.userData = { b, flame, core, siren, sg };
  return g;
}

export function makeWreck(type) {
  const g = new THREE.Group(), rust = lam('#8d93ad'), panel = lam('#3e62c9', { emissive: '#122457' });
  if (type === 0) {                                       // satellite
    g.add(block(gold, 26, 22, 22, 0, 0, 0));
    for (const s of [-1, 1]) { const p = block(panel, 46, 2, 24, s * 42, s * 3, 0); p.rotation.z = s * 0.25; g.add(p, block(grey, 8, 3, 3, s * 17, 0, 0)); }
    const d = mesh(new THREE.ConeGeometry(14, 8, 18, 1, true), lam('#f4f6fb', { side: THREE.DoubleSide }), 0, 18, 0); d.rotation.x = Math.PI; g.add(d);
  } else if (type === 1) {                                // broken rocket
    const h = can(rust, 17, 54, -8, 0, 0); h.rotation.z = Math.PI / 2 + 0.15;
    const n = spike(orange, 17, 26, 48, 12, 10); n.rotation.z = -Math.PI / 2 + 0.6;
    g.add(h, n, block(orange, 22, 24, 3, -30, 14, 0), block(orange, 22, 3, 24, -30, -2, 14), ball(glass, 8, 6, 14, 0));
  } else {                                                // torn-off station ring
    const r = mesh(new THREE.TorusGeometry(34, 8, 8, 18, 4.1), rust); r.rotation.x = Math.PI / 2 - 0.3;
    g.add(r, ball(cyan, 10, 0, 4, 0), block(panel, 34, 2, 18, 30, 12, 26));
  }
  const l = glow('#ffd27a', 60, 0.9); l.position.y = 24; g.add(l);
  g.userData.light = l;
  return g;
}

export function makeFreighter() {
  const g = new THREE.Group();
  g.add(block(lam('#dfe6f5'), 190, 26, 46, 0, 0, 0), block(orange, 34, 34, 50, 92, 8, 0), block(glass, 14, 12, 40, 108, 16, 0));
  ['#ff7b6b', '#ffd84d', '#6fdc7c', '#59c8ff', '#b98bff'].forEach((c, i) => g.add(block(lam(c), 26, 26, 42, -74 + i * 30, 26, 0)));
  for (const z of [-16, 16]) { const f = spike(basic('#7df0ff'), 9, 60, -124, 0, z); f.rotation.z = Math.PI / 2; g.add(f); const q = glow('#59c8ff', 120, 0.8); q.position.set(-110, 0, z); g.add(q); }
  return g;
}

export function makeGuardian() {
  const g = new THREE.Group(), skin = lam('#9a5cff', { emissive: '#2a0f5a' }), arms = [];
  const head = ball(skin, 1, 0, 26, 0); head.scale.set(48, 42, 48); g.add(head);
  for (const sx of [-17, 17]) g.add(ball(basic('#ffffff'), 13, sx, 32, 36), ball(basic('#1c2444'), 6.5, sx, 31, 46));
  const brow = block(lam('#5a2ab0'), 50, 6, 10, 0, 47, 38); g.add(brow);
  for (let i = 0; i < 8; i++) {
    const a = new THREE.Group(); a.rotation.y = i * TAU / 8 + 0.2;
    const seg = [];
    for (let j = 0; j < 6; j++) { const b = ball(j % 2 ? lam('#c79bff') : skin, 13 - j * 1.7, 34 + j * 15, 4, 0); seg.push(b); a.add(b); }
    seg.forEach(q => dyn(q)); arms.push(seg); g.add(a);
  }
  const c = new THREE.Group(); c.position.y = 66;
  c.add(can(gold, 20, 8, 0, 0, 0)); for (let i = 0; i < 6; i++) c.add(spike(gold, 5, 16, Math.cos(i * TAU / 6) * 17, 10, Math.sin(i * TAU / 6) * 17));
  g.add(c);
  const gl = glow('#a35cff', 330, 0.55); gl.position.y = 20; g.add(gl);
  g.userData = { arms, skin };
  return g;
}

export function makeWhale() {
  const g = new THREE.Group(), m = lam('#3f6fd8', { emissive: '#14306e' }), belly = lam('#a9d8ff', { emissive: '#1f4d7a' });
  const b = ball(m, 1, 0, 0, 0); b.scale.set(210, 78, 88);
  const u = ball(belly, 1, 30, -18, 0); u.scale.set(165, 66, 78);
  g.add(b, u);
  const fins = [];
  for (const s of [-1, 1]) { const f = ball(m, 1, 40, -20, s * 105); f.scale.set(34, 8, 72); f.rotation.y = s * 0.5; fins.push(f); g.add(f); g.add(ball(basic('#ffffff'), 8, 150, 14, s * 52)); }
  const tail = new THREE.Group(); tail.position.set(-185, 6, 0);
  const st = ball(m, 1, -50, 0, 0); st.scale.set(75, 24, 26); tail.add(st);
  for (const s of [-1, 1]) { const f = ball(m, 1, -118, 6, s * 38); f.scale.set(30, 8, 50); f.rotation.y = -s * 0.6; tail.add(f); }
  g.add(tail);
  for (let i = 0; i < 16; i++) { const q = glow('#8df3ff', 34, 0.9); q.position.set(130 - i * 18, 66 - Math.abs(i - 6) * 2.4, Math.sin(i * 2.1) * 34); g.add(q); }
  g.userData = { tail, fins };
  return g;
}

// ---------------------------------------------------------------- showpieces on the deck
// Each returns { o, tick } and is placed by the caller; `spin` style animation lives in tick(t).
export function makeDecor(id) {
  const g = new THREE.Group(), leaf = lam('#3fbf5a', { flatShading: true }), leaf2 = lam('#7ee07a', { flatShading: true });
  if (id === 'garden') {
    g.add(can(lam('#7a5236'), 25, 5, 0, 1, 0), can(lam('#4fae55'), 23, 6, 0, 2, 0));
    [[-9, 5, 1], [10, -3, 0.8], [2, 13, 0.6]].forEach(([x, z, s], i) => g.add(can(lam('#8a5a3a'), 2.4 * s, 20 * s, x, 13 * s, z), ball(i % 2 ? leaf2 : leaf, 13 * s, x, 30 * s, z), ball(leaf2, 8 * s, x + 6 * s, 37 * s, z)));
    for (let i = 0; i < 7; i++) g.add(ball(basic(['#ff8ad1', '#ffd84d', '#ffffff'][i % 3]), 2, Math.cos(i * 0.9) * 19, 7, Math.sin(i * 0.9) * 19));
    return { o: g };
  }
  if (id === 'fountain') {
    const drops = [];
    g.add(can(white, 25, 9, 0, 3, 0), can(cyan, 22, 9.4, 0, 3.4, 0), can(gold, 5, 26, 0, 12, 0), can(white, 11, 3, 0, 25, 0));
    for (let i = 0; i < 18; i++) { const d = ball(basic('#bff4ff'), 2.3, 0, 0, 0); drops.push(dyn(d)); g.add(d); }
    return { o: g, tick: t => drops.forEach((d, i) => { const k = (t * 0.8 + i / 18) % 1, a = i * 2.4; d.position.set(Math.cos(a) * 19 * k, 27 + 62 * k * (1 - k) * 1.5 - 20 * k, Math.sin(a) * 19 * k); }) };
  }
  if (id === 'crystals') {
    const c = ['#c98bff', '#7df0ff', '#ff8ad1'];
    [[0, 0, 42, 9], [-13, 5, 26, 7], [12, 7, 30, 7], [4, -13, 22, 6], [-9, -10, 18, 5]].forEach(([x, z, h, r], i) => {
      const o = mesh(new THREE.OctahedronGeometry(1), lam(c[i % 3], { emissive: c[i % 3], emissiveIntensity: 0.45, flatShading: true }), x, h * 0.45, z);
      o.scale.set(r, h * 0.62, r); o.rotation.z = -x * 0.018; g.add(o);
    });
    const q = glow('#c98bff', 110, 0.7); q.position.y = 20; g.add(q);
    return { o: g, tick: t => { q.material.opacity = 0.55 + Math.sin(t * 2) * 0.2; } };
  }
  if (id === 'aquarium') {
    const fish = [];
    g.add(can(gold, 23, 5, 0, 0, 0), can(lam('#2f9be0', { transparent: true, opacity: 0.5, emissive: '#0b4a7a', depthWrite: false }), 20, 40, 0, 22, 0), can(gold, 22, 4, 0, 43, 0));
    ['#ff9d3c', '#ffd84d', '#ff6b8b', '#f4f6fb'].forEach((c, i) => { const f = new THREE.Group(), b = ball(basic(c), 1, 0, 0, 0); b.scale.set(5, 3.4, 2); const tl = spike(basic(c), 3, 5, -6, 0, 0); tl.rotation.z = -Math.PI / 2; f.add(b, tl); fish.push(dyn(f)); g.add(f); });
    return { o: g, tick: t => fish.forEach((f, i) => { const a = -t * (0.7 + i * 0.13) + i * 1.7; f.position.set(Math.cos(a) * 12, 12 + i * 8 + Math.sin(t + i) * 2, Math.sin(a) * 12); f.rotation.y = -a + Math.PI / 2; }) };
  }
  if (id === 'telescope') {
    const d = new THREE.Group(); d.position.y = 16;
    g.add(can(white, 23, 18, 0, 6, 0), can(gold, 24, 3, 0, 16, 0));
    d.add(mesh(new THREE.SphereGeometry(22, 24, 12, 0, TAU, 0, Math.PI / 2), lam('#dfe6f5')));
    const tb = can(dark, 6, 36, 0, 22, 14); tb.rotation.x = 0.8; const rim = can(gold, 7.4, 5, 0, 34, 26); rim.rotation.x = 0.8; d.add(tb, rim); g.add(dyn(d));
    return { o: g, tick: t => { d.rotation.y = Math.sin(t * 0.25) * 1.6; } };
  }
  if (id === 'statue') {
    const a = makeAstro();
    a.traverse(o => { if (o.isMesh) o.material = gold; });
    a.userData.flame.visible = false; a.userData.arms[1].rotation.x = -2.8; a.position.y = 14; a.scale.setScalar(0.95);
    const s = mesh(new THREE.OctahedronGeometry(7), basic('#fff3a6'), 13, 74, 6), q = glow('#ffd84d', 90, 0.8); q.position.set(13, 74, 6);
    a.traverse(o => { o.userData.dyn = false; }); a.userData = {}; dyn(s);
    g.add(can(white, 20, 9, 0, 3, 0), can(gold, 16, 5, 0, 10, 0), a, s, q);
    return { o: g, tick: t => { s.rotation.y = t * 2; } };
  }
  if (id === 'halo') {
    const r = mesh(new THREE.TorusGeometry(1, 0.012, 8, 120), basic('#ffe9a8')), r2 = mesh(new THREE.TorusGeometry(1, 0.045, 8, 120), basic('#ffc23d', { transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.add(r, r2); dyn(g);
    return { o: g, tick: t => { g.rotation.set(Math.PI / 2 + Math.sin(t * 0.5) * 0.07, Math.cos(t * 0.5) * 0.07, 0); } };
  }
  if (id === 'crown') {
    const c = new THREE.Group();
    c.add(mesh(new THREE.CylinderGeometry(26, 23, 13, 32, 1, true), new THREE.MeshPhongMaterial({ color: '#ffc23d', emissive: '#7a5200', shininess: 80, side: THREE.DoubleSide })));
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; c.add(spike(gold, 6, 24, Math.cos(a) * 24, 16, Math.sin(a) * 24), ball(basic(['#ff5d73', '#59c8ff', '#7ee58a'][i % 3]), 4, Math.cos(a) * 25, 29, Math.sin(a) * 25)); }
    const q = glow('#ffd84d', 190, 0.8); dyn(c); g.add(c, q);
    return { o: g, tick: t => { c.rotation.y = t * 0.6; c.position.y = Math.sin(t * 1.3) * 4; } };
  }
  return { o: g };
}

// ---------------------------------------------------------------- hospital room (its own small scene)
export function makeHospital() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0c1230');
  scene.add(new THREE.HemisphereLight('#ffffff', '#8aa6d8', 2.1));
  const sun = new THREE.DirectionalLight('#fff4e0', 1.8); sun.position.set(120, 260, 220); scene.add(sun);

  const tiles = canvasTex(512, 512, g => { for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) { g.fillStyle = (x + y) % 2 ? '#d3ecf8' : '#f2fbff'; g.fillRect(x * 64, y * 64, 64, 64); } });
  const floor = mesh(new THREE.CircleGeometry(330, 48), new THREE.MeshLambertMaterial({ map: tiles })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  // curved back wall with a big round window
  const wall = mesh(new THREE.CylinderGeometry(300, 300, 230, 48, 1, true, Math.PI * 0.55, Math.PI * 0.9), lam('#c8e6f7', { side: THREE.BackSide }), 0, 115, 0); scene.add(wall);
  const stripe = mesh(new THREE.CylinderGeometry(298, 298, 16, 48, 1, true, Math.PI * 0.55, Math.PI * 0.9), lam('#ff8a8a', { side: THREE.BackSide }), 0, 62, 0); scene.add(stripe);
  const sky = canvasTex(512, 512, g => {
    const r = g.createLinearGradient(0, 0, 512, 512); r.addColorStop(0, '#1a1f5c'); r.addColorStop(1, '#5a2a80'); g.fillStyle = r; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 150; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.7})`; g.beginPath(); g.arc(Math.random() * 512, Math.random() * 512, Math.random() * 2.4, 0, TAU); g.fill(); }
    const p = g.createRadialGradient(330, 300, 10, 360, 340, 130); p.addColorStop(0, '#ffc79a'); p.addColorStop(1, '#a03d6a'); g.fillStyle = p; g.beginPath(); g.arc(360, 340, 110, 0, TAU); g.fill();
  });
  scene.add(mesh(new THREE.CircleGeometry(62, 48), new THREE.MeshBasicMaterial({ map: sky }), 0, 142, -272), mesh(new THREE.TorusGeometry(64, 6, 10, 48), white, 0, 142, -271));
  const cross = new THREE.Group(); cross.position.set(-150, 150, -222); cross.rotation.y = 0.55;
  cross.add(block(basic('#ff4f4f'), 46, 15, 5, 0, 0, 0), block(basic('#ff4f4f'), 15, 46, 5, 0, 0, 0)); scene.add(cross);

  // bed, seen from the foot end at an angle
  const bed = new THREE.Group(); bed.rotation.y = 0.42; scene.add(bed);
  bed.add(block(white, 66, 12, 128, 0, 30, 0), block(grey, 58, 8, 116, 0, 20, 0), block(lam('#eaf4ff'), 60, 10, 122, 0, 40, 0), block(lam('#59c8ff'), 68, 44, 5, 0, 48, -66), block(lam('#59c8ff'), 68, 24, 5, 0, 36, 66), block(lam('#ffd9e2'), 42, 9, 24, 0, 48, -46));
  for (const x of [-26, 26]) for (const z of [-52, 52]) bed.add(can(grey, 3, 20, x, 10, z));
  const patient = makeAstro(); patient.scale.setScalar(1.55); patient.position.set(0, 58, 34); patient.rotation.x = -Math.PI / 2;
  patient.userData.flame.visible = false; bed.add(patient);
  for (const o of patient.userData.body.children.slice(-5)) if (o.position && o.position.z < -10) o.visible = false;   // no backpack in bed
  const blanket = block(lam('#7fc8ff'), 63, 34, 66, 0, 58, 32), fold = block(white, 64, 35, 9, 0, 58, -3); bed.add(blanket, fold);

  // oxygen bottle that fills up, with a hose to the helmet
  const o2 = new THREE.Group(); o2.position.set(-98, 0, -22); scene.add(o2);
  const fill = can(basic('#35c8f5'), 17, 1, 0, 0, 0);
  o2.add(can(grey, 24, 8, 0, 4, 0), fill, can(glass, 20, 88, 0, 52, 0), mesh(new THREE.SphereGeometry(20, 24, 12, 0, TAU, 0, Math.PI / 2), white, 0, 96, 0), can(orange, 6, 14, 0, 120, 0));
  const hose = new THREE.CatmullRomCurve3([new THREE.Vector3(-98, 124, -22), new THREE.Vector3(-70, 150, -40), new THREE.Vector3(-42, 105, -48), new THREE.Vector3(-22, 74, -36)]);
  scene.add(mesh(new THREE.TubeGeometry(hose, 30, 3, 8), lam('#59c8ff')));

  // heart monitor
  const mc = document.createElement('canvas'); mc.width = 256; mc.height = 160;
  const mt = new THREE.CanvasTexture(mc); mt.colorSpace = THREE.SRGBColorSpace;
  const mon = new THREE.Group(); mon.position.set(88, 0, -72); mon.rotation.y = -0.35; scene.add(mon);
  mon.add(can(grey, 3, 84, 0, 42, 0), can(grey, 18, 4, 0, 2, 0), block(white, 74, 52, 12, 0, 106, 0), mesh(new THREE.PlaneGeometry(64, 41), new THREE.MeshBasicMaterial({ map: mt }), 0, 106, 6.5));

  // nurse robot
  const bot = new THREE.Group(); scene.add(bot);
  const head = new THREE.Group(); head.position.y = 92;
  const face = canvasTex(128, 96, g => { g.fillStyle = '#16204d'; g.fillRect(0, 0, 128, 96); g.fillStyle = '#7df0ff'; for (const x of [40, 88]) { g.beginPath(); g.arc(x, 40, 11, 0, TAU); g.fill(); } g.strokeStyle = '#7df0ff'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(64, 54, 20, 0.35, Math.PI - 0.35); g.stroke(); });
  head.add(block(white, 46, 36, 34, 0, 0, 0), mesh(new THREE.PlaneGeometry(38, 28), new THREE.MeshBasicMaterial({ map: face }), 0, 0, 17.6), block(white, 30, 14, 26, 0, 24, 0), block(basic('#ff4f4f'), 13, 4, 1, 0, 25, 13.6), block(basic('#ff4f4f'), 4, 13, 1, 0, 25, 13.6));
  const armsB = [];
  for (const s of [-1, 1]) { const a = new THREE.Group(); a.position.set(s * 25, 62, 0); a.add(can(grey, 4, 30, 0, -13, 0), ball(orange, 6.5, 0, -30, 0)); armsB.push(a); bot.add(a); }
  bot.add(can(white, 23, 46, 0, 48, 0), can(orange, 23.6, 6, 0, 40, 0), ball(dark, 17, 0, 16, 0), head);

  // the neighbour: a small alien with a thermometer
  const al = new THREE.Group(); al.position.set(190, 0, -130); al.rotation.y = -0.9; scene.add(al);
  const alb = ball(lam('#8fe56b'), 1, 0, 58, -18); alb.scale.set(24, 21, 22);
  al.add(block(white, 54, 14, 96, 0, 28, 0), block(lam('#ffd9e2'), 38, 9, 22, 0, 40, -34), alb, block(lam('#ffb86b'), 52, 18, 56, 0, 42, 20));
  for (const s of [-1, 1]) al.add(ball(basic('#ffffff'), 6, s * 9, 64, 1), ball(basic('#1c2444'), 3, s * 9, 64, 6.5));
  const th = can(basic('#ff5d73'), 1.6, 22, 9, 54, 12); th.rotation.x = 1; al.add(th);
  const plant = new THREE.Group(); plant.position.set(-205, 0, -110); plant.add(can(orange, 17, 28, 0, 14, 0)); for (let i = 0; i < 6; i++) { const l = ball(lam('#3fbf5a', { flatShading: true }), 1, Math.cos(i) * 12, 46 + i * 5, Math.sin(i * 2) * 12); l.scale.set(12, 18, 12); plant.add(l); } scene.add(plant);
  const hearts = [0, 1, 2, 3].map(() => { const h = emojiSprite('💚', 16); scene.add(h); return h; });

  const cam = new THREE.PerspectiveCamera(38, 1, 5, 2000);
  function tick(k, lt, aspect) {                          // k: 0..1 through the scene
    const e = Math.min(1, k * 1.25), full = 1 - Math.pow(1 - e, 2);
    fill.scale.y = 84 * full + 1; fill.position.y = 10 + 42 * full;
    // breathing, then the patient sits up and waves
    const up = Math.max(0, Math.min(1, (k - 0.66) / 0.2)), s = up * up * (3 - 2 * up);
    patient.rotation.x = -Math.PI / 2 + s * 1.15; patient.position.z = 34 - s * 20; patient.position.y = 58 - s * 6;
    patient.userData.body.scale.set(0.82, 0.82, 0.82 * (1 + Math.sin(lt * 3.2) * 0.05));
    patient.userData.arms[1].rotation.x = -2.7 * s + Math.sin(lt * 13) * 0.35 * s;
    patient.userData.visorMat.color.set(k < 0.35 ? '#24365e' : '#3f7ac0');
    bot.position.set(62 + Math.sin(lt * 0.9) * 12, Math.abs(Math.sin(lt * 5)) * 2, 40); bot.rotation.y = -0.75 + Math.sin(lt * 0.9) * 0.15;
    head.rotation.z = Math.sin(lt * 2.4) * 0.12; armsB[0].rotation.x = -1.2 + Math.sin(lt * 4) * 0.3; armsB[1].rotation.x = -0.3 - 2.2 * s;
    alb.scale.y = 21 * (1 + Math.sin(lt * 2.2) * 0.05);
    hearts.forEach((h, i) => { const q = (lt * 0.45 + i / 4) % 1; h.visible = k > 0.35; h.position.set(6 + Math.sin(i * 9 + q * 5) * 14, 105 + q * 60, -30); h.material.opacity = 1 - q; });
    const g = mc.getContext('2d');
    g.fillStyle = '#0e1740'; g.fillRect(0, 0, 256, 160); g.strokeStyle = 'rgba(125,240,255,0.15)'; g.lineWidth = 1;
    for (let x = 0; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 160); g.stroke(); }
    g.strokeStyle = k < 0.3 ? '#ffb347' : '#7ee58a'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath();
    const amp = 0.4 + 0.6 * full;
    for (let i = 0; i <= 64; i++) { const ph = ((i / 64) * 2 + lt * 0.9) % 1; const y = ph > 0.42 && ph < 0.48 ? 18 : ph >= 0.48 && ph < 0.54 ? -52 : ph >= 0.54 && ph < 0.6 ? 26 : 0; g[i ? 'lineTo' : 'moveTo'](i * 4, 92 + y * amp); }
    g.stroke(); g.fillStyle = '#ffffff'; g.font = '800 30px sans-serif'; g.fillText('O₂ ' + Math.round(full * 100) + ' %', 14, 34);
    mt.needsUpdate = true;
    const fit = Math.max(1, 1.25 / aspect), a = -0.28 + k * 0.4, d = (400 - k * 55) * fit;
    cam.aspect = aspect; cam.updateProjectionMatrix();
    cam.position.set(Math.sin(a) * d, 150 + 55 * fit, Math.cos(a) * d); cam.lookAt(2, 66, -14);
  }
  return { scene, cam, tick };
}

// ---------------------------------------------------------------- fewer draw calls
// Merges all still parts below `root` that share a kind of material. Moving parts are marked
// with dyn() and get merged on their own, so they can still be animated.
export const dyn = (...os) => { for (const o of os) o.userData.dyn = true; return os[0]; };
const bakedMats = new Map();
export function bake(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), buckets = new Map(), dead = [], movers = [];
  (function walk(n) {
    for (const o of n.children) {
      if (o.userData.dyn) { movers.push(o); continue; }
      if (o.isMesh && !o.isInstancedMesh && !o.material.map && !o.material.wireframe && o.visible) {
        const m = o.material;
        const key = m.transparent ? m.uuid : [m.type, m.flatShading, m.side, m.emissive ? m.emissive.getHex() : 0, m.emissiveIntensity || 0, m.shininess || 0].join();
        if (!buckets.has(key)) buckets.set(key, { m, key, list: [] });
        buckets.get(key).list.push(o); dead.push(o);
      }
      walk(o);
    }
  })(root);
  for (const { m, key, list } of buckets.values()) {
    let nv = 0, ni = 0;
    for (const o of list) { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), colr = new Float32Array(nv * 3), idx = new Uint32Array(ni);
    const v = new THREE.Vector3(), mx = new THREE.Matrix4(), nm = new THREE.Matrix3();
    let a = 0, b = 0;
    for (const o of list) {
      const g = o.geometry, p = g.attributes.position, q = g.attributes.normal, c = o.material.color;
      mx.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(mx);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(mx).toArray(pos, (a + i) * 3);
        v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize().toArray(nor, (a + i) * 3);
        colr[(a + i) * 3] = c.r; colr[(a + i) * 3 + 1] = c.g; colr[(a + i) * 3 + 2] = c.b;
      }
      const cnt = g.index ? g.index.count : p.count;
      for (let i = 0; i < cnt; i++) idx[b + i] = a + (g.index ? g.index.getX(i) : i);
      a += p.count; b += cnt;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    let mat = m;
    if (!m.transparent) {
      g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
      if (!bakedMats.has(key)) { const k = m.clone(); k.vertexColors = true; k.color.set('#ffffff'); bakedMats.set(key, k); }
      mat = bakedMats.get(key);
    }
    const o = new THREE.Mesh(g, mat); o.renderOrder = list[0].renderOrder; o.userData.own = true;
    root.add(o);
  }
  for (const o of dead) {
    if (o.children.length) { const g = new THREE.Group(); g.position.copy(o.position); g.quaternion.copy(o.quaternion); g.scale.copy(o.scale); g.userData = o.userData; o.parent.add(g); for (const c of o.children.slice()) g.add(c); }
    o.parent.remove(o);
  }
  for (const o of movers) if (!o.isMesh && !o.isSprite) bake(o);
  return root;
}

// ---------------------------------------------------------------- later sectors and the finale
export function makeAirBlossom() {
  const g = new THREE.Group(), petals = new THREE.Group();
  for (let i = 0; i < 6; i++) { const p = ball(lam('#8df3e0', { emissive: '#1f7a6a' }), 1, 0, 0, 0), a = i * TAU / 6; p.scale.set(15, 5, 8); p.position.set(Math.cos(a) * 15, 0, Math.sin(a) * 15); p.rotation.y = -a; petals.add(p); }
  petals.add(ball(basic('#fff3a6'), 8, 0, 4, 0));
  const shell = ball(new THREE.MeshPhongMaterial({ color: '#bffcf2', transparent: true, opacity: 0.28, shininess: 100, depthWrite: false }), 36, 0, 6, 0);
  dyn(petals); g.add(petals, shell, glow('#5ff0d8', 190, 0.6));
  g.userData = { petals, shell };
  return g;
}
const arrowTex = canvasTex(256, 128, g => {
  g.lineWidth = 17; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.beginPath(); g.moveTo(80, 24); g.lineTo(132, 64); g.lineTo(80, 104); g.stroke();
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.4})`; g.fillRect(Math.random() * 256, Math.random() * 128, 18 + Math.random() * 40, 2); }
});
export function makeStream(q) {
  const map = arrowTex.clone(); map.wrapS = THREE.RepeatWrapping; map.repeat.set(Math.round(q.len / 190), 1); map.needsUpdate = true;
  const g = new THREE.Group();
  const o = mesh(new THREE.PlaneGeometry(q.len, q.w * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, color: '#59d8ff', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  g.add(o);
  for (const s of [-1, 1]) g.add(mesh(new THREE.PlaneGeometry(q.len, 5).rotateX(-Math.PI / 2), basic('#7df0ff', { transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), 0, 0, s * q.w));
  g.position.set(q.x, -4, q.y); g.rotation.y = -q.ang;
  g.userData.map = map;
  return g;
}
export function makeEmber() {                             // falling piece of the ember rain with its warning ring
  const g = new THREE.Group(), rock = new THREE.Group();
  rock.add(mesh(new THREE.DodecahedronGeometry(17), basic('#ff6a2a')), glow('#ff7a3c', 130, 0.9));
  const tail = mesh(new THREE.ConeGeometry(14, 170, 10, 1, true), basic('#ffb02e', { transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }), 0, 90, 0); rock.add(tail);
  const ring = mesh(new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2), basic('#ff3b2f', { transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }));
  const disc = mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), basic('#ff3b2f', { transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
  g.add(rock, ring, disc); g.userData = { rock, ring, disc };
  return g;
}
export function makeComet() {
  const g = new THREE.Group(), core = mesh(new THREE.IcosahedronGeometry(24), lam('#d8fbff', { emissive: '#3fb8d8', flatShading: true }));
  const tail = mesh(new THREE.ConeGeometry(40, 520, 18, 1, true), basic('#8df3ff', { transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), -270, 0, 0); tail.rotation.z = Math.PI / 2;
  const ring = mesh(new THREE.RingGeometry(147, 151, 64).rotateX(-Math.PI / 2), basic('#8df3ff', { transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
  g.add(core, tail, ring, glow('#8df3ff', 260, 1)); g.userData = { core, ring };
  return g;
}
export function makeSauerstern() {                        // the star the whole game is about
  const g = new THREE.Group(), shape = new THREE.Shape();
  for (let i = 0; i <= 10; i++) { const a = i * TAU / 10 + Math.PI / 2, r = i % 2 ? 0.52 : 1; shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.12, bevelSegments: 3 }); geo.center();
  const star = mesh(geo, new THREE.MeshPhongMaterial({ color: '#ffd84d', emissive: '#c07a00', specular: '#fff8d0', shininess: 70 })); star.scale.setScalar(52);
  const a = glow('#ffd84d', 420, 0.75), b = glow('#7df0ff', 760, 0.3), rays = new THREE.Group();
  for (let i = 0; i < 10; i++) { const r = mesh(new THREE.PlaneGeometry(16, 420), basic('#ffe9a8', { transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); r.rotation.z = i * TAU / 10; rays.add(r); }
  rays.position.z = -14;
  g.add(b, a, rays, star); g.userData = { star, rays, a, b };
  return g;
}

// ---------------------------------------------------------------- first person: the astronaut's own hands
export function makeHands() {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, 1, 0.5, 200), rig = new THREE.Group();
  scene.add(new THREE.HemisphereLight('#ffffff', '#5a6fb0', 2.2), rig);
  const sun = new THREE.DirectionalLight('#fff1d8', 1.9); sun.position.set(-20, 40, 30); scene.add(sun);
  const suit = lam('#f4f6fb'), glove = lam('#ff8a5c'), palmM = lam('#8b97ae');
  const wc = document.createElement('canvas'); wc.width = 128; wc.height = 80;
  const wt = new THREE.CanvasTexture(wc); wt.colorSpace = THREE.SRGBColorSpace;
  const sides = [-1, 1].map(s => {
    const arm = new THREE.Group(), hand = new THREE.Group(), fingers = [];
    const sleeve = mesh(new THREE.CylinderGeometry(3.1, 4.6, 26, 20), suit, 0, 0, 14); sleeve.rotation.x = -Math.PI / 2;       // narrow end at the hand
    const ring = mesh(new THREE.TorusGeometry(3.3, 0.75, 10, 24), glove, 0, 0, 1.2), fold = mesh(new THREE.TorusGeometry(3.6, 0.5, 8, 24), palmM, 0, 0, 7);
    arm.add(sleeve, ring, fold, hand);
    const palm = ball(glove, 1, 0, 0, -3.4); palm.scale.set(3.3, 1.9, 3.9);
    const pad = ball(palmM, 1, 0, -0.75, -3.4); pad.scale.set(2.7, 1.5, 3.2);
    hand.add(palm, pad);
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Group(), tip = new THREE.Group(); f.position.set((i - 1.5) * 1.55, 0.1, -6.4 + Math.abs(i - 1.4) * 0.45);
      const a = mesh(new THREE.CapsuleGeometry(0.82, 1.9, 4, 10), glove, 0, 0, -1.1); a.rotation.x = Math.PI / 2;
      const b = mesh(new THREE.CapsuleGeometry(0.76, 1.5, 4, 10), glove, 0, 0, -1); b.rotation.x = Math.PI / 2;
      tip.position.z = -2.4; tip.add(b); f.add(a, tip); fingers.push([f, tip]); hand.add(f);
    }
    const th = new THREE.Group(); th.position.set(-s * 2.9, -0.2, -2.6); th.rotation.y = s * 0.75;
    const tm = mesh(new THREE.CapsuleGeometry(0.95, 2.4, 4, 10), glove, 0, 0, -1.7); tm.rotation.x = Math.PI / 2; th.add(tm); hand.add(th);
    if (s < 0) {                                           // a little oxygen display on the left wrist
      const box2 = block(lam('#24365e'), 5.4, 1.1, 4.2, 0.8, 3.5, 4.2), scr = mesh(new THREE.PlaneGeometry(4.8, 3.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: wt }), 0.8, 4.08, 4.2);
      arm.add(box2, scr);
    }
    rig.add(arm);
    return { s, arm, hand, fingers, th, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, curl: 0.4 };
  });
  const hammer = new THREE.Group(); hammer.position.set(0, -1.2, -5);
  hammer.add(can(lam('#b07a45'), 0.75, 15, 0, 4, 0), block(lam('#9aa7bd'), 3.4, 3.4, 7.5, 0, 11.5, -0.6)); hammer.visible = false;
  sides[1].hand.add(hammer);
  let grabT = 0, grabSide = 0, lastPop = 0, drawn = '', last = 0;

  function tick(D, t, sp) {
    const p = D.player, dt = Math.min(0.1, Math.max(0.001, t - last)), aspect = D.W / D.H, wk = p.walkK || 0; last = t;
    cam.aspect = aspect; cam.updateProjectionMatrix();
    const half = Math.tan(55 * Math.PI / 360) * 30 * aspect, bx = Math.min(11.5, half * 0.6), sc = Math.min(0.82, 0.45 + half / 45);
    // is something worth grabbing right ahead?
    const c = Math.cos(D.ego.yaw), n = Math.sin(D.ego.yaw);
    let reach = 0, rs = 1;
    for (const it of D.items) {
      const dx = it.x - p.x, dy = it.y - p.y, f = dx * c + dy * n, d = Math.hypot(dx, dy);
      if (d < 190 && f > d * 0.6) { const v = 1 - Math.max(0, d - 40) / 150; if (v > reach) { reach = v; rs = dy * c - dx * n > 0 ? 1 : -1; } }
    }
    if (p.pop > 0.8 && lastPop < 0.8) { grabT = 0.3; grabSide = reach > 0 ? rs : -grabSide || 1; }
    lastPop = p.pop; grabT = Math.max(0, grabT - dt);
    const salvage = D.wrecks.some(w => w.prog > 0 && !(w.wait > 0) && Math.hypot(w.x - p.x, w.y - p.y) < 90);
    const build = p.buildT > 0, hurt = p.inv > 0.85, step = (p.walkT || 0) * 0.1, k = Math.min(1, dt * 12);
    hammer.visible = build;
    for (const q of sides) {
      const s = q.s, sway = Math.sin(t * 1.7 + s) * 0.5;
      let x = s * bx + (half < 12 && s < 0 ? 1.7 : 0), y = -10.2 + sway, z = -27, rx = 0.32, ry = s * 0.16, rz = s * -0.12, curl = 0.45;
      if (wk > 0.5) { y += Math.sin(step * 2 + (s > 0 ? Math.PI : 0)) * 1.6 * sp; z += Math.sin(step + (s > 0 ? Math.PI : 0)) * 3.2 * sp; curl = 0.8; }
      else { z -= 3 * sp; y += 1.4 * sp; x += s * 1.1 * sp; rz += s * -0.3 * sp; curl = 0.3; if (p.thrust) y += Math.sin(t * 31 + s) * 0.1; }       // gliding, arms stretched out
      if (reach > 0 && rs === s && !build) { z -= 8 * reach; x -= s * bx * 0.5 * reach; y += 3.6 * reach; curl = 0.45 - 0.45 * reach; ry *= 1 - reach * 0.6; }
      if (grabT > 0 && grabSide === s) { const g = Math.sin((1 - grabT / 0.3) * Math.PI); z -= 6 * g; x -= s * 3 * g; y += 2.6 * g; curl = 1.5; }
      if (salvage) { z -= 8 + Math.sin(t * 17 + s) * 1.6; x -= s * bx * 0.45; y += 3 + Math.cos(t * 13 + s * 2) * 1.1; curl = 0.9 + Math.sin(t * 15 + s) * 0.35; }
      if (build && s > 0) { const h = Math.sin(t * 20); x -= bx * 0.42; y += 3 + h * 2.4; z -= 4; rx = 0.35 + h * 0.6; curl = 1.6; }
      if (build && s < 0) { x += bx * 0.35; z -= 6; y += 1; curl = 0.2; }
      if (hurt) { y += 7; z -= 2; rx = 0.95; curl = 0.05; }
      if (D.ego.warn) { x += Math.sin(t * 38 + s) * 0.16; y += Math.cos(t * 33) * 0.16; }
      for (const [a, v] of [['x', x], ['y', y], ['z', z], ['rx', rx], ['ry', ry], ['rz', rz], ['curl', curl]]) q[a] += (v - q[a]) * (build && s > 0 ? Math.min(1, k * 3) : k);
      q.arm.position.set(q.x, q.y, q.z); q.arm.rotation.set(q.rx, q.ry, q.rz); q.arm.scale.setScalar(sc);
      q.fingers.forEach(([f, tip], i) => { f.rotation.x = -q.curl * (0.85 + i * 0.07); tip.rotation.x = -q.curl * 1.1; });
      q.th.rotation.x = -q.curl * 0.4;
    }
    const key = D.ego.secs + (D.ego.warn ? 'w' : '');
    if (key !== drawn) {
      drawn = key;
      const g = wc.getContext('2d'), col2 = D.ego.warn ? '#ff6b6b' : '#7df0ff';
      g.fillStyle = '#0e1740'; g.fillRect(0, 0, 128, 80); g.fillStyle = col2; g.font = '900 40px sans-serif'; g.textAlign = 'center'; g.fillText(D.ego.secs + ' s', 64, 44);
      g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(12, 56, 104, 12); g.fillStyle = col2; g.fillRect(12, 56, 104 * Math.max(0, Math.min(1, D.ego.o2)), 12);
      wt.needsUpdate = true;
    }
  }
  return { scene, cam, tick };
}
