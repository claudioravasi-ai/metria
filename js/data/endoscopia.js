/* ============================================================
   Turnos de endoscopia: lectura y escritura en la base.

   endoConfig                    médico actuante (con firma), lugar, preparación, vigencias
   agendaEndo/<fecha>            fecha abierta por el médico: { desde, hasta, minutos, cerrada? }
   ocupacionEndo/<fecha>/<hhmm>  id del turno que ocupa ese cupo (sin datos personales)
   turnosEndo/<pac>/<id>         el turno completo (solo el paciente y los médicos)
   estadoTurno/<código>          estado público del turno para el QR (sin nombre ni DNI)
   pacientes/<pac>/endo          formulario y prequirúrgico del paciente

   Reservar es una sola escritura «todo o nada»: si otro paciente tomó el
   mismo cupo un instante antes, la base la rechaza y no queda nada a medias.
   ============================================================ */

import { backend, auditar, aBase64, deBase64 } from './servicio.js';
import * as E from '../engine/endoscopia.js';
import { sha256hex } from '../core/cripto.js';

import { antecedentesDe, completitud, limpiarRespuestas, medidas, resumenRiesgo } from '../engine/riesgo.js';
import { OSTOMIAS } from '../engine/recetas.js';

const B = () => backend();
const limpiar = (s, n = 120) => String(s ?? '').trim().replace(/\s+/g, ' ').slice(0, n);

export const CONFIG_DEFECTO = {
  medico: { nombre: '', matricula: '', especialidad: 'Gastroenterología y endoscopia digestiva', firma: null },
  lugar: { nombre: 'Servicio de Endoscopia Digestiva', direccion: '' },
  preparacion: 'fosfodom', recetario: { osef: '' }, prepRsc: 'enema2', rscSedacion: false, extra: {}, validez: { ...E.VALIDEZ_DEFECTO }, minutos: 30,
};
export const configCompleta = (c) => ({ ...CONFIG_DEFECTO, ...(c || {}), medico: { ...CONFIG_DEFECTO.medico, ...(c?.medico || {}) }, lugar: { ...CONFIG_DEFECTO.lugar, ...(c?.lugar || {}) }, recetario: { ...CONFIG_DEFECTO.recetario, ...(c?.recetario || {}) }, validez: { ...E.VALIDEZ_DEFECTO, ...(c?.validez || {}) } });

/* ---------- Paciente ---------- */
/** perfil: hace falta con «datos» para recalcular el riesgo (edad y sexo) que ve el médico en su lista. */
export async function guardarEndoPaciente(uid, { datos, pre, tipo }, perfil = null) {
  const c = {};
  if (datos) {
    const d = limpiarDatos(datos);
    c[`pacientes/${uid}/endo/datos`] = d;
    if (perfil) {
      const q = { edad: edadDe(perfil.fechaNac), sexo: perfil.sexo };
      c[`indice/${uid}/n`] = `${perfil.apellido}, ${perfil.nombre}`;
      c[`indice/${uid}/re`] = resumenRiesgo(d, q);
      c[`indice/${uid}/completo`] = completitud(d, q).pct;
      // Un solo peso y una sola talla en toda la app
      if (d.peso) c[`pacientes/${uid}/clinica/antropo/peso`] = d.peso;
      if (d.talla) c[`pacientes/${uid}/clinica/antropo/talla`] = d.talla;
      if (d.peso && d.talla) c[`indice/${uid}/imc`] = Math.round((d.peso / (d.talla / 100) ** 2) * 10) / 10;
    }
  }
  if (pre) c[`pacientes/${uid}/endo/pre`] = limpiarPre(pre);
  if (tipo && E.ESTUDIOS[tipo]) c[`pacientes/${uid}/endo/tipo`] = tipo; // el estudio que eligió, para seguir donde quedó
  c[`pacientes/${uid}/endo/actualizado`] = B().TS;
  await B().actualizar('', c);
}

