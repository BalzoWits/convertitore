// Documenti: DOCX con mammoth, Markdown con marked, HTML -> Markdown con turndown.
// Il PDF passa dalla stampa del browser ("Salva come PDF").
import { perOgni, conExt, caricaScript, testoAuto, blobTesto, paginaHtml, baseNome } from './util.js';

export async function converti(t, items, o, ctx) {
  return perOgni(items, ctx, async (it) => {
    const nome = it.file.name;
    if (t === 'txt') return { nome: conExt(nome, 'txt'), blob: blobTesto(await testo(it)) };
    const { titolo, corpo } = await html(it, o);
    if (t === 'html') return { nome: conExt(nome, 'html'), blob: blobTesto(paginaHtml(titolo, corpo), 'text/html') };
    if (t === 'md') return { nome: conExt(nome, 'md'), blob: blobTesto(await markdown(corpo), 'text/markdown') };
    if (t === 'pdf-stampa') return { nome: conExt(nome, 'pdf'), stampa: paginaHtml(titolo, corpo) };
    throw new Error('Formato non gestito: ' + t);
  });
}

const mammoth = () => caricaScript('lib/mammoth.browser.min.js', 'mammoth');

async function html(it, o) {
  const titolo = baseNome(it.file.name);
  if (it.fmt === 'docx') {
    const m = await mammoth();
    const opz = { arrayBuffer: await it.file.arrayBuffer() };
    if (o['docx-immagini'] === false) opz.convertImage = m.images.imgElement(() => ({ src: '' }));
    const r = await m.convertToHtml(opz);
    let corpo = r.value;
    if (o['docx-immagini'] === false) corpo = corpo.replace(/<img src=""[^>]*>/g, '');
    return { titolo, corpo };
  }
  if (it.fmt === 'md') {
    const { marked } = await import('../lib/marked.js');
    return { titolo, corpo: marked.parse(await testoAuto(it.file), { gfm: true, breaks: false }) };
  }
  if (it.fmt === 'html') {
    const doc = new DOMParser().parseFromString(await testoAuto(it.file), 'text/html');
    doc.querySelectorAll('script, style, noscript, iframe').forEach((e) => e.remove());
    return { titolo: doc.title || titolo, corpo: doc.body.innerHTML };
  }
  throw new Error('Formato non gestito');
}

async function testo(it) {
  if (it.fmt === 'docx') {
    const r = await (await mammoth()).extractRawText({ arrayBuffer: await it.file.arrayBuffer() });
    return r.value.replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }
  const { corpo } = await html(it, {});
  const d = new DOMParser().parseFromString(`<div>${corpo}</div>`, 'text/html');
  d.querySelectorAll('br').forEach((b) => b.replaceWith('\n'));
  d.querySelectorAll('p, div, h1, h2, h3, h4, h5, h6, li, tr, pre, blockquote').forEach((b) => b.append('\n'));
  d.querySelectorAll('td, th').forEach((b) => b.append('\t'));
  return d.body.textContent.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

async function markdown(corpo) {
  const { default: TurndownService } = await import('../lib/turndown.js');
  const td = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-', emDelimiter: '*' });
  // tabelle semplici in stile GitHub
  td.addRule('tabella', {
    filter: 'table',
    replacement: (_, el) => {
      const righe = [...el.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim().replace(/\s+/g, ' ').replace(/\|/g, '\\|')));
      if (!righe.length) return '';
      const n = Math.max(...righe.map((r) => r.length));
      const riga = (r) => '| ' + Array.from({ length: n }, (_, i) => r[i] || '').join(' | ') + ' |';
      return '\n\n' + [riga(righe[0]), '|' + ' --- |'.repeat(n), ...righe.slice(1).map(riga)].join('\n') + '\n\n';
    },
  });
  // immagini incorporate (data:) rendono il Markdown illeggibile: le tolgo
  td.addRule('img-data', { filter: (n) => n.nodeName === 'IMG' && /^data:/.test(n.getAttribute('src') || ''), replacement: (_, n) => n.alt ? `[immagine: ${n.alt}]` : '' });
  return td.turndown(corpo).trim() + '\n';
}
