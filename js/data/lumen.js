/* ============================================================
   Endoscopías informadas en LUMEN (23-12-2026).
   El informe queda SIEMPRE en LUMEN. Acá se guarda solo qué estudio fue, la fecha y cómo abrirlo:
   estudiosLumen/<pac>/<id>       { tipo, fecha, vence?, agregado, por }   (paciente y médico)
   estudiosLumenLlave/<pac>/<id>  la llave del QR                          (la lee SOLO el paciente)
   Con el código se consulta en LUMEN únicamente el cabezal: qué estudios trae y hasta cuándo abre
   (nunca el informe, que viaja cifrado y además pide el DNI).
   ============================================================ */
import { CONFIG } from '../config.js';
import { backend } from './servicio.js';

const B = () => backend();
export const TIPOS_LUMEN = { veda: 'VEDA', vcc: 'VCC', doble: 'VEDA + VCC', rsc: 'Rectosigmoidoscopía', otro: 'Otra endoscopía' };

/** Lee el QR o el enlace de LUMEN. Devuelve { id, llave } o null si no es de LUMEN. */
export function leerEnlace(texto) {
  let u; try { u = new URL(String(texto).trim()); } catch { return null; }
  const base = new URL(CONFIG.lumen.url);
  if (u.origin !== base.origin || u.pathname !== `${base.pathname}paciente.html`) return null;
  const p = new URLSearchParams(u.hash.slice(1)), id = p.get('i') || '', llave = p.get('k') || '';
  return /^[\w-]{22}$/.test(id) && /^[\w-]{43}$/.test(llave) ? { id, llave } : null;
}
export const enlaceLumen = (id, llave) => `${CONFIG.lumen.url}paciente.html#i=${id}&k=${llave}`;

/** Qué trae ese QR: { tipo, fecha, vence } · null si LUMEN dice que ya no está activo · tira error sin conexión. */
export async function cabezal(id) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${CONFIG.lumen.proyecto}/databases/(default)/documents/entregas/${id}?key=${CONFIG.lumen.clave}`, { cache: 'no-store', referrerPolicy: 'no-referrer' });
  if (r.status === 404 || r.status === 403) return null;
  if (!r.ok) throw new Error('red');
  const f = (await r.json()).fields || {}, est = Object.values(f.est?.mapValue?.fields || {}).map((x) => x.mapValue.fields);
  const tipos = new Set([...est.map((x) => x.t?.stringValue), ...(f.espera?.arrayValue?.values || []).map((x) => x.stringValue)]);
  const cuando = Math.min(...est.map((x) => +(x.c?.integerValue || x.c?.doubleValue || Infinity)));
  return { tipo: tipos.has('eda') && tipos.has('vcc') ? 'doble' : tipos.has('vcc') ? 'vcc' : tipos.has('eda') ? 'veda' : 'otro',
    dia: Number.isFinite(cuando) ? cuando : null, vence: Date.parse(f.vence?.timestampValue || '') || null };
}
export const sumarEstudio = (pac, { id, llave }, { tipo, fecha, vence }, por) => B().actualizar('', {
  [`estudiosLumen/${pac}/${id}`]: { tipo, fecha, agregado: B().TS, por, ...(vence ? { vence } : {}) },
  [`estudiosLumenLlave/${pac}/${id}`]: llave,
});
export const quitarEstudio = (pac, id) => B().actualizar('', { [`estudiosLumen/${pac}/${id}`]: null, [`estudiosLumenLlave/${pac}/${id}`]: null });

/** Todas las endoscopías del paciente: las de LUMEN y los turnos realizados que todavía no tienen su informe. */
export function endoscopias(lumen, turnos) {
  const l = Object.entries(lumen || {}).filter(([, x]) => x?.tipo).map(([id, x]) => ({ ...x, id }));
  const libres = [...l];
  for (const t of Object.values(turnos || {}).filter((x) => x?.estado === 'realizado')) {
    const i = libres.findIndex((x) => x.fecha === t.fecha && (x.tipo === t.tipo || x.tipo === 'otro' || t.tipo === 'doble'));
    if (i >= 0) libres.splice(i, 1); else l.push({ tipo: t.tipo, fecha: t.fecha });
  }
  return l.sort((a, b) => b.fecha.localeCompare(a.fecha));
}
export function cuentaPorTipo(lista) {
  const c = {}; for (const x of lista) c[x.tipo] = (c[x.tipo] || 0) + 1;
  return Object.keys(TIPOS_LUMEN).filter((k) => c[k]).map((k) => [k, c[k]]);
}
