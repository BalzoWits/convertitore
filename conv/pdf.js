// PDF: pagine in immagini e testo con pdf.js, dividi/estrai/unisci con pdf-lib.
import { perOgni, conExt, caricaScript, intervalloPagine, baseNome, blobTesto, pausa } from './util.js';

const PDF = 'application/pdf';
const lib = () => caricaScript('lib/pdf-lib.min.js', 'PDFLib');
async function pdfjs() {
  const p = await caricaScript('lib/pdfjs/pdf.min.js', 'pdfjsLib');
  p.GlobalWorkerOptions.workerSrc = 'lib/pdfjs/pdf.worker.min.js';
  return p;
}
const due = (n, tot) => String(n).padStart(String(tot).length, '0');

export async function converti(t, items, o, ctx) {
  if (t === 'pdf-unisci') return unisci(items, ctx);
  return perOgni(items, ctx, async (it) => {
    const buf = new Uint8Array(await it.file.arrayBuffer());
    if (t === 'png' || t === 'jpg') return immagini(buf, it.file.name, t, o, ctx);
    if (t === 'txt') return testo(buf, it.file.name, o);
    if (t === 'pdf-dividi' || t === 'pdf-estrai') return dividi(buf, it.file.name, t, o);
    throw new Error('Formato non gestito: ' + t);
  });
}

async function apri(buf) {
  const p = await pdfjs();
  try {
    return await p.getDocument({ data: buf.slice(), isEvalSupported: false }).promise;
  } catch (e) {
    if (e?.name === 'PasswordException') throw new Error('Il PDF è protetto da password');
    throw e;
  }
}

async function immagini(buf, nome, t, o, ctx) {
  const doc = await apri(buf);
  const pagine = intervalloPagine(o.pagine, doc.numPages);
  const scala = (+o['pdf-dpi'] || 150) / 72;
  const out = [];
  for (const [k, i] of pagine.entries()) {
    ctx.stato(`${nome}: pagina ${k + 1} di ${pagine.length}`);
    await pausa();
    const pag = await doc.getPage(i + 1);
    const vp = pag.getViewport({ scale: scala });
    const c = document.createElement('canvas');
    c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await pag.render({ canvasContext: g, viewport: vp }).promise;
    const mime = t === 'png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((r) => c.toBlob(r, mime, (o['qualita-jpg'] ?? 85) / 100));
    if (!blob) throw new Error(`Pagina ${i + 1} troppo grande: prova una risoluzione più bassa`);
    const n = doc.numPages === 1 ? conExt(nome, t) : `${baseNome(nome)}-p${due(i + 1, doc.numPages)}.${t}`;
    out.push({ nome: n, blob });
    pag.cleanup();
  }
  doc.destroy();
  return out;
}

async function testo(buf, nome, o) {
  const doc = await apri(buf);
  const parti = [];
  for (const i of intervalloPagine(o.pagine, doc.numPages)) {
    const pag = await doc.getPage(i + 1);
    const tc = await pag.getTextContent();
    let s = '', ultimaY = null;
    for (const x of tc.items) {
      if (!('str' in x)) continue;
      const y = x.transform[5];
      if (ultimaY !== null && Math.abs(y - ultimaY) > 2 && !s.endsWith('\n')) s += '\n';
      s += x.str;
      if (x.hasEOL) s += '\n';
      ultimaY = y;
    }
    parti.push(s.trim());
  }
  doc.destroy();
  const t = parti.join('\n\n\f');
  if (!t.replace(/\f/g, '').trim()) throw new Error('Il PDF non contiene testo (probabilmente è una scansione)');
  return { nome: conExt(nome, 'txt'), blob: blobTesto(t) };
}

async function dividi(buf, nome, t, o) {
  const PDFLib = await lib();
  const src = await PDFLib.PDFDocument.load(buf, { ignoreEncryption: true });
  const tot = src.getPageCount();
  if (t === 'pdf-estrai') {
    if (!(o.pagine || '').trim()) throw new Error('Scrivi quali pagine tenere, es. 1-3, 5');
    const d = await PDFLib.PDFDocument.create();
    const pp = await d.copyPages(src, intervalloPagine(o.pagine, tot));
    pp.forEach((p) => d.addPage(p));
    return { nome: `${baseNome(nome)}-pagine.pdf`, blob: new Blob([await d.save()], { type: PDF }) };
  }
  const out = [];
  for (const i of intervalloPagine(o.pagine, tot)) {
    const d = await PDFLib.PDFDocument.create();
    const [p] = await d.copyPages(src, [i]);
    d.addPage(p);
    out.push({ nome: `${baseNome(nome)}-p${due(i + 1, tot)}.pdf`, blob: new Blob([await d.save()], { type: PDF }) });
  }
  return out;
}

async function unisci(items, ctx) {
  const PDFLib = await lib();
  const d = await PDFLib.PDFDocument.create();
  const err = await perOgni(items, ctx, async (it) => {
    const src = await PDFLib.PDFDocument.load(new Uint8Array(await it.file.arrayBuffer()), { ignoreEncryption: true });
    const pp = await d.copyPages(src, src.getPageIndices());
    pp.forEach((p) => d.addPage(p));
    return [];
  });
  ctx.stato('Salvo il PDF…');
  return [{ nome: `${baseNome(items[0].file.name)}-unito.pdf`, blob: new Blob([await d.save()], { type: PDF }) }, ...err];
}
