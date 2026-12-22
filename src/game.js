(() => {
'use strict';

// ---------------------------------------------------------------- helpers
const TAU = Math.PI * 2;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

const canvas = $('game');
const ctx = canvas.getContext('2d');
const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const FONT = 'ui-rounded,"Nunito","Trebuchet MS","Segoe UI",system-ui,sans-serif';
const INK = '#1c2444';

// ---------------------------------------------------------------- game data
const MATS = {
  scrap:   { icon: '⚙️', value: 2,  band: [220, 1000],  clusters: 22, size: 4, glow: '#c9d3e6' },
  ore:     { icon: '🪨', value: 6,  band: [500, 1500],  clusters: 16, size: 4, glow: '#f0a868' },
  ice:     { icon: '🧊', value: 10, band: [900, 2100],  clusters: 12, size: 4, glow: '#9be8ff' },
  crystal: { icon: '💎', value: 20, band: [1400, 2600], clusters: 9,  size: 3, glow: '#d7a3ff' }
};
const MAT_IDS = Object.keys(MATS);

const CURIOS = {
  duck: { icon: '🦆', value: 30 }, sock: { icon: '🧦', value: 24 }, toaster: { icon: '🍞', value: 40 },
  teddy: { icon: '🧸', value: 50 }, boot: { icon: '🥾', value: 28 }, disc: { icon: '💿', value: 44 },
  cactus: { icon: '🌵', value: 36 }, pizza: { icon: '🍕', value: 60 }, robot: { icon: '🤖', value: 80 },
  crown: { icon: '👑', value: 120 }, banana: { icon: '🍌', value: 32 }, guitar: { icon: '🎸', value: 70 }
};
const CURIO_IDS = Object.keys(CURIOS);
const CURIO_TARGET = 10;

const MODULES = [
  { id: 'oxygen',   icon: '💨', color: '#6fd8ff', cost: { scrap: 8 } },
  { id: 'recycler', icon: '♻️', color: '#8de38a', cost: { scrap: 14, ore: 5 } },
  { id: 'radar',    icon: '📡', color: '#ffd84d', cost: { ore: 10, ice: 5 } },
  { id: 'turret',   icon: '🎯', color: '#ff9d7a', cost: { scrap: 20, ore: 12, crystal: 4 } },
  { id: 'shield',   icon: '🛡️', color: '#9db4ff', cost: { ice: 10, crystal: 8 } },
  { id: 'drone',    icon: '🛸', color: '#c7a6ff', cost: { scrap: 30, ore: 16, ice: 10 } },
  { id: 'gate',     icon: '🌀', color: '#ff8ad1', cost: { scrap: 40, ore: 25, ice: 18, crystal: 14 } }
];

const UPGRADES = {
  tank:   { icon: '🫁', max: 8, base: 30, grow: 1.6 },
  jet:    { icon: '🚀', max: 8, base: 40, grow: 1.6 },
  magnet: { icon: '🧲', max: 8, base: 30, grow: 1.55 },
  shield: { icon: '🛡️', max: 3, base: 120, grow: 2 }
};
const UP_IDS = Object.keys(UPGRADES);

const SECTOR_HUES = [228, 268, 195, 330, 160, 20];

// ---------------------------------------------------------------- state
const SAVE_KEY = 'kspace-save-v1';

function freshState() {
  return {
    v: 1,
    lang: (navigator.language || 'en').toLowerCase().startsWith('de') ? 'de' : 'en',
    mute: false,
    sector: 1,
    credits: 0,
    mats: { scrap: 0, ore: 0, ice: 0, crystal: 0 },
    curios: {},
    seen: [],
    fresh: [],
    up: { tank: 0, jet: 0, magnet: 0, shield: 0 },
    shieldUnlocked: false,
    modules: [],
    pad: {},
    rescues: 0,
    started: false
  };
}

function loadState() {
  const base = freshState();
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (raw && raw.v === 1) {
      Object.assign(base, raw);
      base.mats = Object.assign(freshState().mats, raw.mats);
      base.up = Object.assign(freshState().up, raw.up);
    }
  } catch (e) { /* no save yet */ }
  return base;
}

let S = loadState();
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage blocked */ }
}

function t(key, vars) {
  let s = (window.I18N[S.lang] && window.I18N[S.lang][key]) ?? window.I18N.en[key] ?? key;
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}

// derived values
const has = id => S.modules.includes(id);
const maxO2 = () => 20 + 10 * S.up.tank;
const speed = () => 200 + 20 * S.up.jet;
const magnetR = () => 55 + 16 * S.up.magnet;
const bubbleR = () => (has('oxygen') ? 260 : 190);
const worldR = () => 2600 + 250 * (S.sector - 1);
const costMult = () => Math.pow(1.6, S.sector - 1);
const recycleMult = () => (has('recycler') ? 1.5 : 1);
const matValue = id => Math.round(MATS[id].value * recycleMult());
const curioValue = id => Math.round(CURIOS[id].value * recycleMult());
const upCost = id => Math.round(UPGRADES[id].base * Math.pow(UPGRADES[id].grow, S.up[id]));
function modCost(m) {
  const out = {};
  for (const k in m.cost) out[k] = Math.ceil(m.cost[k] * costMult());
  return out;
}
function padPos(i) {
  const a = Math.PI / 2 + i * TAU / MODULES.length;
  return { x: Math.cos(a) * 125, y: Math.sin(a) * 125 };
}

// ---------------------------------------------------------------- runtime
let W = 0, H = 0, DPR = 1, zoom = 1;
let mode = 'title';          // title | play | cut | done
let paused = false;          // a panel is open
let time = 0;
let player, items, rocks, foes, zones, fx, bullets, drone, cam;
let stars = [];
let shake = 0, padTimer = 0, respawnTimer = 0, saveTimer = 0, warnTimer = 0, turretCd = 0;
let warn = false, inZone = false, zoneToastAt = -99, edgeToastAt = -99, missingToastAt = -99;
let cutT = 0;
const keys = {};
let joy = null;

function resetPlayer() {
  player = { x: 0, y: -92, vx: 0, vy: 0, ang: Math.PI / 2, o2: maxO2(), inv: 0, shield: S.up.shield, thrust: false };
  cam = { x: player.x, y: player.y };
}

function randomPoint(dMin, dMax) {
  const a = rand(0, TAU);
  const d = Math.sqrt(rand(dMin * dMin, dMax * dMax));
  return { x: Math.cos(a) * d, y: Math.sin(a) * d };
}

function spawnCluster(matId, away) {
  const m = MATS[matId];
  const k = worldR() / 2600;
  let c;
  for (let i = 0; i < 6; i++) {
    c = randomPoint(m.band[0] * k, m.band[1] * k);
    if (!away || dist(c.x, c.y, player.x, player.y) > 520) break;
  }
  for (let i = 0; i < m.size; i++) {
    items.push({ kind: 'mat', id: matId, x: c.x + rand(-55, 55), y: c.y + rand(-55, 55), bob: rand(0, TAU) });
  }
}

function spawnZoneCluster(z) {
  for (let i = 0; i < 4; i++) {
    const a = rand(0, TAU), d = rand(0, z.r * 0.75);
    items.push({
      kind: 'mat', id: Math.random() < 0.7 ? 'crystal' : 'ice', zone: true,
      x: z.x + Math.cos(a) * d, y: z.y + Math.sin(a) * d, bob: rand(0, TAU)
    });
  }
}

