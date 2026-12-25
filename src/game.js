(() => {
'use strict';

// ---------------------------------------------------------------- helpers
const TAU = Math.PI * 2;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const round5 = v => Math.max(5, Math.round(v / 5) * 5);

const canvas = $('game');
const ctx = canvas.getContext('2d');
const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const FONT = 'ui-rounded,"Nunito","Trebuchet MS","Segoe UI",system-ui,sans-serif';
const INK = '#1c2444';

// ---------------------------------------------------------------- game data
const MATS = {
  scrap:   { icon: '⚙️', value: 2,  xp: 1, band: [220, 1000],  clusters: 22, size: 4, glow: '#c9d3e6' },
  ore:     { icon: '🔶', value: 6,  xp: 2, band: [500, 1500],  clusters: 16, size: 4, glow: '#f0a868' },
  ice:     { icon: '🧊', value: 10, xp: 3, band: [900, 2100],  clusters: 12, size: 4, glow: '#9be8ff' },
  crystal: { icon: '💎', value: 20, xp: 5, band: [1400, 2600], clusters: 9,  size: 3, glow: '#d7a3ff' }
};
const MAT_IDS = Object.keys(MATS);

// gifts: weighted rarity with a pity counter, so a dry streak always ends
const RARITY = [
  { id: 'common',    w: 60, value: 30,   xp: 8,   color: '#cfd8e8' },
  { id: 'uncommon',  w: 25, value: 60,   xp: 14,  color: '#8de38a' },
  { id: 'rare',      w: 10, value: 150,  xp: 30,  color: '#6fb4ff' },
  { id: 'epic',      w: 4,  value: 400,  xp: 70,  color: '#c98bff' },
  { id: 'legendary', w: 1,  value: 1200, xp: 180, color: '#ffc94d' }
];
const PITY = 6;
const CURIOS = {
  duck: ['🦆', 0], sock: ['🧦', 0], boot: ['🥾', 0], banana: ['🍌', 0], toaster: ['🍞', 0], cactus: ['🌵', 0],
  teddy: ['🧸', 1], disc: ['💿', 1], pizza: ['🍕', 1], ball: ['⚽', 1], umbrella: ['☂️', 1], key: ['🔑', 1],
  robot: ['🤖', 2], guitar: ['🎸', 2], telescope: ['🔭', 2], compass: ['🧭', 2], bulb: ['💡', 2],
  crown: ['👑', 3], trophy: ['🏆', 3], ring: ['💍', 3], dino: ['🦖', 3],
  unicorn: ['🦄', 4], dragon: ['🐉', 4], invader: ['👾', 4]
};
const CURIO_IDS = Object.keys(CURIOS);
const CURIO_TARGET = 7;

const MODULES = [
  { id: 'oxygen',   icon: '💨', color: '#6fd8ff', cost: { scrap: 8 } },
  { id: 'recycler', icon: '♻️', color: '#8de38a', cost: { scrap: 16, ore: 6 } },
  { id: 'radar',    icon: '📡', color: '#ffd84d', cost: { ore: 16, ice: 8 } },
  { id: 'turret',   icon: '🎯', color: '#ff9d7a', cost: { scrap: 35, ore: 20, crystal: 6 } },
  { id: 'shield',   icon: '🛡️', color: '#9db4ff', cost: { ice: 20, crystal: 14 } },
  { id: 'drone',    icon: '🛸', color: '#c7a6ff', cost: { scrap: 55, ore: 30, ice: 18 } },
  { id: 'gate',     icon: '🌀', color: '#ff8ad1', cost: { scrap: 80, ore: 50, ice: 35, crystal: 25 } }
];

// costs grow geometrically, so early levels come fast and late ones are a real goal
const UPGRADES = {
  tank:   { icon: '🫁', max: 15, base: 30,  grow: 1.85 },
  jet:    { icon: '🚀', max: 12, base: 40,  grow: 1.95 },
  magnet: { icon: '🧲', max: 12, base: 30,  grow: 1.9 },
  luck:   { icon: '🍀', max: 10, base: 60,  grow: 2 },
  shield: { icon: '🛡️', max: 5,  base: 120, grow: 2.6, needs: 'shieldUnlocked', lockKey: 'shieldLocked' },
  drone:  { icon: '🛸', max: 10, base: 150, grow: 1.9, needs: 'droneUnlocked', lockKey: 'droneLocked' }
};
const UP_IDS = Object.keys(UPGRADES);

// tiered goals: the first tiers fall within minutes, the last ones take a long time
const ACH = {
  collected: { icon: '⚙️', tiers: [10, 50, 150, 400, 1000, 2500, 6000, 15000, 40000] },
  built:     { icon: '🏗️', tiers: [1, 3, 7, 14, 21, 35, 49, 70] },
  gifts:     { icon: '🎁', tiers: [1, 5, 15, 40, 100, 250] },
  coins:     { icon: '🪙', tiers: [50, 250, 1000, 4000, 15000, 60000, 250000] },
  dist:      { icon: '🚀', tiers: [2, 10, 40, 120, 400, 1200] },
  combo:     { icon: '🔥', tiers: [5, 10, 20, 35, 50] },
  missions:  { icon: '📋', tiers: [1, 5, 15, 40, 100, 250] },
  album:     { icon: '📖', tiers: [3, 8, 14, 20, 24] },
  sectors:   { icon: '🌀', tiers: [1, 2, 3, 5, 8, 12] },
  crew:      { icon: '🧑‍🚀', tiers: [1, 3, 5, 8] },
  decor:     { icon: '✨', tiers: [1, 3, 6, 10] },
  wrecks:    { icon: '🛰️', tiers: [1, 5, 20, 60, 150] },
  bosses:    { icon: '🐙', tiers: [1, 2, 4, 8] }
};
const ACH_IDS = Object.keys(ACH);

const TUTORIAL = [
  { type: 'collect', mat: 'scrap', n: 5, coins: 15 },
  { type: 'build', n: 1, coins: 25 },
  { type: 'recycle', n: 1, coins: 20 },
  { type: 'upgrade', n: 1, coins: 30 },
  { type: 'collect', mat: 'ore', n: 3, coins: 30 },
  { type: 'gift', n: 1, coins: 40 },
  { type: 'build', n: 2, coins: 60 }
];
const MISSION_ICON = { collect: '', build: '🏗️', recycle: '♻️', upgrade: '⬆️', gift: '🎁', combo: '🔥', zone: '☢️', coins: '🪙', far: '🚀', wreck: '🛰️', star: '🌠' };

// lost astronauts: each one is rescued once, lives on the station for good and helps a little
const CREW = [
  { id: 'flora', color: '#6fdc7c', icon: '🌱' },   // +3 s oxygen
  { id: 'kira',  color: '#ff7b6b', icon: '🚀' },   // +12 speed
  { id: 'nova',  color: '#ffd84d', icon: '🧲' },   // +15 magnet
  { id: 'tano',  color: '#ff9d3c', icon: '🔧' },   // -10 % building costs
  { id: 'pip',   color: '#59c8ff', icon: '🪙' },   // +15 % coins
  { id: 'olu',   color: '#ff8ad1', icon: '🩺' },   // +5 s oxygen
  { id: 'grubo', color: '#b98bff', icon: '⛏️' },   // +10 % double finds
  { id: 'vega',  color: '#f4f6fb', icon: '⭐' }    // +20 % XP
];
// showpieces for the deck: they stay through all sectors
const DECOR = [
  { id: 'lights',  icon: '🏮', cost: 120 },
  { id: 'garden',  icon: '🌳', cost: 300 },
  { id: 'flags',   icon: '🚩', cost: 700 },
  { id: 'fountain', icon: '⛲', cost: 1500 },
  { id: 'crystals', icon: '🔮', cost: 3000 },
  { id: 'aquarium', icon: '🐠', cost: 6000 },
  { id: 'telescope', icon: '🔭', cost: 12000 },
  { id: 'statue',  icon: '🗽', cost: 25000 },
  { id: 'halo',    icon: '💫', cost: 80000 },
  { id: 'crown',   icon: '👑', cost: 200000 }
];
// bought with star shards, which only come from finished sectors and guardians
const PERKS = {
  air:   { icon: '🫧', max: 5 },
  haul:  { icon: '📦', max: 5 },
  coin:  { icon: '🪙', max: 5 },
  xp:    { icon: '⭐', max: 5 },
  event: { icon: '☄️', max: 5 },
  start: { icon: '🏗️', max: 5 }
};
const PERK_IDS = Object.keys(PERKS);
const EVENTS = {
  stars: { icon: '🌠', dur: 25, from: 1 }, rush: { icon: '⚡', dur: 35, from: 1 }, ship: { icon: '🚚', dur: 24, from: 1 },
  storm: { icon: '☄️', dur: 20, from: 6 }, comet: { icon: '💫', dur: 26, from: 7 }
};
// the big goal: in this sector the last building site is not a gate but the star itself
const STAR_SECTOR = 8;

const VIEWS = ['2d', '3d', 'ego'];
const PITCH0 = -0.1;
const RANK_AT = [1, 3, 5, 8, 12, 16, 20, 30];
const SECTOR_HUES = [228, 268, 195, 330, 160, 20, 290, 210];

// ---------------------------------------------------------------- state
const Saves = window.Saves, Cloud = window.Cloud;

function freshState() {
  return {
    v: 1,
    lang: (navigator.language || 'en').toLowerCase().startsWith('de') ? 'de' : 'en',
    mute: false,
    shake: 1,
    reduceFlash: false,
    view: '3d',                 // 2d | 3d | ego
    sector: 1,
    credits: 0,
    mats: { scrap: 0, ore: 0, ice: 0, crystal: 0 },
    curios: {},
    seen: [],
    fresh: [],
    pity: 0,
    up: { tank: 0, jet: 0, magnet: 0, luck: 0, shield: 0, drone: 0 },
    shieldUnlocked: false,
    droneUnlocked: false,
    modules: [],
    pad: {},
    xp: 0,
    level: 1,
    missions: [],
    tut: 0,
    mDone: 0,
    ach: {},
    stats: { collected: 0, built: 0, gifts: 0, coins: 0, dist: 0, combo: 0, wrecks: 0, bosses: 0 },
    rescues: 0,
    started: false,
    lastSeen: 0,
    crew: [],
    decor: [],
    shards: 0,
    perk: { air: 0, haul: 0, coin: 0, xp: 0, event: 0, start: 0 },
    bossSector: 0,
    day: '',
    dayN: 0,
    galaxy: 0,
    won: 0,
    playT: 0,
    hints: {}
  };
}

// takes over what makes sense and nothing else: a state may come from Google Drive or from the partner's device
function cleanState(raw) {
  const base = freshState();
  if (!raw || typeof raw !== 'object') return base;
  const n = (v, d, max = 1e15) => (Number.isFinite(v) ? clamp(v, 0, max) : d);
  const has = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k);
  const map = (ids, from, max) => { const o = {}; for (const id of ids) if (has(from, id)) o[id] = n(from[id], 0, max ? max(id) : undefined); return o; };
  const ids = (list, all) => [...new Set(Array.isArray(list) ? list : [])].filter(id => all.includes(id));
  for (const k in base) {
    if (typeof base[k] === 'number' && has(raw, k)) base[k] = n(raw[k], base[k]);
    if (typeof base[k] === 'boolean' && has(raw, k)) base[k] = raw[k] === true;
  }
  base.v = 1;
  base.sector = clamp(Math.floor(base.sector), 1, 999); base.level = clamp(Math.floor(base.level), 1, 9999); base.galaxy = Math.min(base.galaxy, 999);
  if (raw.lang === 'de' || raw.lang === 'en') base.lang = raw.lang;
  base.view = VIEWS.includes(raw.view) ? raw.view : raw.view3d === false ? '2d' : '3d';
  if (/^[\d-]{0,12}$/.test(raw.day || '')) base.day = raw.day || '';
  Object.assign(base.mats, map(MAT_IDS, raw.mats));
  Object.assign(base.up, map(UP_IDS, raw.up, id => UPGRADES[id].max));
  Object.assign(base.perk, map(PERK_IDS, raw.perk, id => PERKS[id].max));
  Object.assign(base.stats, map(Object.keys(base.stats), raw.stats));
  base.curios = map(CURIO_IDS, raw.curios); base.pad = map(MAT_IDS, raw.pad); base.ach = map(ACH_IDS, raw.ach, id => ACH[id].tiers.length);
  base.seen = ids(raw.seen, CURIO_IDS); base.fresh = ids(raw.fresh, CURIO_IDS);
  base.crew = ids(raw.crew, CREW.map(c => c.id)); base.decor = ids(raw.decor, DECOR.map(d => d.id));
  base.modules = ids(raw.modules, MODULES.map(m => m.id));
  for (const k in raw.hints || {}) if (/^\w{1,30}$/.test(k)) base.hints[k] = 1;
  for (const m of Array.isArray(raw.missions) ? raw.missions.slice(0, 6) : []) {
    if (!m || !has(MISSION_ICON, m.type) || (m.type === 'collect' && !MAT_IDS.includes(m.mat))) continue;
    const o = { type: m.type, n: n(m.n, 1), coins: n(m.coins, 0), p: n(m.p, 0), xp: n(m.xp, 0) };
    if (m.type === 'collect') o.mat = m.mat;
    if (m.tut) o.tut = true;
    base.missions.push(o);
  }
  if (base.modules.includes('drone')) base.droneUnlocked = true;
  return base;
}
// a saved game with the settings of this device
const stateOf = rec => Object.assign(cleanState(rec && rec.data), cleanSettings());
function cleanSettings() {
  const o = {}, set = cleanState(Saves.set);
  for (const k of Saves.SETTINGS) if (k in Saves.set) o[k] = set[k];
  if ('shake' in o) o.shake = Math.min(1, o.shake);
  return o;
}
const loadState = () => stateOf(Saves.cur);
Saves.cleanData = cleanState;
Saves.init();

let S = loadState();
// co-op: who is there (see the co-op section further down)
const net = { on: false, role: null, state: 'idle', err: '', code: '', lang: 'de', seen: false, home: false, t: 0, slow: 0, rockT: 0, statsAt: 0, uid: 0, sent: {}, lists: {}, loot: { n: 0, cur: [] }, paid: { n: 0, coins: 0, cur: 0 }, padSum: -1, who: '', duoId: null, rev: 0, room: '' };
const mates = [];                                        // the others. slot: the line they are on, 0 is the host, guests have 1 to 3
const newMate = slot => ({ slot, who: '', lang: S.lang, on: false, seen: false, greet: false, give: false, greetT: 0, world: -1, row: [],
  x: 0, y: -40, tx: 0, ty: -40, vx: 0, vy: 0, ang: 0, tang: 0, walkK: 1, walkT: 0, inv: 0, shield: 0, buildT: 0, pop: 0, o2: 1, combo: 0, comboT: 0, away: true, cut: false, thrust: false });
const mateOf = slot => mates.find(m => m.slot === slot);
const crewed = () => (net.on ? mates.filter(m => m.on && m.seen) : []);
const mateName = m => m.who || t('partner') + (mates.length > 1 ? ' ' + (m.slot + 1) : '');
const mateNames = () => mates.filter(m => m.on).map(mateName).join(', ') || t('partner');
const isGuest = () => net.home;
const isHost = () => net.on && net.role === 'host';
let noSave = false;
function save() {
  if (noSave) return;
  Saves.settings(S);
  if (isGuest()) { keepGuest(); return; }                // the station is the host's, what I earned is mine
  if (!S.started && !Saves.cur) return;                  // nothing to keep yet
  S.lastSeen = Date.now();
  if (Saves.active) Saves.write(Saves.active, S); else Saves.select(Saves.add(S).id);
  Cloud.touch();
}
const duo = () => { const r = !isGuest() && Saves.cur; return r ? r.duo : 0; };       // is the open game a shared station?

function tr(lang, key, vars) {
  let s = (window.I18N[lang] && window.I18N[lang][key]) ?? window.I18N.en[key] ?? key;
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}
const tLog = [];                                         // the last translations, so a partner can get them in their language
function t(key, vars) {
  const s = tr(S.lang, key, vars);
  if (net.on) { tLog.push([s, key, vars]); if (tLog.length > 30) tLog.shift(); }
  return s;
}
const tList = key => (window.I18N[S.lang] && window.I18N[S.lang][key]) || window.I18N.en[key];

// derived values
const has = id => S.modules.includes(id);
const crewHas = id => S.crew.includes(id);
const maxO2 = () => 16 + 6 * S.up.tank + 3 * S.perk.air + (crewHas('flora') ? 3 : 0) + (crewHas('olu') ? 5 : 0);
const speed = () => 170 + 12 * S.up.jet + (crewHas('kira') ? 12 : 0);
const magnetR = () => 55 + 10 * S.up.magnet + (crewHas('nova') ? 15 : 0);
const doubleChance = () => 0.05 * S.up.luck + 0.2 * S.perk.haul + (crewHas('grubo') ? 0.1 : 0);
const droneSpeed = () => 170 + 35 * S.up.drone;
// every module makes the deck a little wider
const bubbleR = () => (has('oxygen') ? 260 + 8 * (S.modules.length - 1) : 190);
const worldR = () => 2600 + 250 * (S.sector - 1);
// steep at first, gentler later, so far sectors stay a goal and never become a wall
const costMult = () => Math.pow(2.3, Math.min(S.sector - 1, 2)) * Math.pow(1.35, Math.max(0, S.sector - 3)) * (1 + 0.5 * S.galaxy);
const recycleMult = () => (has('recycler') ? 1.5 : 1) * (1 + 0.25 * (S.sector - 1)) * (1 + 0.02 * (S.level - 1))
  * (1 + 0.25 * S.galaxy) * (1 + 0.1 * S.perk.coin + 0.03 * S.decor.length + (crewHas('pip') ? 0.15 : 0));
const matValue = id => Math.round(MATS[id].value * recycleMult());
const curioValue = id => Math.round(RARITY[CURIOS[id][1]].value * recycleMult());
const upCost = id => Math.round(UPGRADES[id].base * Math.pow(UPGRADES[id].grow, S.up[id]));
const perkCost = id => S.perk[id] + 1;
const xpNeed = lvl => Math.round(25 * Math.pow(lvl, 1.9));
const rankTitle = () => {
  let i = 0;
  for (let k = 0; k < RANK_AT.length; k++) if (S.level >= RANK_AT[k]) i = k;
  return tList('ranks')[i];
};
// how much of the game has been unlocked; in a new galaxy everything is there from the start
const depth = () => (S.galaxy ? STAR_SECTOR : S.sector);
const starTime = () => S.sector === STAR_SECTOR && S.won <= S.galaxy;
const STAR = { id: 'gate', key: 'star', icon: '🌟', color: '#ffd84d', cost: { scrap: 80, ore: 50, ice: 35, crystal: 28 } };
const starMap = () => Array.from({ length: STAR_SECTOR }, (_, i) => `<i class="${i < S.sector - 1 || S.won > S.galaxy ? 'lit' : i === S.sector - 1 ? 'now' : ''}">${i === STAR_SECTOR - 1 ? '🌟' : '★'}</i>`).join('');
const sectorName = () => { const l = tList('sectorNames'); return l[(S.sector - 1) % l.length]; };
function modCost(m) {
  const out = {};
  for (const k in m.cost) out[k] = Math.ceil(m.cost[k] * costMult() * (crewHas('tano') ? 0.9 : 1));
  return out;
}
function padPos(i) {
  const a = Math.PI / 2 + i * TAU / MODULES.length;
  return { x: Math.cos(a) * 125, y: Math.sin(a) * 125 };
}
// The whole deck under the air bubble is the station and is walked on. Its rim is a low wall
// with eight wide gates. All numbers are for the astronaut's centre.
const ST = { GATES: 8, GATE_HALF: 0.21, RIM: 13, PILLAR: 27 };
const inStation = (x, y) => Math.hypot(x, y) <= bubbleR();

function collideStation(px, py, dt, moving) {
  let x = player.x, y = player.y;
  const R = bubbleR(), d = Math.hypot(x, y);
  if (d < ST.PILLAR) {                                   // the console in the middle
    if (d < 0.01) { x = 0; y = -ST.PILLAR; } else { x *= ST.PILLAR / d; y *= ST.PILLAR / d; }
  } else if (Math.abs(d - R) < ST.RIM) {
    const seg = TAU / ST.GATES, a = Math.atan2(y, x);
    const rel = a - Math.round(a / seg) * seg;           // angle to the nearest gate
    const over = Math.abs(rel) - ST.GATE_HALF;
    if (over > 0) {
      // wall: stay on the side we came from and slide along it towards the gate
      const r = Math.hypot(px, py) <= R ? R - ST.RIM : R + ST.RIM;
      const na = a - Math.sign(rel) * (moving ? Math.min(over, dt * 1.1) : 0);
      x = Math.cos(na) * r; y = Math.sin(na) * r;
    }
  }
  if (x !== player.x || y !== player.y) { player.x = x; player.y = y; }
}

// everybody who can be hunted, helped or stands at the building site right now
let here = true;
const people = () => { const all = crewed().filter(m => !m.away); if (here) all.unshift(player); return all; };
function nearest(x, y, outside) {
  let best = null, bd = 1e12;
  for (const q of people()) {
    if (outside && inStation(q.x, q.y)) continue;
    const d = dist(x, y, q.x, q.y);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}
const quarry = (x, y) => nearest(x, y, true) || nearest(x, y) || NOBODY;
const nobodyNear = (x, y, r) => people().every(q => dist(x, y, q.x, q.y) > r);

function nextModule() {
  const i = S.modules.length;
  return i < MODULES.length ? { m: i === MODULES.length - 1 && starTime() ? STAR : MODULES[i], pos: padPos(i), i } : null;
}
function canAffordNext() {
  const n = nextModule();
  if (!n) return false;
  const cost = modCost(n.m);
  for (const id in cost) if (S.mats[id] < cost[id] - (S.pad[id] || 0)) return false;
  return true;
}

// ---------------------------------------------------------------- runtime
let W = 0, H = 0, DPR = 1, zoom = 1;
let mode = 'title';          // title | play | cut | done
let paused = false;          // a panel is open
let time = 0;
let player, items, rocks, foes, zones, fx, parts, bullets, drone, cam;
let stars = [], backdrop = null;
let padTimer = 0, respawnTimer = 0, saveTimer = 0, warnTimer = 0, turretCd = 0, trailTimer = 0;
let achTimer = 0, refillTimer = 0, hintO2Shown = false;
let warn = false, inZone = false, zoneToastAt = -99, edgeToastAt = -99, missingToastAt = -99;
let combo = 0, comboT = 0, sharing = null;
let trauma = 0, shakeT = 0, freezeUntil = 0, flash = 0, flashColor = '255,255,255';
let banners = [];
let cutT = 0;
let worldId = 0;
let offline = null;
// things that turn up step by step
let wrecks = [], worms = [], holes = [], falling = [], boss = null, sos = null, ship = null;
let airs = [], streams = [], storm = [], comet = null, curioAt = 0, showDur = 3.4, doneT = 0;
let event = null, eventT = 80, wormCd = 0, buildShow = 0, buildPos = { x: 0, y: 0 }, fireT = 0;
const keys = {};
let joy = null, look2 = null;
const look = { yaw: -Math.PI / 2, pitch: PITCH0 };       // where the astronaut looks in first person

function resetPlayer() {
  player = { x: 0, y: -40, vx: 0, vy: 0, ang: -Math.PI / 2, walk: true, walkK: 1, walkT: 0, buildT: 0, o2: maxO2(), inv: 0, shield: S.up.shield, thrust: false, pop: 0 };
  cam = { x: player.x, y: player.y };
  look.yaw = player.ang; look.pitch = PITCH0;
  combo = 0;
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
    if (!away || nobodyNear(c.x, c.y, 520)) break;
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
    p = randomPoint(380, worldR() - 100);
    if (!away || nobodyNear(p.x, p.y, 520)) break;
  }
  items.push({ kind: 'curio', x: p.x, y: p.y, bob: rand(0, TAU) });
}

function makeRock() {
  const p = randomPoint(S.sector === 1 ? 620 : 480, worldR());
  const a = rand(0, TAU), v = rand(14, 42 + 6 * S.sector);
  const shape = [];
  for (let i = 0; i < 9; i++) shape.push(rand(0.78, 1.12));
  return { x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(18, 42), rot: rand(0, TAU), vr: rand(-0.6, 0.6), shape };
}

function placeWreck(w) {
  const p = randomPoint(520, worldR() * 0.85);
  return Object.assign(w, { x: p.x, y: p.y, prog: 0, wait: 0, rot: rand(0, TAU), type: Math.floor(rand(0, 3)) });
}

// air blossoms: a gulp of oxygen far from home
function placeAir(a) {
  const p = randomPoint(950, worldR() * 0.92);
  return Object.assign(a, { x: p.x, y: p.y, wait: 0, bob: rand(0, TAU) });
}

function makeFoe(i) {
  const p = randomPoint(1250, worldR() - 120);
  const dasher = S.sector >= 2 && i % 5 < Math.min(3, S.sector - 1);
  return { type: dasher ? 'dash' : 'blob', x: p.x, y: p.y, hx: p.x, hy: p.y, wx: p.x, wy: p.y, vx: 0, vy: 0, state: 'idle', t: 0, wob: rand(0, TAU), ax: 1, ay: 0 };
}

function genWorld() {
  worldId++;
  wrecks = []; worms = []; holes = []; falling = []; boss = null; sos = null; ship = null;
  event = null; eventT = 80; buildShow = 0; airs = []; streams = []; storm = []; comet = null; curioAt = 0;
  items = []; rocks = []; foes = []; zones = []; fx = []; parts = []; bullets = [];
  resetPlayer();
  const nz = 4 + S.sector;
  for (let i = 0; i < nz; i++) {
    const p = randomPoint(850, worldR() - 250);
    zones.push({ x: p.x, y: p.y, r: rand(200, 320) });
  }
  for (const id of MAT_IDS) for (let i = 0; i < MATS[id].clusters; i++) spawnCluster(id, false);
  for (const z of zones) spawnZoneCluster(z);
  for (let i = 0; i < CURIO_TARGET; i++) spawnCurio(false);
  const nr = 20 + 6 * S.sector;
  for (let i = 0; i < nr; i++) rocks.push(makeRock());
  const nf = 4 + 2 * S.sector;
  for (let i = 0; i < nf; i++) foes.push(makeFoe(i));
  for (let i = 0; i < 3 + S.sector; i++) wrecks.push(placeWreck({}));
  if (S.sector >= 2) {                                   // wormholes: a shortcut into the deep
    const a = rand(0, TAU), b = a + rand(1.5, 4.5), far = worldR() * 0.72;
    worms.push({ x: Math.cos(a) * 480, y: Math.sin(a) * 480 }, { x: Math.cos(b) * far, y: Math.sin(b) * far });
  }
  if (depth() >= 4) for (let i = 0; i < 6 + S.sector; i++) airs.push(placeAir({}));
  if (depth() >= 5) for (let i = 0; i < 6; i++) {          // star streams: every second one leads home
    const a = (i + rand(0, 0.7)) * TAU / 6, d = rand(1150, worldR() * 0.62);
    streams.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, ang: a + (i % 2 ? Math.PI : 0) + rand(-0.3, 0.3), len: rand(800, 1100), w: 85 });
  }
  if (S.sector >= 3) for (let i = 0; i < Math.min(4, S.sector - 1); i++) {
    const p = randomPoint(1000, worldR() - 350);
    holes.push({ x: p.x, y: p.y });
    for (let j = 0; j < 9; j++) {
      const a = rand(0, TAU), d = rand(110, 230);
      items.push({ kind: 'mat', id: 'crystal', zone: true, x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, bob: rand(0, TAU) });
    }
  }
  if (S.sector >= 2 && S.bossSector < S.sector) {
    const p = randomPoint(1300, 1700);
    boss = { x: p.x, y: p.y, hx: p.x, hy: p.y, vx: 0, vy: 0, hp: 3, state: 'idle', t: 0, ax: 1, ay: 0, wob: 0 };
    for (let i = 0; i < 7; i++) {                        // the meteorites it has to be lured into
      const r = makeRock();
      Object.assign(r, { lair: true, a: i * TAU / 7, d: rand(230, 330), r: rand(34, 44) });
      rocks.push(r);
    }
  }
  drone = { x: 0, y: -40, target: null, ang: 0 };
  makeBackdrop();
}