function limpiarDatos(d) {
  const previos = antecedentesDe(d), ant = Object.fromEntries(E.ANTECEDENTES.map(([k]) => [k, !!previos[k]]).filter(([, v]) => v)), m = medidas(d);
  const mot = E.motivosDe(d); // vacío si completó «Mis datos» sin pedir turno: se elige al pedirlo
  return {
    cobertura: limpiar(d.cobertura, 80), afiliado: limpiar(d.afiliado, 40), telefono: limpiar(d.telefono, 25),
    acompNombre: limpiar(d.acompNombre, 80), acompTel: limpiar(d.acompTel, 25),
    // «motivo» queda con el primero, para los equipos que todavía no tomaron la versión nueva
    ...(mot.length ? { motivo: mot[0], motivos: mot } : {}), motivoTexto: limpiar(d.motivoTexto, 300),
    derivante: limpiar(d.derivante, 80), peso: m.peso, talla: m.talla,
    alergias: limpiar(d.alergias, 200), medicacion: limpiar(d.medicacion, 300),
    antecedentes: ant, ...(d.resp ? limpiarRespuestas(d) : {}), ...(ant.ostomia ? { ostomia: OSTOMIAS[d.ostomia] ? d.ostomia : 'nose' } : {}),
  };
}
function limpiarPre(p) {
  const out = {};
  for (const r of E.REQUISITOS) {
    const x = p[r.id] || {};
    if (x.tiene !== true && x.tiene !== false) continue;
    out[r.id] = { tiene: x.tiene, fecha: x.tiene && /^\d{4}-\d{2}-\d{2}$/.test(x.fecha || '') ? x.fecha : null };
    if (r.id === 'ecg') out[r.id].informe = !!x.informe;
    if (r.id === 'anestesia') out[r.id].apto = x.apto !== false;
  }
  return out;
}

export async function registrarOrdenes(uid, ids) {
  await B().escribir(`pacientes/${uid}/endo/ordenes`, { items: ids, fecha: B().TS });
  await auditar(uid, 'orden-prequirurgico');
}

/** Reserva el turno: ocupa los cupos, crea el turno y su estado público en una sola escritura. */
/** Huella SHA-256 del consentimiento firmado: texto exacto + firma + aclaración + turno original. */
export function huellaConsentimiento(c, codigo, tipo) {
  return sha256hex(JSON.stringify({ v: c.version, texto: c.texto, firma: c.firma || '', aclaracion: c.aclaracion || '', ...(c.metodo ? { metodo: c.metodo } : {}), codigo, tipo, fecha: c.paraFecha, hora: c.paraHora }));
}
/** ¿El consentimiento guardado sigue igual al que se firmó? (y, en producción, coincide con el sello del servidor) */
export async function verificarConsentimiento(t) {
  const c = t?.consentimiento;
  if (!c?.huella || !c.texto) return { estado: 'sin-huella' };
  const calc = await huellaConsentimiento(c, t.codigo, t.tipo);
  if (calc !== c.huella) return { estado: 'alterado' };
  const sello = B().selloConsentimiento ? await B().selloConsentimiento(t.codigo).catch(() => null) : null;
  if (sello && sello.h !== c.huella) return { estado: 'alterado' };
  for (const f of Object.values(t.firmasCons || {})) if (f.huellaTexto !== c.huella || (await selloFirma(f)) !== f.sello) return { estado: 'alterado' };
  return { estado: 'integro', sello };
}
/** Sello de cada firma agregada: la ata al texto que ya había firmado el paciente en la app. */
const selloFirma = (f) => sha256hex(JSON.stringify([f.huellaTexto, f.nombre, f.matricula || '', f.dni || '', f.vinculo || '', f.via || '', f.verifico || '', f.firma || '', f.t]));
/** quien: 'medico' (con su cuenta) o 'presencial' (el paciente, de puño y letra, al llegar). Cada una se pone una sola vez. */
export async function firmarConsentimiento(pac, id, t, quien, datos) {
  const ruta = `turnosEndo/${pac}/${id}/firmasCons/${quien}`;
  if (await B().leer(ruta)) throw Object.assign(new Error('ya-firmado'), { code: 'cons/ya' });
  const texto = t.consentimiento?.texto || datos.texto;
  const f = { ...Object.fromEntries(Object.entries(datos).filter(([k, v]) => k !== 'texto' && v)), t: B().ahora(), por: B().usuario()?.uid || null,
    huellaTexto: t.consentimiento?.huella || await sha256hex(texto), ...(t.consentimiento?.texto ? {} : { texto }) };
  f.sello = await selloFirma(f);
  await B().actualizar('', {
    [ruta]: { ...f, fecha: B().TS },
    [`turnosEndo/${pac}/${id}/historial/${B().nuevaClave()}`]: { cuando: B().TS, que: quien === 'medico' ? `Consentimiento firmado por el médico (${f.nombre})` : `Consentimiento firmado de puño y letra ${f.via === 'papel' ? 'en papel' : 'en pantalla'}, con el DNI a la vista${f.vinculo ? ` (firmó ${f.nombre}, ${f.vinculo.toLowerCase()})` : ''}`, por: 'consultorio' },
  });
  return { ...t, firmasCons: { ...(t.firmasCons || {}), [quien]: { ...f, fecha: B().ahora() } } };
}
export const dniDe = (pac) => B().leer(`pacientes/${pac}/perfil/dni`).then((d) => String(d || '').replace(/\D/g, '')).catch(() => '');

