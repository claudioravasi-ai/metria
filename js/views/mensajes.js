/* ============================================================
   Mensajes entre el paciente y el consultorio (23-12-2026).
   SOLO dudas administrativas (turnos, órdenes, papeles, horarios): no es
   consulta médica ni teleconsulta (Ley 17.132, Ley 27.553), no hay plazo de
   respuesta y las urgencias van a la guardia o al 107.
   mensajes/<pac>/<id>     { de: 'paciente'|'medico', texto, t, nombre? }
   mensajesEstado/<pac>    { n, ultimo, de, paraMedico, paraPaciente, acepto }  (la lista del médico: sin textos)
   La conversación se baja solo al abrirla.
   ============================================================ */
import { h } from '../core/dom.js';
import { icono } from '../core/iconos.js';
import { heroe, tarjeta, chip, aviso, vacio, confirmar, toast, fechaHora, cargando } from '../core/ui.js';
import { backend } from '../data/servicio.js';
import { enviarCorreo } from '../data/endoscopia.js';

const MAX = 600, POR_DIA = 10;
const C = { pac: null, lista: null, baja: null, borrador: '' };
/** Palabras que suenan a síntoma: antes de mandar se recuerda la guardia. */
const SINTOMA = /dolor|duele|sangr|fiebre|v[oó]mit|mare|desmay|ahog|respir|hincha|n[aá]usea|diarrea|materia negra|urgen|grave|infarto|pecho|perfor|alergi|reacci[oó]n/i;
export const pareceSintoma = (t) => SINTOMA.test(t);

export function cerrarMensajes() { C.baja?.(); Object.assign(C, { pac: null, lista: null, baja: null, borrador: '' }); }
function abrir(pac, render) {
  if (C.pac === pac) return;
  cerrarMensajes(); C.pac = pac;
  C.baja = backend().escuchar(`mensajes/${pac}`, (v) => { C.lista = v || {}; render(); });
}

const LIMITES = [
  ['Solo dudas administrativas', 'turnos, órdenes, papeles, horarios o cómo usar la app.'],
  ['No es una consulta médica ni la reemplaza', 'por acá no se dan diagnósticos, no se indican ni se cambian tratamientos y no se interpretan estudios. Para eso, pedí un turno.'],
  ['La respuesta puede demorar', 'no es inmediata y no hay un plazo garantizado.'],
  ['Ante una urgencia, no esperes la respuesta', 'andá a una guardia o llamá al 107.'],
];
const recordatorio = () => h('div.msj-aviso', { role: 'note' }, icono('alerta', { tam: 20 }), h('p', h('strong', 'Solo dudas administrativas. No es una consulta médica. '), 'La respuesta puede demorar y no tiene un plazo garantizado. Urgencias: guardia o 107.'));

