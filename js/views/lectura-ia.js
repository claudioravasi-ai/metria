/* ============================================================
   «Tu estudio explicado con IA» — lectura informativa (29-11-2026)
   Pedido de Claudio: diseño exclusivo, interactivo y con buena
   impresión a primera vista; todos los datos y la bibliografía a la
   vista; y SIEMPRE claro que NO reemplaza el diagnóstico ni el
   tratamiento médico: solo abre consignas que el paciente invoca para
   responder sus dudas y llevarlas a otro médico si quiere.
   - Solo la ve el paciente, y solo si la pide (consentimiento propio).
   - El médico que hizo el estudio no la pide, no la revisa y no la ve.
   - Se borra junto con el estudio.
   ============================================================ */

import { h } from '../core/dom.js';
import { icono } from '../core/iconos.js';
import { modal, toast, chip, fecha, fechaHora, confirmar } from '../core/ui.js';
import { backend, auditar, historial, estadoEstudio, traerParaIA } from '../data/servicio.js';
import { esInforme, archivosDelEstudio, prepararPaquete, pedirLectura, guardarPermiso } from '../data/lectura-ia.js';
import { documentoPDF } from './lectura-pdf.js';

export const VERSION_CONSENTIMIENTO = 'lia-2026-11';
export const AVISO_CORTO = 'Lectura informativa hecha con inteligencia artificial a pedido del paciente. No es un informe médico, no fue escrita ni revisada por el médico que realizó el estudio y no reemplaza el diagnóstico ni el tratamiento. Ante cualquier duda, consultá con un profesional matriculado.';

export const TONOS = {
  calma: { nombre: 'Tranquilidad', color: '#10b981', texto: 'Sin hallazgos que pidan controles especiales' },
  control: { nombre: 'Para controlar', color: '#f59e0b', texto: 'Controles programados según las guías' },
  pronto: { nombre: 'Consultar pronto', color: '#ef4444', texto: 'Conviene ver a un médico en los próximos días' },
};
export const ORGANOS = { esofago: 'Esófago', estomago: 'Estómago', duodeno: 'Duodeno', colon: 'Colon', recto: 'Recto' };
const SECCIONES = [
  ['lia-resumen', 'En 30 segundos', 'chispa'],
  ['lia-dudas', 'Tus dudas', 'ayuda'],
  ['lia-mapa', 'Mapa', 'objetivo'],
  ['lia-hallazgos', 'Hallazgos', 'buscar'],
  ['lia-seguimiento', 'Seguimiento', 'calendario'],
  ['lia-opciones', 'Opciones', 'pildora'],
  ['lia-alarma', 'Alarma', 'alerta'],
  ['lia-consulta', 'Tu consulta', 'estetoscopio'],
  ['lia-glosario', 'Glosario', 'texto'],
  ['lia-bibliografia', 'Bibliografía', 'archivo'],
];
const sinMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ======================= Entrada: tarjeta en «Mis estudios» ======================= */

