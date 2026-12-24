/* Co-op transport: two browsers talk directly to each other (WebRTC). The free public PeerJS
   broker is only used to find the other browser by its room code; no game data passes through it. */
(() => {
'use strict';
const PREFIX = 'sauerstern-koop1-';
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';        // nothing that looks alike
const LEN = 5, PART = 12000, SILENT = 20000;

// These only tell a browser its own public address. There is no free relay (TURN) without an account:
// two very strict networks, some mobile ones among them, cannot reach each other. A relay would be added here.
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];

let peer = null, conn = null, lib = null, buf = '', lastIn = 0, wait = 0, tries = 0, run = 0;
const cb = { state() {}, data() {} };

const load = () => window.Peer ? Promise.resolve() : (lib = lib || new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = 'vendor/peerjs.min.js';
  s.onload = ok;
  s.onerror = () => { lib = null; no(new Error('load')); };
  document.head.append(s);
}));
const makeCode = () => [...crypto.getRandomValues(new Uint32Array(LEN))].map(n => ABC[n % ABC.length]).join('');
const cleanCode = s => [...String(s).toUpperCase()].filter(c => ABC.includes(c)).join('').slice(0, LEN);

// whatever the other side sends is data: no markup characters, ever
const tidy = (k, v) => typeof v === 'string' ? v.replace(/[<>&"`]/g, '').replace(/'/g, '’').slice(0, 300) : v;
const short = (k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v;

function adopt(c) {
  conn = c; buf = '';
  c.on('data', s => {
    if (c !== conn || typeof s !== 'string') return;
    lastIn = Date.now();
    buf += s.slice(1);
    if (buf.length > 3e6) { buf = ''; return; }
    if (s[0] !== '1') return;                          // more parts to come
    const whole = buf; buf = '';
    try { cb.data(JSON.parse(whole, tidy)); } catch (e) { console.warn('co-op message ignored', e); }
  });
  const open = () => { if (c === conn) { clearTimeout(wait); lastIn = Date.now(); cb.state('open'); } };
  if (c.open) open(); else c.on('open', open);
  c.on('close', () => lost(c));
  c.on('error', () => lost(c));
}
function lost(c) {
  if (c !== conn) return;
  const was = conn.open || lastIn > 0;
  conn = null; lastIn = 0;
  try { c.close(); } catch (e) { /* already gone */ }
  if (was) cb.state('lost');
}
setInterval(() => { if (conn && lastIn && Date.now() - lastIn > SILENT) lost(conn); }, 1000);

function start(id, onOpen, onError) {
  const opt = { debug: 0, config: { iceServers: ICE } };
  const p = peer = id ? new window.Peer(id, opt) : new window.Peer(opt);
  p.on('open', () => { if (p === peer) onOpen(p); });
  p.on('error', e => { if (p === peer) onError(e.type); });
  p.on('disconnected', () => setTimeout(() => {        // keep the room open for a second try
    if (p === peer && !p.destroyed && p.disconnected) try { p.reconnect(); } catch (e) { /* later */ }
  }, 3000));
  return p;
}

const Net = window.Net = {
  LEN, cleanCode,
  on(name, f) { cb[name] = f; },
  get busy() { const d = conn && conn.dataChannel; return !!d && d.bufferedAmount > 250000; },
  get silent() { return conn && lastIn ? Date.now() - lastIn : 0; },

  host() {
    Net.close();
    const me = run;
    load().then(() => {
      if (me !== run) return;
      const code = makeCode();
      let ready = false;
      const p = start(PREFIX + code, () => { if (!ready) { ready = true; tries = 0; cb.state('waiting', code); } }, type => {
        if (type === 'unavailable-id' && tries++ < 5) { Net.host(); return; }
        if (!ready) { Net.close(); cb.state('error', 'server'); }
      });
      p.on('connection', c => {
        if (conn) { c.on('open', () => { c.send('1["full"]'); setTimeout(() => c.close(), 500); }); return; }
        adopt(c);
      });
    }).catch(() => cb.state('error', 'server'));
  },

  join(code) {
    Net.close();
    const me = run;
    load().then(() => {
      if (me !== run) return;
      const fail = why => { if (me === run && !lastIn) { Net.close(); cb.state('error', why); } };
      start(null, p => { if (!conn) adopt(p.connect(PREFIX + code, { reliable: true, serialization: 'raw' })); },
        type => fail(type === 'peer-unavailable' ? 'nocode' : type === 'webrtc' || type === 'browser-incompatible' ? 'direct' : 'server'));
      wait = setTimeout(() => fail(conn ? 'direct' : 'server'), 20000);
    }).catch(() => cb.state('error', 'server'));
  },

  send(msg) {
    if (!conn || !conn.open) return;
    // plain ASCII, so a part never ends in the middle of an emoji
    const s = JSON.stringify(msg, short).replace(/[\u0080-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
    try {
      for (let i = 0; i < s.length; i += PART) conn.send((i + PART >= s.length ? '1' : '0') + s.slice(i, i + PART));
    } catch (e) { /* the close event follows */ }
  },

  close() {
    run++;
    clearTimeout(wait);
    const p = peer, c = conn;
    peer = conn = null; lastIn = 0; buf = '';
    if (c) try { c.close(); } catch (e) { /* gone */ }
    if (p) try { p.destroy(); } catch (e) { /* gone */ }
  }
};
})();