// ---------------------------------------------------------------- audio
let ac = null;
function beep(freq, dur = 0.08, type = 'sine', vol = 0.07, slide = 0, delay = 0) {
  if (S.mute) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const t0 = ac.currentTime + delay;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.linearRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(t0); o.stop(t0 + dur);
  } catch (e) { /* audio not available */ }
}
const jingle = (notes, type = 'triangle', vol = 0.06) => notes.forEach((f, i) => beep(f, 0.16, type, vol, 0, i * 0.09));

// ---------------------------------------------------------------- feedback (game feel)
// One call per event keeps the whole game proportional: small = routine pickup,
// medium = hit or mission, large = build, rank-up, rare find, out of oxygen.
const TIERS = {
  small:  { trauma: 0,    stop: 0,    n: 4 },
  medium: { trauma: 0.42, stop: 0.05, n: 11 },
  large:  { trauma: 0.85, stop: 0.11, n: 30 }
};
function burst(x, y, color, n, power) {
  for (let i = 0; i < n; i++) {
    if (parts.length > 320) parts.shift();
    const a = rand(0, TAU), v = rand(0.3, 1) * power;
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(0.35, 0.8), size: rand(2.5, 6), color });
  }
}
function feedback(tier, x, y, color = '#fff', opt = {}) {
  if (Math.abs(x) > 1e6) return;                         // nobody is there to see it
  if (tier !== 'small' && isHost()) send('f', tier, x, y, color);
  const T = TIERS[tier];
  if (!opt.noShake) trauma = Math.min(1, trauma + T.trauma);
  if (T.stop && !opt.noStop) freezeUntil = Math.max(freezeUntil, performance.now() + T.stop * 1000);
  burst(x, y, color, T.n, tier === 'large' ? 300 : tier === 'medium' ? 190 : 110);
  if (opt.flash) {
    flashColor = opt.flash;
    flash = Math.max(flash, (tier === 'large' ? 0.42 : 0.24) * (S.reduceFlash ? 0.3 : 1));
  }
  if (tier === 'large') for (let i = 0; i < 3; i++) fx.push({ type: 'ring', x, y, t: -i * 0.1, life: 0.7, color });
}
function banner(icon, title, sub, color = '#ffd84d') {
  if (isHost()) for (const m of mates) if (m.on) sendTo(m, 'b', icon, relang(title, m.lang), relang(sub, m.lang), color);
  banners.push({ icon, title, sub, color, t: 0 });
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

// the HUD only touches the DOM when a value really changed
const hudCache = {};
function setText(id, text, pop) {
  if (hudCache[id] === text) return;
  const first = hudCache[id] === undefined;
  hudCache[id] = text;
  const el = $(id);
  el.textContent = text;
  if (pop && !first) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
}

function missionText(m) {
  if (m.type === 'collect') return t('mis_collect', { n: m.n, x: MATS[m.mat].icon + ' ' + t('mat_' + m.mat) });
  if (m.type === 'far') return t('mis_far', { n: m.n });
  return t('mis_' + m.type, { n: m.n });
}
const missionIcon = m => (m.type === 'collect' ? MATS[m.mat].icon : MISSION_ICON[m.type]);

function updateHud() {
  const frac = clamp(player.o2 / maxO2(), 0, 1);
  const fill = $('o2fill');
  const w = (frac * 100).toFixed(0) + '%';
  if (hudCache.o2w !== w) { hudCache.o2w = w; fill.style.width = w; }
  const low = warn || frac < 0.25;
  if (hudCache.o2low !== low) { hudCache.o2low = low; fill.classList.toggle('low', low); }
  setText('o2text', Math.ceil(Math.max(0, player.o2)) + ' s');
  setText('credits', '🪙 ' + S.credits, true);
  setText('sectorLabel', t('sector', { n: S.sector }));
  setText('rankText', '⭐ ' + S.level, true);
  const xw = clamp(S.xp / xpNeed(S.level) * 100, 0, 100).toFixed(0) + '%';
  if (hudCache.xpw !== xw) { hudCache.xpw = xw; $('xpfill').style.width = xw; }
  setText('matbar', MAT_IDS.map(id => MATS[id].icon + ' ' + S.mats[id]).join('   '));
  const fresh = String(S.fresh.length);
  if (hudCache.badge !== fresh) {
    hudCache.badge = fresh;
    $('badge').hidden = S.fresh.length === 0;
    $('badge').textContent = fresh;
  }
  const ev = event && mode === 'play' ? EVENTS[event.type].icon + ' ' + t('ev_' + event.type) + ' ' + Math.ceil(event.t) + ' s' : '';
  if (hudCache.event !== ev) { hudCache.event = ev; $('event').textContent = ev; $('event').hidden = !ev; }
  const hurt = crewed().find(m => m.cut);
  const cp = net.on ? '👥 ' + (hurt ? mateName(hurt) + ' ' + t('coopHosp') : t('coopChip_' + clamp(mates.filter(m => m.on).length + 1, 2, 4))) : net.state === 'waiting' ? '👥 ' + (net.room === 'meet' ? duoWho() : net.code) + ' …' : '';
  if (hudCache.coop !== cp) { hudCache.coop = cp; $('coop').textContent = cp; $('coop').hidden = !cp; }
  const mk = S.lang + '|' + S.missions.map(m => m.type + (m.mat || '') + m.n + ':' + Math.floor(m.p)).join('|');
  if (hudCache.missions !== mk) {
    hudCache.missions = mk;
    $('missions').innerHTML = S.missions.map(m =>
      `<div class="mis"><span>${missionIcon(m)}</span><span class="mt">${missionText(m)}</span><b>${Math.min(m.n, Math.floor(m.p))}/${m.n}</b></div>`).join('');
  }
}

function applyLang() {
  document.documentElement.lang = S.lang;
  for (const [id, key] of [['btnStorage', 'storage'], ['btnUpgrades', 'upgrades'], ['btnGoals', 'goals'], ['btnStation', 'station'], ['btnView', 'view'], ['btnSettings', 'settings'], ['missions', 'goals']]) {
    $(id).setAttribute('aria-label', t(key));
    $(id).title = t(key);
  }
  updateViewButton();
  $('modalClose').setAttribute('aria-label', t('close'));
  document.title = t('title') + ' – ' + t('intro');
}

// ---------------------------------------------------------------- progression
function addCoins(n) {
  if (n <= 0 || isGuest()) return;
  S.credits += n;
  S.stats.coins += n;
}

function addXp(n) {
  if (isGuest()) return;
  S.xp += Math.round(n * (1 + 0.15 * S.perk.xp + (crewHas('vega') ? 0.2 : 0)));
  while (S.xp >= xpNeed(S.level)) {
    S.xp -= xpNeed(S.level);
    S.level++;
    const coins = 10 + 5 * S.level;
    addCoins(coins);
    banner('⭐', t('rankUp', { n: S.level, r: rankTitle() }), '+' + coins + ' 🪙');
    feedback('large', player.x, player.y, '#ffd84d', { noStop: true, noShake: true });
    jingle([523, 659, 784, 1047]);
  }
}

function newMission() {
  const d = S.mDone;
  const scale = 1 + d * 0.15;                 // targets grow faster ...
  const pay = Math.sqrt(scale);               // ... than the reward for them
  const active = S.missions.map(m => m.type + (m.mat || ''));
  const options = [];
  const mats = ['scrap', 'ore'];
  if (S.up.tank >= 1 || S.level >= 4) mats.push('ice');
  if (S.up.tank >= 3 || S.level >= 8) mats.push('crystal');
  const share = { scrap: 1.5, ore: 1, ice: 0.7, crystal: 0.4 };
  for (const mat of mats) {
    const n = Math.max(3, Math.round(8 * scale * share[mat]));
    options.push({ type: 'collect', mat, n, coins: round5(15 + 8 * share[mat] * MATS[mat].value * 0.7 * pay) });
  }
  options.push({ type: 'gift', n: Math.max(1, Math.round(0.6 + scale * 0.5)), coins: round5(40 * pay) });
  options.push({ type: 'combo', n: Math.min(60, Math.round(6 + d * 1.2)), coins: round5(30 * pay) });
  options.push({ type: 'coins', n: round5(40 * scale * scale), coins: round5(25 * pay) });
  options.push({ type: 'far', n: Math.min(worldR() - 150, Math.round((800 + d * 90) / 50) * 50), coins: round5(35 * pay) });
  options.push({ type: 'wreck', n: Math.max(1, Math.round(0.7 + scale * 0.4)), coins: round5(45 * pay) });
  if (S.mDone > 8) options.push({ type: 'star', n: Math.round(4 + scale * 2), coins: round5(40 * pay) });
  if (S.level >= 4) options.push({ type: 'zone', n: Math.max(2, Math.round(3 * scale)), coins: round5(55 * pay) });
  if (nextModule() && S.tut >= TUTORIAL.length) options.push({ type: 'build', n: 1, coins: round5(45 * pay) });
  const free = options.filter(o => !active.includes(o.type + (o.mat || '')));
  const m = pick(free.length ? free : options);
  m.p = 0;
  m.xp = 10 + 2 * d;
  return m;
}

function ensureMissions() {
  const hasTut = S.missions.some(m => m.tut);
  if (S.tut < TUTORIAL.length && !hasTut) {
    const m = Object.assign({ p: 0, xp: 12, tut: true }, TUTORIAL[S.tut]);
    S.missions.unshift(m);
  }
  // the first two tutorial steps stand alone so nothing distracts from them
  const slots = S.tut < 2 ? 1 : 3;
  while (S.missions.length < slots) S.missions.push(newMission());
}

function missionEvent(type, amount, key) {
  if (isGuest()) {                                       // the host does the counting
    if (type === 'far') for (const m of S.missions) if (m.type === 'far' && amount > m.p + 30) { m.p = amount; send('far', amount); }
    return;
  }
  for (const m of S.missions.slice()) {
    if (m.type !== type || (m.mat && m.mat !== key)) continue;
    if (type === 'combo' || type === 'far') m.p = Math.max(m.p, amount); else m.p += amount;
    if (m.p >= m.n) {
      S.missions.splice(S.missions.indexOf(m), 1);
      S.mDone++;
      if (m.tut) S.tut++;
      addCoins(m.coins);
      banner('📋', t('missionDone'), '+' + m.coins + ' 🪙', '#7ee58a');
      feedback('medium', player.x, player.y, '#7ee58a', { noStop: true, noShake: true });
      jingle([659, 880, 1175]);
      addXp(m.xp);
      refillTimer = 1.4;
    }
  }
}

const achValue = id => ({
  collected: S.stats.collected, built: S.stats.built, gifts: S.stats.gifts, coins: S.stats.coins,
  dist: S.stats.dist / 1000, combo: S.stats.combo, missions: S.mDone, album: S.seen.length, sectors: S.sector - 1,
  crew: S.crew.length, decor: S.decor.length, wrecks: S.stats.wrecks, bosses: S.stats.bosses
})[id];
const achReward = tier => round5(15 * Math.pow(tier + 1, 1.5));

function checkAch() {
  if (isGuest()) return;
  for (const id of ACH_IDS) {
    const a = ACH[id];
    let tier = S.ach[id] || 0;
    while (tier < a.tiers.length && achValue(id) >= a.tiers[tier]) {
      const coins = achReward(tier);
      tier++;
      S.ach[id] = tier;
      addCoins(coins);
      banner('🏆', t('ach_' + id) + ' ' + '★'.repeat(Math.min(tier, 5)) + (tier > 5 ? '+' + (tier - 5) : ''), '+' + coins + ' 🪙', '#ffb86b');
      jingle([784, 988, 1319], 'triangle', 0.05);
      addXp(8 * tier);
    }
  }
}

// some finds only exist from a certain sector on, so every sector has something new for the album
function curioFrom(id) {
  const tier = CURIOS[id][1], i = CURIO_IDS.filter(q => CURIOS[q][1] === tier).indexOf(id);
  return tier === 4 ? 2 + 2 * i : tier === 3 ? 1 + 2 * i : 1 + i;
}

function rollCurio(distFrac, minTier = 0) {
  const forceRare = S.pity >= PITY;
  let total = 0;
  const w = RARITY.map((r, i) => {
    const v = i < minTier || (forceRare && i < 2) ? 0 : r.w * (1 + S.up.luck * 0.18 * i) * (1 + distFrac * i * 0.6);
    total += v;
    return v;
  });
  let roll = Math.random() * total, tier = 0;
  for (let i = 0; i < w.length; i++) { roll -= w[i]; if (roll <= 0) { tier = i; break; } }
  S.pity = tier >= 2 ? 0 : S.pity + 1;
  let pool = CURIO_IDS.filter(id => CURIOS[id][1] === tier && curioFrom(id) <= depth());
  if (!pool.length) pool = CURIO_IDS.filter(id => CURIOS[id][1] === tier - 1 && curioFrom(id) <= depth());
  const unseen = pool.filter(id => !S.seen.includes(id));
  return pick(unseen.length && Math.random() < 0.6 ? unseen : pool);
}

// ---------------------------------------------------------------- panels
let panel = null;
const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const dailyCoins = i => round5((30 + 25 * i) * recycleMult());

function openPanel(name) {
  panel = name;
  paused = true;
  joy = null; look2 = null;
  if (document.pointerLockElement) document.exitPointerLock();
  renderPanel();
  $('modal').hidden = false;
  $('modal').classList.toggle('titlescreen', name === 'title');
  const first = $('modalBody').querySelector('.btn.big') || $('modalClose');
  if (first && !first.hidden) first.focus({ preventScroll: true });
}

function closePanel() {
  if (['title', 'done', 'finale', 'welcome', 'daily'].includes(panel)) return;
  if (panel === 'cloud') { openPanel('saves'); return; }
  if (mode === 'title') { syncWait = false; openPanel('title'); return; }
  if (panel === 'storage' && S.fresh.length) { S.fresh = []; if (isGuest()) send('fresh'); save(); }
  panel = null;
  paused = false;
  $('modal').hidden = true;
}

const bar = (v, max, cls = '') => `<div class="pbar ${cls}"><div style="width:${clamp(v / max * 100, 0, 100).toFixed(0)}%"></div></div>`;
const langRow = () => `<div class="setrow"><span>${t('language')}</span><span class="grp">
  <button class="btn ${S.lang === 'de' ? 'on' : ''}" data-act="lang" data-id="de">Deutsch</button>
  <button class="btn ${S.lang === 'en' ? 'on' : ''}" data-act="lang" data-id="en">English</button></span></div>`;

function renderPanel() {
  const body = $('modalBody');
  const closable = !['title', 'done', 'finale', 'welcome', 'daily'].includes(panel);
  $('modalClose').hidden = !closable;
  let html = '';
  if (panel === 'title') {
    $('modalTitle').textContent = t('title');
    html = `<div class="logo"><span class="logo-o2">O₂</span><h1>${[...t('title')].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</h1><p>${t('intro')}</p></div>
      <div class="titlebox">
      ${S.started ? `<div class="starmap">${starMap()}</div><p class="saveline">${S.galaxy ? '🌌 ' + (S.galaxy + 1) + ' · ' : ''}🌀 ${t('sector', { n: S.sector })} · ⭐ ${S.level} ${rankTitle()} · 🧑‍🚀 ${S.crew.length}/${CREW.length} · 📖 ${S.seen.length}/${CURIO_IDS.length}</p>` : `<div class="how">
        <div><b>⚙️</b>${t('how1')}</div><div><b>💨</b>${t('how2')}</div><div><b>🏗️</b>${t('how3')}</div></div><p class="saveline goal">🌟 ${t('goalStar')}</p>`}
      ${syncWait ? `<p class="saveline">☁️ ${t('cloudBusy')}</p>` : ''}
      <button class="btn big play" data-act="start">${syncWait ? t('cloudSkip') : duo() && !net.on ? '🤝 ' + t('duoGo', { w: duoWho() }) : '▶ ' + (S.started ? t('resume') : t('start'))}</button>
      <div class="titlerow"><button class="btn violet" data-act="saves">💾 ${Saves.cur ? esc(saveName(Saves.cur)) : t('saves')}</button>
      <button class="btn violet" data-act="coop">👥 ${t('coopTitle')}${net.on ? ' · ✔️' : net.state === 'waiting' ? ' · ' + net.code : ''}</button></div>
      <p class="ctl">${t('controls')}</p>
      <div class="titlerow">
        <button class="btn small ${S.lang === 'de' ? 'on' : ''}" data-act="lang" data-id="de">Deutsch</button>
        <button class="btn small ${S.lang === 'en' ? 'on' : ''}" data-act="lang" data-id="en">English</button>
        <button class="btn small" data-act="mute" data-id="${S.mute ? 0 : 1}" aria-label="${t('sound')}">${S.mute ? '🔇' : '🔊'}</button>
      </div></div>`;
  } else if (panel === 'coop') {
    $('modalTitle').textContent = '👥 ' + t('coopTitle');
    html = coopPanel();
  } else if (panel === 'saves') {
    $('modalTitle').textContent = '💾 ' + t('saves');
    html = savesPanel();
  } else if (panel === 'cloud') {
    $('modalTitle').textContent = '☁️ ' + t('cloudTitle');
    html = cloudPanel();
  } else if (panel === 'welcome') {
    $('modalTitle').textContent = t('welcomeTitle');
    html = `<div class="bigico">🛸</div><p class="center">${t('welcomeText')}</p>
      <p class="center big">${MAT_IDS.filter(id => offline[id]).map(id => '+' + offline[id] + ' ' + MATS[id].icon).join('   ')}</p>
      <button class="btn big green" data-act="claim">${t('claim')}</button>`;
  } else if (panel === 'daily') {
    $('modalTitle').textContent = '🎁 ' + t('dailyTitle');
    const now = S.dayN % 7;
    html = `<p class="center">${t('dailyText')}</p><div class="days">${[0, 1, 2, 3, 4, 5, 6].map(i =>
      `<div class="day ${i < now ? 'got' : i === now ? 'now' : ''}"><small>${t('day', { n: i + 1 })}</small><b>${i < now ? '✔️' : i === 6 ? '👑' : '🎁'}</b><small>${i === 6 ? t('dailyBig') : '🪙 ' + dailyCoins(i)}</small></div>`).join('')}</div>
      <p class="center"><small>${t('dailyNote')}</small></p>
      <button class="btn big green" data-act="daily">${t('claim')}</button>`;
  } else if (panel === 'station') {
    $('modalTitle').textContent = '✨ ' + t('station');
    html = `<p><b>🪙 ${S.credits}</b> · <small>${t('decorHint', { v: 3 * S.decor.length })}</small></p>`;
    let shown = 0;
    for (const d of DECOR) {
      const own = S.decor.includes(d.id);
      if (!own && ++shown > 3) { html += `<div class="row dim"><span class="ico">❔</span><div class="grow"><b>? ? ?</b><small>${t('later')}</small></div></div>`; break; }
      html += `<div class="row"><span class="ico">${d.icon}</span><div class="grow"><b>${t('dec_' + d.id)}</b><small>${t('decdesc_' + d.id)}</small></div>
        <div class="acts">${own ? '<b>✔️</b>' : `<button class="btn green" data-act="decor" data-id="${d.id}" ${S.credits < d.cost ? 'disabled' : ''}>🪙 ${d.cost}</button>`}</div></div>`;
    }
    html += `<h3>${t('crew', { n: S.crew.length, m: CREW.length })}</h3>`;
    for (const c of CREW) {
      const own = S.crew.includes(c.id);
      html += `<div class="row ${own ? '' : 'dim'}"><span class="ico"><i class="suit" style="background:${own ? c.color : '#b9c2d6'}">${own ? c.icon : '?'}</i></span>
        <div class="grow"><b>${own ? t('crew_' + c.id) : '? ? ?'}</b><small>${own ? t('crewdesc_' + c.id) : t('crewMissing')}</small></div></div>`;
    }
  } else if (panel === 'finale') {
    $('modalTitle').textContent = '🌟 ' + t('starLit');
    const h = Math.floor(S.playT / 3600), min = Math.floor(S.playT / 60) % 60;
    html = `<div class="starmap big">${starMap()}</div><p>${t('finaleText')}</p>
      <div class="facts">${[['⏱️', S.playT ? (h ? h + ' h ' : '') + min + ' min' : '–'], ['⚙️', S.stats.collected], ['🏗️', S.stats.built], ['🧑‍🚀', S.crew.length + '/' + CREW.length], ['📖', S.seen.length + '/' + CURIO_IDS.length], ['🐙', S.stats.bosses], ['🚑', S.rescues], ['🚀', Math.round(S.stats.dist / 1000) + ' km']].map(f => `<div><b>${f[0]}</b>${f[1]}</div>`).join('')}</div>
${isGuest() ? `<p class="center"><b>⏳ ${t('coopHostGoes')}</b></p>` : `<button class="btn big green" data-act="next">${t('goEndless')}</button><p><small>${t('goEndlessSub')}</small></p>
      <button class="btn big violet" data-act="galaxy">${t('goGalaxy')}</button><p><small>${t('goGalaxySub', { n: 25 * (S.galaxy + 1) })}</small></p>`}`;
  } else if (panel === 'done') {
    $('modalTitle').textContent = t('doneTitle');
    html = `<div class="bigico">🌀🎉</div>${S.sector < STAR_SECTOR ? `<div class="starmap big">${starMap()}</div>` : ''}<p>${t('doneText')}</p><p><b>${t('doneBonus')}</b></p>
      <p><b>${t('doneShards', { n: S.sector + 1 })}</b></p>
      <div class="row"><span class="ico">🔭</span><div class="grow"><b>${t('ahead')}</b><small>${tList('aheadList')[Math.min(S.sector - 1, 7)]}</small></div></div>
      ${isGuest() ? `<p class="center"><b>⏳ ${t('coopHostGoes')}</b></p>` : `<button class="btn big green" data-act="next">${t('nextSector', { n: S.sector + 1 })}</button>`}`;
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
    html += `<h3>${t('finds', { n: S.seen.length, m: CURIO_IDS.length })}</h3>${bar(S.seen.length, CURIO_IDS.length)}`;
    const owned = CURIO_IDS.filter(id => S.curios[id] > 0).sort((a, b) => CURIOS[b][1] - CURIOS[a][1]);
    if (!owned.length) html += `<p><small>${t('noFinds')}</small></p>`;
    for (const id of owned) {
      const r = RARITY[CURIOS[id][1]];
      html += `<div class="row" style="border-color:${CURIOS[id][1] ? r.color : ''}"><span class="ico">${CURIOS[id][0]}</span>
        <div class="grow"><b>${t('cur_' + id)} × ${S.curios[id]}${S.fresh.includes(id) ? `<span class="tag">${t('isNew')}</span>` : ''}</b>
        <small><span class="rar" style="background:${r.color}">${t('rar_' + r.id)}</span> ${t('curdesc_' + id)}</small></div>
        <div class="acts"><button class="btn" data-act="sell" data-id="${id}">${t('sell', { v: curioValue(id) })}</button></div></div>`;
    }
    html += `<p class="album">${CURIO_IDS.map(id => S.seen.includes(id) ? CURIOS[id][0] : curioFrom(id) <= depth() ? '<i>?</i>' : '<i>🔒</i>').join(' ')}</p>`;
  } else if (panel === 'upgrades') {
    $('modalTitle').textContent = '⬆️ ' + t('upgrades');
    html = `<p><b>🪙 ${S.credits}</b></p>`;
    for (const id of UP_IDS) {
      const u = UPGRADES[id], lvl = S.up[id];
      const locked = u.needs && !S[u.needs];
      const maxed = lvl >= u.max;
      const cur = { tank: maxO2(), jet: speed(), magnet: magnetR(), luck: Math.round(doubleChance() * 100), shield: lvl, drone: droneSpeed() }[id];
      const step = { tank: 6, jet: 12, magnet: 10, luck: 5, shield: 1, drone: 35 }[id];
      const desc = locked ? t(u.lockKey) : t('updesc_' + id, { v: maxed ? cur : cur + ' → ' + (cur + step) });
      html += `<div class="row"><span class="ico">${u.icon}</span>
        <div class="grow"><b>${t('up_' + id)}</b><small>${t('level', { a: lvl, b: u.max })} · ${desc}</small>${bar(lvl, u.max, 'thin')}</div>
        <div class="acts"><button class="btn green" data-act="buy" data-id="${id}" ${locked || maxed || S.credits < upCost(id) ? 'disabled' : ''}>
          ${maxed ? t('maxed') : '🪙 ' + upCost(id)}</button></div></div>`;
    }
    html += `<h3>💠 ${t('perks')} · ${S.shards}</h3><p><small>${t('perksHint')}</small></p>`;
    for (const id of PERK_IDS) {
      const lvl = S.perk[id], maxed = lvl >= PERKS[id].max;
      html += `<div class="row"><span class="ico">${PERKS[id].icon}</span><div class="grow"><b>${t('perk_' + id)}</b>
        <small>${t('level', { a: lvl, b: PERKS[id].max })} · ${t('perkdesc_' + id)}</small>${bar(lvl, PERKS[id].max, 'thin')}</div>
        <div class="acts"><button class="btn violet" data-act="perk" data-id="${id}" ${maxed || S.shards < perkCost(id) ? 'disabled' : ''}>${maxed ? t('maxed') : '💠 ' + perkCost(id)}</button></div></div>`;
    }
  } else if (panel === 'goals') {
    $('modalTitle').textContent = '🏆 ' + t('goals');
    html = `<div class="starmap">${starMap()}</div><p class="center"><small>${t(S.won > S.galaxy ? 'goalDone' : 'goalStar')}</small></p><div class="row"><span class="ico">⭐</span><div class="grow"><b>${t('rank', { n: S.level, r: rankTitle() })}</b>
      <small>${S.xp} / ${xpNeed(S.level)} XP · ${t('rankBonus', { v: 2 * (S.level - 1) })}</small>${bar(S.xp, xpNeed(S.level))}</div></div>
      <h3>${t('missions')}</h3>`;
    for (const m of S.missions) {
      html += `<div class="row"><span class="ico">${missionIcon(m)}</span><div class="grow"><b>${missionText(m)}</b>
        <small>${Math.min(m.n, Math.floor(m.p))} / ${m.n} · ${t('reward')}: 🪙 ${m.coins}</small>${bar(m.p, m.n)}</div></div>`;
    }
    html += `<h3>${t('achievements')}</h3>`;
    for (const id of ACH_IDS) {
      const a = ACH[id], tier = S.ach[id] || 0, done = tier >= a.tiers.length;
      const v = achValue(id), goal = done ? a.tiers[a.tiers.length - 1] : a.tiers[tier];
      html += `<div class="row"><span class="ico">${a.icon}</span><div class="grow">
        <b>${t('ach_' + id)} <span class="stars">${'★'.repeat(tier)}<i>${'★'.repeat(a.tiers.length - tier)}</i></span></b>
        <small>${done ? t('maxed') : t('achdesc_' + id, { n: goal }) + ' · ' + Math.floor(v * 10) / 10 + ' / ' + goal + ' · 🪙 ' + achReward(tier)}</small>
        ${bar(v, goal)}</div></div>`;
    }
  } else if (panel === 'settings') {
    $('modalTitle').textContent = '⚙️ ' + t('settings');
    html = `${langRow()}
      <div class="setrow"><span>${t('sound')}</span><span class="grp">
        <button class="btn ${!S.mute ? 'on' : ''}" data-act="mute" data-id="0">${t('on')}</button>
        <button class="btn ${S.mute ? 'on' : ''}" data-act="mute" data-id="1">${t('off')}</button></span></div>
      <div class="setrow"><span>${t('shake')}</span><span class="grp">
        <button class="btn ${S.shake === 0 ? 'on' : ''}" data-act="shake" data-id="0">${t('off')}</button>
        <button class="btn ${S.shake === 0.5 ? 'on' : ''}" data-act="shake" data-id="0.5">${t('little')}</button>
        <button class="btn ${S.shake === 1 ? 'on' : ''}" data-act="shake" data-id="1">${t('normal')}</button></span></div>
      <div class="setrow"><span>${t('reduceFlash')}</span><span class="grp">
        <button class="btn ${S.reduceFlash ? 'on' : ''}" data-act="flash" data-id="1">${t('on')}</button>
        <button class="btn ${!S.reduceFlash ? 'on' : ''}" data-act="flash" data-id="0">${t('off')}</button></span></div>
      <div class="setrow"><span>${t('view')}</span><span class="grp">${VIEWS.map(v =>
        `<button class="btn ${S.view === v ? 'on' : ''}" data-act="view" data-id="${v}">${t('view_' + v)}</button>`).join('')}</span></div>
      <div class="setrow"><span>${t('coopTitle')}</span><button class="btn violet" data-act="coop">👥 ${t(net.on ? 'on' : 'coopOpen')}</button></div>
      <div class="setrow"><span>${isGuest() ? t('coopOnGuest') : '💾 ' + (Saves.cur ? esc(saveName(Saves.cur)) : t('saves'))}</span><button class="btn" data-act="home">${t('toTitle')}</button></div>
      ${Cloud.on ? `<div class="setrow"><span>☁️ ${cloudLine()}</span>${Cloud.live ? '' : `<button class="btn green" data-act="sync">${t('cloudAgain')}</button>`}</div>` : ''}`;
  }
  body.innerHTML = html;
}

function recycle(n, value) {
  addCoins(value);
  missionEvent('recycle', n);
  missionEvent('coins', value);
  beep(880, 0.06, 'square', 0.04); beep(1320, 0.08, 'square', 0.03, 0, 0.05);
}

// everything that is bought or sold; the guest's wishes arrive here too
const SHOP = ['rec1', 'recAll', 'sell', 'decor', 'perk', 'buy'];
function doShop(act, id, remote) {
  if (act === 'rec1' && own(MATS, id) && S.mats[id] > 0) { S.mats[id]--; recycle(1, matValue(id)); }
  if (act === 'recAll' && own(MATS, id) && S.mats[id] > 0) { const n = S.mats[id]; S.mats[id] = 0; recycle(n, matValue(id) * n); }
  if (act === 'sell' && own(CURIOS, id) && S.curios[id] > 0) { S.curios[id]--; recycle(1, curioValue(id)); }
  if (act === 'decor') {
    const d = DECOR.find(q => q.id === id);
    if (d && !S.decor.includes(id) && S.credits >= d.cost) {
      S.credits -= d.cost; S.decor.push(id);
      jingle([523, 659, 784, 1047]);
      banner(d.icon, t('dec_' + id), t('decBuilt'), '#ffd84d');
      checkAch(); save();
      if (remote) return 'closed';
      closePanel();
      if (mode === 'play' && Math.hypot(player.x, player.y) < bubbleR()) buildShow = showDur = 3.4;   // go and look at it
      return 'closed';
    }
  }
  if (act === 'perk' && own(PERKS, id) && S.perk[id] < PERKS[id].max && S.shards >= perkCost(id)) {
    S.shards -= perkCost(id); S.perk[id]++;
    jingle([660, 990, 1320]);
  }
  if (act === 'buy' && own(UPGRADES, id) && !(UPGRADES[id].needs && !S[UPGRADES[id].needs]) && S.credits >= upCost(id) && S.up[id] < UPGRADES[id].max) {
    S.credits -= upCost(id); S.up[id]++;
    if (id === 'tank') player.o2 = Math.min(maxO2(), player.o2 + 6);
    if (id === 'shield') player.shield = S.up.shield;
    jingle([600, 900]);
    missionEvent('upgrade', 1);
  }
  if (remote) { checkAch(); save(); }
}
function shareRoom(btn) {
  const url = location.origin + location.pathname + '#koop=' + net.code;
  const copied = () => { btn.textContent = '✔️ ' + t('coopCopied'); };
  if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ title: t('title'), text: t('coopInvite', { c: net.code }), url }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(url).then(copied, () => window.prompt(t('coopShare'), url));
  else window.prompt(t('coopShare'), url);
}
$('modalBody').addEventListener('change', e => { if (e.target.id === 'myName') { Saves.me = e.target.value; e.target.value = Saves.me; } });
$('modalBody').addEventListener('submit', e => { e.preventDefault(); const f = $('joinCode'); if (f) { net.invite = ''; joinRoom(f.value); } });
$('coop').addEventListener('click', () => openPanel('coop'));

