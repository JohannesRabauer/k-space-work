/* Several saved games on this device. A record is {id, n, name, duo, rev, last, data}:
   duo = 0 for a game of one's own, or {who, bound} for a station that belongs to up to four players. All keep a
   full copy under the same id, and the copy with the higher rev is the newer one. */
(() => {
'use strict';
const KEY = 'sauerstern-saves-v2', OLD = 'kspace-save-v1', MAX = 12;
const SETTINGS = ['lang', 'mute', 'shake', 'reduceFlash', 'view'];           // the same in every saved game
const QUIET = [...SETTINGS, 'lastSeen', 'hints'];                            // changes here are no progress
const ABC = 'abcdefghijkmnpqrstuvwxyz23456789';

let mem = null, active = null;
const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(n => ABC[n % ABC.length]).join('');
const okId = id => typeof id === 'string' && /^[a-z0-9]{8,60}$/.test(id);
const cleanName = s => (typeof s === 'string' ? s : '').replace(/[<>&"'`\\\u0000-\u001f]/g, '').trim().slice(0, 18);
const cleanWho = s => (typeof s === 'string' ? s : '').split(', ').map(cleanName).filter(Boolean).slice(0, 3).join(', ');      // the others of a shared station
const empty = () => ({ v: 2, cur: null, set: {}, me: '', recs: [], gone: {} });
const progress = d => JSON.stringify(d, (k, v) => (QUIET.includes(k) ? undefined : v));
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);

// whatever comes from storage, from Google or from the partner: only well-formed records get in
function cleanRec(r) {
  if (!obj(r) || !okId(r.id) || !obj(r.data)) return null;
  const n = (v, d) => (Number.isFinite(v) && v >= 0 ? v : d);
  return { id: r.id, n: Math.floor(n(r.n, 1)), name: cleanName(r.name), copy: r.copy ? 1 : 0, rev: Math.floor(n(r.rev, 0)), last: n(r.last, 0), data: api.cleanData(r.data),
    duo: obj(r.duo) ? { who: cleanWho(r.duo.who), bound: r.duo.bound ? 1 : 0 } : 0 };
}
function cleanGone(g) {
  const out = {};
  for (const id in obj(g) || {}) if (okId(id) && Number.isFinite(g[id])) out[id] = g[id];
  return out;
}
function load() {
  let raw = null, old = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* blocked or broken */ }
  if (raw && raw.v === 2) {
    mem = Object.assign(empty(), { cur: okId(raw.cur) ? raw.cur : null, set: obj(raw.set) || {}, me: cleanName(raw.me), gone: cleanGone(raw.gone), recs: (Array.isArray(raw.recs) ? raw.recs : []).map(cleanRec).filter(Boolean) });
    return;
  }
  if (mem) return;                                       // no storage: this visit only
  mem = empty();
  try { old = JSON.parse(localStorage.getItem(OLD)); } catch (e) { /* none */ }
  if (!old || old.v !== 1) return;
  // the single saved game of the earlier versions; the old entry stays where it is
  for (const k of SETTINGS) if (k in old) mem.set[k] = old[k];
  if (old.view3d === false && !old.view) mem.set.view = '2d';
  if (!old.started) return;
  const r = cleanRec({ id: newId(), n: 1, rev: 1, last: old.lastSeen || Date.now(), data: old });
  mem.recs.push(r); mem.cur = r.id;
  store();
}
function store() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* blocked */ } }
// another tab may have saved in the meantime: always start from what is stored
const change = f => { load(); const r = f(mem); store(); return r; };
const find = id => mem.recs.find(r => r.id === id) || null;
const stamp = r => { r.last = Math.max(Date.now(), r.last + 1); };

