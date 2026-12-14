// Ricalco vettoriale (imagetracerjs) fuori dal thread della pagina.
importScripts('../lib/imagetracer.js');

onmessage = (e) => {
  const { id, data, width, height, opzioni } = e.data;
  try {
    const svg = ImageTracer.imagedataToSVG({ data: new Uint8ClampedArray(data), width, height }, opzioni);
    postMessage({ id, svg });
  } catch (err) {
    postMessage({ id, errore: err && err.message ? err.message : String(err) });
  }
};
