// Immagini: decodifica col browser (HEIC con heic2any), codifica con canvas,
// AVIF con libavif (wasm), BMP e ICO scritti a mano, PDF con pdf-lib.
import { perOgni, conExt, caricaScript, pausa } from './util.js';

const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', pdf: 'application/pdf' };

export async function converti(t, items, o, ctx) {
  if (t === 'pdf') return versoPdf(items, o, ctx);
  return perOgni(items, ctx, async (it) => {
    const src = await decodifica(it, o);
    if (t === 'ico') return { nome: conExt(it.file.name, 'ico'), blob: await ico(src, o['ico-misure']) };
    if (t === 'svg') return { nome: conExt(it.file.name, 'svg'), blob: await ricalca(ridimensiona(src, o['lato-max']), o, ctx, it.file.name) };
    const c = ridimensiona(src, o['lato-max']);
    const blob = await codifica(c, t, o);
    return { nome: conExt(it.file.name, t), blob };
  });
}

// ---------- lettura ----------
async function decodifica(it, o) {
  let blob = it.file;
  if (it.fmt === 'heic') {
    const heic2any = await caricaScript('lib/heic2any.min.js', 'heic2any');
    try {
      const r = await heic2any({ blob, toType: 'image/png' });
      blob = Array.isArray(r) ? r[0] : r;
    } catch (e) {
      throw new Error('Non riesco a leggere questa foto HEIC' + (e?.message ? ` (${e.message})` : ''));
    }
  }
  if (it.fmt === 'svg') return svgCanvas(blob, +o['svg-lato'] || 1024);
  try {
    const bmp = await createImageBitmap(blob);
    const c = tela(bmp.width, bmp.height);
    c.getContext('2d').drawImage(bmp, 0, 0);
    bmp.close();
    return c;
  } catch {
    const img = await caricaImg(blob);
    const c = tela(img.naturalWidth, img.naturalHeight);
    c.getContext('2d').drawImage(img, 0, 0);
    return c;
  }
}

function caricaImg(blob) {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('Il browser non riesce a leggere questa immagine')); };
    img.src = url;
  });
}

async function svgCanvas(blob, lato) {
  let testo = await blob.text();
  const doc = new DOMParser().parseFromString(testo, 'image/svg+xml');
  const svg = doc.documentElement;
  if (svg.nodeName !== 'svg') throw new Error('SVG non valido');
  let w = parseFloat(svg.getAttribute('width')), h = parseFloat(svg.getAttribute('height'));
  const vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0 && (!(w > 0) || !(h > 0) || /%$/.test(svg.getAttribute('width') || ''))) { w = vb[2]; h = vb[3]; }
  if (!(w > 0) || !(h > 0)) { w = h = 300; }
  const k = lato / Math.max(w, h);
  const W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
  // dimensioni esplicite, così il browser lo disegna nitido alla misura chiesta
  if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('width', W); svg.setAttribute('height', H);
  if (!svg.getAttribute('xmlns')) svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  testo = new XMLSerializer().serializeToString(svg);
  const img = await caricaImg(new Blob([testo], { type: 'image/svg+xml' }));
  const c = tela(W, H);
  c.getContext('2d').drawImage(img, 0, 0, W, H);
  return c;
}

function tela(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function ridimensiona(c, latoMax) {
  const m = +latoMax;
  if (!(m > 0) || Math.max(c.width, c.height) <= m) return c;
  const k = m / Math.max(c.width, c.height);
  // dimezzamenti successivi: più nitido di un solo salto grande
  let cur = c;
  while (Math.max(cur.width, cur.height) * 0.5 > m) {
    const n = tela(Math.round(cur.width / 2), Math.round(cur.height / 2));
    const g = n.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.drawImage(cur, 0, 0, n.width, n.height);
    cur = n;
  }
  const out = tela(Math.max(1, Math.round(c.width * k)), Math.max(1, Math.round(c.height * k)));
  const g = out.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(cur, 0, 0, out.width, out.height);
  return out;
}

function conSfondo(c, colore) {
  const n = tela(c.width, c.height);
  const g = n.getContext('2d');
  g.fillStyle = colore || '#ffffff';
  g.fillRect(0, 0, n.width, n.height);
  g.drawImage(c, 0, 0);
  return n;
}

// ---------- scrittura ----------
function toBlob(c, mime, q) {
  return new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error('Immagine troppo grande per il browser'))), mime, q));
}

