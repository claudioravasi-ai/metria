/* ============================================================
   Turnos de endoscopia digestiva — pantallas
   Paciente: 1 Datos → 2 Estudio indicado, orden y prequirúrgico (o órdenes firmadas si falta
   algo) → 3 Turno (fechas abiertas por el médico) → 4 Consentimiento
   y preparación con firma → ticket tipo pase de embarque con QR.
   Médico: turnos por día, agenda, admisión con QR y configuración.
   El turno nace «Por confirmar»: lo confirma el médico (23-12-2026).
   Estado público: quien tiene el código o el QR ve si el turno está
   por confirmar, confirmado, suspendido o reprogramado (sin nombre ni DNI).
   ============================================================ */

import { h, montar } from '../core/dom.js';
import { icono } from '../core/iconos.js';
import { heroe, tarjeta, chip, aviso, toast, modal, confirmar, fecha, fechaHora, vacio, estiloSeccion, hoyISO, cargando } from '../core/ui.js';
import { campo, segmentado, fichas } from '../ui/campos.js';
import { CONFIG } from '../config.js';
import * as E from '../engine/endoscopia.js';
import { edad as calcEdad } from '../engine/anthro.js';
import { backend } from '../data/servicio.js';
import * as D from '../data/endoscopia.js';
import { qrSVG, qrPNG, puedeEscanear, lectorQR, leerQRImagen } from '../ui/qr.js';
import { panelFirma } from '../ui/firma.js';
import { logo } from './shell.js';
import * as V from '../engine/vigilancia.js';
import { tarjetaControlesPaciente } from './seguimiento.js';
import { sumar } from './lumen.js';
import { decidirPlazo } from './sin-plazo.js';
import { informeDe, textoControl, SIN_PLAZO } from '../data/lumen.js';
import { ordenLiviana, mostrarEnVisor, tamanoLegible } from '../data/archivos.js';
import { cajaPrep, definirPrep, dejarReceta, misRecetas, recetaDelTurno, recetasPendientes, seccionesReceta, seccionOrden, tabRecetas, tarjetaReceta } from './recetas.js';
import { recetaDe, tieneColon } from '../engine/recetas.js';
import { completitud, evaluarRiesgo } from '../engine/riesgo.js';
import { riesgoCon } from '../data/textos.js';
import { cuestionario, luz, panelRiesgo, prellenar } from './riesgo.js';

const B = () => backend();
/** Qué hacer con el ticket según cómo está el turno (autorizado = ya no hace falta volver a Admisión a autorizar). */
const PIE_TICKET = {
  pedido: 'Todavía no está confirmado', confirmado: 'Mostralo en Admisión y Egresos para autorizar', reprogramado: 'Mostralo en Admisión y Egresos para autorizar',
  condiciones: 'Mostralo al llegar el día del estudio', admitido: 'Ya estás ingresado/a', realizado: 'Estudio realizado', suspendido: 'Este horario ya no vale', cancelado: 'Este turno ya no vale',
};
const urlTurno = (codigo) => `${location.origin}${location.pathname}?turno=${encodeURIComponent(codigo)}`;
const descargar = (nombre, texto, tipo) => { const a = h('a', { href: URL.createObjectURL(new Blob([texto], { type: tipo })), download: nombre }); document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };

/* ======================= TICKET (pase de embarque) ======================= */

export function ticket(t, { config, paciente, chico = false } = {}) {
  const e = E.ESTUDIOS[t.tipo];
  const est = E.estadoVisible(t);
  const info = E.ESTADOS[est];
  const cfg = D.configCompleta(config);
  const dato = (k, v, clase = '') => h(`div.tk-dato${clase}`, h('small', k), h('strong', v));
  const dt = new Date(`${t.fecha}T12:00:00`);
  const fechaTk = `${dt.toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '')} ${dt.getDate()} ${dt.toLocaleDateString('es-AR', { month: 'short' }).replace('.', '')}`.toUpperCase();
  return h(`article.ticket${chico ? '.ticket--chico' : ''}.ticket--${est}`, { style: { '--c1': e.c1, '--c2': e.c2 }, 'aria-label': `Ticket del turno ${t.codigo}` },
    h('div.tk-cuerpo',
      h('header.tk-cab', h('span.tk-marca', icono('endoscopio', { tam: 18 }), `${CONFIG.app} · Endoscopia`), h('span.tk-pase', t.estado === 'pedido' ? 'PEDIDO DE TURNO' : 'PASE DE INGRESO')),
      h('div.tk-ruta',
        h('div', h('small', 'Desde'), h('strong.tk-sigla', 'ADM'), h('span', 'Admisión')),
        h('div.tk-vuelo', h('span.tk-linea'), icono('endoscopio', { tam: 22 }), h('span.tk-linea')),
        h('div', h('small', 'Hacia'), h('strong.tk-sigla', e.corto.replace(' + ', '+')), h('span', 'Sala de endoscopia'))),
      h('div.tk-grilla',
        dato('Paciente', paciente || t.paciente?.n || '—', '.tk-dato--ancho'),
        dato('Estudio', e.nombre.replace(' (turno doble)', ''), '.tk-dato--ancho'),
        dato('Fecha', fechaTk),
        dato('Hora', E.hora(t.hora)),
        dato('Llegar', E.hora(E.presentarse(t.hora))),
        dato('Turno', e.simple ? 'Simple' : 'Doble')),
      h('div.tk-lugar', icono('inicio', { tam: 14 }), `${cfg.lugar.nombre}${cfg.lugar.direccion ? ' · ' + cfg.lugar.direccion : ''}`)),
    h('div.tk-corte', { 'aria-hidden': 'true' }),
    h('div.tk-talon',
      qrSVG(urlTurno(t.codigo), { tam: chico ? 96 : 132 }),
      h('strong.tk-codigo.num', t.codigo),
      h(`span.tk-estado.tk-estado--${info.tono}`, info.nombre),
      est === 'condiciones' ? h('span.tk-autorizado', h('i', icono('ok', { tam: 20 })), 'Autorizado') : null,
      h('small', PIE_TICKET[est] || PIE_TICKET.confirmado)));
}

/* ======================= DOCUMENTOS ======================= */

function bloqueDocs(docs, ia) {
  return h('div.endo-docs',
    tarjeta('Tu estudio en pocas palabras', { icono: 'info', seccion: 'endoscopia' }, h('ul.lista-check', ...docs.resumen.map((t) => h('li', icono('ok', { tam: 15 }), t)))),
    ia ? tarjeta('Explicado para vos', { icono: 'chispa', seccion: 'endoscopia', extra: chip('Generado con IA', 'info', 'chispa') },
      h('p', ia.resumen), ia.claves?.length ? h('ul.lista-check', ...ia.claves.map((t) => h('li', icono('ok', { tam: 15 }), t))) : null,
      h('p.ayuda', 'Texto de apoyo generado por IA a partir de tus respuestas, sin tu nombre ni DNI. Ante cualquier diferencia, vale lo que indique tu médico.')) : null,
    tarjeta('Preparación paso a paso', { icono: 'calendario', seccion: 'endoscopia' },
      h('ol.linea-tiempo', ...docs.pasos.map((p) => h('li', h('strong', p.cuando), h('ul', ...p.que.map((q) => h('li', q))))))),
    tarjeta('Recomendaciones médicas', { icono: 'escudo', seccion: 'endoscopia' },
      h('div.recos', ...docs.recomendaciones.map((r) => h(`div.reco.reco--${r.tono}`, h('strong', r.titulo), h('p', r.texto)))),
      h('details.fuentes', h('summary', 'Guías en las que se basa'), h('ul', ...docs.fuentes.map((f) => h('li', f))))));
}

/** Huella y sello del consentimiento, con botón para verificar que no se alteró. */
function selloConsentimiento(t) {
  const c = t.consentimiento;
  if (!c?.huella) return null;
  const res = h('span.sello-res');
  const btn = h('button.btn.btn--suave', { type: 'button', onclick: async () => {
    btn.disabled = true; res.replaceChildren(h('span', 'Verificando…'));
    const r = await D.verificarConsentimiento(t);
    res.replaceChildren(r.estado === 'integro' ? chip(r.sello ? 'Íntegro: coincide con el sello del servidor' : 'Íntegro: no fue modificado', 'ok', 'okCirculo') : chip('ALTERADO: el texto o la firma no coinciden con la huella', 'peligro', 'alerta'));
    btn.disabled = false;
  } }, icono('huella', { tam: 15 }), 'Verificar integridad');
  return h('div.sello',
    h('div.sello-cab', icono('escudo', { tam: 18 }), h('strong', 'Firmado electrónicamente con huella digital')),
    h('dl',
      h('div', h('dt', 'Fecha y hora (servidor)'), h('dd', fechaHora(c.fecha))),
      h('div', h('dt', 'Firmó'), h('dd', `${c.aclaracion || '—'}${c.metodo ? ` · ${c.metodo === 'teclado' ? 'firma escrita con el teclado' : 'firma manuscrita (dedo, lápiz o mouse)'}` : ''}`)),
      h('div', h('dt', `Huella ${c.algoritmo || 'SHA-256'}`), h('dd.num.sello-hash', c.huella))),
    h('div.botones', btn, res));
}

/** Las tres firmas, una debajo de la otra: quién, cuándo y cómo. `imagenes` = para la copia que se imprime. */
function firmasHTML(t, { imagenes = false } = {}) {
  const { paciente: p, medico: m, presencial: r } = E.firmasConsentimiento(t);
  const fila = (ok, titulo, detalle, img) => h(`li.firma-fila${ok ? '.firma-fila--ok' : ''}`, icono(ok ? 'okCirculo' : 'reloj', { tam: 20 }),
    h('div', h('strong', titulo), h('small', detalle), imagenes && img ? h('img.firma-img', { src: img, alt: `Firma: ${titulo}` }) : null));
  return h('ol.firmas-cons',
    fila(p, '1 · Paciente, en la app', p ? `${p.aclaracion || t.paciente?.n || ''} · ${fechaHora(p.fecha)}` : 'No lo firmó en la app', p?.firma),
    fila(m, '2 · Médico', m ? `${m.nombre} ${m.matricula || ''} · ${fechaHora(m.fecha)}` : 'Falta la firma del médico', m?.firma),
    fila(r, '3 · Puño y letra, el día del estudio', r ? `${r.nombre}${r.vinculo ? ` (${r.vinculo.toLowerCase()})` : ''} · DNI ${r.dni} verificado por ${r.verifico} · ${r.via === 'papel' ? 'firmó el ejemplar en papel' : 'firmó en pantalla'}${r.despues ? ' · después del estudio' : ''} · ${fechaHora(r.fecha)}` : 'Se firma al llegar, con el DNI', r?.firma));
}
const textoFirmado = (t, docs) => t.consentimiento?.texto || t.firmasCons?.presencial?.texto || t.firmasCons?.medico?.texto || docs.consentimiento.map(([a, b]) => `${a}: ${b}`).join('\n');
const parrafos = (txt) => h('div.consentimiento-texto', ...txt.split('\n').map((l) => { const i = l.indexOf(': '); return i > 0 && i < 70 ? h('section', h('h4', l.slice(0, i)), h('p', l.slice(i + 2))) : h('p', l); }));
/** Copia completa para ver, imprimir o guardar en PDF. */
function hojaConsentimiento(t, docs, { enBlanco = false, dni = '' } = {}) {
  const e = E.ESTUDIOS[t.tipo];
  return h('div.turno-impresion.hoja-cons', h('h2', 'Consentimiento informado'),
    h('p', h('strong', t.paciente?.n || 'Paciente'), dni ? ` · DNI ${dni}` : '', ` · ${e.nombre} · ${E.fechaLarga(t.fecha)} a las ${E.hora(t.hora)} h · ${t.codigo}`),
    parrafos(textoFirmado(t, docs)),
    t.consentimiento?.paraFecha && t.consentimiento.paraFecha !== t.fecha ? h('p', h('strong', `El paciente lo firmó en la app para el ${E.fechaLarga(t.consentimiento.paraFecha)}. El turno pasó al ${E.fechaLarga(t.fecha)}.`)) : null,
    h('h3', 'Firmas'), firmasHTML(t, { imagenes: true }),
    enBlanco ? h('div.firma-papel', h('p', 'Leí este consentimiento, recibí las explicaciones y lo firmo ante quien verificó mi DNI.'), ...['Firma', 'Aclaración y DNI', 'Fecha y hora · Firma y aclaración de quien verificó'].map((x) => h('p.firma-renglon', x))) : null,
    t.consentimiento?.huella ? h('p.orden-legal', `Huella SHA-256 del texto firmado: ${t.consentimiento.huella}`) : null);
}
function verConsentimiento(t, docs, dni = '') {
  modal({ titulo: 'Consentimiento informado', ancho: 760, cuerpo: h('div', hojaConsentimiento(t, docs, { dni }), selloConsentimiento(t)),
    acciones: [h('button.btn.btn--primario', { type: 'button', onclick: () => imprimir(hojaConsentimiento(t, docs, { dni }), `consentimiento-${t.codigo}`) }, icono('imprimir', { tam: 16 }), 'Imprimir o PDF')] });
}
function textoConsentimiento(docs) {
  return h('div.consentimiento-texto', ...docs.consentimiento.map(([t, p]) => h('section', h('h4', t), h('p', p))));
}

/** Correo del turno: en producción lo manda el servidor; en la demo se muestra. */
/** Arma las secciones de texto que recibe el paciente (correo, PDF y Word). */
function seccionesDe({ docs, ordenes, t }) {
  const secciones = [];
  if (docs) {
    secciones.push(['Tu estudio', docs.resumen]);
    docs.pasos.forEach((p) => secciones.push([`Preparación · ${p.cuando}`, p.que]));
    secciones.push(['Recomendaciones', docs.recomendaciones.map((r) => `${r.titulo}: ${r.texto}`)]);
    secciones.push(['Consentimiento informado (firmado en la app)', [...docs.consentimiento.map(([a, b]) => `${a}: ${b}`), ...(t?.consentimiento?.huella ? [`Huella digital SHA-256 del consentimiento firmado: ${t.consentimiento.huella}`] : [])]]);
  }
  // 10-11: un solo «Rp/» arriba de cada orden, no uno por renglón
  if (ordenes) ordenes.forEach((o) => secciones.push([`Orden: ${o.titulo}`, ['Rp/', ...o.rp, `Diagnóstico: ${o.dx}`]]));
  return secciones;
}
/** Las órdenes de un envío, leídas de sus secciones (respeta lo que editó el médico). */
function ordenesDeEnvio(e) {
  return unRp(e.secciones).filter(([t]) => /^Orden: /.test(t)).map(([t, l], i) => ({
    id: `o${i}`, titulo: t.replace(/^Orden: /, ''),
    rp: (l || []).filter((x) => x !== 'Rp/' && !/^Diagn[oó]stico:/.test(x)),
    dx: ((l || []).find((x) => /^Diagn[oó]stico:/.test(x)) || '').replace(/^Diagn[oó]stico:\s*/, ''),
  })).filter((o) => o.rp.length);
}
const DIAS_ORDENES = 30; // las órdenes enviadas quedan 30 días en la app y se borran solas (10-11-2026)
/** Envíos viejos (antes del 10-11) traían «Rp/» en cada renglón: se ordenan con uno solo arriba. */
function unRp(secciones) {
  return (secciones || []).map(([tit, l]) => {
    const lineas = l || [];
    if (!lineas.some((x) => /^Rp\/ \S/.test(x))) return [tit, lineas];
    return [tit, ['Rp/', ...lineas.map((x) => String(x).replace(/^Rp\/ /, ''))]];
  });
}

/** Avisos cortos: van sin pase ni QR (no hay un turno confirmado para presentar). */
const AVISOS_CORTOS = ['pedido', 'cancelado', 'suspendido'];
const SIN_PASE = [...AVISOS_CORTOS, 'consentimiento', 'receta'];
function seccionesAviso(tipo, t, porPaciente = false) {
  const cual = `${E.ESTUDIOS[t.tipo].nombre}: ${E.fechaLarga(t.fecha)} a las ${E.hora(t.hora)} h (código ${t.codigo}).`;
  const motivo = t.motivo ? [`Motivo: ${t.motivo}`] : [];
  if (tipo === 'pedido') return [[t.reprogramaciones ? 'Tu pedido de turno cambió de horario' : 'Recibimos tu pedido de turno', [cual, ...(t.reprogramaciones ? motivo : []), 'Te guardamos el horario, pero TODAVÍA NO está confirmado.', ...(t.faltaOrden ? ['Falta tu orden médica: subí la foto o el PDF desde Metria → Endoscopia → Mis turnos. Tu médico la necesita para confirmarlo.'] : [])]],
    ['Qué sigue', ['Tu médico lo revisa y te llega otro correo con la confirmación, la preparación y el ticket.', 'No empieces la preparación hasta recibir la confirmación.']]];
  if (tipo === 'cancelado') return [['Tu turno se canceló', [cual, ...(porPaciente ? ['Lo cancelaste vos desde la app.'] : motivo), `Ya no hace falta que hagas la preparación ni que te presentes ese día.${tieneColon(t.tipo) ? ' Si tenías la receta de la preparación, no la uses.' : ''}`]],
    ['Si necesitás otro turno', [t.cancelacion?.medica === false ? `Como cancelaste con menos de 48 h y sin razón médica, vas a poder pedir otro desde el ${E.fechaLarga(E.diaDestrabe(t))}. Revisá antes si tu valoración anestésica sigue vigente. Si fue una urgencia, comunicate con el consultorio.` : 'Entrá a Metria → Endoscopia → Solicitar otro turno. Tus datos ya están guardados.']]];
  return [['Tu turno se suspendió', [cual, ...motivo, 'No te presentes ese día ni hagas la preparación.']],
    ['Qué sigue', ['Por ahora no hay otro lugar libre. Apenas haya uno, te llega otro correo con el día y la hora nuevos.']]];
}

/** Con el turno confirmado: que no se olvide de pasar por Admisión y Egresos (si ya avisó que pasó, no se le repite). */
const conAutorizar = (secciones, tipo, t) => (['turno', 'reprogramado'].includes(tipo) && E.faltaAutorizar(t)
  ? [['No te olvides de autorizar el estudio', ['Si todavía no pasaste, acercate a Admisión y Egresos para autorizar tu estudio antes del día del turno.', 'Llevá tu DNI, la credencial de tu cobertura y la orden médica.', 'Si ya lo hiciste, marcá «Ya lo autoricé» en Metria → Endoscopia y no te lo recordamos más.']], ...secciones] : secciones);
/** El mismo recordatorio en la app (inicio y «Mis turnos»). */
export function avisoAutorizar(uid, id, t) {
  if (!E.faltaAutorizar(t)) return null;
  return h('div.recordatorio.recordatorio--autorizar', icono('escudo', { tam: 22 }), h('div', h('strong', 'No te olvides de autorizar tu estudio'),
    h('p', `Tu ${E.ESTUDIOS[t.tipo].corto} del ${E.fechaDia(t.fecha)} está confirmada. Si todavía no pasaste, acercate a Admisión y Egresos con tu DNI, la credencial y la orden médica.`),
    h('button.btn.btn--suave', { type: 'button', onclick: async (ev) => { const b = ev.currentTarget; b.disabled = true; try { await D.marcarAutorizado(uid, id, t); toast('¡Listo! Tu turno está en condiciones.', 'ok'); } catch (e) { console.error(e); toast('No se pudo guardar. Revisá la conexión.', 'error'); b.disabled = false; } } }, icono('ok', { tam: 16 }), 'Ya lo autoricé')));
}

/**
 * Prepara el correo al paciente. La confirmación (encolar) espera en Endoscopia → Envíos a que el médico
 * confirme el turno; todo lo demás (pedido recibido, cambios, cancelaciones, órdenes) sale en el momento.
 */
async function mandarCorreo({ tipo, uid, t, id, docs, ordenes, paciente, config, email, encolar = false, aprobadas = null, receta = null, callado = false }) {
  const base = aprobadas || seccionesDe({ docs, ordenes, t });
  const secciones = encolar ? base : conAutorizar(base, tipo, t);
  const conPase = t && !SIN_PASE.includes(tipo);
  const cfg = D.configCompleta(config);
  const datos = {
    tipo, pac: uid, turno: id || null, codigo: t?.codigo || null, secciones,
    ticket: conPase ? { estudio: E.ESTUDIOS[t.tipo].nombre, fecha: E.fechaLarga(t.fecha), hora: E.hora(t.hora), presentarse: E.hora(E.presentarse(t.hora)), lugar: `${cfg.lugar.nombre}${cfg.lugar.direccion ? ', ' + cfg.lugar.direccion : ''}`, estado: E.ESTADOS[E.estadoVisible(t)].nombre, url: urlTurno(t.codigo), paciente } : null,
    qr: conPase ? await qrPNG(urlTurno(t.codigo)).catch(() => null) : null,
    medico: ordenes ? { nombre: cfg.medico.nombre, matricula: cfg.medico.matricula } : null,
  };
  // 10-11-2026: las órdenes NO esperan la revisión del médico (el paciente ya las ve e imprime con la firma):
  // salen solas por correo, una receta por PDF, y quedan anotadas en Envíos → «Órdenes enviadas».
  if (encolar) {
    try { await D.encolarEnvio({ ...datos, paciente: paciente || null, email: email || null }); return { enCola: true }; }
    catch (e) { console.warn('No se pudo preparar la confirmación', e); return { error: true }; } // al confirmar se arma de nuevo
  }
  let envio = null;
  if (tipo === 'ordenes') {
    try { envio = await D.encolarEnvio({ ...datos, paciente: paciente || null, email: email || null, ...(receta ? { receta } : {}), auto: true }); }
    catch (e) { console.warn('No se pudo anotar el envío de las órdenes', e); }
  }
  const r = await D.enviarCorreo({ ...datos, ...(envio ? { envio } : {}) }).catch((e) => { console.warn(e); return { error: true }; });
  if (r?.demo) buzonDemo({ tipo, t: conPase ? t : null, codigo: t?.codigo, secciones, paciente, config, email });
  else if (callado) return r;
  else if (r?.error) toast('No se pudo enviar el correo ahora. Lo podés reenviar desde tu turno.', 'error', 6000);
  else toast(r?.cola ? 'El correo quedó en espera y te llega en unas horas. Todo está también en la app.' : 'Te lo mandamos a tu correo', 'ok');
  return r;
}

/* ======================= DOCUMENTO PARA REVISAR (PDF y Word) ======================= */
const TIT_ENVIO = { receta: 'Receta de la preparación lista', consentimiento: 'Copia del consentimiento firmado', pedido: 'Pedido de turno recibido', cancelado: 'Turno cancelado', suspendido: 'Turno suspendido', turno: 'Confirmación del turno, preparación y consentimiento', ordenes: 'Órdenes del prequirúrgico', reprogramado: 'Cambio de turno: preparación y consentimiento', recordatorio: 'Recordatorio 48 h antes', espera: 'Aviso de lugar libre (lista de espera)' };
const ICONO_SEC = (t) => (/^Tu estudio/.test(t) ? '🩺' : /^Preparación/.test(t) ? '🥤' : /^Recomendaciones/.test(t) ? '⭐' : /^Consentimiento/.test(t) ? '✍️' : /^Orden/.test(t) ? '📋' : '📌');

/** Hoja A4 prolija con lo que va a recibir el paciente (sirve para imprimir o guardar en PDF). */
function hojaEnvio(envio, { t, config }) {
  const cfg = D.configCompleta(config);
  return h('div.doc-envio',
    h('header.doc-cab',
      h('div.doc-marca', h('img', { src: 'icons/logo-256.png', alt: '' }), h('div', h('strong', CONFIG.app.toUpperCase()), h('small', 'Endoscopia digestiva'))),
      h('div.doc-tit', h('h1', TIT_ENVIO[envio.tipo] || 'Documento para el paciente'), h('p', `${envio.paciente || 'Paciente'}${envio.codigo ? ` · Turno ${envio.codigo}` : ''}`)),
      h('div.doc-fecha', new Date(B().ahora()).toLocaleDateString('es-AR'))),
    envio.estado === 'pendiente' ? h('p.doc-borrador', 'BORRADOR PARA REVISIÓN DEL MÉDICO — todavía no se envió al paciente') : null,
    t ? ticket(t, { config, paciente: envio.paciente }) : null,
    ...unRp(envio.secciones).map(([tit, lineas], i) => h(`section.doc-sec.doc-sec--${i % 5}`,
      h('h2', h('span.doc-ico', ICONO_SEC(tit)), tit),
      h('ul', ...(lineas || []).map((x) => (x === 'Rp/' ? h('li.doc-rp', 'Rp/') : h('li', x)))))),
    h('footer.doc-pie', h('span', `${cfg.medico.nombre || 'Médico/a actuante'}${cfg.medico.matricula ? ' · ' + cfg.medico.matricula : ''}`), h('span', `${cfg.lugar.nombre}${cfg.lugar.direccion ? ' · ' + cfg.lugar.direccion : ''}`), h('span', 'Emergencias: 107')));
}