function spawnCurio(away) {
  let p;
  for (let i = 0; i < 6; i++) {
    p = randomPoint(450, worldR() - 100);
    if (!away || dist(p.x, p.y, player.x, player.y) > 520) break;
  }
  items.push({ kind: 'curio', id: pick(CURIO_IDS), x: p.x, y: p.y, bob: rand(0, TAU) });
}

function makeRock() {
  const p = randomPoint(480, worldR());
  const a = rand(0, TAU), v = rand(14, 48);
  const shape = [];
  for (let i = 0; i < 9; i++) shape.push(rand(0.78, 1.12));
  return { x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(18, 42), rot: rand(0, TAU), vr: rand(-0.6, 0.6), shape };
}

function makeFoe() {
  const p = randomPoint(1250, worldR() - 120);
  return { x: p.x, y: p.y, hx: p.x, hy: p.y, wx: p.x, wy: p.y, vx: 0, vy: 0, state: 'idle', t: 0, wob: rand(0, TAU) };
}

function genWorld() {
  items = []; rocks = []; foes = []; zones = []; fx = []; bullets = [];
  resetPlayer();
  const nz = 4 + S.sector;
  for (let i = 0; i < nz; i++) {
    const p = randomPoint(850, worldR() - 250);
    zones.push({ x: p.x, y: p.y, r: rand(200, 320) });
  }
  for (const id of MAT_IDS) for (let i = 0; i < MATS[id].clusters; i++) spawnCluster(id, false);
  for (const z of zones) spawnZoneCluster(z);
  for (let i = 0; i < CURIO_TARGET; i++) spawnCurio(false);
  const nr = 22 + 6 * S.sector;
  for (let i = 0; i < nr; i++) rocks.push(makeRock());
  const nf = 4 + 2 * S.sector;
  for (let i = 0; i < nf; i++) foes.push(makeFoe());
  drone = { x: 0, y: -40, target: null, ang: 0 };
}

// ---------------------------------------------------------------- audio
let ac = null;
function beep(freq, dur = 0.08, type = 'sine', vol = 0.07, slide = 0) {
  if (S.mute) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ac.currentTime);
    if (slide) o.frequency.linearRampToValueAtTime(Math.max(40, freq + slide), ac.currentTime + dur);
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(); o.stop(ac.currentTime + dur);
  } catch (e) { /* audio not available */ }
}

// ---------------------------------------------------------------- HUD + toast
let toastTimer = null;
function toast(text, ms = 2600) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

function updateHud() {
  const frac = clamp(player.o2 / maxO2(), 0, 1);
  const fill = $('o2fill');
  fill.style.width = (frac * 100).toFixed(1) + '%';
  fill.classList.toggle('low', warn || frac < 0.25);
  $('o2text').textContent = Math.ceil(Math.max(0, player.o2)) + ' s';
  $('credits').textContent = '🪙 ' + S.credits;
  $('sectorLabel').textContent = t('sector', { n: S.sector });
  $('matbar').textContent = MAT_IDS.map(id => MATS[id].icon + ' ' + S.mats[id]).join('   ');
  const b = $('badge');
  b.hidden = S.fresh.length === 0;
  b.textContent = S.fresh.length;
}

function applyLang() {
  document.documentElement.lang = S.lang;
  $('btnStorage').setAttribute('aria-label', t('storage'));
  $('btnUpgrades').setAttribute('aria-label', t('upgrades'));
  $('btnSettings').setAttribute('aria-label', t('settings'));
  $('btnStorage').title = t('storage');
  $('btnUpgrades').title = t('upgrades');
  $('btnSettings').title = t('settings');
}

// ---------------------------------------------------------------- panels
let panel = null;

function openPanel(name) {
  panel = name;
  paused = true;
  joy = null;
  renderPanel();
  $('modal').hidden = false;
}

function closePanel() {
  if (panel === 'title' || panel === 'done') return;
  if (panel === 'storage' && S.fresh.length) { S.fresh = []; save(); }
  panel = null;
  paused = false;
  $('modal').hidden = true;
}

function renderPanel() {
  const body = $('modalBody');
  const closable = panel !== 'title' && panel !== 'done';
  $('modalClose').hidden = !closable;
  let html = '';
  if (panel === 'title') {
    $('modalTitle').textContent = t('title');
    html = `<div class="bigico">🧑‍🚀🛰️</div><p class="center"><b>${t('intro')}</b></p>
      <ul class="howto">
        <li><span>⚙️</span><span>${t('how1')}</span></li>
        <li><span>💨</span><span>${t('how2')}</span></li>
        <li><span>🏗️</span><span>${t('how3')}</span></li>
        <li><span>📦</span><span>${t('how4')}</span></li>
      </ul>
      <p class="center"><small>${t('controls')}</small></p>
      <div class="setrow"><span>${t('language')}</span><span class="grp">
        <button class="btn ${S.lang === 'de' ? 'on' : ''}" data-act="lang" data-id="de">Deutsch</button>
        <button class="btn ${S.lang === 'en' ? 'on' : ''}" data-act="lang" data-id="en">English</button></span></div>
      <button class="btn big green" data-act="start">${S.started ? t('resume') : t('start')}</button>`;
  } else if (panel === 'done') {
    $('modalTitle').textContent = t('doneTitle');
    html = `<div class="bigico">🌀🎉</div><p>${t('doneText')}</p>
      <button class="btn big green" data-act="next">${t('nextSector', { n: S.sector + 1 })}</button>`;
  } else if (panel === 'storage') {
    $('modalTitle').textContent = '📦 ' + t('storage');
    html = `<p><small>${t('storageHint')}</small></p><h3>${t('materials')}</h3>`;
    for (const id of MAT_IDS) {
      const n = S.mats[id], v = matValue(id);
      html += `<div class="row"><span class="ico">${MATS[id].icon}</span>
        <div class="grow"><b>${t('mat_' + id)} × ${n}</b><small>${t('matdesc_' + id)}</small></div>
        <div class="acts">
          <button class="btn" data-act="rec1" data-id="${id}" ${n < 1 ? 'disabled' : ''}>${t('recycle1', { v })}</button>
          <button class="btn" data-act="recAll" data-id="${id}" ${n < 1 ? 'disabled' : ''}>${t('recycleAll', { v: v * n })}</button>
        </div></div>`;
    }
    html += `<h3>${t('finds', { n: S.seen.length, m: CURIO_IDS.length })}</h3>`;
    const owned = CURIO_IDS.filter(id => S.curios[id] > 0);
    if (!owned.length) html += `<p><small>${t('noFinds')}</small></p>`;
    for (const id of owned) {
      const isNew = S.fresh.includes(id);
      html += `<div class="row"><span class="ico">${CURIOS[id].icon}</span>
        <div class="grow"><b>${t('cur_' + id)} × ${S.curios[id]}${isNew ? `<span class="tag">${t('isNew')}</span>` : ''}</b>
        <small>${t('curdesc_' + id)}</small></div>
        <div class="acts"><button class="btn" data-act="sell" data-id="${id}">${t('sell', { v: curioValue(id) })}</button></div></div>`;
    }
  } else if (panel === 'upgrades') {
    $('modalTitle').textContent = '⬆️ ' + t('upgrades');
    html = `<p><b>🪙 ${S.credits}</b></p>`;
    for (const id of UP_IDS) {
      const u = UPGRADES[id], lvl = S.up[id];
      const locked = id === 'shield' && !S.shieldUnlocked;
      const maxed = lvl >= u.max;
      const next = { tank: 20 + 10 * (lvl + 1), jet: 200 + 20 * (lvl + 1), magnet: 55 + 16 * (lvl + 1), shield: lvl + 1 }[id];
      const now = { tank: maxO2(), jet: speed(), magnet: magnetR(), shield: lvl }[id];
      const desc = locked ? t('shieldLocked') : t('updesc_' + id, { v: maxed ? now : now + ' → ' + next });
      html += `<div class="row"><span class="ico">${u.icon}</span>
        <div class="grow"><b>${t('up_' + id)}</b><small>${t('level', { a: lvl, b: u.max })} · ${desc}</small></div>
        <div class="acts"><button class="btn green" data-act="buy" data-id="${id}" ${locked || maxed || S.credits < upCost(id) ? 'disabled' : ''}>
          ${maxed ? t('maxed') : '🪙 ' + upCost(id)}</button></div></div>`;
    }
  } else if (panel === 'settings') {
    $('modalTitle').textContent = '⚙️ ' + t('settings');
    html = `<div class="setrow"><span>${t('language')}</span><span class="grp">
        <button class="btn ${S.lang === 'de' ? 'on' : ''}" data-act="lang" data-id="de">Deutsch</button>
        <button class="btn ${S.lang === 'en' ? 'on' : ''}" data-act="lang" data-id="en">English</button></span></div>
      <div class="setrow"><span>${t('sound')}</span><span class="grp">
        <button class="btn ${!S.mute ? 'on' : ''}" data-act="mute" data-id="0">${t('on')}</button>
        <button class="btn ${S.mute ? 'on' : ''}" data-act="mute" data-id="1">${t('off')}</button></span></div>
      <div class="setrow"><span></span><button class="btn red" data-act="reset">${t('reset')}</button></div>`;
  }
  body.innerHTML = html;
}