$('modalBody').addEventListener('click', e => {
  const btn = e.target.closest('button[data-act]');
  if (!btn || btn.disabled) return;
  const act = btn.dataset.act, id = btn.dataset.id;
  const startPlay = () => {
    panel = null; paused = false; mode = 'play';
    $('modal').hidden = true; $('hud').hidden = false;
  };
  // everything that wants to be seen before the game goes on
  const proceed = () => {
    if (offline) { openPanel('welcome'); return; }
    if (S.stats.collected > 0 && S.day !== today()) { openPanel('daily'); return; }
    if (S.modules.length >= MODULES.length) { mode = 'done'; $('hud').hidden = false; openPanel(donePanel()); return; }
    startPlay();
    if (!S.modules.length && !S.stats.collected) toast(t('toastStart'), 4500);
  };
  if (act === 'coop') { openPanel('coop'); return; }
  if (act === 'room') { openRoom(); return; }
  if (act === 'meet') { meetPartner(); return; }
  if (act === 'duonew') { newSave(true); return; }
  if (act === 'savenew') { newSave(false); return; }
  if (act === 'saves') { openPanel('saves'); return; }
  if (act === 'home') { save(); Cloud.push(); if (net.role) leaveCoop(); showTitle('title'); return; }
  if (act === 'pick') { pickSave(id); return; }
  if (act === 'rename') {
    const r = Saves.get(id), name = r && window.prompt(t('saveRename'), saveName(r));
    if (name !== null && r) { Saves.rename(id, name); Cloud.touch(); renderPanel(); }
    return;
  }
  if (act === 'delsave') {
    const r = Saves.get(id);
    if (!r || !window.confirm(t(r.duo ? 'saveDelDuo' : 'saveDel', { n: saveName(r) }))) return;
    const mine = id === Saves.active;
    if (mine && net.role) leaveCoop();
    Saves.remove(id); Cloud.touch();
    if (mine) { S = loadState(); showTitle('saves'); } else renderPanel();
    return;
  }
  if (act === 'cloud') { Cloud.prepare().catch(() => {}); openPanel('cloud'); return; }
  if (act === 'sync') { Cloud.sync().catch(() => {}); return; }
  if (act === 'cloudoff') { Cloud.off(); return; }
  if (act === 'clouddel') { if (window.confirm(t('cloudDelAsk'))) Cloud.erase().catch(() => {}); return; }
  if (act === 'leave') { leaveCoop(); return; }
  if (act === 'share') { shareRoom(btn); return; }
  if (isGuest() && ['next', 'galaxy'].includes(act)) return;
  if (act === 'start') {
    if (duo() && !net.on) { openPanel('coop'); if (duo().bound && net.state !== 'waiting' && net.state !== 'linked') meetPartner(); return; }
    // with the backup on, first look whether another device has played on
    if (Cloud.on && !Cloud.live && !net.role && !syncAsked) {
      syncAsked = syncWait = true;
      const go = () => { if (syncWait) { syncWait = false; if (panel === 'title') $('modalBody').querySelector('[data-act=start]').click(); } };
      Cloud.sync().then(go, go);
      renderPanel();
      return;
    }
    syncWait = false;
    S.started = true;
    ensureMissions();
    save();
    jingle([520, 780]);
    proceed();
    return;
  }
  if (act === 'claim') {
    for (const k in offline) S.mats[k] += offline[k];
    offline = null;
    save();
    jingle([659, 880]);
    proceed();
    return;
  }
  if (act === 'daily') {
    const n = S.dayN % 7;
    S.day = today(); S.dayN++;
    addCoins(dailyCoins(n));
    if (n === 6) gainCurio(rollCurio(1, 3), player.x, player.y);
    else banner('🎁', t('dailyTitle'), '+' + dailyCoins(n) + ' 🪙');
    jingle([523, 659, 784, 1047]);
    save();
    proceed();
    return;
  }
  if (act === 'next') {
    S.shards += S.sector + 1;
    S.sector++; S.modules = []; S.pad = {};
    if (S.perk.start) { S.mats.scrap += Math.round(20 * S.perk.start * costMult()); S.mats.ore += Math.round(8 * S.perk.start * costMult()); }
    genWorld();
    ensureMissions();
    save();
    startPlay();
    banner('🌀', t('sector', { n: S.sector }), sectorName(), '#ff8ad1');
    return;
  }
  if (act === 'galaxy') {
    // a fresh start that keeps everything collected; upgrades and coins begin again
    S.galaxy++; S.sector = 1; S.bossSector = 0; S.modules = []; S.pad = {};
    S.credits = 0; S.mats = freshState().mats; S.up = freshState().up;
    S.shieldUnlocked = S.droneUnlocked = false;
    S.missions = []; SHOW.S = null;
    genWorld(); ensureMissions(); save(); startPlay();
    banner('🌌', t('galaxy', { n: S.galaxy + 1 }), t('galaxySub'), '#c98bff');
    return;
  }
  if (act === 'lang') { S.lang = id; applyLang(); if (isGuest()) send('lang', id); }
  if (act === 'mute') { S.mute = id === '1'; if (!S.mute) beep(660, 0.1); }
  if (act === 'shake') { S.shake = parseFloat(id); trauma = 0.5; }
  if (act === 'flash') S.reduceFlash = id === '1';
  if (act === 'view') setView(id);
  if (SHOP.includes(act)) {
    if (isGuest()) { send('act', act, id); beep(660, 0.08, 'triangle', 0.05); if (act === 'decor') closePanel(); return; }
    if (doShop(act, id) === 'closed') return;
  }
  checkAch();
  save();
  renderPanel();
});

$('modalClose').addEventListener('click', closePanel);
$('modal').addEventListener('click', e => { if (e.target === $('modal')) closePanel(); });
$('btnStorage').addEventListener('click', () => openPanel('storage'));
$('btnUpgrades').addEventListener('click', () => openPanel('upgrades'));
$('btnStation').addEventListener('click', () => openPanel('station'));
$('btnGoals').addEventListener('click', () => openPanel('goals'));
$('missions').addEventListener('click', () => openPanel('goals'));
$('btnView').addEventListener('click', e => { setView(VIEWS[(VIEWS.indexOf(S.view) + 1) % 3]); e.currentTarget.blur(); });
$('btnSettings').addEventListener('click', () => openPanel('settings'));

// ---------------------------------------------------------------- input
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Escape') closePanel();
  if (mode === 'play' && !paused) {
    if (e.code === 'KeyE' || e.code === 'KeyI') openPanel('storage');
    if (e.code === 'KeyU') openPanel('upgrades');
    if (e.code === 'KeyG') openPanel('goals');
    if (e.code === 'KeyB') openPanel('station');
    if (e.code === 'KeyV' && !e.repeat) setView(VIEWS[(VIEWS.indexOf(S.view) + 1) % 3]);
  }
  if (mode === 'cut' && cutT > 0.8 && (e.code === 'Space' || e.code === 'Enter')) endCutscene();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; joy = null; });

canvas.addEventListener('pointerdown', e => {
  if (mode === 'cut') { if (cutT > 0.8) endCutscene(); return; }
  if (mode !== 'play' || paused) return;
  if (isEgo()) {
    if (document.pointerLockElement === canvas) return;
    if (joy && e.pointerType === 'touch') { look2 = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }   // second finger looks around
    if (e.pointerType === 'mouse' && canvas.requestPointerLock) {
      try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (err) { /* the drag stick still works */ }
    }
  }
  joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
});
canvas.addEventListener('pointermove', e => {
  if (document.pointerLockElement === canvas) return;
  if (look2 && e.pointerId === look2.id) { turnHead((e.clientX - look2.x) * 0.007, (look2.y - e.clientY) * 0.005); look2.x = e.clientX; look2.y = e.clientY; }
  if (joy && e.pointerId === joy.id) { joy.x = e.clientX; joy.y = e.clientY; }
});
const endJoy = e => { if (look2 && e.pointerId === look2.id) look2 = null; if (joy && e.pointerId === joy.id) joy = null; };
canvas.addEventListener('pointerup', endJoy);
canvas.addEventListener('pointercancel', endJoy);
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === canvas) joy = null; });
document.addEventListener('mousemove', e => { if (document.pointerLockElement === canvas && isEgo() && !paused) turnHead(e.movementX * 0.0024, -e.movementY * 0.002); });
canvas.addEventListener('contextmenu', e => e.preventDefault());

const JOY_R = 56;
function turnHead(dx, dy) {
  look.yaw += dx;
  look.pitch = clamp(look.pitch + dy, -1.1, 1.1);
}
// First person: up and down (or the stick) fly along the line of sight, left and right turn.
// With a captured mouse the mouse turns and A/D step sideways, as in other first-person games.
function egoInput(dt) {
  const v = inputVector(), locked = document.pointerLockElement === canvas;
  let side = 0, turn = v.x;
  if (locked) {
    side = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    turn = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
  } else if (Math.abs(v.y) > 0.3 && !look2) look.pitch += (PITCH0 - look.pitch) * Math.min(1, dt * 1.5);
  look.yaw += Math.sign(turn) * Math.pow(Math.abs(turn), 1.5) * 2.5 * dt;
  let fwd = -v.y;
  if (joy && Math.abs(fwd) < 0.22) fwd = 0;               // a sideways thumb only turns
  if (fwd < 0) fwd *= 0.7;
  const c = Math.cos(look.yaw), n = Math.sin(look.yaw), m = Math.max(1, Math.hypot(fwd, side));
  return { x: (c * fwd - n * side) / m, y: (n * fwd + c * side) / m };
}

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
function addText(x, y, text, color = '#fff', size = 17) {
  fx.push({ type: 'text', x: x + rand(-10, 10), y, dx: rand(-18, 18), text, color, size, t: 0, life: 1.1 });
}

function gainCurio(id, x, y) {
  const tier = CURIOS[id][1], r = RARITY[tier];
  const isNew = !S.seen.includes(id);
  S.curios[id] = (S.curios[id] || 0) + 1;
  if (isNew) S.seen.push(id);
  if (!S.fresh.includes(id)) S.fresh.push(id);
  addXp(r.xp + (isNew ? 10 : 0));
  banner(CURIOS[id][0], t('cur_' + id), t('rar_' + r.id) + (isNew ? ' · ' + t('isNew') : ''), r.color);
  feedback(tier >= 3 ? 'large' : 'medium', x, y, r.color, { flash: tier >= 2 ? '255,240,180' : null, noStop: tier < 3 });
  jingle(tier >= 3 ? [523, 659, 784, 1047, 1319] : tier >= 2 ? [659, 880, 1175] : [700, 1050]);
  return CURIOS[id][0];
}

function collect(it, byDrone, byMate) {                  // byMate: the one of the others who did it
  let icon;
  if (it.kind === 'mat') {
    const m = MATS[it.id];
    icon = m.icon;
    const dc = doubleChance();
    let n = byDrone ? 1 : 1 + Math.floor(dc) + (Math.random() < dc % 1 ? 1 : 0);
    if (event && event.type === 'rush') n *= 2;
    const double = n > 1;
    S.mats[it.id] += n;
    S.stats.collected += n;
    missionEvent('collect', n, it.id);
    if (it.zone) missionEvent('zone', n);
    if (byDrone) {
      addXp(m.xp);
    } else if (byMate) {
      const c = ++byMate.combo, bonus = c % 10 === 0 ? Math.min(20, 4 + c / 5) : 0;
      byMate.comboT = 2.6;
      if (c > S.stats.combo) S.stats.combo = c;
      missionEvent('combo', c);
      addXp(m.xp * n + Math.min(3, Math.floor(c / 10)));
      addCoins(bonus);
      sendTo(byMate, 'got', it.id, n, it.x, it.y, c, bonus);
    } else {
      combo++; comboT = 2.6;
      if (combo > S.stats.combo) S.stats.combo = combo;
      missionEvent('combo', combo);
      addXp(m.xp * n + Math.min(3, Math.floor(combo / 10)));
      addText(it.x, it.y - 18, '+' + n + ' ' + m.icon, double ? '#8de38a' : '#fff', double ? 21 : 17);
      feedback('small', it.x, it.y, m.glow);
      player.pop = 1;
      beep(480 + MAT_IDS.indexOf(it.id) * 60 + Math.min(combo, 24) * 28, 0.07, 'triangle', 0.05, 160);
      if (combo % 10 === 0) {
        const bonus = Math.min(20, 4 + combo / 5);      // capped, so long chains cannot flood the economy
        addCoins(bonus);
        addText(player.x, player.y - 46, t('comboBonus', { n: combo }) + ' +' + bonus + ' 🪙', '#ffb86b', 20);
        feedback('medium', player.x, player.y, '#ffb86b', { noStop: true, noShake: true });
        jingle([880, 1175], 'square', 0.03);
      }
    }
  } else {
    const id = rollCurio(Math.hypot(it.x, it.y) / worldR());
    icon = gainCurio(id, it.x, it.y);
    if (byMate) sendTo(byMate, 'cur', id, it.x, it.y);
    S.stats.gifts++;
    missionEvent('gift', 1);
  }
  // the find is beamed straight into the station storage
  fx.push({ type: 'beam', sx: it.x, sy: it.y, tx: 0, ty: 0, icon, t: 0, life: 0.55 });
}

function hit(dmg, sx, sy) {
  if (player.inv > 0) return;
  player.inv = 1.3;
  const a = Math.atan2(player.y - sy, player.x - sx);
  player.vx = Math.cos(a) * 340; player.vy = Math.sin(a) * 340;
  combo = 0;
  if (player.shield > 0) {
    player.shield--;
    feedback('medium', player.x, player.y, '#9db4ff');
    toast(t('toastShield'), 1600);
    beep(900, 0.15, 'sine', 0.06, -300);
  } else {
    player.o2 -= dmg;
    feedback('medium', player.x, player.y, '#ff6b6b', { flash: '255,70,70' });
    addText(player.x, player.y - 26, '−' + dmg + ' s O₂', '#ff6b6b', 20);
    beep(160, 0.2, 'sawtooth', 0.07, -80);
  }
}

function buildModule(m, pos) {
  S.modules.push(m.id);
  S.pad = {};
  if (m.id === 'shield') S.shieldUnlocked = true;
  if (m.id === 'drone') S.droneUnlocked = true;
  S.stats.built++;
  feedback('large', pos.x, pos.y, m.color, { flash: '255,255,255' });
  jingle([392, 523, 659, 784, 1047, 1319], 'triangle', 0.07);
  const star = m.id === 'gate' && starTime();
  buildShow = showDur = star ? 9 : 3.4; buildPos = pos;                       // camera pulls back, fireworks over the station
  missionEvent('build', 1);
  addXp(15 * S.modules.length * S.sector);
  save();
  if (m.id === 'gate') {
    if (mode === 'cut') endCutscene();                   // the partner finished it during the film
    mode = 'done';
    doneT = star ? 9.5 : 3.2;
    if (star) {
      S.won = S.galaxy + 1; S.shards += 10;
      banners = []; $('hud').hidden = true;                // a free stage for the big moment
      jingle([262, 330, 392, 523, 659, 784, 1047, 1319, 1568, 2093], 'triangle', 0.08);
      save();
    }
  } else {
    banner(m.icon, t('mod_' + m.id), t('built_' + m.id), m.color);
  }
}