const edadDe = (iso) => (iso ? Math.floor((Date.now() - new Date(`${iso}T12:00:00`)) / 31557600000) : null);
export async function reservar(uid, perfil, { tipo, fecha, libre, datos, pre, firma, metodoFirma, aclaracion, config, textoConsentimiento = [], reemplaza, enEspera }) {
  const id = B().nuevaClave();
  const codigo = E.nuevoCodigo();
  const ahora = B().TS;
  const consentimiento = {
    aceptado: true, version: 'endo-2026-10', fecha: ahora, firma, metodo: metodoFirma === 'teclado' ? 'teclado' : 'trazo', aclaracion: limpiar(aclaracion, 80),
    texto: textoConsentimiento.map(([a, b]) => `${a}: ${b}`).join('\n').slice(0, 12000), paraFecha: fecha, paraHora: libre.hora, algoritmo: 'SHA-256',
  };
  consentimiento.huella = await huellaConsentimiento(consentimiento, codigo, tipo);
  const c = {};
  for (const k of libre.cupos) c[`ocupacionEndo/${fecha}/${k}`] = id;
  c[`turnosEndo/${uid}/${id}`] = {
    codigo, tipo, fecha, hora: libre.hora, cupos: libre.cupos, estado: 'pedido', reprogramaciones: 0,
    // Si viene de la lista de espera para adelantar, el turno anterior se cancela recién cuando el médico confirma este
    ...(reemplaza?.id && E.turnoActivo(reemplaza.t) ? { reemplaza: reemplaza.id } : {}),
    paciente: { n: `${perfil.apellido}, ${perfil.nombre}`, d3: String(perfil.dni || '').slice(-3), ...(perfil.fechaNac ? { edad: edadDe(perfil.fechaNac) } : {}) },
    datos: limpiarDatos(datos), pre: limpiarPre(pre), alertas: E.alertasMedico({ ...datos, antecedentes: antecedentesDe(datos) }, { tipo, config, edad: edadDe(perfil.fechaNac) }),
    consentimiento,
    medico: limpiar(config?.medico?.nombre, 80) || null,
    creado: ahora, historial: { [B().nuevaClave()]: { cuando: ahora, que: 'Turno pedido: falta que el médico lo confirme', por: 'paciente' } },
  };
  c[`pacientes/${uid}/endo/tipo`] = null;
  c[`estadoTurno/${codigo}`] = { t: id, estado: 'pedido', tipo, fecha, hora: libre.hora, reprogramaciones: 0, actualizado: ahora };
  try { await B().actualizar('', c); }
  catch (e) { if (/permission|PERMISSION/i.test(`${e.code} ${e.message}`)) throw Object.assign(new Error('ocupado'), { code: 'endo/ocupado' }); throw e; }
  if (enEspera) await salirEspera(uid, enEspera).catch(() => {});
  await auditar(uid, 'turno-endoscopia');
  return { id, codigo, huella: consentimiento.huella, fechaFirma: Date.now() };
}

/** tardia (solo el paciente, con menos de 48 h): { medica: true, razon } o { medica: false } (traba el próximo pedido). */
export async function cancelarTurno(uid, id, t, por = 'paciente', motivo = '', tardia = null) {
  const c = {};
  const motivoTxt = limpiar(motivo, 200);
  if (tardia) c[`turnosEndo/${uid}/${id}/cancelacion`] = { medica: !!tardia.medica, ...(tardia.medica ? { razon: limpiar(tardia.razon, 200) } : {}) };
  // Un turno suspendido ya había soltado sus cupos: puede tenerlos otra persona
  if (t.estado !== 'suspendido') for (const k of t.cupos || []) c[`ocupacionEndo/${t.fecha}/${k}`] = null;
  // «cancelo» distingue el motivo de la cancelación de uno viejo de reprogramación
  if (por === 'consultorio') for (const b of [`turnosEndo/${uid}/${id}`, `estadoTurno/${t.codigo}`]) { c[`${b}/motivo`] = motivoTxt || null; c[`${b}/cancelo`] = 'consultorio'; }
  c[`turnosEndo/${uid}/${id}/estado`] = 'cancelado';
  c[`turnosEndo/${uid}/${id}/historial/${B().nuevaClave()}`] = { cuando: B().TS, que: por === 'paciente' ? `Cancelado por el paciente${tardia ? ` con menos de 48 h, ${tardia.medica ? `por razón médica: ${limpiar(tardia.razon, 200)}` : 'sin razón médica'}` : ''}` : por === 'paciente-adelanto' ? 'Reemplazado: el paciente tomó un lugar antes (lista de espera)' : `Cancelado por el consultorio${motivoTxt ? `: ${motivoTxt}` : ''}`, por: por === 'paciente-adelanto' ? 'paciente' : por };
  if (t.ordenMedica) c[`turnosEndo/${uid}/${id}/ordenMedica`] = null;
  c[`estadoTurno/${t.codigo}/estado`] = 'cancelado';
  c[`estadoTurno/${t.codigo}/actualizado`] = B().TS;
  if (t.ordenMedica) await B().borrar(`ordenMedicaArchivos/${uid}/${id}`).catch((e) => console.warn(e)); // la orden ya no hace falta
  await B().actualizar('', c);
  B().avisarEspera?.(); // el lugar se le ofrece al primero de la lista de espera
}

