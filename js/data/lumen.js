/* ============================================================
   Endoscopías informadas en LUMEN (23-12-2026).
   El informe queda SIEMPRE en LUMEN. Acá se guarda solo qué estudio fue, la fecha y cómo abrirlo:
   estudiosLumen/<pac>/<id>       { tipo, fecha, vence?, control?, muestras?, urgente?, tratamiento?, agregado, por }   (paciente y médico)
                                  control: { veda, vcc } = meses hasta el próximo control (0 = no hace falta)
                                  tratamiento: { veda, vcc } = [{ d: diagnóstico, t: [indicaciones] }] en texto, solo lo MÉDICO del informe firmado (24-12-2026).
                                  Viaja cifrado: se abre con la llave del QR y el DNI del paciente. Metria no le agrega ni le calcula nada.
   tratamientoMedico/<pac>/<id>/<veda|vcc>/<v>  { items, base, cuando, por, nombre }: cada cambio que hace un médico. No se pisan: vale el último.
   estudiosLumenLlave/<pac>/<id>  la llave del QR                          (la lee SOLO el paciente)
   Con el código se consulta en LUMEN únicamente el cabezal: qué estudios trae, el próximo control y hasta cuándo abre
   (nunca el informe, que viaja cifrado y además pide el DNI).
   ============================================================ */
import { CONFIG } from '../config.js';
import { backend, auditar } from './servicio.js';
import { enCuanto } from '../engine/calendario.js';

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
  const f = (await r.json()).fields || {}, est = Object.entries(f.est?.mapValue?.fields || {}).map(([inf, x]) => ({ ...x.mapValue.fields, inf }))
    // Si el mismo QR trae dos estudios iguales, el plazo y el tratamiento que valen son los del más nuevo (27-12-2026)
    .sort((a, b) => (a.f?.stringValue || '').localeCompare(b.f?.stringValue || '') || +(a.c?.integerValue || a.c?.doubleValue || 0) - +(b.c?.integerValue || b.c?.doubleValue || 0));
  const tipos = new Set([...est.map((x) => x.t?.stringValue), ...(f.espera?.arrayValue?.values || []).map((x) => x.stringValue)]);
  const n = (x) => +(x?.integerValue ?? x?.doubleValue ?? NaN), control = {};
  for (const x of est) { const t = { eda: 'veda', vcc: 'vcc' }[x.t?.stringValue], m = Math.round(n(x.m)); if (t && m >= 0 && m <= 240) control[t] = m; }
  const fechas = est.map((x) => x.f?.stringValue).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x || '')).sort();
  const cuando = Math.min(...est.map((x) => +(x.c?.integerValue || x.c?.doubleValue || Infinity)));
  const cifrado = est.map((x) => ({ inf: x.inf, parte: { eda: 'veda', vcc: 'vcc' }[x.t?.stringValue], r: x.r?.stringValue })).filter((x) => x.parte && x.r);
  return { cifrado, tipo: tipos.has('eda') && tipos.has('vcc') ? 'doble' : tipos.has('vcc') ? 'vcc' : tipos.has('eda') ? 'veda' : 'otro',
    dia: Number.isFinite(cuando) ? cuando : null, fecha: fechas[0] || null, muestras: est.some((x) => x.b?.booleanValue === true), urgente: est.some((x) => x.u?.booleanValue === true),
    control: Object.keys(control).length ? control : null, vence: Date.parse(f.vence?.timestampValue || '') || null };
}
/** El número tal como lo lee LUMEN (num() de su entrega.js): sin puntos, sin «DNI» adelante. Tienen que ser iguales para que abra. */
export function numDoc(d) {
  const t = String(d || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), n = t.replace(/^[A-Z]+/, '').replace(/[OQ]/g, '0').replace(/[IL]/g, '1').replace(/[A-Z]+$/, '');
  return /^\d{6,}$/.test(n) ? n.replace(/^0+/, '') : t;
}
const deB64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
/** Abre el tratamiento del informe con la llave del QR y el DNI (el mismo cifrado de LUMEN). null si no viene o el DNI no es el del informe. */
export async function abrirTratamiento(cifrado, e, dni) { return (await abrir(cifrado, e, dni)).tto; }
/** ¿El informe es de otra persona? El cifrado se abre solo con el DNI del informe: si con el de esta ficha no abre ninguno, es de otro (27-12-2026).
    Los informes viejos, sin nada cifrado, no se pueden comprobar: devuelve false. */