function updatePad(dt) {
  const n = nextModule();
  if (!n) return;
  const { m, pos } = n;
  const builders = people().filter(q => dist(q.x, q.y, pos.x, pos.y) <= 40);
  if (!builders.length) { padTimer = 0; return; }
  const mine = builders.includes(player);
  padTimer -= dt;
  if (padTimer > 0) return;
  const cost = modCost(m);
  let total = 0;
  for (const id in cost) total += cost[id];
  padTimer = clamp(4.5 / total, 0.018, 0.07);     // big modules pour in faster, never a long wait
  const pour = Math.ceil(total / 150);            // late modules need thousands of parts
  let moved = false;
  const missing = [];
  for (const id in cost) {
    const need = cost[id] - (S.pad[id] || 0);
    if (need <= 0) continue;
    if (S.mats[id] > 0) {
      if (!moved) {
        const q = Math.min(pour, need, S.mats[id]);
        S.mats[id] -= q; S.pad[id] = (S.pad[id] || 0) + q; moved = true;
        fx.push({ type: 'beam', sx: 0, sy: 0, tx: pos.x, ty: pos.y, icon: MATS[id].icon, t: 0, life: 0.22 });
        beep(400 + (S.pad[id] / cost[id]) * 500, 0.04, 'square', 0.03);
        // building: the astronaut turns to the site and hammers, sparks fly
        if (mine && player.buildT <= 0) beep(180, 0.08, 'triangle', 0.05);
        if (mine) player.buildT = 0.45;
        const bd = dist(player.x, player.y, pos.x, pos.y);
        if (mine && !isEgo() && bd > 6 && Math.hypot(player.vx, player.vy) < 40) player.ang = Math.atan2(pos.y - player.y, pos.x - player.x);
        if (Math.random() < 0.6) {
          if (parts.length > 320) parts.shift();
          parts.push({ x: pos.x + rand(-22, 22), y: pos.y + rand(-22, 22), vx: rand(-70, 70), vy: rand(-70, 70), t: 0, life: 0.4, size: rand(2, 4.5), color: Math.random() < 0.5 ? '#ffe27a' : '#ffffff' });
        }
      }
    } else {
      missing.push(need + ' ' + MATS[id].icon);
    }
  }
  if (mine && !moved && missing.length && time - missingToastAt > 4) {
    missingToastAt = time;
    toast(t('toastMissing', { n: missing.join('  ') }), 2200);
  }
  let complete = true;
  for (const id in cost) if ((S.pad[id] || 0) < cost[id]) complete = false;
  if (complete) buildModule(m, pos);
}

function update(dt) {
  const inp = isEgo() ? egoInput(dt) : inputVector();
  const sp = speed();
  const moving = Math.hypot(inp.x, inp.y) > 0.1;

  // inside the station the astronaut walks; the change is a blend, nothing stops
  const walkNow = inStation(player.x, player.y);
  if (walkNow !== player.walk) {
    player.walk = walkNow;
    beep(walkNow ? 240 : 420, 0.22, 'sine', 0.035, walkNow ? 180 : -180);
  }
  player.walkK = clamp(player.walkK + (walkNow ? 1 : -1) * dt * 5, 0, 1);
  const wk = player.walkK;
  player.thrust = moving && wk < 0.5;

  // light gliding outside: quick response while steering, slow drift after letting go. On foot: direct.
  const k = lerp(moving ? 5.5 : 1.5, 16, wk);
  const f = 1 - Math.exp(-k * dt);
  const sv = sp * lerp(1, Math.min(1, 210 / sp), wk);
  player.vx += (inp.x * sv - player.vx) * f;
  player.vy += (inp.y * sv - player.vy) * f;
  const px0 = player.x, py0 = player.y;
  let mx = player.vx * dt, my = player.vy * dt;
  player.x += mx; player.y += my;
  collideStation(px0, py0, dt, moving);
  const moved = Math.hypot(player.x - px0, player.y - py0);
  player.walkT += moved * wk;
  S.stats.dist += moved;
  S.playT += dt;
  if (isEgo()) player.ang = look.yaw;
  else if (Math.hypot(player.vx, player.vy) > 12) {
    const target = Math.atan2(player.vy, player.vx);
    let d = target - player.ang;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    player.ang += d * Math.min(1, dt * 10);
  }
  player.inv = Math.max(0, player.inv - dt);
  player.buildT = Math.max(0, player.buildT - dt);
  player.pop = Math.max(0, player.pop - dt / 0.18);

  if (player.thrust) {
    trailTimer -= dt;
    if (trailTimer <= 0) {
      trailTimer = 0.035;
      if (parts.length > 320) parts.shift();
      const bx = player.x - Math.cos(player.ang) * 20, by = player.y - Math.sin(player.ang) * 20;
      parts.push({ x: bx, y: by, vx: -player.vx * 0.25 + rand(-20, 20), vy: -player.vy * 0.25 + rand(-20, 20), t: 0, life: 0.4, size: rand(2.5, 5), color: '#ffd27a' });
    }
  }

  // sector border
  const pd = Math.hypot(player.x, player.y), wr = worldR();
  if (pd > wr) {
    player.x *= wr / pd; player.y *= wr / pd;
    player.vx *= 0.5; player.vy *= 0.5;
    if (time - edgeToastAt > 5) { edgeToastAt = time; toast(t('toastEdge')); }
  }
  missionEvent('far', pd);

  // oxygen
  const inBubble = pd < bubbleR();
  inZone = false;
  for (const z of zones) if (dist(player.x, player.y, z.x, z.y) < z.r) inZone = true;
  if (inBubble) {
    player.o2 = Math.min(maxO2(), player.o2 + maxO2() * 1.5 * dt);
    player.shield = S.up.shield;
  } else {
    player.o2 -= dt * (inZone ? 2.5 : 1);
    if (!hintO2Shown && S.rescues === 0 && S.stats.collected < 3) { hintO2Shown = true; toast(t('toastO2'), 4200); }
  }
  if (inZone && time - zoneToastAt > 12) { zoneToastAt = time; toast(t('toastZone')); beep(300, 0.2, 'sawtooth', 0.04); }

  const travel = Math.max(0, pd - bubbleR()) / sp;
  warn = !inBubble && player.o2 < travel * 1.3 + 1.5;
  if (warn) {
    warnTimer -= dt;
    if (warnTimer <= 0) { warnTimer = 0.8; beep(880, 0.09, 'square', 0.05); }
  } else warnTimer = 0;

  if (player.o2 <= 0) { startCutscene(); return; }

  if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }

  shareAir(dt, inBubble);
  worldStep(dt, inBubble, sp);
  if (mode !== 'play') return;

  updateFx(dt);
  // after a build the camera shows the whole station for a moment
  const bs = showK();
  cam.x += (player.x * (1 - bs) - cam.x) * Math.min(1, dt * 8);
  cam.y += (player.y * (1 - bs) - cam.y) * Math.min(1, dt * 8);

  saveTimer += dt;
  if (saveTimer > 5) { saveTimer = 0; save(); }
}

// astronauts side by side share their air: the fuller tank helps the emptier one
function shareAir(dt, inBubble) {
  sharing = null;
  if (inBubble || !net.on) return;
  let mate = null, near = 80;
  for (const m of crewed()) { const r = dist(player.x, player.y, m.x, m.y); if (!m.away && r <= near && !inStation(m.x, m.y)) { near = r; mate = m; } }
  if (!mate) return;
  const d = mate.o2 - player.o2 / maxO2();
  hint('share');
  if (Math.abs(d) < 0.03) return;
  sharing = mate;
  player.o2 = clamp(player.o2 + clamp(d * maxO2(), -5, 5) * dt, 0.5, maxO2());
}

// one step of everything around the astronaut
function worldStep(dt, inBubble, sp) {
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
    if (d < 22) { items.splice(i, 1); if (isGuest()) { send('take', it.i); player.pop = 1; } else collect(it, false); }
  }

  // asteroids
  const br = bubbleR(), wr = worldR();
  for (const r of rocks) {
    if (r.dead > 0) { r.dead -= dt; continue; }
    if (r.lair) {
      r.a += dt * 0.12; r.rot += r.vr * dt;
      const hx = boss ? boss.hx : r.hx, hy = boss ? boss.hy : r.hy;
      r.hx = hx; r.hy = hy;
      r.x = hx + Math.cos(r.a) * r.d; r.y = hy + Math.sin(r.a) * r.d;
      if (dist(r.x, r.y, player.x, player.y) < r.r + 13) hit(4, r.x, r.y);
      continue;
    }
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

  if (isGuest()) { guestWorld(dt, inBubble); return; }
  updateFoes(dt);
  updateExtras(dt, inBubble);
  updateTurret(dt);
  updateDrone(dt);
  updatePad(dt);

  // respawn things away from the player
  respawnTimer -= dt;
  if (respawnTimer <= 0) {
    respawnTimer = 3.5;
    const count = {}; let zoneCount = 0, curioCount = 0;
    for (const it of items) {
      if (it.kind === 'curio') curioCount++;
      else if (it.extra) continue;
      else if (it.zone) zoneCount++;
      else count[it.id] = (count[it.id] || 0) + 1;
    }
    for (const id of MAT_IDS) {
      if ((count[id] || 0) <= (MATS[id].clusters - 1) * MATS[id].size) spawnCluster(id, true);
    }
    if (zoneCount - holes.length * 9 <= (zones.length - 1) * 4) {
      const z = pick(zones);
      if (nobodyNear(z.x, z.y, z.r + 400)) spawnZoneCluster(z);
    }
    if (curioCount < CURIO_TARGET && time > curioAt) { curioAt = time + 18; spawnCurio(true); }
  }

  if (refillTimer > 0) { refillTimer -= dt; if (refillTimer <= 0) ensureMissions(); }
  achTimer -= dt;
  if (achTimer <= 0) { achTimer = 0.5; checkAch(); }
}

// the last module is up: let the party run, then open the summary
function updateDone(dt) {
  updateFx(dt);
  const bs = showK();
  player.vx = player.vy = 0; player.thrust = false; player.buildT = 0;
  cam.x += (player.x * (1 - bs) - cam.x) * Math.min(1, dt * 8);
  cam.y += (player.y * (1 - bs) - cam.y) * Math.min(1, dt * 8);
  if (doneT > 0) { doneT -= dt; if (doneT <= 0) openPanel(donePanel()); }
}
const donePanel = () => (S.sector === STAR_SECTOR && S.won > S.galaxy ? 'finale' : 'done');

const showK = () => (buildShow > 0 ? Math.min(1, buildShow / 0.7, (showDur - buildShow) / 0.35) : 0);

function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    fx[i].t += dt;
    if (fx[i].t >= fx[i].life) fx.splice(i, 1);
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.t += dt;
    if (p.t >= p.life) { parts.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    const drag = Math.exp(-(p.fw ? 1.6 : 3) * dt);
    p.vx *= drag; p.vy *= drag;
    if (p.fw) { p.h += p.vh * dt; p.vh = p.vh * drag - 70 * dt; }
  }
  if (buildShow > 0) {
    buildShow -= dt; fireT -= dt;
    if (fireT <= 0 && buildShow > 0.5) { fireT = 0.24; firework(); }
  }
}

function firework() {
  const a = rand(0, TAU), d = rand(60, bubbleR()), x = Math.cos(a) * d, y = Math.sin(a) * d, h = rand(90, 170);
  const color = pick(['#ffd84d', '#ff8ad1', '#6fd8ff', '#8de38a', '#ffffff', '#ff9d7a', '#c98bff']);
  for (let i = 0; i < 26; i++) {
    if (parts.length > 320) parts.shift();
    const u = rand(-1, 1), b = rand(0, TAU), q = Math.sqrt(1 - u * u), v = rand(110, 165);
    parts.push({ x, y, h, fw: true, vx: Math.cos(b) * q * v, vy: Math.sin(b) * q * v, vh: u * v, t: 0, life: rand(0.8, 1.3), size: rand(4, 7), color });
  }
  beep(rand(500, 900), 0.18, 'sine', 0.035, -250);
}

// first meeting with a new thing: explain it once
function hint(key) {
  if (S.hints[key]) return;
  S.hints[key] = 1;
  toast(t('hint_' + key), 5200);
}

function crewCap() {
  const n = S.modules.length;
  return Math.min(CREW.length, S.sector - (n >= 2 ? 0 : 1));       // one rescue per sector, all the way to the star
}

function updateExtras(dt, inBubble) {
  // ---- lost astronauts
  if (!sos && S.crew.length < crewCap()) {
    const p = randomPoint(620, 1000 + 120 * S.sector);
    sos = { crew: CREW.find(c => !S.crew.includes(c.id)), x: p.x, y: p.y, follow: false };
    banner('🆘', t('sosTitle'), t('sosText'), '#ff8f8f');
    beep(700, 0.2, 'sine', 0.05); beep(700, 0.2, 'sine', 0.05, 0, 0.3); beep(700, 0.2, 'sine', 0.05, 0, 0.6);
  }
  if (sos) {
    const guide = sos.who === 'me' ? player : mateOf(sos.who);
    if (sos.follow && !people().includes(guide)) sos.follow = false;       // their guide fainted or is away
    const g = sos.follow ? guide : nearest(sos.x, sos.y) || NOBODY;
    const d = dist(sos.x, sos.y, g.x, g.y);
    if (!sos.follow && d < 60) {
      sos.follow = true; sos.who = g === player ? 'me' : g.slot;
      send('say', 'sosFound', sos.crew.id);
      toast(t('sosFound', { n: t('crew_' + sos.crew.id) }), 3200);
      jingle([523, 784]);
      feedback('medium', sos.x, sos.y, sos.crew.color, { noStop: true, noShake: true });
    }
    if (sos.follow) {
      if (d > 46) { const f = Math.min(1, dt * 4.5) * (d - 46) / d; sos.x += (g.x - sos.x) * f; sos.y += (g.y - sos.y) * f; }
      if (inStation(g.x, g.y)) {
        S.crew.push(sos.crew.id);
        banner(sos.crew.icon, t('crewJoined', { n: t('crew_' + sos.crew.id) }), t('crewdesc_' + sos.crew.id), sos.crew.color);
        feedback('large', g.x, g.y, sos.crew.color, { noStop: true, noShake: true });
        jingle([523, 659, 784, 1047]);
        addXp(40 * S.sector);
        sos = null;
        save();
      }
    }
  }

  // ---- wrecks: stay close for a moment to salvage them
  for (const w of wrecks) {
    if (w.wait > 0) { w.wait -= dt; if (w.wait <= 0) placeWreck(w); continue; }
    const hands = people().filter(q => dist(w.x, w.y, q.x, q.y) < 85), mine = hands.includes(player);
    if (hands.length) {
      if (mine) hint('wreck');
      const before = w.prog;
      w.prog += dt / 1.8 * hands.length;                 // four hands are twice as fast
      if (mine && Math.floor(before * 7) !== Math.floor(w.prog * 7)) beep(260 + w.prog * 300, 0.06, 'square', 0.03);
      if (w.prog >= 1) {
        const far = Math.hypot(w.x, w.y) / worldR();
        const kind = far > 0.6 ? 'crystal' : far > 0.4 ? 'ice' : 'ore';
        for (let i = 0; i < 9; i++) {
          const a = rand(0, TAU), d = rand(20, 70);
          items.push({ kind: 'mat', extra: true, id: i < 4 ? kind : i < 7 ? 'ore' : 'scrap', x: w.x + Math.cos(a) * d, y: w.y + Math.sin(a) * d, bob: rand(0, TAU) });
        }
        if (Math.random() < 0.35) items.push({ kind: 'curio', x: w.x, y: w.y, bob: 0 });
        S.stats.wrecks++;
        missionEvent('wreck', 1);
        addXp(15 * S.sector);
        feedback('medium', w.x, w.y, '#ffd27a', { noStop: true });
        jingle([440, 660, 880]);
        w.wait = 70;
      }
    } else w.prog = Math.max(0, w.prog - dt * 0.5);
  }

  updateHazards(dt, inBubble);
  updateBoss(dt);
  updateEvents(dt);
  updateSky(dt);
}

// what every player works out for their own astronaut
function updateHazards(dt, inBubble) {
  // ---- wormholes
  wormCd -= dt;
  for (let i = 0; i < worms.length; i++) {
    const q = worms[i], d = dist(q.x, q.y, player.x, player.y);
    if (d < 200) hint('worm');
    if (d < 34 && wormCd <= 0) {
      const o = worms[i ^ 1];
      wormCd = 3;
      if (sos && sos.follow && sos.who === 'me' && !isGuest()) { sos.x = o.x; sos.y = o.y; }
      player.x = o.x; player.y = o.y; cam.x = o.x; cam.y = o.y;
      feedback('medium', o.x, o.y, '#b98bff', { flash: '190,140,255', noStop: true });
      beep(200, 0.5, 'sine', 0.06, 900);
      break;
    }
  }

  // ---- black holes pull, but crystals circle around them
  for (const h of holes) {
    const d = dist(h.x, h.y, player.x, player.y);
    if (d > 330) continue;
    hint('hole');
    const pull = 260 * Math.pow(1 - d / 330, 1.3) + 40, a = Math.atan2(h.y - player.y, h.x - player.x);
    player.vx += Math.cos(a) * pull * dt * 4; player.vy += Math.sin(a) * pull * dt * 4;
    if (d < 34) {
      player.inv = 0;
      hit(6, h.x, h.y);
      player.vx *= 2; player.vy *= 2;
      player.x = h.x - Math.cos(a) * 60; player.y = h.y - Math.sin(a) * 60;
    }
  }

  // ---- air blossoms and star streams
  for (const a of airs) {
    if (a.wait > 0) { if (isGuest()) continue; a.wait -= dt; if (a.wait <= 0) placeAir(a); continue; }
    const d = dist(a.x, a.y, player.x, player.y);
    if (d < 420) hint('air');
    if (d < 58) {
      const n = Math.round(6 + maxO2() * 0.2);
      player.o2 = Math.min(maxO2(), player.o2 + n);
      a.wait = 45;
      if (isGuest()) send('air', airs.indexOf(a));
      addText(a.x, a.y - 20, '+' + n + ' s O₂', '#8df3e0', 22);
      feedback('medium', a.x, a.y, '#8df3e0', { noStop: true, noShake: true });
      beep(420, 0.35, 'sine', 0.07, 420);
    }
  }
  for (const q of streams) {
    const dx = player.x - q.x, dy = player.y - q.y, c = Math.cos(q.ang), n = Math.sin(q.ang);
    if (Math.abs(dx * c + dy * n) < q.len / 2 && Math.abs(dy * c - dx * n) < q.w) {
      hint('stream');
      if (!inBubble) { player.x += c * 240 * dt; player.y += n * 240 * dt; }
    }
  }

}

// ---- events: something happens every few minutes
function updateEvents(dt) {
  const q = pick(people().length ? people() : [{ x: 0, y: 0, vx: 0, vy: 0 }]);
  if (event) {
    event.t -= dt; event.tick -= dt;
    if (event.type === 'stars' && event.tick <= 0) {
      event.tick = 0.38;
      const a = rand(0, TAU), v = rand(120, 190), b = rand(0.6, 1.0);
      falling.push({ x: q.x + Math.cos(a) * rand(120, 460), y: q.y + Math.sin(a) * rand(120, 460), vx: Math.cos(b) * v, vy: Math.sin(b) * v, t: 0, life: 4.5 });
    }
    if (event.type === 'ship' && ship) {
      ship.x += ship.vx * dt; ship.y += ship.vy * dt;
      if (event.tick <= 0) {
        event.tick = 0.9;
        ship.n++;
        const o = { x: ship.x + rand(-30, 30), y: ship.y + rand(-30, 30), bob: rand(0, TAU) };
        items.push(ship.n % 7 === 0 ? { kind: 'curio', ...o } : { kind: 'mat', extra: true, id: pick(['scrap', 'ore', 'ore', 'ice', 'crystal']), ...o });
      }
    }
    if (event.type === 'storm' && event.tick <= 0) {       // glowing hail: a ring shows where each piece lands
      event.tick = 0.42;
      const a = rand(0, TAU), d = rand(0, 330), x = q.x + q.vx * 0.9 + Math.cos(a) * d, y = q.y + q.vy * 0.9 + Math.sin(a) * d;
      if (Math.hypot(x, y) > bubbleR() + 70) storm.push({ x, y, t: 0 });
    }
    if (event.type === 'comet' && comet) {
      comet.x += comet.vx * dt; comet.y += comet.vy * dt;
      const near = !nobodyNear(comet.x, comet.y, 150);
      comet.near = near;
      if (near) {
        const b = comet.prog;
        comet.prog += dt / 3;
        if (Math.floor(b * 8) !== Math.floor(comet.prog * 8)) beep(500 + comet.prog * 700, 0.07, 'triangle', 0.05);
        if (comet.prog >= 1) {
          const coins = round5(40 * recycleMult());
          S.shards++; addCoins(coins);
          banner('💫', t('cometDone'), '+1 💠  +' + coins + ' 🪙', '#8df3ff');
          feedback('large', comet.x, comet.y, '#8df3ff', { noStop: true });
          jingle([659, 880, 1175, 1568]);
          comet = null; event.t = 0;
        }
      }
    }
    if (event.t <= 0) { event = null; ship = null; comet = null; eventT = rand(110, 180) * (1 - 0.12 * S.perk.event); }
  } else if (S.modules.length >= 1 && !buildShow) {
    eventT -= dt;
    if (eventT <= 0) startEvent(pick(Object.keys(EVENTS).filter(k => EVENTS[k].from <= depth())));
  }
}

// ---- things that fall from the sky
function updateSky(dt) {
  for (let i = storm.length - 1; i >= 0; i--) {
    const q = storm[i];
    q.t += dt;
    if (q.t < 1.4) continue;
    storm.splice(i, 1);
    burst(q.x, q.y, '#ff7a3c', 12, 240);
    fx.push({ type: 'ring', x: q.x, y: q.y, t: 0, life: 0.5, color: '#ff7a3c' });
    if (dist(q.x, q.y, player.x, player.y) < 62) hit(5, q.x, q.y);
    if (!isGuest() && Math.random() < 0.6) items.push({ kind: 'mat', extra: true, id: Math.random() < 0.6 ? 'ore' : 'crystal', x: q.x, y: q.y, bob: rand(0, TAU) });
  }
  for (let i = falling.length - 1; i >= 0; i--) {
    const f = falling[i];
    f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt;
    const d = dist(f.x, f.y, player.x, player.y);
    if (d < 40 + magnetR() * 0.5) {
      falling.splice(i, 1);
      if (isGuest()) send('star', f.i); else payStar(f);
    } else if (f.t > f.life) falling.splice(i, 1);
  }
}
function payStar(f, byMate) {
  const n = Math.round(4 * recycleMult());
  addCoins(n);
  missionEvent('star', 1);
  if (byMate) { sendTo(byMate, 'txt', f.x, f.y, '+' + n + ' 🪙', '#ffe27a', 19); return; }
  addText(f.x, f.y, '+' + n + ' 🪙', '#ffe27a', 19);
  feedback('small', f.x, f.y, '#ffe27a');
  beep(rand(900, 1350), 0.1, 'triangle', 0.05, 300);
}

function startEvent(type) {
  event = { type, t: EVENTS[type].dur, tick: 0 };
  if (type === 'ship') {
    // crosses the sector and always comes past the station
    const a = rand(0, TAU), off = rand(420, 620), v = 78;
    ship = { x: -Math.sin(a) * off - Math.cos(a) * 900, y: Math.cos(a) * off - Math.sin(a) * 900, vx: Math.cos(a) * v, vy: Math.sin(a) * v, n: 0 };
  }
  if (type === 'comet') {                                 // flies past the astronaut, a little slower than they are
    const p = pick(people().length ? people() : [{ x: 0, y: -1 }]);
    const a = rand(0, TAU), r = Math.max(1, Math.hypot(p.x, p.y)), o = Math.max(0, bubbleR() + 420 - r);
    const cx = p.x + p.x / r * o, cy = p.y + p.y / r * o;
    comet = { x: cx - Math.cos(a) * 900, y: cy - Math.sin(a) * 900, vx: Math.cos(a) * 135, vy: Math.sin(a) * 135, prog: 0 };
  }
  banner(EVENTS[type].icon, t('ev_' + type), t('evdesc_' + type), '#ffd84d');
  jingle([784, 988, 1175, 1568], 'triangle', 0.05);
}

// The guardian cannot be shot. It charges in a straight line, and three crashes into meteorites beat it.
function updateBoss(dt) {
  const e = boss;
  if (!e) return;
  e.wob += dt * 3;
  const q = quarry(e.x, e.y), dp = dist(e.x, e.y, q.x, q.y), home = dist(e.x, e.y, e.hx, e.hy);
  if (dist(e.x, e.y, player.x, player.y) < 620) hint('boss');
  if (e.state === 'idle') {
    const d = Math.max(1, home), v = home > 20 ? 110 : 0;
    e.x += (e.hx - e.x) / d * v * dt; e.y += (e.hy - e.y) / d * v * dt;
    e.t -= dt;
    if (dp < 480 && e.t <= 0 && !inStation(q.x, q.y)) { e.state = 'aim'; e.t = 1.1; beep(130, 0.7, 'sawtooth', 0.07, 160); }
    if (dp > 1100 && e.hp < 3) e.hp = 3;
  } else if (e.state === 'aim') {
    if (e.t > 0.3) { const a = Math.atan2(q.y - e.y, q.x - e.x); e.ax = Math.cos(a); e.ay = Math.sin(a); }
    e.t -= dt;
    if (e.t <= 0) { e.state = 'dash'; e.t = 1.05; }
  } else if (e.state === 'dash') {
    e.x += e.ax * 620 * dt; e.y += e.ay * 620 * dt;
    e.t -= dt;
    if (here && dist(e.x, e.y, player.x, player.y) < 62 && player.inv <= 0) hit(7, e.x, e.y);
    const r = rocks.find(o => !(o.dead > 0) && dist(o.x, o.y, e.x, e.y) < o.r + 48);
    if (r) {
      r.dead = 14;
      e.hp--;
      e.state = 'stun'; e.t = 2.4;
      feedback('large', r.x, r.y, '#ff9d5c', { flash: '255,200,120' });
      beep(90, 0.5, 'sawtooth', 0.09, -40);
      addText(e.x, e.y - 40, '💥 ' + (3 - e.hp) + '/3', '#ffe27a', 26);
      if (e.hp <= 0) { bossDown(e); return; }
    } else if (e.t <= 0 || Math.hypot(e.x, e.y) < bubbleR() + 60) { e.state = 'stun'; e.t = 1.3; }
  } else if (e.state === 'stun') {
    e.t -= dt;
    if (e.t <= 0) { e.state = 'idle'; e.t = 0.4; }
  }
}

