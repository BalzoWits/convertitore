// Formati riconosciuti, come si riconoscono e in cosa si possono convertire.

// cat = modulo che li converte (conv/<cat>.js)
export const FORMATI = {
  png:  { nome: 'PNG',  cat: 'immagini', ext: ['png'] },
  jpg:  { nome: 'JPG',  cat: 'immagini', ext: ['jpg', 'jpeg', 'jfif', 'jpe'] },
  webp: { nome: 'WebP', cat: 'immagini', ext: ['webp'] },
  avif: { nome: 'AVIF', cat: 'immagini', ext: ['avif'] },
  gif:  { nome: 'GIF',  cat: 'immagini', ext: ['gif'] },
  bmp:  { nome: 'BMP',  cat: 'immagini', ext: ['bmp', 'dib'] },
  ico:  { nome: 'ICO',  cat: 'immagini', ext: ['ico', 'cur'] },
  svg:  { nome: 'SVG',  cat: 'immagini', ext: ['svg'] },
  heic: { nome: 'HEIC', cat: 'immagini', ext: ['heic', 'heif', 'hif'] },

  csv:  { nome: 'CSV',  cat: 'dati', ext: ['csv'] },
  tsv:  { nome: 'TSV',  cat: 'dati', ext: ['tsv', 'tab'] },
  xlsx: { nome: 'XLSX', cat: 'dati', ext: ['xlsx', 'xlsm'] },
  xls:  { nome: 'XLS',  cat: 'dati', ext: ['xls'] },
  ods:  { nome: 'ODS',  cat: 'dati', ext: ['ods'] },
  json: { nome: 'JSON', cat: 'dati', ext: ['json'] },
  xml:  { nome: 'XML',  cat: 'dati', ext: ['xml'] },

  pdf:  { nome: 'PDF',  cat: 'pdf', ext: ['pdf'] },

  zip:  { nome: 'ZIP',  cat: 'archivi', ext: ['zip'] },
  '7z': { nome: '7Z',   cat: 'archivi', ext: ['7z'] },
  rar:  { nome: 'RAR',  cat: 'archivi', ext: ['rar'] },
  tar:  { nome: 'TAR',  cat: 'archivi', ext: ['tar'] },
  tgz:  { nome: 'TAR.GZ', cat: 'archivi', ext: ['tgz', 'tar.gz', 'tbz2', 'tar.bz2', 'txz', 'tar.xz'] },
  gz:   { nome: 'GZ',   cat: 'archivi', ext: ['gz'] },

  stl:  { nome: 'STL',  cat: 'tre-d', ext: ['stl'] },
  obj:  { nome: 'OBJ',  cat: 'tre-d', ext: ['obj'] },
  glb:  { nome: 'GLB',  cat: 'tre-d', ext: ['glb'] },
  gltf: { nome: 'GLTF', cat: 'tre-d', ext: ['gltf'] },
  '3mf': { nome: '3MF', cat: 'tre-d', ext: ['3mf'] },
  ply:  { nome: 'PLY',  cat: 'tre-d', ext: ['ply'] },

  ttf:  { nome: 'TTF',  cat: 'font', ext: ['ttf'] },
  otf:  { nome: 'OTF',  cat: 'font', ext: ['otf'] },
  woff: { nome: 'WOFF', cat: 'font', ext: ['woff'] },
  woff2: { nome: 'WOFF2', cat: 'font', ext: ['woff2'] },

  docx: { nome: 'DOCX', cat: 'documenti', ext: ['docx'] },
  md:   { nome: 'Markdown', cat: 'documenti', ext: ['md', 'markdown'] },
  html: { nome: 'HTML', cat: 'documenti', ext: ['html', 'htm'] },
};

export const CATEGORIE = {
  immagini: 'Immagini', dati: 'Dati e fogli di calcolo', pdf: 'PDF', archivi: 'Archivi',
  'tre-d': 'Modelli 3D', font: 'Font', documenti: 'Documenti',
};

const IMG = ['png', 'jpg', 'webp', 'avif', 'svg', 'bmp', 'ico', 'pdf'];
const DATI = ['xlsx', 'csv', 'tsv', 'ods', 'json', 'xml', 'html'];
const TRED = ['stl', '3mf', 'obj', 'glb', 'ply'];
const FONT = ['sfnt', 'woff', 'woff2'];

// destinazioni per formato di partenza (il formato stesso viene tolto, tranne
// per le immagini dove vale come "ridimensiona/comprimi")
const DEST = {
  png: IMG, jpg: IMG, webp: IMG, avif: IMG, gif: IMG, bmp: IMG, ico: IMG, svg: IMG, heic: IMG,
  csv: DATI, tsv: DATI, xlsx: DATI, xls: DATI, ods: DATI, json: DATI, xml: DATI,
  pdf: ['png', 'jpg', 'txt', 'pdf-dividi', 'pdf-estrai'],
  zip: ['estrai'], '7z': ['zip', 'estrai'], rar: ['zip', 'estrai'], tar: ['zip', 'estrai'], tgz: ['zip', 'estrai'], gz: ['estrai'],
  stl: TRED, obj: TRED, glb: TRED, gltf: TRED, '3mf': TRED, ply: TRED,
  ttf: FONT, otf: FONT, woff: FONT, woff2: FONT,
  docx: ['html', 'md', 'txt', 'pdf-stampa'],
  md: ['html', 'pdf-stampa'],
  html: ['md', 'txt', 'pdf-stampa'],
};