const escH = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** El mismo documento en Word (.doc): se abre y se edita en Microsoft Word, Pages o Google Docs. */
function wordEnvio(envio, { config }) {
  const cfg = D.configCompleta(config);
  const colores = ['#0891b2', '#ea580c', '#7c3aed', '#be185d', '#475569'];
  const tk = envio.ticket;
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${escH(TIT_ENVIO[envio.tipo])}</title>
<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#1f2937} h1{color:#be185d;font-size:18pt;margin:0} h2{font-size:13pt;margin:16pt 0 4pt;padding:4pt 8pt;color:#fff} li{margin:2pt 0} .cab{border-bottom:3pt solid #be185d;padding-bottom:6pt;margin-bottom:10pt} .tk{border:2pt dashed #be185d;padding:8pt;margin:8pt 0;background:#fdf2f8} .pie{margin-top:18pt;border-top:1pt solid #cbd5e1;padding-top:6pt;color:#64748b;font-size:9pt}</style></head><body>
<div class="cab"><b style="color:#4283aa;letter-spacing:2pt">${escH(CONFIG.app.toUpperCase())} · ENDOSCOPIA DIGESTIVA</b><h1>${escH(TIT_ENVIO[envio.tipo] || 'Documento para el paciente')}</h1><p>${escH(envio.paciente || 'Paciente')}${envio.codigo ? ' · Turno <b>' + escH(envio.codigo) + '</b>' : ''} · ${new Date(B().ahora()).toLocaleDateString('es-AR')}</p></div>
${tk ? `<div class="tk"><b>${escH(tk.estudio)}</b><br>Fecha: <b>${escH(tk.fecha)}</b> · Hora: <b>${escH(tk.hora)} h</b> · Llegar: <b>${escH(tk.presentarse)} h</b>, primero a Admisión y Egresos<br>Lugar: ${escH(tk.lugar)}<br>Código del turno: <b>${escH(envio.codigo)}</b></div>` : ''}
${unRp(envio.secciones).map(([tit, l], i) => `<h2 style="background:${colores[i % 5]}">${escH(tit)}</h2><ul>${(l || []).map((x) => (x === 'Rp/' ? '<li style="list-style:none;margin-left:-14pt;font:italic bold 15pt Georgia,serif;color:#be185d">Rp/</li>' : `<li>${escH(x)}</li>`)).join('')}</ul>`).join('\n')}
<p class="pie">${escH(cfg.medico.nombre || '')} ${escH(cfg.medico.matricula || '')} · ${escH(cfg.lugar.nombre)} ${escH(cfg.lugar.direccion || '')} · Emergencias: 107</p></body></html>`;
  descargar(`${(envio.paciente || 'paciente').replace(/[^\wáéíóúñ ,.-]/gi, '')} - ${TIT_ENVIO[envio.tipo] || 'documento'}.doc`, '\ufeff' + html, 'application/msword');
}

function buzonDemo({ tipo, t, codigo = t?.codigo, secciones, paciente, config, email }) {
  const asunto = { receta: 'Ya está tu receta de la preparación', consentimiento: `Tu consentimiento firmado, turno ${codigo}`, pedido: `Recibimos tu pedido de turno ${codigo} (falta confirmarlo)`, cancelado: `Tu turno ${codigo} se canceló`, suspendido: `Tu turno ${codigo} se suspendió`, turno: `Tu turno ${t?.codigo} está confirmado`, ordenes: 'Tus órdenes para el prequirúrgico', reprogramado: `Tu turno ${t?.codigo} cambió de día u hora`, recordatorio: `Recordatorio: tu estudio es el ${t ? E.fechaCorta(t.fecha) : ''} a las ${t ? E.hora(t.hora) : ''}`, espera: 'Se liberó un lugar para tu estudio' }[tipo] || 'Metria';
  const m = modal({
    titulo: 'Correo de prueba', ancho: 640, clase: 'modal--texto',
    cuerpo: h('div.correo-demo',
      aviso('info', 'En la demo no se envían correos: así le llega al paciente.'),
      h('div.correo-cab', h('span', h('strong', 'Para: '), email || 'paciente'), h('span', h('strong', 'Asunto: '), asunto)),
      t ? ticket(t, { config, paciente, chico: true }) : null,
      ...secciones.map(([ti, l]) => h('section', h('h4', ti), h('ul', ...l.map((x) => (x === 'Rp/' ? h('li.doc-rp', 'Rp/') : h('li', x))))))),
    acciones: [h('button.btn.btn--primario', { type: 'button', onclick: () => m.cerrar() }, 'Cerrar')],
  });
}

/* ======================= IMPRESIÓN ======================= */

export function imprimir(doc, nombre) {
  document.getElementById('informe-impresion')?.remove();
  doc.id = 'informe-impresion';
  document.body.appendChild(doc);
  document.documentElement.classList.add('imprimiendo');
  const titulo = document.title;
  document.title = nombre;
  const fin = () => { document.documentElement.classList.remove('imprimiendo'); doc.remove(); document.title = titulo; window.removeEventListener('afterprint', fin); };
  window.addEventListener('afterprint', fin);
  setTimeout(() => { try { window.print(); } catch { fin(); } }, 400); // deja que se dibuje el QR
}

function hojaOrdenes(ords, { perfil, datos, config }) {
  const cfg = D.configCompleta(config);
  const hoy = new Date(B().ahora()).toLocaleDateString('es-AR');
  const dni = String(perfil.dni || '').replace(/\D/g, '');
  return h('div.ordenes-impresion', ...ords.map((o, i) => {
    const id = E.idDeOrden(o);
    const info = E.RECETA_INFO[id] || { tipo: 'Orden médica', donde: '', color: '#be185d', tips: [] };
    const vale = cfg.validez?.[id];
    const dato = (k, v) => h('div', h('dt', k), h('dd', v || '—'));
    return h('section.orden-hoja.rx', { style: { '--rx': info.color } },
      h('div.rx-banda', h('span', 'RECETA DIGITAL'), h('span', `Orden ${i + 1} de ${ords.length} · ${hoy}`)),
      h('header.rx-cab',
        h('div.rx-lugar', h('strong', cfg.lugar.nombre), cfg.lugar.direccion ? h('small', cfg.lugar.direccion) : null, h('small', 'Endoscopia digestiva')),
        h('div.rx-medtop', h('strong', cfg.medico.nombre || 'Médico/a actuante'), h('small', [cfg.medico.especialidad, cfg.medico.matricula].filter(Boolean).join(' · ')))),
      h('div.rx-tipo', h('span.rx-chip', info.tipo), h('h2.rx-tit', o.titulo), info.donde ? h('small', `Dónde: ${info.donde}`) : null),
      h('dl.rx-pac',
        dato('Paciente', [perfil.apellido, perfil.nombre].filter(Boolean).join(', ')),
        dato('DNI', dni ? Number(dni).toLocaleString('es-AR') : ''),
        dato('Cobertura', datos.cobertura || 'Particular'),
        dato('N.º de afiliado', datos.afiliado),
        dato('Emitida', hoy),
        dato('Se pide para', 'Endoscopia digestiva bajo sedación')),
      h('div.rx-cuerpo',
        h('span.rx-sig', { 'aria-label': 'Receta' }, 'Rp/'),
        h('ol.rx-items', ...o.rp.map((x, k) => h('li', h('span.rx-n', String(k + 1).padStart(2, '0')), h('span.rx-txt', x), h('span.rx-check', { 'aria-hidden': 'true' }))))),
      o.dx ? h('p.rx-dx', h('strong', 'Diagnóstico / motivo'), o.dx) : null,
      h('div.rx-pie',
        info.tips.length ? h('aside.rx-tips', h('strong', 'Para tener en cuenta'), h('ul', ...info.tips.map((t) => h('li', t))),
          vale ? h('p', `El resultado sirve para tu endoscopia durante ${vale} días.`) : null) : h('span'),
        h('div.rx-firma', cfg.medico.firma ? h('img', { src: cfg.medico.firma, alt: 'Firma del médico' }) : h('span.rx-sin-firma'),
          h('strong', cfg.medico.nombre || 'Médico/a actuante'), h('small', [cfg.medico.especialidad, cfg.medico.matricula].filter(Boolean).join(' · ')), h('small.rx-autor', 'Firma autorizada · emitida con Metria'))),
      h('footer.rx-legal', h('span', `Orden generada por ${CONFIG.app} a pedido del paciente con la firma autorizada del médico actuante. Consultá con tu cobertura si acepta órdenes digitales; si no, pedí la orden en papel en el consultorio.`), h('span.rx-legal-n', `${i + 1}/${ords.length}`)));
  }));
}

function hojaTurno(t, { docs, paciente, config }) {
  return h('div.turno-impresion', ticket(t, { config, paciente }),
    h('section', h('h3', 'Preparación'), ...docs.pasos.map((p) => h('div', h('strong', p.cuando), h('ul', ...p.que.map((q) => h('li', q)))))),
    h('section', h('h3', 'Recomendaciones'), h('ul', ...docs.recomendaciones.map((r) => h('li', h('strong', `${r.titulo}: `), r.texto)))),
    h('section', h('h3', 'Consentimiento informado'), textoConsentimiento(docs),
      t.consentimiento?.firma || t.firmasCons ? firmasHTML(t, { imagenes: true }) : null,
      t.consentimiento?.huella ? h('p.orden-legal', `Huella SHA-256 del consentimiento firmado: ${t.consentimiento.huella}. Sirve para comprobar que el texto y la firma no se modificaron.`) : null));
}

/* ======================= PACIENTE ======================= */

const W = { uid: null }; // borrador del asistente (sobrevive a las actualizaciones en vivo)
/* Pedido sin terminar (24-12-2026): ctx.nuevo = todavía no tiene nada en la app (ni turnos, ni estudios, ni mensajes…). */
const instantanea = () => JSON.stringify([W.d, W.pre, W.tipo]);
/** Guarda lo que haya completado hasta ahora, aunque falten datos. Se llama al irse de la app: no hay relojes. */
export async function guardarBorradorEndo() {
  if (!W.nuevo || !W.d || !W.foto || !['datos', 'pre', 'turno', 'docs'].includes(W.paso)) return false;
  const foto = instantanea();
  if (foto === W.foto) return false;
  W.foto = foto;
  try { await D.guardarEndoPaciente(W.uid, { datos: W.d, pre: W.pre, tipo: W.tipo }, W.perfil); return true; } catch (e) { W.foto = ''; console.warn('Borrador', e); return false; }
}
export const olvidarBorradorEndo = () => { W.uid = null; W.d = W.pre = null; W.nuevo = false; };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') guardarBorradorEndo(); });
/** «a las 14:35 h», «mañana a las 00:20 h» o «el 23/1» (si espera estudios). */
export function plazoBorrador(pac) {
  const ahora = B().ahora(), l = E.limiteBorrador(pac), d = new Date(l), hh = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} h`;
  return { vencido: l <= ahora, largo: l - ahora > 2 * 86400000, texto: l - ahora > 2 * 86400000 ? `el ${E.fechaLarga(E.diaISO(l))}` : `${E.diaISO(l) === E.diaISO(ahora) ? '' : 'mañana '}a las ${hh}`.trim() };
}
const avisoBorrador = (ctx) => {
  if (!ctx.nuevo) return null;
  const p = plazoBorrador(ctx.pac);
  return aviso('info', h('span', h('strong', p.largo ? `Guardamos tus datos hasta ${p.texto}, porque estás esperando estudios. ` : `Guardamos lo que completes por ${E.HORAS_BORRADOR} horas. `),
    p.largo ? 'Si para entonces no pediste el turno, se borran y empezás de nuevo.' : 'Si te falta un dato, buscalo y volvé: seguís donde quedaste. Si no terminás el pedido, se borra y empezás de nuevo.'));
};
/** Al volver a la sección desde otra, el ticket recién sacado deja lugar a «Mis turnos». */
export function alEntrarEndo() { if (W.paso === 'ticket') W.paso = null; }

/**
 * Sección «Endoscopia» del paciente.
 * ctx: { uid, perfil, pac, turnos, config, agenda, ocupacion, render }
 */
/** Cancelar con menos de 48 h: se avisa qué pasa antes de hacerlo. Devuelve null (vuelve) o { medica, razon }. */
function preguntarTardia(t, cfg) {
  return new Promise((res) => {
    const st = { medica: null, razon: '' };
    const anest = t.pre?.anestesia?.fecha ? new Date(`${t.pre.anestesia.fecha}T12:00:00`).getTime() + (cfg.validez.anestesia || 90) * 86400000 : null;
    const desde = E.diaDestrabe(t);
    const vence = anest && anest < new Date(`${desde}T12:00:00`).getTime();
    const si = h('button.btn.btn--peligro', { type: 'button', disabled: true, onclick: () => m.cerrar({ medica: st.medica, razon: st.razon.trim() }) }, 'Cancelar turno');
    const razon = h('textarea', { id: 'tardia-razon', rows: 2, maxlength: 200, placeholder: 'Ej.: fiebre, internación, indicación de mi médico', oninput: () => { st.razon = razon.value; revisar(); } });
    const caja = h('div.campo', { style: { display: 'none' } }, h('label', { for: 'tardia-razon' }, 'Contanos la razón médica (la ve tu médico)'), razon);
    const falta = h('p.ayuda.confirmar-falta', { 'aria-live': 'polite' });
    const revisar = () => { const f = st.medica === null ? 'elegí una opción' : st.medica && st.razon.trim().length < 4 ? 'escribí la razón médica' : ''; si.disabled = !!f; falta.textContent = f ? `Para cancelar, ${f}.` : ''; };
    const op = (valor, tit, txt) => h('label.check.check--tardia', h('input', { type: 'radio', name: 'tardia', onchange: () => { st.medica = valor; caja.style.display = valor ? '' : 'none'; revisar(); } }), h('span', h('strong', tit), ` ${txt}`));
    const m = modal({ titulo: 'Faltan menos de 48 horas', ancho: 520, alCerrar: (v) => res(v || null),
      cuerpo: h('div', h('p', `Tu ${E.ESTUDIOS[t.tipo].corto} es el ${E.fechaLarga(t.fecha)} a las ${E.hora(t.hora)} h. Si lo cancelás ahora sin una razón médica:`),
        h('ul.lista-tardia', h('li', 'No vas a poder sacar otro turno hasta el ', h('strong', E.fechaLarga(desde)), ` (${E.DIAS_TRABA} días después de este turno).`),
          h('li', vence ? ['Tu valoración anestésica vence el ', h('strong', new Date(anest).toLocaleDateString('es-AR')), ': vas a tener que hacerla de nuevo.'] : 'Tu valoración anestésica puede vencer y tendrías que hacerla de nuevo.')),
        op(false, 'Lo cancelo sin razón médica.', 'Entiendo que queda trabado hasta esa fecha.'), op(true, 'Es por una razón médica.', 'Puedo pedir otro turno cuando quiera.'), caja, falta),
      acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar(null) }, 'Volver'), si] });
    revisar();
  });
}

export function vistaEndoPaciente(ctx) {
  const { uid, perfil, pac } = ctx;
  if (W.uid !== uid) Object.assign(W, { uid, paso: null, d: null, pre: null, tipo: null, fecha: null, libre: null, ia: undefined, ultimo: null, ordenes: [], sinOrden: false, tengoOrden: false, foto: null });
  if (!W.d && E.ESTUDIOS[pac.endo?.tipo]) W.tipo = pac.endo.tipo;
  W.nuevo = !!ctx.nuevo; W.perfil = perfil;
  W.d ||= prellenar(perfil, pac);
  W.pre ||= JSON.parse(JSON.stringify(pac.endo?.pre || {}));
  if (W.foto === null) { W.foto = ''; queueMicrotask(() => { W.foto = instantanea(); }); }
  const cfg = D.configCompleta(ctx.config);
  const activos = Object.entries(ctx.turnos || {}).filter(([, t]) => E.turnoActivo(t)).sort((a, b) => a[1].fecha.localeCompare(b[1].fecha));
  const conInforme = Object.values(ctx.turnos || {}).some((t) => t.informe?.resultado);
  if (!W.paso) W.paso = activos.length || conInforme ? 'mis' : 'inicio';
  // Se suelta el foco del campo de texto: si no, la pantalla espera a que el usuario salga del campo (Safari / iPhone)
  const ir = (p) => { document.activeElement?.blur?.(); W.paso = p; ctx.render(); window.scrollTo(0, 0); };

  const traba = E.trabaHasta(ctx.turnos, hoyISO(B().ahora()));
  if (traba && !['mis', 'ticket'].includes(W.paso)) W.paso = 'mis';
  const cab0 = heroe('endoscopia', 'Turnos de endoscopia', 'Pedí tu turno de endoscopia alta, baja o ambas en 4 pasos, desde el teléfono, la tablet o la computadora.');
  const cab = ['docs', 'ticket'].includes(W.paso) ? cab0 : h('div.endo-cab', cab0, traba ? aviso('aviso', h('span', h('strong', `Vas a poder pedir otro turno desde el ${E.fechaLarga(traba)}. `), 'Cancelaste con menos de 48 h y sin razón médica. Si fue una urgencia o un error, avisale al consultorio desde «Mensajes»: ellos lo pueden destrabar.')) : bloqueEspera(ctx, ir, cfg));
  switch (W.paso) {
    case 'datos': return h('div.seccion', cab, pasosEndo(0), avisoBorrador(ctx), pasoDatos(ctx, ir));
    case 'pre': return h('div.seccion', cab, pasosEndo(1), avisoBorrador(ctx), pasoPre(ctx, ir, cfg));
    case 'ordenes': return h('div.seccion', cab, pasosEndo(1), pasoOrdenes(ctx, ir, cfg));
    case 'turno': return h('div.seccion', cab, pasosEndo(2), pasoTurno(ctx, ir, cfg));
    case 'docs': return h('div.seccion', cab, pasosEndo(3), pasoDocs(ctx, ir, cfg));
    case 'ticket': return h('div.seccion', pasoTicket(ctx, ir, cfg));
    case 'mis': if (activos.length || conInforme || traba) return h('div.seccion', cab, misTurnos(ctx, ir, cfg, activos));
    // fall through
    default: return h('div.seccion', cab, portadaEndo(ctx, ir, cfg, activos));
  }
}

/* ---------- Lista de espera (paciente) ---------- */
function bloqueEspera(ctx, ir, cfg) {
  const e = ctx.espera;
  if (!e) return null;
  const ahora = B().ahora();
  const o = e.oferta && e.oferta.vence > ahora ? e.oferta : null;
  const libre = o && E.horariosLibres(ctx.agenda?.[o.fecha], ctx.ocupacion?.[o.fecha], o.tipo, { ahora, fecha: o.fecha }).find((l) => l.hora === o.hora);
  if (o && libre) {
    const est = E.ESTUDIOS[o.tipo];
    return h('section.oferta', { style: { '--c1': est.c1, '--c2': est.c2 } },
      h('span.oferta-ico.latido', icono('campana', { tam: 26 })),
      h('div', h('small', 'LISTA DE ESPERA · SE LIBERÓ UN LUGAR'), h('h2', `${E.fechaLarga(o.fecha)} · ${E.hora(o.hora)} h`),
        h('p', `${est.nombre}. Te lo ofrecemos primero a vos hasta el ${fechaHora(o.vence)}.${e.turno && ctx.turnos?.[e.turno] && E.turnoActivo(ctx.turnos[e.turno]) ? ' Si lo tomás, conservás tu turno anterior hasta que tu médico confirme este.' : ''}`)),
      h('div.botones',
        h('button.btn.btn--vidrio.btn--grande', { type: 'button', onclick: () => {
          const ev = E.evaluarPrequirurgico(ctx.pac.endo?.pre, ahora, cfg.validez);
          Object.assign(W, { tipo: o.tipo, fecha: o.fecha, libre, enEspera: true, reemplaza: e.turno && ctx.turnos?.[e.turno] ? { id: e.turno, t: ctx.turnos[e.turno] } : null, ia: undefined });
          ir(ev.completo ? 'docs' : 'pre');
          if (!ev.completo) toast('Antes de tomar el lugar, actualizá tu prequirúrgico.', 'info', 5000);
        } }, icono('ok', { tam: 18 }), 'Tomar este lugar'),
        h('button.btn-link.oferta-no', { type: 'button', onclick: async () => { await D.rechazarOferta(ctx.uid, e); toast('Listo: seguís en la lista para el próximo lugar', 'ok'); } }, 'No me sirve')));
  }
  return h('div.espera-bloque', h('div.espera-estado', icono('reloj', { tam: 18 }),
    h('span', h('strong', 'Estás en la lista de espera '), `para ${E.ESTUDIOS[e.tipo]?.corto || 'tu estudio'}${e.antesDe ? `, para adelantar tu turno del ${E.fechaCorta(e.antesDe)}` : ''}. ${e.antesDe && e.antesDe <= E.primerDiaPaciente(ahora) ? `Tu turno ya está cerca: los lugares se ofrecen con ${E.DIAS_ANTICIPACION} días de anticipación.` : 'Si se libera un lugar te avisamos por correo y lo ves acá.'}`),
    h('button.btn-link', { type: 'button', onclick: async () => { await D.salirEspera(ctx.uid, e); toast('Saliste de la lista de espera', 'ok'); } }, 'Salir de la lista')),
    listaAnonima(ctx));
}

/** Lista de espera tal como la ve el paciente: sin nombres, solo el puesto y desde cuándo espera cada uno. */
function listaAnonima(ctx) {
  const e = ctx.espera;
  const lista = Object.entries(ctx.esperaAnon || {}).filter(([, x]) => x.tipo === e.tipo).sort((a, b) => (a[1].creado || 0) - (b[1].creado || 0));
  if (!lista.length) return null;
  const pos = lista.findIndex(([id]) => id === e.anon) + 1;
  return h('div.espera-anon',
    h('strong', pos ? `Estás en el puesto ${pos} de ${lista.length} para ${E.ESTUDIOS[e.tipo].corto}` : `Lista de espera de ${E.ESTUDIOS[e.tipo].corto}`),
    h('ol', ...lista.map(([id, x], i) => h(`li${id === e.anon ? '.yo' : ''}`, h('span.num', `${i + 1}`), h('span', id === e.anon ? 'Vos' : 'Paciente en espera'), h('small', `desde ${fecha(x.creado)}`)))),
    h('small.ayuda', 'Por privacidad no se muestran nombres. Cuando se libera un lugar, se le ofrece primero al puesto 1.'));
}

async function anotarme(ctx, datos) {
  try { await D.anotarEspera(ctx.uid, datos, ctx.espera); toast('Te anotamos en la lista de espera: si se libera un lugar, te avisamos por correo', 'ok', 6000); }
  catch (e) { console.error(e); toast('No se pudo anotar en la lista de espera', 'error'); }
}

function pasosEndo(actual) {
  const items = ['Tus datos', 'Orden y estudios', 'Turno', 'Consentimiento'];
  return h('ol.pasos-alta.pasos-endo', { style: estiloSeccion('endoscopia') }, ...items.map((t, i) => h(`li${i < actual ? '.hecho' : i === actual ? '.actual' : ''}`, h('span', i < actual ? icono('ok', { tam: 14 }) : String(i + 1)), h('em', t))));
}

function portadaEndo(ctx, ir, cfg, activos) {
  const ev = E.evaluarPrequirurgico(ctx.pac.endo?.pre, B().ahora(), cfg.validez);
  const hayFechas = E.fechasPaciente(ctx.agenda, { ahora: B().ahora() }).length;
  const empezado = ctx.nuevo && ctx.pac.endo?.actualizado, plazo = empezado ? plazoBorrador(ctx.pac) : null;
  const paso = (n, ic, t, d) => h('li.endo-paso', h('span.endo-paso-n', icono(ic, { tam: 20 })), h('div', h('strong', `${n}. ${t}`), h('p', d)));
  const ordenes = ctx.pac.endo?.ordenes;
  return h('div.endo-portada',
    plazo && !(ordenes && !ev.completo) ? aviso('aviso', h('span', h('strong', 'Tenés un pedido sin terminar. '), plazo.vencido ? 'Está por borrarse: seguilo ahora.' : `Guardamos lo que completaste hasta ${plazo.texto.replace(/^a /, '')}.`)) : null,
    ordenes && !ev.completo ? aviso('aviso', h('span', h('strong', 'Bienvenido/a de nuevo. '), `El ${fecha(ordenes.fecha)} te dimos las órdenes del prequirúrgico. Cuando tengas los resultados, cargá las fechas y elegí tu turno.${plazo ? ` Guardamos tus datos hasta ${plazo.texto.replace(/^a /, '')}.` : ''}`)) : null,
    h('section.endo-hero', { style: estiloSeccion('endoscopia') },
      h('div.endo-hero-txt',
        h('h2', 'Tu turno, sin filas ni llamados'),
        h('p', 'Te pedimos tus datos, revisamos tu orden y los estudios previos, elegís el día y, cuando tu médico lo confirma, te llega por correo el ticket con QR para presentar en Admisión.'),
        h('div.botones',
          h('button.btn.btn--primario.btn--grande.btn--brillo', { type: 'button', onclick: () => ir(empezado && !faltaSalud(ctx) ? 'pre' : 'datos') }, icono('calendario', { tam: 18 }), empezado ? 'Seguir con mi pedido' : 'Solicitar turno'),
          activos.length ? h('button.btn.btn--vidrio.btn--grande', { type: 'button', onclick: () => ir('mis') }, icono('ticket', { tam: 18 }), 'Mis turnos') : null)),
      h('div.endo-hero-ticket', { 'aria-hidden': 'true' }, h('div.mini-pase', h('span'), h('i'), h('b', 'MTR-····-····')))),
    h('ol.endo-pasos', paso(1, 'datos', 'Tus datos', 'Cobertura, acompañante, motivo y antecedentes.'),
      paso(2, 'matraz', 'Orden y estudios previos', 'La orden del estudio que te indicaron, el laboratorio, el ECG con lectura cardiológica y la valoración anestesiológica. Si te falta un estudio previo, te damos la orden firmada.'),
      paso(3, 'calendario', 'Turno', `Elegís el día y la hora, con al menos ${E.DIAS_ANTICIPACION} días de anticipación.`),
      paso(4, 'editar', 'Consentimiento', 'Lo leés y firmás con el dedo. Tu médico confirma el turno y te llegan la preparación y el ticket.')),
    hayFechas ? null : aviso('info', 'Por ahora no hay fechas abiertas. Podés adelantar los pasos 1 y 2: cuando el médico abra fechas, vas a poder elegir.'));
}

