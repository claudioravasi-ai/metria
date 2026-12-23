/* Recetas de la preparación: numeración, emisión, entrega y seguimiento.
   contadorRecetas/<año>              último número usado (la base solo deja sumar de a uno)
   recetasPrep/<pac>/<id>             { n, num, anio, turno, estado: preparada|emitida|anulada, prep, extra, via, sello… }  no se borra ni se pisa
     via 'digital': la hace la app con la firma de Configuración; el médico después la transcribe a mano (transcripta)
     via 'osef':    la sube el médico desde el recetario de OSEF (externo + archivo)
   recetasPrepArchivos/<pac>/<id>     el PDF o la foto de OSEF; se borra sola 7 días después del turno (Apps Script) */
import { backend, auditar, aBase64, deBase64 } from './servicio.js';
import { sha256hex, sha256bytes } from '../core/cripto.js';
import * as R from '../engine/recetas.js';
import { ordenLiviana, tipoDe } from './archivos.js';

const B = () => backend();
const limpiar = (s, n = 120) => String(s ?? '').trim().replace(/\s+/g, ' ').slice(0, n);
const suceso = (pac, turno, que, por = 'consultorio') => ({ [`turnosEndo/${pac}/${turno}/historial/${B().nuevaClave()}`]: { cuando: B().TS, que, por } });
const permiso = (e) => /permission/i.test(`${e?.code} ${e?.message}`);

/** Prepara la receta con el número que sigue. Si otro médico tomó ese número un instante antes, prueba con el siguiente. */
export async function prepararReceta(pac, turno, t, config) {
  const anio = new Date(B().ahora()).getFullYear(), id = B().nuevaClave(), prep = R.prepDe(t, config), extra = t.prepExtra || null;
  for (let i = 0; ; i++) {
    const num = ((await B().leer(`contadorRecetas/${anio}`)) || 0) + 1;
    const r = { n: R.numeroReceta(anio, num), num, anio, turno, codigo: t.codigo, estado: 'preparada', prep, ...(extra ? { extra } : {}), via: R.usaRecetarioOSEF(t.datos?.cobertura) ? 'osef' : 'digital',
      paciente: limpiar(t.paciente?.n, 160), cobertura: limpiar(t.datos?.cobertura, 80), afiliado: limpiar(t.datos?.afiliado, 40), creado: B().TS, por: B().usuario()?.uid || '' };
    try { await B().actualizar('', { [`contadorRecetas/${anio}`]: num, [`recetasPrep/${pac}/${id}`]: r, ...suceso(pac, turno, `Receta ${r.n} preparada (${R.RP[prep].corto})`) }); return { id, r }; }
    catch (e) { if (i >= 4 || !permiso(e)) throw e; }
  }
}
/** Fija la preparación del turno (con lo que se le suma) y anota por qué. */
export async function cambiarPrep(pac, turno, t, { prep, extra = {}, porque = '', auto = false }) {
  const x = Object.keys(extra).length ? extra : null;
  const suma = [extra.bis && 'bisacodilo', extra.enema && 'enemas de solución fisiológica'].filter(Boolean).join(' y ');
  await B().actualizar('', { [`turnosEndo/${pac}/${turno}/prep`]: prep, [`turnosEndo/${pac}/${turno}/prepExtra`]: x, [`turnosEndo/${pac}/${turno}/docsAprobados`]: null,
    ...suceso(pac, turno, `Preparación ${auto ? 'elegida por la app' : 'elegida por el médico'}: ${R.RP[prep].corto}${suma ? ` + ${suma}` : ''}${porque ? `. Razón: ${limpiar(porque, 200)}` : ''}`) });
  return { ...t, prep, prepExtra: x, docsAprobados: null };
}

