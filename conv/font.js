// Font: TTF/OTF <-> WOFF (scritto a mano, zlib con fflate) <-> WOFF2 (libreria woff2 di Google in wasm).
import { zlibSync, unzlibSync } from '../lib/fflate.js';
import { perOgni, baseNome } from './util.js';

const MIME = { ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };

export async function converti(t, items, o, ctx) {
  return perOgni(items, ctx, async (it) => {
    const buf = new Uint8Array(await it.file.arrayBuffer());
    const sfnt = await aSfnt(buf, it.fmt);
    let out, ext;
    if (t === 'sfnt') { out = sfnt; ext = cff(sfnt) ? 'otf' : 'ttf'; }
    else if (t === 'woff') { out = woff(sfnt); ext = 'woff'; }
    else if (t === 'woff2') { out = await woff2(sfnt); ext = 'woff2'; }
    else throw new Error('Formato non gestito: ' + t);
    return { nome: `${baseNome(it.file.name)}.${ext}`, blob: new Blob([out], { type: MIME[ext] }) };
  });
}

const tag = (b, i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
const cff = (s) => tag(s, 0) === 'OTTO';

async function aSfnt(buf, fmt) {
  if (fmt === 'ttf' || fmt === 'otf') {
    if (tag(buf, 0) === 'ttcf') throw new Error('Le raccolte di font (.ttc) non sono supportate');
    return buf;
  }
  if (fmt === 'woff') return daWoff(buf);
  if (fmt === 'woff2') return (await modulo('decompress')).decompress(buf);
  throw new Error('Formato non gestito');
}

function tabelle(s) {
  const v = new DataView(s.buffer, s.byteOffset, s.byteLength);
  const n = v.getUint16(4);
  const out = [];
  for (let i = 0; i < n; i++) {
    const e = 12 + 16 * i;
    const off = v.getUint32(e + 8), len = v.getUint32(e + 12);
    if (off + len > s.length) throw new Error('Font danneggiato');
    out.push({ tag: tag(s, e), sum: v.getUint32(e + 4), dati: s.subarray(off, off + len) });
  }
  return { flavor: v.getUint32(0), tabelle: out };
}

const pad4 = (n) => (n + 3) & ~3;

function woff(s) {
  const { flavor, tabelle: tt } = tabelle(s);
  tt.sort((a, b) => (a.tag < b.tag ? -1 : 1));
  const comp = tt.map((t) => { const z = zlibSync(t.dati, { level: 9 }); return z.length < t.dati.length ? z : t.dati; });
  const testa = 44 + 20 * tt.length;
  let tot = testa;
  comp.forEach((c) => { tot = pad4(tot) + c.length; });
  tot = pad4(tot);
  const out = new Uint8Array(tot);
  const v = new DataView(out.buffer);
  out.set([119, 79, 70, 70]); // wOFF
  v.setUint32(4, flavor); v.setUint32(8, tot); v.setUint16(12, tt.length);
  v.setUint32(16, 12 + 16 * tt.length + tt.reduce((a, t) => a + pad4(t.dati.length), 0));
  v.setUint16(20, 1);
  let off = testa;
  tt.forEach((t, i) => {
    off = pad4(off);
    const e = 44 + 20 * i;
    for (let k = 0; k < 4; k++) out[e + k] = t.tag.charCodeAt(k);
    v.setUint32(e + 4, off); v.setUint32(e + 8, comp[i].length); v.setUint32(e + 12, t.dati.length); v.setUint32(e + 16, t.sum);
    out.set(comp[i], off);
    off += comp[i].length;
  });
  return out;
}

function daWoff(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const flavor = v.getUint32(4), n = v.getUint16(12);
  const tt = [];
  for (let i = 0; i < n; i++) {
    const e = 44 + 20 * i;
    const off = v.getUint32(e + 4), cl = v.getUint32(e + 8), ol = v.getUint32(e + 12);
    const raw = b.subarray(off, off + cl);
    const dati = cl < ol ? unzlibSync(raw) : raw;
    if (dati.length !== ol) throw new Error('WOFF danneggiato');
    tt.push({ tag: tag(b, e), sum: v.getUint32(e + 16), dati });
  }
  return sfnt(flavor, tt);
}

function somma(u, off, len) {
  let s = 0;
  const v = new DataView(u.buffer, u.byteOffset);
  for (let i = 0; i < len; i += 4) s = (s + v.getUint32(off + i)) >>> 0;
  return s;
}

function sfnt(flavor, tt) {
  tt.sort((a, b) => (a.tag < b.tag ? -1 : 1));
  const n = tt.length;
  const e = Math.floor(Math.log2(n));
  let off = 12 + 16 * n;
  const offs = tt.map((t) => { const o = off; off = pad4(off + t.dati.length); return o; });
  const out = new Uint8Array(off);
  const v = new DataView(out.buffer);
  v.setUint32(0, flavor); v.setUint16(4, n); v.setUint16(6, 16 << e); v.setUint16(8, e); v.setUint16(10, n * 16 - (16 << e));
  let headOff = -1;
  tt.forEach((t, i) => {
    const d = 12 + 16 * i;
    for (let k = 0; k < 4; k++) out[d + k] = t.tag.charCodeAt(k);
    out.set(t.dati, offs[i]);
    if (t.tag === 'head') { headOff = offs[i]; v.setUint32(offs[i] + 8, 0); }
    v.setUint32(d + 4, somma(out, offs[i], pad4(t.dati.length)));
    v.setUint32(d + 8, offs[i]); v.setUint32(d + 12, t.dati.length);
  });
  if (headOff >= 0) v.setUint32(headOff + 8, (0xb1b0afba - somma(out, 0, out.length)) >>> 0);
  return out;
}

async function woff2(s) {
  const r = (await modulo('compress')).compress(s);
  if (r === false) throw new Error('Conversione in WOFF2 non riuscita');
  return r;
}

// i binding woff2 sono moduli emscripten "classici": li eseguo in una funzione
// così compressione e decompressione non si pestano i piedi su window.Module
const moduli = {};
function modulo(nome) {
  return (moduli[nome] ||= (async () => {
    const src = await (await fetch(new URL(`../lib/woff2-${nome}.js`, import.meta.url))).text();
    return new Promise((ok, ko) => {
      const M = { onRuntimeInitialized: () => ok(M), onAbort: (e) => ko(new Error('woff2: ' + e)) };
      new Function('Module', 'module', 'exports', 'require', src)(M, undefined, undefined, undefined);
    });
  })());
}
