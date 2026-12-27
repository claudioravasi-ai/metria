/* ============================================================
   Archivos de estudios en el navegador:
   tipo, bosquejo (miniatura borrosa), visor y descarga.
   El bosquejo es deliberadamente ilegible: muestra la forma del
   estudio sin revelar su contenido (minimización de datos).
   ============================================================ */

const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';

export const TIPOS = {
  imagen: { nombre: 'Imagen', color: '#ec4899', icono: 'imagen' },
  pdf: { nombre: 'PDF', color: '#ef4444', icono: 'pdf' },
  video: { nombre: 'Video', color: '#8b5cf6', icono: 'video' },
  audio: { nombre: 'Audio', color: '#06b6d4', icono: 'audio' },
  texto: { nombre: 'Texto', color: '#64748b', icono: 'texto' },
  dicom: { nombre: 'DICOM', color: '#0ea5e9', icono: 'dicom' },
  documento: { nombre: 'Documento', color: '#2563eb', icono: 'texto' },
  planilla: { nombre: 'Planilla', color: '#16a34a', icono: 'tabla' },
  comprimido: { nombre: 'Comprimido', color: '#a16207', icono: 'caja' },
  otro: { nombre: 'Archivo', color: '#64748b', icono: 'archivo' },
};

export const ACEPTADOS = '.pdf,.jpg,.jpeg,.png,.webp,.gif,.heic,.dcm,.dicom,.mp4,.webm,.mov,.mp3,.wav,.m4a,.txt,.csv,.doc,.docx,.xls,.xlsx,.odt,.zip,.rar,.7z';

export function tipoDe(mime = '', nombre = '') {
  const ext = (nombre.split('.').pop() || '').toLowerCase();
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mime === 'application/dicom' || ext === 'dcm' || ext === 'dicom') return 'dicom';
  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic'].includes(ext)) return 'imagen';
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov'].includes(ext)) return 'video';
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'm4a'].includes(ext)) return 'audio';
  if (mime.startsWith('text/') || ['txt', 'csv'].includes(ext)) return 'texto';
  if (['doc', 'docx', 'odt'].includes(ext)) return 'documento';
  if (['xls', 'xlsx', 'ods'].includes(ext)) return 'planilla';
  if (['zip', 'rar', '7z'].includes(ext)) return 'comprimido';
  return 'otro';
}

/* 10-11-2026 · Fotos livianas (pedido de Claudio): antes de subir, las fotos (JPG, PNG, WEBP) se
   achican a 1600 px de lado y calidad 0,72. Para ver en el teléfono alcanza y casi no ocupa lugar en
   la base. Si no se puede (HEIC, GIF animado) o no achica, se sube el original. */
export async function achicarImagen(f, { lado = 1600, calidad = 0.72 } = {}) {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type || '')) return f;
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, lado / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close && bmp.close();
    const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', calidad));
    if (!b || b.size >= f.size) return f;
    return new File([b], f.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: Date.now() });
  } catch (e) { return f; }
}

/** 23-12-2026 · Orden médica: foto o PDF → UNA imagen JPG liviana (menos de 300 KB), para no ocupar lugar en la base.
    Se arma en memoria: no se guarda nada en el teléfono ni en la computadora. Del PDF se toman hasta 3 hojas, una debajo de la otra. */
