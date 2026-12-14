import { FORMATI, CATEGORIE, ETICHETTE, destinazioni, riconosci } from './formati.js';
import { messaggio, pausa } from './conv/util.js';

const $ = (id) => document.getElementById(id);
const st = { items: [], cartella: false, target: null, risultati: [], urls: [] };

// ---------- elenco formati letti ----------
{
  const per = {};
  for (const [id, f] of Object.entries(FORMATI)) (per[f.cat] ||= []).push(f.nome);
  $('elencoFormati').innerHTML = '<dl>' + Object.entries(CATEGORIE)
    .map(([c, n]) => `<dt>${n}</dt><dd>${per[c].join(', ')}</dd>`).join('') + '</dl>';
}

// ---------- scelta dei file ----------
$('sceltaFile').onclick = () => $('inFile').click();
$('sceltaCartella').onclick = () => $('inCartella').click();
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
  $('passo2').hidden = false;
  $('passo3').hidden = true;
  $('passo2').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

$('ricomincia').onclick = () => {
  st.items = []; st.cartella = false; st.target = null;
  pulisciRisultati();
  $('passo2').hidden = $('passo3').hidden = true;
};

const dimensione = (n) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(1)} MB`;
const esc = (s) => s.replace(/[<&>"]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;', '"': '&quot;' }[c]));

function mostraFile() {
  const ul = $('files');
  const MAX = 40;
  ul.innerHTML = st.items.slice(0, MAX).map((it, i) => {
    const f = FORMATI[it.fmt];
    return `<li><span class="badge${f ? '' : ' ko'}">${f ? f.nome : 'sconosciuto'}</span>
      <span class="nome" title="${esc(it.path)}">${esc(it.path)}</span>
      <span class="dim">${dimensione(it.file.size)}</span>
      <button class="x" data-i="${i}" title="Togli" type="button">×</button></li>`;
  }).join('') + (st.items.length > MAX ? `<li class="altri">… e altri ${st.items.length - MAX} file</li>` : '');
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

function etichetta(t, cat, fmtUnico) {
  if (t === 'zip-tutti') return st.cartella ? 'ZIP della cartella' : 'ZIP (tutti insieme)';
  if (cat === 'immagini' && t === 'svg') return 'SVG<small>vettoriale</small>';
  if (cat === 'immagini' && t === fmtUnico) return `${ETICHETTE[t]}<small>ridimensiona / comprimi</small>`;
  if (cat === 'pdf' && (t === 'png' || t === 'jpg')) return `${ETICHETTE[t]}<small>una immagine per pagina</small>`;
  if (cat === 'archivi' && t === 'zip') return 'ZIP';
  return ETICHETTE[t] || t;
}

function mostraTarget() {
  const { lista, nota, cat } = calcolaTarget();
  const fmts = new Set(st.items.map((it) => it.fmt));
  const fmtUnico = fmts.size === 1 ? [...fmts][0] : null;
  $('notaMista').hidden = !nota;
  $('notaMista').textContent = nota;
  const box = $('target');
  box.innerHTML = lista.length ? lista.map((t) => `<button type="button" data-t="${t}" class="${t === st.target ? 'on' : ''}">${etichetta(t, cat, fmtUnico)}</button>`).join('')
    : '<span class="vuoto">Nessuna conversione disponibile.</span>';
  if (lista.length === 1 && !st.target) st.target = lista[0];
  box.querySelectorAll('button').forEach((b) => {
    if (b.dataset.t === st.target) b.classList.add('on');
    b.onclick = () => { st.target = b.dataset.t; mostraTarget(); };
  });
  mostraOpzioni(cat);
  $('converti').disabled = !st.target;
  $('converti').textContent = st.target ? `Converti in ${etichetta(st.target, cat, fmtUnico).replace(/<small>.*<\/small>/, '')}` : 'Scegli il formato';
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
    if (op.tipo === 'nota') { riga.innerHTML = `<span class="aiuto" style="margin:0">${op.testo}</span>`; box.appendChild(riga); continue; }
    const v = valore(op);
    let campo = '';
    if (op.tipo === 'numero') campo = `<input type="number" min="1" step="1" value="${v}" placeholder="${op.ph || ''}">`;
    else if (op.tipo === 'testo') campo = `<input type="text" value="${esc(String(v))}" placeholder="${op.ph || ''}">`;
    else if (op.tipo === 'range') campo = `<input type="range" min="${op.min}" max="${op.max}" value="${v}"><b>${v}${op.suff || ''}</b>`;
    else if (op.tipo === 'select') campo = `<select>${op.valori.map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
    else if (op.tipo === 'check') campo = `<label><input type="checkbox"${v ? ' checked' : ''}> sì</label>`;
    else if (op.tipo === 'colore') campo = `<input type="color" value="${v}">`;
    else if (op.tipo === 'checks') campo = op.valori.map((x) => `<label><input type="checkbox" value="${x}"${v.includes(x) ? ' checked' : ''}>${x}</label>`).join('');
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
  stato('Preparo…');
  $('passo3').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
    if (r.errore) {
      li.innerHTML = `<span class="badge ko">errore</span><span class="nome">${esc(r.nome)}<br><span class="err">${esc(r.errore)}</span></span>`;
    } else if (r.stampa) {
      li.innerHTML = `<span class="badge">PDF</span><span class="nome">${esc(r.nome)}</span>`;
      const b = document.createElement('button');
      b.className = 'btn piccolo'; b.type = 'button'; b.textContent = 'Salva come PDF';
      b.onclick = () => stampa(r.stampa);
      li.appendChild(b);
    } else {
      const url = URL.createObjectURL(r.blob);
      st.urls.push(url);
      const img = /^image\/(png|jpeg|webp|avif|gif|bmp|svg)/.test(r.blob.type) && r.blob.size < 30e6 ? `<img class="mini" src="${url}" alt="">` : '';
      li.innerHTML = `${img}<span class="nome" title="${esc(r.nome)}">${esc(r.nome)}</span><span class="dim">${dimensione(r.blob.size)}</span>
        <a class="btn piccolo" href="${url}" download="${esc(r.nome.split('/').pop())}">Scarica</a>`;
    }
    ul.appendChild(li);
  }
  $('scaricaTutto').hidden = ok.filter((r) => r.blob).length < 2;
  // un solo file: lo scarico subito
  if (ok.length === 1 && ok[0].blob && !ko) ul.querySelector('a.btn')?.click();
  if (ok.length === 1 && ok[0].stampa && !ko) stampa(ok[0].stampa);
}

function stampa(html) {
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
