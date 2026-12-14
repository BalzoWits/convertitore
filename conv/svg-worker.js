// Ricalco vettoriale con Potrace (curve di Bézier lisce), un livello per colore.
// Gira in un worker di tipo modulo, così la pagina non si blocca.
import { potrace, init } from '../lib/potrace.js';

const pronto = init();

onmessage = async (e) => {
  const { id, data, width, height, pal, opz } = e.data;
  try {
    await pronto;
    postMessage({ id, svg: await ricalca(new Uint8ClampedArray(data), width, height, pal, opz) });
  } catch (err) {
    postMessage({ id, errore: err && err.message ? err.message : String(err) });
  }
};

async function ricalca(px, w, h, pal, opz) {
  const n = w * h;
  // 1. ogni pixel prende il colore più vicino della tavolozza
  const idx = new Uint8Array(n);
  const trasp = pal.findIndex((c) => c.a === 0);
  const conti = new Float64Array(pal.length);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    let k = 0;
    if (trasp >= 0 && px[i + 3] < 128) k = trasp;
    else {
      let m = Infinity;
      for (let j = 0; j < pal.length; j++) {
        if (j === trasp) continue;
        const c = pal[j];
        const v = (c.r - px[i]) ** 2 + (c.g - px[i + 1]) ** 2 + (c.b - px[i + 2]) ** 2;
        if (v < m) { m = v; k = j; }
      }
    }
    idx[p] = k;
    conti[k]++;
  }
  // 2. ordine dei livelli: il più esteso fa da sfondo, poi via via i più piccoli sopra.
  //    Ogni livello copre anche i colori che verranno dopo: le forme si sovrappongono
  //    invece di toccarsi, quindi fra una zona e l'altra non restano fessure.
  const ordine = pal.map((_, j) => j).filter((j) => conti[j] > 0).sort((a, b) => conti[b] - conti[a]);
  let sfondo = null;
  if (trasp >= 0) ordine.splice(ordine.indexOf(trasp), 1);
  else sfondo = ordine.shift();
  const rango = new Int16Array(pal.length).fill(-1);
  ordine.forEach((j, r) => { rango[j] = r; });

  const strati = [];
  const maschera = new Uint8ClampedArray(n * 4);
  for (let r = 0; r < ordine.length; r++) {
    let pieni = 0;
    for (let p = 0, i = 0; p < n; p++, i += 4) {
      const dentro = rango[idx[p]] >= r;
      const v = dentro ? 0 : 255;
      maschera[i] = maschera[i + 1] = maschera[i + 2] = v;
      maschera[i + 3] = 255;
      if (dentro) pieni++;
    }
    if (!pieni) continue;
    const s = await potrace(new ImageData(maschera, w, h), {
      extractcolors: false, pathonly: false, turdsize: opz.turdsize, turnpolicy: 4,
      alphamax: opz.alphamax, opticurve: 1, opttolerance: opz.opttolerance,
    });
    const d = [...s.matchAll(/<path d="([^"]*)"/g)].map((m) => m[1]).join(' ');
    if (d) {
      const c = pal[ordine[r]];
      strati.push(`<path fill="${hex(c)}" d="${d}"/>`);
    }
  }
  const fondo = sfondo !== null ? `<rect width="${w}" height="${h}" fill="${hex(pal[sfondo])}"/>` : '';
  // Potrace lavora in decimi di pixel con l'asse y verso l'alto
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${opz.W}" height="${opz.H}" viewBox="0 0 ${w} ${h}">${fondo}` +
    `<g transform="translate(0,${h}) scale(0.1,-0.1)">${strati.join('')}</g></svg>`;
}

const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, '0')).join('');
