// Online oda. Kuran cihaz hakemdir: konumun doğrusu onda durur ve her değişiklikte bütünüyle gönderilir.
// Eşleştirmeyi herkese açık PeerJS sunucusu yapar; hamleler cihazlar arasında gider.
const PREFIX = 'gelgit-satranc-v1-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map(n => ABC[n % ABC.length]).join('');
export const cleanCode = t => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

export function openRoom({ code, host, onMessage, onState, onFail }) {
  let peer = null, link = null, heard = 0, closed = false, dialed = 0, state = '';
  const say = s => { if (s !== state && !closed) { state = s; onState(s); } };
  const id = PREFIX + code;

  function start() {
    if (closed) return;
    if (!window.Peer) return onFail('Bağlantı kütüphanesi yüklenemedi. İnterneti kontrol edip sayfayı yenile.');
    if (peer) peer.destroy();
    const me = peer = host ? new window.Peer(id) : new window.Peer();
    dialed = Date.now();
    me.on('open', () => { if (me === peer && !host) dial(); });
    me.on('connection', c => { if (me === peer && host) attach(c); });
    me.on('error', e => {
      if (me !== peer) return;
      if (e.type === 'browser-incompatible') onFail('Bu tarayıcı online oyunu desteklemiyor.');
      if (e.type === 'peer-unavailable') say('yok');
    });
  }
  function dial() {
    dialed = Date.now();
    if (link) link.close();
    attach(peer.connect(id, { reliable: true, serialization: 'json' }));
  }
  function attach(c) {
    if (!c) return;
    c.on('open', () => { if (!host && c === link) { heard = Date.now(); say('bagli'); onMessage({ t: 'open' }, send); } });
    c.on('data', d => {
      if (closed || !d || typeof d !== 'object') return;
      if (host && c !== link) { // yeni gelen: kabul kararını oyun verir
        if (d.t !== 'hello') return;
        const reply = m => c.open && c.send(m);
        if (!onMessage(d, reply)) return;
        const old = link; link = c; heard = Date.now(); if (old) old.close(); say('bagli'); return;
      }
      heard = Date.now();
      if (state !== 'bagli') say('bagli');
      if (d.t !== 'ping') onMessage(d, send);
    });
    c.on('close', () => { if (c === link) { link = null; say('koptu'); } });
    if (!host) link = c;
  }
  const send = m => { if (link && link.open) { link.send(m); return true; } return false; };
  function tick() {
    if (closed) return;
    const now = Date.now();
    send({ t: 'ping' });
    if (state === 'bagli' && now - heard > 11000) { const l = link; link = null; if (l) l.close(); say('koptu'); }
    if (!peer || peer.destroyed || (now - dialed > 12000 && !peer.open && !peer.disconnected)) { if (now - dialed > 4000) start(); }
    else if (peer.disconnected) { if (now - dialed > 4000) { dialed = now; try { peer.reconnect(); } catch { start(); } } }
    else if (!host && state !== 'bagli' && peer.open && now - dialed > 6000) dial();
  }
  const timer = setInterval(tick, 3000);
  const back = () => { if (document.visibilityState === 'visible') tick(); };
  document.addEventListener('visibilitychange', back);
  start();
  return { send, close() { closed = true; clearInterval(timer); document.removeEventListener('visibilitychange', back); if (peer) peer.destroy(); } };
}