/** El médico levanta la traba (error, urgencia o razón justificada). */
export const destrabar = (pac, id) => B().actualizar('', {
  [`turnosEndo/${pac}/${id}/destrabado`]: B().TS,
  [`turnosEndo/${pac}/${id}/historial/${B().nuevaClave()}`]: { cuando: B().TS, que: 'El consultorio destrabó la cuenta: puede pedir otro turno', por: 'consultorio' },
});

/* ---------- Lista de espera ---------- */
/** Anota al paciente. Además se guarda una copia ANÓNIMA (esperaAnon) para que los pacientes vean su puesto sin ver a nadie. */
export async function anotarEspera(uid, { tipo, antesDe = null, turno = null }, previa = null) {
  const anon = B().nuevaClave();
  const c = {
    [`esperaEndo/${uid}`]: { tipo, antesDe, turno, creado: B().TS, anon },
    [`esperaAnon/${anon}`]: { tipo, creado: B().TS },
  };
  if (previa?.anon) c[`esperaAnon/${previa.anon}`] = null;
  await B().actualizar('', c);
  B().avisarEspera?.();
}
export async function salirEspera(uid, e) {
  await B().actualizar('', { [`esperaEndo/${uid}`]: null, ...(e?.anon ? { [`esperaAnon/${e.anon}`]: null } : {}) });
}
export async function rechazarOferta(uid, e) {
  await B().actualizar('', { [`esperaEndo/${uid}/oferta`]: null, [`esperaEndo/${uid}/ofrecidos/${e.oferta.fecha}_${e.oferta.hora}`]: B().TS });
  B().avisarEspera?.();
}
/** Calcula y guarda las ofertas nuevas (en producción lo hace el servidor; en la demo, el médico). */
export async function repartirOfertas({ esperas, agenda, ocupacion, ahora }) {
  const nuevas = E.nuevasOfertas(esperas, agenda, ocupacion, { ahora });
  const c = {};
  for (const n of nuevas) {
    c[`esperaEndo/${n.pac}/oferta`] = n.oferta;
    c[`esperaEndo/${n.pac}/ofrecidos/${n.oferta.fecha}_${n.oferta.hora}`] = ahora;
  }
  if (nuevas.length) await B().actualizar('', c);
  return nuevas;
}

/* ---------- Médico ---------- */
export const guardarConfig = (cfg) => B().escribir('endoConfig', cfg);

export async function abrirFecha(fecha, { desde, hasta, minutos }) {
  await B().escribir(`agendaEndo/${fecha}`, { desde: desde.replace(':', ''), hasta: hasta.replace(':', ''), minutos: +minutos || 30, abierta: B().TS });
}

export async function marcarEstado(pacUid, id, t, estado, que) {
  await B().actualizar('', {
    [`turnosEndo/${pacUid}/${id}/estado`]: estado,
    [`turnosEndo/${pacUid}/${id}/historial/${B().nuevaClave()}`]: { cuando: B().TS, que, por: 'consultorio' },
    [`estadoTurno/${t.codigo}/estado`]: estado,
    [`estadoTurno/${t.codigo}/actualizado`]: B().TS,
  });
}

/** El PACIENTE avisa que ya pasó por Admisión y Egresos: el recordatorio no aparece más. El médico lo ve como aviso, no como
    autorizado: eso lo marca solo Admisión, con el QR y su clave (servidor, autorizarAdmision_). */
export const marcarAutorizado = (pac, id, t) => B().actualizar('', {
  [`turnosEndo/${pac}/${id}/autorizado`]: B().TS, [`turnosEndo/${pac}/${id}/autorizadoPor`]: 'paciente',
  [`estadoTurno/${t.codigo}/autorizado`]: true, [`estadoTurno/${t.codigo}/actualizado`]: B().TS,
  [`turnosEndo/${pac}/${id}/historial/${B().nuevaClave()}`]: { cuando: B().TS, que: 'En condiciones: el paciente avisó que ya autorizó el estudio en Admisión y Egresos', por: 'paciente' },
});

/* ---------- Orden médica (VEDA, VCC o ambas) ----------
   La imagen liviana va aparte (ordenMedicaArchivos/<pac>/<turno>/<0-3>) y se trae solo al tocar «Ver»; en el turno queda
   el dato de que existe. Se borra al cancelar, si el paciente la quita, y sola 7 días después del turno (Apps Script). */