function burbujas(yo) {
  if (!C.lista) return cargando('Buscando los mensajes…');
  const l = Object.values(C.lista).sort((a, b) => a.t - b.t);
  if (!l.length) return vacio('texto', 'Todavía no hay mensajes', yo === 'paciente' ? 'Escribí tu duda administrativa abajo.' : 'Este paciente todavía no escribió.');
  const caja = h('ol.msj-lista', { 'aria-label': 'Conversación' }, ...l.map((m) => h(`li.msj${m.de === yo ? '.msj--mio' : ''}`, h('small', m.de === yo ? 'Vos' : m.de === 'medico' ? m.nombre || 'Consultorio' : 'Paciente', ` · ${fechaHora(m.t)}`), h('p', m.texto))));
  requestAnimationFrame(() => { caja.scrollTop = caja.scrollHeight; });
  return caja;
}
function redactar({ etiqueta, boton, enviar }) {
  const cuenta = h('small.msj-cuenta', { 'aria-live': 'polite' });
  const area = h('textarea', { id: 'msj-texto', rows: 3, maxlength: MAX, value: C.borrador, oninput: () => { C.borrador = area.value; ver(); } });
  const btn = h('button.btn.btn--primario', { type: 'button', onclick: async () => {
    const texto = area.value.trim(); if (!texto || btn.disabled) return;
    if (navigator.onLine === false) { toast('No hay internet. Tu texto sigue acá: tocá enviar cuando vuelva.', 'error', 6000); return; }
    btn.disabled = true;
    try { if (await enviar(texto)) { C.borrador = ''; area.value = ''; area.blur(); } }
    catch (e) { console.error(e); toast('No se pudo enviar. Revisá la conexión: tu texto sigue acá.', 'error', 6000); }
    ver();
  } }, icono('enviar', { tam: 16 }), boton);
  const ver = () => { btn.disabled = !area.value.trim(); cuenta.textContent = `${area.value.length} de ${MAX}`; };
  ver();
  return h('div.msj-redactar', h('label', { for: 'msj-texto' }, etiqueta), area, h('div.msj-pie', cuenta, btn));
}
async function guardar(pac, m, estado) {
  const B = backend();
  await B.actualizar('', { [`mensajes/${pac}/${B.nuevaClave()}`]: { ...m, t: B.TS }, ...Object.fromEntries(Object.entries({ ...estado, ultimo: B.TS, de: m.de }).map(([k, v]) => [`mensajesEstado/${pac}/${k}`, v])) });
}

/* ---------- Paciente ---------- */
export function vistaMensajesPaciente({ uid, perfil, estado, render }) {
  const B = backend();
  const cab = heroe('mensajes', 'Mensajes', 'Dudas administrativas con el consultorio');
  if (!estado?.acepto) {
    const btn = h('button.btn.btn--primario.btn--grande', { type: 'button', disabled: true, onclick: async () => {
      btn.disabled = true;
      try { await B.actualizar('', { [`mensajesEstado/${uid}/acepto`]: B.TS, [`mensajesEstado/${uid}/n`]: `${perfil.apellido}, ${perfil.nombre}` }); }
      catch (e) { console.error(e); toast('No se pudo guardar. Revisá la conexión.', 'error'); btn.disabled = false; }
    } }, 'Empezar a escribir');
    return h('div.seccion', cab, tarjeta('Antes de escribir', { icono: 'alerta', seccion: 'mensajes' },
      h('ul.msj-limites', ...LIMITES.map(([a, b]) => h('li', h('strong', `${a}: `), b))),
      h('label.check.check--legal', h('input', { type: 'checkbox', onchange: (e) => { btn.disabled = !e.target.checked; } }), h('span', 'Leí y entiendo que esto no es una consulta médica y que la respuesta puede demorar.')), btn));
  }
  abrir(uid, render);
  if (estado.paraPaciente) B.actualizar('', { [`mensajesEstado/${uid}/paraPaciente`]: false }).catch((e) => console.warn(e));
  const hoy = Object.values(C.lista || {}).filter((m) => m.de === 'paciente' && B.ahora() - m.t < 86400000).length;
  return h('div.seccion', cab, recordatorio(), tarjeta('Tu conversación', { icono: 'texto', seccion: 'mensajes' }, burbujas('paciente'),
    hoy >= POR_DIA ? aviso('info', 'Llegaste al máximo de mensajes por hoy. Podés seguir mañana.') : redactar({ etiqueta: 'Tu duda administrativa', boton: 'Enviar', enviar: async (texto) => {
      if (pareceSintoma(texto) && !(await confirmar({ titulo: '¿Es un síntoma o una urgencia?', si: 'Es administrativo, enviar', no: 'Volver',
        texto: 'Por acá no se responden consultas médicas y nadie lee los mensajes en el momento. Si te sentís mal, andá a una guardia o llamá al 107. Para una consulta, pedí un turno.' }))) return false;
      await guardar(uid, { de: 'paciente', texto }, { n: `${perfil.apellido}, ${perfil.nombre}`, paraMedico: true });
      toast('Mensaje enviado. La respuesta puede demorar.', 'ok'); return true;
    } })));
}