$('modalBody').addEventListener('click', e => {
  const btn = e.target.closest('button[data-act]');
  if (!btn || btn.disabled) return;
  const act = btn.dataset.act, id = btn.dataset.id;
  if (act === 'start') {
    S.started = true; save();
    panel = null; paused = false; mode = 'play';
    $('modal').hidden = true; $('hud').hidden = false;
    beep(520, 0.12, 'triangle'); beep(780, 0.16, 'triangle');
    if (!S.modules.length && !S.mats.scrap) toast(t('toastStart'), 4500);
    return;
  }
  if (act === 'next') {
    S.sector++; S.modules = []; S.pad = {}; save();
    genWorld();
    panel = null; paused = false; mode = 'play';
    $('modal').hidden = true;
    return;
  }
  if (act === 'lang') { S.lang = id; applyLang(); }
  if (act === 'mute') { S.mute = id === '1'; if (!S.mute) beep(660, 0.1); }
  if (act === 'reset') {
    if (!window.confirm(t('resetConfirm'))) return;
    const lang = S.lang, mute = S.mute;
    S = freshState(); S.lang = lang; S.mute = mute; S.started = true;
    genWorld();
  }
  if (act === 'rec1' && S.mats[id] > 0) { S.mats[id]--; S.credits += matValue(id); beep(880, 0.06, 'square', 0.04); }
  if (act === 'recAll' && S.mats[id] > 0) { S.credits += matValue(id) * S.mats[id]; S.mats[id] = 0; beep(990, 0.1, 'square', 0.04); }
  if (act === 'sell' && S.curios[id] > 0) { S.curios[id]--; S.credits += curioValue(id); beep(1040, 0.1, 'square', 0.04); }
  if (act === 'buy' && S.credits >= upCost(id) && S.up[id] < UPGRADES[id].max) {
    S.credits -= upCost(id); S.up[id]++;
    if (id === 'tank') player.o2 = Math.min(maxO2(), player.o2 + 10);
    if (id === 'shield') player.shield = S.up.shield;
    beep(600, 0.1, 'triangle'); beep(900, 0.14, 'triangle');
  }
  save();
  renderPanel();
});

$('modalClose').addEventListener('click', closePanel);
$('modal').addEventListener('click', e => { if (e.target === $('modal')) closePanel(); });
$('btnStorage').addEventListener('click', () => openPanel('storage'));
$('btnUpgrades').addEventListener('click', () => openPanel('upgrades'));
$('btnSettings').addEventListener('click', () => openPanel('settings'));

// ---------------------------------------------------------------- input
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Escape') closePanel();
  if (mode === 'play' && !paused) {
    if (e.code === 'KeyE' || e.code === 'KeyI') openPanel('storage');
    if (e.code === 'KeyU') openPanel('upgrades');
  }
  if (mode === 'cut' && cutT > 0.8 && (e.code === 'Space' || e.code === 'Enter')) endCutscene();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; joy = null; });

canvas.addEventListener('pointerdown', e => {
  if (mode === 'cut') { if (cutT > 0.8) endCutscene(); return; }
  if (mode !== 'play' || paused) return;
  joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
});
canvas.addEventListener('pointermove', e => {
  if (joy && e.pointerId === joy.id) { joy.x = e.clientX; joy.y = e.clientY; }
});
const endJoy = e => { if (joy && e.pointerId === joy.id) joy = null; };
canvas.addEventListener('pointerup', endJoy);
canvas.addEventListener('pointercancel', endJoy);
canvas.addEventListener('contextmenu', e => e.preventDefault());

const JOY_R = 56;
function inputVector() {
  let x = 0, y = 0;
  if (keys.KeyA || keys.ArrowLeft) x -= 1;
  if (keys.KeyD || keys.ArrowRight) x += 1;
  if (keys.KeyW || keys.ArrowUp) y -= 1;
  if (keys.KeyS || keys.ArrowDown) y += 1;
  if (joy) {
    let dx = joy.x - joy.ox, dy = joy.y - joy.oy;
    const d = Math.hypot(dx, dy);
    if (d > JOY_R) {       // let the stick base follow the finger
      joy.ox += dx * (1 - JOY_R / d); joy.oy += dy * (1 - JOY_R / d);
      dx = joy.x - joy.ox; dy = joy.y - joy.oy;
    }
    if (d > 6) { x += dx / JOY_R; y += dy / JOY_R; }
  }
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  return { x, y };
}

// ---------------------------------------------------------------- gameplay
function addText(x, y, text, color = '#fff') {
  fx.push({ type: 'text', x, y, text, color, t: 0, life: 1.1 });
}

function collect(it, byDrone) {
  if (it.kind === 'mat') {
    S.mats[it.id]++;
    if (!byDrone) addText(it.x, it.y - 18, '+1 ' + MATS[it.id].icon);
  } else {
    S.curios[it.id] = (S.curios[it.id] || 0) + 1;
    if (!S.seen.includes(it.id)) S.seen.push(it.id);
    if (!S.fresh.includes(it.id)) S.fresh.push(it.id);
    toast(t('toastNewFind', { n: CURIOS[it.id].icon + ' ' + t('cur_' + it.id) }));
    beep(700, 0.1, 'triangle'); beep(1050, 0.18, 'triangle');
  }
  const icon = it.kind === 'mat' ? MATS[it.id].icon : CURIOS[it.id].icon;
  // the find is beamed straight into the station storage
  fx.push({ type: 'beam', sx: it.x, sy: it.y, tx: 0, ty: 0, icon, t: 0, life: 0.55 });
  if (!byDrone && it.kind === 'mat') beep(520 + MAT_IDS.indexOf(it.id) * 110, 0.07, 'triangle', 0.05, 180);
}