async function codifica(c, t, o) {
  if (t === 'png') return toBlob(c, 'image/png');
  if (t === 'jpg') return toBlob(conSfondo(c, o.sfondo), 'image/jpeg', (o['qualita-jpg'] ?? 85) / 100);
  if (t === 'webp') return toBlob(c, 'image/webp', (o['qualita-webp'] ?? 85) / 100);
  if (t === 'avif') return avif(c, o['qualita-avif'] ?? 60);
  if (t === 'bmp') return bmp(conSfondo(c, o.sfondo));
  throw new Error('Formato non gestito: ' + t);
}

let avifMod;
async function avif(c, qualita) {
  if (!avifMod) {
    const { default: factory } = await import('../lib/avif/avif_enc.js');
    avifMod = factory({ noInitialRun: true });
  }
  const m = await avifMod;
  await pausa();
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  const out = m.encode(new Uint8Array(d.data.buffer), c.width, c.height, {
    quality: qualita, qualityAlpha: -1, denoiseLevel: 0, tileColsLog2: 0, tileRowsLog2: 0, speed: 6,
    subsample: 1, chromaDeltaQ: false, sharpness: 0, tune: 0, enableSharpYUV: false, bitDepth: 8, lossless: false,
  });
  if (!out) throw new Error('Codifica AVIF non riuscita');
  return new Blob([out], { type: MIME.avif });
}

function bmp(c) {
  const w = c.width, h = c.height;
  const px = c.getContext('2d').getImageData(0, 0, w, h).data;
  const riga = (w * 3 + 3) & ~3;
  const size = 54 + riga * h;
  const b = new DataView(new ArrayBuffer(size));
  b.setUint16(0, 0x4d42, true); b.setUint32(2, size, true); b.setUint32(10, 54, true);
  b.setUint32(14, 40, true); b.setInt32(18, w, true); b.setInt32(22, h, true);
  b.setUint16(26, 1, true); b.setUint16(28, 24, true); b.setUint32(34, riga * h, true);
  b.setInt32(38, 2835, true); b.setInt32(42, 2835, true);
  const u = new Uint8Array(b.buffer);
  for (let y = 0; y < h; y++) {
    let p = 54 + (h - 1 - y) * riga;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      u[p++] = px[i + 2]; u[p++] = px[i + 1]; u[p++] = px[i];
    }
  }
  return new Blob([b.buffer], { type: MIME.bmp });
}

// ICO con dentro dei PNG (va bene da Windows Vista in poi e per i siti)
async function ico(c, misure) {
  const lati = (misure && misure.length ? misure : [16, 32, 48, 256]).slice().sort((a, b) => a - b);
  const pngs = [];
  for (const l of lati) {
    const q = tela(l, l);
    const g = q.getContext('2d');
    g.imageSmoothingQuality = 'high';
    const src = ridimensiona(c, l);
    const k = Math.min(l / src.width, l / src.height);
    const w = src.width * k, h = src.height * k;
    g.drawImage(src, (l - w) / 2, (l - h) / 2, w, h);
    pngs.push(new Uint8Array(await (await toBlob(q, 'image/png')).arrayBuffer()));
  }
  const testa = 6 + 16 * lati.length;
  const tot = testa + pngs.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(tot);
  const v = new DataView(out.buffer);
  v.setUint16(2, 1, true); v.setUint16(4, lati.length, true);
  let off = testa;
  lati.forEach((l, i) => {
    const e = 6 + 16 * i;
    out[e] = l >= 256 ? 0 : l; out[e + 1] = l >= 256 ? 0 : l;
    v.setUint16(e + 4, 1, true); v.setUint16(e + 6, 32, true);
    v.setUint32(e + 8, pngs[i].length, true); v.setUint32(e + 12, off, true);
    out.set(pngs[i], off); off += pngs[i].length;
  });
  return new Blob([out], { type: MIME.ico });
}

// ---------- SVG (ricalco vettoriale) ----------
const DETTAGLIO = {
  // lato massimo su cui ricalcare, tolleranze di linee/curve, macchie più piccole di pathomit px ignorate
  basso: { lato: 600, ltres: 2, qtres: 2, pathomit: 16, blurradius: 2 },
  medio: { lato: 1000, ltres: 1, qtres: 1, pathomit: 8, blurradius: 1 },
  alto: { lato: 1600, ltres: 0.5, qtres: 0.5, pathomit: 4, blurradius: 0 },
};
let worker, idWorker = 0;
const attese = new Map();