/* ---------- Médico ---------- */
const M = { pac: null };
export const abrirConversacion = (pac) => { M.pac = pac; };
export const sinResponder = (estados) => Object.values(estados || {}).filter((e) => e?.paraMedico).length;
const RAPIDAS = [['Necesita consulta', 'Eso necesita una consulta médica y no lo puedo responder por este medio. Por favor pedí un turno. Si te sentís mal, andá a una guardia o llamá al 107.'], ['Admisión', 'Para eso acercate a Admisión y Egresos con tu DNI, la credencial y la orden médica.']];
export function vistaMensajesMedico({ perfil, estados, indice, abrirFicha, render }) {
  const B = backend();
  const cab = heroe('mensajes', 'Mensajes', 'Dudas administrativas de los pacientes');
  if (M.pac) {
    const pac = M.pac, e = estados?.[pac] || {};
    abrir(pac, render);
    return h('div.seccion', cab, h('button.btn-link', { type: 'button', onclick: () => { M.pac = null; cerrarMensajes(); render(); } }, '← Todas las conversaciones'), recordatorio(),
      tarjeta(e.n || indice?.[pac]?.n || 'Paciente', { icono: 'texto', seccion: 'mensajes', extra: h('button.btn-link', { type: 'button', onclick: () => abrirFicha(pac) }, 'Ver ficha') }, burbujas('medico'),
        h('div.msj-rapidas', ...RAPIDAS.map(([t, x]) => h('button.btn.btn--suave', { type: 'button', onclick: () => { const a = document.getElementById('msj-texto'); a.value = x; a.dispatchEvent(new Event('input')); a.focus(); } }, t)),
          e.paraMedico ? h('button.btn.btn--suave', { type: 'button', onclick: () => B.actualizar('', { [`mensajesEstado/${pac}/paraMedico`]: false }).then(() => toast('Quedó como resuelto', 'ok')).catch((er) => { console.error(er); toast('No se pudo guardar', 'error'); }) }, 'Marcar resuelto') : null),
        redactar({ etiqueta: 'Tu respuesta (solo administrativa)', boton: 'Responder', enviar: async (texto) => {
          const yaTenia = !!estados?.[pac]?.paraPaciente;
          await guardar(pac, { de: 'medico', texto, nombre: `${perfil.datos.nombre} ${perfil.datos.apellido}` }, { paraMedico: false, paraPaciente: true, n: e.n || indice?.[pac]?.n || 'Paciente' });
          toast('Respuesta enviada', 'ok');
          // Un solo correo por tanda sin leer, y sin el texto (la respuesta se lee en la app)
          if (!yaTenia) enviarCorreo({ tipo: 'mensaje', pac, secciones: [['Tenés una respuesta del consultorio', ['Entrá a Metria → Mensajes para leerla.', 'Los mensajes son solo para dudas administrativas: no son una consulta médica. Ante una urgencia, andá a una guardia o llamá al 107.']]] }).catch((er) => console.warn(er));
          return true;
        } })));
  }
  const l = Object.entries(estados || {}).filter(([, e]) => e?.ultimo).sort((a, b) => (!!b[1].paraMedico - !!a[1].paraMedico) || b[1].ultimo - a[1].ultimo);
  return h('div.seccion', cab, recordatorio(), l.length ? h('div.msj-hilos', ...l.map(([pac, e]) => h('button.msj-hilo', { type: 'button', onclick: () => { M.pac = pac; render(); } }, h('div', h('strong', e.n || 'Paciente'), h('small', `Último mensaje: ${fechaHora(e.ultimo)}`)), chip(e.paraMedico ? 'Sin responder' : e.paraPaciente ? 'Respondido, sin leer' : 'Al día', e.paraMedico ? 'aviso' : 'neutro'))))
    : vacio('texto', 'No hay mensajes', 'Cuando un paciente te escriba, lo vas a ver acá y en el Panel.'));
}