/* ---------- Paso 1: datos ---------- */
function pasoDatos(ctx, ir) {
  const d = W.d;
  const err = h('div.form-error', { role: 'alert' });
  const f = (etq, k, props = {}, extra = {}) => {
    const c = campo(etq, { ...props, name: k, value: d[k] ?? '' }, extra);
    c.querySelector('input,select').addEventListener('input', (e) => { d[k] = e.target.value; });
    c.querySelector('select')?.addEventListener('change', (e) => { d[k] = e.target.value; });
    return c;
  };
  const mot = Object.fromEntries(E.motivosDe(d).map((k) => [k, true]));
  const motivo = h('div.campo.campo--ancho', { role: 'group', 'aria-labelledby': 'endo-motivos' }, h('label', { id: 'endo-motivos' }, 'Motivo del estudio', h('span.req', ' *')),
    h('small.ayuda', 'Podés marcar más de uno. Si te hacés endoscopia alta y colonoscopia, marcá los de las dos.'),
    fichas(E.MOTIVOS, mot, (k, on) => { mot[k] = on; d.motivos = E.MOTIVOS.map(([m]) => m).filter((m) => mot[m]); d.motivo = d.motivos[0] || ''; }));
  const salud = cuestionario(d, { quien: quienDe(ctx.perfil), onCambio: () => revisar() });
  const btn = h('button.btn.btn--primario.btn--grande', { type: 'submit' }, 'Continuar', icono('flechaDer', { tam: 18 }));
  const form = h('form.endo-form', { novalidate: true },
    tarjeta('Cobertura y contacto', { icono: 'usuario', seccion: 'endoscopia' }, h('div.grid-form',
      f('Obra social, prepaga o programa', 'cobertura', { maxlength: 80, placeholder: 'Particular si no tenés', list: 'coberturas' }, { requerido: true, ayuda: 'Si no tenés obra social y estás en el padrón del hospital, poné PROMEFU.' }),
      h('datalist', { id: 'coberturas' }, ...['OSEF', 'PROMEFU', 'Plan SUMAR', 'Incluir Salud', 'PAMI', 'Particular'].map((v) => h('option', { value: v }))),
      f('N.º de afiliado', 'afiliado', { maxlength: 40 }),
      f('Tu teléfono', 'telefono', { type: 'tel', autocomplete: 'tel', maxlength: 25 }, { requerido: true }),
      f('Médico que te lo indicó', 'derivante', { maxlength: 80 }, { ayuda: 'Opcional' }))),
    tarjeta('Acompañante', { icono: 'usuarios', seccion: 'endoscopia' },
      aviso('info', 'Es obligatorio: después de la sedación no podés irte solo/a ni manejar.'),
      h('div.grid-form', f('Nombre y apellido', 'acompNombre', { maxlength: 80 }, { requerido: true }), f('Teléfono', 'acompTel', { type: 'tel', maxlength: 25 }, { requerido: true }))),
    tarjeta('Por qué te lo hacés', { icono: 'endoscopio', seccion: 'endoscopia' }, h('div.grid-form',
      motivo,
      h('div.campo.campo--ancho', h('label', { for: 'endo-mot' }, 'Contanos brevemente (opcional)'), h('textarea#endo-mot', { rows: 2, maxlength: 300, value: d.motivoTexto || '', oninput: (e) => { d.motivoTexto = e.target.value; } })))),
    tarjeta('Tu salud', { icono: 'corazon', seccion: 'endoscopia' },
      h('p.ayuda', 'Con esto el equipo prepara tu estudio y tu sedación. Respondé todo: si algo no lo sabés, elegí «No lo sé» y lo vemos juntos.'), salud.el),
    err, h('div.falta-boton', { 'aria-live': 'polite' }), h('div.botones.endo-nav', ctx.nuevo ? h('button.btn.btn--suave', { type: 'button', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; const cambio = instantanea() !== W.foto, ok = await guardarBorradorEndo(); if (cambio && !ok) { b.disabled = false; toast('No se pudo guardar. Revisá la conexión.', 'error'); return; } toast('Guardado. Volvé cuando tengas lo que falta.', 'ok', 5000); ir('inicio'); } }, 'Guardar y volver después') : h('button.btn.btn--suave', { type: 'button', onclick: () => ir('inicio') }, 'Volver'), btn));
  /** Lo que falta para seguir: [qué, adónde ir]. El botón queda apagado hasta que no falte nada. */
  const pendientes = () => {
    const a = (sel) => () => { const x = form.querySelector(sel); x?.scrollIntoView({ block: 'center', behavior: 'smooth' }); x?.focus({ preventScroll: true }); }, n = salud.faltan().length;
    return [
      !d.cobertura?.trim() ? ['tu obra social o prepaga', a('[name=cobertura]')] : null,
      String(d.telefono || '').replace(/\D/g, '').length < 8 ? ['tu teléfono', a('[name=telefono]')] : null,
      !d.acompNombre?.trim() ? ['el nombre de tu acompañante', a('[name=acompNombre]')] : null,
      String(d.acompTel || '').replace(/\D/g, '').length < 8 ? ['el teléfono de tu acompañante', a('[name=acompTel]')] : null,
      !E.motivosDe(d).length ? ['el motivo del estudio', a('.fichas .ficha')] : null,
      n ? [`${n} ${n === 1 ? 'respuesta' : 'respuestas'} de «Tu salud»`, () => salud.irAFalta()] : null,
    ].filter(Boolean);
  };
  function revisar() {
    const p = pendientes(), l = form.querySelector('.falta-boton');
    btn.disabled = !!p.length;
    l.replaceChildren(...(p.length ? [h('span', `Falta${/^\d/.test(p[0][0]) && !/^1 /.test(p[0][0]) ? 'n' : ''} ${p[0][0]}${p.length > 1 ? ` y ${p.length - 1} dato${p.length > 2 ? 's' : ''} más` : ''}.`), h('button.btn-link', { type: 'button', onclick: p[0][1] }, 'Completar')] : []));
  }
  form.addEventListener('input', revisar); form.addEventListener('change', revisar); form.addEventListener('click', () => setTimeout(revisar));
  revisar();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (pendientes().length) { revisar(); return; }
    btn.disabled = true;
    try { await D.guardarEndoPaciente(ctx.uid, { datos: d }, ctx.perfil); W.foto = instantanea(); ir('pre'); }
    catch (er) { console.error(er); err.textContent = 'No se pudo guardar. Intentá de nuevo.'; btn.disabled = false; }
  });
  return form;
}

/* ---------- Paso 2: prequirúrgico ---------- */
function pasoPre(ctx, ir, cfg) {
  const pre = W.pre;
  const sinSed = W.tipo === 'rsc' && !cfg.rscSedacion; // la rectoscopia sin sedación no necesita estudios previos
  const resumen = h('div.pre-resumen');
  const pintarResumen = () => {
    const ev = E.evaluarPrequirurgico(pre, B().ahora(), cfg.validez), sinResp = sinSed ? [] : ev.faltan.filter((i) => i.estado === 'sin-responder');
    const orden = W.tipo && (!faltaOrdenNueva().length || W.sinOrden), queda = [W.tipo ? null : 'elegir el estudio', orden ? null : 'la orden del estudio', ...sinResp.map((i) => i.nombre.toLowerCase())].filter(Boolean);
    const listo = sinSed || ev.completo;
    resumen.replaceChildren(!queda.length && listo
      ? h('div.pre-ok', h('span.pre-ok-ico.latido', icono('okCirculo', { tam: 30 })), h('div', h('strong', W.sinOrden && faltaOrdenNueva().length ? 'Ya podés elegir tu turno' : '¡Tenés todo!'), h('p', W.sinOrden && faltaOrdenNueva().length ? 'Acordate de subir la orden: tu médico la necesita para confirmarlo.' : 'Ya podés elegir tu turno.')),
        h('button.btn.btn--primario.btn--grande.btn--brillo', { type: 'button', onclick: guardarY('turno') }, 'Elegir turno', icono('flechaDer', { tam: 18 })))
      : h('div.pre-falta',
        h('strong', !W.tipo ? 'Elegí el estudio para seguir' : queda.length ? `Te queda: ${queda.join(', ')}` : `Te falta: ${ev.faltan.map((i) => i.nombre.toLowerCase()).join(', ')}`),
        queda.length ? null : h('ul', ...ev.faltan.map((i) => h('li', h('strong', i.nombre), ` — ${i.texto}`))),
        // 10-11: «Guardar y volver después» siempre que ya respondió los tres (antes, con el apto negado o la fecha a medias, no había cómo salir)
        !sinResp.length && !listo ? h('div.botones',
          ev.pedir.length ? h('button.btn.btn--primario', { type: 'button', onclick: guardarY('ordenes') }, icono('texto', { tam: 16 }), ev.pedir.length === 1 ? 'Generar la orden del estudio previo' : `Generar las órdenes de los ${ev.pedir.length} estudios previos`) : null,
          h('button.btn.btn--suave', { type: 'button', onclick: guardarY('inicio', W.ordenes?.length ? 'Guardamos tus respuestas. La orden del estudio la subís cuando vuelvas a pedir el turno.' : 'Guardamos tus respuestas. Volvé cuando tengas todo.') }, 'Guardar y volver después')) : null));
  };
  const guardarY = (paso, msg) => async () => {
    try { await D.guardarEndoPaciente(ctx.uid, { pre, tipo: W.tipo }); W.foto = instantanea(); if (msg) toast(msg, 'ok', 5000); ir(paso); } catch { toast('No se pudo guardar', 'error'); }
  };
  const tarjetaReq = (r) => {
    pre[r.id] ||= {};
    const x = pre[r.id];
    const detalle = h('div.req-detalle');
    // Solo el estado se repinta mientras se escribe: el campo de fecha NO se vuelve a crear
    // (antes se recreaba con cada tecla, el año quedaba en «0002» y la pantalla se rompía).
    const pintar = () => {
      const est = E.evaluarPrequirurgico(pre, B().ahora(), cfg.validez).items.find((i) => i.id === r.id);
      if (est.estado === 'sin-responder') estado.replaceChildren(); else estado.replaceChildren(chip(est.texto, { ok: 'ok', falta: 'peligro', vencido: 'peligro', 'no-apto': 'peligro', 'sin-informe': 'aviso', incompleto: 'aviso', 'sin-responder': 'neutro' }[est.estado], est.estado === 'ok' ? 'okCirculo' : 'reloj'));
      caja.classList.toggle('req--ok', est.estado === 'ok');
      caja.classList.toggle('req--falta', ['falta', 'vencido', 'no-apto', 'sin-informe'].includes(est.estado));
    };
    const alCambiar = () => { pintar(); pintarResumen(); };
    // Fecha completa y razonable (año de 4 cifras desde 1990); mientras se escribe, queda sin fecha
    const fechaValida = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && +v.slice(0, 4) >= 1990;
    const armarDetalle = () => {
      const { dias } = E.evaluarPrequirurgico(pre, B().ahora(), cfg.validez).items.find((i) => i.id === r.id);
      detalle.replaceChildren(...(x.tiene ? [
        campo('¿Cuándo te lo hiciste?', { type: 'date', value: x.fecha || '', min: '1990-01-01', max: hoyISO(B().ahora()), oninput: (e) => { x.fecha = fechaValida(e.target.value) ? e.target.value : ''; alCambiar(); } }, { ayuda: `Vale ${dias} días.` }),
        r.id === 'ecg' ? h('label.check', h('input', { type: 'checkbox', checked: !!x.informe, onchange: (e) => { x.informe = e.target.checked; alCambiar(); } }), h('span', 'Tiene lectura e informe de un cardiólogo')) : null,
        r.id === 'anestesia' ? h('label.check', h('input', { type: 'checkbox', checked: x.apto !== false, onchange: (e) => { x.apto = e.target.checked; alCambiar(); } }), h('span', 'El anestesiólogo me dio el apto')) : null,
      ].filter(Boolean) : []));
    };
    const estado = h('div.req-estado');
    const caja = h('article.req', { style: { '--c1': r.c1, '--c2': r.c2 } },
      h('header.req-cab', h('span.req-ico', icono(r.icono, { tam: 22 })), h('div', h('strong', r.nombre), h('small', r.detalle))),
      segmentado([{ valor: 'si', texto: 'Lo tengo', icono: 'ok' }, { valor: 'no', texto: 'No lo tengo', icono: 'x' }], x.tiene === true ? 'si' : x.tiene === false ? 'no' : null, (v) => { x.tiene = v === 'si'; if (r.id === 'anestesia' && x.tiene && x.apto === undefined) x.apto = false; armarDetalle(); alCambiar(); }, { etiqueta: r.nombre }),
      detalle, estado);
    armarDetalle();
    pintar();
    return caja;
  };
  pintarResumen();
  return h('div.endo-pre',
    h('h3.endo-sub', '¿Qué estudio te indicaron?'),
    h('div.tipos.tipos--chicos', ...Object.values(E.ESTUDIOS).map((e) => h('button.tipo', { type: 'button', 'aria-pressed': W.tipo === e.id, style: { '--c1': e.c1, '--c2': e.c2 },
      onclick: () => { if (W.tipo === e.id) return; document.activeElement?.blur?.(); W.tipo = e.id; W.libre = null; ctx.render(); } }, h('strong', e.corto), h('span', e.nombre)))),
    W.tipo ? h('h3.endo-sub', 'Lo que necesitás') : null,
    W.tipo ? h('p.endo-intro', sinSed ? 'Se hace sin sedación: alcanza con la orden.' : 'Si te falta un estudio previo o está vencido, marcalo y te generamos la orden firmada por el médico.') : null,
    W.tipo ? h('div.reqs.reqs--4', tarjetaOrdenNueva(ctx, pintarResumen), ...(sinSed ? [] : E.REQUISITOS.map(tarjetaReq))) : null,
    resumen,
    h('div.botones.endo-nav', h('button.btn.btn--suave', { type: 'button', onclick: () => ir('datos') }, icono('flechaIzq', { tam: 16 }), 'Tus datos')));
}

/* ---------- Órdenes automáticas ---------- */
function pasoOrdenes(ctx, ir, cfg) {
  const ev = E.evaluarPrequirurgico(ctx.pac.endo?.pre, B().ahora(), cfg.validez);
  const ords = E.ordenes(ev.pedir.map((i) => i.id));
  const datos = ctx.pac.endo?.datos || W.d;
  if (!cfg.autorizaOrdenes || !cfg.medico.nombre) {
    return h('div.seccion', aviso('aviso', 'El consultorio todavía no habilitó las órdenes automáticas. Pedí las órdenes de estos estudios en el consultorio:'),
      h('ul.lista', ...ords.map((o) => h('li', `${o.titulo}: ${o.rp.join('; ')}`))),
      h('div.botones', h('button.btn.btn--suave', { type: 'button', onclick: () => ir('pre') }, 'Volver')));
  }
  // La primera vez se registran y se mandan solas por correo (una sola vez por pedido)
  const clave = ords.map((o) => o.id).join(',');
  if (W.ordenesEnviadas !== clave && (ctx.pac.endo?.ordenes?.items || []).join(',') !== clave) {
    W.ordenesEnviadas = clave;
    D.registrarOrdenes(ctx.uid, ords.map((o) => o.id)).catch(() => {});
    mandarCorreo({ tipo: 'ordenes', uid: ctx.uid, ordenes: ords, paciente: `${ctx.perfil.nombre} ${ctx.perfil.apellido}`, config: ctx.config, email: ctx.perfil.email,
      receta: { apellido: ctx.perfil.apellido || '', nombre: ctx.perfil.nombre || '', dni: String(ctx.perfil.dni || ''), cobertura: datos.cobertura || '', afiliado: datos.afiliado || '' } });
  }
  const hojas = hojaOrdenes(ords, { perfil: ctx.perfil, datos, config: ctx.config });
  return h('div.seccion',
    h('section.orden-listo', { style: estiloSeccion('endoscopia') },
      h('span.orden-listo-ico', icono('texto', { tam: 28 })),
      h('div', h('h2', ords.length === 1 ? 'Tu orden está lista' : `Tus ${ords.length} órdenes están listas`), h('p', `Firmadas por ${cfg.medico.nombre}${cfg.medico.matricula ? ' (' + cfg.medico.matricula + ')' : ''}. Imprimilas o guardalas en PDF. También te las mandamos por correo, cada una en su PDF.`)),
      h('div.botones',
        h('button.btn.btn--vidrio', { type: 'button', onclick: () => imprimir(hojaOrdenes(ords, { perfil: ctx.perfil, datos, config: ctx.config }), `ordenes-prequirurgico-${ctx.perfil.apellido}`) }, icono('imprimir', { tam: 16 }), 'Imprimir o PDF'),
        // 10-11: el correo ya salió solo al generarlas; un segundo botón lo repetía
        )),
    h('div.ordenes-vista', hojas),
    h('section.recordatorio', icono('reloj', { tam: 22 }),
      h('div', h('strong', 'Volvé a ingresar cuando tengas todo'), h('p', 'Entrás con tu correo y el código de siempre: tus respuestas quedan guardadas. Cargás la fecha de cada estudio y elegís el turno.'))),
    h('div.botones.endo-nav', h('button.btn.btn--suave', { type: 'button', onclick: () => ir('pre') }, icono('flechaIzq', { tam: 16 }), 'Volver a orden y estudios'), h('button.btn.btn--primario', { type: 'button', onclick: () => ir('inicio') }, 'Listo')));
}

/* ---------- Paso 3: elegir turno ---------- */
/* ---------- Orden médica (23-12-2026): el paciente sube la foto o el PDF del pedido de VEDA, VCC o ambas ---------- */
const PARA = [['doble', 'Las dos'], ['veda', 'VEDA'], ['vcc', 'VCC']];
const nombrePara = (p) => (p === 'doble' ? 'VEDA + VCC' : E.ESTUDIOS[p]?.corto || '');
/** Casillero para elegir el archivo; lo achica en el equipo y se lo pasa a `alListo`. */
function botonOrden(texto, alListo) {
  const input = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,application/pdf', hidden: true });
  const btn = h('button.btn.btn--primario', { type: 'button', onclick: () => input.click() }, icono('subir', { tam: 17 }), h('span', texto));
  input.onchange = async () => {
    const f = input.files[0]; input.value = '';
    if (!f) return;
    btn.disabled = true; btn.lastChild.textContent = 'Preparando…';
    try {
      const o = await ordenLiviana(f);
      if (o.recortada) toast('El PDF tiene más de 3 hojas: se toman las 3 primeras.', 'info', 7000);
      await alListo(o);
    } catch (e) {
      console.warn(e);
      toast(e.code === 'orden/tipo' ? e.message : e.code === 'orden/tope' ? `Ya hay ${E.MAX_ORDENES} archivos. Quitá uno para subir otro.` : 'No se pudo subir la orden. Revisá la conexión y probá de nuevo.', 'error', 7000);
    } finally { btn.disabled = false; btn.lastChild.textContent = texto; }
  };
  return h('span', btn, input);
}
/** Muestra la orden en una ventana. `traer` devuelve la imagen; al cerrar se libera de la memoria. */
async function verOrden(titulo, traer) {
  const visor = h('div.visor', h('div.visor-carga', h('p', 'Trayendo la orden…')));
  let limpiar = () => {};
  modal({ titulo, ancho: 760, cuerpo: visor, alCerrar: () => limpiar() });
  try { limpiar = await mostrarEnVisor(await traer(), { mime: 'image/jpeg', nombre: 'orden.jpg', titulo }, visor); }
  catch (e) { console.warn(e); visor.replaceChildren(vacio('archivo', 'No disponible', 'La orden se quitó, venció o no hay conexión.')); }
}
/** Renglón de una orden cargada, con lo que cubre. */
const filaOrden = (o, { ver, quitar, elegir }) => h('li.orden-fila', icono('archivo', { tam: 20 }),
  h('div', h('strong', `Orden de ${nombrePara(o.para)}`), h('small', `${o.nombre} · ${tamanoLegible(o.tamano)}`), elegir || null),
  h('button.btn-link', { type: 'button', onclick: ver }, 'Ver'), quitar ? h('button.btn-link.btn-peligro', { type: 'button', onclick: quitar }, 'Quitar') : null);

/** Mientras saca el turno: las órdenes quedan en memoria y se suben recién cuando el turno existe. */
/** De qué estudios falta la orden en el turno que se está pidiendo. */
const listaOrdenNueva = () => (W.ordenes ||= []).map((o) => ({ ...o, para: W.tipo === 'doble' ? o.para : W.tipo }));
const faltaOrdenNueva = () => E.ordenFalta({ tipo: W.tipo, ordenMedica: { ...listaOrdenNueva() } });
/** La orden del estudio, junto a la analítica, el ECG y la valoración anestésica (24-12-2026). */
function tarjetaOrdenNueva(ctx, alCambiar = () => {}) {
  const doble = W.tipo === 'doble', lista = listaOrdenNueva(), falta = faltaOrdenNueva();
  if (!falta.length) W.sinOrden = false;
  const cuerpo = h('div.req-detalle'), estado = h('div.req-estado');
  const caja = h(`article.req.orden-req${!falta.length ? '.req--ok' : ''}`, { style: { '--c1': '#2563eb', '--c2': '#06b6d4' } },
    h('header.req-cab', h('span.req-ico', icono('archivo', { tam: 22 })), h('div', h('strong', 'Orden del estudio'), h('small', doble ? 'Donde te indican la VEDA y la VCC: una con las dos o una de cada una' : `Donde te indican la ${E.ESTUDIOS[W.tipo].corto}`))),
    lista.length ? null : segmentado([{ valor: 'si', texto: 'La tengo', icono: 'ok' }, { valor: 'no', texto: 'No la tengo', icono: 'x' }], W.sinOrden ? 'no' : W.tengoOrden ? 'si' : null, (v) => { W.sinOrden = v === 'no'; W.tengoOrden = v === 'si'; pintar(); alCambiar(); }, { etiqueta: 'Orden del estudio' }),
    cuerpo, estado);
  function pintar() {
    const puede = lista.length ? falta.length && lista.length < E.MAX_ORDENES : W.tengoOrden;
    cuerpo.replaceChildren(...[
      lista.length ? h('ul.orden-lista', ...lista.map((o, i) => filaOrden(o, {
        ver: () => verOrden(`Orden de ${nombrePara(o.para)}`, async () => o.blob),
        quitar: () => { document.activeElement?.blur?.(); W.ordenes.splice(i, 1); W.tengoOrden = true; ctx.render(); },
        elegir: doble ? segmentado(PARA.map(([valor, texto]) => ({ valor, texto })), o.para, (v) => { W.ordenes[i].para = v; document.activeElement?.blur?.(); ctx.render(); }, { etiqueta: '¿De qué estudio es esta orden?', pequeno: true }) : null,
      }))) : null,
      puede ? botonOrden(lista.length ? `Subir la de ${falta.map(nombrePara).join(' y ')}` : 'Subir foto o PDF', (o) => {
        W.ordenes.push({ blob: o.blob, nombre: o.nombre, tamano: o.blob.size, para: falta.length === 1 && doble ? falta[0] : 'doble' }); document.activeElement?.blur?.(); ctx.render();
      }) : null,
      falta.length && lista.length ? h('button.btn-link', { type: 'button', onclick: () => { W.sinOrden = true; pintar(); alCambiar(); } }, 'La otra la subo después') : null,
      W.sinOrden ? h('p.ayuda', 'Podés pedir el turno igual y subirla después. Tu médico la necesita para confirmarlo.') : null].filter(Boolean));
    estado.replaceChildren(!falta.length ? chip('Cargada', 'ok', 'okCirculo') : lista.length ? chip(`Falta la de ${falta.map(nombrePara).join(' y ')}`, 'aviso', 'reloj') : W.sinOrden ? chip('La subís después', 'aviso', 'reloj') : W.tengoOrden ? chip('Falta subirla', 'aviso', 'reloj') : '');
  }
  pintar();
  return caja;
}

/** En «Mis turnos»: ver, quitar o subir la orden de un turno ya pedido. */
function tarjetaOrdenTurno(ctx, id, t) {
  const ords = Object.entries(t.ordenMedica || {});
  const falta = E.ordenFalta(t);
  const abierto = ['pedido', 'confirmado', 'suspendido'].includes(t.estado);
  if (!abierto && !ords.length) return null;
  return tarjeta('Orden o pedido médico', { icono: 'archivo', seccion: 'endoscopia', clase: 'orden-card', extra: chip(!falta.length ? 'Cargada' : ords.length ? `Falta la de ${falta.map(nombrePara).join(' y ')}` : 'Falta cargarla', falta.length ? 'aviso' : 'ok') },
    falta.length && abierto ? h('p', t.estado === 'pedido' ? 'Tu médico la necesita para confirmar el turno.' : 'Subila para que tu médico la tenga antes del estudio.') : null,
    ords.length ? h('ul.orden-lista', ...ords.map(([o, m]) => filaOrden(m, {
      ver: () => verOrden(`Orden de ${nombrePara(m.para)}`, () => D.traerOrden(ctx.uid, id, o)),
      quitar: abierto ? async () => {
        if (!(await confirmar({ titulo: 'Quitar la orden', texto: 'Se borra del turno y tu médico deja de verla. Después podés subir otra.', si: 'Quitar', no: 'Volver', peligro: true }))) return;
        try { await D.quitarOrden(ctx.uid, id, o); toast('Orden quitada', 'ok'); } catch (e) { console.error(e); toast('No se pudo quitar. Revisá la conexión.', 'error'); }
      } : null,
    }))) : null,
    abierto && falta.length && ords.length < E.MAX_ORDENES ? h('div.botones', ...(t.tipo === 'doble' && !ords.length ? PARA : [[falta.length > 1 ? 'doble' : falta[0], '']]).map(([para, txt]) => botonOrden(txt ? `Subir orden de ${txt === 'Las dos' ? 'las dos' : txt}` : `Subir orden de ${nombrePara(para)}`, async (o) => {
      await D.subirOrden(ctx.uid, id, t, { ...o, para }); toast('Orden subida. Tu médico ya la puede ver.', 'ok');
    }))) : null);
}

/** Edad y sexo: cambian qué se pregunta y el riesgo. */
const quienDe = (perfil) => ({ sexo: perfil?.sexo, edad: calcEdad(perfil?.fechaNac, new Date(B().ahora())) });
/** Quien había cargado sus datos antes de las preguntas de salud, las completa antes de elegir turno. */
const faltaSalud = (ctx) => { const d = ctx.pac.endo?.datos || {}; return !d.cobertura || !E.motivosDe(d).length || !completitud(d, quienDe(ctx.perfil)).completo; };

function pasoTurno(ctx, ir, cfg) {
  if (faltaSalud(ctx)) { W.paso = 'datos'; return pasoDatos(ctx, ir); }
  const ev = E.evaluarPrequirurgico(ctx.pac.endo?.pre, B().ahora(), cfg.validez);
  if (!W.tipo || (!ev.completo && !(W.tipo === 'rsc' && !cfg.rscSedacion))) { W.paso = 'pre'; return pasoPre(ctx, ir, cfg); }
  const ahora = B().ahora();
  const fechas = E.fechasPaciente(ctx.agenda, { ahora });
  const est = E.ESTUDIOS[W.tipo];
  let cuerpo;
  if (!fechas.length) cuerpo = vacio('calendario', 'No hay fechas abiertas', 'Anotate en la lista de espera: cuando el médico abra fechas te ofrecemos el primer lugar por correo.', ctx.espera ? null : h('button.btn.btn--primario', { type: 'button', onclick: () => anotarme(ctx, { tipo: W.tipo }) }, icono('reloj', { tam: 16 }), 'Anotarme en la lista de espera'));
  else {
    const conLugar = fechas.map((f) => ({ f, libres: E.horariosLibres(ctx.agenda[f], ctx.ocupacion?.[f], W.tipo, { ahora, fecha: f }) }));
    if (!W.fecha || !conLugar.find((x) => x.f === W.fecha && x.libres.length)) W.fecha = conLugar.find((x) => x.libres.length)?.f || null;
    const sel = conLugar.find((x) => x.f === W.fecha);
    const dias = h('div.dias', { role: 'tablist', 'aria-label': 'Fechas abiertas' }, ...conLugar.map(({ f, libres }) => {
      const d = new Date(`${f}T12:00:00`);
      return h('button.dia', { type: 'button', role: 'tab', 'aria-selected': f === W.fecha, disabled: !libres.length, onclick: () => { W.fecha = f; W.libre = null; ctx.render(); } },
        h('small', d.toLocaleDateString('es-AR', { weekday: 'short' })), h('strong.num', String(d.getDate())), h('span', d.toLocaleDateString('es-AR', { month: 'short' })),
        h('em', libres.length ? `${libres.length} libre${libres.length > 1 ? 's' : ''}` : 'Completo'));
    }));
    cuerpo = h('div',
      h('h3.endo-sub', 'Fechas abiertas'), dias,
      sel ? h('div', h('h3.endo-sub', `Horarios del ${E.fechaLarga(sel.f)}`),
        h('div.leyenda-horas', h('span.ley-libre', 'Libre'), h('span.ley-ocupado', 'Ocupado')),
        h('div.horas', ...E.horariosTodos(ctx.agenda[sel.f], ctx.ocupacion?.[sel.f], W.tipo, { ahora, fecha: sel.f }).map((l) => h(`button.hora${l.libre ? '' : '.hora--ocupada'}`, { type: 'button', disabled: !l.libre, 'aria-pressed': W.libre?.hora === l.hora, 'aria-label': `${E.hora(l.hora)} ${l.libre ? 'libre' : 'ocupado'}`, onclick: () => { W.libre = { hora: l.hora, cupos: l.cupos }; ctx.render(); } },
          h('strong.num', E.hora(l.hora)), h('small', l.libre ? (l.cupos.length > 1 ? `libre hasta ${E.hora(E.deMin(E.aMin(l.cupos.at(-1)) + (+ctx.agenda[sel.f].minutos || 30)))}` : 'Libre') : 'Ocupado'))))) : vacio('calendario', 'Sin lugar', 'Todas las fechas abiertas están completas para este estudio.', ctx.espera ? null : h('button.btn.btn--primario', { type: 'button', onclick: () => anotarme(ctx, { tipo: W.tipo }) }, icono('reloj', { tam: 16 }), 'Anotarme en la lista de espera')),
      sel && !ctx.espera ? h('p.ayuda.espera-link', '¿Ninguna fecha te sirve? ', h('button.btn-link', { type: 'button', onclick: () => anotarme(ctx, { tipo: W.tipo }) }, 'Anotate en la lista de espera'), ' y te avisamos si se libera un lugar.') : null);
  }
  return h('div.endo-turno',
    h('div.endo-elegido', { style: { '--c1': est.c1, '--c2': est.c2 } }, h('strong', est.corto), h('span', `${est.simple ? 'Turno simple' : 'Turno doble'} · dura ${est.dura}`)),
    h('p.endo-intro.anticipacion', `Los turnos se piden con al menos ${E.DIAS_ANTICIPACION} días de anticipación, para que hagas la preparación y se revisen tus estudios. Podés elegir desde el ${E.fechaLarga(E.primerDiaPaciente(ahora))}.`), cuerpo,
    h('div.botones.endo-nav',
      h('button.btn.btn--suave', { type: 'button', onclick: () => ir('pre') }, icono('flechaIzq', { tam: 16 }), 'Orden y estudios'),
      h('button.btn.btn--primario.btn--grande', { type: 'button', disabled: !(W.tipo && W.fecha && W.libre), onclick: () => { W.ia = undefined; ir('docs'); } }, 'Continuar', icono('flechaDer', { tam: 18 }))));
}

