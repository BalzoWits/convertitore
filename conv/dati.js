// Dati tabellari con SheetJS: CSV, TSV, XLSX, XLS, ODS, JSON, XML, HTML.
import { perOgni, conExt, caricaScript, testoAuto, blobTesto, baseNome } from './util.js';

let X;
const carica = async () => (X ||= await caricaScript('lib/xlsx.full.min.js', 'XLSX'));

export async function converti(t, items, o, ctx) {
  await carica();
  return perOgni(items, ctx, async (it) => scrivi(await leggi(it), t, o, it.file.name));
}

// ---------- lettura: tutto diventa una cartella di lavoro SheetJS ----------
async function leggi(it) {
  const f = it.fmt;
  if (f === 'csv' || f === 'tsv') {
    const testo = await testoAuto(it.file);
    const sep = f === 'tsv' ? '\t' : indovinaSeparatore(testo);
    const wb = X.read(testo, { type: 'string', FS: sep, raw: true, dense: true });
    numeri(wb, sep === ';');
    return wb;
  }
  if (f === 'json') return daJson(JSON.parse(await testoAuto(it.file)));
  if (f === 'xml') return daXml(await testoAuto(it.file));
  return X.read(new Uint8Array(await it.file.arrayBuffer()), { type: 'array', cellDates: true, dense: true });
}

function indovinaSeparatore(testo) {
  const righe = testo.split(/\r?\n/, 6).filter(Boolean);
  let meglio = ',', punti = -1;
  for (const s of [';', ',', '\t', '|']) {
    const conti = righe.map((r) => fuoriVirgolette(r, s));
    const min = Math.min(...conti);
    // un buon separatore compare lo stesso numero di volte in ogni riga
    const p = min > 0 ? min * 10 - (Math.max(...conti) - min) : -1;
    if (p > punti) { punti = p; meglio = s; }
  }
  return meglio;
}
function fuoriVirgolette(r, s) {
  let n = 0, dentro = false;
  for (const c of r) { if (c === '"') dentro = !dentro; else if (c === s && !dentro) n++; }
  return n;
}

// Il CSV è letto tutto come testo (così "00123" resta 00123); qui trasformo
// in numero solo ciò che è chiaramente un numero.
function numeri(wb, virgolaDecimale) {
  const re = virgolaDecimale ? /^-?(0|[1-9]\d{0,2}(\.\d{3})*|[1-9]\d*)(,\d+)?$/ : /^-?(0|[1-9]\d*)(\.\d+)?$/;
  for (const nome of wb.SheetNames) {
    const ws = wb.Sheets[nome];
    for (const riga of ws['!data'] || []) {
      if (!riga) continue;
      for (const cella of riga) {
        if (!cella || cella.t !== 's') continue;
        const v = cella.v.trim();
        if (v.length > 15 || !re.test(v)) continue;
        const n = virgolaDecimale ? +v.replace(/\./g, '').replace(',', '.') : +v;
        if (Number.isFinite(n)) { cella.t = 'n'; cella.v = n; delete cella.w; }
      }
    }
  }
}

function daJson(j) {
  const wb = X.utils.book_new();
  const aggiungi = (nome, righe) => {
    if (!Array.isArray(righe)) righe = [righe];
    const ws = righe.length && Array.isArray(righe[0])
      ? X.utils.aoa_to_sheet(righe, { dense: true })
      : X.utils.json_to_sheet(righe.map((r) => appiattisci(r)), { dense: true });
    X.utils.book_append_sheet(wb, ws, nomeFoglio(nome, wb));
  };
  if (Array.isArray(j)) aggiungi('Dati', j);
  else if (j && typeof j === 'object') {
    const liste = Object.entries(j).filter(([, v]) => Array.isArray(v));
    if (liste.length) liste.forEach(([k, v]) => aggiungi(k, v));
    else aggiungi('Dati', [j]);
  } else throw new Error('Il JSON deve contenere una lista di righe');
  return wb;
}