function hit(dmg, sx, sy) {
  if (player.inv > 0) return;
  player.inv = 1.3;
  const a = Math.atan2(player.y - sy, player.x - sx);
  player.vx = Math.cos(a) * 340; player.vy = Math.sin(a) * 340;
  shake = 0.35;
  if (player.shield > 0) {
    player.shield--;
    toast(t('toastShield'), 1600);
    beep(900, 0.15, 'sine', 0.06, -300);
  } else {
    player.o2 -= dmg;
    addText(player.x, player.y - 26, '−' + dmg + ' s O₂', '#ff6b6b');
    beep(160, 0.2, 'sawtooth', 0.07, -80);
  }
}

function buildModule(m, pos) {
  S.modules.push(m.id);
  S.pad = {};
  if (m.id === 'shield') S.shieldUnlocked = true;
  for (let i = 0; i < 3; i++) fx.push({ type: 'ring', x: pos.x, y: pos.y, t: -i * 0.12, life: 0.7, color: m.color });
  beep(520, 0.12, 'triangle'); beep(660, 0.12, 'triangle'); beep(880, 0.22, 'triangle');
  save();
  if (m.id === 'gate') {
    mode = 'done';
    setTimeout(() => openPanel('done'), 900);
  } else {
    toast(m.icon + ' ' + t('mod_' + m.id) + ': ' + t('built_' + m.id), 3500);
  }
}

function updatePad(dt) {
  const idx = S.modules.length;
  if (idx >= MODULES.length) return;
  const m = MODULES[idx], pos = padPos(idx);
  if (dist(player.x, player.y, pos.x, pos.y) > 40) { padTimer = 0; return; }
  padTimer -= dt;
  if (padTimer > 0) return;
  padTimer = 0.07;
  const cost = modCost(m);
  let moved = false, missing = [], done = true;
  for (const id in cost) {
    const need = cost[id] - (S.pad[id] || 0);
    if (need <= 0) continue;
    done = false;
    if (S.mats[id] > 0) {
      if (!moved) {
        S.mats[id]--; S.pad[id] = (S.pad[id] || 0) + 1; moved = true;
        fx.push({ type: 'beam', sx: 0, sy: 0, tx: pos.x, ty: pos.y, icon: MATS[id].icon, t: 0, life: 0.22 });
        beep(400 + (S.pad[id] / cost[id]) * 500, 0.04, 'square', 0.03);
        if (need - 1 > 0) done = false;
      }
    } else {
      missing.push(need + ' ' + MATS[id].icon);
    }
  }
  if (!moved && missing.length && time - missingToastAt > 4) {
    missingToastAt = time;
    toast(t('toastMissing', { n: missing.join('  ') }), 2200);
  }
  let complete = true;
  for (const id in cost) if ((S.pad[id] || 0) < cost[id]) complete = false;
  if (complete) buildModule(m, pos);
}

function update(dt) {
  const inp = inputVector();
  const sp = speed();
  player.thrust = Math.hypot(inp.x, inp.y) > 0.1;

  // light gliding: quick response while steering, slow drift after letting go
  const k = player.thrust ? 5.5 : 1.5;
  const f = 1 - Math.exp(-k * dt);
  player.vx += (inp.x * sp - player.vx) * f;
  player.vy += (inp.y * sp - player.vy) * f;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  if (Math.hypot(player.vx, player.vy) > 12) {
    const target = Math.atan2(player.vy, player.vx);
    let d = target - player.ang;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    player.ang += d * Math.min(1, dt * 10);
  }
  player.inv = Math.max(0, player.inv - dt);

  // sector border
  const pd = Math.hypot(player.x, player.y), wr = worldR();
  if (pd > wr) {
    player.x *= wr / pd; player.y *= wr / pd;
    player.vx *= 0.5; player.vy *= 0.5;
    if (time - edgeToastAt > 5) { edgeToastAt = time; toast(t('toastEdge')); }
  }

  // oxygen
  const inBubble = pd < bubbleR();
  inZone = false;
  for (const z of zones) if (dist(player.x, player.y, z.x, z.y) < z.r) inZone = true;
  if (inBubble) {
    player.o2 = Math.min(maxO2(), player.o2 + maxO2() * 1.5 * dt);
    player.shield = S.up.shield;
  } else {
    player.o2 -= dt * (inZone ? 2.5 : 1);
  }
  if (inZone && time - zoneToastAt > 12) { zoneToastAt = time; toast(t('toastZone')); beep(300, 0.2, 'sawtooth', 0.04); }

  const travel = Math.max(0, pd - bubbleR()) / sp;
  warn = !inBubble && player.o2 < travel * 1.3 + 1.5;
  if (warn) {
    warnTimer -= dt;
    if (warnTimer <= 0) { warnTimer = 0.8; beep(880, 0.09, 'square', 0.05); }
  } else warnTimer = 0;

  if (player.o2 <= 0) { startCutscene(); return; }

  // items
  const mr = magnetR();
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    const d = dist(it.x, it.y, player.x, player.y);
    if (d < mr) {
      const pull = (380 + sp) * dt;
      it.x += (player.x - it.x) / d * Math.min(pull, d);
      it.y += (player.y - it.y) / d * Math.min(pull, d);
    }
    if (d < 22) { collect(it, false); items.splice(i, 1); }
  }

  // asteroids
  const br = bubbleR();
  for (const r of rocks) {
    r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.vr * dt;
    const d = Math.hypot(r.x, r.y);
    if (d < br + r.r + 10) {            // bounce off the air bubble
      const nx = r.x / d, ny = r.y / d;
      const dot = r.vx * nx + r.vy * ny;
      if (dot < 0) { r.vx -= 2 * dot * nx; r.vy -= 2 * dot * ny; }
    } else if (d > wr + 150) {
      const dot = r.vx * r.x + r.vy * r.y;
      if (dot > 0) { r.vx = -r.vx; r.vy = -r.vy; }
    }
    if (dist(r.x, r.y, player.x, player.y) < r.r + 13) hit(4, r.x, r.y);
  }

  updateFoes(dt, inBubble);
  updateTurret(dt);
  updateDrone(dt);
  updatePad(dt);

  // respawn things away from the player
  respawnTimer -= dt;
  if (respawnTimer <= 0) {
    respawnTimer = 2;
    const count = {}; let zoneCount = 0, curioCount = 0;
    for (const it of items) {
      if (it.kind === 'curio') curioCount++;
      else if (it.zone) zoneCount++;
      else count[it.id] = (count[it.id] || 0) + 1;
    }
    for (const id of MAT_IDS) {
      if ((count[id] || 0) <= (MATS[id].clusters - 1) * MATS[id].size) spawnCluster(id, true);
    }
    if (zoneCount <= (zones.length - 1) * 4) {
      const z = pick(zones);
      if (dist(z.x, z.y, player.x, player.y) > z.r + 400) spawnZoneCluster(z);
    }
    if (curioCount < CURIO_TARGET) spawnCurio(true);
  }

  for (let i = fx.length - 1; i >= 0; i--) {
    fx[i].t += dt;
    if (fx[i].t >= fx[i].life) fx.splice(i, 1);
  }
  shake = Math.max(0, shake - dt);
  cam.x += (player.x - cam.x) * Math.min(1, dt * 8);
  cam.y += (player.y - cam.y) * Math.min(1, dt * 8);

  saveTimer += dt;
  if (saveTimer > 5) { saveTimer = 0; save(); }
}