export async function esDeOtraPersona(cifrado, e, pac) {
  const dni = await dniDe(pac); if (!cifrado?.length || !dni) return false;
  const r = await abrir(cifrado, e, dni); return r.ajenos === cifrado.length;
}
async function abrir(cifrado, { id, llave }, dni) {
  if (!cifrado?.length || !llave || !dni) return { tto: null, ajenos: 0 };
  let ajenos = 0; const T = new TextEncoder(), doc = numDoc(dni);
  const base = await crypto.subtle.importKey('raw', T.encode(`${llave}|${doc}`), 'PBKDF2', false, ['deriveKey']);
  const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: T.encode(`LUMEN|${id}`), iterations: 210000 }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const out = {};
  for (const x of cifrado) {
    try {
      const [iv, c] = x.r.split('.');
      const l = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(iv), additionalData: T.encode(`${id}|${x.inf}|tto`) }, k, deB64(c))));
      out[x.parte] = JSON.stringify(l.slice(0, 30).map((g) => ({ d: String(g.d || '').slice(0, 300), t: g.t.slice(0, 20).map((t) => String(t).slice(0, 1000)) })));
    } catch (e) { if (e.name === 'OperationError') ajenos++; console.warn('LUMEN: no se pudo abrir el tratamiento', e.name); }
  }
  return { tto: Object.keys(out).length ? out : null, ajenos };
}
const dniDe = (pac) => B().leer(`pacientes/${pac}/perfil/dni`).catch(() => null);
const leer = (t) => { try { const l = JSON.parse(t); return Array.isArray(l) ? l.filter((g) => Array.isArray(g?.t)) : []; } catch { return []; } };
/** El tratamiento de cada estudio, del más nuevo al más viejo. Si un médico lo cambió, vale el último cambio y queda a la vista el original.
    [{ id, fecha, parte, original, items, base, cambio: { nombre, cuando }|null, cambios, viejo }] · viejo: LUMEN corrigió el informe después del cambio */
export const tratamientosDe = (lumen, medico = {}) => Object.entries(lumen || {}).flatMap(([id, x]) => Object.entries(x?.tratamiento || {}).map(([parte, base]) => {
  const cambios = Object.values(medico?.[id]?.[parte] || {}).sort((a, b) => b.cuando - a.cuando), u = cambios[0], original = leer(base);
  const cambiado = !!u && u.items !== base;
  return { id, fecha: x.fecha, parte, base, original, items: cambiado ? leer(u.items) : original, cambio: cambiado ? u : null, cambios, viejo: cambiado && u.base !== base };
})).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.parte.localeCompare(a.parte));
/** Guarda un cambio del médico (o la vuelta al original) con su nombre, la fecha y la hora del servidor. */
export async function cambiarTratamiento(pac, x, items, medico) {
  const d = medico.datos || medico;
  await B().escribir(`tratamientoMedico/${pac}/${x.id}/${x.parte}/${B().nuevaClave()}`, { items: items ? JSON.stringify(items) : x.base, base: x.base, cuando: B().TS, por: B().usuario().uid, nombre: `${d.nombre} ${d.apellido}`.slice(0, 120) });
  await auditar(pac, 'cambio-tratamiento');
}

export const sumarEstudio = async (pac, { id, llave }, { tipo, fecha, vence, control, muestras, urgente, cifrado }, por) => B().actualizar('', {
  [`estudiosLumen/${pac}/${id}`]: { tipo, fecha, agregado: B().TS, por, ...(await conTratamiento(cifrado, { id, llave }, pac)), ...(vence ? { vence } : {}), ...(urgente ? { urgente: true } : {}), ...(control ? { control } : {}), ...(muestras ? { muestras: true } : {}) },
  [`estudiosLumenLlave/${pac}/${id}`]: llave,
});
const conTratamiento = async (cifrado, e, pac) => { const t = cifrado?.length ? await abrirTratamiento(cifrado, e, await dniDe(pac)).catch(() => null) : null; return t ? { tratamiento: t } : {}; };
export const quitarEstudio = (pac, id) => B().actualizar('', { [`estudiosLumen/${pac}/${id}`]: null, [`estudiosLumenLlave/${pac}/${id}`]: null });