export async function subirOrden(pac, id, t, { blob, nombre, para }) {
  const usados = Object.keys((await B().leer(`turnosEndo/${pac}/${id}/ordenMedica`)) || {});
  const n = [...Array(E.MAX_ORDENES).keys()].find((k) => !usados.includes(`o${k}`));
  if (n === undefined) throw Object.assign(new Error(`Ya hay ${E.MAX_ORDENES} archivos`), { code: 'orden/tope' });
  const o = `o${n}`;
  await B().escribir(`ordenMedicaArchivos/${pac}/${id}/${o}`, aBase64(await blob.arrayBuffer()));
  await B().actualizar('', {
    [`turnosEndo/${pac}/${id}/ordenMedica/${o}`]: { nombre: limpiar(nombre, 90) || 'orden.jpg', tamano: blob.size, para: t.tipo === 'doble' ? para : t.tipo, subida: B().TS },
    [`turnosEndo/${pac}/${id}/historial/${B().nuevaClave()}`]: { cuando: B().TS, que: 'Orden médica subida', por: 'paciente' },
  });
}
export async function quitarOrden(pac, id, o) {
  await B().borrar(`turnosEndo/${pac}/${id}/ordenMedica/${o}`);
  await B().borrar(`ordenMedicaArchivos/${pac}/${id}/${o}`);
}
export async function traerOrden(pac, id, o) {
  const b = await B().leer(`ordenMedicaArchivos/${pac}/${id}/${o}`);
  if (typeof b !== 'string') throw new Error('La orden ya no está disponible');
  if (!B().usuario()?.paciente) await auditar(pac, 'vio-orden-medica');
  return new Blob([deBase64(b)], { type: 'image/jpeg' });
}

/** El recordatorio de 48 h se vuelve a mandar solo si la fecha nueva está a más de 48 h. */
const reiniciaRecordatorio = (nuevo, ahora) => E.inicioTurno(nuevo) - ahora > 48 * 3600000;

/** El médico corrige el motivo con la orden a la vista: manda sobre lo que marcó el paciente y cambia la prioridad. */
export async function motivoSegunOrden(pac, id, motivos) {
  const l = E.MOTIVOS.map(([k]) => k).filter((k) => motivos.includes(k));
  await B().actualizar('', {
    [`turnosEndo/${pac}/${id}/datos/motivos`]: l, [`turnosEndo/${pac}/${id}/datos/motivo`]: l[0], [`turnosEndo/${pac}/${id}/datos/motivoOrden`]: true,
    [`turnosEndo/${pac}/${id}/historial/${B().nuevaClave()}`]: { cuando: B().TS, que: `Motivo confirmado con la orden médica: ${E.textoMotivos({ motivos: l })}`, por: 'consultorio' },
  });
}
/** Suelta un horario que figura tomado pero no tiene turno. Vuelve a mirar antes de tocarlo. */
export async function liberarCupos(fecha, horas) {
  const ocup = (await B().leer(`ocupacionEndo/${fecha}`)) || {}, turnos = (await B().leer('turnosEndo')) || {}, sueltos = E.cuposSueltos(ocup, fecha, turnos).filter((k) => horas.includes(k));
  if (sueltos.length) await B().actualizar('', Object.fromEntries(sueltos.map((k) => [`ocupacionEndo/${fecha}/${k}`, null])));
  B().avisarEspera?.();
  return sueltos.length;
}

/** El médico valida el pedido: recién ahí el turno queda «Confirmado» (y se cancela el que venía a reemplazar). */
export async function confirmarTurno(pacUid, id, t, turnosDelPaciente = {}) {
  const base = `turnosEndo/${pacUid}/${id}`;
  await B().actualizar('', {
    [`${base}/estado`]: 'confirmado', [`${base}/reemplaza`]: null, [`${base}/hp`]: t.hp ? true : null,
    [`${base}/historial/${B().nuevaClave()}`]: { cuando: B().TS, que: 'Turno confirmado por el médico', por: 'consultorio' },
    [`estadoTurno/${t.codigo}/estado`]: 'confirmado', [`estadoTurno/${t.codigo}/actualizado`]: B().TS,
  });
  await soltarReemplazado(pacUid, t, turnosDelPaciente);
}
async function soltarReemplazado(pacUid, t, turnosDelPaciente) {
  const viejo = t.reemplaza && turnosDelPaciente?.[t.reemplaza];
  if (viejo && E.turnoActivo(viejo)) await cancelarTurno(pacUid, t.reemplaza, viejo, 'paciente-adelanto');
}

/**
 * El médico elige otro día u hora, también dentro del MISMO día. Queda confirmado (lo decidió él).
 * Vuelve a leer los cupos justo antes de escribir: si alguien tomó ese horario, no lo pisa.
 */