function updateFoes(dt, inBubble) {
  const chaseSpeed = 150 + 8 * S.sector;
  const br = bubbleR();
  for (const e of foes) {
    e.wob += dt * 4;
    if (e.state === 'dead') {
      e.t -= dt;
      if (e.t <= 0) { e.x = e.hx; e.y = e.hy; e.vx = e.vy = 0; e.state = 'idle'; }
      continue;
    }
    const dp = dist(e.x, e.y, player.x, player.y);
    let tx = e.wx, ty = e.wy, sp = 45;
    if (e.state === 'stun') {
      e.t -= dt;
      if (e.t <= 0) e.state = 'idle';
      sp = 0;
    } else if (e.state === 'idle') {
      if (!inBubble && dp < 340) { e.state = 'chase'; beep(240, 0.18, 'sawtooth', 0.04, 120); }
      if (dist(e.x, e.y, e.wx, e.wy) < 20) { e.wx = e.hx + rand(-220, 220); e.wy = e.hy + rand(-220, 220); }
    } else if (e.state === 'chase') {
      tx = player.x; ty = player.y; sp = chaseSpeed;
      if (inBubble || dp > 580 || dist(e.x, e.y, e.hx, e.hy) > 950) { e.state = 'idle'; e.wx = e.hx; e.wy = e.hy; }
      if (dp < 32 && player.inv <= 0) {
        hit(7, e.x, e.y);
        e.state = 'stun'; e.t = 2.5;
        const a = Math.atan2(e.y - player.y, e.x - player.x);
        e.vx = Math.cos(a) * 160; e.vy = Math.sin(a) * 160;
      }
    }
    if (sp > 0) {
      const d = Math.max(1, dist(e.x, e.y, tx, ty));
      const f = 1 - Math.exp(-3 * dt);
      e.vx += ((tx - e.x) / d * sp - e.vx) * f;
      e.vy += ((ty - e.y) / d * sp - e.vy) * f;
    } else {
      e.vx *= Math.exp(-1.5 * dt); e.vy *= Math.exp(-1.5 * dt);
    }
    e.x += e.vx * dt; e.y += e.vy * dt;
    const ds = Math.hypot(e.x, e.y);
    if (ds < br + 30) { e.x *= (br + 30) / ds; e.y *= (br + 30) / ds; }
  }
}

function updateTurret(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i], e = b.target;
    if (e.state === 'dead') { bullets.splice(i, 1); continue; }
    const d = dist(b.x, b.y, e.x, e.y);
    const step = 620 * dt;
    if (d <= step + 14) {
      e.state = 'dead'; e.t = 25;
      for (let j = 0; j < 2; j++) fx.push({ type: 'ring', x: e.x, y: e.y, t: -j * 0.1, life: 0.5, color: '#9cff8a' });
      beep(300, 0.15, 'square', 0.04, 500);
      bullets.splice(i, 1);
    } else {
      b.x += (e.x - b.x) / d * step; b.y += (e.y - b.y) / d * step;
    }
  }
  if (!has('turret')) return;
  turretCd -= dt;
  if (turretCd > 0) return;
  const pos = padPos(MODULES.findIndex(m => m.id === 'turret'));
  let best = null, bd = 560;
  for (const e of foes) {
    if (e.state === 'dead') continue;
    const d = Math.hypot(e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  if (best) {
    turretCd = 0.9;
    bullets.push({ x: pos.x, y: pos.y, target: best });
    beep(1200, 0.06, 'square', 0.03, -500);
  }
}

function updateDrone(dt) {
  if (!has('drone')) return;
  if (drone.target && !items.includes(drone.target)) drone.target = null;
  if (!drone.target) {
    let bd = 700;
    for (const it of items) {
      const d = Math.hypot(it.x, it.y);
      if (d < bd) { bd = d; drone.target = it; }
    }
  }
  let tx, ty;
  if (drone.target) { tx = drone.target.x; ty = drone.target.y; }
  else { drone.ang += dt * 0.8; tx = Math.cos(drone.ang) * 150; ty = Math.sin(drone.ang) * 150; }
  const d = dist(drone.x, drone.y, tx, ty);
  const step = 170 * dt;
  if (d > 1) { drone.x += (tx - drone.x) / d * Math.min(step, d); drone.y += (ty - drone.y) / d * Math.min(step, d); }
  if (drone.target && d < 16) {
    collect(drone.target, true);
    items.splice(items.indexOf(drone.target), 1);
    drone.target = null;
  }
}

// ---------------------------------------------------------------- cutscene
const CUT_A = 2.6, CUT_B = 6.0, CUT_END = 8.6;

function startCutscene() {
  mode = 'cut';
  cutT = 0;
  joy = null;
  $('hud').hidden = true;
  S.rescues++;
  save();
  beep(500, 0.5, 'sawtooth', 0.05, -380);
}

function endCutscene() {
  resetPlayer();
  mode = 'play';
  warn = false;
  $('hud').hidden = false;
}

function updateCut(dt) {
  const before = cutT;
  cutT += dt;
  if (cutT < CUT_A && Math.floor(cutT * 3) !== Math.floor(before * 3)) {
    beep(Math.floor(cutT * 3) % 2 ? 660 : 880, 0.25, 'sine', 0.04);     // siren
  }
  if (cutT > CUT_A && cutT < CUT_B && Math.floor(cutT * 1.4) !== Math.floor(before * 1.4)) {
    beep(1000, 0.07, 'sine', 0.04);                                      // heart monitor
  }
  if (before < CUT_B && cutT >= CUT_B) { beep(520, 0.12, 'triangle'); beep(780, 0.2, 'triangle'); }
  if (cutT >= CUT_END) endCutscene();
}

// ---------------------------------------------------------------- drawing
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  zoom = clamp(Math.min(W, H) / 560, 0.72, 1.25);
}
window.addEventListener('resize', resize);

function initStars() {
  stars = [];
  for (let i = 0; i < 170; i++) {
    stars.push({ x: Math.random(), y: Math.random(), p: rand(0.08, 0.5), r: rand(0.6, 2.1), tw: rand(0, TAU) });
  }
}