function bossDown(e) {
  boss = null;
  S.bossSector = S.sector;
  S.stats.bosses++;
  S.shards += 2;
  const coins = round5(200 * recycleMult());
  addCoins(coins);
  for (let i = 0; i < 3; i++) items.push({ kind: 'curio', x: e.x + rand(-70, 70), y: e.y + rand(-70, 70), bob: rand(0, TAU) });
  for (let i = 0; i < 12; i++) items.push({ kind: 'mat', extra: true, id: 'crystal', x: e.x + rand(-110, 110), y: e.y + rand(-110, 110), bob: rand(0, TAU) });
  banner('🐙', t('bossDown'), '+' + coins + ' 🪙  +2 💠', '#c98bff');
  feedback('large', e.x, e.y, '#c98bff', { flash: '220,180,255' });
  for (let i = 0; i < 3; i++) burst(e.x, e.y, pick(['#ffd84d', '#ff8ad1', '#c98bff']), 25, 380);
  jingle([392, 523, 659, 784, 1047, 1319, 1568]);
  addXp(100 * S.sector);
  save();
}

function bumpFoe(e, q) {
  e.state = 'stun'; e.t = 2.5;
  const a = Math.atan2(e.y - q.y, e.x - q.x);
  e.vx = Math.cos(a) * 160; e.vy = Math.sin(a) * 160;
}

function updateFoes(dt) {
  const chaseSpeed = 150 + 8 * S.sector;
  const br = bubbleR();
  for (const e of foes) {
    e.wob += dt * 4;
    if (e.state === 'dead') {
      e.t -= dt;
      if (e.t <= 0) { e.x = e.hx; e.y = e.hy; e.vx = e.vy = 0; e.state = 'idle'; }
      continue;
    }
    const q = quarry(e.x, e.y), dp = dist(e.x, e.y, q.x, q.y), hid = inStation(q.x, q.y);
    let tx = e.wx, ty = e.wy, sp = 45, steer = 3;
    if (e.state === 'stun') {
      e.t -= dt;
      if (e.t <= 0) e.state = 'idle';
      sp = 0;
    } else if (e.state === 'idle') {
      if (!hid && dp < (e.type === 'dash' ? 430 : 340)) {
        if (e.type === 'dash') { e.state = 'aim'; e.t = 0.8; beep(520, 0.3, 'sawtooth', 0.04, 300); }
        else { e.state = 'chase'; beep(240, 0.18, 'sawtooth', 0.04, 120); }
      }
      if (dist(e.x, e.y, e.wx, e.wy) < 20) { e.wx = e.hx + rand(-220, 220); e.wy = e.hy + rand(-220, 220); }
    } else if (e.state === 'chase') {
      tx = q.x; ty = q.y; sp = chaseSpeed;
      if (hid || dp > 580 || dist(e.x, e.y, e.hx, e.hy) > 950) { e.state = 'idle'; e.wx = e.hx; e.wy = e.hy; }
    } else if (e.state === 'aim') {
      // telegraph: the dasher locks its line before it goes, so the player can step aside
      sp = 0;
      if (e.t > 0.25) { const a = Math.atan2(q.y - e.y, q.x - e.x); e.ax = Math.cos(a); e.ay = Math.sin(a); }
      e.t -= dt;
      if (e.t <= 0) { e.state = 'dash'; e.t = 0.85; e.vx = e.ax * 540; e.vy = e.ay * 540; }
    } else if (e.state === 'dash') {
      sp = -1;
      e.t -= dt;
      if (e.t <= 0) { e.state = 'stun'; e.t = 1.8; }
    }
    if ((e.state === 'chase' || e.state === 'dash') && q === player && dp < 32 && player.inv <= 0) {
      hit(e.type === 'dash' ? 6 : 7, e.x, e.y);
      bumpFoe(e, player);
    }
    if (sp > 0) {
      const d = Math.max(1, dist(e.x, e.y, tx, ty));
      const f = 1 - Math.exp(-steer * dt);
      e.vx += ((tx - e.x) / d * sp - e.vx) * f;
      e.vy += ((ty - e.y) / d * sp - e.vy) * f;
    } else if (sp === 0) {
      e.vx *= Math.exp(-2.5 * dt); e.vy *= Math.exp(-2.5 * dt);
    }
    e.x += e.vx * dt; e.y += e.vy * dt;
    const ds = Math.hypot(e.x, e.y);
    if (ds < br + 30) { e.x *= (br + 30) / ds; e.y *= (br + 30) / ds; if (e.state === 'dash') { e.state = 'stun'; e.t = 1.5; } }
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
      feedback('medium', e.x, e.y, '#9cff8a', { noStop: true, noShake: true });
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
    let bd = 700 + 60 * S.up.drone;
    for (const it of items) {
      if (it.kind !== 'mat') continue;
      const d = Math.hypot(it.x, it.y);
      if (d < bd) { bd = d; drone.target = it; }
    }
  }
  let tx, ty;
  if (drone.target) { tx = drone.target.x; ty = drone.target.y; }
  else { drone.ang += dt * 0.8; tx = Math.cos(drone.ang) * 150; ty = Math.sin(drone.ang) * 150; }
  const d = dist(drone.x, drone.y, tx, ty);
  const step = droneSpeed() * dt;
  if (d > 1) { drone.x += (tx - drone.x) / d * Math.min(step, d); drone.y += (ty - drone.y) / d * Math.min(step, d); }
  if (drone.target && d < 16) {
    const it = drone.target;
    items.splice(items.indexOf(it), 1);
    drone.target = null;
    collect(it, true);
  }
}

// while the game was closed, a built drone hangar keeps collecting a little
function computeOffline() {
  if (!S.started || !has('drone') || !S.lastSeen) return null;
  const minutes = Math.min(120, (Date.now() - S.lastSeen) / 60000);
  if (minutes < 2) return null;
  const total = Math.floor(minutes * 1.5 * (1 + 0.3 * S.up.drone));
  const out = { scrap: Math.ceil(total * 0.6), ore: Math.floor(total * 0.3), ice: Math.floor(total * 0.1) };
  return total > 0 ? out : null;
}

// ---------------------------------------------------------------- cutscene
const CUT_F = 2.6;                              // the astronaut runs out of air, right where they are
const CUT_A = CUT_F + 3.2, CUT_B = CUT_A + 4.2, CUT_END = CUT_B + 3.0;

function startCutscene() {
  mode = 'cut';
  cutT = 0;
  joy = null;
  combo = 0;
  trauma = 0; flash = 0;
  $('hud').hidden = true;
  S.rescues++;
  if (isGuest()) send('resc');
  save();
  banners = [];
  beep(420, 1.6, 'sine', 0.06, -330);
  for (let i = 0; i < 4; i++) beep(70, 0.16, 'sine', 0.12, -15, i * 0.55 + i * i * 0.05);   // a slowing heart
}

function endCutscene() {
  if (sos && sos.who === 'me' && !isGuest()) sos.follow = false;
  resetPlayer();
  fx = []; parts = [];
  mode = 'play';
  warn = false;
  $('hud').hidden = false;
}

function updateCut(dt) {
  const before = cutT;
  if (S.rescues > 3) dt *= 1.5;                          // after a few times the film gets shorter
  cutT += dt;
  updateFx(dt);
  if (cutT < CUT_F) {
    player.vx *= Math.exp(-1.2 * dt); player.vy *= Math.exp(-1.2 * dt);
    player.x += player.vx * dt; player.y += player.vy * dt;
    if (Math.floor(cutT * 7) !== Math.floor(before * 7) && parts.length < 300) {     // last bubbles of air
      const a = player.ang + rand(-0.5, 0.5);
      parts.push({ x: player.x + Math.cos(a) * 10, y: player.y + Math.sin(a) * 10, vx: Math.cos(a) * 50, vy: Math.sin(a) * 50, t: 0, life: 1.1, size: rand(3, 6), color: '#bfefff' });
    }
    cam.x += (player.x - cam.x) * Math.min(1, dt * 5); cam.y += (player.y - cam.y) * Math.min(1, dt * 5);
    return;
  }
  if (cutT < CUT_A && Math.floor(cutT * 3) !== Math.floor(before * 3)) {
    beep(Math.floor(cutT * 3) % 2 ? 660 : 880, 0.25, 'sine', 0.04);     // siren
  }
  if (cutT > CUT_A && cutT < CUT_B && Math.floor(cutT * 1.4) !== Math.floor(before * 1.4)) {
    beep(1000, 0.07, 'sine', 0.04);                                      // heart monitor
  }
  if (before < CUT_B && cutT >= CUT_B) jingle([520, 780]);
  if (cutT >= CUT_END) endCutscene();
}