export async function cambiarTurno(pacUid, id, t, nuevo, { motivo = '', ahora, turnosDelPaciente = {} }) {
  const ocup = (await B().leer(`ocupacionEndo/${nuevo.fecha}`)) || {};
  if (nuevo.cupos.some((k) => ocup[k] && ocup[k] !== id)) throw Object.assign(new Error('ocupado'), { code: 'endo/ocupado' });
  const base = `turnosEndo/${pacUid}/${id}`;
  const motivoTxt = limpiar(motivo, 200);
  const veces = (t.reprogramaciones || 0) + 1;
  const c = {};
  if (t.estado !== 'suspendido') for (const k of t.cupos || []) c[`ocupacionEndo/${t.fecha}/${k}`] = null;
  for (const k of nuevo.cupos) c[`ocupacionEndo/${nuevo.fecha}/${k}`] = id;
  Object.assign(c, {
    [`${base}/estado`]: 'confirmado', [`${base}/fecha`]: nuevo.fecha, [`${base}/hora`]: nuevo.hora, [`${base}/cupos`]: nuevo.cupos,
    [`${base}/reprogramaciones`]: veces, [`${base}/motivo`]: motivoTxt || null, [`${base}/sinValidar`]: null, [`${base}/reemplaza`]: null, [`${base}/hp`]: t.hp ? true : null,
    [`${base}/docsAprobados`]: null, // tenían el horario anterior
    [`${base}/historial/${B().nuevaClave()}`]: { cuando: B().TS, que: `El consultorio cambió el turno: del ${E.fechaCorta(t.fecha)} ${E.hora(t.hora)} al ${E.fechaCorta(nuevo.fecha)} ${E.hora(nuevo.hora)}${motivoTxt ? ` (${motivoTxt})` : ''}`, por: 'consultorio' },
    [`estadoTurno/${t.codigo}`]: { t: id, estado: 'confirmado', tipo: t.tipo, fecha: nuevo.fecha, hora: nuevo.hora, reprogramaciones: veces, motivo: motivoTxt || null, autorizado: t.autorizado ? true : null, actualizado: B().TS },
  });
  if (reiniciaRecordatorio(nuevo, ahora)) c[`${base}/recordatorio`] = null;
  await B().actualizar('', c);
  await soltarReemplazado(pacUid, t, turnosDelPaciente);
  B().avisarEspera?.();
  return { ...t, estado: 'confirmado', fecha: nuevo.fecha, hora: nuevo.hora, cupos: nuevo.cupos, reprogramaciones: veces, motivo: motivoTxt || null, docsAprobados: null };
}

/**
 * Suspende un turno y lo reprograma solo para el próximo día con lugar.
 * Si no hay lugar, queda suspendido y se reprograma cuando el médico abra fechas nuevas.
 * Devuelve la nueva fecha y hora (o null).
 */
export async function suspenderYReprogramar(pacUid, id, t, { agenda, ocupacion, motivo, ahora }) {
  const c = {};
  const ocup = JSON.parse(JSON.stringify(ocupacion || {}));
  if (t.estado !== 'suspendido') for (const k of t.cupos || []) { c[`ocupacionEndo/${t.fecha}/${k}`] = null; if (ocup[t.fecha]) delete ocup[t.fecha][k]; }
  const nuevo = E.proximoLibre(agenda, ocup, t.tipo, { ahora, despuesDe: t.fecha });
  const base = `turnosEndo/${pacUid}/${id}`;
  const motivoTxt = limpiar(motivo, 200) || 'Suspendido por el consultorio';
  const falta = E.sinValidar(t); // un pedido que nadie confirmó sigue «por confirmar» aunque se mueva solo
  const estado = falta ? 'pedido' : 'confirmado';
  c[`${base}/historial/${B().nuevaClave()}`] = { cuando: B().TS, que: `Suspendido: ${motivoTxt}`, por: 'consultorio' };
  if (nuevo) {
    for (const k of nuevo.cupos) c[`ocupacionEndo/${nuevo.fecha}/${k}`] = id;
    Object.assign(c, {
      [`${base}/estado`]: estado, [`${base}/sinValidar`]: null, [`${base}/docsAprobados`]: null, [`${base}/fecha`]: nuevo.fecha, [`${base}/hora`]: nuevo.hora, [`${base}/cupos`]: nuevo.cupos,
      [`${base}/reprogramaciones`]: (t.reprogramaciones || 0) + 1, [`${base}/motivo`]: motivoTxt,
      [`${base}/historial/${B().nuevaClave()}`]: { cuando: B().TS, que: `Reprogramado automáticamente para el ${E.fechaCorta(nuevo.fecha)} a las ${E.hora(nuevo.hora)}`, por: 'sistema' },
      [`estadoTurno/${t.codigo}`]: { t: id, estado, tipo: t.tipo, fecha: nuevo.fecha, hora: nuevo.hora, reprogramaciones: (t.reprogramaciones || 0) + 1, motivo: motivoTxt, autorizado: t.autorizado ? true : null, actualizado: B().TS },
    });
    if (reiniciaRecordatorio(nuevo, ahora)) c[`${base}/recordatorio`] = null;
  } else {
    Object.assign(c, {
      [`${base}/estado`]: 'suspendido', [`${base}/motivo`]: motivoTxt, [`${base}/sinValidar`]: falta || null,
      [`estadoTurno/${t.codigo}`]: { t: id, estado: 'suspendido', tipo: t.tipo, fecha: t.fecha, hora: t.hora, reprogramaciones: t.reprogramaciones || 0, motivo: motivoTxt, autorizado: t.autorizado ? true : null, actualizado: B().TS },
    });
  }
  await B().actualizar('', c);
  if (nuevo) for (const k of nuevo.cupos) { ocupacion[nuevo.fecha] = ocupacion[nuevo.fecha] || {}; ocupacion[nuevo.fecha][k] = id; }
  B().avisarEspera?.();
  return nuevo;
}