async function ricalca(c, o, ctx, nome) {
  const d = DETTAGLIO[o['svg-dettaglio']] || DETTAGLIO.medio;
  const W = c.width, H = c.height;
  const piccola = ridimensiona(c, d.lato);
  const img = piccola.getContext('2d').getImageData(0, 0, piccola.width, piccola.height);
  // i colori li scelgo io: la quantizzazione della libreria su un JPG crea tanti
  // grigi "quasi bianchi" dovuti alla compressione, cioè migliaia di macchioline
  const scelta = o['svg-colori'] || 'auto';
  const pal = scelta === '2'
    ? [{ r: 0, g: 0, b: 0, a: 255, n: 0 }, { r: 255, g: 255, b: 255, a: 255, n: 1 }]
    : tavolozza(img.data, scelta === 'auto' ? 0 : +scelta);
  const opzioni = {
    ltres: d.ltres, qtres: d.qtres, pathomit: d.pathomit, rightangleenhance: true,
    pal: pal.map(({ r, g, b, a }) => ({ r, g, b, a })), colorquantcycles: 1, mincolorratio: 0,
    // il bordo dello stesso colore chiude le fessure fra zone vicine
    blurradius: d.blurradius, blurdelta: 20, strokewidth: 1, linefilter: pal.length <= 4,
    scale: 1, roundcoords: 1, viewbox: true, desc: false, lcpr: 0, qcpr: 0,
  };
  if (!worker) {
    worker = new Worker(new URL('./svg-worker.js', import.meta.url));
    worker.onmessage = (e) => { const a = attese.get(e.data.id); attese.delete(e.data.id); a?.(e.data); };
  }
  ctx.stato(`${nome}: ricalco in vettoriale…`);
  const id = ++idWorker;
  const r = await new Promise((ok) => {
    attese.set(id, ok);
    worker.postMessage({ id, data: img.data.buffer, width: img.width, height: img.height, opzioni }, [img.data.buffer]);
  });
  if (r.errore) throw new Error('Ricalco non riuscito: ' + r.errore);
  // ricalcata in piccolo, ma l'SVG resta grande come l'originale
  let svg = r.svg.replace('<svg ', `<svg width="${W}" height="${H}" `).replace(/ desc="[^"]*"/, '');
  // sfondo pieno col colore più diffuso: niente buchi anche dove le zone non combaciano
  const fondo = pal.filter((c) => c.a === 255).sort((a, b) => b.n - a.n)[0];
  if (fondo && !pal.some((c) => c.a === 0)) {
    const i = svg.indexOf('>') + 1;
    svg = svg.slice(0, i) + `<rect width="100%" height="100%" fill="rgb(${fondo.r},${fondo.g},${fondo.b})"/>` + svg.slice(i);
  }
  // i tracciati del colore di sfondo, dopo il rettangolo, sono inutili
  if (fondo) {
    const f = `fill="rgb(${fondo.r},${fondo.g},${fondo.b})"`;
    if (!pal.some((c) => c.a === 0)) svg = svg.replace(new RegExp(`<path ${f.replace(/[()]/g, '\\$&')}[^>]*/>`, 'g'), '');
  }
  return new Blob([svg], { type: 'image/svg+xml' });
}

