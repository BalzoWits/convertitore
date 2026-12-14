// Modelli 3D con three.js: STL, OBJ, GLB/GLTF, 3MF, PLY.
import * as THREE from 'three';
import { STLLoader } from '../lib/three/addons/loaders/STLLoader.js';
import { OBJLoader } from '../lib/three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from '../lib/three/addons/loaders/GLTFLoader.js';
import { ThreeMFLoader } from '../lib/three/addons/loaders/3MFLoader.js';
import { PLYLoader } from '../lib/three/addons/loaders/PLYLoader.js';
import { STLExporter } from '../lib/three/addons/exporters/STLExporter.js';
import { OBJExporter } from '../lib/three/addons/exporters/OBJExporter.js';
import { GLTFExporter } from '../lib/three/addons/exporters/GLTFExporter.js';
import { PLYExporter } from '../lib/three/addons/exporters/PLYExporter.js';
import { zipSync, strToU8 } from '../lib/fflate.js';
import { perOgni, conExt, blobTesto } from './util.js';

export async function converti(t, items, o, ctx) {
  return perOgni(items, ctx, async (it) => {
    const scena = await leggi(it);
    raddrizza(scena, it.fmt, t, o);
    let triangoli = 0;
    scena.traverse((m) => { if (m.isMesh) triangoli += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
    if (!triangoli) throw new Error('Il file non contiene superfici (solo punti o linee?)');
    return { nome: conExt(it.file.name, t), blob: await scrivi(scena, t, o) };
  });
}

// STL e 3MF hanno la Z in alto, glTF e OBJ la Y: giro il modello perché resti in piedi
const Z_SU = new Set(['stl', '3mf']), Y_SU = new Set(['glb', 'gltf', 'obj']);
function raddrizza(scena, da, a, o) {
  if (o['asse-su'] === false) return;
  let ang = 0;
  if (Z_SU.has(da) && Y_SU.has(a)) ang = -Math.PI / 2;
  else if (Y_SU.has(da) && Z_SU.has(a)) ang = Math.PI / 2;
  if (!ang) return;
  const g = new THREE.Group();
  g.rotation.x = ang;
  for (const c of [...scena.children]) g.add(c);
  scena.add(g);
  scena.updateMatrixWorld(true);
}

const materiale =() => new THREE.MeshStandardMaterial({ color: 0xcccccc });

async function leggi(it) {
  const f = it.fmt;
  const buf = await it.file.arrayBuffer();
  const scena = new THREE.Scene();
  if (f === 'stl' || f === 'ply') {
    const g = (f === 'stl' ? new STLLoader() : new PLYLoader()).parse(buf);
    if (!g.attributes.normal) g.computeVertexNormals();
    scena.add(new THREE.Mesh(g, materiale()));
  } else if (f === 'obj') {
    scena.add(new OBJLoader().parse(new TextDecoder().decode(buf)));
  } else if (f === '3mf') {
    scena.add(new ThreeMFLoader().parse(buf));
  } else if (f === 'glb' || f === 'gltf') {
    const g = await new GLTFLoader().parseAsync(buf, '');
    scena.add(g.scene);
  }
  scena.updateMatrixWorld(true);
  return scena;
}

async function scrivi(scena, t, o) {
  if (t === 'stl') {
    const bin = o['stl-binario'] !== false;
    const r = new STLExporter().parse(scena, { binary: bin });
    return bin ? new Blob([r], { type: 'model/stl' }) : blobTesto(r, 'model/stl');
  }
  if (t === 'obj') return blobTesto(new OBJExporter().parse(scena), 'model/obj');
  if (t === 'glb') {
    const r = await new GLTFExporter().parseAsync(scena, { binary: true });
    return new Blob([r], { type: 'model/gltf-binary' });
  }
  if (t === 'ply') {
    const bin = o['ply-binario'] !== false;
    const r = await new Promise((ok) => new PLYExporter().parse(scena, ok, { binary: bin }));
    return bin ? new Blob([r], { type: 'application/octet-stream' }) : blobTesto(r);
  }
  if (t === '3mf') return treMF(scena);
  throw new Error('Formato non gestito: ' + t);
}

// 3MF: un oggetto per mesh, vertici in coordinate del mondo, in millimetri
function treMF(scena) {
  const oggetti = [];
  const v = new THREE.Vector3();
  scena.traverse((m) => {
    if (!m.isMesh) return;
    const g = m.geometry;
    const pos = g.attributes.position;
    const idx = g.index ? g.index.array : null;
    const n = idx ? idx.length : pos.count;
    // fondo i vertici uguali: i programmi di stampa vogliono mesh chiuse
    const mappa = new Map();
    const vert = [];
    const id = new Int32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      const k = `${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)}`;
      let j = mappa.get(k);
      if (j === undefined) { j = vert.length; mappa.set(k, j); vert.push(`<vertex x="${+v.x.toFixed(5)}" y="${+v.y.toFixed(5)}" z="${+v.z.toFixed(5)}"/>`); }
      id[i] = j;
    }
    const tri = [];
    const inverti = m.matrixWorld.determinant() < 0;
    for (let i = 0; i + 2 < n; i += 3) {
      let a = id[idx ? idx[i] : i], b = id[idx ? idx[i + 1] : i + 1], c = id[idx ? idx[i + 2] : i + 2];
      if (a === b || b === c || a === c) continue;
      if (inverti) [b, c] = [c, b];
      tri.push(`<triangle v1="${a}" v2="${b}" v3="${c}"/>`);
    }
    if (tri.length) oggetti.push({ nome: m.name, vert, tri });
  });
  const res = oggetti.map((ob, i) => `<object id="${i + 1}" type="model"${ob.nome ? ` name="${ob.nome.replace(/[<&>"]/g, '')}"` : ''}><mesh><vertices>${ob.vert.join('')}</vertices><triangles>${ob.tri.join('')}</triangles></mesh></object>`).join('\n');
  const build = oggetti.map((_, i) => `<item objectid="${i + 1}"/>`).join('');
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<resources>
${res}
</resources>
<build>${build}</build>
</model>`;
  const out = zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
    '3D/3dmodel.model': strToU8(model),
  }, { level: 6 });
  return new Blob([out], { type: 'model/3mf' });
}