/** Cierra una fecha: cada turno de ese día se suspende y se reprograma solo. */
export async function cerrarFecha(fecha, { agenda, ocupacion, turnos, ahora, motivo }) {
  await B().escribir(`agendaEndo/${fecha}/cerrada`, true);
  const ag = { ...agenda, [fecha]: { ...agenda[fecha], cerrada: true } };
  const movidos = [];
  for (const [pac, lista] of Object.entries(turnos || {})) {
    for (const [id, t] of Object.entries(lista || {})) {
      if (t.fecha !== fecha || !['pedido', 'confirmado', 'admitido'].includes(t.estado)) continue;
      const nuevo = await suspenderYReprogramar(pac, id, t, { agenda: ag, ocupacion, motivo: motivo || 'El consultorio cerró la agenda de ese día', ahora });
      movidos.push({ pac, id, t, nuevo });
    }
  }
  return movidos;
}

/** Al abrir fechas nuevas, los turnos suspendidos se reprograman solos (el más antiguo primero). */
export async function asignarSuspendidos({ agenda, ocupacion, turnos, ahora }) {
  const lista = Object.entries(turnos || {}).flatMap(([pac, l]) => Object.entries(l || {}).filter(([, t]) => t.estado === 'suspendido').map(([id, t]) => ({ pac, id, t })))
    .sort((a, b) => (a.t.creado || 0) - (b.t.creado || 0));
  const hechos = [];
  for (const x of lista) {
    if (!E.proximoLibre(agenda, ocupacion, x.t.tipo, { ahora, despuesDe: x.t.fecha })) continue;
    const nuevo = await suspenderYReprogramar(x.pac, x.id, x.t, { agenda, ocupacion, motivo: x.t.motivo, ahora });
    if (nuevo) hechos.push({ ...x, nuevo });
  }
  return hechos;
}

/** Informe del endoscopista con la categoría de riesgo y el próximo control (el turno pasa a «Realizado»). */
export async function guardarInforme(pacUid, id, t, informe) {
  const c = {
    [`turnosEndo/${pacUid}/${id}/informe`]: { ...informe, fecha: B().TS },
    [`turnosEndo/${pacUid}/${id}/historial/${B().nuevaClave()}`]: { cuando: B().TS, que: informe.histoCargada ? 'Informe actualizado con la anatomía patológica' : 'Estudio realizado: informe y próximo control cargados', por: 'consultorio' },
  };
  if (t.estado !== 'realizado') {
    c[`turnosEndo/${pacUid}/${id}/estado`] = 'realizado';
    c[`estadoTurno/${t.codigo}/estado`] = 'realizado';
    c[`estadoTurno/${t.codigo}/actualizado`] = B().TS;
  }
  await B().actualizar('', c);
  await auditar(pacUid, 'informe-endoscopia');
}

/* ---------- Estado público (QR) ---------- */
export async function leerEstadoPublico(codigo) {
  const c = E.normalizarCodigo(codigo);
  if (!E.codigoValido(c)) return null;
  try { return await B().leer(`estadoTurno/${c}`); } catch { return null; }
}

/** Admisión y Egresos: elegir la clave (médico) y autorizar con ella desde el QR (sin cuenta). */
export async function guardarClaveAdmision(clave) {
  await B().guardarClaveAdmision(clave);
  await B().actualizar('', { 'endoConfig/claveAdmision': B().TS }); // solo la fecha: la clave no se puede leer
}
export const autorizarAdmision = (codigo, clave, paso) => B().autorizarAdmision(codigo, clave, paso);