export const ETICHETTE = {
  png: 'PNG', jpg: 'JPG', webp: 'WebP', avif: 'AVIF', svg: 'SVG', bmp: 'BMP', ico: 'ICO', pdf: 'PDF',
  xlsx: 'XLSX (Excel)', csv: 'CSV', tsv: 'TSV', ods: 'ODS (LibreOffice)', json: 'JSON', xml: 'XML', html: 'HTML',
  txt: 'Testo (TXT)', md: 'Markdown',
  'pdf-dividi': 'Una pagina per file', 'pdf-estrai': 'Solo alcune pagine', 'pdf-unisci': 'Unisci in un solo PDF',
  'pdf-stampa': 'PDF',
  estrai: 'Estrai i file', zip: 'ZIP',
  stl: 'STL', '3mf': '3MF', obj: 'OBJ', glb: 'GLB', ply: 'PLY',
  sfnt: 'TTF / OTF', woff: 'WOFF', woff2: 'WOFF2',
};

const SFNT = new Set(['ttf', 'otf']);
const WEBP_OK = (() => {
  try { const c = document.createElement('canvas'); c.width = c.height = 1; return c.toDataURL('image/webp').startsWith('data:image/webp'); }
  catch { return false; }
})();

export function destinazioni(fmt) {
  const f = FORMATI[fmt];
  let d = DEST[fmt] || [];
  if (f.cat !== 'immagini') d = d.filter((t) => t !== fmt && !(t === 'sfnt' && SFNT.has(fmt)));
  if (fmt === 'svg') d = d.filter((t) => t !== 'svg');
  if (!WEBP_OK) d = d.filter((t) => !(f.cat === 'immagini' && t === 'webp'));
  return d;
}

export function estensione(nome) {
  const n = nome.toLowerCase();
  for (const doppia of ['tar.gz', 'tar.bz2', 'tar.xz']) if (n.endsWith('.' + doppia)) return doppia;
  const i = n.lastIndexOf('.');
  return i > 0 ? n.slice(i + 1) : '';
}

function daEstensione(nome) {
  const e = estensione(nome);
  for (const [id, f] of Object.entries(FORMATI)) if (f.ext.includes(e)) return id;
  return null;
}

// Riconosce il formato dai primi byte; null se non lo capisce.
function daContenuto(b) {
  const s = (i, n) => String.fromCharCode(...b.subarray(i, i + n));
  const h = (...x) => x.every((v, i) => b[i] === v);
  if (h(0x89, 0x50, 0x4e, 0x47)) return 'png';
  if (h(0xff, 0xd8, 0xff)) return 'jpg';
  if (s(0, 4) === 'GIF8') return 'gif';
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return 'webp';
  if (s(4, 4) === 'ftyp') {
    const brand = s(8, 4);
    if (brand === 'avif' || brand === 'avis') return 'avif';
    if (['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'].includes(brand)) return 'heic';
  }
  if (s(0, 2) === 'BM') return 'bmp';
  if (h(0, 0, 1, 0) || h(0, 0, 2, 0)) return 'ico';
  if (s(0, 5) === '%PDF-') return 'pdf';
  if (h(0x50, 0x4b, 3, 4) || h(0x50, 0x4b, 5, 6)) return 'zip';
  if (h(0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c)) return '7z';
  if (s(0, 4) === 'Rar!') return 'rar';
  if (h(0x1f, 0x8b)) return 'gz';
  if (b.length > 262 && s(257, 5) === 'ustar') return 'tar';
  if (h(0xd0, 0xcf, 0x11, 0xe0)) return 'xls';
  if (s(0, 4) === 'wOFF') return 'woff';
  if (s(0, 4) === 'wOF2') return 'woff2';
  if (s(0, 4) === 'OTTO') return 'otf';
  if (h(0, 1, 0, 0) || s(0, 4) === 'true') return 'ttf';
  if (s(0, 4) === 'glTF') return 'glb';
  if (s(0, 4) === 'ply\n' || s(0, 4) === 'ply\r') return 'ply';
  const testo = new TextDecoder().decode(b.subarray(0, 600)).trimStart().toLowerCase();
  if (testo.startsWith('<svg') || (testo.startsWith('<?xml') && testo.includes('<svg'))) return 'svg';
  return null;
}

// Formati che sono zip "travestiti": se il contenuto dice zip vale l'estensione.
const DENTRO_ZIP = new Set(['xlsx', 'ods', 'docx', '3mf']);
// Formati di testo: il contenuto non dice nulla di sicuro, vale l'estensione.
const TESTO = new Set(['csv', 'tsv', 'json', 'xml', 'md', 'html', 'obj', 'gltf', 'svg', 'stl', 'ply']);

export async function riconosci(file) {
  const ext = daEstensione(file.name);
  const testa = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const cont = daContenuto(testa);
  if (cont === 'zip' && ext && DENTRO_ZIP.has(ext)) return ext;
  if (cont === 'gz' && ext === 'tgz') return 'tgz';
  if (cont === 'xml' || (!cont && ext && TESTO.has(ext))) return ext;
  if (cont === 'svg' && ext === 'svg') return 'svg';
  if (cont && cont !== 'svg') {
    // STL binario può iniziare con qualsiasi cosa: se l'estensione è stl teniamola
    if (ext === 'stl' && !['zip', 'pdf', 'png', 'jpg'].includes(cont)) return 'stl';
    return cont;
  }
  return cont || ext;
}
