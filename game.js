import * as S from './scene.js';
import { openRoom, newCode, cleanCode } from './net.js';
const E = window.Engine, $ = id => document.getElementById(id);
const TEAM = { w: 'Kor', b: 'Ayaz' };
const WHY = { mat: 'Şah mat', pat: 'Pat', yetersiz: 'Yetersiz taş', elli: '50 hamle kuralı', tekrar: 'Üç kez aynı konum', terk: 'Terk', anlasma: 'Anlaşma' };
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('gelgit-' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('gelgit-' + k, JSON.stringify(v)); } catch { /* gizli sekme */ } },
};
const uid = () => [...crypto.getRandomValues(new Uint8Array(8))].map(n => n.toString(16).padStart(2, '0')).join('');

// G: süren oyun. mode: 'ai' | 'local' | 'online'
let G = null, room = null, link = '', picked = -1, worker = null, job = 0, offered = false;
const now = () => G.states[G.states.length - 1];
const myTurn = () => !G.result && (G.mode === 'local' || now().t === G.me) && !(G.mode === 'online' && !G.ready);

// ---- Ses ----
let audio = null, muted = !!store.get('mute');
function sound(kind) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume();
    const t = audio.currentTime;
    const notes = { move: [[392, 0]], check: [[587, 0], [740, 0.1]], end: [[294, 0], [370, 0.15], [440, 0.3], [587, 0.45]] }[kind];
    for (const [f, d] of notes) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f * 1.04, t + d); o.frequency.exponentialRampToValueAtTime(f, t + d + 0.1);
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.16, t + d + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.55);
      o.connect(g).connect(audio.destination); o.start(t + d); o.stop(t + d + 0.6);
    }
  } catch { /* ses yoksa sessiz oyna */ }
}