export async function ordenLiviana(f, { tope = 300 * 1024, ancho = 1200, alto = 1700 } = {}) {
  const tipo = tipoDe(f.type, f.name);
  if (!['imagen', 'pdf'].includes(tipo)) throw Object.assign(new Error('Subí una foto o un PDF.'), { code: 'orden/tipo' });
  if (f.size > 25 * 1048576) throw Object.assign(new Error('Ese archivo es demasiado pesado. Sacale una foto a la orden.'), { code: 'orden/tipo' });
  const c = document.createElement('canvas');
  const g = () => { const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); return x; };
  let hojas = 1;
  if (tipo === 'pdf') {
    const doc = await (await cargarPdfJs()).getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
    hojas = doc.numPages;
    const vistas = [];
    for (let i = 1; i <= Math.min(3, doc.numPages); i++) {
      const pag = await doc.getPage(i);
      const vp = pag.getViewport({ scale: ancho / pag.getViewport({ scale: 1 }).width });
      const h = document.createElement('canvas'); h.width = Math.round(vp.width); h.height = Math.round(vp.height);
      await pag.render({ canvasContext: h.getContext('2d'), viewport: vp }).promise;
      vistas.push(h);
    }
    doc.destroy();
    c.width = Math.max(...vistas.map((v) => v.width)); c.height = vistas.reduce((n, v) => n + v.height, 0);
    const x = g(); let y = 0;
    for (const v of vistas) { x.drawImage(v, 0, y); y += v.height; }
  } else {
    let bmp;
    try { bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }); }
    catch { throw Object.assign(new Error('No se pudo leer esa foto. Probá sacarla de nuevo o subila en JPG.'), { code: 'orden/tipo' }); }
    const k = Math.min(1, alto / Math.max(bmp.width, bmp.height));
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    g().drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  }
  const jpg = (lienzo, q) => new Promise((ok) => lienzo.toBlob(ok, 'image/jpeg', q));
  let lienzo = c, b = null;
  for (let vuelta = 0; vuelta < 4; vuelta++) {
    for (const q of [0.75, 0.6, 0.45]) { b = await jpg(lienzo, q); if (b && b.size <= tope) break; }
    if (b && b.size <= tope) break;
    const m = document.createElement('canvas'); m.width = Math.round(lienzo.width * 0.8); m.height = Math.round(lienzo.height * 0.8);
    m.getContext('2d').drawImage(lienzo, 0, 0, m.width, m.height); lienzo = m;
  }
  if (!b || b.size > tope) throw Object.assign(new Error('No se pudo achicar el archivo. Probá con una foto.'), { code: 'orden/tipo' });
  const nombre = String(f.name || 'orden').replace(/\.[^.]+$/, '').slice(0, 80) || 'orden';
  return { blob: b, nombre: `${nombre}.jpg`, recortada: hojas > 3 };
}

/** 27-12-2026 · Resultado de la biopsia: foto o PDF → una imagen JPG por hoja (hasta 400 KB cada una), sin guardar nada en el equipo. */
export async function hojasJPG(f, { max = 8, tope = 400 * 1024, lado = 1700 } = {}) {
  const mal = (t) => Object.assign(new Error(t), { code: 'orden/tipo' });
  const tipo = tipoDe(f.type, f.name);
  if (!['imagen', 'pdf'].includes(tipo)) throw mal('Tiene que ser una foto o un PDF.');
  if (f.size > 25 * 1048576) throw mal('Ese archivo es demasiado pesado. Mandá una foto de cada hoja.');
  const chica = async (c) => {
    for (let vuelta = 0; vuelta < 4; vuelta++) {
      for (const q of [0.8, 0.65, 0.5]) { const u = c.toDataURL('image/jpeg', q); if (u.length * 0.75 <= tope) return u; }
      const m = document.createElement('canvas'); m.width = Math.round(c.width * 0.8); m.height = Math.round(c.height * 0.8);
      m.getContext('2d').drawImage(c, 0, 0, m.width, m.height); c = m;
    }
    throw mal('No se pudo achicar el archivo. Probá con una foto.');
  };
  const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); return [c, x]; };
  if (tipo === 'imagen') {
    let bmp;
    try { bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch { throw mal('No se pudo leer esa foto. Sacala de nuevo o guardala en JPG.'); }
    const k = Math.min(1, lado / Math.max(bmp.width, bmp.height)), [c, x] = lienzo(bmp.width * k, bmp.height * k);
    x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
    return { hojas: [await chica(c)], textos: [''], recortada: false };
  }
  let doc;
  try { doc = await (await cargarPdfJs()).getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise; }
  catch (e) { throw mal(e?.name === 'PasswordException' ? 'Ese PDF tiene contraseña. Mandá una foto de cada hoja.' : 'No se pudo abrir ese PDF. Probá con una foto de cada hoja.'); }
  const hojas = [], textos = [], total = doc.numPages;
  for (let i = 1; i <= Math.min(max, total); i++) {
    const pag = await doc.getPage(i), v = pag.getViewport({ scale: 1 }), vp = pag.getViewport({ scale: lado / Math.max(v.width, v.height) }), [c, x] = lienzo(vp.width, vp.height);
    await pag.render({ canvasContext: x, viewport: vp }).promise;
    hojas.push(await chica(c));
    textos.push(await pag.getTextContent().then((t) => t.items.map((q) => q.str + (q.hasEOL ? '\n' : ' ')).join(''), () => ''));
  }
  doc.destroy();
  return { hojas, textos, recortada: total > max };
}