/* ---------- Paso 4: consentimiento, preparación y firma ---------- */
function pasoDocs(ctx, ir, cfg) {
  if (faltaSalud(ctx)) { W.paso = 'datos'; return pasoDatos(ctx, ir); }
  // La oferta de la lista de espera ya respetó los 7 días cuando se hizo
  if (!W.tipo || !W.fecha || !W.libre || (!W.enEspera && W.fecha < E.primerDiaPaciente(B().ahora()))) { W.libre = null; W.paso = 'turno'; return pasoTurno(ctx, ir, cfg); }
  const perfil = ctx.perfil;
  const turno = { tipo: W.tipo, fecha: W.fecha, hora: W.libre.hora };
  const datos = ctx.pac.endo?.datos || W.d;
  const docs = E.documentos({ paciente: perfil, turno, datos, config: cfg });
  // Resumen personalizado con IA (si el servidor está configurado); sin datos identificatorios
  if (W.ia === undefined) {
    W.ia = null;
    D.resumenIA({
      estudio: E.ESTUDIOS[W.tipo].nombre, edad: calcEdad(perfil.fechaNac, new Date(B().ahora())), sexo: perfil.sexo === 'M' ? 'masculino' : 'femenino',
      factores: Object.keys(E.factores(datos)).filter((k) => E.factores(datos)[k]).map((k) => E.ANTECEDENTES.find(([x]) => x === k)?.[1] || k),
      preparacion: docs.pasos.map((p) => `${p.cuando}: ${p.que.join(' ')}`),
    }).then((r) => { if (r) { W.ia = r; ctx.render(); } });
  }
  // 10-11-2026: el botón queda apagado y dice qué falta hasta que marca la conformidad, firma y aclara
  let revisar = () => {};
  const firma = panelFirma({ onCambio: () => revisar(), nombre: `${perfil.nombre} ${perfil.apellido}`, teclado: true });
  const leido = h('input', { type: 'checkbox', onchange: () => revisar() });
  const acl = h('input', { type: 'text', value: `${perfil.nombre} ${perfil.apellido}`, maxlength: 80, id: 'endo-acl', oninput: () => revisar() });
  const err = h('div.form-error', { role: 'alert' });
  const falta = h('p.ayuda.confirmar-falta', { 'aria-live': 'polite' });
  const btn = h('button.btn.btn--primario.btn--grande.btn--brillo', { type: 'button', disabled: true }, icono('ok', { tam: 18 }), 'Pedir este turno');
  revisar = () => {
    const f = [!leido.checked && 'marcar que leíste y entendiste el consentimiento', firma.vacia() && 'tu firma', !acl.value.trim() && 'tu aclaración (nombre y apellido)'].filter(Boolean);
    if (btn.textContent !== 'Reservando…') btn.disabled = f.length > 0;
    falta.textContent = f.length ? `Para pedir el turno falta: ${f.join(', ')}.` : '';
    if (!f.length) err.textContent = '';
  };
  btn.onclick = async () => {
    err.textContent = '';
    if (!leido.checked) { err.textContent = 'Marcá que leíste y entendiste el consentimiento.'; return; }
    if (firma.vacia()) { err.textContent = 'Firmá en el recuadro con el dedo, el lápiz o el mouse, o tocá «Escribir con el teclado».'; return; }
    if (!acl.value.trim()) { err.textContent = 'Escribí tu nombre y apellido como aclaración.'; return; }
    btn.disabled = true; btn.textContent = 'Reservando…';
    try {
      const r = await D.reservar(ctx.uid, perfil, { tipo: W.tipo, fecha: W.fecha, libre: W.libre, datos, pre: ctx.pac.endo?.pre || W.pre, firma: firma.png(), metodoFirma: firma.metodo(), aclaracion: acl.value, config: cfg, textoConsentimiento: docs.consentimiento, reemplaza: W.reemplaza, enEspera: ctx.espera || null });
      W.ultimo = r.id; W.paso = 'ticket'; W.recienCreado = true;
      const t = { ...turno, codigo: r.codigo, cupos: W.libre.cupos, estado: 'pedido', reprogramaciones: 0, consentimiento: { huella: r.huella } };
      const envio = { uid: ctx.uid, t, id: r.id, paciente: `${perfil.nombre} ${perfil.apellido}`, config: ctx.config, email: perfil.email };
      mandarCorreo({ ...envio, tipo: 'turno', docs, encolar: true }); // la confirmación queda lista para que el médico la apruebe
      mandarCorreo({ ...envio, tipo: 'pedido', aprobadas: seccionesAviso('pedido', { ...t, faltaOrden: !W.ordenes?.length }) });
      const ordenes = W.ordenes || []; W.ordenes = []; W.sinOrden = W.tengoOrden = false;
      (async () => { for (const o of ordenes) await D.subirOrden(ctx.uid, r.id, t, o); })()
        .catch((e) => { console.warn(e); toast('El turno quedó pedido, pero la orden médica no se pudo subir. Subila desde «Mis turnos».', 'error', 10000); });
      W.tipo = W.fecha = W.libre = W.reemplaza = null; W.enEspera = false;
      document.activeElement?.blur?.();
      ctx.render(); window.scrollTo(0, 0);
    } catch (er) {
      console.error(er);
      if (er.code === 'endo/ocupado') { toast('Ese horario se acaba de ocupar. Elegí otro.', 'error', 6000); W.libre = null; ir('turno'); return; }
      err.textContent = 'No se pudo reservar. Revisá la conexión e intentá de nuevo.'; btn.disabled = false; btn.textContent = 'Pedir este turno';
    }
  };
  revisar();
  const e = E.ESTUDIOS[W.tipo];
  return h('div.endo-docs-paso',
    h('div.turno-elegido', { style: { '--c1': e.c1, '--c2': e.c2 } }, icono('calendario', { tam: 22 }), h('div', h('strong', `${e.corto} · ${E.fechaLarga(W.fecha)} · ${E.hora(W.libre.hora)} h`), h('small', `Llegá a las ${docs.presentarse}, primero a Admisión y Egresos`)),
      h('button.btn-link', { type: 'button', onclick: () => ir('turno') }, 'Cambiar')),
    E.ordenFalta({ tipo: W.tipo, ordenMedica: { ...(W.ordenes || []).map((o) => ({ para: W.tipo === 'doble' ? o.para : W.tipo })) } }).length && !W.sinOrden ? tarjetaOrdenNueva(ctx) : null,
    bloqueDocs(docs, W.ia),
    tarjeta('Consentimiento informado', { icono: 'editar', seccion: 'endoscopia', extra: chip('Ley 26.529', 'neutro', 'escudo') },
      h('div.consentimiento-caja', textoConsentimiento(docs)),
      h('label.check.check--legal', leido, h('span', 'Leí y entendí esta información, pude hacer preguntas y presto mi consentimiento para el estudio.')),
      h('div.campo', h('label', 'Tu firma'), firma.el),
      h('div.campo', h('label', { for: 'endo-acl' }, 'Aclaración'), acl),
      err, falta, h('div.botones.endo-nav', h('button.btn.btn--suave', { type: 'button', onclick: () => ir('turno') }, icono('flechaIzq', { tam: 16 }), 'Turno'), btn)));
}

/* ---------- Ticket recién creado ---------- */
function pasoTicket(ctx, ir, cfg) {
  const t = ctx.turnos?.[W.ultimo];
  if (!t) return cargando('Generando tu ticket…');
  const nombre = `${ctx.perfil.nombre} ${ctx.perfil.apellido}`;
  const docs = E.documentos({ paciente: ctx.perfil, turno: t, datos: t.datos, config: cfg });
  const festejo = W.recienCreado;
  W.recienCreado = false;
  return h('div.ticket-final',
    festejo && t.estado !== 'pedido' ? h('div.confeti', { 'aria-hidden': 'true' }, ...Array.from({ length: 28 }, (_, i) => h('i', { style: { '--i': i } }))) : null,
    h('header.ticket-final-cab', h('span.pre-ok-ico.latido', icono('okCirculo', { tam: 30 })), h('div', h('h1', t.estado === 'pedido' ? '¡Pedido enviado!' : E.ESTADOS[E.estadoVisible(t)].nombre), h('p', t.estado === 'pedido' ? `Ya te mandamos un correo a ${ctx.perfil.email} con los datos de tu pedido. Falta que tu médico lo confirme: ahí te llega otro correo con el ticket y la preparación.` : E.ESTADOS[E.estadoVisible(t)].texto))),
    ticket(t, { config: ctx.config, paciente: nombre }),
    tarjetaOrdenTurno(ctx, W.ultimo, t),
    accionesTurno(ctx, W.ultimo, t, docs, nombre),
    selloConsentimiento(t),
    bloqueDocs(docs, null),
    h('div.botones.endo-nav', h('button.btn.btn--primario', { type: 'button', onclick: () => ir('mis') }, 'Ver mis turnos')));
}

function accionesTurno(ctx, id, t, docs, nombre) {
  const cfg = D.configCompleta(ctx.config);
  return h('div.botones.ticket-acc',
    h('button.btn.btn--suave', { type: 'button', onclick: () => imprimir(hojaTurno(t, { docs, paciente: nombre, config: ctx.config }), `turno-${t.codigo}`) }, icono('imprimir', { tam: 16 }), 'Imprimir mi turno'),
    t.estado === 'pedido' ? null : h('button.btn.btn--suave', { type: 'button', onclick: () => descargar(`turno-${t.codigo}.ics`, E.ics({ ...t, lugar: `${cfg.lugar.nombre} ${cfg.lugar.direccion}`.trim() }), 'text/calendar') }, icono('calendario', { tam: 16 }), 'Agregar al calendario'),
    // Solo un turno vigente se reenvía; el pedido todavía no tiene confirmación para mandar
    !['confirmado', 'admitido'].includes(t.estado) ? null
      : h('button.btn.btn--suave', { type: 'button', onclick: () => mandarCorreo({ tipo: 'turno', uid: ctx.uid, t, id, docs, paciente: nombre, config: ctx.config, email: ctx.perfil.email, aprobadas: t.docsAprobados?.secciones || null }) }, icono('campana', { tam: 16 }), 'Reenviar al correo'),
    navigator.share ? h('button.btn.btn--suave', { type: 'button', onclick: () => navigator.share({ title: `Turno ${t.codigo}`, text: `Mi turno de ${E.ESTUDIOS[t.tipo].corto}: ${E.fechaLarga(t.fecha)} ${E.hora(t.hora)} h. Código ${t.codigo}`, url: urlTurno(t.codigo) }).catch(() => {}) }, icono('flechaDer', { tam: 16 }), 'Compartir') : null,
    h('p.ayuda.ticket-acc-nota', `Se imprime o se guarda en PDF: tu pase, la preparación, las recomendaciones y el consentimiento.${tieneColon(t.tipo) ? ' La receta va aparte: cuando está lista, tiene su propio botón arriba.' : ''}`));
}

/* ---------- Mis turnos ---------- */
function misTurnos(ctx, ir, cfg, activos) {
  const nombre = `${ctx.perfil.nombre} ${ctx.perfil.apellido}`;
  const pasados = Object.entries(ctx.turnos || {}).filter(([, t]) => !E.turnoActivo(t)).sort((a, b) => b[1].fecha.localeCompare(a[1].fecha));
  return h('div.mis-turnos',
    ...activos.map(([id, t]) => {
      const docs = E.documentos({ paciente: ctx.perfil, turno: t, datos: t.datos, config: cfg });
      const est = E.estadoVisible(t);
      return h('section.turno-bloque',
        avisoAutorizar(ctx.uid, id, t),
        E.dentroDe48h(t, B().ahora()) ? h('div.recordatorio.recordatorio--pronto', icono('campana', { tam: 22 }), h('div', h('strong', `Tu estudio es ${E.faltaTexto(t, B().ahora())}: ${E.fechaLarga(t.fecha)} a las ${E.hora(t.hora)}`), h('p', `Llegá a las ${docs.presentarse}: primero avisá en Admisión y Egresos y después pasá a Endoscopia. Repasá la preparación paso a paso (abajo) y no te olvides del acompañante.`))) : null,
        aviso(E.ESTADOS[est].tono === 'peligro' ? 'peligro' : E.ESTADOS[est].tono === 'aviso' ? 'aviso' : 'ok', h('span', h('strong', `${E.ESTADOS[est].nombre}. `), E.ESTADOS[est].texto, t.motivo && !['confirmado', 'condiciones'].includes(est) ? ` Motivo: ${t.motivo}.` : '')),
        ticket(t, { config: ctx.config, paciente: nombre }),
        tarjetaOrdenTurno(ctx, id, t),
        tarjetaReceta(ctx, id, t),
        accionesTurno(ctx, id, t, docs, nombre),
        h('details.plegable', h('summary', h('span', 'Preparación, recomendaciones y consentimiento'), icono('chevronAbajo', { tam: 18 })), h('div.plegable-cuerpo', t.docsAprobados ? docsAprobados(t) : bloqueDocs(docs, null), tarjeta('Consentimiento', { icono: 'editar' }, firmasHTML(t), h('p.ayuda', 'El día del estudio llevá tu DNI: lo firmás de puño y letra al llegar.'), h('div.botones', h('button.btn.btn--suave', { type: 'button', onclick: () => verConsentimiento(t, docs, ctx.perfil.dni) }, icono('ojo', { tam: 16 }), 'Ver el consentimiento')), selloConsentimiento(t)))),
        movimientos(id, t),
        t.estado === 'confirmado' && !ctx.espera && t.fecha > E.primerDiaPaciente(B().ahora()) ? h('button.btn.btn--suave', { type: 'button', onclick: () => anotarme(ctx, { tipo: t.tipo, antesDe: t.fecha, turno: id }) }, icono('reloj', { tam: 16 }), 'Avisame si se libera un lugar antes') : null,
        ['pedido', 'confirmado', 'suspendido'].includes(t.estado) ? h('button.btn-link.btn-peligro', { type: 'button', onclick: async () => {
          const tarde = E.dentroDe48h(t, B().ahora());
          const tardia = tarde ? await preguntarTardia(t, cfg) : null;
          if (tarde ? tardia : await confirmar({ titulo: 'Cancelar turno', texto: `¿Cancelás tu turno del ${E.fechaLarga(t.fecha)}? El horario queda libre para otra persona.`, si: 'Cancelar turno', no: 'Volver', peligro: true })) {
            try { await D.cancelarTurno(ctx.uid, id, t, 'paciente', '', tardia); } catch (e) { console.error(e); toast('No se pudo cancelar. Revisá la conexión.', 'error'); return; }
            if (tardia && !tardia.medica && ctx.espera) D.salirEspera(ctx.uid, ctx.espera).catch((e) => console.warn(e));
            toast('Turno cancelado', 'ok');
            mandarCorreo({ tipo: 'cancelado', uid: ctx.uid, t, id, aprobadas: seccionesAviso('cancelado', { ...t, cancelacion: tardia }, true), paciente: nombre, config: ctx.config, email: ctx.perfil.email, callado: true });
          }
        } }, 'Cancelar este turno') : null);
    }),
    E.trabaHasta(ctx.turnos, hoyISO(B().ahora())) ? null : h('div.botones', h('button.btn.btn--primario', { type: 'button', onclick: () => ir('datos') }, icono('mas', { tam: 16 }), 'Solicitar otro turno')),
    misRecetas(ctx.recetas, ctx.turnos),
    tarjetaControlesPaciente(ctx.seg),
    ...pasados.filter(([, t]) => t.informe?.resultado && !ctx.seg?.estudios).map(([, t]) => tarjeta(`Tu ${E.ESTUDIOS[t.tipo].corto} del ${E.fechaCorta(t.fecha)}: próximo control`, { icono: 'calendario', seccion: 'endoscopia' }, resumenVigilancia(t))),
    pasados.length ? tarjeta('Turnos anteriores', { icono: 'reloj' }, h('ul.turnos-pasados', ...pasados.map(([, t]) => h('li', h('strong', `${E.ESTUDIOS[t.tipo].corto} · ${E.fechaCorta(t.fecha)}`), chip(E.ESTADOS[t.estado]?.nombre || t.estado, E.ESTADOS[t.estado]?.tono || 'neutro'), h('small.num', t.codigo), E.motivoVisible(t) && t.estado === 'cancelado' ? h('small', `Motivo: ${t.motivo}`) : null, t.firmasCons ? h('button.btn-link', { type: 'button', onclick: () => verConsentimiento(t, E.documentos({ paciente: ctx.perfil, turno: t, datos: t.datos, config: cfg }), ctx.perfil.dni) }, 'Ver consentimiento') : null)))) : null);
}

function docsAprobados(t) {
  return tarjeta('Documentación revisada por tu médico', { icono: 'okCirculo', seccion: 'endoscopia', extra: chip(`Enviada ${fecha(t.docsAprobados.fecha)}`, 'ok') },
    h('div.doc-app', ...(t.docsAprobados.secciones || []).filter(([tit]) => !/^Consentimiento/.test(tit)).map(([tit, l]) => h('section', h('h4', ICONO_SEC(tit), ' ', tit), h('ul', ...(l || []).map((x) => h('li', x)))))));
}

/** Solapa con lo que fue pasando con el turno. Viene cerrada y dice el último movimiento; si la persona la abrió, sigue abierta. */
const MOV_ABIERTOS = new Set();
const horaMov = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function movimientos(id, t) {
  const dias = E.movimientosPaciente(t.historial), hoy = hoyISO(B().ahora());
  if (!dias.length) return null;
  const nombreDia = (d) => (d === hoy ? 'Hoy' : E.fechaLarga(d).replace(/^./, (l) => l.toUpperCase())), u = dias[0].items[0];
  return h('details.plegable.movs', { open: MOV_ABIERTOS.has(id), ontoggle: (ev) => { MOV_ABIERTOS[ev.currentTarget.open ? 'add' : 'delete'](id); } },
    h('summary', h('span', 'Movimientos de tu turno', h('small', `Último: ${u.que}`)), icono('chevronAbajo', { tam: 18 })),
    h('div.plegable-cuerpo', ...dias.map((d) => h('section.movs-dia', h('h4', nombreDia(d.dia)), h('ol', ...d.items.map((x) => h('li', h('time', horaMov(x.cuando)), h('span', x.que))))))));
}

/* ======================= INFORME Y PRÓXIMO CONTROL ======================= */

/** Tarjeta con la categoría de riesgo y el próximo control (la ven el médico y el paciente). */
export function resumenVigilancia(t, { chico = false } = {}) {
  const res = t.informe?.resultado;
  if (!res) return null;
  const cat = V.CATEGORIAS[res.riesgo];
  return h(`div.vigilancia${chico ? '.vigilancia--chica' : ''}`,
    res.provisorio ? aviso('aviso', h('span', h('strong', 'Provisorio. '), V.AVISO_HISTO)) : t.informe.histoCargada ? aviso('ok', 'Definitivo: incluye el informe de anatomía patológica.') : null,
    h('div.vig-partes', ...res.partes.map((p) => h(`article.vig-parte.vig--${p.riesgo}`,
      h('header', h('strong', p.nombre), chip(V.CATEGORIAS[p.riesgo].nombre, V.CATEGORIAS[p.riesgo].tono)),
      h('div.vig-cuando', h('strong', V.textoIntervalo(p.meses)), p.fecha ? h('small', `Aproximadamente en ${new Date(`${p.fecha}T12:00:00`).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}`) : null),
      chico ? null : h('ul', ...p.items.map((x) => h('li', x.texto, x.usmstf ? h('small', ` (${x.usmstf})`) : null, x.nota ? h('small', ` ${x.nota}`) : null, h('em', ` · ${x.guia}`))))))),
    chico ? null : h('p.ayuda', `Riesgo global: ${cat.nombre.toLowerCase()}. Es una orientación basada en las guías; el intervalo definitivo lo indica tu médico.`));
}


/* ======================= ESTADO PÚBLICO (QR) ======================= */

/** Panel para Admisión y Egresos en la página del QR: clave del sector → ver a quién corresponde → Autorizar. */
const ERR_ADM = { clave: 'La clave no es correcta.', 'sin-clave': 'El médico todavía no eligió la clave de Admisión (Endoscopia → Configuración).', bloqueado: 'Demasiados intentos. Probá de nuevo en una hora.', turno: 'Este turno ya no se puede autorizar.' };
function panelAdmision(codigo, alAutorizar) {
  const GUARDADA = 'metria-admision';
  let previa = null;
  try { const g = JSON.parse(localStorage.getItem(GUARDADA) || 'null'); if (g?.hasta > Date.now()) previa = g.clave; else localStorage.removeItem(GUARDADA); } catch { /* sin guardar */ }
  const caja = h('div.panel-admision');
  const error = (e) => ERR_ADM[String(e.code || '').replace('codigo/', '')] || 'No se pudo comprobar. Revisá la conexión.';
  const pedir = (msj = '') => {
    const clave = h('input', { id: 'adm-clave', type: 'password', maxlength: 40, autocomplete: 'off', oninput: () => { btn.disabled = clave.value.trim().length < 6; } });
    const recordar = h('input', { type: 'checkbox' });
    const btn = h('button.btn.btn--primario', { type: 'submit', disabled: true }, 'Continuar');
    caja.replaceChildren(h('form', { onsubmit: (ev) => { ev.preventDefault(); if (!btn.disabled) entrar(clave.value, recordar.checked, btn); } },
      h('h2', 'Admisión y Egresos'), h('div.campo', h('label', { for: 'adm-clave' }, 'Clave del sector'), clave),
      h('label.check', recordar, h('span', 'Recordarla en este celular por 12 horas')), h('p.confirmar-falta', { 'aria-live': 'polite' }, msj), btn));
    clave.focus();
  };
  const entrar = async (clave, recordar, btn) => {
    if (btn) btn.disabled = true;
    try {
      const t = await D.autorizarAdmision(codigo, clave, 'ver');
      if (recordar) localStorage.setItem(GUARDADA, JSON.stringify({ clave, hasta: Date.now() + 12 * 3600000 }));
      const ok = h('button.btn.btn--primario.btn--grande', { type: 'button', onclick: async () => {
        ok.disabled = true;
        try { await D.autorizarAdmision(codigo, clave, 'autorizar'); toast('Estudio autorizado', 'ok'); alAutorizar(); }
        catch (e) { toast(error(e), 'error'); ok.disabled = false; }
      } }, icono('escudo', { tam: 18 }), 'Autorizar el estudio');
      caja.replaceChildren(...[h('h2', 'Admisión y Egresos'), h('p', h('strong', t.nombre), t.dni3 ? ` · DNI terminado en ${t.dni3}` : ''),
        t.estado === 'pedido' ? h('p.ayuda', 'El médico todavía no confirmó este turno. Podés autorizarlo igual: queda «En condiciones» cuando lo confirme.') : null,
        t.autorizado ? h('p', h('strong', '✓ Ya lo autorizó Admisión y Egresos.')) : h('p.ayuda', 'Compará con el DNI que te muestra la persona.'), t.autorizado ? null : ok].filter(Boolean));
    } catch (e) { localStorage.removeItem(GUARDADA); pedir(error(e)); }
  };
  if (previa) { caja.replaceChildren(h('p', 'Buscando el turno…')); entrar(previa, false); }
  else caja.append(h('button.btn.btn--suave', { type: 'button', onclick: () => pedir() }, icono('escudo', { tam: 16 }), 'Soy de Admisión y Egresos'));
  return caja;
}

export async function pantallaEstadoTurno(codigo, { onEntrar }) {
  const raiz = document.getElementById('app');
  const marco = (...c) => montar(raiz, h('div.acceso', h('div.acceso-fondo', h('i'), h('i'), h('i'), h('i')),
    h('header.acceso-top', logo()), h('main.acceso-main.estado-publico', ...c),
    h('footer.acceso-pie', h('span', 'Emergencias: 107'))));
  marco(cargando('Buscando el turno…'));
  const r = await D.leerEstadoPublico(codigo);
  const volver = h('button.btn.btn--suave', { type: 'button', onclick: onEntrar }, 'Ir a Metria');
  if (!r) { marco(h('section.acceso-card.centro', h('span.puerta-gema', icono('alerta', { tam: 26 })), h('h2', 'No encontramos ese turno'), h('p', 'Revisá el código. Si el problema sigue, comunicate con el consultorio.'), volver)); return; }
  const t = { ...r, codigo: E.normalizarCodigo(codigo) };
  const est = E.estadoVisible(t);
  const info = E.ESTADOS[est];
  marco(h('section.estado-turno', { style: { '--c1': E.ESTUDIOS[t.tipo].c1, '--c2': E.ESTUDIOS[t.tipo].c2 } },
    h('span.estado-sello.estado-sello--' + info.tono, icono(info.tono === 'peligro' ? 'alerta' : 'okCirculo', { tam: 34 })),
    h('h1', info.nombre),
    h('p', info.texto),
    E.motivoVisible(r) && !['confirmado', 'condiciones'].includes(est) ? aviso('aviso', `Motivo: ${r.motivo}`) : null,
    ticket(t, { config: null, paciente: 'Paciente con este código', chico: true }),
    ['pedido', 'confirmado'].includes(r.estado) ? panelAdmision(t.codigo, () => pantallaEstadoTurno(codigo, { onEntrar })) : null,
    h('p.ayuda', `Actualizado: ${fechaHora(r.actualizado)} · Por privacidad, esta página no muestra nombre ni DNI.`),
    h('div.botones', volver)));
}

/* ======================= MÉDICO ======================= */

const M = { tab: 'turnos', dia: null, buscar: '', abiertos: new Map(), control: new Map(), mas: new Map(), riesgo: new Map() }; // qué tarjeta, qué control y qué «Más opciones» están abiertos