// Büyü sesleri: süzülmüş gürültü ve kayan tonlar
let hiss = null;
function noise(len, from, to, vol, type = 'bandpass', delay = 0) {
  const t = audio.currentTime + delay;
  if (!hiss) { hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = hiss; s.loop = true; f.type = type; f.Q.value = type === 'bandpass' ? 1.4 : 0.7; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, len / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(audio.destination); s.start(t); s.stop(t + len + 0.02);
}
function tone(type, from, to, len, vol, delay = 0) {
  const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
}
// Çelik sesi: uyumsuz tizlerin hızlı sönümü
function clang(vol, pitch) { const k = pitch * (0.93 + Math.random() * 0.14); [523, 1187, 1873, 2741, 4129, 5303].forEach((f, i) => tone(i ? 'sine' : 'triangle', f * k, f * k * 0.995, 0.75 - i * 0.1, vol / (1 + i * 0.5))); }
const FX = {
  boom: () => { tone('sine', 95, 24, 1.1, 0.75); noise(0.9, 420, 60, 0.5, 'lowpass'); },
  quake: () => { noise(0.7, 180, 70, 0.55, 'lowpass'); tone('triangle', 60, 34, 0.6, 0.4); },
  step: () => { noise(0.07, 900, 300, 0.1, 'lowpass'); noise(0.04, 5200, 3000, 0.025); },
  heavy: () => { tone('sine', 85, 38, 0.16, 0.35); noise(0.1, 600, 160, 0.16, 'lowpass'); },
  thud: () => { tone('sine', 78, 30, 0.35, 0.55); noise(0.22, 700, 110, 0.3, 'lowpass'); clang(0.05, 0.5); },
  swing: () => noise(0.24, 700, 2600, 0.2),
  clash: () => { clang(0.16, 1); noise(0.06, 6000, 3500, 0.35, 'highpass'); },
  hit: () => { tone('sine', 110, 30, 0.4, 0.7); noise(0.16, 1500, 200, 0.45, 'lowpass'); clang(0.08, 0.72); },
  snort: () => { noise(0.3, 420, 180, 0.4, 'bandpass'); noise(0.25, 500, 200, 0.3, 'bandpass', 0.32); },
  jet: s => { noise(1.15, s === 'w' ? 380 : 2600, s === 'w' ? 900 : 5200, 0.45, s === 'w' ? 'lowpass' : 'bandpass'); tone('sine', 70, 45, 1.0, 0.25); },
  land: () => { tone('sine', 110, 38, 0.3, 0.4); noise(0.16, 500, 120, 0.12, 'lowpass'); },
  charge: s => { noise(0.45, s === 'w' ? 200 : 1500, s === 'w' ? 1100 : 5200, 0.13); tone('triangle', s === 'w' ? 110 : 520, s === 'w' ? 330 : 1500, 0.43, 0.07); },
  cast: s => { noise(0.3, s === 'w' ? 2200 : 6500, s === 'w' ? 300 : 1800, 0.28); tone('sawtooth', s === 'w' ? 420 : 1300, s === 'w' ? 90 : 420, 0.22, 0.06); },
  burn: () => { tone('sine', 130, 32, 0.6, 0.5); noise(0.7, 1400, 160, 0.35, 'lowpass'); for (let i = 0; i < 7; i++) noise(0.03, 3200, 2000, 0.16, 'bandpass', 0.1 + Math.random() * 0.5); },
  freeze: () => { noise(0.38, 2500, 7500, 0.16); tone('sine', 900, 2100, 0.36, 0.07); },
  shatter: () => { tone('sine', 150, 40, 0.35, 0.4); noise(0.3, 7000, 2600, 0.32, 'highpass'); for (let i = 0; i < 9; i++) { const f = 1600 + Math.random() * 3200; tone('sine', f, f * 0.96, 0.28, 0.05, i * 0.035); } },
  rise: () => [392, 523, 659, 784].forEach((f, i) => tone('triangle', f, f * 1.01, 0.4, 0.1, i * 0.07)),
};
S.view({ cine: store.get('cine') !== false });
S.effects((kind, side) => { if (muted || !audio || audio.state !== 'running') return; try { FX[kind](side); } catch { /* ses yoksa sessiz oyna */ } });

// ---- Pencereler ----
const dlg = $('dlg'), body = $('body');
let onShut = null;
function el(tag, props = {}, ...kids) { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; }
function sheet(...kids) { onShut = null; body.replaceChildren(...kids); if (!dlg.open) dlg.showModal(); }
const shut = () => { onShut = null; if (dlg.open) dlg.close(); };
dlg.addEventListener('close', () => { const f = onShut; onShut = null; if (f) f(); });
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
const btn = (text, fn, cls = '') => el('button', { type: 'button', textContent: text, className: cls, onclick: fn });
const title = t => el('h2', { textContent: t }), text = (t, c = '') => el('p', { textContent: t, className: c });
function choice(options, value, pick) {
  const row = el('div', { className: 'row' });
  options.forEach(([v, label]) => { const b = btn(label, () => { pick(v); [...row.children].forEach(x => x.setAttribute('aria-pressed', x === b)); }); b.setAttribute('aria-pressed', v === value); row.append(b); });
  return row;
}
const field = (id, label, value, extra = {}) => { const i = el('input', { id, value, autocomplete: 'off', ...extra }); return [el('label', {}, label, i), i]; };
const SIDES = [['w', 'Kor'], ['b', 'Ayaz'], ['?', 'Rastgele']];
const toss = s => (s === '?' ? (crypto.getRandomValues(new Uint8Array(1))[0] & 1 ? 'w' : 'b') : s);
const myName = () => String(store.get('name') || '').slice(0, 16);

// ---- Oyun ----
function begin(o) {
  G = { result: null, ready: true, level: 2, foe: '', moves: [], look: store.get('look') || 0, ...o };
  G.states = E.replay(G.moves) || (G.moves = [], [E.initial()]);
  if (!G.result) G.result = E.result(G.states);
  picked = -1; offered = false; job++;
  $('menu').hidden = true; $('game').hidden = false;
  S.setBoard(now().b);
  S.view({ menu: false, look: G.look, side: (G.mode === 'local' ? now().t : G.me) === 'b' ? 1 : 0 });
  paintUi(); save(); reply();
}
function save() {
  if (!G) return;
  store.set('save', { at: Date.now(), mode: G.mode, me: G.me, level: G.level, moves: G.moves, result: G.result, id: G.id, code: G.code, host: G.host, guest: G.guest, foe: G.foe });
}
function advance(m, done) {
  const before = now(), after = E.play(before, m);
  G.moves.push(E.uci(m)); G.states.push(after);
  G.result = G.result || E.result(G.states);
  picked = -1; S.setMarks([]);
  const game = G;
  S.animate(m, before, after, () => {
    if (game !== G) return;
    sound(G.result ? 'end' : E.inCheck(after) ? 'check' : 'move');
    if (G.mode === 'local' && !G.result) S.view({ side: after.t === 'b' ? 1 : 0, look: G.look || 0 });
    paintUi(); done && done();
    if (G.result) finish();
  });
  paintUi(); save();
}
function mine(m) {
  advance(m, reply);
  if (G.mode === 'online') publish();
}
function reply() {
  if (!G || G.mode !== 'ai' || G.result || now().t === G.me) return;
  if (!worker) {
    worker = new Worker('engine.js');
    worker.onmessage = e => { if (e.data.id !== job || !G || G.mode !== 'ai') return; const m = E.find(now(), e.data.move); if (m) advance(m); };
  }
  worker.postMessage({ id: ++job, state: now(), level: G.level });
}
function finish() {
  const r = G.result;
  if (r.win) S.finale(E.other(r.win));
  const head = !r.win ? 'Berabere' : G.mode === 'local' ? TEAM[r.win] + ' kazandı' : r.win === G.me ? 'Kazandın' : 'Kaybettin';
  const game = G;
  setTimeout(() => {
    if (G !== game || !G.result) return;
    sheet(title(head), text((WHY[r.why] || '') + '. ' + Math.ceil(G.moves.length / 2) + ' hamle sürdü.', 'soft'), btn('Yeniden oyna', rematch, 'main'), btn('Tahtaya bak', shut), btn('Ana menü', leave));
  }, 1500);
}
function rematch() {
  shut();
  if (G.mode === 'online') { if (G.host) restart(); else if (!room.send({ t: 'again', id: G.id })) note('Bağlantı yok, birazdan tekrar dene.'); else note('Yeni oyun isteği gönderildi.'); return; }
  begin({ mode: G.mode, level: G.level, me: G.mode === 'ai' ? E.other(G.me) : 'w' });
}
function end(result) { if (G.result) return; G.result = result; S.setMarks([]); picked = -1; job++; save(); paintUi(); sound('end'); finish(); }
function leave() {
  shut(); if (room) room.close(); room = null; G = null; job++;
  $('game').hidden = true; $('menu').hidden = false; S.setMarks([]); S.setBoard(E.initial().b); S.view({ menu: true, look: 0, side: 0 });
  if (location.search) history.replaceState(null, '', location.pathname);
  menu();
}

// ---- Dokunma ----
S.tapped(({ pieces, square, near }) => {
  if (!G || S.isBusy() || !myTurn()) return;
  const s = now(), options = picked >= 0 ? E.legal(s).filter(m => m.f === picked) : [];
  const own = q => q >= 0 && E.color(s.b[q]) === s.t, goal = q => options.some(m => m.t === q);
  const movable = new Set(E.legal(s).map(m => m.f));
  const piece = pieces.find(goal) ?? pieces.find(q => movable.has(q)) ?? pieces[0] ?? -1; // üst üste görünenlerden oynayabileni seç
  const q = near && goal(square) ? square : goal(piece) ? piece : own(piece) && piece !== picked ? piece : goal(square) ? square : own(square) ? square : piece;
  if (goal(q)) {
    const ms = options.filter(m => m.t === q);
    if (ms.length === 1) return mine(ms[0]);
    const go = p => { shut(); mine(ms.find(m => m.p === p)); };
    return sheet(title('Piyon neye dönüşsün?'), el('div', { className: 'row' }, btn('Vezir', () => go('q'), 'main'), btn('Kale', () => go('r'))), el('div', { className: 'row' }, btn('Fil', () => go('b')), btn('At', () => go('n'))));
  }
  picked = own(q) && q !== picked ? q : -1;
  marks();
});
function marks() {
  const s = now(), list = [], last = G.moves[G.moves.length - 1];
  if (last) list.push(['last', E.square(last.slice(0, 2))], ['last', E.square(last.slice(2, 4))]);
  if (E.inCheck(s)) list.push(['check', E.kingAt(s.b, s.t)]);
  if (picked >= 0) { list.push(['pick', picked]); new Set(E.legal(s).filter(m => m.f === picked).map(m => m.t)).forEach(t => list.push([s.b[t] === '.' && t !== s.ep ? 'move' : 'take', t])); }
  S.setMarks(list);
}

// ---- Çubuklar ----
let noteTimer = 0, noteText = '';
function note(t) { noteText = t; clearTimeout(noteTimer); noteTimer = setTimeout(() => { noteText = ''; if (G) paintUi(); }, 3500); if (G) paintUi(); }
const GLYPH = { q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }, WORTH = { q: 9, r: 5, b: 3, n: 3, p: 1 };
function taken(by) { // by tarafının aldığı taşlar
  const b = now().b, count = (p) => b.filter(x => x === p).length, full = { q: 1, r: 2, b: 2, n: 2, p: 8 };
  const promoted = G.moves.filter((m, i) => m.length === 5 && (i % 2 ? 'b' : 'w') !== by).length; // terfi eden piyon alınmış sayılmaz
  let out = '', diff = 0;
  for (const k of 'qrbnp') { const up = k.toUpperCase(), foe = by === 'w' ? k : up, own = by === 'w' ? up : k; out += (GLYPH[k] + '\uFE0E').repeat(Math.max(0, full[k] - count(foe) - (k === 'p' ? promoted : 0))); diff += (count(own) - count(foe)) * WORTH[k]; }
  return out + (diff > 0 ? ' +' + diff : '');
}
function paintUi() {
  if (!G) return;
  const low = G.mode === 'local' ? (now().t) : G.me, high = E.other(low);
  const names = G.mode === 'local' ? [TEAM[high], TEAM[low]] : [(G.mode === 'ai' ? 'Bilgisayar' : G.foe || 'Rakip') + ' (' + TEAM[high] + ')', (myName() || 'Sen') + ' (' + TEAM[low] + ')'];
  [['foe', high, names[0]], ['own', low, names[1]]].forEach(([id, c, n]) => { const w = $(id); w.firstElementChild.textContent = n; w.lastElementChild.textContent = taken(c); w.classList.toggle('turn', !G.result && now().t === c); });
  let t = noteText;
  if (!t && G.mode === 'online' && !G.ready) t = G.host && !G.guest ? 'Rakip bekleniyor. Kod: ' + G.code : 'Bağlantı koptu, yeniden bağlanıyor…';
  if (!t && G.result) t = (G.result.win ? TEAM[G.result.win] + ' kazandı' : 'Berabere') + ': ' + WHY[G.result.why];
  if (!t && E.inCheck(now())) t = 'Şah!';
  if (!t && G.mode !== 'local' && now().t !== G.me) t = G.mode === 'ai' ? 'Bilgisayar düşünüyor…' : 'Rakibin sırası';
  $('status').textContent = t || '';
  $('undo').hidden = G.mode === 'online'; $('undo').disabled = G.moves.length < (G.mode === 'ai' && G.me === 'b' ? 2 : 1);
  $('mute').textContent = muted ? 'Ses kapalı' : 'Ses açık'; $('flat').textContent = ['Taş gözü', 'Üstten', 'Genel'][G.look || 0];
  if (!S.isBusy()) marks();
}
$('mute').onclick = () => { muted = !muted; store.set('mute', muted); paintUi(); if (!muted) sound('move'); };
$('flat').onclick = () => { G.look = ((G.look || 0) + 1) % 3; S.view({ look: G.look }); store.set('look', G.look); paintUi(); };
$('undo').onclick = () => {
  if (S.isBusy() || !G.moves.length) return;
  let n = 1; if (G.mode === 'ai' && now().t === G.me) n = 2;
  const { mode, me, level } = G;
  begin({ mode, me, level, moves: G.moves.slice(0, -n) });
};
$('more').onclick = () => {
  const list = el('p', { id: 'moves' });
  list.textContent = G.moves.length ? G.moves.map((m, i) => (i % 2 ? '' : i / 2 + 1 + '. ') + m.slice(0, 2) + '-' + m.slice(2, 4) + (m[4] ? '=' + m[4].toUpperCase() : '')).join('  ') : 'Henüz hamle yok.';
  const kids = [title('Oyun'), list];
  if (!G.result) {
    if (G.mode === 'online') kids.push(btn('Beraberlik teklif et', () => { shut(); note(room.send({ t: 'draw', id: G.id }) ? 'Beraberlik teklif edildi.' : 'Bağlantı yok.'); if (room) offered = true; }));
    kids.push(btn('Oyunu terk et', () => sheet(title('Terk edilsin mi?'), text('Oyunu rakibin kazanır.', 'soft'), btn('Evet, terk et', resign, 'main'), btn('Vazgeç', shut))));
  } else kids.push(btn('Yeniden oyna', rematch, 'main'));
  if (G.mode === 'online' && G.host) kids.push(btn('Davet linkini paylaş', share));
  const cine = store.get('cine') !== false;
  kids.push(btn(cine ? 'Savaş kamerası: açık' : 'Savaş kamerası: kapalı', () => { store.set('cine', !cine); S.view({ cine: !cine }); $('more').onclick(); }));
  kids.push(btn('Taşlar ve ipuçları', help), btn('Ana menü', leave), btn('Kapat', shut));
  sheet(...kids);
};
function resign() {
  shut(); const loser = G.mode === 'local' ? now().t : G.me;
  if (G.mode === 'online' && !G.host && !room.send({ t: 'resign', id: G.id })) return note('Bağlantı yok, birazdan tekrar dene.');
  end({ win: E.other(loser), why: 'terk' });
  if (G.mode === 'online' && G.host) publish();
}

// ---- Online ----
const sync = () => ({ t: 'sync', id: G.id, host: G.me, name: myName(), moves: G.moves, result: G.result });
function publish() { if (room) room.send(G.host ? sync() : { t: 'moves', id: G.id, moves: G.moves }); }
function restart() { begin({ mode: 'online', host: true, code: G.code, guest: G.guest, foe: G.foe, me: E.other(G.me), id: uid(), ready: G.ready }); shut(); publish(); }
const okMoves = m => Array.isArray(m) && m.length < 1200 && m.every(x => typeof x === 'string' && x.length < 6);
const okName = n => String(n || '').slice(0, 16);
function takeMoves(moves) { // kuran tarafta: misafirin tam olarak bir yeni hamlesi
  if (!okMoves(moves) || moves.length !== G.moves.length + 1 || G.result || now().t === G.me) return false;
  if (G.moves.some((m, i) => m !== moves[i])) return false;
  const m = E.find(now(), moves[moves.length - 1]); if (!m) return false;
  advance(m); return true;
}
function askDraw() {
  sheet(title('Beraberlik teklifi'), text('Rakibin beraberlik öneriyor.', 'soft'), btn('Kabul et', () => { shut(); if (G.host) { end({ win: null, why: 'anlasma' }); publish(); } else room.send({ t: 'agree', id: G.id }); }, 'main'), btn('Reddet', () => { shut(); room.send({ t: 'nodraw', id: G.id }); }));
}
function hostRoom(o) {
  link = location.origin + location.pathname + '?oda=' + o.code;
  let waiting = !o.guest;
  begin({ mode: 'online', host: true, ready: false, ...o });
  if (room) room.close();
  room = openRoom({
    code: o.code, host: true,
    onState: s => { if (!G) return; G.ready = s === 'bagli'; if (G.ready && waiting) { waiting = false; shut(); note((G.foe || 'Rakibin') + ' geldi, oyun başladı.'); } paintUi(); },
    onFail: t => sheet(title('Bağlanılamadı'), text(t), btn('Ana menü', leave, 'main')),
    onMessage(d, reply) {
      if (!G) return false;
      if (d.t === 'hello') {
        const who = String(d.who || '').slice(0, 32);
        if (!who || (G.guest && G.guest !== who)) { reply({ t: 'full' }); return false; }
        G.guest = who; G.foe = okName(d.name);
        if (d.id === G.id) takeMoves(d.moves);
        reply(sync()); save(); return true;
      }
      if (d.id !== G.id) { room.send(sync()); return; }
      if (d.t === 'moves') { takeMoves(d.moves); room.send(sync()); }
      else if (d.t === 'resign') { end({ win: G.me, why: 'terk' }); publish(); }
      else if (d.t === 'draw' && !G.result) askDraw();
      else if (d.t === 'agree' && offered) { end({ win: null, why: 'anlasma' }); publish(); }
      else if (d.t === 'nodraw') { offered = false; note('Beraberlik reddedildi.'); }
      else if (d.t === 'again' && G.result) sheet(title('Yeni oyun?'), text('Rakibin bir oyun daha istiyor. Taraflar değişir.', 'soft'), btn('Oyna', restart, 'main'), btn('Şimdi değil', shut));
    },
  });
  if (waiting) invite();
}
function invite() {
  sheet(title('Rakibini çağır'), text('Linki gönder. Açtığı anda oyun başlar.', 'soft'), text(G.code, 'code'), btn('Davet linkini paylaş', share, 'main'), text('Linki açamazsa oyunda "Online oyna" deyip bu kodu yazabilir. Bu sayfayı kapatma.', 'soft'), btn('Vazgeç', leave));
}
async function share() {
  try {
    if (navigator.share) return await navigator.share({ title: 'Kor ve Ayaz', text: 'Benimle Kor ve Ayaz oyna!', url: link });
    await navigator.clipboard.writeText(link); say('Link kopyalandı.');
  } catch (e) { if (e.name !== 'AbortError') say(link); }
  function say(t) { let p = $('shared'); if (!p) { p = text('', 'soft'); p.id = 'shared'; p.style.cssText = 'overflow-wrap:anywhere;user-select:text;-webkit-user-select:text'; body.append(p); } p.textContent = t; }
}
function joinRoom(code, saved) {
  let who = store.get('who'); if (!who) store.set('who', who = uid());
  if (room) room.close();
  if (saved) begin({ ...saved, ready: false }); else sheet(title('Odaya bağlanıyor'), text(code, 'code'), text('Bağlantı kuruluyor…', 'soft'), btn('Vazgeç', leave));
  room = openRoom({
    code, host: false,
    onState: s => {
      if (G) { G.ready = s === 'bagli'; paintUi(); return; }
      if (s === 'yok') sheet(title('Oda bulunamadı'), text('Kodu kontrol et. Odayı kuran kişinin oyunu açık olmalı; açıldığında kendiliğinden bağlanır.', 'soft'), text(code, 'code'), btn('Vazgeç', leave));
    },
    onFail: t => sheet(title('Bağlanılamadı'), text(t), btn('Ana menü', leave, 'main')),
    onMessage(d) {
      if (d.t === 'open') { room.send({ t: 'hello', who, name: myName(), id: G && G.id, moves: G ? G.moves : [] }); return; }
      if (d.t === 'full') { leave(); sheet(title('Oda dolu'), text('Bu odada iki oyuncu var. Kendin yeni bir oda kurabilirsin.', 'soft'), btn('Tamam', shut, 'main')); return; }
      if (d.t === 'sync') return adopt(d, code);
      if (!G || d.id !== G.id) return;
      if (d.t === 'draw' && !G.result) askDraw();
      if (d.t === 'nodraw') { offered = false; note('Beraberlik reddedildi.'); }
    },
  });
}
function adopt(d, code) {
  if (!okMoves(d.moves) || !['w', 'b'].includes(d.host) || typeof d.id !== 'string') return;
  const states = E.replay(d.moves); if (!states) return;
  const r = d.result && WHY[d.result.why] && [null, 'w', 'b'].includes(d.result.win) ? { win: d.result.win, why: d.result.why } : null;
  const same = G && G.id === d.id, foe = okName(d.name);
  if (same && G.moves.every((m, i) => m === d.moves[i]) && d.moves.length - G.moves.length <= 1) {
    G.foe = foe; G.ready = true;
    if (d.moves.length > G.moves.length) advance(E.find(now(), d.moves[d.moves.length - 1]));
    if (r && !G.result) end(r); else paintUi();
    return;
  }
  shut();
  begin({ mode: 'online', host: false, code, id: d.id, me: E.other(d.host), foe, moves: d.moves, result: r, ready: true });
  if (!same) note('Oyun başladı. Sen ' + TEAM[G.me] + ' tarafısın.');
}

// ---- Menü ----
function menu() {
  const s = store.get('save'), fresh = s && Array.isArray(s.moves) && !s.result && Date.now() - s.at < 864e5 && (s.moves.length || s.guest || (s.mode === 'online' && !s.host));
  $('resume').hidden = !fresh; $('goOnline').className = fresh ? '' : 'main';
  $('resume').onclick = () => { sound('move'); if (s.mode !== 'online') begin(s); else if (s.host) hostRoom({ code: s.code, me: s.me, id: s.id, guest: s.guest, foe: s.foe, moves: s.moves }); else joinRoom(s.code, s); };
}
$('goLocal').onclick = () => { sound('move'); begin({ mode: 'local', me: 'w' }); };
$('goAi').onclick = () => {
  let level = store.get('level') || 2, side = 'w';
  sheet(title('Bilgisayara karşı'), text('Zorluk', 'soft'), choice([[1, 'Çırak'], [2, 'Usta'], [3, 'Kâhin']], level, v => { level = v; }), text('Tarafın (Kor başlar)', 'soft'), choice(SIDES, side, v => { side = v; }),
    btn('Başla', () => { store.set('level', level); shut(); sound('move'); begin({ mode: 'ai', me: toss(side), level }); }, 'main'), btn('Vazgeç', shut));
};
$('goOnline').onclick = () => online();
function online(code = '') {
  let side = '?';
  const [nameBox, name] = field('name', 'Adın', myName(), { maxLength: 16 }), [codeBox, input] = field('code', 'Oda kodu', code, { maxLength: 6, autocapitalize: 'characters', spellcheck: false });
  const keep = () => { store.set('name', name.value.trim()); sound('move'); };
  const warn = text('', 'soft'); warn.setAttribute('role', 'alert');
  const join = () => { const c = cleanCode(input.value); if (c.length !== 6) { warn.textContent = 'Oda kodu 6 karakter olmalı.'; return; } keep(); joinRoom(c); };
  const joinBtn = btn('Odaya katıl', join, code ? 'main' : '');
  const make = [text('Tarafın (Kor başlar)', 'soft'), choice(SIDES, side, v => { side = v; }), btn('Oda kur', () => { keep(); hostRoom({ code: newCode(), me: toss(side), id: uid() }); }, 'main')];
  sheet(title(code ? 'Oyuna davet edildin' : 'Online oyna'), nameBox, ...(code ? [codeBox, joinBtn] : [...make, codeBox, joinBtn]), warn, btn('Vazgeç', shut));
}
function help() {
  const d = el('dl');
  [['Piyon', 'Mızraklı muhafız ya da kalkanlı asker'], ['Kale', 'Zırhlı şövalye, iki elle kılıç kullanır'], ['At', 'Atlı şövalye, mızrakla hücum eder'], ['Fil', 'Asasından alev ya da ayaz püskürten büyücü'], ['Vezir', 'Asasıyla büyü savuran kraliçe'], ['Şah', 'Taçlı ve pelerinli hükümdar']].forEach(([a, b]) => d.append(el('dt', { textContent: a }), el('dd', { textContent: b })));
  sheet(title('Taşlar ve ipuçları'), d, text('Taşa dokun, sonra ışıklı kareye dokun. Alt köşedeki düğme görünümü değiştirir. Dövüş uzun gelirse ekrana dokun, hızlanır. Savaş kamerasını oyun menüsünden kapatabilirsin. Tek parmakla sürükleyerek tahtayı çevir, iki parmakla yakınlaştır.'), text('iPhone ve iPad\'de ana ekrana eklemek için Safari\'de Paylaş, ardından Ana Ekrana Ekle.', 'soft'), btn('Kapat', shut, 'main'));
}
$('goHelp').onclick = help;

S.setBoard(E.initial().b);
menu();
const invited = cleanCode(new URLSearchParams(location.search).get('oda'));
if (invited.length === 6) {
  const s = store.get('save');
  if (s && s.mode === 'online' && s.code === invited && !s.host) $('resume').onclick(); else online(invited);
}
if (location.hostname === 'localhost') window.dev = { S, begin, get G() { return G; } };