// ---------------------------------------------------------------- saved games
let syncWait = false, syncAsked = false;
const esc = v => String(v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const duoWho = r => { const d = r ? r.duo : duo(); return (d && d.who) || t('partner'); };
const saveName = r => (r.name || (r.duo ? t('saveDuo', { w: duoWho(r) }) : t('saveSolo', { n: r.n }))) + (r.copy ? ' (' + t('saveCopy') + ')' : '');
const when = ms => new Date(ms).toLocaleString(S.lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function showTitle(name) {
  banners = []; combo = 0; warn = false; buildShow = 0; event = null; mode = 'title'; SHOW.S = null; joy = null;
  $('hud').hidden = true;
  offline = computeOffline();
  genWorld(); applyLang(); openPanel(name);
}
function pickSave(id) {
  if (!Saves.get(id)) return;
  if (id !== Saves.active) {
    if (net.role) leaveCoop();
    Saves.select(id); S = loadState(); net.back = null; net.state = 'idle'; net.err = '';
  }
  showTitle('title');
}
function newSave(shared) {
  if (Saves.full) { window.alert(t('saveFull', { n: Saves.MAX })); return; }
  if (net.role) leaveCoop();
  const data = Object.assign(freshState(), { started: true });
  Saves.select(Saves.add(data, shared ? { who: '', bound: 0 } : 0).id);
  Cloud.touch();
  S = loadState(); net.back = null; net.err = '';
  showTitle(shared ? 'coop' : 'title');
  if (shared) openRoom();
}
function savesPanel() {
  const row = r => `<div class="row ${r.id === Saves.active ? 'sel' : ''}"><span class="ico">${r.duo ? '🤝' : '🧑‍🚀'}</span><div class="grow"><b>${esc(saveName(r))}</b>
      <small>${r.data.galaxy ? '🌌 ' + (r.data.galaxy + 1) + ' · ' : ''}🌀 ${t('sector', { n: r.data.sector })} · ⭐ ${r.data.level} · 📖 ${r.data.seen.length}/${CURIO_IDS.length}<br>${when(r.last)}</small></div>
      <div class="acts wide"><button class="btn green" data-act="pick" data-id="${r.id}">${t(r.id === Saves.active ? 'saveOpen' : 'saveLoad')}</button>
      <button class="btn" data-act="rename" data-id="${r.id}" aria-label="${t('saveRename')}" title="${t('saveRename')}">✏️</button>
      <button class="btn red" data-act="delsave" data-id="${r.id}" aria-label="${t('saveDelBtn')}" title="${t('saveDelBtn')}">🗑️</button></div></div>`;
  return `${Saves.all.map(row).join('') || `<p class="center">${t('saveNone')}</p>`}
    <div class="titlerow"><button class="btn big" data-act="savenew">➕ ${t('saveNew')}</button><button class="btn big violet" data-act="duonew">🤝 ${t('saveNewDuo')}</button></div>
    <p><small>${t('duoWhat')}</small></p>
    ${Cloud.ready ? `<div class="row"><span class="ico">☁️</span><div class="grow"><b>${t('cloudTitle')}</b><small>${Cloud.on ? cloudLine() : t('cloudSub')}</small></div><div class="acts"><button class="btn green" data-act="cloud">${t('coopOpen')}</button></div></div>` : ''}`;
}
const cloudLine = () => (Cloud.busy ? t('cloudBusy') : Cloud.problem ? t('cloudErr_' + Cloud.problem) : Cloud.live && Cloud.saved ? t('cloudSaved', { d: when(Cloud.saved) }) : Cloud.on ? t('cloudIdle') : '');
function cloudPanel() {
  const wait = Cloud.busy ? 'disabled' : '', line = cloudLine();
  const priv = `<p class="center"><small><a href="privacy.html" target="_blank" rel="noopener">${t('privacy')}</a></small></p>`;
  if (!Cloud.on) return `<div class="bigico">☁️</div><p>${t('cloudText')}</p>${line ? `<p class="${Cloud.busy ? 'center' : 'warnbox'}">${line}</p>` : ''}
    <button class="btn big green" data-act="sync" ${wait}>${t('cloudOn')}</button><p><small>🔒 ${t('cloudPriv')}</small></p>${priv}`;
  return `<div class="bigico">☁️✔️</div><p class="center"><b>${t('cloudWho', { w: esc(Cloud.who || 'Google') })}</b></p><p class="${Cloud.problem && !Cloud.busy ? 'warnbox' : 'center'}">${line}</p>
    <button class="btn big green" data-act="sync" ${wait}>${t(Cloud.live ? 'cloudNow' : 'cloudAgain')}</button>
    <div class="titlerow"><button class="btn" data-act="cloudoff" ${wait}>${t('cloudOff')}</button><button class="btn red" data-act="clouddel" ${wait}>${t('cloudDel')}</button></div><p><small>${t('cloudHow')}</small></p>${priv}`;
}
function setupCloud() {
  Cloud.init({
    read: () => ({ recs: Saves.all, gone: Saves.gone }),
    write(recs, gone) {
      const was = Saves.cur, last = was ? was.last : 0;
      Saves.replace(recs, gone);
      if (mode !== 'title' || net.role) return;
      if (!Saves.active && Saves.all[0]) Saves.select(Saves.all[0].id);
      if (Saves.cur !== null && was && Saves.cur.id === was.id && Saves.cur.last === last) return;
      S = loadState(); offline = computeOffline(); SHOW.S = null; genWorld(); applyLang();
    },
    playing: () => (isGuest() ? net.duoId : mode !== 'title' || net.role ? Saves.active : null),
    changed() { if (['title', 'saves', 'cloud', 'settings'].includes(panel) && !pressing) renderPanel(); },
    warn(p) { if (mode === 'play' && p === 'login') toast('☁️ ' + t('cloudErr_login'), 6000); }
  });
}

// ---------------------------------------------------------------- co-op
// The host runs the world and owns the save. Up to three guests steer their own astronauts, collect and
// build along; everything shared is asked of the host, who also tells them about each other. A player with an open panel is "away":
// nothing hunts them, and the world goes on for the other one.
const msgEvery = () => 1 / (window.Net.detour ? 8 : 12);
const LOCAL_KEYS = ['v', 'lang', 'mute', 'shake', 'reduceFlash', 'view', 'hints', 'lastSeen', 'playT', 'day', 'dayN', 'started'];
const SHARED_KEYS = Object.keys(freshState()).filter(k => !LOCAL_KEYS.includes(k));
const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const slots = list => list.map(m => m.slot);
const send = (...msg) => { if (net.on) window.Net.send(msg, isGuest() ? [0] : slots(mates.filter(m => m.on))); };
const sendTo = (m, ...msg) => window.Net.send(msg, [m.slot]);
const settled = () => mates.filter(m => m.on && m.world === worldId);          // these know the world already
const sendWorldly = (...msg) => window.Net.send(msg, slots(settled()));

function describe() {                                    // my own astronaut, as the other side needs it
  const p = player, cut = mode === 'cut', away = mode !== 'play' || paused || asleep();
  return [p.x, p.y, p.vx, p.vy, p.ang, (p.thrust ? 1 : 0) | (p.inv > 0 ? 2 : 0) | (p.shield > 0 ? 4 : 0) | (p.buildT > 0 ? 8 : 0) | (away ? 16 : 0) | (cut ? 32 : 0), clamp(p.o2 / maxO2(), 0, 1)];
}
function hearMate(mate, a) {
  if (!Array.isArray(a)) return;
  mate.row = a.slice(0, 7).map(v => num(v));
  const lim = worldR() + 300, f = num(a[5]);
  mate.tx = clamp(num(a[0]), -lim, lim); mate.ty = clamp(num(a[1]), -lim, lim);
  mate.vx = clamp(num(a[2]), -900, 900); mate.vy = clamp(num(a[3]), -900, 900); mate.tang = num(a[4]);
  mate.thrust = !!(f & 1); mate.inv = f & 2 ? 1 : 0; mate.shield = f & 4 ? 1 : 0; mate.buildT = f & 8 ? 0.4 : 0;
  mate.away = !!(f & 16); mate.cut = !!(f & 32); mate.o2 = clamp(num(a[6], 1), 0, 1);
  if (!mate.seen) { mate.seen = true; mate.x = mate.tx; mate.y = mate.ty; mate.ang = mate.tang; }
}
function moveMate(mate, dt) {
  const px = mate.x, py = mate.y, k = Math.min(1, dt * 12);
  if (!mate.away) { mate.tx += mate.vx * dt; mate.ty += mate.vy * dt; }
  if (dist(mate.x, mate.y, mate.tx, mate.ty) > 400) { mate.x = mate.tx; mate.y = mate.ty; }
  mate.x += (mate.tx - mate.x) * k; mate.y += (mate.ty - mate.y) * k;
  mate.ang += Math.atan2(Math.sin(mate.tang - mate.ang), Math.cos(mate.tang - mate.ang)) * k;
  mate.walkK = clamp(mate.walkK + (inStation(mate.x, mate.y) ? 1 : -1) * dt * 5, 0, 1);
  mate.walkT += Math.min(20, dist(px, py, mate.x, mate.y)) * mate.walkK;
  mate.comboT -= dt; if (mate.comboT <= 0) mate.combo = 0;
}

// the other player may use the other language: swap every translated piece of the text
function relang(s, lang) {
  if (typeof s !== 'string' || lang === S.lang) return s;
  for (const [txt, key, vars] of tLog.slice().sort((a, b) => b[0].length - a[0].length)) {
    if (txt.length < 3 || !s.includes(txt)) continue;
    const v = {};
    for (const k in vars) {
      v[k] = vars[k];
      if (typeof v[k] !== 'string') continue;
      const inner = tLog.find(q => q[0] === v[k] && q[1] !== key);
      if (inner) v[k] = tr(lang, inner[1], inner[2]);
      const i = window.I18N[S.lang].ranks.indexOf(v[k]);
      if (i >= 0) v[k] = window.I18N[lang].ranks[i];
    }
    s = s.split(txt).join(tr(lang, key, vars && v));
  }
  const i = window.I18N[S.lang].sectorNames.indexOf(s);
  return i >= 0 ? window.I18N[lang].sectorNames[i] : s;
}

// ----- host side
function sendList(name, list) {
  const seen = net.lists[name] || new Set(), now = new Set(), add = [];
  for (const o of list) { if (!o.i) o.i = ++net.uid; now.add(o.i); if (!seen.has(o.i)) add.push(o); }
  const del = [...seen].filter(i => !now.has(i));
  net.lists[name] = now;
  if (add.length || del.length) sendWorldly('l', name, add, del);
}
function sendState(all) {
  const diff = {};
  let any = false;
  for (const k of SHARED_KEYS) {
    if (k === 'stats' && !all && time < net.statsAt) continue;
    const js = JSON.stringify(S[k]);
    if (js !== net.sent[k]) { net.sent[k] = js; diff[k] = S[k]; any = true; }
  }
  if (time >= net.statsAt) net.statsAt = time + 2;
  if (any) sendWorldly('s', diff);
}
const wreckRow = w => [w.x, w.y, w.wait > 0 ? 1 : 0, w.rot, w.type], airRow = a => [a.x, a.y, a.wait > 0 ? 1 : 0, a.bob];
function sendWorld(m) {
  const all = {}, rec = Saves.cur;
  for (const k of SHARED_KEYS) all[k] = S[k];
  sendTo(m, 's', all);
  sendTo(m, 'w', {
    zones, worms, holes, streams, rocks, wrecks: wrecks.map(wreckRow), airs: airs.map(airRow),
    foes: foes.map(e => [e.type, e.x, e.y]), boss: boss ? [boss.x, boss.y, boss.hx, boss.hy] : 0
  });
  for (const [name, list] of [['items', items], ['falling', falling], ['storm', storm]]) sendTo(m, 'l', name, list, []);
  if (rec && rec.duo) sendTo(m, 'rev', rec.rev);
  m.world = worldId;
  if (net.done) sendTo(m, 'done');
}
function sendCrew() { for (const m of mates) if (m.on) sendTo(m, 'crew', mates.filter(q => q.on && q !== m).map(q => [q.slot, q.who])); }
function hostTick(dt) {
  if (net.world !== worldId) { net.sent = {}; net.lists = {}; net.world = worldId; net.done = false; net.slow = 1; }
  net.slow += dt;
  const rec = Saves.cur;
  if (rec && rec.duo && rec.rev !== net.rev) { net.rev = rec.rev; sendWorldly('rev', net.rev); }
  if (net.slow > 0.2) { net.slow = 0; sendState(false); }
  sendList('items', items); sendList('falling', falling); sendList('storm', storm);
  const still = JSON.stringify([wrecks.map(wreckRow), airs.map(airRow)]);
  if (still !== net.still) { net.still = still; sendWorldly('q', wrecks.map(wreckRow), airs.map(airRow)); }
  net.rockT -= dt;
  if (net.rockT <= 0) { net.rockT = 1; sendWorldly('r', rocks.map(r => [r.x, r.y, r.vx, r.vy, r.dead > 0 ? r.dead : 0, r.a || 0])); }
  for (const m of mates) if (m.on && m.world !== worldId) sendWorld(m);
  // on a slow line skip a beat, the next one carries newer data
  window.Net.send(['t', {
    p: describe(), o: crewed().map(m => [m.slot, ...m.row]), f: foes.map(e => [e.x, e.y, e.state, e.ax, e.ay]),
    b: boss ? [boss.x, boss.y, boss.hp, boss.state, boss.ax, boss.ay] : 0, sh: ship ? [ship.x, ship.y, ship.vx, ship.vy] : 0,
    c: comet ? [comet.x, comet.y, comet.vx, comet.vy, comet.prog, comet.near ? 1 : 0] : 0,
    so: sos ? [sos.crew.id, sos.x, sos.y, sos.follow ? 1 : 0] : 0, d: [drone.x, drone.y], bu: bullets.map(b => [b.x, b.y]),
    e: event ? [event.type, event.t] : 0, wp: wrecks.map((w, i) => [i, w.prog]).filter(q => q[1] > 0)
  }], slots(settled().filter(m => !window.Net.jam(m.slot))));
  if (mode === 'done' && !net.done) { sendState(true); net.done = true; send('done'); }
}
// ----- shaking hands: names first, and for a shared station the question whose copy is the newer one
// Everybody who ever joined a shared station is remembered by name, up to three.
const addWho = (list, names) => {
  const clean = names.map(n => Saves.cleanName(n).replace(/,/g, ' ')).filter(Boolean);
  return [...String(list || '').split(', ').filter(n => n && !clean.includes(n)), ...clean].slice(-3).join(', ');
};
function forget(m) {
  clearTimeout(m.greetT);
  const i = mates.indexOf(m);
  if (i >= 0) mates.splice(i, 1);
  if (sos && sos.who === m.slot) sos.follow = false;
}
function greet(m) {
  const rec = Saves.cur, d = rec && rec.duo;
  m.greet = true;
  sendTo(m, 'hi', Saves.me, d ? rec.id : 0, d ? rec.rev : 0, m.slot);
  clearTimeout(m.greetT);
  m.greetT = setTimeout(() => { if (m.greet) { window.Net.kick(m.slot); forget(m); } }, 9000);
}
function welcome(m) {
  const first = !net.on;
  m.greet = false; clearTimeout(m.greetT);
  if (duo()) { Saves.setDuo(Saves.active, { who: addWho(duo().who, [m.who]), bound: 1 }); Cloud.touch(); }
  if (first) { net.world = -1; net.rev = -1; }
  m.on = net.on = true; m.world = -1; net.state = 'on';
  sendCrew();
  jingle([523, 659, 784]);
  if (mode === 'title') { if (panel === 'coop') renderPanel(); return; }
  if (panel === 'coop') { if (first) closePanel(); else renderPanel(); }
  toast(t('coopArrived', { w: mateName(m) }), 4200); hint('coop');
}
const hostHears = {
  hi(m, who, rev) {
    if (!m.greet) return;
    m.who = Saves.cleanName(who);
    const rec = Saves.cur;
    if (rec && rec.duo) {
      if (rec.duo.bound && !(rev >= 0) && net.room === 'meet') { sendTo(m, 'other'); window.Net.kick(m.slot); forget(m); return; }
      if (rev > rec.rev) {
        if (!net.on) { m.give = true; sendTo(m, 'give'); return; }
        Saves.write(Saves.active, S, Math.floor(clamp(rev, 0, 1e12)) + 1);     // the game that is running counts from now on, the guest keeps theirs as a copy
      }
    }
    welcome(m);
  },
  save(m, data, rev) {                                   // the partner has played on with our station since
    if (!m.give || !m.greet || !duo() || !data || typeof data !== 'object') return;
    m.give = false;
    if (net.on) { Saves.write(Saves.active, S, Math.floor(clamp(num(rev), 0, 1e12)) + 1); welcome(m); return; }
    Saves.write(Saves.active, Object.assign(cleanState(data), { day: S.day, dayN: S.dayN }), Math.floor(clamp(num(rev), 0, 1e12)));
    S = loadState();
    showTitle('coop');
    welcome(m);
  },
  p: hearMate,
  lang(m, l) { if (l === 'de' || l === 'en') m.lang = l; },
  take(m, i) {
    const n = items.findIndex(it => it.i === i);
    if (n < 0) return;
    if (dist(items[n].x, items[n].y, m.tx, m.ty) > 700) { sendTo(m, 'l', 'items', [items[n]], []); return; }       // too far off: the guest gets it back
    collect(items.splice(n, 1)[0], false, m);
  },
  star(m, i) { const n = falling.findIndex(f => f.i === i); if (n >= 0) payStar(falling.splice(n, 1)[0], m); },
  air(m, i) { if (airs[i] && !(airs[i].wait > 0)) airs[i].wait = 45; },
  bump(m, i) { const e = foes[i]; if (e && (e.state === 'chase' || e.state === 'dash')) bumpFoe(e, m); },
  far(m, n) { missionEvent('far', clamp(num(n), 0, worldR())); },
  resc(m) { S.rescues++; if (sos && sos.who === m.slot) sos.follow = false; },
  fresh() { S.fresh = []; },
  act(m, act, id) { if (SHOP.includes(act)) { doShop(act, id, true); refreshPanel(true); } }
};

// ----- guest side
function guestTick() {
  if (!window.Net.jam(0)) send('p', describe());
}
function openWorld(w) {
  if (mode === 'cut') endCutscene();
  const arr = v => (Array.isArray(v) ? v : []);
  worldId++;
  falling = []; storm = []; ship = null; comet = null; sos = null; event = null; bullets = []; items = []; fx = []; parts = []; buildShow = 0;
  zones = arr(w.zones); worms = arr(w.worms); holes = arr(w.holes); streams = arr(w.streams);
  rocks = arr(w.rocks);
  wrecks = arr(w.wrecks).map(q => ({ x: q[0], y: q[1], wait: q[2] ? 99 : 0, rot: q[3], type: q[4], prog: 0 }));
  airs = arr(w.airs).map(q => ({ x: q[0], y: q[1], wait: q[2] ? 99 : 0, bob: q[3] }));
  foes = arr(w.foes).map(q => ({ type: q[0] === 'dash' ? 'dash' : 'blob', x: q[1], y: q[2], nx: q[1], ny: q[2], state: 'idle', wob: rand(0, TAU), ax: 1, ay: 0, t: 0 }));
  boss = w.boss ? { x: w.boss[0], y: w.boss[1], nx: w.boss[0], ny: w.boss[1], hx: w.boss[2], hy: w.boss[3], hp: 3, state: 'idle', ax: 1, ay: 0, wob: 0 } : null;
  drone = { x: 0, y: -40, nx: 0, ny: -40, target: null, ang: 0 };
  resetPlayer();
  player.x = [0, 34, -34, 68][net.slot] || 34;            // not inside the other astronauts
  makeBackdrop();
  for (const m of mates) m.seen = false;
  net.padSum = -1;
  panel = null; paused = false; mode = 'play'; warn = false;
  $('modal').hidden = true; $('hud').hidden = false;
}
const guestHears = {
  full() { if (net.room === 'meet') { const id = net.meetId; setTimeout(() => { if (net.room === 'meet' && !net.on && net.meetId === id && net.role) { net.state = 'waiting'; window.Net.meet(id); } }, 2500); } else leaveCoop('full'); },
  hi(who, id, rev, slot) {
    if (net.on || !mateOf(0)) return;
    Object.assign(mateOf(0), { who: Saves.cleanName(who), on: true }); net.slot = num(slot, -1); net.gave = false; net.duoId = Saves.okId(id) ? id : null; net.rev = num(rev);
    const rec = net.duoId && Saves.get(net.duoId);
    sendTo(mateOf(0), 'hi', Saves.me, rec ? rec.rev : -1);
    net.state = 'linked';                                // the world follows once the host takes off
    if (panel === 'coop') renderPanel();
  },
  give() { const rec = !net.on && net.duoId && Saves.get(net.duoId); if (rec) { net.gave = true; sendTo(mateOf(0), 'save', rec.data, rec.rev); } },
  crew(list) {                                           // who else is out there
    if (!Array.isArray(list)) return;
    const rows = list.filter(q => Array.isArray(q) && [1, 2, 3].includes(q[0]) && q[0] !== net.slot);
    for (const m of mates.slice()) if (m.slot && !rows.some(q => q[0] === m.slot)) { mates.splice(mates.indexOf(m), 1); if (net.on) toast(t('coopLeftName', { w: mateName(m) }), 3200); }
    for (const [slot, who] of rows) {
      let m = mateOf(slot);
      if (!m) { m = newMate(slot); mates.push(m); m.who = Saves.cleanName(who); if (net.on) toast(t('coopArrived', { w: mateName(m) }), 3200); }
      m.who = Saves.cleanName(who); m.on = true;
    }
  },
  other() { leaveCoop('other'); },
  rev(n) { net.rev = Math.floor(clamp(num(n), 0, 1e12)); },
  s(d) {
    if (!d || typeof d !== 'object') return;
    if (!net.home) {                                     // from here on S is the host's; my own save rests untouched
      save();
      net.home = true; net.loot = { n: 0, cur: [] }; net.paid = { n: 0, coins: 0, cur: 0 };
      const rec = net.duoId && Saves.get(net.duoId);
      if (rec && rec.rev > net.rev && !net.gave && !Saves.full) Saves.add(rec.data);      // the others went on from an older copy: mine stays as a game of my own
      const mine = net.duoId ? Object.assign(stateOf(rec), { started: true }) : S;
      S = Object.assign(freshState(), cleanSettings());
      for (const k of LOCAL_KEYS) S[k] = mine[k];
    }
    const built = S.modules.length, dec = S.decor.length, base = freshState();
    for (const k of SHARED_KEYS) {
      if (!own(d, k) || typeof d[k] !== typeof base[k] || Array.isArray(d[k]) !== Array.isArray(base[k]) || d[k] === null) continue;
      S[k] = d[k];
    }
    if (net.on && mode !== 'title') {
      if (S.modules.length > built && built + 1 === S.modules.length) {
        const star = built === MODULES.length - 1 && S.won > S.galaxy;
        buildPos = padPos(built); buildShow = showDur = star ? 9 : 3.4;
        feedback('large', buildPos.x, buildPos.y, MODULES[built].color, { flash: '255,255,255', noStop: true });
        jingle([392, 523, 659, 784, 1047, 1319], 'triangle', 0.07);
      } else if (S.decor.length > dec && inStation(player.x, player.y) && !paused) buildShow = showDur = 3.4;
    }
    net.stale = true;
  },
  w(w) {
    if (!net.home || !w) return;
    const first = !net.on;
    net.on = true;
    openWorld(w);
    if (first) { send('lang', S.lang); net.state = 'on'; toast(t('coopJoined'), 4200); jingle([523, 659, 784]); if (!S.hints.share) hint('coop'); }
  },
  l(name, add, del) {
    const list = { items, falling, storm }[name];
    if (!list || !Array.isArray(add) || !Array.isArray(del)) return;
    if (del.length) { const gone = new Set(del); for (let i = list.length - 1; i >= 0; i--) if (gone.has(list[i].i)) list.splice(i, 1); }
    for (const o of add) if (o && Number.isFinite(o.x) && Number.isFinite(o.y) && (name !== 'items' || o.kind === 'curio' || (o.kind === 'mat' && own(MATS, o.id)))) list.push(o);
  },
  q(ws, as) {
    ws.forEach((q, i) => { if (wrecks[i]) Object.assign(wrecks[i], { x: q[0], y: q[1], wait: q[2] ? 99 : 0, rot: q[3], type: q[4] }); });
    as.forEach((q, i) => { if (airs[i]) Object.assign(airs[i], { x: q[0], y: q[1], wait: q[2] ? 99 : 0, bob: q[3] }); });
  },
  r(list) {
    list.forEach((q, i) => {
      const r = rocks[i];
      if (!r) return;
      const far = dist(r.x, r.y, q[0], q[1]) > 160 || r.dead > 0, k = far ? 1 : 0.5;
      if (r.lair) r.a = q[5]; else { r.x += (q[0] - r.x) * k; r.y += (q[1] - r.y) * k; r.vx = q[2]; r.vy = q[3]; }
      r.dead = q[4];
    });
  },
  t(d) {
    hearMate(mateOf(0), d.p);
    if (Array.isArray(d.o)) for (const q of d.o) { const m = Array.isArray(q) && q[0] && q[0] !== net.slot && mateOf(q[0]); if (m) hearMate(m, q.slice(1)); }
    d.f.forEach((q, i) => { if (foes[i]) Object.assign(foes[i], { nx: q[0], ny: q[1], state: q[2], ax: q[3], ay: q[4] }); });
    if (d.b) { if (boss) Object.assign(boss, { nx: d.b[0], ny: d.b[1], hp: clamp(num(d.b[2]), 0, 3), state: d.b[3], ax: d.b[4], ay: d.b[5] }); } else boss = null;
    ship = d.sh ? { x: d.sh[0], y: d.sh[1], vx: d.sh[2], vy: d.sh[3] } : null;
    comet = d.c ? { x: d.c[0], y: d.c[1], vx: d.c[2], vy: d.c[3], prog: d.c[4], near: !!d.c[5] } : null;
    const c = d.so && CREW.find(q => q.id === d.so[0]);
    if (!c) sos = null;
    else { if (!sos || sos.crew !== c) sos = { crew: c, x: d.so[1], y: d.so[2] }; sos.nx = d.so[1]; sos.ny = d.so[2]; sos.follow = !!d.so[3]; }
    drone.nx = d.d[0]; drone.ny = d.d[1];
    bullets = d.bu.map(q => ({ x: q[0], y: q[1] }));
    event = d.e && own(EVENTS, d.e[0]) ? { type: d.e[0], t: num(d.e[1]) } : null;
    for (const w of wrecks) w.prog = 0;
    for (const [i, v] of d.wp) if (wrecks[i]) wrecks[i].prog = num(v);
  },
  got(id, n, x, y, c, bonus) {
    if (!own(MATS, id)) return;
    combo = num(c); comboT = 2.6; net.loot.n += num(n);
    addText(x, y - 18, '+' + n + ' ' + MATS[id].icon, n > 1 ? '#8de38a' : '#fff', n > 1 ? 21 : 17);
    feedback('small', x, y, MATS[id].glow);
    beep(480 + MAT_IDS.indexOf(id) * 60 + Math.min(combo, 24) * 28, 0.07, 'triangle', 0.05, 160);
    if (bonus) { addText(player.x, player.y - 46, t('comboBonus', { n: combo }) + ' +' + bonus + ' 🪙', '#ffb86b', 20); jingle([880, 1175], 'square', 0.03); }
    fx.push({ type: 'beam', sx: x, sy: y, tx: 0, ty: 0, icon: MATS[id].icon, t: 0, life: 0.55 });
  },
  cur(id, x, y) {
    if (!own(CURIOS, id)) return;
    net.loot.cur.push(id);
    fx.push({ type: 'beam', sx: x, sy: y, tx: 0, ty: 0, icon: CURIOS[id][0], t: 0, life: 0.55 });
  },
  txt(x, y, text, color, size) { addText(num(x), num(y), text, color, num(size, 17)); beep(1000, 0.1, 'triangle', 0.05, 300); },
  b(icon, title, sub, color) { banner(icon, title, sub, color); jingle([659, 880, 1175], 'triangle', 0.045); },
  f(tier, x, y, color) { if (own(TIERS, tier)) feedback(tier, num(x), num(y), color, { noStop: true, noShake: true }); },
  say(key, id) { toast(t(key, { n: own(CREW_NAMES, id) ? t('crew_' + id) : '' }), 3200); },
  done() {
    if (mode === 'cut') endCutscene();
    panel = null; paused = false; $('modal').hidden = true;
    const star = donePanel() === 'finale' && buildShow > 0;
    mode = 'done'; doneT = star ? 9.5 : buildShow > 0 ? 3.2 : 0.1;
    if (star) { banners = []; $('hud').hidden = true; }
  }
};
const CREW_NAMES = Object.fromEntries(CREW.map(c => [c.id, 1]));

// what the guest works out alone: smooth movement between messages, and their own collisions
function guestWorld(dt, inBubble) {
  const k = Math.min(1, dt * 12), glide = o => { if (dist(o.x, o.y, o.nx, o.ny) > 300) { o.x = o.nx; o.y = o.ny; } o.x += (o.nx - o.x) * k; o.y += (o.ny - o.y) * k; };
  foes.forEach((e, i) => {
    e.wob += dt * 4; glide(e);
    if ((e.state === 'chase' || e.state === 'dash') && player.inv <= 0 && !inBubble && dist(e.x, e.y, player.x, player.y) < 32) {
      hit(e.type === 'dash' ? 6 : 7, e.x, e.y);
      e.state = 'stun';
      send('bump', i);
    }
  });
  if (boss) {
    boss.wob += dt * 3; glide(boss);
    const d = dist(boss.x, boss.y, player.x, player.y);
    if (d < 620) hint('boss');
    if (boss.state === 'dash' && d < 62 && player.inv <= 0) hit(7, boss.x, boss.y);
  }
  glide(drone);
  if (sos) glide(sos);
  for (const o of [ship, comet]) if (o) { o.x += o.vx * dt; o.y += o.vy * dt; }
  if (event) event.t = Math.max(0, event.t - dt);
  for (const w of wrecks) if (!(w.wait > 0) && dist(w.x, w.y, player.x, player.y) < 85) hint('wreck');
  updateHazards(dt, inBubble);
  updateSky(dt);
  // at the building site: hammer along while the material pours in
  const n = nextModule();
  if (!n) return;
  let sum = 0;
  for (const id in S.pad) sum += num(S.pad[id]);
  if (dist(player.x, player.y, n.pos.x, n.pos.y) <= 40) {
    if (sum > net.padSum && net.padSum >= 0) {
      player.buildT = 0.45;
      beep(400 + Math.random() * 300, 0.04, 'square', 0.03);
      fx.push({ type: 'beam', sx: 0, sy: 0, tx: n.pos.x, ty: n.pos.y, icon: '⚙️', t: 0, life: 0.22 });
    }
    const cost = modCost(n.m), miss = Object.keys(cost).filter(id => cost[id] > (S.pad[id] || 0));
    if (player.buildT <= 0 && miss.length && miss.every(id => !(S.mats[id] > 0)) && time - missingToastAt > 4) {
      missingToastAt = time;
      toast(t('toastMissing', { n: miss.map(id => cost[id] - (S.pad[id] || 0) + ' ' + MATS[id].icon).join('  ') }), 2200);
    }
  }
  net.padSum = sum;
}

// the world without me: my astronaut stands in a panel, in the film or in a hidden tab
const NOBODY = { x: 1e7, y: 1e7, vx: 0, vy: 0, ang: 0, inv: 9, o2: 9, shield: 0, buildT: 0, pop: 0, walkK: 0, walkT: 0 };
function updateAway(dt) {
  const me = player;
  player = Object.assign(NOBODY, { x: 1e7, y: 1e7, inv: 9 }); here = false;
  try { worldStep(dt, false, speed()); } finally { if (player === NOBODY) player = me; here = true; }
  if (mode !== 'cut') updateFx(dt);
}
function netTick(dt) {
  for (const m of mates) moveMate(m, dt);
  net.t -= dt;
  if (net.t > 0) return;
  const every = net.t = msgEvery();
  if (net.role === 'host') hostTick(every); else guestTick();
  if (isGuest() && time - (net.keptAt || 0) > 5) { net.keptAt = time; keepGuest(); }
  refreshPanel(false);
}
// a hidden or covered tab gets no animation frames, but the other player is still out there
let bgLast = 0, frameAt = 0;
const asleep = () => performance.now() - frameAt > 400;
setInterval(() => {
  const now = performance.now(), d = Math.min(1.2, (now - bgLast) / 1000);
  bgLast = now;
  if (!net.on || !asleep()) return;
  for (let left = d; left > 0.001 && net.on; left -= 0.05) {
    const s = Math.min(0.05, left);
    time += s;
    if (mode !== 'done') updateAway(s);
    netTick(s);
  }
}, 250);

// numbers in an open shop move while the other one collects; never swap a button under the finger
let pressing = false, freshAt = 0;
window.addEventListener('pointerdown', () => { pressing = true; }, true);
for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => { setTimeout(() => { pressing = false; }, 60); }, true);
function refreshPanel(now) {
  if (!['storage', 'upgrades', 'station', 'goals'].includes(panel) || pressing || (!now && time < freshAt)) return;
  freshAt = time + 0.7;
  const a = document.activeElement, act = a && a.dataset ? a.dataset.act : null, id = act && a.dataset.id;
  renderPanel();
  if (act) { const b = [...$('modalBody').querySelectorAll('[data-act]')].find(q => q.dataset.act === act && q.dataset.id === id); if (b) b.focus({ preventScroll: true }); }
}

// ----- opening, joining, leaving
function openRoom() {
  net.room = 'code'; net.err = ''; net.back = null; net.role = 'host'; net.state = 'opening'; net.code = ''; window.Net.host(); renderPanel(); }
function joinRoom(code) {
  net.code = window.Net.cleanCode(code);
  if (net.code.length !== window.Net.LEN) { net.err = 'short'; net.state = 'error'; renderPanel(); return; }
  if (!isGuest() && S.started) save();
  net.role = 'guest'; net.room = 'code'; net.state = 'joining'; window.Net.join(net.code); renderPanel();
}
// what the guest takes home. From a shared station: the station itself. From helping: coins and every find for their own album.
function keepGuest() {
  if (!net.home || noSave) return;
  if (net.duoId) { S.lastSeen = Date.now(); Saves.write(net.duoId, cleanState(S), net.rev, { who: addWho((Saves.get(net.duoId) || { duo: 0 }).duo.who, mates.filter(m => m.on).map(m => m.who)), bound: 1 }); } else bankLoot();
  Cloud.touch();
}
function bankLoot() {
  const host = S, loot = net.loot, paid = net.paid, rec = Saves.home;
  if (!loot.n && !loot.cur.length) return;
  net.loot = { n: 0, cur: [] };
  S = stateOf(rec);
  const n = Math.min(loot.n, Math.max(0, 1500 - paid.n)), coins = Math.round(n * 3 * recycleMult());
  S.credits += coins; S.stats.coins += coins;
  for (const id of loot.cur) {
    S.curios[id] = (S.curios[id] || 0) + 1;
    if (!S.seen.includes(id)) S.seen.push(id);
    if (!S.fresh.includes(id)) S.fresh.push(id);
  }
  Object.assign(S.hints, host.hints);
  paid.n += loot.n; paid.coins += coins; paid.cur += loot.cur.length;
  if (rec) Saves.write(rec.id, S); else { S.started = true; Saves.select(Saves.add(S).id); }
  S = host;
}
function leaveCoop(why) {
  const guest = net.home, shared = guest && net.duoId;
  if (guest) keepGuest(); else if (S.started) save();
  window.Net.close(); for (const m of mates.slice()) forget(m);
  net.back = !guest ? null : shared ? { kept: true } : { coins: net.paid.coins, n: net.paid.cur };
  Object.assign(net, { on: false, role: null, state: why ? 'error' : 'idle', err: why || '', home: false, duoId: null, room: '' });
  if (guest) {
    if (shared) Saves.select(shared);
    S = loadState();
    Cloud.push();
    showTitle('coop');
  } else if (panel === 'coop') renderPanel();
}
// two devices with the same shared station find each other without a code
function meetPartner() {
  net.role = 'host'; net.state = 'waiting'; net.err = ''; net.code = ''; net.room = 'meet'; net.meetId = Saves.active; net.back = null;
  window.Net.meet(net.meetId); renderPanel();
}
function setupNet() {
  if (!window.Net) return;
  window.Net.on('state', (state, info, slot) => {
    if (state === 'waiting') {
      net.state = net.on ? 'on' : 'waiting'; net.code = info;
      if (net.room === 'code' && duo() && duo().bound) window.Net.also(Saves.active);        // its members need no code
    }
    if (state === 'error') { net.state = 'error'; net.err = info; net.role = null; }
    if (state === 'open') {
      net.role = info; net.back = null;
      const old = mateOf(slot);
      if (old) forget(old);
      if (!net.on) Object.assign(net, { duoId: null, t: 0, slow: 0, rockT: 0, statsAt: 0, still: '', world: -1, done: false });
      const m = newMate(slot);
      mates.push(m);
      if (net.role === 'host') greet(m);
    }
    if (state === 'lost') {
      if (info === 'guest') {
        if (net.home) { leaveCoop('lost'); return; }
        for (const m of mates.slice()) forget(m);
        if (net.room === 'meet') { net.state = 'waiting'; window.Net.meet(net.meetId); } else leaveCoop('lost');
        return;
      }
      const m = mateOf(slot), was = m && m.on;
      if (m) forget(m);
      if (was) {
        net.on = mates.some(q => q.on);
        if (!net.on) net.state = 'waiting';
        save(); sendCrew();
        if (mode !== 'title') toast(net.on ? t('coopLeftName', { w: mateName(m) }) : duo() ? t('duoLeft', { w: mateName(m) }) : t('coopLeft', { w: mateName(m), c: net.code }), 5200);
      }
    }
    if (panel === 'coop') renderPanel();
  });
  window.Net.on('data', (msg, slot) => {
    if (!Array.isArray(msg)) return;
    if (net.role === 'host') {
      const m = mateOf(slot);
      if (m && own(hostHears, msg[0]) && (m.on || msg[0] === 'hi' || msg[0] === 'save')) hostHears[msg[0]](m, ...msg.slice(1));
    } else if (own(guestHears, msg[0])) guestHears[msg[0]](...msg.slice(1));
  });
  const m = /^#koop=([A-Za-z0-9]{3,8})/.exec(location.hash || '');
  if (m) { net.invite = window.Net.cleanCode(m[1]); history.replaceState(null, '', location.pathname + location.search); }
}
function coopPanel() {
  const d = duo(), nameRow = `<label class="setrow"><span>${t('myName')}</span><input id="myName" class="name" maxlength="18" autocomplete="off" value="${esc(Saves.me)}"></label>`;
  const back = net.back && net.back.kept ? `<div class="row"><span class="ico">🤝</span><div class="grow"><b>${t('duoKept')}</b><small>${t('duoKeptSub')}</small></div></div>` : net.back ? `<div class="row"><span class="ico">🎒</span><div class="grow"><b>${t('coopLoot')}</b><small>+${net.back.coins} 🪙${net.back.n ? ' · +' + net.back.n + ' 🎁' : ''}</small></div></div>` : '';
  const play = mode === 'title' && (!d || net.on) ? `<button class="btn big green" data-act="start">▶ ${t(net.on ? 'coopGo' : 'coopAhead')}</button>` : '';
  if (net.state === 'opening' || net.state === 'joining') return `<div class="bigico">📡</div><p class="center">${t(net.state === 'opening' ? 'coopOpening' : 'coopJoining')}</p><p class="center"><button class="btn" data-act="leave">${t('cancel')}</button></p>`;
  if (net.state === 'linked') return `<div class="bigico">🤝</div><p class="center"><b>${t('coopLinked', { w: esc(mateNames()) })}</b></p><p class="center"><small>${t('coopLinkedSub', { w: esc(mateNames()) })}</small></p>
    <p class="center"><button class="btn red" data-act="leave">${t('cancel')}</button></p>`;
  if (net.state === 'waiting' && net.room === 'meet') return `<div class="bigico">📡</div><p class="center"><b>${t('duoWait', { w: esc(duoWho()) })}</b></p><p class="center"><small>${t('duoWaitSub', { w: esc(duoWho()) })}</small></p>
    <p class="center"><button class="btn red" data-act="leave">${t('cancel')}</button></p>`;
  const invite = `<p class="center">${t('coopTell')}</p><div class="code" aria-label="${[...net.code].join(' ')}">${[...net.code].map(c => `<b>${c}</b>`).join('')}</div>
    <button class="btn big" data-act="share">🔗 ${t('coopShare')}</button>`;
  if (net.state === 'waiting') return `${invite}<p class="center"><small>${t(d ? 'duoCodeWait' : 'coopWait')}</small></p>${play}
    <p class="center"><button class="btn red" data-act="leave">${t('coopClose')}</button></p>`;
  if (net.state === 'on') return `${net.role === 'host' && net.code && mates.length < window.Net.GUESTS ? invite + `<p class="center"><small>${t('coopMore')}</small></p>` : '<div class="bigico">👩‍🚀🤝👨‍🚀</div>'}<p class="center"><b>${net.role === 'guest' && !net.duoId ? t('coopOnGuest') : net.duoId || d ? t('duoOn', { w: esc(mateNames()) }) : t('coopOnHost', { w: esc(mateNames()) })}</b></p>${play}
    <p class="center"><button class="btn red" data-act="leave">${t('coopLeave')}</button></p>`;
  const err = net.state === 'error' && net.err ? `<p class="warnbox">${t('coopErr_' + (net.err === 'lost' && d ? 'duolost' : net.err))}</p>` : '';
  const join = `<form class="join" id="joinForm"><input id="joinCode" maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC23" aria-label="${t('coopCode')}" value="${net.invite || (net.err === 'lost' && !d ? net.code : '')}">
    <button class="btn violet" type="submit">🚀 ${t('coopJoin')}</button></form>`;
  const foot = `${nameRow}<p><small>🔒 ${t('coopPriv')}</small></p>`;
  if (d) return `${err}${back}<p>${t(d.bound ? 'duoText' : 'duoTextNew', { w: esc(duoWho()) })}</p>
    ${d.bound ? `<button class="btn big green" data-act="meet">🤝 ${t('duoMeet', { w: esc(duoWho()) })}</button><p class="center"><button class="btn small" data-act="room">➕ ${t('duoAgain')}</button></p>` : `<button class="btn big green" data-act="room">🏠 ${t('coopHost')}</button>`}
    <p><small>${t('duoOther')}</small></p>${join}${foot}`;
  return `${err}${back}<p>${t('coopText')}</p>
    ${join}<p><small>${t('coopJoinSub')}</small></p>
    <button class="btn big green" data-act="room">🏠 ${t('coopHost')}</button><p><small>${t('coopHostSub')}</small></p>
    <button class="btn big violet" data-act="duonew">🤝 ${t('saveNewDuo')}</button><p><small>${t('duoWhat')}</small></p>${foot}`;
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

// soft nebula clouds, drawn once per sector into a seamless tile
const TILE = 640;
function makeBackdrop() {
  const hue = SECTOR_HUES[(S.sector - 1) % SECTOR_HUES.length];
  backdrop = document.createElement('canvas');
  backdrop.width = backdrop.height = TILE;
  const g = backdrop.getContext('2d');
  for (let i = 0; i < 9; i++) {
    const x = rand(0, TILE), y = rand(0, TILE), r = rand(110, 240);
    const h = hue + rand(-35, 70);
    for (const ox of [-TILE, 0, TILE]) for (const oy of [-TILE, 0, TILE]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, `hsla(${h},75%,58%,0.17)`);
      gr.addColorStop(1, `hsla(${h},75%,58%,0)`);
      g.fillStyle = gr;
      g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
}

function drawSpace(cx, cy) {
  const hue = SECTOR_HUES[(S.sector - 1) % SECTOR_HUES.length];
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, `hsl(${hue},55%,13%)`);
  g.addColorStop(1, `hsl(${hue + 40},60%,7%)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  if (backdrop) {
    const ox = -((((cx * 0.12) % TILE) + TILE) % TILE), oy = -((((cy * 0.12) % TILE) + TILE) % TILE);
    for (let x = ox; x < W; x += TILE) for (let y = oy; y < H; y += TILE) ctx.drawImage(backdrop, x, y);
  }

  // a far planet with a ring gives every sector its own landmark
  const pr = Math.min(W, H) * 0.15;
  const px = W * 0.78 - cx * 0.035, py = H * 0.26 - cy * 0.035;
  const ph = hue + 150;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = `hsl(${ph + 30},60%,70%)`; ctx.lineWidth = pr * 0.09;
  ctx.beginPath(); ctx.ellipse(px, py, pr * 1.7, pr * 0.42, -0.35, Math.PI * 0.02, Math.PI * 0.98); ctx.stroke();
  const pg = ctx.createRadialGradient(px - pr * 0.35, py - pr * 0.35, pr * 0.1, px, py, pr);
  pg.addColorStop(0, `hsl(${ph},60%,62%)`);
  pg.addColorStop(1, `hsl(${ph + 20},55%,24%)`);
  ctx.fillStyle = pg;
  ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(px - pr, py - pr * 0.35, pr * 2, pr * 0.16);
  ctx.fillRect(px - pr, py + pr * 0.15, pr * 2, pr * 0.24);
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(px, py, pr * 1.7, pr * 0.42, -0.35, Math.PI * 1.02, Math.PI * 1.98, true); ctx.stroke();
  ctx.restore();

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
function drawAstronaut(thrust, shieldOn, suit = '#fff') {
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
  ctx.fillStyle = suit;
  ctx.beginPath(); ctx.arc(3, -15, 5, 0, TAU); ctx.fill(); ctx.stroke();                  // hands
  ctx.beginPath(); ctx.arc(3, 15, 5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-2, 0, 12, 15, 0, 0, TAU); ctx.fill(); ctx.stroke();       // body
  ctx.fillStyle = suit === '#fff' ? '#ff8a5c' : '#fff';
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
  ctx.fillStyle = 'rgba(213,222,239,0.20)';
  ctx.beginPath(); ctx.arc(0, 0, br, 0, TAU); ctx.fill();
  ctx.lineCap = 'round';
  for (let i = 0; i < ST.GATES; i++) {
    const c = (i + 0.5) * TAU / ST.GATES, h = TAU / ST.GATES / 2 - ST.GATE_HALF;
    ctx.strokeStyle = INK; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(0, 0, br, c - h, c + h); ctx.stroke();
    ctx.strokeStyle = '#f4f6fb'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, 0, br, c - h, c + h); ctx.stroke();
    const g = i * TAU / ST.GATES;
    ctx.strokeStyle = 'rgba(126,229,138,0.75)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, br, g - ST.GATE_HALF + 0.05, g + ST.GATE_HALF - 0.05); ctx.stroke();
  }
  // glints sliding along the bubble edge
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const a = time * 0.3 + i * Math.PI;
    ctx.beginPath(); ctx.arc(0, 0, br - 9, a, a + 0.35); ctx.stroke();
  }

  // tubes and built modules
  ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
  S.modules.forEach((id, i) => {
    const p = padPos(i);
    ctx.strokeStyle = INK; ctx.lineWidth = 20;
    ctx.beginPath(); ctx.moveTo(p.x * 0.66, p.y * 0.66); ctx.lineTo(p.x * 0.8, p.y * 0.8); ctx.stroke();
    ctx.strokeStyle = '#c3cbdc'; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(p.x * 0.66, p.y * 0.66); ctx.lineTo(p.x * 0.8, p.y * 0.8); ctx.stroke();
  });
  S.modules.forEach((id, i) => {
    const m = MODULES[i], p = padPos(i);
    ctx.fillStyle = 'rgba(8,12,40,0.3)';
    ctx.beginPath(); ctx.arc(p.x + 4, p.y + 6, 33, 0, TAU); ctx.fill();
    ctx.fillStyle = m.color; ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(p.x, p.y, 32, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(p.x - 9, p.y - 10, 12, 0, TAU); ctx.fill();
    const spin = m.id === 'gate' ? time * 2 : m.id === 'radar' ? Math.sin(time * 1.2) * 0.5 : 0;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(spin); emoji(m.icon, 0, 0, 30); ctx.restore();
    // status light
    ctx.fillStyle = Math.sin(time * 3 + i) > 0 ? '#7ee58a' : '#2c7a3a';
    ctx.beginPath(); ctx.arc(p.x + 22, p.y - 22, 4, 0, TAU); ctx.fill();
  });

  // open hub in the middle of the deck
  ctx.fillStyle = '#dfe6f5'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, 84, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#ffb59a'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, 50, 0, TAU); ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 + time * 0.25;
    ctx.fillStyle = '#6fd8ff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 82, Math.sin(a) * 82, 5, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#ffd84d'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.fill(); ctx.stroke();
  emoji('📦', 0, 0, 15);

  // next building site
  const n = nextModule();
  if (n && mode !== 'done') {
    const { m, pos: p } = n, cost = modCost(m);
    let need = 0, got = 0;
    for (const id in cost) { need += cost[id]; got += Math.min(cost[id], S.pad[id] || 0); }
    const ready = canAffordNext();
    const pulse = 1 + Math.sin(time * (ready ? 8 : 4)) * (ready ? 0.1 : 0.05);
    ctx.fillStyle = ready ? 'rgba(126,229,138,0.3)' : 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.arc(p.x, p.y, 34 * pulse, 0, TAU); ctx.fill();
    ctx.strokeStyle = ready ? '#7ee58a' : '#fff'; ctx.lineWidth = 4;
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
    label(ready ? '🏗️ ' + t('buildReady') : t('mod_' + (m.key || m.id)), p.x, ly + (ready ? Math.sin(time * 8) * 2 : 0), 14, ready ? '#9cf5a6' : '#ffe27a');
    rows.forEach((id, i) => {
      const left = cost[id] - (S.pad[id] || 0);
      label(MATS[id].icon + ' ' + left, p.x, ly + 19 * (i + 1), 15, S.mats[id] >= left ? '#9cf5a6' : S.mats[id] > 0 ? '#fff' : '#ffb3b3');
    });
  }
}

function drawRock(r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.fillStyle = 'rgba(8,12,40,0.28)';
  ctx.beginPath(); ctx.arc(4, 6, r.r * 0.95, 0, TAU); ctx.fill();
  ctx.rotate(r.rot);
  ctx.beginPath();
  for (let i = 0; i < r.shape.length; i++) {
    const a = i * TAU / r.shape.length, d = r.r * r.shape[i];
    if (i) ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d); else ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fillStyle = '#4a2f3d'; ctx.strokeStyle = '#ff5a36'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ff8a3c';
  ctx.beginPath(); ctx.arc(-r.r * 0.15, -r.r * 0.45, r.r * 0.28, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ff5a36';
  ctx.beginPath(); ctx.arc(-r.r * 0.3, -r.r * 0.1, r.r * 0.2, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(r.r * 0.3, r.r * 0.3, r.r * 0.15, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(r.r * 0.3, -r.r * 0.35, r.r * 0.1, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawFoe(e) {
  if (e.state === 'dead') return;
  const angry = e.state === 'chase' || e.state === 'aim' || e.state === 'dash';
  if (e.state === 'aim') {
    // the line the dasher is about to take
    ctx.strokeStyle = `rgba(255,120,80,${0.35 + 0.35 * Math.sin(time * 30)})`; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.setLineDash([14, 12]);
    ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + e.ax * 430, e.y + e.ay * 430); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.fillStyle = 'rgba(8,12,40,0.28)';
  ctx.beginPath(); ctx.arc(3, 6, 20, 0, TAU); ctx.fill();
  ctx.beginPath();
  const spikes = e.type === 'dash';
  for (let i = 0; i <= 16; i++) {
    const a = i * TAU / 16;
    const d = spikes ? (i % 2 ? 15 : 24 + Math.sin(e.wob) * 2) : 21 + Math.sin(a * 4 + e.wob) * 3;
    if (i) ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d); else ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fillStyle = e.state === 'stun' ? '#b9c2d6' : spikes ? (angry ? '#ff7b3a' : '#ffb347') : angry ? '#ff7676' : '#8fe56b';
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
  ctx.fill(); ctx.stroke();
  const a = Math.atan2(player.y - e.y, player.x - e.x);
  for (const sx of [-7, 7]) {
    ctx.fillStyle = '#fff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(sx, -3, spikes ? 5 : 6.5, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(sx + Math.cos(a) * 2.2, -3 + Math.sin(a) * 2.2, 2.6, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  ctx.beginPath();
  if (angry) ctx.arc(0, 13, 6, Math.PI * 1.15, Math.PI * 1.85); else ctx.arc(0, 6, 6, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  if (angry) label('!', 0, -38, 22, '#ffe27a');
  if (e.state === 'stun') emoji('💫', 0, -30, 18);
  ctx.restore();
}

// what the small arrow next to the astronaut points at
function guideTarget() {
  if (canAffordNext()) { const n = nextModule(); return { x: n.pos.x, y: n.pos.y, icon: '🏗️' }; }
  const m = S.missions.find(q => q.tut && (q.type === 'collect' || q.type === 'gift'));
  if (!m) return null;
  let best = null, bd = 1e9;
  for (const it of items) {
    if (m.type === 'gift' ? it.kind !== 'curio' : (it.kind !== 'mat' || it.id !== m.mat)) continue;
    const d = dist(it.x, it.y, player.x, player.y);
    if (d < bd) { bd = d; best = it; }
  }
  return best ? { x: best.x, y: best.y, icon: m.type === 'gift' ? '🎁' : MATS[m.mat].icon } : null;
}

function drawWorld() {
  // decaying trauma, squared, sampled from summed sines: a shake that always ends
  const s = trauma * trauma * S.shake;
  ctx.save();
  ctx.translate(W / 2 + 14 * s * Math.sin(shakeT * 1.7), H / 2 + 10 * s * Math.sin(shakeT * 2.3));
  ctx.rotate(0.03 * s * Math.sin(shakeT * 1.1));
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
    // a little twinkle now and then
    const tw = Math.sin(time * 3 + it.bob * 5);
    if (tw > 0.86) {
      const k = (tw - 0.86) / 0.14 * 5;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(it.x + 10, it.y + by - 10 - k); ctx.lineTo(it.x + 11.5, it.y + by - 10); ctx.lineTo(it.x + 10, it.y + by - 10 + k);
      ctx.lineTo(it.x + 8.5, it.y + by - 10); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(it.x + 10 - k, it.y + by - 10); ctx.lineTo(it.x + 10, it.y + by - 11.5); ctx.lineTo(it.x + 10 + k, it.y + by - 10);
      ctx.lineTo(it.x + 10, it.y + by - 8.5); ctx.closePath(); ctx.fill();
    }
  }

  for (const r of rocks) if (!(r.dead > 0) && vis(r.x, r.y, r.r)) drawRock(r);
  drawExtras((x, y) => [x, y, 0], q => vis(q[0], q[1], 330), 1);
  for (const e of foes) if (vis(e.x, e.y, 440)) drawFoe(e);

  for (const b of bullets) {
    ctx.fillStyle = '#fff36b'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(b.x, b.y, 6, 0, TAU); ctx.fill(); ctx.stroke();
  }

  if (has('drone')) emoji('🛸', drone.x, drone.y + Math.sin(time * 6) * 2, 24);

  // particles
  for (const p of parts) {
    const k = p.t / p.life;
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - k * 0.6), 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const mate of crewed()) {
    if (mate.cut || (mate.inv > 0 && Math.floor(time * 16) % 2)) continue;
    ctx.save();
    ctx.translate(mate.x, mate.y); ctx.rotate(mate.ang);
    drawAstronaut(mate.thrust, mate.shield > 0, MATE_COLORS[mate.slot]);
    ctx.restore();
    if (mate.buildT > 0) emoji('🔨', mate.x + 14, mate.y - 30 + Math.sin(time * 22) * 5, 20);
  }

  // player
  if (mode !== 'cut') {
    const out = Math.hypot(player.x, player.y) > bubbleR();
    if (mode === 'play' && out) {
      // oxygen ring right around the astronaut, so the eyes can stay on the action
      const frac = clamp(player.o2 / maxO2(), 0, 1);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(8,12,40,0.55)'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(player.x, player.y, 33, 0, TAU); ctx.stroke();
      ctx.strokeStyle = warn ? '#ff5252' : inZone ? '#ff8ad1' : '#35c8f5'; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(player.x, player.y, 33, -Math.PI / 2, -Math.PI / 2 + TAU * frac); ctx.stroke();
    }
    const g = mode === 'play' ? guideTarget() : null;
    if (g && dist(g.x, g.y, player.x, player.y) > 170) {
      const a = Math.atan2(g.y - player.y, g.x - player.x);
      const d = 58 + Math.sin(time * 6) * 4;
      ctx.save();
      ctx.translate(player.x + Math.cos(a) * d, player.y + Math.sin(a) * d);
      ctx.rotate(a);
      ctx.fillStyle = '#ffe27a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-5, -9); ctx.lineTo(-1, 0); ctx.lineTo(-5, 9); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
      emoji(g.icon, player.x + Math.cos(a) * (d + 22), player.y + Math.sin(a) * (d + 22), 16);
    }
    if (player.inv <= 0 || Math.floor(time * 16) % 2 === 0) {
      ctx.fillStyle = 'rgba(8,12,40,0.3)';
      ctx.beginPath(); ctx.ellipse(player.x + 4, player.y + 7, 16, 13, 0, 0, TAU); ctx.fill();
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(player.ang);
      ctx.scale(1 + 0.2 * player.pop, 1 - 0.12 * player.pop);       // squash and stretch on every pickup
      drawAstronaut(player.thrust && mode === 'play', player.shield > 0);
      ctx.restore();
      if (player.buildT > 0) {
        ctx.save();
        ctx.translate(player.x + 14, player.y - 24);
        ctx.rotate(-0.6 + Math.sin(time * 22) * 0.6);
        emoji('🔨', 0, -6, 20);
        ctx.restore();
      }
    }
    if (combo >= 3 && mode === 'play') {
      const pulse = 1 + player.pop * 0.3;
      label('×' + combo, player.x, player.y + 48, 16 * pulse, combo >= 20 ? '#ff8a5c' : combo >= 10 ? '#ffb86b' : '#ffe27a');
      ctx.fillStyle = 'rgba(8,12,40,0.5)'; rrect(player.x - 18, player.y + 60, 36, 5, 2.5); ctx.fill();
      ctx.fillStyle = '#ffb86b'; rrect(player.x - 18, player.y + 60, 36 * clamp(comboT / 2.6, 0, 1), 5, 2.5); ctx.fill();
    }
  }

  // effects
  for (const f of fx) {
    if (f.t < 0) continue;
    const k = f.t / f.life;
    if (f.type === 'text') {
      const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.55 : 1.15 - Math.min(0.15, k - 0.15);
      ctx.globalAlpha = 1 - k * k;
      label(f.text, f.x + f.dx * k, f.y - (1 - Math.pow(1 - k, 2)) * 38, f.size * pop, f.color);
      ctx.globalAlpha = 1;
    } else if (f.type === 'beam') {
      const e = k * k;
      const x = f.sx + (f.tx - f.sx) * e, y = f.sy + (f.ty - f.sy) * e;
      ctx.strokeStyle = 'rgba(160,240,255,' + (0.5 * (1 - k)) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(f.sx, f.sy); ctx.lineTo(x, y); ctx.stroke();
      emoji(f.icon, x, y, 16);
    } else if (f.type === 'ring') {
      ctx.strokeStyle = f.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(f.x, f.y, 20 + (1 - Math.pow(1 - k, 3)) * 90, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

// ----- 3D view: the scene is drawn by view3d.js, text and markers go on top here
function use3D() { return S.view !== '2d' && !!window.View3D && window.View3D.ok; }
const isEgo = () => S.view === 'ego' && use3D() && (mode === 'play' || mode === 'done');
const egoNow = () => isEgo() && showK() < 0.35;       // while the station is shown off, the camera leaves the helmet

function setView(v) {
  if (v !== '2d' && !(window.View3D && window.View3D.ok)) { toast(t('noGL')); return; }
  S.view = v;
  joy = null; look2 = null;
  look.yaw = player.ang; look.pitch = PITCH0;
  if (v !== 'ego' && document.pointerLockElement) document.exitPointerLock();
  updateViewButton();
  save();
  if (v === 'ego' && !S.hints.ego) hint('ego' + (matchMedia('(pointer: coarse)').matches ? 'Touch' : '')); else if (mode === 'play' && !paused) toast(t('view') + ': ' + t('view_' + v), 1400);
}
function updateViewButton() { document.body.classList.toggle('ego', S.view === 'ego'); $('btnView').textContent = t('viewShort_' + S.view); }

function toScreen(x, y, h = 0) {
  if (use3D()) return window.View3D.project(x, y, h);
  return [W / 2 + (x - cam.x) * zoom, H / 2 + (y - cam.y) * zoom, 0];
}

// what the title screen shows behind the menu: a finished station
const SHOW = { S: null };
function showcase() {
  if (!SHOW.S) {
    SHOW.S = Object.assign(freshState(), {
      sector: S.sector, modules: MODULES.map(m => m.id),
      crew: S.crew.length >= 4 ? S.crew : CREW.slice(0, 5).map(c => c.id),
      decor: DECOR.slice(0, 8).map(d => d.id), seen: S.seen
    });
  }
  return SHOW.S;
}

function render3D() {
  const V = window.View3D;
  const s = trauma * trauma * S.shake;
  const title = mode === 'title';
  V.render({
    W, H, zoom, time, mode, S: title ? showcase() : S, CREW, CURIOS, RARITY, MODULES, padPos, nextModule, modCost, canAffordNext,
    mates: title ? [] : crewed().filter(m => !m.cut), mateColors: MATE_COLORS,
    worldId, worldR: worldR(), bubbleR: title ? 308 : bubbleR(), cam, player, items, rocks, foes, zones, bullets, parts, drone,
    hasDrone: title || has('drone'), wrecks, worms, holes, falling, boss, sos, ship, event, airs, streams, storm, comet,
    ego: isEgo() ? { yaw: look.yaw, pitch: look.pitch, o2: player.o2 / maxO2(), secs: Math.ceil(player.o2), warn, bob: S.shake } : null,
    show: showK(), buildShow, showT: showDur - buildShow, star: S.won > S.galaxy && S.sector === STAR_SECTOR, won: S.won, buildPos, reduceFlash: S.reduceFlash,
    cut: mode === 'cut' ? { t: cutT, F: CUT_F, A: CUT_A, B: CUT_B, END: CUT_END } : null,
    shake: { x: 14 * s * Math.sin(shakeT * 1.7) / zoom, y: 10 * s * Math.sin(shakeT * 2.3) / zoom, roll: 0.03 * s * Math.sin(shakeT * 1.1) }
  });
}

// screen direction towards a place that is out of sight; in first person "up" means straight ahead
const egoAngle = (x, y) => Math.atan2(y - player.y, x - player.x) - look.yaw - Math.PI / 2;

// a line on the play plane; in first person the part behind the helmet is cut off
function groundLine(P, x0, y0, x1, y1, h) {
  if (egoNow()) {
    const c = Math.cos(look.yaw), n = Math.sin(look.yaw), f = (x, y) => (x - player.x) * c + (y - player.y) * n - 14;
    const a = f(x0, y0), b = f(x1, y1);
    if (a <= 0 && b <= 0) return false;
    if (a <= 0) { const u = a / (a - b); x0 += (x1 - x0) * u; y0 += (y1 - y0) * u; }
    if (b <= 0) { const u = b / (b - a); x1 += (x0 - x1) * u; y1 += (y0 - y1) * u; }
  }
  const a = P(x0, y0, h), b = P(x1, y1, h);
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  return true;
}

function drawWorld3D() {
  const V = window.View3D;
  render3D();
  if (mode === 'title') return;
  const k = V.ppu;                                  // screen pixels per world unit near the astronaut
  const ego = egoNow();
  const P = (x, y, h = 0) => { const q = V.project(x, y, h); return ego && q[2] >= 1 ? [-9999, -9999, 2] : q; };
  const on = q => q[2] < 1 && q[0] > -80 && q[0] < W + 80 && q[1] > -80 && q[1] < H + 80;

  for (const z of zones) {
    const q = P(z.x, z.y, 30);
    if (on(q)) { ctx.globalAlpha = 0.75; emoji('☢️', q[0], q[1], 40 * k); ctx.globalAlpha = 1; }
  }

  drawExtras(P, on, k);

  // next building site: name and what is still missing
  const n = nextModule();
  if (n && mode !== 'done') {
    const { m, pos: p } = n, cost = modCost(m);
    const ready = canAffordNext();
    const q = P(p.x, p.y, 0);
    ctx.globalAlpha = 0.9; emoji(m.icon, q[0], q[1] - 6 * k, 30 * k); ctx.globalAlpha = 1;
    const rows = Object.keys(cost).filter(id => (S.pad[id] || 0) < cost[id]);
    const fs = clamp(15 * k, 12, 18);
    const up = q[1] < H / 2 - 20;
    let ly = up ? q[1] - 46 * k - (rows.length + 0.4) * fs * 1.3 : q[1] + 50 * k;
    label(ready ? '🏗️ ' + t('buildReady') : t('mod_' + (m.key || m.id)), q[0], ly + (ready ? Math.sin(time * 8) * 2 : 0), fs, ready ? '#9cf5a6' : '#ffe27a');
    rows.forEach((id, i) => {
      const left = cost[id] - (S.pad[id] || 0);
      label(MATS[id].icon + ' ' + left, q[0], ly + fs * 1.3 * (i + 1), fs, S.mats[id] >= left ? '#9cf5a6' : S.mats[id] > 0 ? '#fff' : '#ffb3b3');
    });
  }

  for (const e of foes) {
    if (e.state === 'dead') continue;
    const q = P(e.x, e.y, 52);
    if (!on(q)) continue;
    if (e.state === 'aim') {
      ctx.strokeStyle = `rgba(255,120,80,${0.4 + 0.35 * Math.sin(time * 30)})`; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.setLineDash([14, 12]);
      groundLine(P, e.x, e.y, e.x + e.ax * 430, e.y + e.ay * 430, 6);
      ctx.setLineDash([]);
    }
    if (e.state === 'chase' || e.state === 'aim' || e.state === 'dash') label('!', q[0], q[1], 22, '#ffe27a');
    if (e.state === 'stun') emoji('💫', q[0], q[1], 18);
  }

  if (mode !== 'cut') {
    const c = ego ? [W / 2, H - 78] : P(player.x, player.y, 24);        // first person: a compass at the bottom
    const out = Math.hypot(player.x, player.y) > bubbleR();
    const R = ego ? 30 : 40 * k;
    if (ego && mode === 'play') { ctx.fillStyle = 'rgba(10,20,50,0.55)'; ctx.beginPath(); ctx.arc(c[0], c[1], R + 12, 0, TAU); ctx.fill(); label(Math.ceil(player.o2) + '', c[0], c[1], 22, warn ? '#ff8080' : '#fff'); }
    if (mode === 'play' && (out || ego)) {
      const frac = clamp(player.o2 / maxO2(), 0, 1);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(8,12,40,0.55)'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(c[0], c[1], R, 0, TAU); ctx.stroke();
      ctx.strokeStyle = warn ? '#ff5252' : inZone ? '#ff8ad1' : '#35c8f5'; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(c[0], c[1], R, -Math.PI / 2, -Math.PI / 2 + TAU * frac); ctx.stroke();
    }
    const g = mode === 'play' ? guideTarget() : null;
    if (g && dist(g.x, g.y, player.x, player.y) > 170) {
      const tq = P(g.x, g.y, 0), pq = P(player.x, player.y, 0);
      const a = ego ? egoAngle(g.x, g.y) : Math.atan2(tq[1] - pq[1], tq[0] - pq[0]);
      const d = R + 22 + Math.sin(time * 6) * 4;
      ctx.save();
      ctx.translate(c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d);
      ctx.rotate(a);
      ctx.fillStyle = '#ffe27a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-5, -9); ctx.lineTo(-1, 0); ctx.lineTo(-5, 9); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
      emoji(g.icon, c[0] + Math.cos(a) * (d + 22), c[1] + Math.sin(a) * (d + 22), 16);
    }
    if (combo >= 3 && mode === 'play') {
      const pulse = 1 + player.pop * 0.3;
      const y = ego ? c[1] - R - 62 : c[1] + R + 16;
      label('×' + combo, c[0], y, 16 * pulse, combo >= 20 ? '#ff8a5c' : combo >= 10 ? '#ffb86b' : '#ffe27a');
      ctx.fillStyle = 'rgba(8,12,40,0.5)'; rrect(c[0] - 18, y + 12, 36, 5, 2.5); ctx.fill();
      ctx.fillStyle = '#ffb86b'; rrect(c[0] - 18, y + 12, 36 * clamp(comboT / 2.6, 0, 1), 5, 2.5); ctx.fill();
    }
  }

  if (ego && mode === 'play') drawThreats();

  for (const f of fx) {
    if (f.t < 0) continue;
    const u = f.t / f.life;
    if (f.type === 'text') {
      let q = P(f.x + f.dx * u, f.y, 40);
      if (ego && (!on(q) || dist(f.x, f.y, player.x, player.y) < 90)) q = [W / 2 + f.dx * 3, H * 0.6, 0];     // right at the helmet
      const pop = u < 0.15 ? 0.6 + (u / 0.15) * 0.55 : 1.15 - Math.min(0.15, u - 0.15);
      ctx.globalAlpha = 1 - u * u;
      label(f.text, q[0], q[1] - (1 - Math.pow(1 - u, 2)) * 38, f.size * pop, f.color);
      ctx.globalAlpha = 1;
    } else if (f.type === 'beam') {
      const e = u * u;
      const a = ego && dist(f.sx, f.sy, player.x, player.y) < 90 ? [W / 2, H * 0.8] : P(f.sx, f.sy, 16), b = P(f.sx + (f.tx - f.sx) * e, f.sy + (f.ty - f.sy) * e, 16 + Math.sin(u * Math.PI) * 60);
      if (ego && (!on(b) || !on(a))) continue;
      ctx.strokeStyle = 'rgba(160,240,255,' + (0.5 * (1 - u)) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      emoji(f.icon, b[0], b[1], 16);
    } else if (f.type === 'ring') {
      const q = P(f.x, f.y, 10), r = (20 + (1 - Math.pow(1 - u, 3)) * 90) * k;
      ctx.strokeStyle = f.color; ctx.globalAlpha = 1 - u; ctx.lineWidth = 6 * (1 - u) + 1;
      ctx.beginPath(); ctx.ellipse(q[0], q[1], r, r * 0.86, 0, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

// labels for wrecks, wormholes, lost astronauts and the guardian, shared by both views
// first person: red marks on the visor for dangers beside and behind
function drawThreats() {
  if (Math.hypot(player.x, player.y) < bubbleR()) return;
  const R = Math.min(W, H) * 0.34, mark = (x, y, far) => {
    const d = dist(x, y, player.x, player.y);
    if (d > far) return;
    let a = egoAngle(x, y) + Math.PI / 2;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(a) < 0.45) return;                        // in plain sight
    ctx.strokeStyle = `rgba(255,70,70,${0.35 + 0.6 * (1 - d / far)})`; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(W / 2, H / 2, R, a - Math.PI / 2 - 0.13, a - Math.PI / 2 + 0.13); ctx.stroke();
  };
  for (const r of rocks) if (!(r.dead > 0)) mark(r.x, r.y, 190);
  for (const e of foes) if (['chase', 'aim', 'dash'].includes(e.state)) mark(e.x, e.y, 520);
  if (boss && boss.state !== 'idle') mark(boss.x, boss.y, 700);
}

const MATE_COLORS = ['#ffd84d', '#7fd6ff', '#8de38a', '#d7a3ff'];      // by slot, the same on every device
function drawMates(P) { if (mode === 'play') for (const m of crewed()) drawMate(P, m); }
function drawMate(P, mate) {
  const MATE_COLOR = MATE_COLORS[mate.slot];
  const q = P(mate.x, mate.y, 62), flat = !use3D(), s = flat ? 1 / zoom : 1;       // the flat view draws in world units
  const sc = flat ? toScreen(mate.x, mate.y) : q;
  if (sharing === mate && !mate.cut) {                            // the air hose between the two
    const a = egoNow() ? [W / 2, H * 0.8] : P(player.x, player.y, 26), b = P(mate.x, mate.y, 26);
    ctx.strokeStyle = 'rgba(141,243,224,0.85)'; ctx.lineWidth = 4 * s; ctx.setLineDash([10 * s, 8 * s]); ctx.lineDashOffset = -time * 40 * s;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
  }
  const tag = (mate.cut ? '🚑 ' : mate.away ? '⏸️ ' : '') + mateName(mate);
  if (sc[0] > 30 && sc[0] < W - 30 && sc[1] > 90 && sc[1] < H - 20 && !(q[2] >= 1)) {
    if (mate.cut) return;
    const y = (flat ? q[1] - 40 : q[1] - 8) - (mates.length > 1 && mate.slot % 3 === 0 ? 17 * s : 0);      // two heights, so names side by side stay readable
    label(tag, q[0], y, 14 * (flat ? Math.max(1, s) : 1), MATE_COLOR);
    if (!inStation(mate.x, mate.y) && !mate.away) {
      const w = 40 * s, h = 6 * s;
      ctx.fillStyle = 'rgba(8,12,40,0.6)'; rrect(q[0] - w / 2, y + 10 * s, w, h, h / 2); ctx.fill();
      ctx.fillStyle = mate.o2 < 0.25 ? '#ff5252' : '#35c8f5'; rrect(q[0] - w / 2, y + 10 * s, Math.max(h, w * mate.o2), h, h / 2); ctx.fill();
    }
    return;
  }
  if (inStation(player.x, player.y) && inStation(mate.x, mate.y)) return;
  const a = egoNow() ? egoAngle(mate.x, mate.y) : Math.atan2(mate.y - player.y, mate.x - player.x);
  const r = Math.min((W / 2 - 60) / Math.max(0.01, Math.abs(Math.cos(a))), (H / 2 - 150) / Math.max(0.01, Math.abs(Math.sin(a))));
  ctx.save();
  if (flat) ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const x = W / 2 + Math.cos(a) * r, y = H / 2 + Math.sin(a) * r;
  label(tag, x, y, 14, mate.o2 < 0.25 && !mate.cut ? '#ff9c9c' : MATE_COLOR);
  if (!mate.cut) label(Math.round(dist(mate.x, mate.y, player.x, player.y) / 10) * 10 + ' m', x, y + 16, 13, '#fff');
  ctx.restore();
}

function drawExtras(P, on, k) {
  drawMates(P);
  if (!use3D()) {
    for (const s of streams) {
      ctx.strokeStyle = 'rgba(120,220,255,0.6)'; ctx.lineWidth = 6 * k; ctx.lineCap = 'round';
      const c = Math.cos(s.ang), n = Math.sin(s.ang);
      for (let i = 0; i < 9; i++) {
        const u = ((i / 9 + time * 0.25) % 1 - 0.5) * s.len, a = P(s.x + c * u - n * 45 - c * 35, s.y + n * u + c * 45 - n * 35), b = P(s.x + c * u, s.y + n * u), d = P(s.x + c * u + n * 45 - c * 35, s.y + n * u - c * 45 - n * 35);
        if (on(b)) { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(d[0], d[1]); ctx.stroke(); }
      }
    }
    for (const a of airs) { const q = P(a.x, a.y); if (!(a.wait > 0) && on(q)) emoji('🫧', q[0], q[1], 56 * k); }
    for (const s of storm) {
      const q = P(s.x, s.y);
      ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(q[0], q[1], 62 * k, 0, TAU); ctx.stroke();
      emoji('☄️', q[0], q[1] - (1.4 - s.t) * 300 * k, 34 * k);
    }
    if (comet) { const q = P(comet.x, comet.y); emoji('💫', q[0], q[1], 60 * k); }
  }
  if (comet) {
    const q = P(comet.x, comet.y, 10);
    if (comet.prog > 0) { ctx.strokeStyle = '#8df3ff'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(q[0], q[1], 62 * k, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, comet.prog)); ctx.stroke(); }
    if (!on(q) && mode === 'play') {
      const a = egoNow() ? egoAngle(comet.x, comet.y) : Math.atan2(comet.y - player.y, comet.x - player.x);
      const r = Math.min((W / 2 - 44) / Math.max(0.01, Math.abs(Math.cos(a))), (H / 2 - 130) / Math.max(0.01, Math.abs(Math.sin(a))));
      label('💫 ' + Math.round(dist(comet.x, comet.y, player.x, player.y) / 10) * 10 + ' m', W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r, 16, '#8df3ff');
    }
  }
  for (const w of wrecks) {
    if (w.wait > 0) continue;
    const q = P(w.x, w.y, 20);
    if (!on(q)) continue;
    if (!use3D()) emoji('🛰️', q[0], q[1], 54 * k);
    if (w.prog > 0) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(8,12,40,0.6)'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.arc(q[0], q[1], 58 * k, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(q[0], q[1], 58 * k, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(w.prog, 0, 1)); ctx.stroke();
      emoji('🔧', q[0], q[1] - 70 * k, 20);
    }
  }
  if (!use3D()) {
    for (const w of worms) { const q = P(w.x, w.y); if (on(q)) emoji('🌀', q[0], q[1], 70 * k); }
    for (const h of holes) {
      const q = P(h.x, h.y);
      if (!on(q)) continue;
      ctx.strokeStyle = 'rgba(255,170,90,0.4)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(q[0], q[1], 330 * k, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#000'; ctx.strokeStyle = '#ffb45c'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(q[0], q[1], 34 * k, 0, TAU); ctx.fill(); ctx.stroke();
    }
    for (const f of falling) { const q = P(f.x, f.y); if (on(q)) emoji('🌠', q[0], q[1], 28); }
    if (ship) { const q = P(ship.x, ship.y); emoji('🚚', q[0], q[1], 60 * k); }
    if (sos) { const q = P(sos.x, sos.y); if (on(q)) emoji('🧑‍🚀', q[0], q[1], 34 * k); }
    if (boss) { const q = P(boss.x, boss.y); if (on(q)) emoji('🐙', q[0], q[1], 110 * k); }
  }
  if (boss) {
    const e = boss, q = P(e.x, e.y, 60);
    if (e.state === 'aim') {
      ctx.strokeStyle = `rgba(255,90,120,${S.reduceFlash ? 0.5 : 0.4 + 0.3 * Math.sin(time * 26)})`; ctx.lineWidth = 60 * k; ctx.lineCap = 'round';
      groundLine(P, e.x, e.y, e.x + e.ax * 640, e.y + e.ay * 640, 6);
    }
    if (on(q)) {
      label('💜'.repeat(e.hp) + '🖤'.repeat(3 - e.hp), q[0], q[1] - 58 * k, 20);
      if (e.state === 'stun') emoji('💫', q[0], q[1] - 30 * k, 34);
    }
  }
  if (sos) {
    const q = P(sos.x, sos.y, 50);
    if (sos.follow) label(t('crew_' + sos.crew.id), q[0], q[1] - 14, 14, sos.crew.color);
    else if (mode === 'play') {
      // edge pointer, so the signal can be followed from anywhere
      const c = P(player.x, player.y, 0), z = P(sos.x, sos.y, 0);
      if (z[0] < 40 || z[0] > W - 40 || z[1] < 120 || z[1] > H - 40) {
        const a = egoNow() ? egoAngle(sos.x, sos.y) : Math.atan2(sos.y - player.y, sos.x - player.x);
        const r = Math.min((W / 2 - 44) / Math.max(0.01, Math.abs(Math.cos(a))), (H / 2 - 130) / Math.max(0.01, Math.abs(Math.sin(a))));
        label('🆘 ' + Math.round(dist(sos.x, sos.y, player.x, player.y) / 10) * 10 + ' m', W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r, 15, '#ffb3b3');
      } else label('🆘', z[0], z[1] - 60 * k, 20 + Math.sin(time * 6) * 2);
    }
  }
}

function drawBanner() {
  const b = banners[0];
  if (!b) return;
  const life = banners.length > 3 ? 0.95 : 1.8;
  const k = b.t / life;
  // overshoot on the way in, plain fade on the way out
  const inK = clamp(b.t / 0.22, 0, 1);
  const m = inK - 1;
  const sc = 1 + 2.70158 * m * m * m + 1.70158 * m * m;
  const alpha = k > 0.82 ? 1 - (k - 0.82) / 0.18 : 1;
  const size = clamp(W / 22, 16, 24);
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  const side = W < 600 && mode === 'play' ? 62 : 0;        // keep clear of the buttons on phones
  ctx.translate((W - side) / 2, Math.max(W < 600 ? 262 : 150, H * 0.24));
  ctx.scale(sc, sc);
  ctx.font = '800 ' + size + 'px ' + FONT;
  const tw = Math.max(ctx.measureText(b.title).width, b.sub ? ctx.measureText(b.sub).width * 0.8 : 0);
  const w = Math.min(W - 24 - side, tw + size * 3.6), h = size * (b.sub ? 3.1 : 2.2);
  ctx.fillStyle = 'rgba(8,12,40,0.35)'; rrect(-w / 2 + 3, -h / 2 + 6, w, h, h / 2.4); ctx.fill();
  ctx.fillStyle = '#fff8ea'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  rrect(-w / 2, -h / 2, w, h, h / 2.4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = b.color;
  ctx.beginPath(); ctx.arc(-w / 2 + h / 2, 0, h / 2 - 6, 0, TAU); ctx.fill(); ctx.stroke();
  emoji(b.icon, -w / 2 + h / 2, 0, size * 1.25);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  ctx.font = '800 ' + size + 'px ' + FONT;
  ctx.fillText(b.title, -w / 2 + h + 2, b.sub ? -size * 0.5 : 0, w - h - 14);
  if (b.sub) {
    ctx.font = '800 ' + size * 0.8 + 'px ' + FONT;
    ctx.fillStyle = '#5a6384';
    ctx.fillText(b.sub, -w / 2 + h + 2, size * 0.62, w - h - 14);
  }
  ctx.restore();
}

function drawOverlay() {
  if (mode === 'done' && buildShow > 0 && donePanel() === 'finale') {
    const k = clamp((showDur - buildShow - 2.2) / 0.8, 0, 1), fs = clamp(W / 15, 24, 54);
    ctx.globalAlpha = k;
    label(t('starLit'), W / 2, H * 0.86, fs, '#ffd84d');
    label(t('starLitSub'), W / 2, H * 0.86 + fs * 1.05, fs * 0.5, '#fff');
    ctx.globalAlpha = 1;
    return;
  }
  // soft vignette keeps the eye in the middle
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
  vg.addColorStop(0, 'rgba(4,6,24,0)');
  vg.addColorStop(1, 'rgba(4,6,24,0.5)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

  // danger tint
  if (inZone || warn) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
    const a = S.reduceFlash ? 0.3 : 0.3 + Math.sin(time * 7) * 0.12;
    g.addColorStop(0, 'rgba(255,40,60,0)');
    g.addColorStop(1, warn ? `rgba(255,40,60,${a})` : `rgba(255,80,200,${a * 0.7})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (flash > 0) { ctx.fillStyle = `rgba(${flashColor},${flash})`; ctx.fillRect(0, 0, W, H); }

  // arrow home with travel time
  const ego = egoNow();
  let [sx, sy, sz] = toScreen(0, 0);
  if (ego && sz >= 1) sx = -9999;
  if (ego && sx >= 40 && sx <= W - 40 && Math.hypot(player.x, player.y) > bubbleR()) {        // the station is in sight: name it
    const q = toScreen(0, 0, 190), secs = Math.ceil(Math.max(0, Math.hypot(player.x, player.y) - bubbleR()) / speed());
    label('🏠 ' + secs + ' s', q[0], Math.max(130, q[1]), 16, warn ? '#ffb3b3' : '#fff');
  }
  const m = 46, top = 150;
  if (ego && Math.hypot(player.x, player.y) < bubbleR()) { /* already home */ }
  else if (sx < m || sx > W - m || (!ego && (sy < top || sy > H - m))) {
    const a = ego ? egoAngle(0, 0) : Math.atan2(sy - H / 2, sx - W / 2);
    const k = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - top + 40) / Math.abs(Math.sin(a) || 1e-6));
    const ax = W / 2 + Math.cos(a) * (ego ? 78 : k), ay = ego ? H - 78 + Math.sin(a) * 62 : H / 2 + Math.sin(a) * k;      // first person: next to the compass
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(a);
    ctx.fillStyle = warn ? '#ff5252' : '#6fd8ff'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-8, -15); ctx.lineTo(-2, 0); ctx.lineTo(-8, 15); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
    const secs = Math.ceil(Math.max(0, Math.hypot(player.x, player.y) - bubbleR()) / speed());
    label('🏠 ' + secs + ' s', ego ? ax + (Math.cos(a) < 0 ? -48 : 48) : ax - Math.cos(a) * 44, ego ? ay : ay - Math.sin(a) * 34, 15, warn ? '#ffb3b3' : '#fff');
  }

  if (warn && (S.reduceFlash || Math.floor(time * 3) % 2 === 0)) {
    label('⚠️ ' + t('warnReturn'), W / 2, H * (ego ? 0.64 : 0.36), clamp(W / 16, 20, 34), '#ff6b6b');
  }

  // radar
  if (has('radar')) {
    const cx = 62, cy = ego ? Math.min(H - 70, 290) : H - 70, R = 50, range = 1700;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU);
    ctx.fillStyle = 'rgba(10,20,50,0.72)'; ctx.fill();
    ctx.clip();
    const rot = ego ? -look.yaw - Math.PI / 2 : 0, rc = Math.cos(rot), rs = Math.sin(rot);       // first person: ahead is up
    const px = (x, y) => { const dx = (x - player.x) / range * R, dy = (y - player.y) / range * R; return [cx + dx * rc - dy * rs, cy + dx * rs + dy * rc]; };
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
    for (const [list, c, r] of [[wrecks.filter(w => !(w.wait > 0)), '#ffd27a', 2.6], [worms, '#b98bff', 3.6], [holes, '#ff9d3c', 3.6], [boss ? [boss] : [], '#ff3b6b', 5], [sos ? [sos] : [], '#ffffff', 3.6]]) {
      ctx.fillStyle = c;
      for (const o of list) { const [x, y] = px(o.x, o.y); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
    }
    for (const m of crewed()) if (!m.cut) { const [x, y] = px(m.x, m.y); ctx.fillStyle = MATE_COLORS[m.slot]; ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill(); }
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

  drawBanner();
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
  ctx.fillStyle = S.reduceFlash ? '#4d7dff' : Math.floor(time * 3) % 2 ? '#4d7dff' : '#ff4d4d';   // rescue light
  ctx.beginPath(); ctx.arc(-4, -16, 5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawCutscene() {
  const u = Math.min(W, H) / 100;
  const cx = W / 2, cy = H / 2;
  const ease = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  let caption, fade = 0;
  const T1 = cutT - CUT_F;

  if (use3D()) {                                          // the film itself is drawn by view3d.js
    caption = cutT < CUT_F ? t('cut0') : cutT < CUT_A ? t('cut1') : cutT < CUT_B ? t('cut2') : t('cut3');
    for (const c of [CUT_A, CUT_B]) fade = Math.max(fade, 1 - Math.abs(cutT - c) / 0.4);
    fade = Math.max(fade, (cutT - (CUT_END - 0.35)) / 0.35);
    if (cutT < CUT_F) {                                   // sight narrows
      const k = clamp(cutT / CUT_F, 0, 1), m = Math.hypot(W, H) / 2;
      const g = ctx.createRadialGradient(cx, cy, m * (0.85 - 0.6 * k), cx, cy, m * (1.25 - 0.55 * k));
      g.addColorStop(0, 'rgba(4,6,24,0)'); g.addColorStop(1, `rgba(4,6,24,${0.95 * k})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  } else if (cutT < CUT_F) {
    drawSpace(cam.x * zoom, cam.y * zoom);
    drawWorld();
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(cutT * 2.2 + player.ang); ctx.scale(zoom * 1.3, zoom * 1.3);
    drawAstronaut(false, false);
    ctx.restore();
    emoji('💫', cx, cy - 46 + Math.sin(cutT * 6) * 4, 30);
    ctx.fillStyle = `rgba(4,6,24,${0.5 * cutT / CUT_F})`; ctx.fillRect(0, 0, W, H);
    caption = t('cut0');
  } else if (cutT < CUT_A) {
    // 1: the rescue rocket picks up the astronaut
    drawSpace(T1 * 60, 0);
    const k = ease((T1 - 0.3) / 1.6);
    const rx = -30 * u + (cx - 14 * u + 30 * u) * k;
    ctx.save();
    ctx.translate(cx + 4 * u, cy + Math.sin(cutT * 2) * u);
    ctx.rotate(cutT * 1.2); ctx.scale(u / 6, u / 6);
    drawAstronaut(false, false);
    ctx.restore();
    emoji('💫', cx + 4 * u, cy - 10 * u + Math.sin(cutT * 5) * u, 6 * u);
    drawRocket(rx, cy + 2 * u, u / 4.5, 0);
    caption = t('cut1');
    fade = Math.max(1 - T1 / 0.4, (cutT - (CUT_A - 0.35)) / 0.35);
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
  if (mode === 'cut') {
    if (use3D()) { document.getElementById('gl').style.display = 'block'; ctx.clearRect(0, 0, W, H); render3D(); }
    drawCutscene();
    return;
  }
  const gl = document.getElementById('gl');
  if (use3D()) {
    if (gl) gl.style.display = 'block';
    ctx.clearRect(0, 0, W, H);
    drawWorld3D();
  } else {
    if (gl) gl.style.display = 'none';
    drawSpace(cam.x * zoom, cam.y * zoom);
    drawWorld();
  }
  if (mode === 'play' || mode === 'done') drawOverlay();
}

// ---------------------------------------------------------------- main loop
function advance(dt, frozen) {
  if (mode === 'play' && !paused && !frozen) update(dt);
  else {
    if (net.on && mode !== 'done') updateAway(dt);       // co-op never stands still for the other one
    if (mode === 'cut') updateCut(dt);
    else if (mode === 'done' && !paused) updateDone(dt);
  }
  if (net.on) netTick(dt);
}
let last = performance.now();
function frame(now) {
  const real = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now; frameAt = performance.now();
  time += real;
  // shake, flash and banners run on real time, so they also settle during a hit-stop
  trauma = Math.max(0, trauma - 1.3 * real);
  shakeT += real * 30;
  flash = Math.max(0, flash - real * 2.6);
  if (banners.length && !paused) {
    banners[0].t += real;
    if (banners[0].t > (banners.length > 3 ? 0.95 : 1.8)) banners.shift();
  }
  advance(real, now < freezeUntil && !net.on);
  if (mode !== 'title') updateHud();
  render();
  requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => { if (document.hidden && S.started) { save(); Cloud.push(); } });
window.addEventListener('pagehide', () => { if (isGuest()) keepGuest(); else if (S.started) save(); Cloud.push(); if (window.Net) window.Net.close(); });

resize();
initStars();
offline = computeOffline();
genWorld();
applyLang();
setupNet();
setupCloud();
openPanel(net.invite ? 'coop' : 'title');
requestAnimationFrame(frame);

// small hook for automated checks
window.__game = {
  get state() { return S; },
  get player() { return player; },
  get mode() { return mode; },
  get cutT() { return cutT; },
  get combo() { return combo; },
  get banners() { return banners.length; },
  get items() { return items; },
  get counts() { return { items: items.length, rocks: rocks.length, foes: foes.length, zones: zones.length, parts: parts.length }; },
  net, mates, people, cleanState,
  xpNeed, upCost, achReward, newMission, startEvent, startCutscene, modCost,
  get extras() { return { wrecks, worms, holes, falling, boss, sos, ship, event, airs, streams, storm, comet, rocks, zones, foes }; },
  setCut(v) { cutT = v; }, buildModule(i) { buildModule(MODULES[i], padPos(i)); }, eventNow() { eventT = 0; },
  wipe() { noSave = true; for (const k of [Saves.KEY, Saves.OLD, Cloud.KEY]) localStorage.removeItem(k); location.reload(); },
  step(dt, n = 1) { frameAt = performance.now(); for (let i = 0; i < n; i++) { time += dt; advance(dt, false); } }
};
})();
