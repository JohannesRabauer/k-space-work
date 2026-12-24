// A pretend Google for testing the backup without an account. In the console, on the title screen:
//   await import('/tools/fakegoogle.js')
//   FAKE.fail = 'popup' | 'net' | 401;  FAKE.logins and FAKE.uploads count; the "Drive" survives reloads in localStorage['fake-drive']
const read = () => JSON.parse(localStorage['fake-drive'] || '[]'), write = l => { localStorage['fake-drive'] = JSON.stringify(l); };
const sum = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(16) + s.length; };
const FAKE = (window.FAKE = { fail: '', logins: 0, uploads: 0, get data() { const f = read()[0]; return f && JSON.parse(f.body); }, set data(d) { write([{ id: 'f1', body: JSON.stringify(d) }]); } });
window.SAUERSTERN_CLIENT = 'test';
window.google = { accounts: { oauth2: {
  hasGrantedAllScopes: () => true,
  initTokenClient: o => ({ requestAccessToken: () => setTimeout(() => { FAKE.logins++; if (FAKE.fail === 'popup') o.error_callback({ type: 'popup_failed_to_open' }); else o.callback({ access_token: 'x', expires_in: '3599' }); }, 50) })
} } };
const real = window.fetch;
window.fetch = async (url, o = {}) => {
  url = String(url);
  if (!url.startsWith('https://www.googleapis.com/')) return real(url, o);
  if (FAKE.fail === 'net') throw new TypeError('Failed to fetch');
  const out = (x, status = 200) => new Response(status === 204 ? null : JSON.stringify(x), { status });
  if (FAKE.fail === 401) return out({}, 401);
  const l = read(), id = (url.match(/files\/(\w+)/) || [])[1], f = l.find(x => x.id === id), meta = x => ({ id: x.id, md5Checksum: sum(x.body) });
  if (url.includes('/about')) return out({ user: { displayName: 'Test <Spieler>', emailAddress: 'test@example.com' } });
  if (url.includes('/upload/')) {
    FAKE.uploads++;
    if (o.method === 'PATCH') { f.body = o.body; write(l); return out(meta(f)); }
    const n = { id: 'f' + (l.length + 1), body: o.body.split('\r\n\r\n')[2].split('\r\n--')[0] };
    l.push(n); write(l); return out(meta(n));
  }
  if (o.method === 'DELETE') { write(l.filter(x => x !== f)); return out(null, 204); }
  if (id) return out(JSON.parse(f.body));
  return out({ files: l.map(meta) });
};