/** Tarjeta en «Mis estudios»: abrir las lecturas, pedir una para un informe y elegir si se arma sola. */
export function tarjetaLecturas(uid, lecturas, { estudios = {}, permiso = false } = {}) {
  const lista = Object.entries(lecturas || {}).filter(([, l]) => l?.estudio).sort((a, b) => (b[1].generada || 0) - (a[1].generada || 0));
  const sinLectura = Object.entries(estudios || {}).filter(([id, m]) => esInforme(m) && !lecturas?.[id] && estadoEstudio(m).id !== 'vencido');
  // Pedidas cuando ya estaban las 3 del día: se arman cuando el paciente vuelve al día siguiente (al abrir Mis estudios)
  const hoy = hoyAR();
  const enEspera = Object.entries(lecturas || {}).filter(([id, l]) => l?.estado === 'espera' && estudios?.[id]);
  const usadas = Object.entries(lecturas || {}).filter(([id, l]) => l?.estado === 'borrada' && estudios?.[id]);
  // Con el interruptor prendido la tarjeta queda siempre, para poder apagarlo (humanoide 29-11)
  if (!lista.length && !sinLectura.length && !enEspera.length && !usadas.length && !permiso) return null;
  const interruptor = h('input', { type: 'checkbox', checked: permiso, role: 'switch', 'aria-label': 'Que se arme sola cuando mi médico cargue un estudio' });
  interruptor.onchange = async () => {
    const si = interruptor.checked;
    if (si && !(await pedirConsentimiento({ boton: 'Activar' }))) { interruptor.checked = false; return; }
    try {
      await guardarPermiso(uid, si, VERSION_CONSENTIMIENTO);
      historial('lectura-ia-autoriza', { pac: uid, detalle: si ? 'Activó la lectura automática' : 'Desactivó la lectura automática' }).catch(() => {});
      toast(si ? 'Listo: cuando tu médico cargue un informe, se arma sola.' : 'Desactivada: solo se arma si la pedís.', 'ok');
    } catch { interruptor.checked = !si; toast('No se pudo guardar', 'error'); }
  };
  return h('section.lia-entrada', { 'aria-label': 'Tu estudio explicado con IA' },
    h('div.lia-entrada-aura', { 'aria-hidden': 'true' }),
    h('div.lia-entrada-cab',
      h('span.lia-sello', icono('chispa', { tam: 14 }), 'Opcional · IA'),
      h('h2', 'Tu estudio explicado con IA'),
      h('p', 'Una lectura en palabras simples, con lo que dicen las guías médicas internacionales, para entender tu estudio y llevar tus dudas a un médico.'),
      h('p.lia-entrada-no', icono('alerta', { tam: 15 }), h('span', h('strong', 'No reemplaza'), ' el diagnóstico ni el tratamiento de tu médico. Es tu decisión: tu médico no la pide ni la ve.'))),
    lista.length ? h('div.lia-entrada-lista', ...lista.map(([id, l]) => h('button.lia-entrada-item', { type: 'button', onclick: () => abrirLectura(uid, id, l) },
      h('span.lia-entrada-ico', icono('endoscopio', { tam: 22 })),
      h('span.lia-entrada-txt', h('strong', l.estudio.tipo), h('small', `Estudio del ${fecha(l.estudio.fecha)}${l.demo ? ' · ejemplo de la demo' : ''}`)),
      h('span.lia-entrada-ir', l.consentimiento ? 'Abrir' : 'Ver', icono('flechaDer', { tam: 16 }))))) : null,
    enEspera.length ? h('div.lia-entrada-lista', ...enEspera.map(([id, l]) => {
      const m = estudios[id];
      const listo = l.dia < hoy;
      const b = h('div.lia-entrada-item.lia-entrada-item--espera', { role: 'status' },
        h('span.lia-entrada-ico', icono('reloj', { tam: 22 })),
        h('span.lia-entrada-txt', h('strong', `Lectura de «${m.titulo}»`),
          h('small', listo ? 'Armando tu lectura ahora (alrededor de un minuto)…' : 'Tu informe se está organizando. Volvé mañana a buscarlo.')));
      if (listo && !reintentados.has(id)) { reintentados.add(id); setTimeout(() => armar(uid, id, estudios, b.querySelector('small'), { reintento: true }), 0); }
      return b;
    })) : null,
    sinLectura.length ? h('div.lia-entrada-lista.lia-entrada-pedir', ...sinLectura.map(([id, m]) => {
      const b = h('button.lia-entrada-item.lia-entrada-item--pedir', { type: 'button' },
        h('span.lia-entrada-ico', icono('chispa', { tam: 22 })),
        h('span.lia-entrada-txt', h('strong', `Pedir lectura de «${m.titulo}»`), h('small', 'Tarda alrededor de un minuto')),
        h('span.lia-entrada-ir', 'Pedir', icono('flechaDer', { tam: 16 })));
      b.onclick = () => pedirAhora(uid, id, estudios, b);
      return b;
    })) : null,
    usadas.length ? h('p.ayuda.lia-entrada-usada', `Cada estudio tiene una sola lectura con IA. Ya usaste la de: ${usadas.map(([id]) => `«${estudios[id].titulo}»`).join(', ')} (la borraste).`) : null,
    h('label.lia-auto', interruptor, h('span', h('strong', 'Que se arme sola'), ' cuando mi médico cargue un informe nuevo (queda guardada y solo se muestra si la abrís).')));
}

const reintentados = new Set();
const hoyAR = () => new Date(backend().ahora()).toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });
const AVISO_ESPERA = 'Tu informe se está organizando: hoy ya se armaron todas las lecturas del día. Volvé mañana a buscarlo, va a estar en esta tarjeta.';

/** El paciente la pide ahora: consentimiento → se traen los archivos a este teléfono → se limpian → servidor. */
async function pedirAhora(uid, idInforme, estudios, boton) {
  if (!(await pedirConsentimiento({ boton: 'Pedir mi lectura' }))) return;
  historial('lectura-ia-consentimiento', { pac: uid, estudio: idInforme, estudioTitulo: estudios[idInforme]?.titulo, detalle: 'El paciente pidió la lectura informativa con IA (su médico no interviene)' }).catch(() => {});
  boton.disabled = true;
  const ok = await armar(uid, idInforme, estudios, boton.querySelector('small'));
  if (!ok) boton.disabled = false;
}