/**
 * Sección «Endoscopia» del médico.
 * ctx: { perfil, indice, config, agenda, ocupacion, turnos, abrirFicha, render }
 */
/** Lo que las recetas necesitan para avisarle al paciente (Endoscopia y ficha). */
export const conAvisos = (c) => ({ ...c, avisarReceta: (x, r) => avisarReceta(x, r, c), avisarPrep: async (x, receta) => (x.t.estado === 'confirmado' ? avisarPaciente({ ...x, receta, notas: notasPropias(x.t) }, c, 'turno') : null) });
export function vistaEndoMedico(ctx0) {
  const ctx = conAvisos(ctx0);
  const nRec = recetasPendientes(ctx);
  const pendEnv = D.pendientesUnicos(ctx.envios, ctx.turnos).length;
  const nPed = listaTurnos(ctx.turnos).filter((x) => x.t.estado === 'pedido' && x.t.fecha >= hoyISO(B().ahora())).length;
  const tabs = [['turnos', nPed ? `Turnos (${nPed})` : 'Turnos', 'ticket'], ['envios', pendEnv ? `Envíos (${pendEnv})` : 'Envíos', 'campana'], ['recetas', nRec ? `Recetas (${nRec})` : 'Recetas', 'archivo'], ['agenda', 'Agenda', 'calendario'], ['admision', 'Buscar ticket', 'qr'], ['config', 'Configuración', 'editar']];
  const pend = !ctx.config?.medico?.nombre;
  const cuerpo = { turnos: tabTurnos, envios: tabEnvios, recetas: tabRecetas, agenda: tabAgenda, admision: tabAdmision, config: tabConfig }[M.tab](ctx);
  return h('div.seccion',
    heroe('endoscopia', 'Endoscopia digestiva', 'Agenda, turnos de los pacientes, admisión con QR y órdenes firmadas'),
    pend && M.tab !== 'config' ? aviso('aviso', h('span', 'Antes de abrir la agenda, completá el médico actuante, su firma y el lugar. ', h('button.btn-link', { type: 'button', onclick: () => { M.tab = 'config'; ctx.render(); } }, 'Ir a Configuración'))) : null,
    h('div.filtros.endo-tabs', ...tabs.map(([k, t, ic]) => h('button.filtro', { type: 'button', 'aria-pressed': M.tab === k, onclick: () => { M.tab = k; ctx.render(); } }, icono(ic, { tam: 15 }), ` ${t}`))),
    cuerpo);
}

const listaTurnos = (turnos) => Object.entries(turnos || {}).flatMap(([pac, l]) => Object.entries(l || {}).map(([id, t]) => ({ pac, id, t })));

/**
 * Le avisa al paciente en el momento (cambio, suspensión, cancelación o reenvío) y deja la constancia en el turno.
 * Si el correo no sale, queda en Envíos para mandarlo de nuevo: nunca se pierde sin que el médico lo sepa.
 */
async function avisarPaciente(x, ctx, tipo) {
  const corto = AVISOS_CORTOS.includes(tipo);
  const datos = { tipo, uid: x.pac, t: x.t, id: x.id, paciente: x.t.paciente?.n, config: ctx.config, email: 'correo del paciente' };
  if (corto) datos.aprobadas = seccionesAviso(tipo, x.t);
  else {
    const propias = x.t.docsAprobados?.secciones;
    datos.aprobadas = tipo === 'turno' && propias ? propias : seccionesDe({ docs: docsDe(x, ctx), t: x.t });
    if (x.notas?.length) datos.aprobadas = [...x.notas, ...datos.aprobadas];
  }
  const guardar = datos.aprobadas; // lo que queda como documentación vigente (sin el aviso del cambio)
  if (tipo === 'reprogramado' && x.antes) {
    const en = (t) => `${E.fechaLarga(t.fecha)} a las ${E.hora(t.hora)} h`;
    datos.aprobadas = [['Cambio de tu turno', [`Antes: ${en(x.antes)}${x.antes.estado === 'suspendido' ? ' (estaba suspendido)' : ''}.`, `Ahora: ${en(x.t)}. Vale este horario.`, ...(x.t.motivo ? [`Motivo: ${x.t.motivo}`] : [])]], ...guardar];
  }
  // La receta digital va en el mismo correo, en su PDF. No se guarda con la documentación: vale la que esté vigente
  if (['turno', 'reprogramado'].includes(tipo)) datos.aprobadas = [...datos.aprobadas, ...seccionOrden(x.receta || recetaDe(ctx.recetas?.[x.pac], x.id)?.r, x.t)];
  const r = await mandarCorreo({ ...datos, callado: true });
  if (r?.error) {
    await mandarCorreo({ ...datos, encolar: true });
    toast('El correo al paciente no salió. Quedó en Endoscopia → Envíos para mandarlo de nuevo.', 'error', 9000);
    return false;
  }
  await D.registrarAviso(x.pac, x.id, { que: `Aviso por correo al paciente: ${TIT_ENVIO[tipo].toLowerCase()}`, ...(corto ? {} : { tipo, secciones: guardar }) }).catch((e) => console.warn(e));
  if (!r?.demo) toast(r?.cola ? 'Hoy se llenó el cupo de correos de Google. El aviso quedó en espera y sale solo apenas haya lugar.' : 'Le avisamos al paciente por correo', r?.cola ? 'info' : 'ok', r?.cola ? 9000 : undefined);
  return true;
}
/** La receta está para descargar: correo corto, sin adjuntos ni datos del medicamento en el asunto. */
async function avisarReceta(x, r, ctx) {
  const res = await mandarCorreo({ tipo: 'receta', uid: x.pac, t: x.t, id: x.id, aprobadas: seccionesReceta(r, x.t), paciente: x.t.paciente?.n, config: ctx.config, email: 'correo del paciente', callado: true });
  if (res?.error) return toast('La receta ya está en la app, pero el correo no salió. Avisale por Mensajes.', 'error', 9000);
  await D.registrarAviso(x.pac, x.id, { que: 'Aviso por correo al paciente: receta lista para descargar' }).catch((e) => console.warn(e));
  if (!res?.demo) toast(res?.cola ? 'El aviso quedó en espera y sale solo apenas haya lugar.' : 'Le avisamos al paciente por correo', res?.cola ? 'info' : 'ok');
}
/** Las notas que el médico agregó a mano se conservan cuando el turno cambia de horario. */
const notasPropias = (t) => (t.docsAprobados?.secciones || []).filter(([tit]) => !/^(Orden: |Cambio de tu turno|Tu estudio|Preparación|Recomendaciones|Consentimiento)/.test(tit));
function docsDe(x, ctx) {
  const cfg = D.configCompleta(ctx.config);
  return E.documentos({ paciente: { nombre: x.t.paciente?.n?.split(', ')[1], apellido: x.t.paciente?.n?.split(', ')[0], edad: x.t.paciente?.edad ?? null }, turno: x.t, datos: x.t.datos, config: cfg });
}
const cerrarEnvios = (ctx, id) => D.cerrarGemelos(D.enviosDeTurno(ctx.envios, id));

/** Por qué pidió el estudio el paciente: lo que marcó y lo que escribió. */
const lineaMotivos = (t) => {
  const l = E.motivosDe(t.datos), txt = t.datos?.motivoTexto;
  return l.length ? h('p.turno-motivos', h('strong', l.length > 1 ? 'Motivos del estudio: ' : 'Motivo del estudio: '), E.textoMotivos(t.datos), t.datos.motivoOrden ? h('small', ' (según la orden)') : null, txt ? h('span', ` «${txt}»`) : null) : null;
};

/** VEDA: si se busca Helicobacter, el paciente recibe el aviso de suspender prazoles y vonoprazan 2 semanas antes. */
function cajaHp(t) {
  if (!['veda', 'doble'].includes(t.tipo)) return { el: null, valor: () => null };
  const hoy = hoyISO(B().ahora()), desde = E.diaHp(t.fecha, hoy), faltan = Math.round((new Date(`${t.fecha}T12:00:00`) - new Date(`${hoy}T12:00:00`)) / 86400000);
  const a = t.datos?.antecedentes || {}, ojo = h('div.hp-ojo', { hidden: true },
    desde ? null : aviso('aviso', `Faltan ${faltan} días: no llega a las 2 semanas sin prazoles y puede dar un falso negativo. Si es lo principal del estudio, conviene cambiar la fecha.`),
    a.antiagregante || a.anticoagulante ? aviso('peligro', `Toma ${[a.antiagregante && 'aspirina u otro antiagregante', a.anticoagulante && 'anticoagulantes'].filter(Boolean).join(' y ')}: el prazol puede estar protegiéndole el estómago. El aviso le pide que hable con vos antes de suspenderlo.`) : null);
  const c = h('input', { type: 'checkbox', checked: !!t.hp, onchange: () => { ojo.hidden = !c.checked; } });
  ojo.hidden = !c.checked;
  return { valor: () => c.checked || null, el: h('div.hp-caja', h('label.check', c, h('span', h('strong', 'Voy a buscar Helicobacter pylori'), h('small', `Le avisa que suspenda omeprazol y similares y vonoprazan ${desde ? `desde el ${E.fechaDia(desde)} (2 semanas antes)` : '2 semanas antes'}.`))), ojo) };
}
/** El médico editó los textos a mano: se respetan y se suma solo el paso del Helicobacter, si no estaba. */
const conHp = (secciones, docs) => (secciones.some(([, l]) => /helicobacter/i.test((l || []).join(' ')) && /No tomes/.test((l || []).join(' '))) ? secciones : [[`Preparación · ${docs.pasos[0].cuando}`, docs.pasos[0].que], ...secciones]);

/** Valida el pedido: el turno pasa a «Confirmado» y recién ahí sale el correo con el ticket y la preparación. */
async function confirmarPedido(x, ctx, btn) {
  const si = h('button.btn.btn--primario', { type: 'button' }, icono('ok', { tam: 16 }), 'Confirmar y avisar');
  const falta = h('p.ayuda.confirmar-falta', { 'aria-live': 'polite' });
  btn.disabled = true;
  let prep;
  try { prep = await cajaPrep(x, ctx, (t) => { si.disabled = !t; falta.textContent = t ? '' : 'Para confirmar, elegí la preparación.'; }); }
  catch (e) { console.error(e); toast('No se pudieron traer los datos del paciente. Revisá la conexión.', 'error'); btn.disabled = false; return; }
  btn.disabled = false;
  const sinOrden = E.ordenFalta(x.t);
  const hp = cajaHp(x.t);
  const t0 = await new Promise((res) => {
    si.onclick = () => m.cerrar({ ...prep.valor(), hp: hp.valor() });
    const m = modal({ titulo: 'Confirmar turno', ancho: 560, alCerrar: (v) => res(v || null),
      cuerpo: h('div', h('p', h('strong', x.t.paciente?.n || 'El paciente'), ` · ${E.ESTUDIOS[x.t.tipo].corto} · ${E.fechaLarga(x.t.fecha)} a las ${E.hora(x.t.hora)} h.`), lineaMotivos(x.t),
        sinOrden.length ? aviso('aviso', `Falta la orden médica${x.t.ordenMedica ? ` de ${sinOrden.map(nombrePara).join(' y ')}` : ''}.`) : null,
        prep.el, hp.el, falta, h('p.ayuda', `Le llega el correo con el ticket, la preparación${tieneColon(x.t.tipo) ? ', la receta' : ''} y el consentimiento.`)),
      acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar(null) }, 'Volver'), si] });
  });
  if (!t0) return;
  btn.disabled = true;
  try { await D.confirmarTurno(x.pac, x.id, { ...x.t, hp: t0.hp }, ctx.turnos?.[x.pac]); }
  catch (e) { console.error(e); toast('No se pudo confirmar. Revisá la conexión.', 'error'); btn.disabled = false; return; }
  toast('Turno confirmado', 'ok');
  const t = { ...t0, estado: 'confirmado' };
  const receta = await dejarReceta(x, t, ctx);
  const u = D.pendientesUnicos(ctx.envios, ctx.turnos).find((y) => y.e.turno === x.id && y.e.tipo === 'turno');
  // Si el médico corrigió los textos a mano se manda lo suyo; si no (o si cambió la preparación), se arma con lo que quedó firme
  if (u?.e.editado && !t0.distinta) await mandarEnvio(u.id, { ...u.e, ...(t.hp ? { secciones: conHp(u.e.secciones, docsDe({ ...x, t }, ctx)) } : {}), ticket: u.e.ticket ? { ...u.e.ticket, estado: E.ESTADOS[E.estadoVisible(t)].nombre } : null }, ctx, u.gemelos, t, receta);
  else { await cerrarEnvios(ctx, x.id); await avisarPaciente({ ...x, t, receta, notas: u ? notasPropias({ docsAprobados: { secciones: u.e.secciones } }) : [] }, ctx, 'turno'); }
}

/** El médico firma con SU cuenta el mismo texto que ya firmó el paciente. */
function firmarMedico(x, ctx) {
  const { t } = x, cfg = D.configCompleta(ctx.config), p = ctx.perfil.datos;
  const mat = `${p.matricula?.tipo || ''} ${p.matricula?.numero || ''}`.trim();
  const num = (s) => String(s || '').replace(/\D/g, '');
  // La firma guardada en Configuración es del médico actuante: solo se ofrece si es quien entró con su cuenta
  const guardada = cfg.medico.firma && num(mat) && num(mat) === num(cfg.medico.matricula) ? cfg.medico.firma : null;
  const btn = h('button.btn.btn--primario', { type: 'button', disabled: !guardada }, 'Firmar el consentimiento');
  const panel = guardada ? null : panelFirma({ onCambio: () => { btn.disabled = panel.vacia(); } });
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      const n = await D.firmarConsentimiento(x.pac, x.id, t, 'medico', { nombre: `${p.nombre} ${p.apellido}`, matricula: mat, firma: guardada || panel.png(), texto: textoFirmado(t, docsDe(x, ctx)) });
      m.cerrar(); toast('Consentimiento firmado', 'ok'); await copiaCompleta({ ...x, t: n }, ctx);
    } catch (e) { console.error(e); toast(e.code === 'cons/ya' ? 'Ya estaba firmado.' : 'No se pudo guardar la firma. Revisá la conexión.', 'error'); btn.disabled = false; }
  };
  const m = modal({ titulo: 'Firma del médico', ancho: 720,
    cuerpo: h('div', h('p', h('strong', t.paciente?.n || 'Paciente'), ` · ${E.ESTUDIOS[t.tipo].corto} · ${E.fechaLarga(t.fecha)} a las ${E.hora(t.hora)} h`),
      h('div.consentimiento-caja', parrafos(textoFirmado(t, docsDe(x, ctx)))), firmasHTML(t),
      h('p', 'Firma ', h('strong', `${p.nombre} ${p.apellido} ${mat}`), guardada ? ' con la firma guardada en Configuración:' : ':'),
      guardada ? h('img.firma-img', { src: guardada, alt: 'Tu firma' }) : panel.el),
    acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Volver'), btn] });
}

/** El paciente firma de puño y letra al llegar, con el DNI a la vista (en pantalla o en papel), como en HRU. */
async function firmarPresencial(x, ctx) {
  const { t } = x, docs = docsDe(x, ctx), p = ctx.perfil.datos;
  const esperado = await D.dniDe(x.pac);
  const st = { rep: false, via: 'pantalla', dni: '', nombre: '', vinculo: '', verifico: `${p.nombre} ${p.apellido}`, papel: false };
  const solo = (s) => String(s).replace(/\D/g, '');
  const btn = h('button.btn.btn--primario', { type: 'button', disabled: true }, 'Guardar la firma');
  const falta = h('p.ayuda.confirmar-falta', { 'aria-live': 'polite' }), marca = h('small.dni-marca', { 'aria-live': 'polite' });
  const panel = panelFirma({ onCambio: () => revisar() });
  const revisar = () => {
    const d = solo(st.dni), coincide = d === esperado;
    marca.textContent = !d || st.rep ? '' : coincide ? '✓ Coincide con el DNI del turno' : d.length >= 7 ? '✕ No coincide con el DNI del turno: revisá el documento' : '';
    marca.dataset.ok = String(coincide);
    const f = [st.rep && !st.nombre.trim() && 'el nombre de quien firma', st.rep && !st.vinculo && 'el vínculo', (st.rep ? d.length < 7 : esperado ? !coincide : d.length < 7) && 'el DNI', !st.verifico.trim() && 'quién verifica', st.via === 'pantalla' ? panel.vacia() && 'la firma' : !st.papel && 'marcar que firmó en papel'].filter(Boolean);
    btn.disabled = !!f.length; falta.textContent = f.length ? `Falta: ${f.join(', ')}.` : '';
  };
  const texto = (etq, k, extra = {}) => { const i = `fp-${k}`; return h('div.campo', h('label', { for: i }, etq), h('input', { id: i, type: 'text', maxlength: 80, autocomplete: 'off', value: st[k], oninput: (e) => { st[k] = e.target.value; revisar(); }, ...extra })); };
  const quien = h('div'), como = h('div');
  const pintarQuien = () => { quien.replaceChildren(...[
    st.rep ? texto('Nombre y apellido de quien firma', 'nombre') : null,
    st.rep ? h('div.campo', h('label', { for: 'fp-vinc' }, 'Vínculo con el paciente'), h('select', { id: 'fp-vinc', onchange: (e) => { st.vinculo = e.target.value; revisar(); } }, h('option', { value: '' }, 'Elegir…'), ...E.VINCULOS.map((v) => h('option', { value: v, selected: v === st.vinculo }, v)))) : null,
    texto(st.rep ? 'DNI de quien firma' : 'DNI que muestra el paciente', 'dni', { inputmode: 'numeric', maxlength: 11, placeholder: 'Sin puntos' }), marca].filter(Boolean)); revisar(); };
  const pintarComo = () => { como.replaceChildren(...(st.via === 'pantalla' ? [panel.el] : [
    h('button.btn.btn--suave', { type: 'button', onclick: () => imprimir(hojaConsentimiento(t, docs, { enBlanco: true, dni: esperado }), `consentimiento-${t.codigo}`) }, icono('imprimir', { tam: 16 }), 'Imprimir para firmar'),
    h('label.check', h('input', { type: 'checkbox', checked: st.papel, onchange: (e) => { st.papel = e.target.checked; revisar(); } }), h('span', 'Firmó el ejemplar impreso con lapicera, con aclaración y DNI, y queda en la historia clínica.'))])); revisar(); };
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      const n = await D.firmarConsentimiento(x.pac, x.id, t, 'presencial', { via: st.via, nombre: (st.rep ? st.nombre : t.paciente?.n || '').trim().slice(0, 80), vinculo: st.rep ? st.vinculo : null, dni: solo(st.dni).slice(0, 9), verifico: st.verifico.trim().slice(0, 80), firma: st.via === 'pantalla' ? panel.png() : null, despues: t.estado === 'realizado', texto: textoFirmado(t, docs) });
      m.cerrar(); toast('Firma guardada', 'ok'); await copiaCompleta({ ...x, t: n }, ctx);
    } catch (e) { console.error(e); toast(e.code === 'cons/ya' ? 'Ya estaba firmado.' : 'No se pudo guardar la firma. Revisá la conexión.', 'error'); revisar(); }
  };
  const m = modal({ titulo: 'Firma del paciente', ancho: 720,
    cuerpo: h('div.firma-presencial', h('p', h('strong', t.paciente?.n || 'Paciente'), ` · ${E.ESTUDIOS[t.tipo].corto} · ${E.fechaLarga(t.fecha)} a las ${E.hora(t.hora)} h`),
      t.estado === 'realizado' ? aviso('aviso', 'El estudio ya se hizo: la firma queda registrada como posterior.') : null,
      h('h3.endo-sub', '1 · El consentimiento'), h('div.consentimiento-caja', parrafos(textoFirmado(t, docs))), h('p.ayuda', 'Preguntale si lo leyó y si tiene dudas antes de que firme.'),
      h('h3.endo-sub', '2 · Quién firma'), segmentado([{ valor: 'pac', texto: 'El paciente' }, { valor: 'rep', texto: 'Representante o familiar' }], 'pac', (v) => { st.rep = v === 'rep'; st.dni = ''; pintarQuien(); }, { etiqueta: 'Quién firma', pequeno: true }), quien, texto('Verifica el DNI', 'verifico'),
      h('h3.endo-sub', '3 · Firma de puño y letra'), segmentado([{ valor: 'pantalla', texto: 'En esta pantalla' }, { valor: 'papel', texto: 'En papel' }], 'pantalla', (v) => { st.via = v; pintarComo(); }, { etiqueta: 'Cómo firma', pequeno: true }), como, falta),
    acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Volver'), btn] });
  pintarQuien(); pintarComo();
}
/** Con las firmas completas, al paciente le llega su copia (una sola vez: cada firma se pone una vez). */
async function copiaCompleta(x, ctx) {
  const f = E.firmasConsentimiento(x.t);
  if (!f.completo) return;
  const linea = (r, q) => `${q}: ${r.aclaracion || r.nombre}${r.matricula ? ` ${r.matricula}` : ''}${r.vinculo ? ` (${r.vinculo.toLowerCase()})` : ''}, ${fechaHora(r.fecha)}.`;
  const aprobadas = [['Consentimiento informado', textoFirmado(x.t, docsDe(x, ctx)).split('\n')],
    ['Firmas', [f.paciente && linea(f.paciente, 'Paciente, en la app'), linea(f.medico, 'Médico'), linea(f.presencial, 'De puño y letra, con el DNI a la vista'), x.t.consentimiento?.huella && `Huella SHA-256: ${x.t.consentimiento.huella}`].filter(Boolean)]];
  const r = await mandarCorreo({ tipo: 'consentimiento', uid: x.pac, t: x.t, id: x.id, aprobadas, paciente: x.t.paciente?.n, config: ctx.config, email: 'correo del paciente', callado: true });
  toast(r?.error ? 'Consentimiento completo. El correo con la copia no salió: el paciente igual la ve en la app.' : 'Consentimiento completo: el paciente recibe su copia.', r?.error ? 'info' : 'ok', 7000);
}

/** Cambiar día u hora: el médico elige entre los horarios libres, también del mismo día. */
function cambiarHorario(x, ctx, destino = null) {
  const ahora = B().ahora();
  const { t } = x;
  const ocupDe = (f) => (t.estado === 'suspendido' ? ctx.ocupacion?.[f] : E.ocupacionSin(ctx.ocupacion?.[f], x.id));
  const esActual = (f, hh) => t.estado !== 'suspendido' && f === t.fecha && hh === t.hora;
  const dias = E.fechasAbiertas(ctx.agenda, { ahora }).map((f) => ({ f, libres: E.horariosLibres(ctx.agenda[f], ocupDe(f), t.tipo, { ahora, fecha: f, margen: 0 }).filter((l) => !esActual(f, l.hora)) }));
  const st = { f: dias.find((d) => d.f === t.fecha && d.libres.length)?.f || dias.find((d) => d.libres.length)?.f || null, libre: null };
  // Viene de arrastrarlo en la agenda: el día y la hora ya están elegidos, falta confirmar
  const soltado = destino && dias.find((d) => d.f === destino.f);
  if (soltado?.libres.length) { st.f = soltado.f; st.libre = soltado.libres.find((l) => l.hora === destino.hora) || null; }
  const caja = h('div.cambiar-turno'), cajaH = h('div');
  let hp = cajaHp(t);
  const motivo = h('input', { type: 'text', maxlength: 200, id: 'cambio-motivo', placeholder: 'Opcional. Ej.: se ordenó la agenda del día' });
  const btn = h('button.btn.btn--primario', { type: 'button', disabled: true }, 'Cambiar y avisar');
  const pintar = () => {
    const sel = dias.find((d) => d.f === st.f);
    hp = cajaHp({ ...t, fecha: st.f || t.fecha, hp: hp.valor() }); // el plazo de 2 semanas depende del día elegido
    cajaH.replaceChildren(...[hp.el].filter(Boolean));
    btn.disabled = !st.libre;
    btn.textContent = st.libre ? `Pasar al ${E.fechaCorta(st.f)} ${E.hora(st.libre.hora)} y avisar` : 'Elegí un horario';
    caja.replaceChildren(sel ? h('div',
      h('div.dias', { role: 'group', 'aria-label': 'Fechas abiertas' }, ...dias.map(({ f, libres }) => {
        const d = new Date(`${f}T12:00:00`);
        return h('button.dia', { type: 'button', 'aria-selected': f === st.f, disabled: !libres.length, onclick: () => { st.f = f; st.libre = null; pintar(); } },
          h('small', d.toLocaleDateString('es-AR', { weekday: 'short' })), h('strong.num', String(d.getDate())), h('span', d.toLocaleDateString('es-AR', { month: 'short' })),
          h('em', f === t.fecha ? 'mismo día' : libres.length ? `${libres.length} libre${libres.length > 1 ? 's' : ''}` : 'Completo'));
      })),
      h('h3.endo-sub', `Horarios libres del ${E.fechaLarga(sel.f)}`),
      h('div.horas', ...sel.libres.map((l) => h('button.hora', { type: 'button', 'aria-pressed': st.libre?.hora === l.hora, onclick: () => { st.libre = l; pintar(); } }, h('strong.num', E.hora(l.hora)), h('small', 'Libre')))))
      : vacio('calendario', 'No hay horarios libres', 'Abrí una fecha en la pestaña Agenda y volvé a intentar.'));
    const act = caja.querySelector('.dia[aria-selected="true"]');
    if (act) act.parentElement.scrollLeft = act.offsetLeft - act.parentElement.clientWidth / 2;
  };
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      const t0 = t.estado === 'pedido' ? await definirPrep(x, ctx) : t; // al cambiarlo queda confirmado
      if (!t0) { btn.disabled = false; return; }
      const nuevo = await D.cambiarTurno(x.pac, x.id, { ...t, hp: hp.valor() }, { fecha: st.f, ...st.libre }, { motivo: motivo.value, ahora, turnosDelPaciente: ctx.turnos?.[x.pac] });
      m.cerrar();
      toast(`Turno cambiado al ${E.fechaCorta(nuevo.fecha)} a las ${E.hora(nuevo.hora)}`, 'ok', 6000);
      let receta = null;
      if (t.estado === 'pedido') { if (t0.prep) Object.assign(nuevo, { prep: t0.prep, prepExtra: t0.prepExtra || null }); receta = await dejarReceta(x, { ...t0, ...nuevo }, ctx); }
      await cerrarEnvios(ctx, x.id);
      await avisarPaciente({ ...x, t: nuevo, antes: t, receta, notas: notasPropias(t) }, ctx, 'reprogramado');
    } catch (e) {
      console.error(e);
      toast(e.code === 'endo/ocupado' ? 'Ese horario se acaba de ocupar. Elegí otro.' : 'No se pudo cambiar el turno. Revisá la conexión.', 'error', 6000);
      if (e.code === 'endo/ocupado') { const d = dias.find((y) => y.f === st.f); d.libres = d.libres.filter((l) => l.hora !== st.libre?.hora); st.libre = null; pintar(); } else btn.disabled = false;
    }
  };
  pintar();
  const m = modal({
    titulo: 'Cambiar día u hora', ancho: 640,
    cuerpo: h('div', h('p', h('strong', t.paciente?.n || 'Paciente'), ` · ${E.ESTUDIOS[t.tipo].corto} · ${t.estado === 'suspendido' ? 'suspendido, era el' : 'turno actual:'} ${E.fechaLarga(t.fecha)} a las ${E.hora(t.hora)} h.`),
      t.docsAprobados?.editado ? aviso('aviso', 'Habías corregido a mano la documentación de este paciente. Con el horario nuevo se arma otra vez desde tus plantillas; las notas que agregaste se conservan.') : null,
      caja, cajaH, h('div.campo', h('label', { for: 'cambio-motivo' }, 'Motivo (lo ve el paciente)'), motivo),
      h('p.ayuda', t.estado === 'pedido' ? 'Al cambiarlo, el turno queda confirmado y le llega el correo con el horario nuevo.' : 'Le llega un correo con el horario nuevo y la preparación recalculada.')),
    acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Volver'), btn],
  });
}