function drawSpace(cx, cy) {
  const hue = SECTOR_HUES[(S.sector - 1) % SECTOR_HUES.length];
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, `hsl(${hue},55%,13%)`);
  g.addColorStop(1, `hsl(${hue + 40},60%,8%)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const T = 1100;
  for (const s of stars) {
    const x = (((s.x * T - cx * s.p) % T) + T) % T * (W / T) * Math.max(1, T / W);
    const y = (((s.y * T - cy * s.p) % T) + T) % T * (H / T) * Math.max(1, T / H);
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 2 + s.tw);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x, y, s.r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function emoji(icon, x, y, size) {
  ctx.font = size + 'px ' + EMOJI;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(icon, x, y + size * 0.06);
}

function label(text, x, y, size, color = '#fff', align = 'center') {
  ctx.font = '800 ' + size + 'px ' + FONT;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size * 0.28); ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function rrect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// astronaut seen from above, facing right, about 40 units long
function drawAstronaut(thrust, shieldOn) {
  ctx.lineWidth = 2.6; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
  if (thrust) {
    const fl = 12 + Math.sin(time * 40) * 4;
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath(); ctx.moveTo(-18, -6); ctx.lineTo(-22 - fl, 0); ctx.lineTo(-18, 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3a6';
    ctx.beginPath(); ctx.moveTo(-18, -3); ctx.lineTo(-20 - fl * 0.5, 0); ctx.lineTo(-18, 3); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#9aa7bd'; rrect(-20, -11, 12, 22, 4); ctx.fill(); ctx.stroke();       // backpack
  ctx.fillStyle = '#35c8f5'; rrect(-18, -5, 7, 10, 3); ctx.fill(); ctx.stroke();          // oxygen tank
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(3, -15, 5, 0, TAU); ctx.fill(); ctx.stroke();                  // hands
  ctx.beginPath(); ctx.arc(3, 15, 5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-2, 0, 12, 15, 0, 0, TAU); ctx.fill(); ctx.stroke();       // body
  ctx.fillStyle = '#ff8a5c';
  ctx.beginPath(); ctx.ellipse(-6, 0, 3, 11, 0, 0, TAU); ctx.fill();                      // suit stripe
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(5, 0, 11, 0, TAU); ctx.fill(); ctx.stroke();                   // helmet
  ctx.fillStyle = '#24365e';
  ctx.beginPath(); ctx.ellipse(9, 0, 5.5, 8, 0, 0, TAU); ctx.fill(); ctx.stroke();        // visor
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(10.5, -3, 1.6, 2.6, 0.4, 0, TAU); ctx.fill();
  if (shieldOn) {
    ctx.strokeStyle = 'rgba(140,190,255,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 25 + Math.sin(time * 5) * 1.5, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(140,190,255,0.16)'; ctx.fill();
  }
}

function drawStation(br) {
  // air bubble
  const g = ctx.createRadialGradient(0, 0, br * 0.3, 0, 0, br);
  g.addColorStop(0, 'rgba(120,220,255,0.10)');
  g.addColorStop(0.85, 'rgba(120,220,255,0.16)');
  g.addColorStop(1, 'rgba(160,235,255,0.34)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, br, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(200,245,255,0.75)'; ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]); ctx.lineDashOffset = -time * 14;
  ctx.stroke(); ctx.setLineDash([]);

  // tubes and built modules
  ctx.lineJoin = 'round';
  S.modules.forEach((id, i) => {
    const m = MODULES[i], p = padPos(i);
    ctx.strokeStyle = INK; ctx.lineWidth = 20; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(p.x * 0.4, p.y * 0.4); ctx.lineTo(p.x * 0.8, p.y * 0.8); ctx.stroke();
    ctx.strokeStyle = '#c3cbdc'; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(p.x * 0.4, p.y * 0.4); ctx.lineTo(p.x * 0.8, p.y * 0.8); ctx.stroke();
  });
  S.modules.forEach((id, i) => {
    const m = MODULES[i], p = padPos(i);
    ctx.fillStyle = m.color; ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(p.x, p.y, 32, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(p.x - 9, p.y - 10, 12, 0, TAU); ctx.fill();
    const spin = m.id === 'gate' ? time * 2 : 0;
    if (spin) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(spin); emoji(m.icon, 0, 0, 30); ctx.restore(); }
    else emoji(m.icon, p.x, p.y, 30);
  });

  // core
  ctx.fillStyle = '#eef2fa'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, 58, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#ff8a5c'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(0, 0, 44, 0, TAU); ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 + time * 0.25;
    ctx.fillStyle = '#6fd8ff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 27, Math.sin(a) * 27, 6, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#ffd84d'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.fill(); ctx.stroke();
  emoji('📦', 0, 0, 14);

  // next building site
  const idx = S.modules.length;
  if (idx < MODULES.length && mode !== 'done') {
    const m = MODULES[idx], p = padPos(idx), cost = modCost(m);
    let need = 0, got = 0;
    for (const id in cost) { need += cost[id]; got += Math.min(cost[id], S.pad[id] || 0); }
    const pulse = 1 + Math.sin(time * 4) * 0.05;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.arc(p.x, p.y, 34 * pulse, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
    ctx.setLineDash([9, 7]); ctx.lineDashOffset = time * 12;
    ctx.beginPath(); ctx.arc(p.x, p.y, 34 * pulse, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = '#7ee58a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(p.x, p.y, 34, -Math.PI / 2, -Math.PI / 2 + TAU * (got / need)); ctx.stroke();
    ctx.globalAlpha = 0.75; emoji(m.icon, p.x, p.y, 28); ctx.globalAlpha = 1;
    // requirements, placed away from the core
    const dirY = p.y >= 0 ? 1 : -1;
    const rows = Object.keys(cost).filter(id => (S.pad[id] || 0) < cost[id]);
    let ly = p.y + dirY * 52;
    if (dirY < 0) ly -= (rows.length - 1) * 19 + 19;
    label(t('mod_' + m.id), p.x, ly, 14, '#ffe27a');
    rows.forEach((id, i) => {
      const left = cost[id] - (S.pad[id] || 0);
      label(MATS[id].icon + ' ' + left, p.x, ly + 19 * (i + 1), 15, S.mats[id] > 0 ? '#fff' : '#ffb3b3');
    });
  }
}

function drawRock(r) {
  ctx.save();
  ctx.translate(r.x, r.y); ctx.rotate(r.rot);
  ctx.beginPath();
  for (let i = 0; i < r.shape.length; i++) {
    const a = i * TAU / r.shape.length, d = r.r * r.shape[i];
    if (i) ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d); else ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fillStyle = '#a9826a'; ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#8a6652';
  ctx.beginPath(); ctx.arc(-r.r * 0.3, -r.r * 0.2, r.r * 0.22, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(r.r * 0.3, r.r * 0.3, r.r * 0.15, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(r.r * 0.25, -r.r * 0.4, r.r * 0.1, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawFoe(e) {
  if (e.state === 'dead') return;
  ctx.save();
  ctx.translate(e.x, e.y);
  const angry = e.state === 'chase';
  ctx.beginPath();
  for (let i = 0; i <= 16; i++) {
    const a = i * TAU / 16;
    const d = 21 + Math.sin(a * 4 + e.wob) * 3;
    if (i) ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d); else ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fillStyle = e.state === 'stun' ? '#b9c2d6' : angry ? '#ff7676' : '#8fe56b';
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
  ctx.fill(); ctx.stroke();
  const a = Math.atan2(player.y - e.y, player.x - e.x);
  for (const sx of [-8, 8]) {
    ctx.fillStyle = '#fff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(sx, -4, 6.5, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(sx + Math.cos(a) * 2.5, -4 + Math.sin(a) * 2.5, 3, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  ctx.beginPath();
  if (angry) ctx.arc(0, 13, 6, Math.PI * 1.15, Math.PI * 1.85); else ctx.arc(0, 6, 6, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  if (angry) label('!', 0, -36, 22, '#ffe27a');
  ctx.restore();
}

function drawWorld() {
  const sx = shake > 0 ? rand(-1, 1) * shake * 16 : 0;
  const sy = shake > 0 ? rand(-1, 1) * shake * 16 : 0;
  ctx.save();
  ctx.translate(W / 2 + sx, H / 2 + sy);
  ctx.scale(zoom, zoom);
  ctx.translate(-cam.x, -cam.y);

  const vw = W / zoom / 2 + 80, vh = H / zoom / 2 + 80;
  const vis = (x, y, r = 0) => Math.abs(x - cam.x) < vw + r && Math.abs(y - cam.y) < vh + r;

  // danger zones
  for (const z of zones) {
    if (!vis(z.x, z.y, z.r)) continue;
    const g = ctx.createRadialGradient(z.x, z.y, z.r * 0.2, z.x, z.y, z.r);
    g.addColorStop(0, 'rgba(255,80,200,0.30)');
    g.addColorStop(1, 'rgba(255,80,200,0.08)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,150,225,0.8)'; ctx.lineWidth = 3;
    ctx.setLineDash([6, 10]); ctx.lineDashOffset = time * 10;
    ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = 0.5; emoji('☢️', z.x, z.y, 44); ctx.globalAlpha = 1;
  }

  // sector border
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 6;
  ctx.setLineDash([24, 18]);
  ctx.beginPath(); ctx.arc(0, 0, worldR() + 22, 0, TAU); ctx.stroke(); ctx.setLineDash([]);

  drawStation(bubbleR());

  // items
  for (const it of items) {
    if (!vis(it.x, it.y)) continue;
    const by = Math.sin(time * 2.5 + it.bob) * 3;
    if (it.kind === 'mat') {
      ctx.fillStyle = MATS[it.id].glow; ctx.globalAlpha = 0.28;
      ctx.beginPath(); ctx.arc(it.x, it.y + by, 15, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      emoji(MATS[it.id].icon, it.x, it.y + by, 20);
    } else {
      ctx.fillStyle = '#ffe27a'; ctx.globalAlpha = 0.3 + Math.sin(time * 5 + it.bob) * 0.12;
      ctx.beginPath(); ctx.arc(it.x, it.y + by, 22, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      emoji('🎁', it.x, it.y + by, 26);
    }
  }

  for (const r of rocks) if (vis(r.x, r.y, r.r)) drawRock(r);
  for (const e of foes) if (vis(e.x, e.y, 40)) drawFoe(e);

  for (const b of bullets) {
    ctx.fillStyle = '#fff36b'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(b.x, b.y, 6, 0, TAU); ctx.fill(); ctx.stroke();
  }

  if (has('drone')) {
    emoji('🛸', drone.x, drone.y + Math.sin(time * 6) * 2, 24);
  }

  // player
  if (mode !== 'cut' && (player.inv <= 0 || Math.floor(time * 16) % 2 === 0)) {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.ang);
    drawAstronaut(player.thrust && mode === 'play', player.shield > 0);
    ctx.restore();
  }

  // effects
  for (const f of fx) {
    if (f.t < 0) continue;
    const k = f.t / f.life;
    if (f.type === 'text') {
      ctx.globalAlpha = 1 - k * k;
      label(f.text, f.x, f.y - k * 34, 17, f.color);
      ctx.globalAlpha = 1;
    } else if (f.type === 'beam') {
      const e = k * k;
      const x = f.sx + (f.tx - f.sx) * e, y = f.sy + (f.ty - f.sy) * e;
      ctx.strokeStyle = 'rgba(160,240,255,' + (0.5 * (1 - k)) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(f.sx, f.sy); ctx.lineTo(x, y); ctx.stroke();
      emoji(f.icon, x, y, 16);
    } else if (f.type === 'ring') {
      ctx.strokeStyle = f.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(f.x, f.y, 20 + k * 70, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

function drawOverlay() {
  // danger tint
  if (inZone || warn) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
    const a = 0.3 + Math.sin(time * 7) * 0.12;
    g.addColorStop(0, 'rgba(255,40,60,0)');
    g.addColorStop(1, warn ? `rgba(255,40,60,${a})` : `rgba(255,80,200,${a * 0.7})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  // arrow home with travel time
  const sx = W / 2 + (0 - cam.x) * zoom, sy = H / 2 + (0 - cam.y) * zoom;
  const m = 46, top = 110;
  if (sx < m || sx > W - m || sy < top || sy > H - m) {
    const a = Math.atan2(sy - H / 2, sx - W / 2);
    const k = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - top) / Math.abs(Math.sin(a) || 1e-6));
    const ax = W / 2 + Math.cos(a) * k, ay = H / 2 + Math.sin(a) * k;
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(a);
    ctx.fillStyle = warn ? '#ff5252' : '#6fd8ff'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-8, -15); ctx.lineTo(-2, 0); ctx.lineTo(-8, 15); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
    const secs = Math.ceil(Math.max(0, Math.hypot(player.x, player.y) - bubbleR()) / speed());
    label('🏠 ' + secs + ' s', ax - Math.cos(a) * 44, ay - Math.sin(a) * 34, 15, warn ? '#ffb3b3' : '#fff');
  }

  if (warn && Math.floor(time * 3) % 2 === 0) {
    label(t('warnReturn'), W / 2, H * 0.3, clamp(W / 16, 20, 34), '#ff6b6b');
  }

  // radar
  if (has('radar')) {
    const cx = 62, cy = H - 70, R = 50, range = 1700;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU);
    ctx.fillStyle = 'rgba(10,20,50,0.72)'; ctx.fill();
    ctx.clip();
    const px = (x, y) => [cx + (x - player.x) / range * R, cy + (y - player.y) / range * R];
    for (const z of zones) {
      const [x, y] = px(z.x, z.y);
      ctx.fillStyle = 'rgba(255,80,200,0.4)';
      ctx.beginPath(); ctx.arc(x, y, z.r / range * R, 0, TAU); ctx.fill();
    }
    for (const it of items) {
      if (it.kind !== 'curio' && it.id !== 'crystal') continue;
      const [x, y] = px(it.x, it.y);
      ctx.fillStyle = it.kind === 'curio' ? '#ffe27a' : '#d7a3ff';
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
    for (const e of foes) {
      if (e.state === 'dead') continue;
      const [x, y] = px(e.x, e.y);
      ctx.fillStyle = '#ff5252';
      ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
    }
    const [hx, hy] = px(0, 0);
    ctx.fillStyle = '#6fd8ff';
    ctx.beginPath(); ctx.arc(hx, hy, 4.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(cx, cy, 3, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
  }

  // touch stick
  if (joy) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(joy.ox, joy.oy, JOY_R, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.arc(joy.x, joy.y, 24, 0, TAU); ctx.fill();
  }
}

// ----- cutscene drawing (screen space)
function drawRocket(x, y, s, ang) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
  const fl = 16 + Math.sin(time * 40) * 6;
  ctx.fillStyle = '#ffb02e';
  ctx.beginPath(); ctx.moveTo(-30, -8); ctx.lineTo(-34 - fl, 0); ctx.lineTo(-30, 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff5252'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-22, -12); ctx.lineTo(-36, -24); ctx.lineTo(-30, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-22, 12); ctx.lineTo(-36, 24); ctx.lineTo(-30, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(-30, -14); ctx.lineTo(16, -14); ctx.quadraticCurveTo(42, 0, 16, 14); ctx.lineTo(-30, 14); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ff5252'; ctx.fillRect(-14, -3.5, 16, 7); ctx.fillRect(-9.5, -8, 7, 16);    // red cross
  ctx.fillStyle = '#6fd8ff';
  ctx.beginPath(); ctx.arc(16, 0, 6, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = Math.floor(time * 6) % 2 ? '#4d7dff' : '#ff4d4d';                             // flashing light
  ctx.beginPath(); ctx.arc(-4, -16, 5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawCutscene() {
  const u = Math.min(W, H) / 100;
  const cx = W / 2, cy = H / 2;
  const ease = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  let caption, fade = 0;

  if (cutT < CUT_A) {
    // 1: the rescue rocket picks up the astronaut
    drawSpace(cutT * 60, 0);
    const k = ease((cutT - 0.3) / 1.6);
    const rx = -30 * u + (cx - 14 * u + 30 * u) * k;
    ctx.save();
    ctx.translate(cx + 4 * u, cy + Math.sin(cutT * 2) * u);
    ctx.rotate(cutT * 1.2); ctx.scale(u / 6, u / 6);
    drawAstronaut(false, false);
    ctx.restore();
    emoji('💫', cx + 4 * u, cy - 10 * u + Math.sin(cutT * 5) * u, 6 * u);
    drawRocket(rx, cy + 2 * u, u / 4.5, 0);
    caption = t('cut1');
    fade = Math.max(1 - cutT / 0.4, (cutT - (CUT_A - 0.35)) / 0.35);
  } else if (cutT < CUT_B) {
    // 2: the space hospital
    const lt = cutT - CUT_A, k = lt / (CUT_B - CUT_A);
    ctx.fillStyle = '#d9f1ff'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#c0e2f5'; ctx.lineWidth = 2;
    const tile = 12 * u;
    for (let x = (cx % tile) - tile; x < W; x += tile) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = (cy % tile) - tile; y < H; y += tile) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    // window with stars
    ctx.fillStyle = '#16204d'; ctx.strokeStyle = INK; ctx.lineWidth = 0.8 * u;
    rrect(cx - 16 * u, cy - 40 * u, 32 * u, 12 * u, 3 * u); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(cx - 13 * u + i * 3.3 * u, cy - 34 * u + Math.sin(i * 2.4) * 3 * u, 0.4 * u, 0, TAU); ctx.fill(); }
    // bed
    ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 0.8 * u;
    rrect(cx - 12 * u, cy - 20 * u, 24 * u, 42 * u, 4 * u); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd9e2'; rrect(cx - 8 * u, cy - 17 * u, 16 * u, 9 * u, 3 * u); ctx.fill(); ctx.stroke();   // pillow
    ctx.save();
    ctx.translate(cx, cy - 3 * u); ctx.rotate(-Math.PI / 2); ctx.scale(u / 3.4, u / 3.4);
    drawAstronaut(false, false);
    ctx.restore();
    ctx.fillStyle = '#7fc8ff'; rrect(cx - 12 * u, cy + 2 * u, 24 * u, 20 * u, 4 * u); ctx.fill(); ctx.stroke();   // blanket
    ctx.fillStyle = '#fff'; ctx.fillRect(cx - 11.4 * u, cy + 2.4 * u, 22.8 * u, 3 * u);
    // oxygen bottle filling up
    const bx = cx - 30 * u, by = cy - 12 * u, bw = 9 * u, bh = 30 * u;
    ctx.fillStyle = '#eef2fa'; rrect(bx, by, bw, bh, 3.5 * u); ctx.fill();
    ctx.save(); rrect(bx, by, bw, bh, 3.5 * u); ctx.clip();
    ctx.fillStyle = '#35c8f5'; ctx.fillRect(bx, by + bh * (1 - ease(k * 1.15)), bw, bh);
    ctx.restore();
    rrect(bx, by, bw, bh, 3.5 * u); ctx.stroke();
    ctx.fillStyle = '#9aa7bd'; rrect(bx + 2.5 * u, by - 4 * u, 4 * u, 4.5 * u, u); ctx.fill(); ctx.stroke();
    label('O₂', bx + bw / 2, by + bh / 2, 4 * u);
    ctx.strokeStyle = '#35c8f5'; ctx.lineWidth = u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bx + bw, by + 4 * u); ctx.quadraticCurveTo(cx - 14 * u, cy - 26 * u, cx - 5 * u, cy - 7 * u); ctx.stroke();
    // heart monitor
    const mx = cx + 20 * u, my = cy - 14 * u, mw = 20 * u, mh = 14 * u;
    ctx.fillStyle = '#16204d'; ctx.strokeStyle = INK; ctx.lineWidth = 0.8 * u;
    rrect(mx, my, mw, mh, 2.5 * u); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#7ee58a'; ctx.lineWidth = 0.7 * u; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const ph = ((i / 40) * 2 + lt * 1.4) % 1;
      const yy = ph > 0.42 && ph < 0.48 ? -4 : ph >= 0.48 && ph < 0.54 ? 4.5 : ph >= 0.54 && ph < 0.6 ? -1.5 : 0;
      const x = mx + 2 * u + (mw - 4 * u) * (i / 40), y = my + mh / 2 - yy * u;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.stroke();
    emoji('💚', mx + mw / 2, my - 5 * u - Math.abs(Math.sin(lt * 4.4)) * 2 * u, 6 * u);
    // robot doctor
    const dx = cx + 27 * u, dy = cy + 14 * u + Math.sin(lt * 3) * 1.2 * u;
    emoji('🤖', dx, dy, 15 * u);
    emoji('🩺', dx - 9 * u, dy + 6 * u, 7 * u);
    caption = t('cut2');
    fade = Math.max(1 - lt / 0.35, (cutT - (CUT_B - 0.35)) / 0.35);
  } else {
    // 3: flying back to the station
    const lt = cutT - CUT_B, k = ease(lt / (CUT_END - CUT_B - 0.3));
    drawSpace(-lt * 80, 0);
    const sx = cx + 22 * u, sy = cy;
    ctx.fillStyle = 'rgba(120,220,255,0.2)'; ctx.strokeStyle = 'rgba(200,245,255,0.75)'; ctx.lineWidth = 0.5 * u;
    ctx.beginPath(); ctx.arc(sx, sy, 20 * u, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#eef2fa'; ctx.strokeStyle = INK; ctx.lineWidth = 0.7 * u;
    ctx.beginPath(); ctx.arc(sx, sy, 9 * u, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ff8a5c'; ctx.lineWidth = 1.2 * u;
    ctx.beginPath(); ctx.arc(sx, sy, 6.5 * u, 0, TAU); ctx.stroke();
    emoji('📦', sx, sy, 5 * u);
    const rx = -30 * u + (sx - 14 * u + 30 * u) * k;
    drawRocket(rx, sy + Math.sin(lt * 3) * u, u / 4.5, 0);
    caption = t('cut3');
    fade = Math.max(1 - lt / 0.35, (cutT - (CUT_END - 0.4)) / 0.4);
  }

  if (fade > 0) { ctx.fillStyle = `rgba(8,12,40,${clamp(fade, 0, 1)})`; ctx.fillRect(0, 0, W, H); }
  // caption bar
  ctx.fillStyle = 'rgba(8,12,40,0.78)';
  ctx.fillRect(0, H - 22 * u, W, 22 * u);
  const size = clamp(W / 26, 15, 26);
  wrapLabel(caption, cx, H - 14 * u, size, W * 0.9);
  if (cutT > 0.8) {
    ctx.globalAlpha = 0.7;
    label(t('skip'), cx, H - 4.5 * u, clamp(size * 0.6, 11, 15), '#cfd8f0');
    ctx.globalAlpha = 1;
  }
}

function wrapLabel(text, x, y, size, maxW) {
  ctx.font = '800 ' + size + 'px ' + FONT;
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  lines.push(line);
  lines.forEach((l, i) => label(l, x, y + (i - (lines.length - 1) / 2) * size * 1.2, size));
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (mode === 'cut') { drawCutscene(); return; }
  drawSpace(cam.x * zoom, cam.y * zoom);
  drawWorld();
  if (mode === 'play') drawOverlay();
}

// ---------------------------------------------------------------- main loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  time += dt;
  if (mode === 'play' && !paused) update(dt);
  else if (mode === 'cut') updateCut(dt);
  if (mode !== 'title') updateHud();
  render();
  requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', save);

resize();
initStars();
genWorld();
applyLang();
openPanel('title');
requestAnimationFrame(frame);

// small hook for automated checks
window.__game = {
  get state() { return S; },
  get player() { return player; },
  get mode() { return mode; },
  get cutT() { return cutT; },
  get counts() { return { items: items.length, rocks: rocks.length, foes: foes.length, zones: zones.length }; },
  step(dt, n = 1) { for (let i = 0; i < n; i++) { time += dt; if (mode === 'play' && !paused) update(dt); else if (mode === 'cut') updateCut(dt); } }
};
})();
