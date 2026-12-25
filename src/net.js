/* Co-op transport: up to four browsers, everybody talks directly to the host (WebRTC). The free public PeerJS
   broker is only used to find the host by the room code. Where two devices cannot reach each other directly,
   their messages take a detour through a small free Firebase database (see relay below). */
(() => {
'use strict';
const PREFIX = 'sauerstern-koop2-';
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';        // nothing that looks alike
const LEN = 5, GUESTS = 3, PART = 12000, SILENT = 20000, DIRECT = 4000, DETOUR = 14000;
const DB = 'https://sauerstern-game-default-rtdb.europe-west1.firebasedatabase.app';   // its rules: tools/firebase-rules.json

// These only tell a browser its own public address.
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];

let peer = null, extra = null, run = 0, tries = 0, fail = null;
const links = new Map();                               // slot -> link; the guest has only one, to the host in slot 0
const cb = { state() {}, data() {} };

const scripts = {};
const script = src => scripts[src] = scripts[src] || new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = src;
  s.onload = ok;
  s.onerror = () => { delete scripts[src]; no(new Error('load')); };
  document.head.append(s);
});
const load = () => window.Peer ? Promise.resolve() : script('vendor/peerjs.min.js');
const pick = (n, abc) => [...crypto.getRandomValues(new Uint32Array(n))].map(v => abc[v % abc.length]).join('');
const cleanCode = s => [...String(s).toUpperCase()].filter(c => ABC.includes(c)).join('').slice(0, LEN);
const ME = pick(16, '0123456789abcdef');                // this page, so a guest who comes back replaces their old line

