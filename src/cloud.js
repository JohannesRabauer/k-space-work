/* Optional copy of the saved games in the player's own Google Drive. The game asks for one permission only
   (drive.appdata): a hidden folder that belongs to this game. It cannot see any other file.
   Nothing is loaded from Google before the player opens the backup page or has switched the backup on. */
(() => {
'use strict';
// public by design: Google only accepts it from the game's own web address. Empty = the feature is hidden.
const CLIENT_ID = '202187435919-90quc78bd21vo35k9b6t37m64dfbfgl6.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata', KEY = 'sauerstern-cloud', FILE = 'sauerstern-saves.json';
const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
const EVERY = 60e3;                                      // at most one upload a minute while playing

let H = null, st = {}, tok = null, script = null, timer = 0, lastUp = 0, busy = null;
const client = () => CLIENT_ID || window.SAUERSTERN_CLIENT || '';
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage blocked */ } };
const tell = () => { if (H) H.changed(); };
const stamps = d => { const o = {}; for (const r of d.recs) o[r.id] = r.last; return o; };
const same = (a, b) => { const f = d => JSON.stringify([Object.entries(stamps(d)).sort(), Object.entries(d.gone).sort()]); return f(a) === f(b); };

const Cloud = window.Cloud = {
  KEY,
  get ready() { return !!client(); },
  get on() { return !!st.on && this.ready; },
  get live() { return !!tok && tok.until > Date.now(); },
  get busy() { return !!busy; },
  get who() { return st.name || st.email || ''; },
  get saved() { return st.saved || 0; },
  problem: '',                                           // 'login' = Google wants to be asked again, 'popup' = window blocked, 'error' = no connection

  /** hooks: read() -> {recs, gone}, write(recs, gone), playing() -> id or null, changed(), warn(problem) */
  init(hooks) { H = hooks; try { st = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { st = {}; } if (this.on) this.prepare().catch(() => {}); },
  /** Fetches Google's login script early, so the login window opens right on the click. */
  prepare() {
    if (!this.ready) return Promise.reject(new Error('off'));
    script = script || new Promise((ok, no) => {
      if (window.google && window.google.accounts) { ok(); return; }
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => ok(); s.onerror = () => { script = null; no(new Error('net')); };
      document.head.append(s);
    });
    return script;
  },
  /** Compares both copies. Call it from a click: Google may want to open its window. */
  sync() { return run(async () => { await login(); await carry(); st.on = true; keep(); }); },
  /** The game has saved on this device: carry it over soon. */
  touch() { if (this.on && this.live && !timer) timer = setTimeout(() => { timer = 0; this.push(); }, Math.max(1500, lastUp + EVERY - Date.now())); },
  /** Uploads without asking anybody, or leaves it for later. */
  push() {
    clearTimeout(timer); timer = 0;
    if (!this.on || !tok) return Promise.resolve();
    if (!this.live) { problem('login'); return Promise.resolve(); }
    return run(carry).catch(() => {});
  },
  /** Forgets the login on this device. The copy in Drive stays. */
  off() { clearTimeout(timer); timer = 0; tok = null; st = { base: st.base }; this.problem = ''; keep(); tell(); },
  /** Deletes the copy in Drive and forgets the login. */
  erase() { return run(async () => { await login(); for (const f of await list()) await call(`${API}/files/${f.id}`, { method: 'DELETE' }); st = {}; Cloud.off(); }); }
};

function problem(p) { if (Cloud.problem === p) return; Cloud.problem = p; tell(); if (p && H.warn) H.warn(p); }
// one thing at a time; errors become a state the menu can show
function run(fn) {
  const mine = (busy || Promise.resolve()).catch(() => {}).then(fn).finally(() => { if (busy === mine) busy = null; tell(); });
  busy = mine; tell();
  return mine.catch(e => { if (e.message === 'login') tok = null; problem(['login', 'popup'].includes(e.message) ? e.message : 'error'); throw e; });
}
async function carry() {
  const f = await find();
  let here = H.read(), there = null;
  if (!f || f.md5Checksum !== st.md5) {                  // new, or another device has saved in the meantime
    const raw = f ? await call(`${API}/files/${f.id}?alt=media`) : { recs: [], gone: {} };
    if (!raw || !Array.isArray(raw.recs)) throw new Error('format');
    there = { recs: raw.recs.map(window.Saves.cleanRec).filter(Boolean), gone: window.Saves.cleanGone(raw.gone) };
    here = H.read();                                     // the game may have saved while we were waiting
    const m = window.Saves.merge(here, there, st.base, H.playing());
    if (!same(m, here)) H.write(m.recs, m.gone);
    here = m;
  } else if (st.gone === JSON.stringify(here.gone) && same({ recs: here.recs, gone: {} }, { recs: Object.entries(st.base || {}).map(([id, last]) => ({ id, last })), gone: {} })) { note(here, f); return; }
  if (f && there && same(here, there)) { note(here, f); return; }
  lastUp = Date.now();
  note(here, await write({ v: 1, recs: here.recs, gone: here.gone }, f));
}
function note(d, f) { st.base = stamps(d); st.gone = JSON.stringify(d.gone); st.md5 = f.md5Checksum; st.saved = Date.now(); keep(); problem(''); }

// ----- Google itself
async function write(data, f) {
  const body = JSON.stringify(data);
  if (f) return call(`${UP}/files/${f.id}?uploadType=media&fields=id,md5Checksum`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
  const b = 'sauerstern' + Math.random().toString(36).slice(2);
  return call(`${UP}/files?uploadType=multipart&fields=id,md5Checksum`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b },
    body: `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: FILE, parents: ['appDataFolder'] })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--` });
}
const list = async () => (await call(`${API}/files?spaces=appDataFolder&orderBy=createdTime&fields=files(id,md5Checksum)&q=${encodeURIComponent(`name='${FILE}'`)}`)).files || [];
const find = async () => (await list())[0] || null;
async function call(url, o = {}) {
  if (!tok) throw new Error('login');
  const r = await fetch(url, { ...o, headers: { ...o.headers, Authorization: 'Bearer ' + tok.token }, signal: AbortSignal.timeout(12000) });
  if (r.status === 401) throw new Error('login');
  if (!r.ok) throw new Error('http ' + r.status);
  return r.status === 204 ? null : r.json();
}
async function login() {
  if (Cloud.live) return;
  await Cloud.prepare();
  const oa = window.google.accounts.oauth2;
  tok = await new Promise((ok, no) => {
    oa.initTokenClient({
      client_id: client(), scope: SCOPE, prompt: '', ...(st.email ? { hint: st.email } : {}),
      callback: r => (r.access_token && oa.hasGrantedAllScopes(r, SCOPE) ? ok({ token: r.access_token, until: Date.now() + (Number(r.expires_in) - 60) * 1000 }) : no(new Error('login'))),
      error_callback: e => no(new Error(e && e.type === 'popup_failed_to_open' ? 'popup' : 'login'))
    }).requestAccessToken();
  });
  // only used for display and to skip the account picker next time
  if (!st.email) try { const u = (await call(`${API}/about?fields=user(displayName,emailAddress)`)).user; st.name = u.displayName; st.email = u.emailAddress; } catch (e) { /* fine without */ }
}
})();