// { a: { b: 1 } } -> { "a.b": 1 }
function appiattisci(o, pre = '', out = {}) {
  if (o === null || typeof o !== 'object') { out[pre || 'valore'] = o; return out; }
  for (const [k, v] of Object.entries(o)) {
    const chiave = pre ? `${pre}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) appiattisci(v, chiave, out);
    else out[chiave] = Array.isArray(v) ? JSON.stringify(v) : v;
  }
  return out;
}

function nomeFoglio(n, wb) {
  let s = String(n).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Foglio';
  let i = 2;
  while (wb.SheetNames.includes(s)) s = `${String(n).slice(0, 28)} ${i++}`;
  return s;
}

// XML: cerco l'elemento che ripete figli con lo stesso nome (le "righe")
function daXml(testo) {
  const doc = new DOMParser().parseFromString(testo, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('XML non valido');
  let migliore = null, max = 0;
  const visita = (el) => {
    const conti = {};
    for (const c of el.children) conti[c.nodeName] = (conti[c.nodeName] || 0) + 1;
    for (const [n, k] of Object.entries(conti)) if (k > max) { max = k; migliore = [el, n]; }
    for (const c of el.children) visita(c);
  };
  visita(doc.documentElement);
  if (!migliore) throw new Error('Nell\'XML non trovo righe ripetute');
  const [padre, nome] = migliore;
  const righe = [...padre.children].filter((c) => c.nodeName === nome).map((r) => {
    const o = {};
    for (const a of r.attributes) o['@' + a.name] = a.value;
    if (!r.children.length) { if (r.textContent.trim()) o[nome] = r.textContent.trim(); }
    for (const c of r.children) {
      for (const a of c.attributes) o[`${c.nodeName}@${a.name}`] = a.value;
      o[c.nodeName] = c.children.length ? [...c.children].map((x) => x.textContent.trim()).join(' | ') : c.textContent.trim();
    }
    return o;
  });
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, X.utils.json_to_sheet(righe, { dense: true }), nomeFoglio(nome, wb));
  return wb;
}

// ---------- scrittura ----------
function scrivi(wb, t, o, nomeFile) {
  if (!wb.SheetNames.length) throw new Error('Il file non contiene dati');
  if (t === 'xlsx' || t === 'ods') {
    const out = X.write(wb, { bookType: t, type: 'array', compression: true });
    const mime = t === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/vnd.oasis.opendocument.spreadsheet';
    return { nome: conExt(nomeFile, t), blob: new Blob([out], { type: mime }) };
  }
  if (t === 'json' && o.fogli === 'tutti' && wb.SheetNames.length > 1) {
    const tutto = {};
    for (const n of wb.SheetNames) tutto[n] = jsonFoglio(wb.Sheets[n], o);
    return { nome: conExt(nomeFile, 'json'), blob: blobTesto(JSON.stringify(tutto, null, 2), 'application/json') };
  }
  const fogli = o.fogli === 'tutti' ? wb.SheetNames : wb.SheetNames.slice(0, 1);
  return fogli.map((n) => {
    const ws = wb.Sheets[n];
    const nome = fogli.length > 1 || wb.SheetNames.length > 1 && o.fogli === 'tutti' ? `${baseNome(nomeFile)} - ${n}.${t}` : conExt(nomeFile, t);
    return { nome, blob: foglio(ws, t, o, n) };
  });
}

function jsonFoglio(ws, o) {
  if (o['json-formato'] === 'array') return X.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
  return X.utils.sheet_to_json(ws, { defval: '', raw: true });
}

function foglio(ws, t, o, nomeFoglio) {
  if (t === 'csv') return blobTesto('﻿' + X.utils.sheet_to_csv(ws, { FS: o['csv-sep'] || ';', blankrows: false }), 'text/csv');
  if (t === 'tsv') return blobTesto(X.utils.sheet_to_csv(ws, { FS: '\t', blankrows: false }), 'text/tab-separated-values');
  if (t === 'json') return blobTesto(JSON.stringify(jsonFoglio(ws, o), null, 2), 'application/json');
  if (t === 'html') {
    const tab = X.utils.sheet_to_html(ws, { header: '', footer: '' });
    return blobTesto(`<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>${nomeFoglio}</title>
<style>body{font:14px system-ui,sans-serif;margin:20px}table{border-collapse:collapse}td{border:1px solid #ccc;padding:3px 8px}tr:first-child td{font-weight:bold;background:#f3f3f3}</style>
</head><body>${tab}</body></html>`, 'text/html');
  }
  if (t === 'xml') return blobTesto(xml(X.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false })), 'application/xml');
  throw new Error('Formato non gestito: ' + t);
}

function xml(righe) {
  const [intest = [], ...dati] = righe;
  const usati = new Set();
  const tag = intest.map((h, i) => {
    let s = String(h || `colonna${i + 1}`).trim().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9_.-]+/g, '_').replace(/^_+|_+$/g, '') || `colonna${i + 1}`;
    if (!/^[A-Za-z_]/.test(s)) s = '_' + s;
    let u = s, k = 2;
    while (usati.has(u)) u = `${s}_${k++}`;
    usati.add(u);
    return u;
  });
  const e = (v) => String(v).replace(/[<&>"]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;', '"': '&quot;' }[c]));
  const corpo = dati.filter((r) => r.some((v) => v !== '')).map((r) =>
    '  <riga>\n' + tag.map((t, i) => `    <${t}>${e(r[i] ?? '')}</${t}>`).join('\n') + '\n  </riga>').join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<righe>\n${corpo}\n</righe>\n`;
}