const api = window.Saves = {
  MAX, SETTINGS, KEY, OLD, okId, cleanName, cleanRec, cleanGone,
  cleanData: d => d,                                     // the game puts its own check in here
  init() { load(); active = find(mem.cur) ? mem.cur : null; },
  get all() { return mem.recs.slice().sort((a, b) => b.last - a.last); },
  get gone() { return mem.gone; },
  get active() { return active; },
  get cur() { return find(active); },
  get set() { return mem.set; },
  get me() { return mem.me; },
  set me(v) { change(m => { m.me = cleanName(v); }); },
  get full() { return mem.recs.length >= MAX; },
  get: id => find(id),
  settings(s) { if (SETTINGS.some(k => mem.set[k] !== s[k])) change(m => { for (const k of SETTINGS) m.set[k] = s[k]; }); },
  select(id) { active = id; change(m => { m.cur = id; }); },
  /** Coins and finds from helping somebody else go here: to a game of one's own, never to a shared station. */
  get home() { const c = find(active); return c && !c.duo ? c : api.all.find(r => !r.duo) || null; },
  add(data, duo = 0, id = newId()) {
    return change(m => {
      const n = Math.max(0, ...m.recs.filter(r => !r.duo === !duo).map(r => r.n)) + 1;
      const r = { id, n, name: '', copy: 0, duo, rev: 1, last: Date.now(), data: JSON.parse(JSON.stringify(data)) };
      m.recs.push(r); return r;
    });
  },
  /** Stores a state. rev is only given for a copy of what the partner's device has counted. */
  write(id, data, rev, duo) {
    return change(m => {
      let r = m.recs.find(q => q.id === id);
      if (!r) { r = { id, n: 1, name: '', copy: 0, duo: duo || 0, rev: 0, last: 0, data: {} }; m.recs.push(r); }
      const moved = progress(r.data) !== progress(data);
      r.data = JSON.parse(JSON.stringify(data));
      if (duo) r.duo = duo;
      if (moved) stamp(r);
      if (rev !== undefined) r.rev = rev; else if (moved) r.rev++;
      return r;
    });
  },
  setDuo(id, duo) { change(m => { const r = m.recs.find(q => q.id === id); if (r && JSON.stringify(r.duo) !== JSON.stringify(duo)) { r.duo = duo; stamp(r); } }); },
  rename(id, name) { change(m => { const r = m.recs.find(q => q.id === id); if (r) { r.name = cleanName(name); r.copy = 0; stamp(r); } }); },
  remove(id) {
    change(m => { const r = m.recs.find(q => q.id === id); if (r) m.gone[id] = Math.max(Date.now(), r.last); m.recs = m.recs.filter(q => q.id !== id); });
    if (active === id) api.select(api.all[0] ? api.all[0].id : null);
  },
  replace(recs, gone) { change(m => { m.recs = recs; m.gone = gone; }); if (active && !find(active)) api.select(api.all[0] ? api.all[0].id : null); },

  /** Brings two sets of saved games together. base = {id: last} from when both were equal, playing = id of the running game.
      Nothing is lost and nobody is asked: where both sides have moved on, the older one stays as a copy. */
  merge(local, remote, base = {}, playing = null) {
    const gone = { ...remote.gone };
    for (const id in local.gone) gone[id] = Math.max(gone[id] || 0, local.gone[id]);
    const L = new Map(local.recs.map(r => [r.id, r])), R = new Map(remote.recs.map(r => [r.id, r])), out = new Map();
    const alive = r => (r && (r.id === playing && L.get(r.id) === r || !(gone[r.id] >= r.last)) ? r : null);
    const copy = r => { const id = (r.id.slice(0, 40) + 'c' + Math.round(r.last).toString(36)); if (!(gone[id] >= r.last) && !out.has(id)) out.set(id, { ...r, id, copy: 1 }); };
    for (const id of new Set([...L.keys(), ...R.keys()])) {
      const l = alive(L.get(id)), r = alive(R.get(id));
      if (!l || !r) { if (l || r) out.set(id, l || r); continue; }
      if (l.last === r.last || base[id] === r.last) { out.set(id, l); continue; }
      if (base[id] === l.last && id !== playing) { out.set(id, r); continue; }
      if (l.duo && r.duo) { out.set(id, id === playing || l.rev > r.rev || (l.rev === r.rev && l.last > r.last) ? l : r); continue; }
      const mine = id === playing || l.last > r.last;
      out.set(id, mine ? l : r); copy(mine ? r : l);
    }
    for (const id in gone) if (out.has(id)) delete gone[id];
    return { recs: [...out.values()], gone };
  }
};
})();