/** Arma la lectura (una sola vez por estudio). Si ya están las 3 del día, queda «organizándose» para mañana. */
async function armar(uid, idInforme, estudios, txt, { reintento = false } = {}) {
  try {
    txt.textContent = 'Preparando tus archivos sin datos personales…';
    const perfil = (await backend().leer(`pacientes/${uid}/perfil`)) || {};
    const archivos = [];
    for (const a of archivosDelEstudio(estudios, idInforme)) archivos.push({ ...a, blob: await traerParaIA(uid, a.id, a.meta) });
    const paquete = await prepararPaquete({ perfil, archivos, ahora: backend().ahora() });
    txt.textContent = 'La IA está leyendo tu estudio (alrededor de un minuto)…';
    const r = await pedirLectura(uid, idInforme, paquete, { consiente: true });
    if (r && r.ok === false) throw Object.assign(new Error(r.error), { code: r.error });
    toast('Tu lectura está lista', 'ok');
    const l = await backend().leer(`lecturasIA/${uid}/${idInforme}`);
    if (l && !reintento) pantalla(uid, idInforme, l);
    return true;
  } catch (e) {
    const code = String(e.code || '').replace(/^codigo\//, '');
    if (code === 'espera') { txt.textContent = 'Tu informe se está organizando. Volvé mañana a buscarlo.'; toast(AVISO_ESPERA, 'info', 8000); return true; }
    console.warn(e);
    txt.textContent = reintento ? 'No se pudo armar todavía. Volvé a entrar más tarde.' : 'Tarda alrededor de un minuto';
    toast(code === 'ia/sin-servidor' || code === 'sin-servidor' || code === 'ia-sin-clave' ? 'La lectura con IA todavía no está activa en este consultorio.'
      : code === 'ya-usada' ? 'Este estudio ya tuvo su lectura con IA (cada estudio tiene una sola).'
      : 'No se pudo armar la lectura. Probá de nuevo más tarde.', 'error', 6000);
    return false;
  }
}

/* ======================= Consentimiento ======================= */

function pedirConsentimiento({ boton = 'Ver mi lectura con IA' } = {}) {
  return new Promise((resolver) => {
    let listo = false;
    const c1 = h('input', { type: 'checkbox', onchange: () => revisar() });
    const c2 = h('input', { type: 'checkbox', onchange: () => revisar() });
    const falta = h('p.ayuda.lia-falta', { 'aria-live': 'polite' });
    const si = h('button.btn.btn--primario', { type: 'button', disabled: true }, icono('chispa', { tam: 16 }), boton);
    const no = h('button.btn.btn--suave', { type: 'button' }, 'No, gracias');
    function revisar() {
      si.disabled = !(c1.checked && c2.checked);
      falta.textContent = si.disabled ? 'Para seguir, marcá las dos casillas.' : '';
    }
    const punto = (n, t, d) => h('li', h('span.lia-cons-n', n), h('div', h('strong', t), h('p', d)));
    const v = modal({
      titulo: 'Antes de ver tu lectura con IA', ancho: 620, color: ['#7c3aed', '#06b6d4'], clase: 'modal--base lia-cons',
      cuerpo: h('div',
        h('ol.lia-cons-lista',
          punto('1', 'No es tu informe médico.', 'Tu informe es el que firmó tu médico. Esta lectura la hizo un programa de inteligencia artificial, no un médico.'),
          punto('2', 'No es un diagnóstico ni una indicación.', 'Explica tu informe en palabras simples y lo que recomiendan las guías médicas publicadas. Las opciones son para conversar con un médico, no para seguirlas por tu cuenta.'),
          punto('3', 'Puede equivocarse.', 'La IA no vio tu estudio en vivo ni conoce toda tu historia. Si algo no coincide con tu informe, vale tu informe.'),
          punto('4', 'Es tu decisión.', 'Tu médico no la pidió, no la revisó y no la ve. Usarla no cambia tu atención. Si querés, la podés llevar a otro médico para una segunda opinión: es tu derecho (Ley 26.529, art. 2 inc. g).'),
          punto('5', 'Tus datos.', 'Se usa tu informe y hasta 8 fotos sin tu nombre, DNI ni fecha de nacimiento (se tapa la franja con datos de las fotos), procesados por Anthropic PBC (Estados Unidos), que no los usa para entrenar. Como Estados Unidos no figura entre los países con protección adecuada para la Argentina, te pedimos tu consentimiento expreso (Ley 25.326, arts. 7 y 12). Se borra junto con tu estudio, o antes si la borrás vos.'),
          punto('6', 'Si tenés un síntoma que te preocupa,', 'no esperes: andá a una guardia o llamá al 107.')),
        h('label.lia-check', c1, h('span', 'Leí y entendí que esta lectura es informativa y no reemplaza a un médico.')),
        h('label.lia-check', c2, h('span', 'Acepto que se use mi informe y mis fotos, sin datos que me identifiquen, para armarla.')),
        falta),
      acciones: [no, si],
      alCerrar: () => { if (!listo) resolver(false); },
    });
    revisar();
    no.onclick = () => v.cerrar();
    si.onclick = () => { listo = true; resolver(true); v.cerrar(); };
  });
}

/* ======================= Abrir la lectura ======================= */

export async function abrirLectura(uid, id, l) {
  if (!l.consentimiento || l.consentimiento.version !== VERSION_CONSENTIMIENTO) {
    if (!(await pedirConsentimiento())) return;
    const cons = { version: VERSION_CONSENTIMIENTO, fecha: backend().ahora() };
    l.consentimiento = cons;
    try { await backend().actualizar(`lecturasIA/${uid}/${id}`, { consentimiento: { ...cons, fecha: backend().TS } }); } catch (e) { console.warn('No se guardó el consentimiento', e); }
    historial('lectura-ia-consentimiento', { pac: uid, estudio: id, estudioTitulo: l.estudio?.tipo, detalle: 'El paciente aceptó la lectura informativa con IA (su médico no interviene)' }).catch(() => {});
  }
  auditar(uid, 'lectura-ia-abrio', id).catch(() => {});
  historial('lectura-ia-abrio', { pac: uid, estudio: id, estudioTitulo: l.estudio?.tipo }).catch(() => {});
  pantalla(uid, id, l);
}

/* ======================= Pantalla completa ======================= */

function pantalla(uid, id, l) {
  const previo = document.activeElement;
  const refs = (lista) => (lista || []).length ? h('span.lia-refs', ...lista.map((n) => h('button.lia-ref', { type: 'button', 'aria-label': `Ver bibliografía ${n}`, onclick: () => irARef(n) }, n))) : null;
  const scroller = h('div.lia-scroll');
  const raiz = h('div.lia', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Tu estudio explicado con IA', style: { '--tono': (TONOS[l.semaforo?.nivel] || TONOS.control).color } }, scroller);

  function irA(idSec) { const el = raiz.querySelector(`#${idSec}`); if (el) scroller.scrollTo({ top: el.offsetTop - 118, behavior: sinMovimiento() ? 'auto' : 'smooth' }); }
  function irARef(n) {
    const li = raiz.querySelector(`#lia-ref-${n}`);
    if (!li) return;
    scroller.scrollTo({ top: li.closest('section').offsetTop + li.offsetTop - 140, behavior: sinMovimiento() ? 'auto' : 'smooth' });
    li.classList.remove('lia-bib--brillo'); void li.offsetWidth; li.classList.add('lia-bib--brillo');
  }
  const seccion = (idSec, num, titulo, sub, ...cuerpo) => h(`section.lia-sec#${idSec}`,
    h('header.lia-sec-cab', h('span.lia-sec-num', num), h('div', h('h2', titulo), sub ? h('p', sub) : null)), ...cuerpo);

  /* --- Portada --- */
  const tono = TONOS[l.semaforo?.nivel] || TONOS.control;
  const portada = h('header.lia-portada',
    h('div.lia-aurora', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
    h('div.lia-portada-top',
      h('span.lia-sello.lia-sello--claro', icono('chispa', { tam: 14 }), 'Lectura informativa con IA'),
      h('button.lia-cerrar', { type: 'button', 'aria-label': 'Cerrar la lectura', onclick: () => cerrar() }, icono('x', { tam: 20 }))),
    h('div.lia-portada-cuerpo',
      h('div',
        h('p.lia-portada-pre', l.estudio.tipo),
        h('h1', 'Tu estudio,', h('br'), h('em', 'explicado.')),
        h('p.lia-portada-sub', `Estudio del ${fecha(l.estudio.fecha)} · lectura del ${fechaHora(l.generada)}`)),
      medidor(l.semaforo?.nivel, { irA: (x) => irA(x) })),
    h('div.lia-portada-tono', h('strong', l.semaforo?.titulo || tono.nombre), h('p', l.semaforo?.texto || tono.texto)));

  /* --- Barra fija: aviso + índice --- */
  const indice = h('nav.lia-indice', { 'aria-label': 'Secciones' }, ...SECCIONES.map(([s, t, ic]) => h('button.lia-ind', { type: 'button', 'data-sec': s, onclick: () => irA(s) }, icono(ic, { tam: 14 }), t)));
  const barra = h('div.lia-barra',
    h('div.lia-no', icono('escudo', { tam: 16 }), h('span', h('strong', 'NO reemplaza'), ' el diagnóstico ni el tratamiento de tu médico. Es información para tus dudas.')),
    indice);

  /* --- 1 Resumen --- */
  const sResumen = seccion('lia-resumen', '01', 'Tu estudio en 30 segundos', 'Lo esencial de tu informe, en palabras simples.',
    h('ol.lia-resumen', ...(l.resumen || []).map((t, i) => h('li', { style: { '--i': i } }, h('span', String(i + 1)), h('p', t)))),
    l.noMenciona?.length ? h('div.lia-nomenciona', h('strong', icono('info', { tam: 15 }), ' Tu informe no menciona'), h('ul', ...l.noMenciona.map((t) => h('li', t))), h('small', 'No significa que esté mal: solo que no figura. Es una buena pregunta para tu médico.')) : null);

  /* --- 2 Consignas: dudas que el paciente invoca --- */
  const respuesta = h('div.lia-respuesta', { 'aria-live': 'polite' }, h('p.lia-respuesta-vacia', icono('flechaIzq', { tam: 15 }), 'Tocá una duda y te respondemos con lo que dicen las guías.'));
  let escribiendo = null;
  const botonesDuda = (l.consignas || []).map((c, i) => h('button.lia-duda', { type: 'button', 'aria-pressed': 'false', onclick: (e) => invocar(i, e.currentTarget) }, h('span', icono(c.icono || 'ayuda', { tam: 18 })), c.pregunta));
  function invocar(i, btn) {
    const c = l.consignas[i];
    botonesDuda.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    clearTimeout(escribiendo);
    const texto = h('p.lia-respuesta-txt');
    respuesta.replaceChildren(h('div.lia-respuesta-cab', icono('chispa', { tam: 15 }), h('strong', c.pregunta)), texto, h('div.lia-respuesta-pie', refs(c.ref), h('small', 'Información general basada en guías. No es una indicación médica.')));
    const palabras = c.respuesta.split(' ');
    if (sinMovimiento()) { texto.textContent = c.respuesta; return; }
    let k = 0;
    const paso = () => { k += 2; texto.textContent = palabras.slice(0, k).join(' '); if (k < palabras.length) escribiendo = setTimeout(paso, 28); };
    paso();
    // En pantallas angostas la respuesta se abre justo debajo de la duda tocada; en las anchas, en la columna de al lado
    if (innerWidth < 760) btn.after(respuesta); else colDudas.after(respuesta);
  }
  const colDudas = h('div.lia-dudas-lista', ...botonesDuda);
  const sDudas = seccion('lia-dudas', '02', 'Tus dudas, respondidas', 'Elegí qué querés saber. Vos decidís qué preguntar.',
    h('div.lia-dudas', colDudas, respuesta),
    h('dl.lia-dudas-imprimir', ...(l.consignas || []).flatMap((c) => [h('dt', c.pregunta), h('dd', c.respuesta, (c.ref || []).length ? ` [${c.ref.join(', ')}]` : '')])));

  /* --- 3 Mapa --- */
  const detalleMapa = h('div.lia-mapa-detalle', h('p.ayuda', 'Tocá un punto del dibujo para ver qué se encontró ahí.'));
  const verHallazgo = (hz) => {
    raiz.querySelectorAll('.lia-punto').forEach((p) => p.classList.toggle('lia-punto--activo', p.dataset.h === hz.id));
    detalleMapa.replaceChildren(h('div.lia-mapa-ficha', { style: { '--c': (TONOS[hz.tono] || TONOS.control).color } },
      h('small', ORGANOS[hz.organo] || hz.organo), h('strong', hz.nombre), h('p', hz.simple),
      h('button.btn-link', { type: 'button', onclick: () => irA(`lia-h-${hz.id}`) }, 'Ver todo sobre este hallazgo →')));
  };
  const sMapa = seccion('lia-mapa', '03', 'Mapa de lo que se vio', 'Dónde está cada hallazgo de tu informe.',
    h('div.lia-mapa', dibujo(l.estudio.region, l.hallazgos || [], verHallazgo), detalleMapa));

  /* --- 4 Hallazgos --- */
  const sHallazgos = seccion('lia-hallazgos', '04', 'Qué significa cada hallazgo', 'Cuatro miradas sobre lo mismo: elegí la que te sirva.',
    ...(l.hallazgos || []).map((hz) => fichaHallazgo(hz, refs)));

  /* --- 5 Seguimiento --- */
  const sSeg = seccion('lia-seguimiento', '05', 'Seguimiento que describen las guías', 'Cuándo controlarte. El intervalo definitivo lo indica un médico.',
    h('ol.lia-linea', ...(l.seguimiento || []).map((s) => h(`li${s.destacado ? '.lia-linea--dest' : ''}`, h('span.lia-linea-cuando', s.cuando), h('p', s.que, ' ', refs(s.ref))))));

  /* --- 6 Opciones y hábitos --- */
  const sOpc = seccion('lia-opciones', '06', 'Opciones que se suelen conversar', 'Lo que describen las guías. No son indicaciones: son temas para hablar con un médico.',
    h('div.lia-opciones', ...(l.opciones || []).map((o) => h('article.lia-opcion', h('strong', o.titulo), h('p', o.texto), refs(o.ref)))),
    l.habitos?.length ? h('div.lia-habitos', h('h3', icono('corazon', { tam: 16 }), ' Lo que podés hacer vos'), h('div.lia-habitos-grid', ...l.habitos.map((x) => h('div.lia-habito', h('strong', x.titulo), h('p', x.texto), refs(x.ref))))) : null);

  /* --- 7 Alarma --- */
  const sAlarma = seccion('lia-alarma', '07', 'Señales para ir a una guardia', 'Si aparece alguna, no esperes al control.',
    h('div.lia-alarma', h('ul', ...(l.alarma || []).map((t) => h('li', icono('alerta', { tam: 16 }), h('span', t)))),
      h('a.lia-107', { href: 'tel:107' }, icono('alerta', { tam: 18 }), 'Emergencias: 107')));

  /* --- 8 Armá tu consulta (segunda opinión) --- */
  const elegidas = new Set((l.preguntas || []).map((_, i) => i).slice(0, 4));
  const propias = h('textarea', { rows: 3, maxlength: 600, placeholder: 'Escribí tus propias dudas (opcional)', 'aria-label': 'Tus propias dudas' });
  const contador = h('small.lia-contador');
  const pintarCont = () => { contador.textContent = `${elegidas.size} ${elegidas.size === 1 ? 'pregunta elegida' : 'preguntas elegidas'}`; };
  const sConsulta = seccion('lia-consulta', '08', 'Armá tu consulta', 'Para tu médico o para una segunda opinión con el profesional que elijas.',
    h('div.lia-consulta',
      h('div.lia-preguntas', ...(l.preguntas || []).map((p, i) => {
        const cb = h('input', { type: 'checkbox', checked: elegidas.has(i), onchange: () => { cb.checked ? elegidas.add(i) : elegidas.delete(i); pintarCont(); } });
        return h('label.lia-pregunta', cb, h('span', p));
      })),
      propias,
      h('div.lia-consulta-pie', contador,
        h('button.btn.btn--suave', { type: 'button', onclick: () => copiarConsulta() }, icono('copiar', { tam: 16 }), 'Copiar'),
        h('button.btn.btn--primario', { type: 'button', onclick: () => imprimir('hoja') }, icono('imprimir', { tam: 16 }), 'Imprimir mi hoja de consulta')),
      h('p.ayuda', 'Tenés derecho a recibir tu información por escrito para consultar a otro médico (Ley 26.529, art. 2 inc. g). Llevá también tu informe original.')));
  pintarCont();
  const textoConsulta = () => [
    `Mis preguntas sobre mi ${l.estudio.tipo} del ${fecha(l.estudio.fecha)}`,
    ...[...elegidas].sort((a, b) => a - b).map((i, k) => `${k + 1}. ${l.preguntas[i]}`),
    propias.value.trim() ? `Mis dudas: ${propias.value.trim()}` : null,
    '', 'Preparado con la lectura informativa con IA de METRIA. No es un informe médico.',
  ].filter((x) => x !== null).join('\n');
  async function copiarConsulta() { try { await navigator.clipboard.writeText(textoConsulta()); toast('Preguntas copiadas', 'ok'); } catch { toast('No se pudo copiar', 'info'); } }

  /* --- 9 Glosario --- */
  const defGlosa = h('div.lia-glosa-def', { 'aria-live': 'polite' });
  const botonesGlosa = (l.glosario || []).map((g) => h('button.lia-glosa', { type: 'button', 'aria-pressed': 'false', onclick: (e) => {
    botonesGlosa.forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    defGlosa.replaceChildren(h('strong', g.t), h('p', g.d));
  } }, g.t));
  const sGlosa = seccion('lia-glosario', '09', 'Glosario', 'Las palabras difíciles de tu informe. Tocá una.',
    h('div.lia-glosas', ...botonesGlosa), defGlosa,
    h('dl.lia-glosa-imprimir', ...(l.glosario || []).flatMap((g) => [h('dt', g.t), h('dd', g.d)])));

  /* --- 10 Bibliografía, límites y legal --- */
  const sBib = seccion('lia-bibliografia', '10', 'Bibliografía', 'Las guías y fuentes en las que se basa esta lectura. Los números [1] del texto llevan acá.',
    h('ol.lia-bib', ...(l.bibliografia || []).map((b) => h(`li#lia-ref-${b.n}`,
      h('span.lia-bib-n', b.n),
      h('div', h('span.lia-bib-soc', b.sociedad), h('strong', b.titulo), h('small', `${b.autores} ${b.fuente}${b.anio && !String(b.fuente).includes(b.anio) ? ` · ${b.anio}` : ''}`),
        h('a', { href: b.url, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir la fuente ↗'))))),
    h('div.lia-limites', h('h3', icono('info', { tam: 16 }), ' Qué no pudo ver la IA'), h('ul', ...(l.limites || []).map((t) => h('li', t)))),
    h('div.lia-legal',
      h('h3', icono('escudo', { tam: 16 }), ' Importante'),
      h('p', AVISO_CORTO),
      h('p', 'Esta lectura fue pedida por vos, por decisión propia. El médico que realizó tu estudio no la solicitó, no la elaboró, no la revisó y no la avala; no forma parte de tu informe ni de tu historia clínica y no modifica lo que él informó o indicó. Su objetivo es ayudarte a entender tu estudio y a preparar tus preguntas para una consulta con el profesional que elijas.'),
      h('p', 'Tus datos: sin nombre, DNI ni fecha de nacimiento; procesados por Anthropic PBC (EE. UU.) con tu consentimiento expreso (Ley 25.326); se borra junto con tu estudio. Podés borrarla antes con el botón de abajo.'),
      h('p.lia-legal-meta', `Generada: ${fechaHora(l.generada)} · ${l.modelo || 'IA'} · versión ${l.version || '—'} · consentimiento ${l.consentimiento?.version || '—'}`)),
    h('div.botones.lia-borrar', h('button.btn.btn--suave', { type: 'button', onclick: () => borrarLectura() }, icono('basura', { tam: 16 }), 'Borrar mi lectura con IA')));

  /* --- Pie fijo de acciones --- */
  const pie = h('footer.lia-pie',
    h('button.btn.btn--suave', { type: 'button', onclick: () => cerrar() }, icono('flechaIzq', { tam: 16 }), 'Volver'),
    h('button.btn.btn--suave', { type: 'button', onclick: () => irA('lia-consulta') }, icono('estetoscopio', { tam: 16 }), 'Armar mi consulta'),
    h('button.btn.btn--primario', { type: 'button', onclick: () => imprimir('todo') }, icono('bajar', { tam: 16 }), 'Descargar PDF'));

  scroller.append(portada, barra, h('main.lia-cuerpo', sResumen, sDudas, sMapa, sHallazgos, sSeg, sOpc, sAlarma, sConsulta, sGlosa, sBib,
    h('p.lia-pie-aviso', AVISO_CORTO)));
  raiz.append(pie);
  document.body.append(raiz);
  document.body.classList.add('con-lia');
  requestAnimationFrame(() => raiz.classList.add('lia--in'));
  setTimeout(() => raiz.querySelector('.lia-cerrar')?.focus(), 60);

  /* Índice que acompaña: marca la sección visible */
  const marcar = () => {
    const y = scroller.scrollTop + 160;
    let actual = SECCIONES[0][0];
    for (const [s] of SECCIONES) { const el = raiz.querySelector(`#${s}`); if (el && el.offsetTop <= y) actual = s; }
    indice.querySelectorAll('.lia-ind').forEach((b) => {
      const on = b.dataset.sec === actual;
      // Solo se corre el índice de costado (scrollIntoView frenaba a mitad el viaje hasta la sección)
      if (on && b.getAttribute('aria-current') !== 'true') { const br = b.getBoundingClientRect(), ir = indice.getBoundingClientRect(); indice.scrollTo({ left: indice.scrollLeft + br.left - ir.left - (ir.width - br.width) / 2 }); }
      b.setAttribute('aria-current', String(on));
    });
    raiz.classList.toggle('lia--bajo', scroller.scrollTop > 140);
  };
  scroller.addEventListener('scroll', marcar, { passive: true });
  marcar();
  /* Las secciones aparecen suaves al llegar */
  if ('IntersectionObserver' in window && !sinMovimiento()) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('lia-sec--vista'); io.unobserve(e.target); } }), { root: scroller, threshold: 0.08 });
    raiz.querySelectorAll('.lia-sec').forEach((s) => io.observe(s));
  } else raiz.querySelectorAll('.lia-sec').forEach((s) => s.classList.add('lia-sec--vista'));

  const tecla = (e) => { if (e.key === 'Escape' && !document.querySelector('.modal-fondo')) cerrar(); };
  document.addEventListener('keydown', tecla);

  /** PDF con diseño propio (lectura-pdf.js): se arma aparte para hojas A4, no se imprime la pantalla. */
  function imprimir(que) {
    document.querySelector('.liap')?.remove();
    const doc = documentoPDF(l, { tonos: TONOS, organos: ORGANOS, dibujo, aviso: AVISO_CORTO, elegidas: [...elegidas], propias: propias.value.trim(), soloHoja: que === 'hoja' });
    document.body.append(doc);
    document.body.classList.add('lia-pdf');
    historial(que === 'hoja' ? 'lectura-ia-hoja' : 'lectura-ia-descargo', { pac: uid, estudio: id, estudioTitulo: l.estudio?.tipo }).catch(() => {});
    const limpiar = () => { document.body.classList.remove('lia-pdf'); doc.remove(); removeEventListener('afterprint', limpiar); };
    addEventListener('afterprint', limpiar);
    setTimeout(() => window.print(), 80);
  }
  async function borrarLectura() {
    if (!(await confirmar({ titulo: 'Borrar tu lectura con IA', texto: 'Se borra para siempre de METRIA y no se puede volver a pedir para este estudio (cada estudio tiene una sola lectura). Tu informe original no se toca.', si: 'Borrar', peligro: true }))) return;
    try {
      // Se borra todo el contenido; queda solo la marca «ya usada» (cada estudio tiene UNA lectura) hasta que se borre el estudio
      await backend().escribir(`lecturasIA/${uid}/${id}`, { estado: 'borrada', fecha: backend().TS });
      historial('lectura-ia-borro', { pac: uid, estudio: id, estudioTitulo: l.estudio?.tipo }).catch(() => {});
      toast('Lectura borrada', 'ok'); cerrar();
    } catch { toast('No se pudo borrar', 'error'); }
  }
  function cerrar() {
    clearTimeout(escribiendo);
    document.removeEventListener('keydown', tecla);
    raiz.classList.remove('lia--in');
    document.body.classList.remove('con-lia');
    setTimeout(() => raiz.remove(), sinMovimiento() ? 0 : 260);
    previo?.focus?.();
  }
}

/* ======================= Piezas ======================= */

/** Medidor de tres tramos (tranquilidad · controlar · consultar pronto). */
/**
 * «Tu pulso según las guías» (rediseño 29-11): un latido que va más rápido cuanto más pide atención,
 * un riel verde → ámbar → rojo con una esfera que se desliza hasta el nivel del estudio, y los tres
 * niveles para tocar: cada uno explica qué significa (el del estudio queda marcado «Tu estudio»).
 */
const NIVELES = {
  calma: { corto: 'Tranquilidad', que: 'Lo que describe tu informe no pide controles especiales. Seguí con los controles de rutina que te correspondan por edad.', ritmo: '2.4s' },
  control: { corto: 'Controlar', que: 'Las guías recomiendan volver a mirar dentro de un tiempo. No es una urgencia: es prevención, para encontrar cambios a tiempo.', ritmo: '1.5s' },
  pronto: { corto: 'Pronto', que: 'Conviene que un médico lo vea en los próximos días, sin esperar al próximo control. Si tenés alguna señal de alarma, consultá ya.', ritmo: '.85s' },
};
function medidor(nivel = 'control', { irA = () => {} } = {}) {
  const orden = ['calma', 'control', 'pronto'];
  const k = Math.max(0, orden.indexOf(nivel));
  const propio = orden[k];
  const nombre = h('strong.lia-pulso-nombre', TONOS[propio].nombre);
  const expl = h('p.lia-pulso-expl', { 'aria-live': 'polite' });
  const etiqueta = h('span.lia-pulso-etq');
  const raizP = h('div.lia-pulso', { style: { '--tono': TONOS[propio].color, '--k': k, '--ritmo': NIVELES[propio].ritmo } });
  const pasos = orden.map((o, i) => {
    const b = h(`button.lia-pulso-paso${i === k ? '.lia-pulso-paso--tuyo' : ''}`, { type: 'button', style: { '--c': TONOS[o].color }, 'aria-pressed': String(i === k), onclick: () => mostrar(o) },
      h('i', { 'aria-hidden': 'true' }), h('span', NIVELES[o].corto), i === k ? h('em', 'Tu estudio') : null);
    return b;
  });
  function mostrar(o) {
    pasos.forEach((b, i) => b.setAttribute('aria-pressed', String(orden[i] === o)));
    raizP.style.setProperty('--ver', TONOS[o].color);
    etiqueta.textContent = o === propio ? 'Tu estudio' : 'Otro nivel (no es el tuyo)';
    etiqueta.classList.toggle('lia-pulso-etq--otro', o !== propio);
    expl.textContent = NIVELES[o].que;
    expl.classList.remove('lia-pulso-expl--in'); void expl.offsetWidth; expl.classList.add('lia-pulso-expl--in');
  }
  // Latido: una línea de electrocardiograma que se dibuja sin parar
  const latido = h('svg.lia-pulso-ecg', { viewBox: '0 0 120 28', 'aria-hidden': 'true', preserveAspectRatio: 'none' },
    h('path', { d: 'M0 16 H34 L40 16 L45 5 L51 25 L56 10 L60 16 H120' }));
  // Inclinación suave siguiendo el dedo o el mouse
  raizP.addEventListener('pointermove', (e) => {
    if (sinMovimiento() || e.pointerType === 'touch') return;
    const r = raizP.getBoundingClientRect();
    raizP.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -8}deg`);
    raizP.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 10}deg`);
    raizP.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
  });
  raizP.addEventListener('pointerleave', () => { raizP.style.setProperty('--rx', '0deg'); raizP.style.setProperty('--ry', '0deg'); });
  raizP.append(
    h('div.lia-pulso-cab', h('span.lia-pulso-vivo', { 'aria-hidden': 'true' }), h('small', 'Tu pulso según las guías'), latido),
    nombre,
    h('div.lia-pulso-riel', { role: 'group', 'aria-label': 'Niveles: tocá uno para ver qué significa' },
      h('div.lia-pulso-barra', { 'aria-hidden': 'true' }, h('b')),
      h('span.lia-pulso-orbe', { 'aria-hidden': 'true' }),
      h('div.lia-pulso-pasos', ...pasos)),
    h('div.lia-pulso-caja', etiqueta, expl),
    h('div.lia-pulso-ir',
      h('button', { type: 'button', onclick: () => irA('lia-seguimiento') }, icono('calendario', { tam: 14 }), 'Qué controlar'),
      h('button', { type: 'button', onclick: () => irA('lia-alarma') }, icono('alerta', { tam: 14 }), 'Señales de alarma')));
  mostrar(propio);
  return raizP;
}

/** Dibujo del tubo digestivo con un punto por hallazgo. */
const POS = { alta: { esofago: [100, 112], estomago: [112, 196], duodeno: [158, 240] }, baja: { recto: [100, 250], colon: [60, 120] } };
export function dibujo(region = 'alta', hallazgos, alTocar) {
  const alta = region !== 'baja';
  const tubo = alta
    ? [
      h('path.lia-org', { d: 'M100 14 L100 132', 'stroke-width': 22 }),
      h('path.lia-org', { d: 'M100 132 C100 150 74 158 76 196 C78 236 138 244 150 212 C158 190 140 170 142 146', 'stroke-width': 34 }),
      h('path.lia-org', { d: 'M150 212 C172 220 178 250 154 264 C136 274 120 262 126 248', 'stroke-width': 16 }),
      h('text.lia-org-txt', { x: 120, y: 60 }, 'Esófago'), h('text.lia-org-txt', { x: 30, y: 168 }, 'Estómago'), h('text.lia-org-txt', { x: 168, y: 278 }, 'Duodeno'),
    ]
    : [
      h('path.lia-org', { d: 'M150 250 C150 270 160 280 150 286 M150 250 L150 70 L50 70 L50 230 C50 250 90 250 100 262 L100 290', 'stroke-width': 26 }),
      h('text.lia-org-txt', { x: 92, y: 60 }, 'Colon'), h('text.lia-org-txt', { x: 108, y: 296 }, 'Recto'),
    ];
  const puntos = hallazgos.map((hz, i) => {
    const [x, y] = (POS[alta ? 'alta' : 'baja'][hz.organo] || [100, 150]).map((v, j) => v + (j ? i * 14 : 0));
    const g = h('g.lia-punto', { 'data-h': hz.id, tabindex: 0, role: 'button', 'aria-label': hz.nombre, style: { '--c': (TONOS[hz.tono] || TONOS.control).color } },
      h('circle.lia-punto-onda', { cx: x, cy: y, r: 14 }), h('circle.lia-punto-centro', { cx: x, cy: y, r: 8 }),
      h('text.lia-punto-n', { x, y: y + 4 }, String(i + 1)));
    g.addEventListener('click', () => alTocar(hz));
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alTocar(hz); } });
    return g;
  });
  return h('div.lia-dibujo', h('svg', { viewBox: '0 0 220 300', role: 'img', 'aria-label': alta ? 'Dibujo de esófago, estómago y duodeno' : 'Dibujo del colon y el recto' }, ...tubo, ...puntos));
}

