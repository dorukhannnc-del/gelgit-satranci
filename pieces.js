// Taş görselleri tek yerde. Görseli değiştirmek için yalnızca bu tabloyu düzenle.
// model : 3D asker dosyaları (m/<ad>.bin; renk m/<ad>_c1.jpg ve _c2.jpg, yüzey _n.jpg, parlaklık _o.jpg). w Osmanlı, b Roma
// image : arayüz simgesi için dış görsel yuvası (ör. { w: 'm/osmanli-sah.png', b: 'm/roma-sah.png' }); boşsa svg katmanları çizilir
// svg   : [silüet, oyma çizgileri], 48 × 48
export const pieceAssets = {
  p: { name: 'Piyon', about: 'Yeniçeri ya da lejyoner', model: { w: 'op', b: 'rp' }, image: null, svg: ['M24 5c6 0 9 4 9 10v6l-3 4c6 1 9 5 9 11H9c0-6 3-10 9-11l-3-4v-6c0-6 3-10 9-10z', 'M17 17h14M24 17v9M14 31h20'] },
  r: { name: 'Kale', about: 'Mızraklı ve kalkanlı muhafız', model: { w: 'or', b: 'rr' }, image: null, svg: ['M11 5h6v5h4V5h6v5h4V5h6v12l-4 3v9l4 7H11l4-7v-9l-4-3z', 'M14 16h20M18 23h12M24 23v9'] },
  n: { name: 'At', about: 'Mızrakla hücum eden sipahi ya da Roma süvarisi', model: { w: 'on', b: 'rn' }, image: null, svg: ['M19 4l5 5c9 1 14 9 14 18 0 4-1 6-1 9H14c0-8 7-10 8-16-4 3-6 2-9 5l-5-4c0-7 6-11 8-15z', 'M19 15h3M28 13c5 4 6 10 5 18M24 20l6 3'] },
  b: { name: 'Fil', about: 'Kılıç ustası akıncı ya da gladyatör', model: { w: 'ob', b: 'rb' }, image: null, svg: ['M24 3c7 5 10 12 8 19l-2 4c5 2 8 5 8 10H10c0-5 3-8 8-10l-2-4C14 15 17 8 24 3z', 'M28 10l-6 9M18 25h12M24 28v8'] },
  q: { name: 'Vezir', about: 'Sadrazam ya da senatör, art arda kılıç savurur', model: { w: 'oq', b: 'rq' }, image: null, svg: ['M6 11l8 8 3-13 7 12 7-12 3 13 8-8-6 18 2 7H10l2-7z', 'M13 28h22M12 32h24'] },
  k: { name: 'Şah', about: 'Padişah ya da imparator', model: { w: 'ok', b: 'rk' }, image: null, svg: ['M24 2c3 2 4 5 3 9v4c8-3 15 1 15 8 0 5-4 8-6 10l1 3H11l1-3c-2-2-6-5-6-10 0-7 7-11 15-8v-4c-1-4 0-7 3-9z', 'M24 16v13M14 31h20'] },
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
{ // renk geçişleri bir kez tanımlanır: w Osmanlı yeşili, b Roma kızılı
  const s = node('svg', { width: 0, height: 0, 'aria-hidden': true, style: 'position:absolute' });
  const grad = (id, stops) => { const g = node('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 0.25 }); for (const [o, c, q = 1] of stops) g.append(node('stop', { offset: o, 'stop-color': c, 'stop-opacity': q })); s.append(g); };
  grad('pc-w', [[0, '#3fd09a'], [0.5, '#1fa173'], [0.52, '#147754'], [1, '#0d5a40']]); grad('pc-b', [[0, '#f0604a'], [0.5, '#cf3a2a'], [0.52, '#9c2318'], [1, '#74170f']]);
  grad('pc-rim-w', [[0, '#c9ffe6'], [0.55, '#c9ffe6', 0]]); grad('pc-rim-b', [[0, '#ffd9a8'], [0.55, '#ffd9a8', 0]]);
  document.body.append(s);
}
