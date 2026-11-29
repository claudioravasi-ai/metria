/* ============================================================
   Lectura informativa con IA — preparación y pedido (29-11-2026)
   Lo que sale del teléfono o la computadora va SIN datos que
   identifiquen al paciente:
   - Texto del informe: se quitan nombre, apellido, DNI, correo,
     fecha de nacimiento, número de historia, afiliado, teléfono,
     domicilio, nombre y matrícula del médico.
   - Fotos: se recorta solo la parte del tejido (rojiza); la franja
     negra con nombre, DNI y fecha que imprime el endoscopio queda
     afuera. Máximo 8 fotos chicas.
   Idea tomada de openmed (5,9k★, Apache-2.0: solo la idea, código propio).
   ============================================================ */

import { backend } from './servicio.js';
import { cargarPdfJs, tipoDe } from './archivos.js';
import { edad as calcEdad } from '../engine/anthro.js';

const B = () => backend();
export const MAX_FOTOS = 8;
const MAX_TEXTO = 15000;

/* ---------- Texto sin datos personales ---------- */
const VOC = { a: '[aáàä]', e: '[eéèë]', i: '[iíìï]', o: '[oóòö]', u: '[uúùü]', n: '[nñ]' };
const sinTilde = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const patronPalabra = (w) => sinTilde(w).toLowerCase().split('').map((c) => VOC[c] || c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('');

export function limpiarTexto(texto, perfil = {}) {
  let t = String(texto || '').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[correo]'); // primero el correo (lleva el nombre adentro)
  // 1) Nombre y apellido del paciente (cada palabra de 3 letras o más, con o sin tildes)
  const palabras = [...String(perfil.nombre || '').split(/\s+/), ...String(perfil.apellido || '').split(/\s+/)].filter((w) => w.length >= 3);
  for (const w of palabras) t = t.replace(new RegExp(`(^|[^\\p{L}])${patronPalabra(w)}(?=$|[^\\p{L}])`, 'giu'), '$1[paciente]');
  // 2) Su DNI, con o sin puntos
  const dni = String(perfil.dni || '').replace(/\D/g, '');
  if (dni.length >= 6) t = t.replace(new RegExp(dni.split('').join('[.\\s]?'), 'g'), '[DNI]');
  // 3) Su fecha de nacimiento en los formatos comunes
  if (/^\d{4}-\d{2}-\d{2}$/.test(perfil.fechaNac || '')) {
    const [a, m, d] = perfil.fechaNac.split('-');
    for (const f of [`${d}/${m}/${a}`, `${+d}/${+m}/${a}`, `${d}-${m}-${a}`, `${d}.${m}.${a}`, `${d}/${m}/${a.slice(2)}`, perfil.fechaNac]) t = t.split(f).join('[fecha de nacimiento]');
  }
  return limpiarGenerico(t).slice(0, MAX_TEXTO);
}
/** Lo que no depende del paciente: números de documento, correos, renglones con datos personales, médico y matrícula. */
export function limpiarGenerico(texto) {
  return String(texto || '')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[correo]')
    .replace(/(^|[^\d])\d{1,2}\.?\d{3}\.?\d{3}(?=[^\d]|$)/g, '$1[número]')
    .replace(/\b(paciente|nombre|apellidos?|dni|documento|d\.n\.i\.?|h\.?\s?c\.?|historia cl[ií]nica|n[°º.]?\s*de\s*historia|afiliado|n[°º.]?\s*de\s*afiliado|obra social|prepaga|cobertura|tel[eé]fono|celular|domicilio|direcci[oó]n|fecha de nacimiento|f\.?\s?nac\.?)\s*[:#]\s*[^\n]*/gi, '$1: [quitado]')
    .replace(/\bM\.?\s?[NP]\.?\s*[:#]?\s*\d+/gi, '[matrícula]')
    .replace(/\b([Dd]ra?\.?|[Dd]octora?)\s+[A-ZÁÉÍÓÚÑ][\p{L}.'-]*(\s+[A-ZÁÉÍÓÚÑ][\p{L}.'-]*){0,3}/gu, '[médico]');
}

/** Texto de un PDF (hasta 6 hojas). */
async function textoDePdf(blob) {
  const pdfjs = await cargarPdfJs();
  const doc = await pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise;
  let out = '';
  for (let p = 1; p <= Math.min(doc.numPages, 6); p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    out += tc.items.map((it) => it.str + (it.hasEOL ? '\n' : ' ')).join('') + '\n';
  }
  return out;
}

/* ---------- Fotos: solo el tejido ---------- */
function cargarImagen(blob) {
  return new Promise((res, rej) => { const u = URL.createObjectURL(blob); const i = new Image(); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = (e) => { URL.revokeObjectURL(u); rej(e); }; i.src = u; });
}
/** Recorta la zona rojiza (tejido) y deja afuera los bordes con texto. Devuelve JPEG en base64 (sin «data:»). */
export async function fotoSinDatos(blob) {
  const img = await cargarImagen(blob);
  const A = 200, esc = A / Math.max(img.width, img.height);
  const w = Math.max(1, Math.round(img.width * esc)), hh = Math.max(1, Math.round(img.height * esc));
  const c = document.createElement('canvas'); c.width = w; c.height = hh;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, hh);
  const px = x.getImageData(0, 0, w, hh).data;
  // Columnas y filas con bastante tejido (rojizo y saturado). El texto blanco o gris no cuenta.
  const col = new Array(w).fill(0), fil = new Array(hh).fill(0);
  for (let yy = 0; yy < hh; yy++) for (let xx = 0; xx < w; xx++) {
    const k = (yy * w + xx) * 4, r = px[k], g = px[k + 1], b = px[k + 2];
    if (r > 60 && r - b > 25 && r - g > 12) { col[xx]++; fil[yy]++; }
  }
  const rango = (v, n) => { const lim = Math.max(2, n * 0.08); let a = v.findIndex((z) => z >= lim), b2 = v.length - 1 - [...v].reverse().findIndex((z) => z >= lim); return a < 0 ? null : [a, b2]; };
  let rx = rango(col, hh), ry = rango(fil, w);
  // Si no se reconoce tejido, se usa el centro (70 %): los datos suelen ir en los bordes
  if (!rx || !ry || (rx[1] - rx[0]) * (ry[1] - ry[0]) < w * hh * 0.1) { rx = [w * 0.15, w * 0.85]; ry = [hh * 0.15, hh * 0.85]; }
  const sx = rx[0] / esc, sy = ry[0] / esc, sw = (rx[1] - rx[0] + 1) / esc, sh = (ry[1] - ry[0] + 1) / esc;
  const L = 768, e2 = Math.min(1, L / Math.max(sw, sh));
  const o = document.createElement('canvas'); o.width = Math.round(sw * e2); o.height = Math.round(sh * e2);
  o.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, o.width, o.height);
  return o.toDataURL('image/jpeg', 0.72).split(',')[1];
}

/**
 * Arma el paquete para el servidor.
 * archivos: [{ id, meta, blob }] (el informe en PDF o texto y las fotos del mismo estudio).
 */
export async function prepararPaquete({ perfil, archivos, ahora = Date.now() }) {
  let texto = '';
  const fotos = [];
  const usados = [];
  for (const a of archivos) {
    const tipo = tipoDe(a.meta.mime, a.meta.nombre);
    try {
      if (tipo === 'pdf') { texto += `\n${await textoDePdf(a.blob)}`; usados.push(a.id); }
      else if (tipo === 'texto') { texto += `\n${await a.blob.text()}`; usados.push(a.id); }
      else if (tipo === 'imagen' && fotos.length < MAX_FOTOS) { fotos.push(await fotoSinDatos(a.blob)); usados.push(a.id); }
    } catch (e) { console.warn('No se pudo preparar', a.meta?.nombre, e); }
  }
  const limpio = limpiarTexto(texto, perfil);
  return {
    texto: limpio, fotos, estudios: usados,
    edad: perfil.fechaNac ? calcEdad(perfil.fechaNac, new Date(ahora)) : null,
    sexo: perfil.sexo === 'M' ? 'masculino' : perfil.sexo === 'F' ? 'femenino' : null,
  };
}

/** Qué estudios sirven para la lectura: el informe (PDF o texto) y las fotos cargadas el mismo día. */
export function archivosDelEstudio(estudios, idInforme) {
  const base = estudios[idInforme];
  if (!base) return [];
  const dia = 86400000;
  return Object.entries(estudios).filter(([id, m]) => id === idInforme || (tipoDe(m.mime, m.nombre) === 'imagen' && Math.abs((m.subidoEn || 0) - (base.subidoEn || 0)) < dia))
    .map(([id, meta]) => ({ id, meta }));
}
/** Informe endoscópico: PDF o texto que no sea de laboratorio, cardiología ni indicaciones. */
export const esInforme = (m) => ['pdf', 'texto'].includes(tipoDe(m.mime, m.nombre)) && !['laboratorio', 'cardiologia', 'receta'].includes(m.categoria);

/** Manda el paquete al servidor. consiente = el paciente la pide ahora con su consentimiento. */
export async function pedirLectura(pac, idInforme, paquete, { consiente = false } = {}) {
  if (B().modo === 'demo') return B().servidorLecturaIA(pac, idInforme, { consiente });
  if (!B().lecturaIA) throw Object.assign(new Error('sin servidor'), { code: 'ia/sin-servidor' });
  return B().lecturaIA({ pac, estudio: idInforme, consiente, ...paquete });
}

/* ---------- Autorización previa (casilla del turno) ---------- */
export async function guardarPermiso(uid, si, version) {
  await B().escribir(`lecturaIAPermiso/${uid}`, si ? { si: true, fecha: B().TS, version } : null);
}
export async function leerPermiso(uid) {
  try { return (await B().leer(`lecturaIAPermiso/${uid}`))?.si === true; } catch { return false; }
}

/**
 * Lo llama la app del médico cuando termina de subir: si el paciente lo autorizó antes, prepara el paquete
 * SIN datos personales y lo manda al servidor. El médico no ve ni recibe nada.
 */
export async function lecturaTrasSubida(pac, lote) {
  try {
    if (!lote.length || !(await leerPermiso(pac))) return;
    const informe = lote.find((a) => esInforme(a.meta));
    if (!informe) return;
    const perfil = (await B().leer(`pacientes/${pac}/perfil`)) || {};
    const archivos = [informe, ...lote.filter((a) => a !== informe && tipoDe(a.meta.mime, a.meta.nombre) === 'imagen')];
    const paquete = await prepararPaquete({ perfil, archivos, ahora: B().ahora() });
    await pedirLectura(pac, informe.id, paquete);
  } catch (e) { console.warn('Lectura con IA no armada', e.code || e); }
}