/** Ficha de un hallazgo con cuatro pestañas: en simple, qué es, guías y frecuencia. */
function fichaHallazgo(hz, refs) {
  const tabs = [['simple', 'En simple'], ['quees', 'Qué es'], ['guias', 'Qué dicen las guías'], ['frec', '¿Es frecuente?']];
  const cuerpo = h('div.lia-hz-cuerpo');
  const pintar = (k) => {
    botones.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.k === k)));
    cuerpo.replaceChildren(
      k === 'simple' ? h('p.lia-hz-grande', hz.simple)
        : k === 'quees' ? h('p', hz.queEs)
          : k === 'guias' ? h('ul.lia-hz-guias', ...(hz.guias || []).map((g) => h('li', icono('okCirculo', { tam: 16 }), h('span', g.texto, ' ', refs(g.ref)))))
            : h('p', hz.frecuencia, ' ', refs(hz.ref)));
  };
  const botones = tabs.map(([k, t]) => h('button.lia-tab', { type: 'button', role: 'tab', 'data-k': k, onclick: () => pintar(k) }, t));
  pintar('simple');
  return h(`article.lia-hz#lia-h-${hz.id}`, { style: { '--c': (TONOS[hz.tono] || TONOS.control).color } },
    h('header', h('span.lia-hz-org', ORGANOS[hz.organo] || hz.organo), h('h3', hz.nombre), chip((TONOS[hz.tono] || TONOS.control).nombre, hz.tono === 'pronto' ? 'peligro' : hz.tono === 'calma' ? 'ok' : 'aviso')),
    h('div.lia-tabs', { role: 'tablist' }, ...botones), cuerpo,
    // Para imprimir: todo a la vista
    h('div.lia-hz-imprimir', h('p', h('strong', 'En simple: '), hz.simple), h('p', h('strong', 'Qué es: '), hz.queEs),
      h('p', h('strong', 'Qué dicen las guías:')), h('ul', ...(hz.guias || []).map((g) => h('li', g.texto, ` [${(g.ref || []).join(', ')}]`))),
      h('p', h('strong', '¿Es frecuente? '), hz.frecuencia)));
}