/** Si LUMEN sumó un informe o corrigió el próximo control, se actualiza acá. Una sola vez por visita, al abrir la lista del paciente. */
const mirados = new Set();
export async function ponerAlDia(pac, lumen, llaves = {}) {
  const ahora = B().ahora();
  for (const [id, x] of Object.entries(lumen || {})) {
    if (mirados.has(id) || (x.vence && x.vence < ahora)) continue;
    mirados.add(id);
    let c; try { c = await cabezal(id); } catch { continue; }
    if (!c) continue;
    // El tratamiento lo abre solo el teléfono del paciente (tiene la llave). Si LUMEN retiró el informe, acá también se saca.
    const tto = c.cifrado.length ? (await conTratamiento(llaves[id] ? c.cifrado : null, { id, llave: llaves[id] }, pac)).tratamiento || x.tratamiento || null : null;
    const igualT = JSON.stringify(orden(tto)) === JSON.stringify(orden(x.tratamiento));
    if (!igualT) await B().actualizar('', { [`estudiosLumen/${pac}/${id}/tratamiento`]: tto }).catch((e) => console.warn('LUMEN', e));
    // Si el informe corregido ya no trae plazo («lo define tu médico»), el que había quedado acá también se saca (27-12-2026)
    if ((!c.control && !c.urgente && !x.control && !x.urgente && !!c.muestras === !!x.muestras) || (JSON.stringify(orden(c.control)) === JSON.stringify(orden(x.control)) && !!c.muestras === !!x.muestras && !!c.urgente === !!x.urgente)) continue;
    const r = `estudiosLumen/${pac}/${id}`;
    await B().actualizar('', { [`${r}/control`]: c.control, [`${r}/muestras`]: c.muestras || null, [`${r}/urgente`]: c.urgente || null, ...(c.tipo !== 'otro' ? { [`${r}/tipo`]: c.tipo } : {}) }).catch((e) => console.warn('LUMEN', e));
  }
}
const orden = (c) => Object.entries(c || {}).sort();

/** Todas las endoscopías del paciente: las de LUMEN y los turnos realizados que todavía no tienen su informe. */
export function endoscopias(lumen, turnos) {
  const l = Object.entries(lumen || {}).filter(([, x]) => x?.tipo).map(([id, x]) => ({ ...x, id }));
  const libres = [...l];
  for (const t of Object.values(turnos || {}).filter((x) => x?.estado === 'realizado')) {
    const i = libres.findIndex((x) => x.fecha === t.fecha && (x.tipo === t.tipo || x.tipo === 'otro' || t.tipo === 'doble'));
    if (i < 0) { l.push({ tipo: t.tipo, fecha: t.fecha }); continue; }
    const [x] = libres.splice(i, 1);
    if (t.tipo === 'doble' && x.tipo === 'otro') x.tipo = 'doble'; // LUMEN no dijo cuál era: lo dice el turno
    if (t.tipo !== 'doble' || !['veda', 'vcc'].includes(x.tipo)) continue;
    // Turno doble con un informe por estudio: el otro también se hizo, tenga o no su QR sumado
    const otro = x.tipo === 'veda' ? 'vcc' : 'veda', k = libres.findIndex((y) => y.fecha === t.fecha && y.tipo === otro);
    if (k >= 0) libres.splice(k, 1); else l.push({ tipo: otro, fecha: t.fecha });
  }
  return l.sort((a, b) => b.fecha.localeCompare(a.fecha));
}
/** Una VEDA y una VCC hechas en el mismo turno son dos estudios. */
const partesDe = (x) => (x.tipo === 'doble' ? ['veda', 'vcc'] : [x.tipo]);
export const cuantasEndoscopias = (lista) => lista.reduce((n, x) => n + partesDe(x).length, 0);
export function cuentaPorTipo(lista) {
  const c = {}; for (const p of lista.flatMap(partesDe)) c[p] = (c[p] || 0) + 1;
  return Object.keys(TIPOS_LUMEN).filter((k) => c[k]).map((k) => [k, c[k]]);
}
/** El informe de LUMEN que corresponde a un turno realizado (mismo día y mismo estudio). */
export const informeDe = (lumen, t) => Object.entries(lumen || {}).map(([id, x]) => ({ ...x, id })).find((x) => x.fecha === t.fecha && (x.tipo === t.tipo || x.tipo === 'otro' || t.tipo === 'doble')) || null;
/** Cuando el informe no trae plazo (por ejemplo, en la colitis o el Crohn la fecha la define el médico). */
export const SIN_PLAZO = { paciente: 'La fecha de tu próximo control la define tu médico. Preguntásela en la consulta.', medico: 'El informe no trae un plazo de control: la fecha la define el médico.' };
/** «VEDA en 3 años · VCC en 5 años», o null si LUMEN no lo informó. */
export function textoControl(x) {
  if (!x?.control) return null;
  return Object.entries(x.control).sort().reverse().map(([t, m]) => (m > 0 ? `${TIPOS_LUMEN[t]} en ${enCuanto(m)}` : `${TIPOS_LUMEN[t]}: sin control programado`)).join(' · ');
}