// whatever the other side sends is data: no markup characters, ever
const tidy = (k, v) => typeof v === 'string' ? v.replace(/[<>&"`]/g, '').replace(/'/g, '’').slice(0, 300) : v;
const short = (k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v;

// ---------------------------------------------------------------- the detour
// Both sides know a secret room name, which the guest made up and sent along with the knock. Each writes numbered
// messages into a ring of its own; the database hands them on. The room is wiped as soon as one of them is gone.
const RING = 40;
let users = 0;
const database = () => script('vendor/firebase-app-compat.js').then(() => script('vendor/firebase-database-compat.js')).then(() => {
  const fb = window.firebase;
  if (!fb.apps.length) fb.initializeApp({ databaseURL: DB });
  return fb.database();
});
function relay(key, role) {
  const me = role === 'host' ? 'h' : 'g', you = role === 'host' ? 'g' : 'h', on = {};
  let db = null, room = null, seen = -1, next = 0, out = [], pend = 0, timer = 0, dead = false;
  const tell = (name, v) => { if (on[name]) on[name](v); };
  const flush = () => {
    timer = 0;
    if (dead || !out.length) return;
    if (pend >= 6) { timer = setTimeout(flush, 40); return; }
    const n = next++, text = out.splice(0, 4).join('\n');
    pend++;
    room.child(me + '/' + n % RING).set(n + '|' + text).then(() => { pend--; }, () => x.close());
    if (out.length) timer = setTimeout(flush, 0);
  };
  const take = s => {
    const v = s.val(), i = typeof v === 'string' ? v.indexOf('|') : -1;
    if (dead || i < 1) return;
    const n = +v.slice(0, i);
    if (n !== seen + 1) { if (n > seen) x.close(); return; }                       // a gap: better a fresh start than a wrong world
    seen = n;
    for (const part of v.slice(i + 1).split('\n')) tell('data', part);
  };
  const x = {
    open: false, relay: true,
    on(name, f) { on[name] = f; },
    get jam() { return pend >= 3 || out.length > 4; },
    send(s) { out.push(s); if (out.length > 400) x.close(); else if (!timer) timer = setTimeout(flush, 30); },
    close() {
      if (dead) return;
      dead = true; x.open = false; clearTimeout(timer);
      if (room) {
        room.child(you).off(); room.child('here').off();
        const bye = () => { if (--users === 0) db.goOffline(); };
        room.onDisconnect().cancel(); room.remove().then(bye, bye);
      }
      tell('close');
    }
  };
  database().then(d => {
    if (dead) return;
    db = d; users++; db.goOnline();
    room = db.ref('r/' + key);
    room.onDisconnect().remove();
    room.child(you).on('child_added', take, () => x.close());
    room.child(you).on('child_changed', take);
    room.child('here').on('value', s => {
      const v = s.val() || {};
      if (dead) return;
      if (x.open) { if (!v[you]) x.close(); return; }
      if (!v[you]) return;
      if (me === 'h') room.child('here/h').set(1);
      x.open = true; tell('open');
    });
    if (me === 'g') room.child('here/g').set(1);
  }).catch(() => x.close());
  return x;
}

// ---------------------------------------------------------------- links
function connect(c, role, slot, key) {
  const L = { c, role, slot, buf: '', lastIn: 0, open: false, alt: null, timer: 0, who: c.metadata && c.metadata.me };
  links.set(slot, L);
  const mine = () => links.get(slot) === L;
  const win = x => {
    if (!mine() || L.open) return;
    L.open = true; L.lastIn = Date.now(); clearTimeout(L.timer);
    const other = x === c ? L.alt : c;
    L.c = x;
    if (other) try { other.close(); } catch (e) { /* gone */ }
    x.on('data', s => hear(L, s));
    cb.state('open', role, slot);
  };
  const detour = () => {
    if (!mine() || L.open || L.alt) return;
    clearTimeout(L.timer);
    if (!key) { drop(L); return; }
    const x = L.alt = relay(key, role);
    x.on('open', () => win(x));
    x.on('close', () => { if (L.open ? L.c === x : true) drop(L); });
    L.timer = setTimeout(() => { if (!L.open) drop(L); }, DETOUR);
  };
  const gone = () => { if (L.open) { if (L.c === c) drop(L); } else detour(); };
  if (c.open) win(c); else c.on('open', () => win(c));
  c.on('close', gone);
  c.on('error', gone);
  L.timer = setTimeout(detour, DIRECT);
}
function hear(L, s) {
  if (links.get(L.slot) !== L || typeof s !== 'string') return;
  L.lastIn = Date.now();
  L.buf += s.slice(1);
  if (L.buf.length > 3e6) { L.buf = ''; return; }
  if (s[0] !== '1') return;                            // more parts to come
  const whole = L.buf; L.buf = '';
  let msg;
  try { msg = JSON.parse(whole, tidy); } catch (e) { return; }
  try { cb.data(msg, L.slot); } catch (e) { console.warn('co-op message ignored', e); }
}
function shut(L) {
  clearTimeout(L.timer);
  for (const x of [L.c, L.alt]) if (x) try { x.close(); } catch (e) { /* gone */ }
}
function drop(L) {
  if (links.get(L.slot) !== L) return;
  links.delete(L.slot);
  shut(L);
  if (L.open) cb.state('lost', L.role, L.slot); else if (L.role === 'guest' && fail) fail('direct');
}
setInterval(() => { for (const L of [...links.values()]) if (L.open && Date.now() - L.lastIn > SILENT) drop(L); }, 1000);

// somebody knocks. A guest who comes back before the old line is noticed as dead takes it over.
function door(p) {
  p.on('connection', c => {
    if (p !== peer && p !== extra) return;
    const m = c.metadata || {}, key = /^[a-f0-9]{40}$/.test(m.key) ? m.key : '';
    for (const L of [...links.values()]) if ((L.who && L.who === m.me) || (L.open && Date.now() - L.lastIn > 4000)) drop(L);
    let slot = 1;
    while (links.has(slot)) slot++;
    if (slot > GUESTS) { c.on('open', () => { c.send('1["full"]'); setTimeout(() => c.close(), 500); }); return; }
    connect(c, 'host', slot, key);
  });
}
function knock(p, room) {
  const key = pick(40, '0123456789abcdef');
  const c = p.connect(room, { reliable: true, serialization: 'raw', metadata: { key, me: ME } });
  if (c) connect(c, 'guest', 0, key);
}
function newPeer(id, current) {
  const opt = { debug: 0, config: { iceServers: ICE } };
  const p = id ? new window.Peer(id, opt) : new window.Peer(opt);
  p.on('disconnected', () => setTimeout(() => {        // keep the room open for the next one
    if (current(p) && !p.destroyed && p.disconnected) try { p.reconnect(); } catch (e) { /* later */ }
  }, 3000));
  return p;
}
function start(id, onOpen, onError) {
  const p = peer = newPeer(id, q => q === peer);
  p.on('open', () => { if (p === peer) onOpen(p); });
  p.on('error', e => { if (p === peer) onError(e.type); });
  return p;
}
const kill = p => { if (p) try { p.destroy(); } catch (e) { /* gone */ } };

const Net = window.Net = {
  LEN, GUESTS, cleanCode,
  on(name, f) { cb[name] = f; },
  jam(slot) {
    const L = links.get(slot);
    if (!L || !L.open) return true;
    return L.c.relay ? L.c.jam : !!L.c.dataChannel && L.c.dataChannel.bufferedAmount > 250000;
  },
  /** Is somebody connected by way of the database? Then fewer messages will do. */
  get detour() { for (const L of links.values()) if (L.open && L.c.relay) return true; return false; },

  host() {
    Net.close();
    const me = run;
    load().then(() => {
      if (me !== run) return;
      const code = pick(LEN, ABC);
      let ready = false;
      door(start(PREFIX + code, () => { if (!ready) { ready = true; tries = 0; cb.state('waiting', code); } }, type => {
        if (ready) return;
        if (type === 'unavailable-id' && tries++ < 5) { Net.host(); return; }
        Net.close(); cb.state('error', 'server');
      }));
    }).catch(() => { if (me === run) cb.state('error', 'server'); });
  },
  /** The host of a shared station can be found by its members as well, without the code. */
  also(id) {
    kill(extra);
    extra = newPeer(PREFIX + 'duo-' + id, q => q === extra);
    const p = extra, me = run;
    p.on('error', e => { if (e.type === 'unavailable-id') setTimeout(() => { if (p === extra && me === run) Net.also(id); }, 5000); });
    door(p);
  },

  join(code) {
    Net.close();
    const me = run;
    fail = why => { if (me === run) { Net.close(); cb.state('error', why); } };
    const no = fail;
    load().then(() => {
      if (me !== run) return;
      start(null, p => { if (!links.size) knock(p, PREFIX + code); }, type => {
        const L = links.get(0);
        if (type === 'peer-unavailable') no('nocode'); else if (!L) no('server');
      });
      setTimeout(() => { if (me === run && !links.size) no('server'); }, 15000);
    }).catch(() => no('server'));
  },

  // Devices that share a station find each other without a code: whoever comes first waits, the others knock.
  meet(id, fails = 0) {
    Net.close();
    const me = run, room = PREFIX + 'duo-' + id;
    load().then(() => {
      if (me !== run) return;
      let ready = false;
      door(start(room, () => { if (!ready) { ready = true; cb.state('waiting', ''); } }, type => {
        if (ready) return;
        if (type !== 'unavailable-id') { Net.close(); cb.state('error', 'server'); return; }
        const old = peer;
        peer = null; kill(old);
        // taken: by the partner, or by a line of my own that has not run out yet
        let over = false;
        const again = tired => {
          if (me !== run || over) return;
          over = true;
          if (tired && fails >= 2) { Net.close(); cb.state('error', 'direct'); return; }
          setTimeout(() => { if (me === run) Net.meet(id, fails + (tired ? 1 : 0)); }, 1500);
        };
        fail = () => again(true);
        start(null, p => { if (!links.size) knock(p, room); }, t => {
          const L = links.get(0);
          if (!L || t === 'peer-unavailable') again(false);
        });
        setTimeout(() => { if (!links.size) again(true); }, 12000);
      }));
    }).catch(() => { if (me === run) cb.state('error', 'server'); });
  },
  /** Sends one guest away, the room stays open. */
  kick(slot) {
    const L = links.get(slot);
    if (!L) return;
    links.delete(slot); setTimeout(() => shut(L), 400);
  },

  /** To one slot, or to a list of them. */
  send(msg, to) {
    let s = null;
    for (const slot of to) {
      const L = links.get(slot);
      if (!L || !L.open) continue;
      // plain ASCII, so a part never ends in the middle of an emoji
      s = s || JSON.stringify(msg, short).replace(/[\u0080-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
      try {
        for (let i = 0; i < s.length; i += PART) L.c.send((i + PART >= s.length ? '1' : '0') + s.slice(i, i + PART));
      } catch (e) { /* the close event follows */ }
    }
  },

  close() {
    run++; fail = null;
    const old = [...links.values()], p = peer, q = extra;
    links.clear(); peer = extra = null;
    for (const L of old) shut(L);
    kill(p); kill(q);
  }
};
})();
