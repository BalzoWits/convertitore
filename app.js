import { FORMATI, CATEGORIE, ETICHETTE, destinazioni, riconosci } from './formati.js';
import { messaggio, pausa } from './conv/util.js';

const $ = (id) => document.getElementById(id);
const st = { items: [], cartella: false, target: null, risultati: [], urls: [], anteprime: [] };

// ---------- dispositivo ----------
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const SAFARI = IOS || (/Safari\//.test(navigator.userAgent) && !/Chrome|Chromium|Edg\//.test(navigator.userAgent));
const TOUCH = matchMedia('(pointer: coarse)').matches;
if (TOUCH) document.documentElement.classList.add('touch');
// su iPhone e iPad la scelta di una cartella non esiste
if (IOS || !('webkitdirectory' in document.createElement('input'))) document.documentElement.classList.add('no-cartella');

// ---------- icone ----------
const PERCORSI = {
  immagini: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  dati: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 10h18M3 15h18M9.5 4v16"/>',
  pdf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M8.5 16.5c2-1 3.5-4 3.5-6.5 0 2.5 1.5 5.5 3.5 6.5"/>',
  archivi: '<path d="M4 8h16v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM3 4h18v4H3z"/><path d="M10 12h4"/>',
  'tre-d': '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
  font: '<path d="M3 19L8.5 5h1L15 19M5.2 14h7.6"/><circle cx="18.5" cy="15.5" r="3"/><path d="M21.5 12.5V19"/>',
  documenti: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 12.5h6M9 16.5h6"/>',
  misti: '<path d="M8 3h7l4 4v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M15 3v4h4M3 8v11a2 2 0 0 0 2 2h9"/>',
};
const icona = (cat) => `<span class="ico c-${cat}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${PERCORSI[cat] || PERCORSI.misti}</svg></span>`;

// ---------- cosa posso convertire ----------
{
  const per = {};
  for (const f of Object.values(FORMATI)) (per[f.cat] ||= []).push(f.nome);
  per.pdf = ['in immagini o testo', 'dividi', 'estrai pagine', 'unisci'];
  $('categorie').innerHTML = Object.entries(CATEGORIE)
    .map(([c, n]) => `<div class="cat c-${c}">${icona(c)}<div><b>${n}</b><span>${per[c].join(' · ')}</span></div></div>`).join('');
}

// ---------- scelta dei file ----------
$('sceltaFile').onclick = (e) => { e.stopPropagation(); $('inFile').click(); };
$('sceltaCartella').onclick = (e) => { e.stopPropagation(); $('inCartella').click(); };
$('drop').onclick = () => $('inFile').click();
$('aggiungiAltri').onclick = () => $('inFile').click();
$('inFile').onchange = (e) => { aggiungi([...e.target.files].map((f) => ({ file: f, path: f.name }))); e.target.value = ''; };
$('inCartella').onchange = (e) => {
  const fs = [...e.target.files];
  if (fs.length) st.cartella = fs[0].webkitRelativePath.split('/')[0];
  aggiungi(fs.map((f) => ({ file: f, path: f.webkitRelativePath || f.name })));
  e.target.value = '';
};
$('drop').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('inFile').click(); } };

