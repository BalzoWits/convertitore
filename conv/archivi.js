// Archivi: estrazione con libarchive (zip, 7z, rar, tar, tar.gz…), creazione ZIP con fflate.
import { perOgni, conExt, baseNome } from './util.js';
import * as fflate from '../lib/fflate.js';

// già compressi: inutile ricomprimerli
const COMPRESSI = /\.(jpe?g|png|gif|webp|avif|heic|mp[34]|m4a|mov|zip|7z|rar|gz|xz|bz2|docx|xlsx|pptx|odt|ods|3mf|woff2?|pdf)$/i;

function zip(voci, livello) {
  return new Promise((ok, ko) => {
    const albero = {};
    for (const [nome, dati] of voci) albero[nome] = [dati, { level: COMPRESSI.test(nome) ? 0 : livello }];
    fflate.zip(albero, (e, out) => (e ? ko(e) : ok(new Blob([out], { type: 'application/zip' }))));
  });
}

function unici(nomi) {
  const visti = new Map();
  return nomi.map((n) => {
    if (!visti.has(n)) { visti.set(n, 1); return n; }
    const k = visti.get(n) + 1; visti.set(n, k);
    const i = n.lastIndexOf('.');
    return i > 0 ? `${n.slice(0, i)} (${k})${n.slice(i)}` : `${n} (${k})`;
  });
}

export async function comprimi(items, o, ctx, cartella) {
  ctx.stato('Leggo i file…');
  const nomi = unici(items.map((it) => it.path || it.file.name));
  const voci = [];
  for (const [i, it] of items.entries()) voci.push([nomi[i], new Uint8Array(await it.file.arrayBuffer())]);
  ctx.stato('Comprimo…');
  const blob = await zip(voci, +(o['zip-livello'] ?? 6));
  const nome = cartella ? `${cartella}.zip` : items.length === 1 ? conExt(items[0].file.name, 'zip') : 'archivio.zip';
  return [{ nome, blob }];
}

export async function zipRisultati(ris) {
  const nomi = unici(ris.map((r) => r.nome));
  const voci = [];
  for (const [i, r] of ris.entries()) voci.push([nomi[i], new Uint8Array(await r.blob.arrayBuffer())]);
  return zip(voci, 6);
}

let Archive;
async function libarchive() {
  if (!Archive) {
    ({ Archive } = await import('../lib/libarchive/libarchive.js'));
    Archive.init({ workerUrl: new URL('../lib/libarchive/worker-bundle.js', import.meta.url).href });
  }
  return Archive;
}

async function estrai(it) {
  // .gz di un singolo file (non tar): basta fflate
  if (it.fmt === 'gz') {
    const dati = fflate.gunzipSync(new Uint8Array(await it.file.arrayBuffer()));
    const nome = it.file.name.replace(/\.gz$/i, '') || 'file';
    if (dati.length > 262 && String.fromCharCode(...dati.subarray(257, 262)) === 'ustar') {
      return estraiCon(new File([dati], nome + '.tar'));
    }
    return [{ nome, blob: new Blob([dati]) }];
  }
  return estraiCon(it.file);
}

async function estraiCon(file) {
  const A = await libarchive();
  const arc = await A.open(file);
  try {
    if (await arc.hasEncryptedData()) throw new Error('L\'archivio è protetto da password');
  } catch (e) { if (/password/.test(e.message)) throw e; }
  const voci = await arc.getFilesArray();
  const out = [];
  for (const v of voci) {
    const f = v.file.extract ? await v.file.extract() : v.file;
    out.push({ nome: (v.path || '') + f.name, blob: f });
  }
  await arc.close?.();
  if (!out.length) throw new Error('L\'archivio è vuoto');
  return out;
}

export async function converti(t, items, o, ctx) {
  return perOgni(items, ctx, async (it) => {
    const file = await estrai(it);
    if (t === 'estrai') return file;
    if (t === 'zip') return { nome: `${baseNome(it.file.name)}.zip`, blob: await zipRisultati(file) };
    throw new Error('Formato non gestito: ' + t);
  });
}