/* Lector de letras (Tesseract.js, Apache 2.0): corre en el equipo; la foto no se manda a ningún servidor para leerla.
   Se baja solo la primera vez que alguien elige una foto. Si salió acostada o al revés, se prueba girada. */
const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/', TESS_CORE = 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1', TESS_LENGUA = 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/spa/4.0.0_best_int';
let lector = null;
const abrirLector = () => (lector ||= new Promise((ok, mal) => {
  if (window.Tesseract) return ok();
  const s = document.createElement('script'); s.src = `${TESS}tesseract.min.js`; s.onload = ok; s.onerror = () => { s.remove(); mal(new Error('lector')); }; document.head.append(s);
}).then(() => window.Tesseract.createWorker('spa', 1, { workerPath: `${TESS}worker.min.js`, corePath: TESS_CORE, langPath: TESS_LENGUA })).catch((e) => { lector = null; throw Object.assign(new Error('No se pudo comprobar que el informe sea tuyo. Revisá internet y elegí el archivo otra vez.'), { code: 'orden/tipo', causa: e }); }));
export async function leerHoja(url, alcanza = () => true) {
  const w = await abrirLector(), img = await cargarImagen(url);
  let mejor = { t: '', c: -1 };
  for (const g of [0, 90, 270, 180]) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), de = g % 180 !== 0; c.width = de ? img.naturalHeight : img.naturalWidth; c.height = de ? img.naturalWidth : img.naturalHeight;
    x.translate(c.width / 2, c.height / 2); x.rotate(g * Math.PI / 180); x.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    const { data } = await w.recognize(c);
    if (data.confidence > mejor.c) mejor = { t: data.text || '', c: data.confidence };
    if (alcanza(data.text || '') || data.confidence >= 70) break;
  }
  return mejor.t;
}
export const cerrarLector = () => { const l = lector; lector = null; l?.then((w) => w.terminate()).catch(() => {}); };

