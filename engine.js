// Satranç kuralları ve bilgisayar rakip. Sayfada, Worker içinde ve Node'da çalışır.
// Kareler 0..63: 0 = a1, 7 = h1, 63 = h8. Büyük harf beyaz (Mercan), küçük harf siyah (Derinlik).
(function (root) {
  const START = 'RNBQKBNRPPPPPPPP' + '.'.repeat(32) + 'pppppppprnbqkbnr';
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const ALL = DIAG.concat(ORTH);
  const JUMP = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const RIGHTS = { 0: 2, 7: 1, 4: 3, 56: 8, 63: 4, 60: 12 }; // 1 K, 2 Q, 4 k, 8 q

  const color = p => (p === '.' ? '' : p < 'a' ? 'w' : 'b');
  const other = c => (c === 'w' ? 'b' : 'w');
  const name = s => 'abcdefgh'[s & 7] + ((s >> 3) + 1);
  const square = n => 'abcdefgh'.indexOf(n[0]) + (n[1] - 1) * 8;
  const uci = m => name(m.f) + name(m.t) + (m.p || '');

  function initial() { return { b: START.split(''), t: 'w', c: 15, ep: -1, h: 0 }; }

  function fromFen(fen) {
    const [rows, t, c, ep, h] = fen.split(' ');
    const b = Array(64).fill('.');
    rows.split('/').forEach((row, i) => {
      let x = 0;
      for (const ch of row) { if (ch > '0' && ch < '9') x += +ch; else b[(7 - i) * 8 + x++] = ch; }
    });
    let bits = 0;
    'KQkq'.split('').forEach((ch, i) => { if (c.includes(ch)) bits |= 1 << i; });
    return { b, t, c: bits, ep: ep === '-' ? -1 : square(ep), h: +h || 0 };
  }

  function attacked(b, s, by) {
    const x = s & 7, y = s >> 3, w = by === 'w';
    const at = (dx, dy) => { const X = x + dx, Y = y + dy; return X < 0 || X > 7 || Y < 0 || Y > 7 ? '' : b[Y * 8 + X]; };
    const pawn = w ? 'P' : 'p', dy = w ? -1 : 1;
    if (at(1, dy) === pawn || at(-1, dy) === pawn) return true;
    const n = w ? 'N' : 'n', k = w ? 'K' : 'k', q = w ? 'Q' : 'q';
    for (const [i, j] of JUMP) if (at(i, j) === n) return true;
    for (const [i, j] of ALL) if (at(i, j) === k) return true;
    for (const [dirs, r] of [[DIAG, w ? 'B' : 'b'], [ORTH, w ? 'R' : 'r']])
      for (const [i, j] of dirs)
        for (let d = 1; d < 8; d++) {
          const p = at(i * d, j * d);
          if (p === '') break;
          if (p === '.') continue;
          if (p === r || p === q) return true;
          break;
        }
    return false;
  }

  const kingAt = (b, c) => b.indexOf(c === 'w' ? 'K' : 'k');
  const inCheck = s => attacked(s.b, kingAt(s.b, s.t), other(s.t));

  function pseudo(s, capturesOnly) {
    const out = [], { b, t } = s, w = t === 'w';
    for (let f = 0; f < 64; f++) {
      const p = b[f];
      if (color(p) !== t) continue;
      const x = f & 7, y = f >> 3, kind = p.toLowerCase();
      if (kind === 'p') {
        const d = w ? 8 : -8, last = w ? 7 : 0;
        const add = to => {
          if (to >> 3 === last) for (const pr of 'qrbn') out.push({ f, t: to, p: pr });
          else out.push({ f, t: to });
        };
        if (b[f + d] === '.' && (!capturesOnly || (f + d) >> 3 === last)) {
          add(f + d);
          if (y === (w ? 1 : 6) && b[f + 2 * d] === '.' && !capturesOnly) out.push({ f, t: f + 2 * d });
        }
        for (const dx of [-1, 1]) {
          if (x + dx < 0 || x + dx > 7) continue;
          const to = f + d + dx;
          if (color(b[to]) === other(t)) add(to);
          else if (to === s.ep) out.push({ f, t: to, ep: 1 });
        }
        continue;
      }
      const dirs = kind === 'n' ? JUMP : kind === 'b' ? DIAG : kind === 'r' ? ORTH : ALL;
      const far = kind === 'n' || kind === 'k' ? 1 : 7;
      for (const [i, j] of dirs)
        for (let d = 1; d <= far; d++) {
          const X = x + i * d, Y = y + j * d;
          if (X < 0 || X > 7 || Y < 0 || Y > 7) break;
          const to = Y * 8 + X;
          if (b[to] === '.') { if (!capturesOnly) out.push({ f, t: to }); continue; }
          if (color(b[to]) !== t) out.push({ f, t: to });
          break;
        }
      if (kind === 'k' && !capturesOnly) {
        const e = other(t), k = w ? 1 : 4, q = w ? 2 : 8;
        if (s.c & (k | q) && !attacked(b, f, e)) {
          if (s.c & k && b[f + 1] === '.' && b[f + 2] === '.' && !attacked(b, f + 1, e)) out.push({ f, t: f + 2, castle: 1 });
          if (s.c & q && b[f - 1] === '.' && b[f - 2] === '.' && b[f - 3] === '.' && !attacked(b, f - 1, e)) out.push({ f, t: f - 2, castle: 1 });
        }
      }
    }
    return out;
  }

  function play(s, m) {
    const b = s.b.slice(), p = b[m.f], w = s.t === 'w', pawn = p === 'P' || p === 'p';
    const taken = b[m.t] !== '.' || m.ep;
    b[m.t] = m.p ? (w ? m.p.toUpperCase() : m.p) : p;
    b[m.f] = '.';
    if (m.ep) b[m.t + (w ? -8 : 8)] = '.';
    if (m.castle) {
      const right = m.t > m.f, from = right ? m.f + 3 : m.f - 4, to = right ? m.f + 1 : m.f - 1;
      b[to] = b[from]; b[from] = '.';
    }
    return {
      b, t: other(s.t), c: s.c & ~(RIGHTS[m.f] || 0) & ~(RIGHTS[m.t] || 0),
      ep: pawn && Math.abs(m.t - m.f) === 16 ? (m.f + m.t) / 2 : -1,
      h: pawn || taken ? 0 : s.h + 1,
    };
  }

  function legal(s) {
    return pseudo(s).filter(m => { const n = play(s, m); return !attacked(n.b, kingAt(n.b, s.t), n.t); });
  }

  const find = (s, text) => legal(s).find(m => uci(m) === text) || null;

  // Geçerken alma yalnızca gerçekten oynanabiliyorsa konumu farklı kılar.
  const key = s => s.b.join('') + s.t + s.c + (s.ep >= 0 && legal(s).some(m => m.ep) ? s.ep : '-');

  function bare(b) {
    const rest = [];
    b.forEach((p, i) => { if (p !== '.' && p !== 'K' && p !== 'k') rest.push([p.toLowerCase(), ((i >> 3) + i) & 1]); });
    if (!rest.length) return true;
    if (rest.length === 1) return rest[0][0] === 'n' || rest[0][0] === 'b';
    return rest.every(r => r[0] === 'b' && r[1] === rest[0][1]);
  }

  // states: oyunun başından beri bütün konumlar. null = oyun sürüyor.
  function result(states) {
    const s = states[states.length - 1];
    if (!legal(s).length) return inCheck(s) ? { win: other(s.t), why: 'mat' } : { win: null, why: 'pat' };
    if (bare(s.b)) return { win: null, why: 'yetersiz' };
    if (s.h >= 100) return { win: null, why: 'elli' };
    const k = key(s);
    if (states.filter(x => x.t === s.t && x.c === s.c && key(x) === k).length >= 3) return { win: null, why: 'tekrar' };
    return null;
  }

  // Hamle dizisini baştan oynatır; geçersiz hamlede null döner (ağdan gelen veri için).
  function replay(moves) {
    const states = [initial()];
    for (const text of moves) {
      const m = find(states[states.length - 1], text);
      if (!m) return null;
      states.push(play(states[states.length - 1], m));
    }
    return states;
  }

  const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  function evaluate(s) {
    let score = 0, heavy = 0;
    for (const p of s.b) if ('qrbn'.includes(p.toLowerCase())) heavy += VAL[p.toLowerCase()];
    for (let i = 0; i < 64; i++) {
      const p = s.b[i];
      if (p === '.') continue;
      const w = p < 'a', k = p.toLowerCase(), x = i & 7, y = w ? i >> 3 : 7 - (i >> 3);
      const mid = 3.5 - Math.max(Math.abs(x - 3.5), Math.abs((i >> 3) - 3.5));
      let v = VAL[k];
      if (k === 'p') v += y * y * (heavy < 2600 ? 4 : 2) + (x > 1 && x < 6 ? mid * 9 : 0);
      else if (k === 'n') v += mid * 16 - 20;
      else if (k === 'b') v += mid * 8 + (y === 0 ? -12 : 0);
      else if (k === 'r') v += y === 6 ? 22 : x === 3 || x === 4 ? 8 : 0;
      else if (k === 'q') v += mid * 3;
      else v += heavy < 2600 ? mid * 14 : (y === 0 ? (x === 6 || x === 2 ? 38 : 0) : -28 * y);
      score += w ? v : -v;
    }
    return s.t === 'w' ? score : -score;
  }

  function think(s, level) {
    const end = Date.now() + [0, 300, 700, 1600][level], maxDepth = [0, 1, 2, 8][level];
    let nodes = 0;
    const order = (b, ms) => ms.map(m => {
      const v = b[m.t] === '.' ? 0 : VAL[b[m.t].toLowerCase()] * 10 - VAL[b[m.f].toLowerCase()] + 5000;
      return [v + (m.p === 'q' ? 9000 : 0), m];
    }).sort((a, c) => c[0] - a[0]).map(e => e[1]);
    const safe = (n, side) => !attacked(n.b, kingAt(n.b, side), n.t);
    function search(st, d, a, z, ply) {
      if ((++nodes & 511) === 0 && Date.now() > end) throw 'time';
      const check = d <= 0 && ply < 12 && inCheck(st), quiet = d <= 0 && !check;
      if (quiet) { const e = evaluate(st); if (e >= z || ply > 14) return e; if (e > a) a = e; }
      if (st.h >= 100) return 0;
      let any = false;
      for (const m of order(st.b, pseudo(st, quiet))) {
        const n = play(st, m);
        if (!safe(n, st.t)) continue;
        any = true;
        const v = -search(n, d - 1, -z, -a, ply + 1);
        if (v > a) a = v;
        if (a >= z) return a;
      }
      if (!any && !quiet) return inCheck(st) ? -100000 + ply : 0;
      return a;
    }
    let root = legal(s), best = root[0];
    if (level === 1 && Math.random() < 0.3) return uci(root[Math.floor(Math.random() * root.length)]);
    const noise = [0, 90, 25, 6][level];
    const jitter = new Map(root.map(m => [m, Math.random() * noise]));
    root = order(s.b, root);
    try {
      for (let d = 1; d <= maxDepth; d++) {
        let top = -Infinity, pick = root[0];
        for (const m of root) {
          const v = -search(play(s, m), d - 1, -1e6, -(top - noise), 1) + jitter.get(m);
          if (v > top) { top = v; pick = m; }
        }
        best = pick;
        root = [pick, ...root.filter(m => m !== pick)];
        if (top > 90000) break;
      }
    } catch (e) { if (e !== 'time') throw e; }
    return uci(best);
  }

  const api = { initial, fromFen, legal, play, find, uci, name, square, color, other, inCheck, kingAt, result, replay, think };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Engine = api;
  if (typeof WorkerGlobalScope !== 'undefined')
    root.onmessage = e => root.postMessage({ id: e.data.id, move: think(e.data.state, e.data.level) });
})(typeof self !== 'undefined' ? self : this);