/** PDF chico: se guarda igual (el código de barras queda nítido). Foto o PDF pesado: se achica. */
export async function archivoLiviano(f) {
  if (tipoDe(f.type, f.name) === 'pdf' && f.size <= 1024 * 1024) return { blob: f, nombre: limpiar(f.name, 90) || 'receta.pdf', mime: 'application/pdf' };
  const o = await ordenLiviana(f, { tope: 600 * 1024, ancho: 1500, alto: 2200 });
  return { blob: o.blob, nombre: o.nombre, mime: 'image/jpeg', recortada: o.recortada };
}
/** Sello: ata número, paciente, medicamentos, médico y archivo. Si algo cambia, no coincide. */
const selloDe = (pac, r) => sha256hex(JSON.stringify([r.n, pac, r.turno, r.prep, r.extra?.bis || 0, r.extra?.enema || 0, r.via, r.externo || '', r.token || '', r.emitida, r.medico, r.matricula, r.archivo?.huella || '']));
const hoy = () => { const d = new Date(B().ahora()); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

async function guardarEmitida(pac, id, n, campos, que) {
  const base = `recetasPrep/${pac}/${id}`;
  await B().actualizar('', { ...Object.fromEntries(campos.map((k) => [`${base}/${k}`, n[k] ?? null])),
    [`${base}/estado`]: 'emitida', [`${base}/entregada`]: B().TS, [`${base}/entrego`]: B().usuario()?.uid || '', ...suceso(pac, n.turno, que) });
  await auditar(pac, 'entrego-receta').catch(() => {});
  return { ...n, estado: 'emitida' };
}
/** La app la emite con la firma del médico actuante, igual que las órdenes del prequirúrgico. */
export async function emitirDigital(pac, id, r, cfg) {
  const n = { ...r, via: 'digital', emitida: hoy(), medico: cfg.medico.nombre, matricula: cfg.medico.matricula };
  n.sello = await selloDe(pac, n);
  return guardarEmitida(pac, id, n, ['via', 'emitida', 'medico', 'matricula', 'sello'], `Receta ${r.n} emitida por la app con la firma de ${n.medico}`);
}
/** El médico ya la pasó a mano a su recetario. */
export const marcarTranscripta = (pac, id, r) => B().actualizar('', { [`recetasPrep/${pac}/${id}/transcripta`]: B().TS, ...suceso(pac, r.turno, `Receta ${r.n}: el médico ya la transcribió`) });

/** La de OSEF, que sube el médico. */
export async function entregarReceta(pac, id, r, { externo, token, emitida, archivo, medico, matricula }) {
  const datos = await archivo.blob.arrayBuffer();
  const n = { ...r, via: 'osef', externo: limpiar(externo, 40) || null, token: limpiar(token, 40) || null, emitida, medico, matricula,
    archivo: { nombre: archivo.nombre, mime: archivo.mime, tamano: archivo.blob.size, huella: await sha256bytes(datos) } };
  n.sello = await selloDe(pac, n);
  await B().escribir(`recetasPrepArchivos/${pac}/${id}/a`, aBase64(datos));
  return guardarEmitida(pac, id, n, ['via', 'externo', 'token', 'emitida', 'medico', 'matricula', 'archivo', 'sello'], `Receta ${r.n} de OSEF entregada en la app por ${medico}`);
}
export async function anularReceta(pac, id, r, motivo) {
  const base = `recetasPrep/${pac}/${id}`;
  await B().actualizar('', { [`${base}/estado`]: 'anulada', [`${base}/anulada`]: B().TS, [`${base}/motivo`]: limpiar(motivo, 200), ...suceso(pac, r.turno, `Receta ${r.n} anulada: ${limpiar(motivo, 200)}`) });
  if (r.archivo) await B().borrar(`recetasPrepArchivos/${pac}/${id}`).catch((e) => console.warn(e));
}
/** Trae el archivo y comprueba que sea EXACTAMENTE el que entregó el médico. */
export async function traerReceta(pac, id, r) {
  const b = await B().leer(`recetasPrepArchivos/${pac}/${id}/a`);
  if (typeof b !== 'string') throw Object.assign(new Error('no está'), { code: 'receta/no-esta' });
  const datos = deBase64(b);
  if (await sha256bytes(datos) !== r.archivo?.huella || await selloDe(pac, r) !== r.sello) throw Object.assign(new Error('alterada'), { code: 'receta/alterada' });
  await auditar(pac, B().usuario()?.paciente ? 'descargo-receta' : 'vio-receta').catch(() => {});
  return new Blob([datos], { type: r.archivo.mime });
}
export async function marcarPaciente(pac, id, r, que) {
  if (r[que]) return;
  await B().actualizar('', { [`recetasPrep/${pac}/${id}/${que}`]: B().TS, ...suceso(pac, r.turno, que === 'comprada' ? `El paciente avisó que ya compró la preparación (${r.n})` : `El paciente abrió la receta ${r.n}`, 'paciente') });
}
