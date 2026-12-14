// Funzioni comuni ai moduli di conversione.

export const pausa = () => new Promise((r) => setTimeout(r, 0));

export function baseNome(nome) {
  const n = nome.split('/').pop();
  const m = n.match(/^(.*?)\.(tar\.(gz|bz2|xz)|[^.]+)$/i);
  return m && m[1] ? m[1] : n;
}
export const conExt = (nome, ext) => `${baseNome(nome)}.${ext}`;

const script = new Map();
// Carica una libreria "classica" che si registra su window.
export function caricaScript(src, globale) {
  if (!script.has(src)) {
    script.set(src, new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => (window[globale] ? ok(window[globale]) : ko(new Error(`${src} non ha caricato ${globale}`)));
      s.onerror = () => ko(new Error(`Non riesco a caricare ${src}`));
      document.head.appendChild(s);
    }));
  }
  return script.get(src);
}

export function messaggio(e) {
  if (!e) return 'Errore sconosciuto';
  if (typeof e === 'string') return e;
  return e.message || String(e);
}

// Esegue fn su ogni file; un file che fallisce non ferma gli altri.
export async function perOgni(items, ctx, fn) {
  const out = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    ctx.stato(items.length > 1 ? `${i + 1} di ${items.length} · ${it.file.name}` : `Converto ${it.file.name}…`);
    await pausa();
    try {
      const r = await fn(it, i);
      out.push(...[].concat(r));
    } catch (e) {
      console.error(e);
      out.push({ nome: it.file.name, errore: messaggio(e) });
    }
  }
  return out;
}

// "1-3, 5, 8-" -> indici da 0; vuoto = tutte le pagine
export function intervalloPagine(testo, totale) {
  const t = (testo || '').trim();
  if (!t) return [...Array(totale).keys()];
  const out = [];
  for (const parte of t.split(/[,;\s]+/).filter(Boolean)) {
    const m = parte.match(/^(\d*)\s*-\s*(\d*)$/);
    let a, b;
    if (m) { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : totale; }
    else if (/^\d+$/.test(parte)) a = b = +parte;
    else throw new Error(`Pagine non valide: «${parte}». Esempio: 1-3, 5, 8-`);
    if (a > b) [a, b] = [b, a];
    for (let p = Math.max(1, a); p <= Math.min(totale, b); p++) if (!out.includes(p - 1)) out.push(p - 1);
  }
  if (!out.length) throw new Error(`Nessuna pagina valida (il documento ne ha ${totale})`);
  return out;
}

export const testoDi = (file) => file.text();

// Legge un testo provando UTF-8 e ripiegando su Windows-1252 (file salvati da Excel)
export async function testoAuto(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  try {
    let t = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    return t.charCodeAt(0) === 0xfeff ? t.slice(1) : t;
  } catch {
    return new TextDecoder('windows-1252').decode(buf);
  }
}

export const blobTesto = (testo, mime = 'text/plain') => new Blob([testo], { type: `${mime};charset=utf-8` });

export function paginaHtml(titolo, corpo) {
  const esc = titolo.replace(/[<&>]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' }[c]));
  return `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc}</title>
<style>
  body { font: 16px/1.6 Georgia, "Times New Roman", serif; color: #222; max-width: 760px; margin: 40px auto; padding: 0 20px; }
  h1, h2, h3, h4 { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; line-height: 1.25; }
  img { max-width: 100%; height: auto; }
  table { border-collapse: collapse; margin: 1em 0; }
  td, th { border: 1px solid #bbb; padding: 4px 8px; vertical-align: top; }
  pre { background: #f5f5f5; padding: 10px; overflow-x: auto; }
  code { font-family: Consolas, monospace; font-size: .92em; }
  blockquote { border-left: 3px solid #ccc; margin-left: 0; padding-left: 14px; color: #555; }
  @media print { body { margin: 0; max-width: none; } }
</style>
</head>
<body>
${corpo}
</body>
</html>
`;
}