/** El consultorio cancela el turno: libera el horario y le avisa al paciente en el momento. */
function cancelarDesdeConsultorio(x, ctx) {
  const motivo = h('input', { type: 'text', maxlength: 200, id: 'cancela-motivo', placeholder: 'Ej.: falta la valoración anestesiológica' });
  const rec = recetaDe(ctx.recetas?.[x.pac], x.id)?.r;
  const conReceta = rec?.estado === 'emitida' && (rec.transcripta || rec.via === 'osef') ? ` Ojo: la receta ${rec.n} ya la pasaste ${rec.via === 'osef' ? 'a OSEF' : 'a tu recetario'}: anulala también ahí.` : '';
  const m = modal({
    titulo: 'Cancelar turno', ancho: 520,
    cuerpo: h('div', h('p', `Se cancela el turno de ${x.t.paciente?.n || 'este paciente'} del ${E.fechaLarga(x.t.fecha)} a las ${E.hora(x.t.hora)} h, el horario queda libre y le llega un correo avisándole. Si solo querés moverlo, usá «Cambiar día u hora».${conReceta}`),
      h('div.campo', h('label', { for: 'cancela-motivo' }, 'Motivo (lo ve el paciente)'), motivo)),
    acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Volver'),
      h('button.btn.btn--peligro', { type: 'button', onclick: async (ev) => {
        const b = ev.currentTarget; b.disabled = true;
        try { await D.cancelarTurno(x.pac, x.id, x.t, 'consultorio', motivo.value); }
        catch (e) { console.error(e); toast('No se pudo cancelar. Revisá la conexión.', 'error'); b.disabled = false; return; }
        m.cerrar(); toast('Turno cancelado', 'ok');
        await cerrarEnvios(ctx, x.id);
        await avisarPaciente({ ...x, t: { ...x.t, estado: 'cancelado', motivo: motivo.value.trim() || null } }, ctx, 'cancelado');
      } }, 'Cancelar turno y avisar')],
  });
}

/** Después de suspender o reprogramar solo: el aviso que corresponde a cómo quedó el turno. */
async function avisarMovido(x, nuevo, ctx) {
  const pedido = E.sinValidar(x.t);
  await cerrarEnvios(ctx, x.id);
  if (!nuevo) return avisarPaciente({ ...x, t: { ...x.t, estado: 'suspendido' } }, ctx, 'suspendido');
  const t = { ...x.t, fecha: nuevo.fecha, hora: nuevo.hora, cupos: nuevo.cupos, estado: pedido ? 'pedido' : 'confirmado', reprogramaciones: (x.t.reprogramaciones || 0) + 1 };
  return avisarPaciente({ ...x, t, antes: x.t, notas: notasPropias(x.t) }, ctx, pedido ? 'pedido' : 'reprogramado');
}

/** Cancelaciones del paciente con menos de 48 h: la razón médica que dio, o hasta cuándo está trabado. */
function listaTardias(ctx, todos) {
  const hoy = hoyISO(B().ahora());
  const l = todos.filter((x) => x.t.estado === 'cancelado' && x.t.cancelacion && hoy < E.diaDestrabe(x.t)).sort((a, b) => b.t.fecha.localeCompare(a.t.fecha));
  if (!l.length) return null;
  return tarjeta(`Cancelaron con menos de 48 h (${l.length})`, { icono: 'alerta', seccion: 'endoscopia' }, h('ul.lista-tardias', ...l.map((x) => h('li',
    h('div', h('strong', x.t.paciente?.n || 'Paciente'), h('small', `${E.ESTUDIOS[x.t.tipo].corto} del ${E.fechaCorta(x.t.fecha)} · ${x.t.cancelacion.medica ? `Razón médica: ${x.t.cancelacion.razon}` : x.t.destrabado ? 'Sin razón médica · destrabado' : `Sin razón médica · no puede pedir turno hasta el ${E.fechaCorta(E.diaDestrabe(x.t))}`}`)),
    E.trabado(x.t, hoy) ? h('button.btn.btn--suave', { type: 'button', onclick: async (ev) => { const b = ev.currentTarget; b.disabled = true; try { await D.destrabar(x.pac, x.id); toast('Listo: ya puede pedir otro turno', 'ok'); } catch (e) { console.error(e); toast('No se pudo guardar. Revisá la conexión.', 'error'); b.disabled = false; } } }, 'Destrabar') : null))));
}

function tabTurnos(ctx) {
  const todos = listaTurnos(ctx.turnos);
  const hoy = hoyISO(B().ahora());
  const fechas = [...new Set([...todos.filter((x) => x.t.estado !== 'cancelado').map((x) => x.t.fecha), ...E.fechasAbiertas(ctx.agenda, { ahora: B().ahora() })])].sort();
  if (!M.dia || !fechas.includes(M.dia)) M.dia = fechas.find((f) => f >= hoy) || fechas.at(-1) || null;
  const susp = todos.filter((x) => x.t.estado === 'suspendido');
  const pedidos = todos.filter((x) => x.t.estado === 'pedido' && x.t.fecha >= hoy).sort((a, b) => `${a.t.fecha}${a.t.hora}`.localeCompare(`${b.t.fecha}${b.t.hora}`));
  const pedidosDia = pedidos.filter((x) => x.t.fecha === M.dia).length;
  // Los que esperan confirmación ya están arriba, en su propia tarjeta: no se repiten en la lista del día
  const delDia = todos.filter((x) => x.t.fecha === M.dia && x.t.estado !== 'cancelado' && !pedidos.includes(x)).sort((a, b) => a.t.hora.localeCompare(b.t.hora));
  const proximos = todos.filter((x) => x.t.fecha >= hoy && ['confirmado', 'admitido'].includes(x.t.estado)).length;
  const kpi = (t, v, ic) => h('div.endo-kpi', icono(ic, { tam: 18 }), h('strong.num', String(v)), h('small', t));
  return h('div.endo-med',
    h('div.endo-kpis', kpi('por confirmar', pedidos.length, 'campana'), kpi('confirmados', proximos, 'ticket'), kpi('suspendidos', susp.length, 'alerta'), kpi('fechas abiertas', E.fechasAbiertas(ctx.agenda, { ahora: B().ahora() }).length, 'calendario'), kpi('hoy', todos.filter((x) => x.t.fecha === hoy && x.t.estado !== 'cancelado').length, 'reloj')),
    susp.length ? aviso('peligro', h('span', h('strong', `${susp.length} turno${susp.length > 1 ? 's' : ''} suspendido${susp.length > 1 ? 's' : ''} sin lugar. `), 'Abrí una fecha nueva en Agenda: se reprograman solos y les llega el correo.')) : null,
    pedidos.length ? tarjeta(`Por confirmar (${pedidos.length})`, { icono: 'campana', seccion: 'endoscopia' },
      h('p.ayuda', 'El paciente ya eligió el horario y firmó el consentimiento, pero el turno no vale hasta que lo confirmes.'),
      h('div.turnos-med', ...pedidos.map((x, i) => tarjetaTurno(x, ctx, { conFecha: true, abierta: i === 0 })))) : null,
    B().modo === 'demo' ? aviso('info', h('span', 'Los recordatorios los manda solo el servidor cada hora, 48 h antes. En la demo: ', h('button.btn-link', { type: 'button', onclick: () => simularServidor(ctx) }, 'simular el servidor ahora'), ' (manda recordatorios y ofrece los lugares libres a la lista de espera; con «+1 día» acercás la fecha).')) : null,
    listaTardias(ctx, todos),
    listaEsperaMedico(ctx),
    fechas.length ? h('div.dias.dias--med', ...fechas.map((f) => {
      const n = todos.filter((x) => x.t.fecha === f && x.t.estado !== 'cancelado').length;
      const d = new Date(`${f}T12:00:00`);
      return h('button.dia', { type: 'button', 'aria-selected': f === M.dia, 'data-dia': f, onclick: () => { M.dia = f; ctx.render(); } },
        h('small', d.toLocaleDateString('es-AR', { weekday: 'short' })), h('strong.num', String(d.getDate())), h('span', d.toLocaleDateString('es-AR', { month: 'short' })), h('em', `${n} turno${n === 1 ? '' : 's'}`));
    })) : vacio('calendario', 'Sin turnos ni fechas', 'Abrí fechas en la pestaña Agenda para que los pacientes puedan elegir.'),
    M.dia ? grillaDia(ctx, M.dia, todos) : null,
    M.dia ? tarjeta(`Turnos del ${E.fechaLarga(M.dia)}`, { icono: 'ticket', seccion: 'endoscopia' },
      delDia.length || !pedidosDia ? listaDia(ctx, delDia, hoy) : null,
      pedidosDia ? h('p.ayuda', `${pedidosDia} por confirmar ese día: ${pedidosDia === 1 ? 'está' : 'están'} arriba, en «Por confirmar».`) : null) : null);
}

/* ---------- Tarjeta del turno (médico) · 23-12-2026 ----------
   Una alerta clínica, cuatro controles siempre en el mismo orden y UN botón: el que toca ahora. Todo lo demás, en «Más opciones». */