/* ---------- Bandeja de envíos: el médico revisa (PDF / Word), edita y aprueba antes de mandar ---------- */
export async function encolarEnvio(datos) {
  const { qr, ...resto } = datos;
  const u = B().usuario();
  return B().agregar('enviosEndo', { ...JSON.parse(JSON.stringify(resto)), estado: 'pendiente', creado: B().TS, por: u?.paciente ? 'paciente' : 'consultorio' });
}
/** Un envío de un turno que después se canceló, se hizo o cambió de horario ya no sirve: no se muestra ni se manda. */
export function envioViejo(e, turnos) {
  if (!turnos || !e.turno || !['turno', 'reprogramado'].includes(e.tipo)) return false;
  const t = turnos[e.pac]?.[e.turno];
  if (!t || ['cancelado', 'realizado'].includes(t.estado)) return true;
  return !!e.ticket && (e.ticket.hora !== E.hora(t.hora) || e.ticket.fecha !== E.fechaLarga(t.fecha));
}
/** Envíos todavía sin mandar de un turno (se cierran al cambiarlo o cancelarlo). */
export const enviosDeTurno = (envios, turno) => Object.entries(envios || {}).filter(([, e]) => e?.estado === 'pendiente' && e.turno === turno).map(([id]) => id);
/** Constancia de que el aviso salió (se ve en el turno); los textos completos quedan como la documentación vigente del paciente. */
export async function registrarAviso(pac, id, { que, tipo = null, secciones = null }) {
  const base = `turnosEndo/${pac}/${id}`;
  await B().actualizar('', {
    [`${base}/historial/${B().nuevaClave()}`]: { cuando: B().TS, que, por: 'consultorio' },
    ...(secciones ? { [`${base}/docsAprobados`]: { tipo, secciones, fecha: B().TS } } : {}),
  });
}
/** Pendientes sin repetidos: si el mismo paciente pidió dos veces lo mismo (mismo tipo y turno),
 *  queda el más nuevo y los anteriores van en «gemelos» (se cierran junto con él). 10-11-2026 */
export function pendientesUnicos(envios, turnos = null) {
  const grupos = new Map();
  Object.entries(envios || {}).filter(([, e]) => e?.estado === 'pendiente' && !envioViejo(e, turnos))
    .sort((a, b) => (b[1].creado || 0) - (a[1].creado || 0))
    .forEach(([id, e]) => {
      const k = [e.pac || id, e.tipo, e.turno || ''].join('|');
      if (grupos.has(k)) grupos.get(k).gemelos.push(id); else grupos.set(k, { id, e, gemelos: [] });
    });
  return [...grupos.values()];
}
export const cerrarGemelos = (ids) => ids.length ? B().actualizar('', Object.fromEntries(ids.flatMap((g) => [[`enviosEndo/${g}/estado`, 'descartado'], [`enviosEndo/${g}/cerrado`, B().TS]]))) : null;
export const guardarEdicionEnvio = (id, secciones) => B().actualizar('', { [`enviosEndo/${id}/secciones`]: secciones, [`enviosEndo/${id}/editado`]: B().TS });
export const descartarEnvio = (id) => B().actualizar('', { [`enviosEndo/${id}/estado`]: 'descartado', [`enviosEndo/${id}/cerrado`]: B().TS });
export async function marcarEnviado(id, envio) {
  const c = { [`enviosEndo/${id}/estado`]: 'enviado', [`enviosEndo/${id}/cerrado`]: B().TS };
  if (envio.pac && envio.turno && ['turno', 'reprogramado'].includes(envio.tipo)) {
    c[`turnosEndo/${envio.pac}/${envio.turno}/docsAprobados`] = { tipo: envio.tipo, secciones: envio.secciones, fecha: B().TS, ...(envio.editado ? { editado: true } : {}) };
    c[`turnosEndo/${envio.pac}/${envio.turno}/historial/${B().nuevaClave()}`] = { cuando: B().TS, que: 'Documentación revisada por el médico y enviada por correo', por: 'consultorio' };
  }
  await B().actualizar('', c);
}

/* ---------- Correos e IA (servidor de Apps Script; en la demo se muestran en pantalla) ---------- */
export async function enviarCorreo(datos) {
  if (B().modo === 'demo' || !B().correoEndo) {
    // En la demo hace de servidor: las órdenes enviadas pasan a «enviado» (en producción lo hace el Apps Script)
    if (datos.tipo === 'ordenes' && datos.envio && B().servidorMarcarEnvio) await B().servidorMarcarEnvio(datos.envio).catch(() => {});
    return { demo: true };
  }
  return B().correoEndo(datos);
}
export async function resumenIA(datos) {
  if (B().modo === 'demo' || !B().iaEndo) return null;
  try { return await B().iaEndo(datos); } catch (e) { console.warn('IA no disponible', e.code || e); return null; }
}