export const tamanoLegible = (b) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1).replace('.', ',')} MB`);

/* ---------- pdf.js a pedido ---------- */
let pdfjs = null;
export function cargarPdfJs() {
  if (pdfjs) return pdfjs;
  pdfjs = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = PDFJS + 'pdf.min.js';
    s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; res(window.pdfjsLib); };
    s.onerror = () => { pdfjs = null; rej(new Error('No se pudo cargar el visor de PDF')); };
    document.head.appendChild(s);
  });
  return pdfjs;
}

/* ---------- Bosquejo ---------- */
const W = 120, H = 160;
function pixelar(fuente, sw, sh) {
  // Reduce a 20×27 y vuelve a agrandar: queda la silueta, no el contenido.
  const chico = document.createElement('canvas');
  chico.width = 20; chico.height = 27;
  const c1 = chico.getContext('2d');
  c1.fillStyle = '#fff'; c1.fillRect(0, 0, 20, 27);
  const esc = Math.min(20 / sw, 27 / sh);
  c1.drawImage(fuente, 0, 0, sw, sh, (20 - sw * esc) / 2, (27 - sh * esc) / 2, sw * esc, sh * esc);
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const c2 = out.getContext('2d');
  c2.imageSmoothingEnabled = true;
  c2.imageSmoothingQuality = 'high';
  c2.filter = 'blur(2px)';
  c2.drawImage(chico, 0, 0, W, H);
  return out.toDataURL('image/jpeg', 0.7);
}

function cargarImagen(url) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
}

/** Devuelve un dataURL (~3–6 KB) o null si el formato no se puede dibujar. */
export async function generarBosquejo(archivo) {
  const tipo = tipoDe(archivo.type, archivo.name);
  const url = URL.createObjectURL(archivo);
  try {
    if (tipo === 'imagen') {
      const img = await cargarImagen(url);
      return pixelar(img, img.naturalWidth, img.naturalHeight);
    }
    if (tipo === 'pdf') {
      const lib = await cargarPdfJs();
      const doc = await lib.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) }).promise;
      const pag = await doc.getPage(1);
      const vp = pag.getViewport({ scale: 0.4 });
      const cv = document.createElement('canvas');
      cv.width = vp.width; cv.height = vp.height;
      await pag.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      doc.destroy();
      return pixelar(cv, cv.width, cv.height);
    }
    if (tipo === 'video') {
      const v = document.createElement('video');
      v.muted = true; v.preload = 'auto'; v.src = url;
      await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; setTimeout(rej, 4000); });
      v.currentTime = Math.min(1, v.duration / 2 || 0);
      await new Promise((res) => { v.onseeked = res; setTimeout(res, 1500); });
      return pixelar(v, v.videoWidth, v.videoHeight);
    }
    if (tipo === 'texto') {
      const txt = (await archivo.slice(0, 2000).text()).split('\n').slice(0, 30);
      const cv = document.createElement('canvas');
      cv.width = 300; cv.height = 400;
      const c = cv.getContext('2d');
      c.fillStyle = '#fff'; c.fillRect(0, 0, 300, 400);
      c.fillStyle = '#333'; c.font = '11px monospace';
      txt.forEach((l, i) => c.fillText(l.slice(0, 48), 10, 18 + i * 13));
      return pixelar(cv, 300, 400);
    }
  } catch (e) {
    console.warn('Sin bosquejo', e);
  } finally {
    URL.revokeObjectURL(url);
  }
  return null;
}

/* ---------- Visor ---------- */
/**
 * Muestra el blob dentro de `cont`. Devuelve una función de limpieza
 * que libera la memoria (se llama al cerrar la ventana).
 */
export async function mostrarEnVisor(blob, meta, cont) {
  const tipo = tipoDe(meta.mime, meta.nombre);
  const url = URL.createObjectURL(blob);
  const limpiar = () => { URL.revokeObjectURL(url); cont.replaceChildren(); };
  cont.replaceChildren();
  const add = (el) => (cont.appendChild(el), el);
  if (tipo === 'imagen') {
    const img = add(document.createElement('img'));
    img.src = url; img.alt = meta.titulo; img.className = 'visor-img';
  } else if (tipo === 'pdf') {
    try {
      const lib = await cargarPdfJs();
      const doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
      const ancho = Math.min(cont.clientWidth || 800, 1000);
      for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
        const pag = await doc.getPage(i);
        const base = pag.getViewport({ scale: 1 });
        const escala = (ancho / base.width) * (window.devicePixelRatio || 1);
        const vp = pag.getViewport({ scale: escala });
        const cv = add(document.createElement('canvas'));
        cv.className = 'visor-pagina';
        cv.width = vp.width; cv.height = vp.height;
        await pag.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      }
      if (doc.numPages > 30) add(Object.assign(document.createElement('p'), { className: 'visor-nota', textContent: `Se muestran 30 de ${doc.numPages} páginas. Descargalo para verlo completo.` }));
      doc.destroy();
    } catch {
      const f = add(document.createElement('iframe'));
      f.src = url; f.title = meta.titulo; f.className = 'visor-iframe';
    }
  } else if (tipo === 'video') {
    const v = add(document.createElement('video'));
    v.src = url; v.controls = true; v.className = 'visor-img';
  } else if (tipo === 'audio') {
    const a = add(document.createElement('audio'));
    a.src = url; a.controls = true;
  } else if (tipo === 'texto') {
    const pre = add(document.createElement('pre'));
    pre.className = 'visor-texto';
    pre.textContent = (await blob.slice(0, 200000).text());
  } else {
    add(Object.assign(document.createElement('p'), {
      className: 'visor-nota',
      textContent: `La vista previa no está disponible para archivos ${TIPOS[tipo].nombre}. Descargalo para abrirlo con la aplicación adecuada${tipo === 'dicom' ? ' (un visor DICOM)' : ''}.`,
    }));
  }
  return limpiar;
}

export function descargarBlob(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nombre || 'estudio';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
