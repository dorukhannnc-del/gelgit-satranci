// Taş görselleri tek yerde. Görseli değiştirmek için yalnızca bu tabloyu düzenle.
// model : 3D heykel dosyaları (m/<ad>.bin, m/<ad>_c1.jpg, m/<ad>_c2.jpg, m/<ad>_n.jpg). shape: iki tarafın ortak gövdesi
// image : arayüz simgesi için dış görsel yuvası (ör. { w: 'm/kor-sah.png', b: 'm/ayaz-sah.png' }); boşsa svg katmanları çizilir
// svg   : [silüet, oyma çizgileri], 48 × 48
export const pieceAssets = {
  p: { name: 'Piyon', about: 'Mızraklı muhafız ya da kalkanlı asker', model: { w: 'wp', b: 'bp' }, image: null, svg: ['M24 5c6 0 9 4 9 10v6l-3 4c6 1 9 5 9 11H9c0-6 3-10 9-11l-3-4v-6c0-6 3-10 9-10z', 'M17 17h14M24 17v9M14 31h20'] },
  r: { name: 'Kale', about: 'Zırhlı şövalye, iki elle kılıç kullanır', model: { w: 'wr', b: 'br' }, image: null, svg: ['M11 5h6v5h4V5h6v5h4V5h6v12l-4 3v9l4 7H11l4-7v-9l-4-3z', 'M14 16h20M18 23h12M24 23v9'] },
  n: { name: 'At', about: 'Atlı şövalye, mızrakla hücum eder', model: { w: 'wn', b: 'bn', shape: 'n' }, image: null, svg: ['M19 4l5 5c9 1 14 9 14 18 0 4-1 6-1 9H14c0-8 7-10 8-16-4 3-6 2-9 5l-5-4c0-7 6-11 8-15z', 'M19 15h3M28 13c5 4 6 10 5 18M24 20l6 3'] },
  b: { name: 'Fil', about: 'Savaş baltasıyla biçen keşiş', model: { w: 'wb', b: 'bb' }, image: null, svg: ['M24 3c7 5 10 12 8 19l-2 4c5 2 8 5 8 10H10c0-5 3-8 8-10l-2-4C14 15 17 8 24 3z', 'M28 10l-6 9M18 25h12M24 28v8'] },
  q: { name: 'Vezir', about: 'Art arda kılıç savuran kraliçe', model: { w: 'wq', b: 'bq' }, image: null, svg: ['M6 11l8 8 3-13 7 12 7-12 3 13 8-8-6 18 2 7H10l2-7z', 'M13 28h22M12 32h24'] },
  k: { name: 'Şah', about: 'Taçlı ve pelerinli hükümdar', model: { w: 'wk', b: 'bk' }, image: null, svg: ['M21 2h6v4h4v5h-4v4c8-3 15 1 15 8 0 5-4 8-6 10l1 3H11l1-3c-2-2-6-5-6-10 0-7 7-11 15-8v-4h-4V6h4z', 'M24 16v13M14 31h20'] },
};
const NS = 'http://www.w3.org/2000/svg';
const node = (tag, a) => { const n = document.createElementNS(NS, tag); for (const k in a) n.setAttribute(k, a[k]); return n; };
// Katmanlar: koyu dış hat, taş gövde, gölgeli sağ yüz, oyma çizgileri, sol kenar ışığı, kaide
export function icon(kind, side, size = 20) {
  const a = pieceAssets[kind], own = a.image && a.image[side];
  if (own) return Object.assign(new Image(size, size), { src: own, alt: a.name });
  const [body, lines] = a.svg, s = node('svg', { viewBox: '0 0 48 48', width: size, height: size, role: 'img', 'aria-label': a.name, class: 'pc ' + side });
  s.append(node('path', { d: body + 'M7 38h34v7H7z', class: 'edge' }), node('path', { d: body, fill: `url(#pc-${side})` }), node('path', { d: 'M7 38h34v7H7z', fill: `url(#pc-${side})` }), node('path', { d: lines, class: 'cut' }), node('path', { d: body + 'M7 38h34v7H7z', class: 'rim', stroke: `url(#pc-rim-${side})` }));
  return s;
}
{ // renk geçişleri bir kez tanımlanır: w bazalt + ateş kenarı, b mermer + ay kenarı
  const s = node('svg', { width: 0, height: 0, 'aria-hidden': true, style: 'position:absolute' });
  const grad = (id, stops) => { const g = node('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 0.25 }); for (const [o, c, q = 1] of stops) g.append(node('stop', { offset: o, 'stop-color': c, 'stop-opacity': q })); s.append(g); };
  grad('pc-w', [[0, '#6b7077'], [0.5, '#4b5058'], [0.52, '#30343b'], [1, '#22252b']]); grad('pc-b', [[0, '#f4f0e6'], [0.5, '#d9d4c8'], [0.52, '#a9a59b'], [1, '#86837b']]);
  grad('pc-rim-w', [[0, '#ffab57'], [0.55, '#ffab57', 0]]); grad('pc-rim-b', [[0, '#ffffff'], [0.55, '#bcd6f2', 0]]);
  document.body.append(s);
}