// Tavolozza dai colori davvero presenti. max = 0: automatico (solo i colori che
// coprono una parte apprezzabile dell'immagine), altrimenti al più max colori.
function tavolozza(px, max) {
  const BIT = 5, S = 8 - BIT;
  const cnt = new Float64Array(1 << (3 * BIT)), sr = new Float64Array(cnt.length), sg = new Float64Array(cnt.length), sb = new Float64Array(cnt.length);
  const passo = Math.max(1, Math.floor(px.length / 4 / 300000)) * 4;
  let opachi = 0, trasp = 0;
  for (let i = 0; i < px.length; i += passo) {
    if (px[i + 3] < 128) { trasp++; continue; }
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const k = ((r >> S) << (2 * BIT)) | ((g >> S) << BIT) | (b >> S);
    cnt[k]++; sr[k] += r; sg[k] += g; sb[k] += b; opachi++;
  }
  const bins = [];
  for (let k = 0; k < cnt.length; k++) if (cnt[k]) bins.push({ n: cnt[k], r: sr[k] / cnt[k], g: sg[k] / cnt[k], b: sb[k] / cnt[k] });
  bins.sort((a, b) => b.n - a.n);
  const d2 = (a, b) => (a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2;
  let centri = [];
  if (bins.length) {
    if (!max) {
      // "massa" di un colore = pixel con tinta simile (raggio 36). Le sfumature dei bordi
      // di un disegno sono sparse su tanti grigi e non arrivano mai alla soglia;
      // il cielo o un muro di una foto sì.
      const cand = bins.filter((x) => x.n / opachi >= 0.0002).slice(0, 2500);
      for (const x of cand) { x.m = 0; for (const y of cand) if (d2(x, y) <= 36 * 36) x.m += y.n; }
      centri.push({ ...cand.reduce((a, b) => (b.m > a.m ? b : a)) });
      while (centri.length < 24) {
        let meglio = null, punti = 0;
        for (const x of cand) {
          if (x.m / opachi < 0.015) continue;
          const v = Math.min(...centri.map((c) => d2(c, x)));
          if (v < 50 * 50) continue;
          const p = x.m * Math.sqrt(v);
          if (p > punti) { punti = p; meglio = x; }
        }
        if (!meglio) break;
        centri.push({ ...meglio });
      }
    } else {
      // primo il più frequente, poi via via il più lontano da quelli già presi (pesato sulla frequenza)
      centri.push({ ...bins[0] });
      const cand = bins.filter((x) => x.n / opachi >= 0.0005);
      while (centri.length < max) {
        let meglio = null, punti = 0;
        for (const x of cand) {
          const p = Math.sqrt(x.n) * Math.min(...centri.map((c) => d2(c, x)));
          if (p > punti) { punti = p; meglio = x; }
        }
        if (!meglio) break;
        centri.push({ ...meglio });
      }
    }
    // qualche giro di k-means sui gruppi
    for (let giro = 0; giro < 6; giro++) {
      const acc = centri.map(() => ({ n: 0, r: 0, g: 0, b: 0 }));
      for (const x of bins) {
        let j = 0, m = Infinity;
        centri.forEach((c, i) => { const v = d2(c, x); if (v < m) { m = v; j = i; } });
        const a = acc[j]; a.n += x.n; a.r += x.r * x.n; a.g += x.g * x.n; a.b += x.b * x.n;
      }
      centri = acc.filter((a) => a.n > 0).map((a) => ({ n: a.n, r: a.r / a.n, g: a.g / a.n, b: a.b / a.n }));
    }
  }
  const pal = centri.sort((a, b) => b.n - a.n).map((c) => ({ r: Math.round(c.r), g: Math.round(c.g), b: Math.round(c.b), a: 255, n: c.n }));
  if (trasp / (trasp + opachi) > 0.005) pal.push({ r: 0, g: 0, b: 0, a: 0, n: trasp });
  if (!pal.length) pal.push({ r: 255, g: 255, b: 255, a: 255, n: 1 });
  return pal;
}

// ---------- PDF ----------
async function versoPdf(items, o, ctx) {
  const PDFLib = await caricaScript('lib/pdf-lib.min.js', 'PDFLib');
  const unico = items.length > 1 && o['pdf-unico'] !== false;
  const A4 = [595.28, 841.89];
  let doc = unico ? await PDFLib.PDFDocument.create() : null;

  const pagina = async (d, it) => {
    const src = ridimensiona(await decodifica(it, o), o['lato-max']);
    const alfa = haTrasparenza(src);
    const bytes = new Uint8Array(await (alfa ? toBlob(src, 'image/png') : toBlob(conSfondo(src, o.sfondo), 'image/jpeg', 0.92)).then((b) => b.arrayBuffer()));
    const img = alfa ? await d.embedPng(bytes) : await d.embedJpg(bytes);
    // 1 px = 0,75 pt (96 dpi), come lo mostrerebbe il browser
    let w = src.width * 0.75, h = src.height * 0.75;
    const modo = o['pdf-pagina'] || 'immagine';
    if (modo === 'immagine') {
      const p = d.addPage([w, h]);
      if (alfa) p.drawRectangle({ x: 0, y: 0, width: w, height: h, color: colorePdf(PDFLib, o.sfondo) });
      p.drawImage(img, { x: 0, y: 0, width: w, height: h });
    } else {
      const orizz = w > h;
      const [PW, PH] = orizz ? [A4[1], A4[0]] : A4;
      const marg = modo === 'a4' ? 28.35 : 0;
      const k = Math.min((PW - 2 * marg) / w, (PH - 2 * marg) / h, modo === 'a4' ? 1 : Infinity);
      w *= k; h *= k;
      const p = d.addPage([PW, PH]);
      p.drawImage(img, { x: (PW - w) / 2, y: (PH - h) / 2, width: w, height: h });
    }
  };

  if (unico) {
    const r = await perOgni(items, ctx, (it) => pagina(doc, it).then(() => []));
    ctx.stato('Salvo il PDF…');
    const bytes = await doc.save();
    const nome = items.length > 1 ? 'immagini.pdf' : conExt(items[0].file.name, 'pdf');
    return [{ nome, blob: new Blob([bytes], { type: MIME.pdf }) }, ...r];
  }
  return perOgni(items, ctx, async (it) => {
    const d = await PDFLib.PDFDocument.create();
    await pagina(d, it);
    return { nome: conExt(it.file.name, 'pdf'), blob: new Blob([await d.save()], { type: MIME.pdf }) };
  });
}

function haTrasparenza(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  return false;
}

function colorePdf(PDFLib, hex) {
  const n = parseInt((hex || '#ffffff').slice(1), 16);
  return PDFLib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}