for (const ev of ['dragenter', 'dragover']) document.addEventListener(ev, (e) => { e.preventDefault(); $('drop').classList.add('over'); });
for (const ev of ['dragleave', 'drop']) document.addEventListener(ev, (e) => { e.preventDefault(); if (ev === 'drop' || !e.relatedTarget) $('drop').classList.remove('over'); });
document.addEventListener('drop', async (e) => {
  const voci = [...(e.dataTransfer.items || [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (voci.length && voci.some((v) => v.isDirectory)) {
    const out = [];
    for (const v of voci) await leggiVoce(v, '', out);
    if (voci.length === 1 && voci[0].isDirectory) st.cartella = voci[0].name;
    aggiungi(out);
  } else {
    aggiungi([...e.dataTransfer.files].map((f) => ({ file: f, path: f.name })));
  }
});
// incolla un'immagine (es. da screenshot)
document.addEventListener('paste', (e) => {
  const fs = [...(e.clipboardData?.files || [])];
  if (fs.length) aggiungi(fs.map((f) => ({ file: f, path: f.name })));
});

async function leggiVoce(voce, base, out) {
  if (voce.isFile) {
    const f = await new Promise((ok, ko) => voce.file(ok, ko));
    out.push({ file: f, path: base + f.name });
  } else if (voce.isDirectory) {
    const r = voce.createReader();
    let lotto;
    do {
      lotto = await new Promise((ok, ko) => r.readEntries(ok, ko));
      for (const v of lotto) await leggiVoce(v, base + voce.name + '/', out);
    } while (lotto.length);
  }
}

async function aggiungi(nuovi) {
  if (!nuovi.length) return;
  for (const n of nuovi) n.fmt = await riconosci(n.file).catch(() => null);
  st.items.push(...nuovi);
  st.target = null;
  mostraFile();
  mostraTarget();
  // scelti i file, la zona di scelta non serve più (si aggiunge con "+ Aggiungi")
  $('passo1').hidden = true;
  $('passo2').hidden = false;
  $('passo3').hidden = true;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

$('ricomincia').onclick = () => {
  st.items = []; st.cartella = false; st.target = null;
  pulisciRisultati();
  st.anteprime.forEach((u) => URL.revokeObjectURL(u)); st.anteprime = [];
  $('passo2').hidden = $('passo3').hidden = true;
  $('passo1').hidden = false;
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

const dimensione = (n) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(1)} MB`;
const esc = (s) => s.replace(/[<&>"]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;', '"': '&quot;' }[c]));

// anteprima solo per le immagini che il browser sa mostrare (e non enormi)
const MOSTRABILI = new Set(['png', 'jpg', 'webp', 'gif', 'avif', 'bmp', 'ico', 'svg', ...(SAFARI ? ['heic'] : [])]);
function miniatura(it) {
  const cat = FORMATI[it.fmt]?.cat || 'misti';
  if (!MOSTRABILI.has(it.fmt) || it.file.size > 25e6) return icona(cat);
  if (!it.url) { it.url = URL.createObjectURL(it.file); st.anteprime.push(it.url); }
  return `<img class="anteprima" src="${it.url}" alt="" loading="lazy" decoding="async" data-cat="${cat}">`;
}
function ripiegaIcone(box) {
  box.querySelectorAll('img.anteprima[data-cat]').forEach((img) => { img.onerror = () => { img.outerHTML = icona(img.dataset.cat); }; });
}

function mostraFile() {
  const ul = $('files');
  const MAX = 40;
  const n = st.items.length;
  $('titoloFile').textContent = st.cartella ? `Cartella «${st.cartella}» · ${n} file` : n === 1 ? '1 file scelto' : `${n} file scelti`;
  ul.innerHTML = st.items.slice(0, MAX).map((it, i) => {
    const f = FORMATI[it.fmt];
    return `<li class="c-${f ? f.cat : 'misti'}">${miniatura(it)}
      <div class="testo"><span class="nome" title="${esc(it.path)}">${esc(it.path)}</span>
      <span class="dett"><span class="badge${f ? '' : ' ko'}">${f ? f.nome : 'SCONOSCIUTO'}</span>${dimensione(it.file.size)}</span></div>
      <button class="x" data-i="${i}" title="Togli" aria-label="Togli ${esc(it.path)}" type="button">×</button></li>`;
  }).join('') + (n > MAX ? `<li class="altri">… e altri ${n - MAX} file</li>` : '');
  ripiegaIcone(ul);
  ul.querySelectorAll('.x').forEach((b) => b.onclick = () => {
    st.items.splice(+b.dataset.i, 1);
    if (!st.items.length) return $('ricomincia').click();
    st.target = null; mostraFile(); mostraTarget();
  });
}

// ---------- destinazioni possibili ----------
function calcolaTarget() {
  const noti = st.items.filter((it) => FORMATI[it.fmt]);
  const cats = new Set(noti.map((it) => FORMATI[it.fmt].cat));
  const n = st.items.length;
  let lista = [];
  let nota = '';
  if (cats.size === 1 && noti.length === n) {
    const cat = [...cats][0];
    lista = destinazioni(noti[0].fmt);
    for (const it of noti.slice(1)) { const d = destinazioni(it.fmt); lista = lista.filter((t) => d.includes(t)); }
    if (cat === 'pdf' && n > 1) lista = ['pdf-unisci', ...lista];
    if (!lista.length) nota = 'Questi file non hanno un formato di arrivo in comune: sceglili separatamente.';
  } else if (noti.length < n) {
    nota = n === 1 ? 'Non riconosco il formato di questo file.' : 'Alcuni file hanno un formato che non riconosco: posso solo metterli in uno ZIP.';
  } else if (cats.size > 1) {
    nota = 'Hai scelto file di tipo diverso: posso solo metterli tutti in uno ZIP. Per convertirli, sceglili per tipo.';
  }
  if (n > 1 || st.cartella) lista.push('zip-tutti');
  return { lista, nota, cat: cats.size === 1 ? [...cats][0] : null };
}

// breve descrizione sotto ogni formato di arrivo
const DESCR = {
  immagini: { png: 'senza perdita, trasparenza', jpg: 'foto, file leggero', webp: 'per il web', avif: 'il più leggero', svg: 'vettoriale, ricalcato', bmp: 'senza compressione', ico: 'icona di siti e Windows', pdf: 'documento' },
  dati: { xlsx: 'Excel', csv: 'testo con separatore', tsv: 'testo con tabulazioni', ods: 'LibreOffice', json: 'per i programmi', xml: 'dati strutturati', html: 'tabella web' },
  pdf: { png: 'un\'immagine per pagina', jpg: 'un\'immagine per pagina', txt: 'solo il testo', 'pdf-dividi': 'un PDF per pagina', 'pdf-estrai': 'scegli quali pagine', 'pdf-unisci': 'nell\'ordine scelto' },
  archivi: { estrai: 'file per file', zip: 'riconfeziona' },
  'tre-d': { stl: 'stampa 3D', '3mf': 'stampa 3D (Bambu, Prusa)', obj: 'modellazione', glb: 'web e realtà aumentata', ply: 'scansioni 3D' },
  font: { sfnt: 'per il computer', woff: 'per il web', woff2: 'web, più leggero' },
  documenti: { html: 'pagina web', md: 'testo formattato', txt: 'solo il testo', 'pdf-stampa': 'tramite la stampa' },
};
const NOMI = { 'pdf-dividi': 'Dividi', 'pdf-estrai': 'Estrai pagine', 'pdf-unisci': 'Unisci', 'pdf-stampa': 'PDF', estrai: 'Estrai', txt: 'TXT', md: 'Markdown', xlsx: 'XLSX', ods: 'ODS', sfnt: 'TTF / OTF' };

function info(t, cat, fmtUnico) {
  if (t === 'zip-tutti') return { nome: 'ZIP', sotto: st.cartella ? 'tutta la cartella' : 'tutti in un archivio', cat: cat || 'archivi' };
  const nome = NOMI[t] || ETICHETTE[t] || t;
  let sotto = DESCR[cat]?.[t] || '';
  if (cat === 'immagini' && t === fmtUnico && t !== 'svg') sotto = 'ridimensiona / comprimi';
  return { nome, sotto, cat };
}

function mostraTarget() {
  const { lista, nota, cat } = calcolaTarget();
  const fmts = new Set(st.items.map((it) => it.fmt));
  const fmtUnico = fmts.size === 1 ? [...fmts][0] : null;
  $('notaMista').hidden = !nota;
  $('notaMista').textContent = nota;
  const box = $('target');
  if (lista.length === 1 && !st.target) st.target = lista[0];
  box.innerHTML = lista.length ? lista.map((t) => {
    const i = info(t, cat, fmtUnico);
    return `<button type="button" data-t="${t}" class="c-${i.cat}${t === st.target ? ' on' : ''}" aria-pressed="${t === st.target}"><b>${i.nome}</b>${i.sotto ? `<small>${i.sotto}</small>` : ''}</button>`;
  }).join('') : '<span class="vuoto">Nessuna conversione disponibile.</span>';
  box.querySelectorAll('button').forEach((b) => {
    b.onclick = () => { st.target = b.dataset.t; mostraTarget(); };
  });
  mostraOpzioni(cat);
  const c = $('converti');
  c.disabled = !st.target;
  c.textContent = st.target ? `Converti in ${info(st.target, cat, fmtUnico).nome}` : 'Scegli il formato di arrivo';
}

// ---------- opzioni ----------
const salvate = JSON.parse(localStorage.getItem('convertitore.opzioni') || '{}');
const salva = () => localStorage.setItem('convertitore.opzioni', JSON.stringify(salvate));

function opzioniPer(cat, t) {
  const fmts = new Set(st.items.map((it) => it.fmt));
  const n = st.items.length;
  const o = [];
  if (cat === 'immagini') {
    if (['jpg', 'webp', 'avif'].includes(t)) o.push({ id: `qualita-${t}`, tipo: 'range', et: 'Qualità', min: 10, max: 100, def: t === 'avif' ? 60 : 85, suff: '%' });
    if (t === 'svg') {
      o.push({ id: 'svg-colori', tipo: 'select', et: 'Colori', valori: [['auto', 'automatico (quelli presenti)'], ['2', 'bianco e nero'], ['4', 'al massimo 4'], ['8', 'al massimo 8'], ['16', 'al massimo 16'], ['32', 'al massimo 32'], ['64', 'al massimo 64 (file pesante)']], def: 'auto' });
      o.push({ id: 'svg-dettaglio', tipo: 'select', et: 'Dettaglio', valori: [['basso', 'basso (forme morbide, file leggero)'], ['medio', 'medio'], ['alto', 'alto (più preciso, più lento)']], def: 'medio' });
      o.push({ tipo: 'nota', testo: 'L\'immagine viene ricalcata in forme vettoriali: rende al meglio con loghi, disegni e scritte; le foto diventano un\'illustrazione a zone di colore.' });
    }
    if (t === 'ico') o.push({ id: 'ico-misure', tipo: 'checks', et: 'Misure', valori: [16, 24, 32, 48, 64, 128, 256], def: [16, 32, 48, 256] });
    else o.push({ id: 'lato-max', tipo: 'numero', et: 'Lato più lungo (px)', def: '', ph: 'originale', aiuto: 'Vuoto = dimensione originale. Le immagini non vengono mai ingrandite, gli SVG sì.' });
    if (fmts.has('svg') && t !== 'ico') o.push({ id: 'svg-lato', tipo: 'numero', et: 'SVG: lato più lungo (px)', def: 1024 });
    if (['jpg', 'bmp'].includes(t) || (t === 'pdf')) o.push({ id: 'sfondo', tipo: 'colore', et: 'Sfondo al posto della trasparenza', def: '#ffffff' });
    if (t === 'pdf') {
      o.push({ id: 'pdf-pagina', tipo: 'select', et: 'Pagina', valori: [['immagine', 'grande come l\'immagine'], ['a4', 'A4 (immagine centrata)'], ['a4-pieno', 'A4 senza margini']], def: 'immagine' });
      if (n > 1) o.push({ id: 'pdf-unico', tipo: 'check', et: 'Un solo PDF con tutte le immagini', def: true });
    }
    if (fmts.has('gif')) o.push({ tipo: 'nota', testo: 'Delle GIF animate viene convertito solo il primo fotogramma.' });
  }
  if (cat === 'dati') {
    if (t === 'csv') o.push({ id: 'csv-sep', tipo: 'select', et: 'Separatore', valori: [[';', 'punto e virgola ; (Excel italiano)'], [',', 'virgola ,'], ['|', 'barra |']], def: ';' });
    const multi = [...fmts].some((f) => ['xlsx', 'xls', 'ods', 'json', 'xml'].includes(f));
    if (multi && !['xlsx', 'ods'].includes(t)) o.push({ id: 'fogli', tipo: 'select', et: 'Se ci sono più fogli', valori: [['primo', 'solo il primo'], ['tutti', 'tutti, un file per foglio']], def: 'primo' });
    if (t === 'json') o.push({ id: 'json-formato', tipo: 'select', et: 'Righe come', valori: [['oggetti', 'oggetti con i nomi delle colonne'], ['array', 'array di valori']], def: 'oggetti' });
  }
  if (cat === 'pdf') {
    if (t === 'png' || t === 'jpg') {
      o.push({ id: 'pdf-dpi', tipo: 'select', et: 'Risoluzione', valori: [['72', '72 dpi (schermo)'], ['150', '150 dpi'], ['300', '300 dpi (stampa)']], def: '150' });
      if (t === 'jpg') o.push({ id: 'qualita-jpg', tipo: 'range', et: 'Qualità', min: 10, max: 100, def: 85, suff: '%' });
    }
    if (['png', 'jpg', 'txt', 'pdf-dividi', 'pdf-estrai'].includes(t)) {
      o.push({ id: 'pagine', tipo: 'testo', et: 'Pagine', def: '', ph: t === 'pdf-estrai' ? 'es. 1-3, 5, 8-' : 'tutte', aiuto: t === 'pdf-estrai' ? 'Es. 1-3, 5, 8- (fino all\'ultima). Escono in un unico PDF, nell\'ordine scritto.' : 'Vuoto = tutte. Es. 1-3, 5, 8-' });
    }
  }
  if (cat === 'tre-d') {
    if (t === 'stl' || t === 'ply') o.push({ id: `${t}-binario`, tipo: 'check', et: 'Binario (file più piccolo)', def: true });
    const zSu = (f) => ['stl', '3mf'].includes(f), ySu = (f) => ['glb', 'gltf', 'obj'].includes(f);
    if ([...fmts].some((f) => (zSu(f) && ySu(t)) || (ySu(f) && zSu(t)))) o.push({ id: 'asse-su', tipo: 'check', et: 'Tieni il modello in piedi', def: true, aiuto: 'STL e 3MF hanno l\'asse Z verso l\'alto, GLB e OBJ l\'asse Y: il modello viene ruotato di 90°.' });
    if (fmts.has('gltf')) o.push({ tipo: 'nota', testo: 'I .gltf funzionano solo se hanno tutto dentro (dati incorporati); altrimenti usa il .glb.' });
    if (fmts.has('obj') || t === 'obj') o.push({ tipo: 'nota', testo: 'Dei modelli OBJ vengono convertite le forme; materiali e texture (.mtl) no.' });
  }
  if (cat === 'documenti') {
    if (t === 'pdf-stampa') o.push({ tipo: 'nota', testo: 'Il PDF si crea con la stampa del browser: nella finestra scegli «Salva come PDF». L\'impaginazione è semplice, non identica a Word.' });
    if (fmts.has('docx') && t !== 'txt') o.push({ id: 'docx-immagini', tipo: 'check', et: 'Includi le immagini', def: true });
  }
  if (t === 'zip-tutti') o.push({ id: 'zip-livello', tipo: 'select', et: 'Compressione', valori: [['6', 'normale'], ['9', 'massima (più lenta)'], ['0', 'nessuna (più veloce)']], def: '6' });
  return o;
}

function valore(op) { return op.id in salvate ? salvate[op.id] : op.def; }

function mostraOpzioni(cat) {
  const box = $('opzioni');
  const ops = st.target ? opzioniPer(cat, st.target) : [];
  box.innerHTML = '';
  for (const op of ops) {
    const riga = document.createElement('div');
    riga.className = 'opt';
    if (op.tipo === 'nota') { riga.classList.add('nota-opt'); riga.innerHTML = `<span class="aiuto">${op.testo}</span>`; box.appendChild(riga); continue; }
    const v = valore(op);
    let campo = '';
    if (op.tipo === 'numero') campo = `<input type="number" min="1" step="1" value="${v}" placeholder="${op.ph || ''}">`;
    else if (op.tipo === 'testo') campo = `<input type="text" value="${esc(String(v))}" placeholder="${op.ph || ''}">`;
    else if (op.tipo === 'range') campo = `<input type="range" min="${op.min}" max="${op.max}" value="${v}"><b>${v}${op.suff || ''}</b>`;
    else if (op.tipo === 'select') campo = `<select>${op.valori.map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
    else if (op.tipo === 'check') campo = `<label><input type="checkbox"${v ? ' checked' : ''}> sì</label>`;
    else if (op.tipo === 'colore') campo = `<input type="color" value="${v}">`;
    else if (op.tipo === 'checks') campo = `<span class="checks">${op.valori.map((x) => `<label><input type="checkbox" value="${x}"${v.includes(x) ? ' checked' : ''}>${x}</label>`).join('')}</span>`;
    riga.innerHTML = `<span>${op.et}</span>${campo}${op.aiuto ? `<span class="aiuto">${op.aiuto}</span>` : ''}`;
    riga.oninput = riga.onchange = () => {
      if (op.tipo === 'checks') salvate[op.id] = [...riga.querySelectorAll('input:checked')].map((i) => +i.value);
      else if (op.tipo === 'check') salvate[op.id] = riga.querySelector('input').checked;
      else {
        const el = riga.querySelector('input,select');
        salvate[op.id] = op.tipo === 'range' ? +el.value : el.value;
        if (op.tipo === 'range') riga.querySelector('b').textContent = el.value + (op.suff || '');
      }
      salva();
    };
    box.appendChild(riga);
  }
}

function leggiOpzioni(cat) {
  const o = {};
  for (const op of opzioniPer(cat, st.target)) if (op.id) o[op.id] = valore(op);
  return o;
}

// ---------- conversione ----------
function stato(testo, cls = '') { $('stato').textContent = testo; $('stato').className = 'stato ' + cls; }

$('converti').onclick = async () => {
  const { cat } = calcolaTarget();
  const t = st.target;
  if (!t) return;
  pulisciRisultati();
  $('passo3').hidden = false;
  $('converti').disabled = true;
  $('barra').hidden = false;
  stato('Preparo…');
  $('passo3').scrollIntoView({ behavior: 'smooth', block: 'start' });
  const ctx = { stato: (s) => stato(s) };
  const t0 = performance.now();
  try {
    let ris;
    if (t === 'zip-tutti') {
      const m = await import('./conv/archivi.js');
      ris = await m.comprimi(st.items, leggiOpzioni(cat), ctx, st.cartella);
    } else {
      const m = await import(`./conv/${cat}.js`);
      ris = await m.converti(t, st.items, leggiOpzioni(cat), ctx);
    }
    st.risultati = ris;
    mostraRisultati(ris, performance.now() - t0);
  } catch (e) {
    console.error(e);
    stato('Errore: ' + messaggio(e), 'ko');
  } finally {
    $('converti').disabled = false;
    $('barra').hidden = true;
  }
};

function pulisciRisultati() {
  st.urls.forEach((u) => URL.revokeObjectURL(u));
  st.urls = []; st.risultati = [];
  $('risultati').innerHTML = '';
  $('scaricaTutto').hidden = true;
}

function mostraRisultati(ris, ms) {
  const ok = ris.filter((r) => !r.errore);
  const ko = ris.length - ok.length;
  const sec = ms < 1000 ? '' : ` in ${(ms / 1000).toFixed(1)} s`;
  if (!ris.length) stato('Nessun risultato.', 'ko');
  else if (!ko) stato(ok.length === 1 ? `Fatto${sec}.` : `Fatto${sec}: ${ok.length} file.`, 'ok');
  else stato(`${ok.length} riusciti, ${ko} non riusciti.`, 'ko');

  const ul = $('risultati');
  ul.innerHTML = '';
  for (const r of ris) {
    const li = document.createElement('li');
    const ext = (r.nome.match(/\.([^./]+)$/) || [, ''])[1].toLowerCase();
    const fmt = Object.entries(FORMATI).find(([, f]) => f.ext.includes(ext));
    const cat = fmt ? fmt[1].cat : (ext === 'txt' ? 'documenti' : 'misti');
    li.className = `c-${cat}`;
    if (r.errore) {
      li.innerHTML = `<span class="ico c-pdf" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.5"/></svg></span>
        <div class="testo"><span class="nome">${esc(r.nome)}</span><span class="err">${esc(r.errore)}</span></div>`;
    } else if (r.stampa) {
      li.innerHTML = `${icona('documenti')}<div class="testo"><span class="nome">${esc(r.nome)}</span><span class="dett"><span class="badge">PDF</span>nella finestra di stampa scegli «Salva come PDF»</span></div><div class="azioni"></div>`;
      const b = document.createElement('button');
      b.className = 'btn piccolo'; b.type = 'button'; b.textContent = 'Salva come PDF';
      b.onclick = () => stampa(r.stampa);
      li.querySelector('.azioni').appendChild(b);
    } else {
      const url = URL.createObjectURL(r.blob);
      st.urls.push(url);
      const vedi = /^image\/(png|jpeg|webp|avif|gif|bmp|svg)/.test(r.blob.type) && r.blob.size < 30e6;
      const nomeFile = r.nome.split('/').pop();
      li.innerHTML = `${vedi ? `<img class="anteprima" src="${url}" alt="" data-cat="${cat}">` : icona(cat)}
        <div class="testo"><span class="nome" title="${esc(r.nome)}">${esc(r.nome)}</span>
        <span class="dett"><span class="badge">${esc(ext.toUpperCase() || 'FILE')}</span>${dimensione(r.blob.size)}</span>
        ${r.nota ? `<span class="avviso">${esc(r.nota)}</span>` : ''}</div>
        <div class="azioni"><a class="btn piccolo" href="${url}" download="${esc(nomeFile)}">Scarica</a></div>`;
      // su telefono e tablet: il foglio di condivisione permette "Salva immagine", "Salva su File", AirDrop…
      if (TOUCH && navigator.canShare) {
        const file = new File([r.blob], nomeFile, { type: r.blob.type || 'application/octet-stream' });
        if (navigator.canShare({ files: [file] })) {
          const b = document.createElement('button');
          b.className = 'btn sec piccolo'; b.type = 'button';
          b.textContent = r.blob.type.startsWith('image/') && IOS ? 'Salva in Foto…' : 'Condividi…';
          b.onclick = () => navigator.share({ files: [file] }).catch(() => {});
          li.querySelector('.azioni').appendChild(b);
        }
      }
      ripiegaIcone(li);
    }
    ul.appendChild(li);
  }
  $('scaricaTutto').hidden = ok.filter((r) => r.blob).length < 2;
  // un solo file: sul computer lo scarico subito (su iPhone/iPad meglio lasciar scegliere)
  if (!TOUCH && ok.length === 1 && ok[0].blob && !ko) ul.querySelector('a.btn')?.click();
  if (!TOUCH && ok.length === 1 && ok[0].stampa && !ko) stampa(ok[0].stampa);
}

function stampa(html) {
  // Safari su iPhone/iPad stamperebbe la pagina intera invece dell'iframe: apro il documento a parte
  if (IOS) {
    const w = window.open(URL.createObjectURL(new Blob([html.replace('</body>', '<script>addEventListener("load",()=>setTimeout(print,300))<\/script></body>')], { type: 'text/html' })));
    if (w) return;
  }
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  f.srcdoc = html;
  f.onload = async () => {
    const imgs = [...f.contentDocument.images];
    await Promise.all(imgs.map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })));
    await pausa();
    f.contentWindow.focus();
    f.contentWindow.print();
    setTimeout(() => f.remove(), 60000);
  };
}

$('scaricaTutto').onclick = async () => {
  const b = $('scaricaTutto');
  b.disabled = true;
  try {
    const m = await import('./conv/archivi.js');
    const blob = await m.zipRisultati(st.risultati.filter((r) => r.blob));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    st.urls.push(a.href);
    const primo = st.items[0];
    a.download = st.items.length === 1 ? primo.file.name.replace(/\.[^.]+$/, '') + '-convertiti.zip' : 'convertiti.zip';
    a.click();
  } finally { b.disabled = false; }
};