const COLOR_CTL = { ok: 'var(--ok)', falta: 'var(--aviso)', alto: 'var(--peligro)', espera: 'var(--line-2)' };
/** Anillo de cuatro tramos: de un vistazo, cuánto falta y qué tan serio es. */
function anillo(ctls) {
  const r = 17, l = 2 * Math.PI * r, tramo = l / ctls.length, hueco = ctls.length > 1 ? 5 : 0, n = ctls.filter((c) => c.estado === 'ok').length;
  return h('svg.tt-anillo', { viewBox: '0 0 44 44', role: 'img', 'aria-label': `${n} de ${ctls.length} controles listos` },
    ...ctls.map((c, i) => h('circle', { cx: 22, cy: 22, r, fill: 'none', style: { stroke: COLOR_CTL[c.estado] }, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-dasharray': `${tramo - hueco} ${l - tramo + hueco}`, 'stroke-dashoffset': -(i * tramo), transform: 'rotate(-90 22 22)' })),
    n === ctls.length ? h('path', { d: 'M15.5 22.5l4.5 4.5 8.5-9', fill: 'none', style: { stroke: 'var(--ok)' }, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
      : h('text', { x: 22, y: 26.5, 'text-anchor': 'middle', class: 'tt-anillo-n' }, `${n}/${ctls.length}`));
}
const guardando = (fn) => async (ev) => { const b = ev.currentTarget; b.disabled = true; try { await fn(); } catch (e) { console.error(e); toast('No se pudo guardar. Revisá la conexión.', 'error'); } b.disabled = false; };
const accion = (ic, texto, onclick, clase = 'btn--suave') => h(`button.btn.${clase}`, { type: 'button', onclick }, icono(ic, { tam: 16 }), texto);

/** El médico confirma o corrige el motivo con la orden a la vista. De acá sale la prioridad. */
function motivoOrden(x) {
  const sel = Object.fromEntries(E.motivosDe(x.t.datos).map((k) => [k, true])), falta = h('p.ayuda', { 'aria-live': 'polite' });
  const lista = () => E.MOTIVOS.map(([k]) => k).filter((k) => sel[k]);
  const ver = () => { si.disabled = !lista().length; falta.textContent = lista().length ? '' : 'Marcá al menos un motivo.'; };
  const si = h('button.btn.btn--primario', { type: 'button', onclick: guardando(async () => { await D.motivoSegunOrden(x.pac, x.id, lista()); m.cerrar(); toast('Motivo guardado: la prioridad ya está actualizada', 'ok'); }) }, icono('ok', { tam: 16 }), 'Guardar motivo');
  const m = modal({ titulo: 'Motivo según la orden', ancho: 560, cuerpo: h('div', h('p', 'Marcá lo que pide la orden médica. Vale sobre lo que marcó el paciente y define la prioridad.'), fichas(E.MOTIVOS, sel, (k, on) => { sel[k] = on; ver(); }), falta),
    acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Volver'), si] });
  ver();
}

/** Qué se puede hacer desde cada control (se abre al tocarlo). */
function accionesControl(c, x, ctx, fc, grande) { // grande: texto del botón principal, para no repetirlo acá
  const { t } = x;
  if (c.id === 'orden') return [...Object.entries(t.ordenMedica || {}).map(([o, m], _, l) => accion('archivo', l.length > 1 ? `Ver orden de ${nombrePara(m.para)}` : 'Ver orden médica', () => verOrden(`Orden de ${nombrePara(m.para)} · ${t.paciente?.n || 'Paciente'}`, () => D.traerOrden(x.pac, x.id, o)))), ...(E.turnoActivo(t) ? [accion('editar', t.datos?.motivoOrden ? 'Cambiar el motivo' : 'Confirmar el motivo con la orden', () => motivoOrden(x))] : [])];
  if (c.id === 'admision' && !ctx.config?.claveAdmision && c.estado !== 'ok') return [accion('candado', 'Elegir la clave de Admisión', () => { M.tab = 'config'; ctx.render(); })];
  if (c.id !== 'cons') return [];
  const vale = ['pedido', 'confirmado', 'admitido', 'realizado'].includes(t.estado);
  return [
    vale && t.estado !== 'pedido' && !fc.presencial ? accion('editar', 'Hacer firmar al paciente', () => firmarPresencial(x, ctx)) : null,
    vale && !fc.medico && (fc.paciente || fc.presencial) ? accion('editar', 'Firmar como médico', () => firmarMedico(x, ctx)) : null,
    fc.n ? accion('ojo', 'Ver consentimiento', async () => verConsentimiento(t, docsDe(x, ctx), await D.dniDe(x.pac))) : null,
  ].filter((b) => b && b.textContent !== grande);
}

/** El único botón grande: el paso que toca ahora. Devuelve { btn, nota }. */
function pasoSiguiente(x, ctx, hoy, { ctls, fc, receta, informe }) {
  const { t } = x;
  if (t.estado === 'pedido') return { btn: accion('ok', 'Confirmar turno', (ev) => confirmarPedido(x, ctx, ev.currentTarget), 'btn--primario') };
  if (t.estado === 'suspendido') return { btn: accion('calendario', 'Darle otro día', () => cambiarHorario(x, ctx), 'btn--primario'), nota: 'Quedó sin horario. Si abrís una fecha nueva en Agenda, se reprograma solo.' };
  if (t.estado === 'realizado') return informe || t.informe ? {} : { btn: h('a.btn.btn--primario', { href: CONFIG.lumen.url, target: '_blank', rel: 'noopener' }, icono('endoscopio', { tam: 16 }), 'Informar en LUMEN'), nota: 'Cuando el paciente lo suma con su QR, el informe y el próximo control aparecen acá.' };
  if (t.fecha > hoy) {
    if (receta.falta && receta.accion) return { btn: primario(receta.accion), nota: 'El paciente todavía no tiene la receta de la preparación.' };
    const f = ctls.filter((c) => ['pre', 'orden', 'admision'].includes(c.id) && c.estado !== 'ok').map((c) => c.nombre.toLowerCase());
    return { nota: f.length ? `Le falta al paciente: ${f.join(', ')}. Vos no tenés nada que hacer hasta el día del estudio.` : 'No tenés nada que hacer hasta el día del estudio.' };
  }
  if (!fc.presencial) return { btn: accion('editar', 'Hacer firmar al paciente', () => firmarPresencial(x, ctx), 'btn--primario') };
  if (!fc.medico) return { btn: accion('editar', 'Firmar como médico', () => firmarMedico(x, ctx), 'btn--primario') };
  return { btn: accion('okCirculo', 'Estudio realizado', (ev) => marcarRealizado(x, ctx, ctls, ev.currentTarget), 'btn--primario') };
}
const primario = (b) => { b.classList.remove('btn--suave'); b.classList.add('btn--primario'); return b; };
/** Antes de cerrar, dice qué quedó sin completar. Avisa, no traba (urgencias, corte de internet). */
async function marcarRealizado(x, ctx, ctls, b) {
  const f = ctls.filter((c) => c.estado !== 'ok').map((c) => `${c.nombre} (${c.corto.toLowerCase()})`);
  if (f.length && !(await confirmar({ titulo: 'Quedó algo sin completar', texto: `${f.join(' · ')}. ¿Marcás el estudio como realizado igual?`, si: 'Marcar realizado', no: 'Volver' }))) return;
  b.disabled = true;
  try { await D.marcarEstado(x.pac, x.id, x.t, 'realizado', f.length ? `Estudio realizado. Quedó sin completar: ${f.join(' · ')}` : 'Estudio realizado'); toast('Estudio marcado como realizado', 'ok'); }
  catch (e) { console.error(e); toast('No se pudo guardar. Revisá la conexión.', 'error'); b.disabled = false; }
}

/** abierta: cómo aparece la primera vez; después manda lo que toque el médico. */
function tarjetaTurno(x, ctx, { conFecha = false, abierta = false } = {}) {
  const { t } = x, e = E.ESTUDIOS[t.tipo], hoy = hoyISO(B().ahora()), k = x.id;
  const cfg = D.configCompleta(ctx.config), fc = E.firmasConsentimiento(t), informe = t.estado === 'realizado' ? informeDe(ctx.lumen?.[x.pac], t) : null;
  const todos = E.controlesTurno(t, { config: cfg, ahora: B().ahora() });
  // Terminado: solo sigue importando el consentimiento, si quedó sin completar
  const ctls = t.estado === 'realizado' ? todos.filter((c) => c.id === 'cons' && c.estado !== 'ok') : t.estado === 'cancelado' ? [] : todos;
  const rg = riesgoCon(riesgoTurno({ ...x, fila: ctx.indice?.[x.pac] }), ctx.textos?.[x.pac]?.riesgo), { graves, notas } = alertasDe(t, rg);
  const el = h('article.tt', { style: colorSala(t.tipo), 'data-turno': k });
  const cambiar = (foco) => { pintar(); el.querySelector(`[data-f="${foco}"]`)?.focus({ preventScroll: true }); };
  const alternar = (mapa, foco, v) => { mapa.set(k, v); cambiar(foco); };
  const estaAbierta = () => M.abiertos.get(k) ?? abierta;

  function resumen() {
    if (t.estado === 'pedido') return ['Espera que lo confirmes', 'aviso'];
    if (t.estado === 'suspendido') return ['Suspendido, sin horario', 'alto'];
    if (t.estado === 'cancelado') return ['Cancelado', ''];
    if (t.estado === 'realizado') return informe || t.informe ? ['Informado', 'ok'] : ['Falta el informe', 'aviso'];
    const f = todos.filter((c) => c.estado !== 'ok');
    return f.length ? [`Falta: ${f.map((c) => c.nombre.toLowerCase()).join(', ')}`, 'aviso'] : ['Todo listo', 'ok'];
  }
  function cabeza(ab) {
    const [txt, tono] = resumen();
    return h('button.tt-cab', { type: 'button', 'aria-expanded': String(ab), 'data-f': 'cab', onclick: () => alternar(M.abiertos, 'cab', !ab) },
      h('span.tt-hora', h('strong.num', E.hora(t.hora)), conFecha ? h('small', E.fechaCorta(t.fecha)) : null),
      h('span.tt-quien', h('strong', t.paciente?.n || 'Paciente'), h('small', h('b.tt-est', e.corto), t.paciente?.edad ? ` · ${t.paciente.edad} años` : ''), h('small', { class: `tt-res tt-res--${tono || 'n'}` }, !ab && !rg.nivel && graves.length ? h('i.tt-ojo', { title: 'Tiene una alerta clínica' }, icono('alerta', { tam: 15 })) : null, txt)),
      ['pedido', 'confirmado', 'admitido', 'suspendido'].includes(t.estado) ? anillo(todos) : null, h('span.tt-flecha', icono('chevronAbajo', { tam: 18 })));
  }
  function controles(grande) {
    if (!ctls.length) return null;
    const sel = ctls.find((c) => c.id === M.control.get(k));
    const acc = sel ? accionesControl(sel, x, ctx, fc, grande) : [];
    return h('div.tt-ctls', h('div.tt-grilla', ...ctls.map((c) => h('button.tt-ctl', { type: 'button', class: `tt-ctl--${c.estado}`, 'aria-expanded': String(c === sel), 'data-f': c.id, onclick: () => alternar(M.control, c.id, c === sel ? null : c.id) },
      h('span.tt-ctl-ic', icono(c.estado === 'ok' ? 'ok' : c.estado === 'alto' ? 'alerta' : c.icono, { tam: 18 })), h('strong', c.nombre), h('small', c.corto)))),
    sel ? h('div.tt-panel', { role: 'region', 'aria-label': sel.nombre }, ...sel.detalle.map((d) => h('p', d)), acc.length ? h('div.botones', ...acc) : null) : null);
  }
  function mas(receta, enBoton, ab) {
    const vivo = ['pedido', 'confirmado', 'suspendido'].includes(t.estado), dia = t.fecha <= hoy;
    const l = ab ? [
      receta.accion && !enBoton ? receta.accion : null, receta.cambiar,
      vivo && t.estado !== 'suspendido' ? accion('calendario', 'Cambiar día u hora', () => cambiarHorario(x, ctx)) : null,
      ['confirmado', 'admitido', 'suspendido'].includes(t.estado) ? accion('reloj', t.estado === 'suspendido' ? 'Buscarle lugar ahora' : 'Suspender y reprogramar', () => suspender(x, ctx)) : null,
      ['confirmado', 'admitido'].includes(t.estado) ? accion('campana', 'Reenviar correo', guardando(() => avisarPaciente(x, ctx, 'turno'))) : null,
      ['confirmado', 'admitido'].includes(t.estado) && dia && !fc.completo ? accion('okCirculo', 'Marcar realizado', (ev) => marcarRealizado(x, ctx, todos, ev.currentTarget)) : null,
      t.estado === 'realizado' && !informe ? accion('qr', 'Sumar con el QR del informe', () => sumar(x.pac, 'medico', ctx.lumen?.[x.pac])) : null,
      ctx.indice?.[x.pac] ? accion('usuario', 'Ficha', () => ctx.abrirFicha(x.pac)) : null,
    ].filter(Boolean) : [];
    const d = t.datos || {}, dato = (n, v) => (v ? h('div', h('dt', n), h('dd', v)) : null);
    return h('div.tt-mas', h('button.tt-mas-b', { type: 'button', 'aria-expanded': String(ab), 'data-f': 'mas', onclick: () => alternar(M.mas, 'mas', !ab) }, ab ? 'Menos opciones' : 'Más opciones', icono('chevronAbajo', { tam: 16 })),
      ab ? h('div.tt-mas-c', h('div.tt-mas-acc', ...l),
        h('dl.tt-datos', dato('Cobertura', `${d.cobertura || 'Sin cobertura'}${d.afiliado ? ` · ${d.afiliado}` : ''}`), dato('DNI', t.paciente?.d3 ? `terminado en ${t.paciente.d3}` : null),
          dato('Acompañante', d.acompNombre ? h('span', d.acompNombre, d.acompTel ? h('span', ' · ', h('a', { href: `tel:${String(d.acompTel).replace(/[^\d+]/g, '')}` }, d.acompTel)) : null) : null),
          receta.chip ? dato('Preparación', receta.chip) : null, dato('Recordatorio', t.recordatorio ? `Enviado ${fechaHora(t.recordatorio)}` : t.estado === 'confirmado' && !E.dentroDe48h(t, B().ahora()) ? 'Sale solo 48 h antes' : null),
          dato('Código', h('span.num', t.codigo)), dato(t.estado === 'suspendido' ? 'Por qué se suspendió' : 'Por qué cambió', t.motivo)),
        vivo ? h('button.btn-link.btn-peligro.tt-cancelar', { type: 'button', onclick: () => cancelarDesdeConsultorio(x, ctx) }, 'Cancelar turno') : null) : null);
  }
  function pintar() {
    const ab = estaAbierta(); el.classList.toggle('tt--abierta', ab);
    if (!ab) { el.replaceChildren(cabeza(false)); return; }
    const receta = recetaDelTurno(x, ctx), paso = pasoSiguiente(x, ctx, hoy, { ctls: todos, fc, receta, informe });
    const enBoton = !!paso.btn && paso.btn === receta.accion;
    el.replaceChildren(...[cabeza(true), h('div.tt-cuerpo', ...[
      vivoRiesgo(t) ? panelRiesgo(rg, { pre: t.pre, abierto: M.riesgo.get(k) ?? rg.nivel >= 3, alAbrir: (v) => M.riesgo.set(k, v), aviso: avisoFicha(ctx.indice?.[x.pac]?.re, rg) }) : null,
      graves.length ? h('div.tt-alerta', { role: 'note' }, icono('alerta', { tam: 20 }), h('ul', ...graves.map((a) => h('li', a)))) : null,
      lineaMotivos(t), notas.length ? h('p.tt-nota', h('strong', 'Tené en cuenta: '), notas.join(' · ')) : null,
      controles(paso.btn?.textContent),
      informe ? h('p.tt-informe', icono('okCirculo', { tam: 18 }), h('span', h('strong', 'Informado en LUMEN. '), textoControl(informe) ? `Próximo control: ${textoControl(informe)}.` : SIN_PLAZO.medico)) : null,
      informe ? decidirPlazo(x.pac, informe.id, ctx.seguimiento?.[x.pac], ctx.lumen?.[x.pac]) : null,
      t.informe && !informe ? resumenVigilancia(t, { chico: true }) : null,
      paso.btn || paso.nota ? h('div.tt-paso', paso.btn, paso.nota ? h('p.tt-paso-nota', paso.nota) : null) : null,
      mas(receta, enBoton, !!M.mas.get(k))].filter(Boolean))]);
  }
  pintar();
  return el;
}
/** Riesgo del paciente con lo que respondió al pedir ese turno. */
const riesgoTurno = (x) => evaluarRiesgo({ datos: x.t.datos || {}, edad: x.t.paciente?.edad ?? calcEdad(x.fila?.nac, new Date(B().ahora())), sexo: x.fila?.sx || null });
const vivoRiesgo = (t) => ['pedido', 'confirmado', 'admitido', 'suspendido'].includes(t.estado);
/** Lo que ya dice el riesgo no se repite como alerta suelta: quedan las alergias (salvo que el panel venga abierto y ya las muestre) y lo de la preparación. */
const alertasDe = (t, rg) => { const a = E.separarAlertas(t.alertas); return vivoRiesgo(t) && rg.nivel ? { graves: rg.nivel < 3 ? a.graves.filter((g) => /alergia/i.test(g)) : [], notas: a.notas.filter((n) => /^(Elegí vos|Preparación cambiada)/.test(n) || !/GLP-1/.test(n)) } : a; };
const avisoFicha = (re, rg) => (re?.n && re.n !== rg.nivel ? h('p.rg-falta', 'El paciente cambió su ficha después de pedir este turno. Ahora: ', luz(re.n, { chico: true }), '. El detalle está en «Más opciones» → «Ficha».') : null);

/** Los turnos del día en orden de horario; los terminados, al final. Hoy, el próximo ya viene abierto. */
function listaDia(ctx, lista, hoy) {
  if (!lista.length) return h('p.ayuda', 'Sin turnos ese día.');
  const por = lista.filter((x) => x.t.estado !== 'realizado'), fin = lista.filter((x) => x.t.estado === 'realizado');
  const listos = por.filter((x) => E.controlesTurno(x.t, { config: D.configCompleta(ctx.config), ahora: B().ahora() }).every((c) => c.estado === 'ok')).length;
  const sinInforme = fin.filter((x) => !x.t.informe && !informeDe(ctx.lumen?.[x.pac], x.t)).length;
  const n = (v, uno, mas) => `${v} ${v === 1 ? uno : mas}`;
  return h('div', h('p.tt-cuenta', [por.length ? n(por.length, 'por hacer', 'por hacer') : null, por.length && listos ? n(listos, 'con todo listo', 'con todo listo') : null, por.length - listos ? n(por.length - listos, 'con algo pendiente', 'con algo pendiente') : null, sinInforme ? n(sinInforme, 'sin informe', 'sin informe') : null].filter(Boolean).join(' · ') || 'Todos los estudios están hechos e informados.'),
    h('div.turnos-med', ...por.map((x, i) => tarjetaTurno(x, ctx, { abierta: i === 0 && M.dia === hoy }))),
    fin.length ? h('h4.tt-sub', `Terminados (${fin.length})`) : null, fin.length ? h('div.turnos-med', ...fin.map((x) => tarjetaTurno(x, ctx))) : null);
}

/** Desde la agenda: abre la tarjeta de ese paciente y la trae a la vista. */
function verTarjeta(x, ctx) {
  M.abiertos.set(x.id, true); ctx.render();
  setTimeout(() => { const t = document.querySelector(`.tt[data-turno="${x.id}"]`); t?.scrollIntoView({ behavior: 'smooth', block: 'center' }); t?.querySelector('.tt-cab')?.focus({ preventScroll: true }); }, 60);
}

/** Colores de sala para el médico: sobrios, uno por estudio (agenda y tarjeta). */
const SALA = { veda: ['#0369a1', '#0e7490'], vcc: ['#0f766e', '#047857'], doble: ['#4338ca', '#0f766e'], rsc: ['#0f766e', '#0e7490'] };
const colorSala = (tipo) => ({ '--c1': SALA[tipo]?.[0] || '#0369a1', '--c2': SALA[tipo]?.[1] || '#0e7490' });
/** El órgano que se estudia, dibujado: estómago (VEDA), marco colónico (VCC) o el tramo final (RSC). */
const ORGANO = {
  veda: 'M15 3v4.2c1-1.6 2.4-2.2 4-2.2 3.4 0 5 3 5 7 0 7-4 11-9.5 11-3 0-4.3-1.5-6.3-1.5-1.5 0-2.2 1-2.2 2.8M11 3v6c1.5 2 2 4 1 6-1 1.8-3 2-5 2-2.5 0-4 1.5-4 4.5',
  vcc: 'M7 23.5V10c0-2.8 1.7-4.5 4-4.5 1.6 0 2 1.3 3 1.3s1.4-1.3 3-1.3c2.3 0 4 1.7 4 4.5v8.5c0 3.6-6 1.7-6 5.5v2M4.8 13h2.2M4.8 18h2.2M21 11.5h2.2M21 16.5h2.2',
  rsc: 'M20 5v9c0 5-7 3-7 8v4M20 9h2.5M17.8 13h-2.5',
};
const organo = (tipo) => h('span.ag-org', ...(tipo === 'doble' ? ['veda', 'vcc'] : [tipo]).map((k) => h('svg', { viewBox: '0 0 28 28', 'aria-hidden': 'true' }, h('path', { d: ORGANO[k] || ORGANO.vcc, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))));
/** Lo que se lee a la derecha de cada turno: [palabra, tono]. */
const ESTADO_AG = { pedido: ['Por confirmar', 'aviso'], suspendido: ['Suspendido', 'peligro'], admitido: ['En sala', 'info'], realizado: ['Hecho', 'hecho'] };

/** Un horario tomado sin turno (quedó de uno borrado o cancelado a medias) no lo puede pedir nadie: se suelta con un toque. */
const botonLiberar = (ctx, dia, horas) => h('button.btn-link', { type: 'button', onclick: guardando(async () => { const n = await D.liberarCupos(dia, horas); toast(n ? 'Horario libre: ya se puede pedir' : 'Ese horario tiene un turno: no se tocó', n ? 'ok' : 'info'); }) }, horas.length > 1 ? 'Liberar horarios' : 'Liberar horario');

/** Agenda del día como tablero de sala: riel de horarios, órgano a estudiar, alerta clínica y si el paciente está listo. */
function grillaDia(ctx, dia, todos) {
  const ag = ctx.agenda?.[dia], cupos = E.cuposDe(ag), ahora = B().ahora(), hoy = hoyISO(ahora), cfg = D.configCompleta(ctx.config);
  if (!cupos.length) return null;
  const ocup = ctx.ocupacion?.[dia] || {}, porId = Object.fromEntries(todos.map((x) => [x.id, x]));
  const f = new Date(ahora), min = f.getHours() * 60 + f.getMinutes(), dura = +ag.minutos || 30;
  const tono = (x) => ESTADO_AG[x.t.estado]?.[1] || (E.controlesTurno(x.t, { config: cfg, ahora }).every((c) => c.estado === 'ok') ? 'ok' : 'falta');
  const filas = [];
  // También los turnos dados con otro horario o duración: si la fecha se volvió a abrir distinta, ya no caen justo en un cupo
  const tomados = new Set(E.cuposTomados(ag, ocup)), horas = [...new Set([...cupos.filter((c) => ocup[c] || !tomados.has(c)), ...Object.keys(ocup)])].sort();
  for (const c of horas) { const u = filas.at(-1); if (ocup[c] && u?.id === ocup[c]) u.cupos.push(c); else filas.push({ id: ocup[c] || null, cupos: [c] }); }
  const sueltos = new Set(E.cuposSueltos(ocup, dia, ctx.turnos)), libres = cupos.length - tomados.size;
  const fila = ({ id, cupos: cs }) => {
    const x = porId[id], c = cs[0], fin = E.aMin(cs.at(-1)) + dura, ya = dia === hoy && min >= E.aMin(c) && min < fin, paso = dia < hoy || (dia === hoy && min >= fin);
    const hora = h('span.ag-hora', h('strong.num', E.hora(c)), cs.length > 1 ? h('small', `a ${E.hora(E.deMin(fin))}`) : null, ya ? h('small.ag-ahora', 'Ahora') : null);
    if (!id) return h('div.celda.ag-fila.ag-fila--libre', { class: ya ? 'ag-fila--ya' : '', 'data-cupo': c }, hora, h('span.ag-punto'), h('span.ag-vacio', paso ? 'Sin turno' : 'Libre'));
    if (!x || sueltos.has(c)) return h('div.ag-fila.ag-fila--libre', hora, h('span.ag-punto'), h('span.ag-vacio', 'Tomado, sin turno ', botonLiberar(ctx, dia, cs)));
    const { t } = x, e = E.ESTUDIOS[t.tipo], tn = tono(x), ctls = E.controlesTurno(t, { config: cfg, ahora }), faltan = ctls.filter((k) => k.estado !== 'ok').length;
    const rg = riesgoCon(riesgoTurno({ ...x, fila: ctx.indice?.[x.pac] }), ctx.textos?.[x.pac]?.riesgo), graves = alertasDe(t, rg).graves.map((a) => a.split(/[:(]/)[0].trim()), motivo = E.textoMotivos(t.datos);
    const mueve = ['pedido', 'confirmado'].includes(t.estado) && t.fecha >= hoy;
    const palabra = ESTADO_AG[t.estado]?.[0] || (faltan ? `Falta${faltan > 1 ? 'n' : ''} ${faltan}` : 'Listo');
    const el = h(`button.celda.ag-fila.ag-fila--${tn}${mueve ? '.celda--mueve' : ''}`, { type: 'button', class: ya ? 'ag-fila--ya' : '', style: colorSala(t.tipo), 'aria-label': `${E.hora(c)}, ${t.paciente?.n || 'Paciente'}, ${e.nombre}, ${palabra}${graves.length ? `. Alerta: ${graves.join(', ')}` : ''}`, onclick: () => verTarjeta(x, ctx) },
      hora, organo(t.tipo),
      h('span.ag-pac', h('strong', t.paciente?.n || 'Paciente'), h('small', h('b', e.corto), t.paciente?.edad ? ` · ${t.paciente.edad} años` : '', motivo ? ` · ${motivo}` : ''),
        vivoRiesgo(t) && rg.nivel ? luz(rg.nivel, { chico: true }) : null,
        graves.length && t.estado !== 'realizado' ? h('small.ag-alerta', icono('alerta', { tam: 14 }), graves.join(' · ')) : null),
      h('span.ag-est', h('i', icono(tn === 'ok' || tn === 'hecho' ? 'ok' : tn === 'peligro' ? 'x' : tn === 'info' ? 'pulso' : 'reloj', { tam: 14 })), palabra));
    if (mueve) arrastrable(el, x, ctx, dia);
    return el;
  };
  return tarjeta(`Agenda del ${E.fechaLarga(dia)}`, { icono: 'calendario', seccion: 'endoscopia' },
    h('div.ag-dia', h('div.ag-barra', { 'aria-hidden': 'true' }, ...cupos.map((c) => h('i', { class: porId[ocup[c]] ? `ag-b--${tono(porId[ocup[c]])}` : '' }))),
      h('p.ag-cuenta', h('strong', `${cupos.length - libres} de ${cupos.length}`), ' horarios ocupados', libres ? ` · ${libres} libre${libres > 1 ? 's' : ''}` : ''),
      h('div.ag-riel', ...filas.map(fila))),
    h('p.ayuda', 'Tocá un paciente para abrir su tarjeta. Para moverlo, arrastralo a un horario libre o a otro día (en el celular, mantenelo apretado).'));
}

/** Arrastrar un turno en la agenda, con mouse o con el dedo. Al soltarlo abre «Cambiar día u hora» con lo elegido: nada cambia sin confirmar. */
function arrastrable(el, x, ctx, dia) {
  let ini = null, copia = null, espera = 0, sobre = null, paso = 0, cy = 0, movio = false;
  const libres = () => new Map(E.horariosLibres(ctx.agenda[dia], E.ocupacionSin(ctx.ocupacion?.[dia], x.id), x.t.tipo, { ahora: B().ahora(), fecha: dia, margen: 0 }).filter((l) => l.hora !== x.t.hora).map((l) => [l.hora, l]));
  const destino = (px, py) => document.elementFromPoint(px, py)?.closest('.celda[data-cupo], .dias--med .dia[data-dia]') || null;
  let puede = null;
  const correr = () => { // cerca del borde de la pantalla, acompaña
    if (!copia) return;
    const d = cy < 70 ? -9 : cy > innerHeight - 90 ? 9 : 0;
    if (d) scrollBy(0, d);
    paso = requestAnimationFrame(correr);
  };
  const empezar = (px, py) => {
    movio = true; puede = libres();
    copia = h('div.celda-copia', h('strong.num', E.hora(x.t.hora)), h('span', x.t.paciente?.n || 'Paciente'));
    document.body.append(copia); document.body.classList.add('arrastrando'); el.classList.add('celda--origen');
    for (const c of document.querySelectorAll('.celda[data-cupo]')) c.classList.toggle('celda--sirve', puede.has(c.dataset.cupo));
    mover(px, py); paso = requestAnimationFrame(correr);
  };
  const mover = (px, py) => {
    cy = py; copia.style.transform = `translate(${Math.min(px + 12, innerWidth - 190)}px, ${py - 58}px)`;
    const d = destino(px, py);
    if (d !== sobre) { sobre?.classList.remove('suelta-aca'); sobre = d && !(d.dataset.cupo && !puede.has(d.dataset.cupo)) && d.dataset.dia !== dia ? d : null; sobre?.classList.add('suelta-aca'); }
  };
  const fin = (px, py, soltar) => {
    clearTimeout(espera); ini = null;
    if (!copia) return;
    cancelAnimationFrame(paso); copia.remove(); copia = null;
    const d = soltar ? destino(px, py) : null;
    sobre?.classList.remove('suelta-aca'); sobre = null;
    document.body.classList.remove('arrastrando'); el.classList.remove('celda--origen');
    for (const c of document.querySelectorAll('.celda--sirve')) c.classList.remove('celda--sirve');
    setTimeout(() => { movio = false; }, 50);
    if (!d || d.dataset.dia === dia) return;
    if (d.dataset.cupo && !puede.has(d.dataset.cupo)) { toast(x.t.tipo === 'doble' ? 'Ahí no entra: VEDA + VCC necesita dos horarios seguidos libres.' : 'Ese horario ya pasó o no está disponible.', 'aviso', 5000); return; }
    if (d.dataset.dia && d.disabled) return;
    cambiarHorario(x, ctx, d.dataset.cupo ? { f: dia, hora: d.dataset.cupo } : { f: d.dataset.dia });
  };
  el.addEventListener('click', (e) => { if (movio) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  el.addEventListener('dragstart', (e) => e.preventDefault());
  el.addEventListener('mousedown', (e) => {
    if (e.button) return;
    ini = [e.clientX, e.clientY];
    const mv = (v) => { if (!ini) return; if (copia) mover(v.clientX, v.clientY); else if (Math.hypot(v.clientX - ini[0], v.clientY - ini[1]) > 6) empezar(v.clientX, v.clientY); };
    const up = (v) => { quitar(); fin(v.clientX, v.clientY, true); }, esc = (v) => { if (v.key === 'Escape') { quitar(); fin(0, 0, false); } };
    const quitar = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); removeEventListener('keydown', esc); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up); addEventListener('keydown', esc);
  });
  // Con el dedo: mantener apretado; si se mueve antes, es para deslizar la pantalla
  el.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1) { fin(0, 0, false); return; }
    const p = e.touches[0]; ini = [p.clientX, p.clientY]; clearTimeout(espera);
    espera = setTimeout(() => { if (ini) { navigator.vibrate?.(15); empezar(...ini); } }, 380);
  }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    const p = e.touches[0];
    if (copia) { e.preventDefault(); mover(p.clientX, p.clientY); } else if (ini && Math.hypot(p.clientX - ini[0], p.clientY - ini[1]) > 10) { clearTimeout(espera); ini = null; }
  }, { passive: false });
  el.addEventListener('touchend', (e) => { const p = e.changedTouches[0]; if (copia) e.preventDefault(); fin(p.clientX, p.clientY, true); });
  el.addEventListener('touchcancel', () => fin(0, 0, false));
  el.addEventListener('contextmenu', (e) => { if (copia || ini) e.preventDefault(); });
}

function listaEsperaMedico(ctx) {
  const lista = Object.entries(ctx.esperas || {}).sort((a, b) => (a[1].creado || 0) - (b[1].creado || 0));
  if (!lista.length) return null;
  const ahora = B().ahora();
  return tarjeta(`Lista de espera (${lista.length})`, { icono: 'reloj', seccion: 'endoscopia' },
    h('p.ayuda', `Cada lugar que se libera se le ofrece por correo al primero de la lista; tiene ${E.HORAS_OFERTA} h para tomarlo y después pasa al siguiente.`),
    h('ol.espera-lista', ...lista.map(([pac, e]) => h('li',
      h('strong', ctx.indice?.[pac]?.n || 'Paciente'),
      h('span', `${E.ESTUDIOS[e.tipo]?.corto || e.tipo}${e.antesDe ? ` · quiere adelantar su turno del ${E.fechaCorta(e.antesDe)}` : ' · sin turno'} · desde ${fecha(e.creado)}`),
      e.oferta?.vence > ahora ? chip(`Oferta: ${E.fechaCorta(e.oferta.fecha)} ${E.hora(e.oferta.hora)} (vence ${fechaHora(e.oferta.vence)})`, 'info', 'campana') : chip('Esperando lugar', 'neutro')))));
}

/** Solo demo: hace lo mismo que el servidor cada hora (recordatoriosEndo_ y avisarEspera_ en Codigos.gs) y muestra los correos. */
async function simularServidor(ctx) {
  const ofertas = await D.repartirOfertas({ esperas: ctx.esperas, agenda: ctx.agenda, ocupacion: ctx.ocupacion, ahora: B().ahora() });
  for (const o of ofertas) buzonDemo({ tipo: 'espera', t: null, secciones: [['Se liberó un lugar', [`${E.ESTUDIOS[o.oferta.tipo].nombre}: ${E.fechaLarga(o.oferta.fecha)} a las ${E.hora(o.oferta.hora)}.`, `Te lo ofrecemos primero a vos: entrá a Metria → Endoscopia → «Tomar este lugar» antes del ${fechaHora(o.oferta.vence)}.`]]], email: ctx.indice?.[o.pac]?.n });
  if (ofertas.length) toast(`${ofertas.length} lugar${ofertas.length > 1 ? 'es' : ''} ofrecido${ofertas.length > 1 ? 's' : ''} a la lista de espera`, 'ok', 5000);
  await simularRecordatorios(ctx, !!ofertas.length);
}

async function simularRecordatorios(ctx, silencioso = false) {
  const ahora = B().ahora();
  const pend = listaTurnos(ctx.turnos).filter((x) => E.dentroDe48h(x.t, ahora) && !x.t.recordatorio);
  if (!pend.length) { if (!silencioso) toast('No hay recordatorios pendientes (se mandan 48 h antes) ni lugares libres para ofrecer', 'info', 5000); return; }
  for (const x of pend) {
    await B().actualizar('', { [`turnosEndo/${x.pac}/${x.id}/recordatorio`]: B().TS, [`turnosEndo/${x.pac}/${x.id}/historial/${B().nuevaClave()}`]: { cuando: B().TS, que: 'Recordatorio enviado por correo (48 h antes)', por: 'sistema' } });
    await mandarCorreo({ tipo: 'recordatorio', uid: x.pac, t: x.t, id: x.id, docs: docsDe(x, ctx), paciente: x.t.paciente?.n, config: ctx.config, email: 'correo del paciente' });
  }
  toast(`${pend.length} recordatorio${pend.length > 1 ? 's' : ''} enviado${pend.length > 1 ? 's' : ''}`, 'ok');
}

async function suspender(x, ctx) {
  const motivo = h('input', { type: 'text', maxlength: 200, placeholder: 'Ej.: equipo en mantenimiento, preparación inadecuada…', id: 'endo-motivo' });
  const m = modal({
    titulo: 'Suspender y reprogramar', ancho: 520,
    cuerpo: h('div', h('p', `El turno de ${x.t.paciente?.n} pasa automáticamente al próximo día con lugar y le llega el correo en el momento. Si no hay lugar, queda suspendido, le avisamos y se reprograma solo cuando abras una fecha. Para elegir vos el horario, usá «Cambiar día u hora».`),
      h('div.campo', h('label', { for: 'endo-motivo' }, 'Motivo (lo ve el paciente)'), motivo)),
    acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Volver'),
      h('button.btn.btn--primario', { type: 'button', onclick: async (e) => {
        e.target.disabled = true;
        try {
          const nuevo = await D.suspenderYReprogramar(x.pac, x.id, x.t, { agenda: ctx.agenda, ocupacion: JSON.parse(JSON.stringify(ctx.ocupacion || {})), motivo: motivo.value, ahora: B().ahora() });
          m.cerrar();
          if (nuevo) toast(`Reprogramado para el ${E.fechaCorta(nuevo.fecha)} a las ${E.hora(nuevo.hora)}`, 'ok', 6000);
          else toast('Suspendido: no hay lugar libre. Se reprograma solo al abrir una fecha.', 'info', 7000);
          // Si ya estaba suspendido y sigue sin lugar, no se le repite el mismo correo
          if (nuevo || x.t.estado !== 'suspendido') await avisarMovido({ ...x, t: { ...x.t, motivo: motivo.value.trim() || 'Suspendido por el consultorio' } }, nuevo, ctx);
        } catch (er) { console.error(er); toast('No se pudo suspender', 'error'); e.target.disabled = false; }
      } }, 'Suspender y reprogramar')],
  });
}

/* ---------- Envíos: revisar, editar y aprobar lo que recibe el paciente ---------- */
const turnoDe = (ctx, e) => (e.pac && e.turno ? ctx.turnos?.[e.pac]?.[e.turno] || null : null);
function imprimirEnvio(e, ctx) { imprimir(hojaEnvio(e, { t: turnoDe(ctx, e), config: ctx.config }), `${e.paciente || 'paciente'} - ${TIT_ENVIO[e.tipo] || 'documento'}`); }

function tabEnvios(ctx) {
  const lista = Object.entries(ctx.envios || {}).sort((a, b) => (a[1].estado === 'pendiente' ? 0 : 1) - (b[1].estado === 'pendiente' ? 0 : 1) || (b[1].creado || 0) - (a[1].creado || 0));
  const unicos = D.pendientesUnicos(ctx.envios, ctx.turnos);
  const gemelosDe = Object.fromEntries(unicos.map((u) => [u.id, u.gemelos]));
  const pend = unicos.map((u) => [u.id, u.e]);
  const limite = B().ahora() - DIAS_ORDENES * 86400000;
  const ordEnv = lista.filter(([, e]) => e.tipo === 'ordenes' && e.estado === 'enviado' && (e.cerrado || e.creado || 0) > limite)
    .sort((a, b) => (b[1].cerrado || 0) - (a[1].cerrado || 0));
  const hechos = lista.filter(([, e]) => e.estado !== 'pendiente' && e.tipo !== 'ordenes').slice(0, 15);
  const dniDe = (e) => (e.receta?.dni ? Number(e.receta.dni).toLocaleString('es-AR') : ctx.indice?.[e.pac]?.d3 ? `···${ctx.indice[e.pac].d3}` : 's/d');
  const filaOrden = ([id, e]) => {
    const ords = ordenesDeEnvio(e);
    const quedan = Math.max(0, Math.ceil(((e.cerrado || e.creado || 0) + DIAS_ORDENES * 86400000 - B().ahora()) / 86400000));
    const nombre = e.receta ? `${e.receta.apellido}, ${e.receta.nombre}` : e.paciente || 'Paciente';
    const perfil = e.receta ? { apellido: e.receta.apellido, nombre: e.receta.nombre, dni: e.receta.dni } : { apellido: e.paciente || 'Paciente', nombre: '', dni: '' };
    const datosR = { cobertura: e.receta?.cobertura || '', afiliado: e.receta?.afiliado || '' };
    return h('details.ord-env',
      h('summary.ord-env-fila',
        h('span.envio-ico', icono('texto', { tam: 18 })),
        h('span.ord-env-quien', h('strong', nombre), h('small', `DNI ${dniDe(e)} · ${e.reenvioDe ? 'corregidas y reenviadas' : 'enviadas'} el ${fechaHora(e.cerrado || e.creado)}`)),
        h('span.ord-env-n', `${ords.length} ${ords.length === 1 ? 'orden' : 'órdenes'}`),
        h('span.ord-env-flecha', { 'aria-hidden': 'true' }, '›')),
      h('div.ord-env-cuerpo',
        ...ords.map((o, i) => h('article.ord-env-orden',
          h('header', h('strong', `${i + 1}. ${o.titulo}`),
            h('button.btn.btn--suave', { type: 'button', onclick: () => imprimir(hojaOrdenes([o], { perfil, datos: datosR, config: ctx.config }), `${nombre} - ${o.titulo}`) }, icono('pdf', { tam: 15 }), 'Ver PDF de esta orden')),
          h('div.orden-rp', h('span.orden-rp-sig', 'Rp/'), h('ul', ...o.rp.map((x) => h('li', x)))),
          o.dx ? h('p.ord-env-dx', h('strong', 'Diagnóstico: '), o.dx) : null)),
        h('div.ord-env-acc',
          h('button.btn.btn--suave', { type: 'button', onclick: () => editarEnvio(id, e, ctx, { reenviar: true }) }, icono('editar', { tam: 15 }), 'Editar y reenviar'),
          h('small.ord-env-borra', `Se borra sola en ${quedan} ${quedan === 1 ? 'día' : 'días'} (a los ${DIAS_ORDENES} días del envío).`))));
  };
  const cfg = D.configCompleta(ctx.config);
  const item = ([id, e]) => h(`article.envio.envio--${e.estado}`,
    h('div.envio-ico', icono(e.tipo === 'ordenes' ? 'texto' : 'ticket', { tam: 20 })),
    h('div.envio-info',
      h('strong', e.paciente || 'Paciente'),
      h('span', TIT_ENVIO[e.tipo] || e.tipo),
      h('small', `${e.codigo ? e.codigo + ' · ' : ''}${e.ticket ? e.ticket.fecha + ' ' + e.ticket.hora + ' h · ' : ''}preparado ${fechaHora(e.creado)}${e.editado ? ' · editado' : ''}${gemelosDe[id]?.length ? ` · pedido ${gemelosDe[id].length + 1} veces: va uno solo` : ''}`)),
    h('div.envio-estado', chip({ pendiente: 'Para revisar', enviado: 'Enviado', descartado: 'Descartado' }[e.estado] || e.estado, { pendiente: 'aviso', enviado: 'ok', descartado: 'neutro' }[e.estado] || 'neutro')),
    h('div.botones.envio-acc',
      h('button.btn.btn--suave', { type: 'button', onclick: () => imprimirEnvio(e, ctx) }, icono('pdf', { tam: 15 }), 'Ver PDF'),
      h('button.btn.btn--suave', { type: 'button', onclick: () => wordEnvio(e, { config: ctx.config }) }, icono('texto', { tam: 15 }), 'Word'),
      e.estado === 'pendiente' ? [
        h('button.btn.btn--suave', { type: 'button', onclick: () => editarEnvio(id, e, ctx) }, icono('editar', { tam: 15 }), 'Editar'),
        turnoDe(ctx, e)?.estado === 'pedido'
          ? h('button.btn.btn--primario', { type: 'button', onclick: (ev) => confirmarPedido({ pac: e.pac, id: e.turno, t: turnoDe(ctx, e) }, ctx, ev.currentTarget) }, icono('ok', { tam: 15 }), 'Confirmar turno y enviar')
          : h('button.btn.btn--primario', { type: 'button', onclick: (ev) => aprobarEnvio(id, e, ctx, ev.currentTarget, gemelosDe[id] || []) }, icono('ok', { tam: 15 }), 'Aprobar y enviar'),
        turnoDe(ctx, e)?.estado === 'pedido' ? null : h('button.btn-link', { type: 'button', onclick: async () => { if (await confirmar({ titulo: 'Descartar envío', texto: 'No se le manda nada al paciente. El turno sigue igual.', si: 'Descartar', peligro: true })) { await D.descartarEnvio(id); await D.cerrarGemelos(gemelosDe[id] || []); toast('Envío descartado', 'ok'); } } }, 'Descartar'),
      ] : null));
  return h('div.endo-med',
    aviso('info', h('span', 'Acá ves, antes de confirmar un turno, la preparación y el consentimiento que va a recibir el paciente: miralos en PDF o Word y editalos si hace falta. «Confirmar turno y enviar» valida el turno y manda el correo. Los cambios de horario, las suspensiones y las cancelaciones le llegan en el momento, sin pasar por acá. Las órdenes del prequirúrgico salen solas (el paciente ya las imprime con tu firma) y quedan abajo, en «Órdenes enviadas», 30 días. Los recordatorios de 48 h y los avisos de la lista de espera salen solos con el texto de tus plantillas (Configuración).')),
    tarjeta(`Para revisar (${pend.length})`, { icono: 'campana', seccion: 'endoscopia' }, pend.length ? h('div.envios', ...pend.map(item)) : vacio('okCirculo', 'Nada pendiente', 'Cuando un paciente pida un turno, lo vas a ver acá.')),
    tarjeta(`Órdenes enviadas (${ordEnv.length})`, { icono: 'texto', seccion: 'endoscopia' },
      ordEnv.length ? h('div.ord-envs', ...ordEnv.map(filaOrden)) : vacio('texto', 'Sin órdenes enviadas', `Las órdenes que apruebes quedan acá ${DIAS_ORDENES} días, con el nombre y el DNI del paciente.`)),
    hechos.length ? tarjeta('Últimos envíos', { icono: 'reloj', seccion: 'endoscopia' }, h('div.envios', ...hechos.map(item))) : null);
}

function editarEnvio(id, e, ctx, { reenviar = false } = {}) {
  const secs = JSON.parse(JSON.stringify(reenviar ? unRp(e.secciones) : e.secciones || []));
  const caja = h('div.editor-envio');
  const pintar = () => caja.replaceChildren(...secs.map((s, i) => h('fieldset.ed-sec',
    h('div.ed-cab', h('input', { type: 'text', value: s[0], maxlength: 120, 'aria-label': 'Título de la sección', oninput: (ev) => { s[0] = ev.target.value; } }),
      h('button.btn-icono', { type: 'button', 'aria-label': 'Quitar sección', title: 'Quitar sección', onclick: () => { secs.splice(i, 1); pintar(); } }, icono('basura', { tam: 16 }))),
    h('textarea', { rows: Math.min(12, Math.max(3, s[1].length + 1)), 'aria-label': 'Texto (un renglón por punto)', value: s[1].join('\n'), oninput: (ev) => { s[1] = ev.target.value.split('\n').map((x) => x.trim()).filter(Boolean); } }))),
    h('button.btn.btn--suave', { type: 'button', onclick: () => { secs.push(['Nota del médico', ['']]); pintar(); } }, icono('mas', { tam: 15 }), 'Agregar una nota del médico'));
  pintar();
  const m = modal({
    titulo: `Editar · ${e.paciente || 'Paciente'}`, ancho: 860, clase: 'modal--texto',
    cuerpo: h('div', h('p.ayuda', 'Cada renglón es un punto de la lista. Los cambios valen solo para este paciente; para cambiar el texto de todos, usá las plantillas en Configuración.'),
      reenviar ? h('p.ayuda', h('strong', 'Órdenes: '), 'cada sección cuyo título empieza con «Orden:» sale como una receta en su propio PDF. «Rp/» va una sola vez arriba; el renglón que empieza con «Diagnóstico:» va como diagnóstico.') : null, caja),
    acciones: reenviar ? [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Cancelar'),
      h('button.btn.btn--primario', { type: 'button', onclick: async (ev) => {
        const btn = ev.currentTarget; // después del await, currentTarget queda vacío
        const listas = secs.filter((x) => x[0].trim() && x[1].length);
        if (!listas.some((x) => /^Orden: /.test(x[0]))) { toast('Tiene que quedar al menos una sección «Orden: …»', 'error', 5000); return; }
        if (!(await confirmar({ titulo: 'Reenviar las órdenes', icono: 'campana', si: 'Reenviar al paciente', texto: `Se le mandan otra vez por correo a ${e.paciente || 'el paciente'}, con tus cambios, una receta por PDF.` }))) return;
        btn.disabled = true;
        if (await reenviarOrdenes(id, e, listas, ctx)) m.cerrar(); else btn.disabled = false;
      } }, icono('campana', { tam: 15 }), 'Reenviar al paciente')] : [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Cancelar'),
      h('button.btn.btn--primario', { type: 'button', onclick: async () => { await D.guardarEdicionEnvio(id, secs.filter((s) => s[0].trim() && s[1].length)); m.cerrar(); toast('Cambios guardados: revisalo en PDF antes de aprobar', 'ok', 5000); } }, icono('ok', { tam: 16 }), 'Guardar cambios')],
  });
}

/** El médico corrige unas órdenes ya enviadas y se las vuelve a mandar al paciente (casos especiales). */
async function reenviarOrdenes(id, e, secciones, ctx) {
  const { estado, creado, por, email, editado, cerrado, auto, reenvioDe, ...datos } = e;
  let nuevo = null;
  try { nuevo = await D.encolarEnvio({ ...datos, secciones, email: email || null, reenvioDe: id }); }
  catch (er) { console.warn(er); toast('No se pudo preparar el reenvío', 'error'); return false; }
  const r = await D.enviarCorreo({ ...datos, secciones }).catch((er) => { console.warn(er); return { error: true }; });
  if (r?.error) { toast('No se pudo enviar: quedó en «Para revisar» para que lo intentes de nuevo.', 'error', 7000); return true; }
  if (r?.demo) buzonDemo({ tipo: 'ordenes', secciones, paciente: e.paciente, config: ctx.config, email });
  await D.marcarEnviado(nuevo, e);
  toast('Órdenes corregidas y reenviadas al paciente', 'ok');
  return true;
}

async function aprobarEnvio(id, e, ctx, btn, gemelos = []) {
  if (!(await confirmar({ titulo: 'Aprobar y enviar', icono: 'campana', si: 'Enviar al paciente', texto: `Se le manda por correo a ${e.paciente || 'el paciente'} «${TIT_ENVIO[e.tipo] || e.tipo}» tal como lo ves en el PDF.` }))) return;
  btn.disabled = true;
  if (!(await mandarEnvio(id, e, ctx, gemelos))) btn.disabled = false;
}
/** Manda un envío ya revisado y lo cierra. Si falla, sigue en «Para revisar» para reintentar. */
async function mandarEnvio(id, e, ctx, gemelos = [], t = turnoDe(ctx, e), receta = null) {
  const { estado, creado, por, email, editado, ...datos } = e;
  if (AVISOS_CORTOS.includes(e.tipo)) datos.ticket = null;
  datos.secciones = [...conAutorizar(datos.secciones, e.tipo, t), ...(t && ['turno', 'reprogramado'].includes(e.tipo) ? seccionOrden(receta || recetaDe(ctx.recetas?.[e.pac], e.turno)?.r, t) : [])];
  const qr = e.codigo && !AVISOS_CORTOS.includes(e.tipo) ? await qrPNG(urlTurno(e.codigo)).catch(() => null) : null;
  const r = await D.enviarCorreo({ ...datos, secciones: unRp(datos.secciones), qr }).catch((er) => { console.warn(er); return { error: true }; });
  if (r?.error) { toast('El correo no salió. Quedó en Endoscopia → Envíos: probá de nuevo desde ahí.', 'error', 9000); return false; }
  if (r?.demo) buzonDemo({ tipo: e.tipo, t: AVISOS_CORTOS.includes(e.tipo) ? null : t, codigo: e.codigo, secciones: unRp(datos.secciones), paciente: e.paciente, config: ctx.config, email: e.email });
  await D.marcarEnviado(id, e);
  await D.cerrarGemelos(gemelos);
  toast(r?.cola ? 'Quedó en espera: hoy se llenó el cupo de correos de Google y sale solo apenas haya lugar.' : 'Enviado al paciente', r?.cola ? 'info' : 'ok', r?.cola ? 9000 : undefined);
  return true;
}

/** Ejemplo de lo que recibe un paciente, para revisar las plantillas antes de usarlas. */
function envioDeEjemplo(tipo, ctx, cfgActual) {
  const ahora = B().ahora();
  const fecha = E.fechasAbiertas(ctx.agenda, { ahora })[0] || E.diaISO(ahora + 7 * 86400000);
  const t = { tipo, fecha, hora: '0900', codigo: 'MTR-EJEM-PL42', estado: 'confirmado', reprogramaciones: 0, cupos: ['0900'] };
  const paciente = { nombre: 'Paciente', apellido: 'De Ejemplo', dni: '30123456', fechaNac: '1970-05-10' };
  const docs = E.documentos({ paciente, turno: t, datos: { antecedentes: {} }, config: cfgActual });
  const cfg = D.configCompleta(cfgActual);
  return { t, envio: { tipo: 'turno', estado: 'pendiente', paciente: 'Paciente De Ejemplo', codigo: t.codigo, secciones: seccionesDe({ docs, t }),
    ticket: { estudio: E.ESTUDIOS[tipo].nombre, fecha: E.fechaLarga(fecha), hora: E.hora(t.hora), presentarse: docs.presentarse, lugar: `${cfg.lugar.nombre}${cfg.lugar.direccion ? ', ' + cfg.lugar.direccion : ''}` } } };
}

function tabAgenda(ctx) {
  const cfg = D.configCompleta(ctx.config);
  const ahora = B().ahora();
  const st = { fecha: E.primerDiaPaciente(ahora), desde: '08:00', hasta: '12:00', minutos: String(cfg.minutos || 30), repetir: '1' };
  const f = (etq, k, props) => { const c = campo(etq, { ...props, value: st[k] }); c.querySelector('input,select').addEventListener('input', (e) => { st[k] = e.target.value; }); c.querySelector('select')?.addEventListener('change', (e) => { st[k] = e.target.value; }); return c; };
  const btn = h('button.btn.btn--primario', { type: 'button' }, icono('mas', { tam: 16 }), 'Abrir fecha');
  btn.onclick = async () => {
    if (!st.fecha || st.fecha < hoyISO(ahora)) { toast('Elegí una fecha desde hoy', 'error'); return; }
    if (E.aMin(st.hasta.replace(':', '')) <= E.aMin(st.desde.replace(':', ''))) { toast('El horario de fin tiene que ser después del inicio', 'error'); return; }
    btn.disabled = true;
    const semanas = Math.max(1, Math.min(12, +st.repetir || 1));
    const ag = { ...ctx.agenda };
    for (let i = 0; i < semanas; i++) {
      const fe = E.diaISO(new Date(`${st.fecha}T12:00:00`).getTime() + i * 7 * 86400000);
      await D.abrirFecha(fe, st);
      ag[fe] = { desde: st.desde.replace(':', ''), hasta: st.hasta.replace(':', ''), minutos: +st.minutos };
    }
    const hechos = await D.asignarSuspendidos({ agenda: ag, ocupacion: JSON.parse(JSON.stringify(ctx.ocupacion || {})), turnos: ctx.turnos, ahora });
    toast(`${semanas === 1 ? 'Fecha abierta' : `${semanas} fechas abiertas`}${hechos.length ? ` · ${hechos.length} turno(s) suspendido(s) reprogramado(s)` : ''}`, 'ok', 6000);
    for (const x of hechos) await avisarMovido(x, x.nuevo, ctx);
    btn.disabled = false;
  };
  const fechas = Object.keys(ctx.agenda || {}).filter((fe) => fe >= hoyISO(ahora)).sort();
  return h('div.endo-med',
    tarjeta('Abrir una fecha para turnos', { icono: 'calendario', seccion: 'endoscopia' },
      h('div.grid-form',
        f('Fecha', 'fecha', { type: 'date', min: hoyISO(ahora) }), f('Desde', 'desde', { type: 'time', step: 300 }), f('Hasta', 'hasta', { type: 'time', step: 300 }),
        f('Duración de cada cupo', 'minutos', { type: 'select', opciones: [['20', '20 min'], ['30', '30 min'], ['40', '40 min'], ['45', '45 min'], ['60', '60 min']] }),
        f('Repetir', 'repetir', { type: 'select', opciones: [['1', 'Solo esa fecha'], ['4', 'Mismo día 4 semanas'], ['8', 'Mismo día 8 semanas'], ['12', 'Mismo día 12 semanas']] })),
      h('p.ayuda', 'El turno simple (VEDA o VCC) usa 1 cupo; el doble (VEDA + VCC), 2 cupos seguidos. Al abrir fechas, los turnos suspendidos se reprograman solos.'),
      h('p.ayuda', `Los pacientes piden con al menos ${E.DIAS_ANTICIPACION} días de anticipación: hoy ven las fechas desde el ${E.fechaLarga(E.primerDiaPaciente(ahora))}. En una fecha más cercana el lugar lo das vos, con «Cambiar día u hora» en un turno ya pedido.`),
      h('div.botones', btn)),
    tarjeta('Fechas abiertas', { icono: 'ticket', seccion: 'endoscopia' },
      fechas.length ? h('ul.agenda-lista', ...fechas.map((fe) => {
        const dia = ctx.agenda[fe];
        const cupos = E.cuposDe(dia);
        const ocup = E.cuposTomados(dia, ctx.ocupacion?.[fe]).length, sueltos = E.cuposSueltos(ctx.ocupacion?.[fe], fe, ctx.turnos);
        return h('li', { class: dia.cerrada ? 'cerrada' : '' },
          h('div', h('strong', E.fechaLarga(fe)), h('small', dia.cerrada ? 'Cerrada' : `${E.hora(dia.desde)} a ${E.hora(dia.hasta)} · cupos de ${dia.minutos} min`)),
          dia.cerrada ? chip('Cerrada', 'neutro') : h('div.agenda-barra', { title: `${ocup} de ${cupos.length} cupos ocupados` }, h('i', { style: { width: `${cupos.length ? (ocup / cupos.length) * 100 : 0}%` } }), h('span.num', `${ocup}/${cupos.length}`)),
          dia.cerrada ? null : h('button.btn.btn--suave', { type: 'button', onclick: async () => {
            if (!(await confirmar({ titulo: 'Cerrar fecha', texto: `Se cierra el ${E.fechaLarga(fe)}. ${ocup ? 'Los turnos de ese día se suspenden y se reprograman solos para el próximo día con lugar (les llega el correo).' : 'No tiene turnos.'}`, si: 'Cerrar fecha', peligro: true }))) return;
            const movidos = await D.cerrarFecha(fe, { agenda: ctx.agenda, ocupacion: JSON.parse(JSON.stringify(ctx.ocupacion || {})), turnos: ctx.turnos, ahora });
            toast(`Fecha cerrada${movidos.length ? ` · ${movidos.filter((m) => m.nuevo).length} reprogramado(s), ${movidos.filter((m) => !m.nuevo).length} suspendido(s)` : ''}`, 'ok', 7000);
            for (const x of movidos) await avisarMovido({ ...x, t: { ...x.t, motivo: 'El consultorio cerró la agenda de ese día' } }, x.nuevo, ctx);
          } }, 'Cerrar'),
          sueltos.length ? h('div.cupo-suelto', h('span', `${sueltos.map(E.hora).join(' y ')} h: figura${sueltos.length > 1 ? 'n' : ''} tomado${sueltos.length > 1 ? 's' : ''}, pero no ${sueltos.length > 1 ? 'tienen' : 'tiene'} ningún turno.`), botonLiberar(ctx, fe, sueltos)) : null);
      })) : h('p.ayuda', 'No hay fechas abiertas.')));
}

function tabAdmision(ctx) {
  const res = h('div.admision-res');
  const input = h('input.admision-input', { type: 'text', placeholder: 'MTR-XXXX-XXXX', autocomplete: 'off', autocapitalize: 'characters', 'aria-label': 'Código del turno', value: M.buscar });
  const buscar = (txt) => {
    const m = String(txt).match(/MTR-?[0-9A-Z]{4}-?[0-9A-Z]{4}/i);
    const c = E.normalizarCodigo(m ? m[0] : txt);
    input.value = c; M.buscar = c;
    const x = listaTurnos(ctx.turnos).find((y) => y.t.codigo === c);
    res.replaceChildren(x ? h('div', ticket(x.t, { config: ctx.config, paciente: x.t.paciente?.n, chico: true }), tarjetaTurno(x, ctx, { abierta: true }), selloConsentimiento(x.t))
      : aviso('peligro', E.codigoValido(c) ? 'No hay ningún turno con ese código.' : 'El código tiene el formato MTR-XXXX-XXXX.'));
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') buscar(input.value); });
  let lector = null;
  const camara = puedeEscanear() ? h('button.btn.btn--suave', { type: 'button', onclick: () => {
    lector?.detener();
    lector = lectorQR((txt) => { cam.replaceChildren(); buscar(txt); });
    cam.replaceChildren(lector.el);
  } }, icono('qr', { tam: 16 }), 'Escanear con la cámara') : null;
  const foto = h('label.btn.btn--suave.subir-firma', icono('imagen', { tam: 16 }), 'Sacar foto del QR',
    h('input', { type: 'file', accept: 'image/*', capture: 'environment', onchange: async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { const txt = await leerQRImagen(f); if (txt) buscar(txt); else toast('No se encontró un QR en la foto. Probá más cerca y con luz.', 'error'); }
      catch { toast('No se pudo leer la foto', 'error'); }
      e.target.value = '';
    } }));
  const cam = h('div');
  if (M.buscar) queueMicrotask(() => buscar(M.buscar));
  return h('div.endo-med',
    tarjeta('Buscar por el ticket del paciente', { icono: 'qr', seccion: 'endoscopia' },
      h('p.ayuda', 'Escaneá el QR o escribí el código para ver el turno. Autorizar y admitir al paciente lo hace solo Admisión y Egresos, con su clave.'),
      h('div.admision-busca', input, h('button.btn.btn--primario', { type: 'button', onclick: () => buscar(input.value) }, icono('buscar', { tam: 16 }), 'Buscar'), camara, foto),
      cam, res));
}

function tarjetaClaveAdmision(ctx) {
  const desde = ctx.config?.claveAdmision;
  const clave = h('input', { id: 'cfg-adm', type: 'text', maxlength: 40, autocomplete: 'off', placeholder: 'Al menos 6 letras o números', oninput: () => { btn.disabled = clave.value.trim().length < 6; } });
  const btn = h('button.btn.btn--suave', { type: 'button', disabled: true, onclick: async () => {
    btn.disabled = true;
    try { await D.guardarClaveAdmision(clave.value); toast('Clave de Admisión guardada. Pasásela al sector.', 'ok'); clave.value = ''; }
    catch (e) { console.error(e); toast('No se pudo guardar la clave. Revisá la conexión.', 'error'); btn.disabled = false; }
  } }, 'Guardar la clave');
  return tarjeta('Clave de Admisión y Egresos', { icono: 'escudo', seccion: 'endoscopia' },
    h('p', 'Con esta clave, Admisión escanea el QR del turno con el celular y toca «Autorizar el estudio»: el turno pasa a «En condiciones». No necesitan usuario ni ven datos médicos.'),
    h('div.campo', h('label', { for: 'cfg-adm' }, desde ? 'Cambiar la clave' : 'Elegí la clave'), clave),
    h('p.ayuda', desde ? `Hay una clave guardada desde el ${fechaHora(desde)}. Por seguridad no se puede ver: si la olvidaste, elegí otra.` : 'Todavía no hay clave: Admisión no puede autorizar hasta que la elijas.'), btn);
}

function tabConfig(ctx) {
  const cfg = D.configCompleta(ctx.config);
  const st = JSON.parse(JSON.stringify(cfg));
  const f = (etq, ruta, props = {}, extra) => {
    const [a, b] = ruta.split('.');
    const c = campo(etq, { ...props, value: b ? st[a][b] : st[a] }, extra);
    const el = c.querySelector('input,select');
    const set = (e) => { if (b) st[a][b] = e.target.value; else st[a] = e.target.value; };
    el.addEventListener('input', set); el.addEventListener('change', set);
    return c;
  };
  const firmaPrev = h('div.firma-prev', st.medico.firma ? h('img', { src: st.medico.firma, alt: 'Firma actual' }) : h('small', 'Sin firma cargada'));
  const firma = panelFirma();
  const archivo = h('input', { type: 'file', accept: 'image/png,image/jpeg', onchange: async (e) => {
    const file = e.target.files[0]; if (!file) return;
    const img = new Image(); img.src = URL.createObjectURL(file); await img.decode();
    const k = Math.min(1, 420 / img.width); const cv = document.createElement('canvas'); cv.width = img.width * k; cv.height = img.height * k;
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    st.medico.firma = cv.toDataURL('image/png'); firmaPrev.replaceChildren(h('img', { src: st.medico.firma, alt: 'Firma nueva' }));
  } });
  const autoriza = h('input', { type: 'checkbox', checked: !!st.autorizaOrdenes });
  const btn = h('button.btn.btn--primario.btn--grande', { type: 'button' }, icono('ok', { tam: 16 }), 'Guardar configuración');
  btn.onclick = async () => {
    if (!firma.vacia()) st.medico.firma = firma.png();
    st.autorizaOrdenes = autoriza.checked;
    st.validez = Object.fromEntries(Object.entries(st.validez).map(([k, v]) => [k, Math.max(7, Math.min(365, +v || E.VALIDEZ_DEFECTO[k]))]));
    st.minutos = +st.minutos || 30;
    if (st.autorizaOrdenes && (!st.medico.nombre || !st.medico.firma)) { toast('Para emitir órdenes hacen falta el nombre y la firma del médico', 'error'); return; }
    btn.disabled = true;
    try { await D.guardarConfig(st); toast('Configuración guardada', 'ok'); } catch (e) { console.error(e); toast('No se pudo guardar', 'error'); }
    btn.disabled = false;
  };
  return h('div.endo-med',
    tarjeta('Médico actuante', { icono: 'estetoscopio', seccion: 'endoscopia' },
      h('div.grid-form', f('Nombre y apellido', 'medico.nombre', { maxlength: 80, placeholder: 'Dr. Nombre Apellido' }, { ayuda: 'Como va en el sello.' }), f('Matrícula', 'medico.matricula', { maxlength: 40, placeholder: 'MN 000000' }, { ayuda: 'Nacional o provincial.' }), f('Especialidad', 'medico.especialidad', { maxlength: 80 }, { ayuda: 'Figura en las órdenes.' })),
      h('div.grid-2.firma-grid',
        h('div.campo', h('label', 'Firma actual'), firmaPrev, h('label.btn.btn--suave.subir-firma', icono('subir', { tam: 15 }), 'Subir imagen de la firma', archivo)),
        h('div.campo', h('label', 'O firmá acá'), firma.el)),
      h('label.check.check--legal', autoriza, h('span', h('strong', 'Autorizo que la app emita con mi firma las órdenes de prequirúrgico '), '(laboratorio, ECG con lectura cardiológica e interconsulta con Anestesiología) a los pacientes que las pidan al sacar turno de endoscopia. La receta de la preparación sale con esta misma firma cuando vos confirmás el turno.'))),
    tarjeta('Lugar y preparación', { icono: 'inicio', seccion: 'endoscopia' },
      h('div.grid-form', f('Nombre del servicio', 'lugar.nombre', { maxlength: 80 }), f('Dirección', 'lugar.direccion', { maxlength: 120 }),
        f('Preparación para colonoscopia', 'preparacion', { type: 'select', opciones: Object.entries(E.PREPARACIONES).map(([k, p]) => [k, p.nombre]) }),
        f('Preparación para rectoscopia', 'prepRsc', { type: 'select', opciones: Object.entries(E.PREP_RSC).map(([k, p]) => [k, p.nombre]) }),
        f('Duración de cupo por defecto (min)', 'minutos', { type: 'number', maxlength: 3 })),
      aviso('info', 'Esta es la preparación habitual. Si en un paciente no conviene, la app la cambia sola: PicoPrep entre los 65 y los 70 años o con remedios para la presión o antiinflamatorios, y polietilenglicol de 4 litros con más de 70 años, riñón, corazón, cirrosis, embarazo, Crohn o colitis, colostomía, diuréticos o una limpieza anterior insuficiente. Siempre ves cuál eligió y por qué al confirmar, y la podés cambiar.'),
      h('label.check', h('input', { type: 'checkbox', checked: !!st.rscSedacion, onchange: (e) => { st.rscSedacion = e.target.checked; } }), h('span', 'La rectoscopia se hace con sedación (pide prequirúrgico y acompañante)'))),
    tarjeta('Recetas de la preparación', { icono: 'archivo', seccion: 'endoscopia' },
      h('p', 'Al confirmar una colonoscopia, la app hace la receta con su número y tu firma, y el paciente la recibe con el correo del turno. En «Recetas» te queda la lista para transcribirlas. Las de OSEF, Plan SUMAR, Incluir Salud y PROMEFU las subís vos.'),
      h('div.grid-form', f('Dirección del recetario de OSEF', 'recetario.osef', { type: 'url', maxlength: 200, placeholder: 'https://…' }, { ayuda: 'Opcional: agrega el botón «Abrir OSEF».' }))),
    tarjeta('Lo que recibe el paciente', { icono: 'campana', seccion: 'endoscopia' },
      h('p', 'Ningún turno se confirma solo: el paciente pide el horario y vos lo confirmás. Los cambios y las cancelaciones le llegan por correo en el momento.'),
      h('p.ayuda', 'Plantillas: agregá tus indicaciones para cada estudio (se suman a la preparación y a las recomendaciones) y mirá el resultado en PDF o Word antes de guardar.'),
      h('div.plantillas', ...Object.values(E.ESTUDIOS).map((e) => h('div.plantilla', { style: { '--c1': e.c1, '--c2': e.c2 } },
        h('strong', `${e.corto} · ${e.nombre}`),
        h('textarea', { rows: 3, maxlength: 1500, placeholder: 'Indicaciones propias del consultorio (opcional)', value: st.extra?.[e.id] || '', oninput: (ev) => { st.extra = { ...(st.extra || {}), [e.id]: ev.target.value }; } }),
        h('div.botones',
          h('button.btn.btn--suave', { type: 'button', onclick: () => { const x = envioDeEjemplo(e.id, ctx, st); imprimir(hojaEnvio(x.envio, { t: x.t, config: st }), `Plantilla ${e.corto}`); } }, icono('pdf', { tam: 15 }), 'Ver PDF'),
          h('button.btn.btn--suave', { type: 'button', onclick: () => wordEnvio(envioDeEjemplo(e.id, ctx, st).envio, { config: st }) }, icono('texto', { tam: 15 }), 'Word')))))),
    tarjetaClaveAdmision(ctx),
    tarjeta('Vigencia del prequirúrgico', { icono: 'reloj', seccion: 'endoscopia' },
      h('div.grid-form', f('Análisis de sangre', 'validez.analitica', { type: 'number', maxlength: 3 }, { sufijo: 'días' }), f('ECG con informe', 'validez.ecg', { type: 'number', maxlength: 3 }, { sufijo: 'días' }), f('Valoración anestesiológica', 'validez.anestesia', { type: 'number', maxlength: 3 }, { sufijo: 'días' }))),
    h('div.botones', btn));
}
