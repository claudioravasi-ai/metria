/* ============================================================
   Resultado de la biopsia (27-12-2026).
   Paciente: aviso de que falta y un lugar para mandarlo (foto o PDF), desde su cuenta o desde el correo, sin cuenta.
   Médico: ventana con quiénes lo mandaron y «VER» para adjuntarlo a su informe en LUMEN.
   ============================================================ */
import { h, montar } from '../core/dom.js';
import { icono } from '../core/iconos.js';
import { aviso, cargando, confirmar, estiloSeccion, fechaHora, modal, toast } from '../core/ui.js';
import { CONFIG } from '../config.js';
import { TIPOS_LUMEN } from '../data/lumen.js';
import * as P from '../data/patologia.js';
import { logo } from './shell.js';

const verFecha = (iso) => iso.split('-').reverse().join('/');
const nHojas = (n) => `${n} hoja${n === 1 ? '' : 's'}`;

/* ---------- Paciente: elegir y mandar ---------- */
/** quien: { k } o { lumen } con su sesión, o { k, t, dni } desde el correo. datos: { dni, nombre } del estudio, para comprobar que el informe es suyo. */
function cargador(quien, datos, { alListo }) {
  let hojas = [], lote = P.nuevoLote(), ocupado = false;
  const lista = h('div.ap-hojas'), nota = h('div', { role: 'status', 'aria-live': 'polite' });
  const entrada = h('input', { type: 'file', accept: 'application/pdf,image/*', multiple: true, onchange: async (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) await sumar(f); } });
  const btn = h('button.btn.btn--primario', { type: 'button', onclick: mandar }, 'Enviar a mi médico');
  const falta = h('div.ayuda', { 'aria-live': 'polite' }), elegir = h('span');
  const el = h('div.ap-carga',
    h('label.btn.btn--suave.subir-firma', icono('imagen', { tam: 18 }), elegir, entrada),
    lista, nota, btn, falta);
  pintar();
  return el;

  function pintar() {
    elegir.textContent = hojas.length ? 'Agregar otra hoja' : 'Elegir foto o PDF';
    entrada.disabled = ocupado || hojas.length >= P.MAX_HOJAS;
    entrada.closest('label').classList.toggle('apagado', entrada.disabled);
    const no = hojas.length ? P.porQueNo(hojas, datos) : null;
    btn.disabled = ocupado || !hojas.length || !!no;
    montar(falta, ocupado ? '' : no ? aviso('peligro', no) : hojas.length ? aviso('ok', 'El DNI, el nombre y el apellido coinciden con los tuyos.') : 'Elegí el informe para poder enviarlo.');
    montar(lista, ...hojas.map(({ u }, i) => h('figure', h('img', { src: u, alt: `Hoja ${i + 1}`, onclick: () => verGrande(u, i + 1) }), h('figcaption', `Hoja ${i + 1}`),
      h('button.btn-link.btn-peligro', { type: 'button', disabled: ocupado, 'aria-label': `Quitar la hoja ${i + 1}`, onclick: () => { hojas.splice(i, 1); lote = P.nuevoLote(); montar(nota); pintar(); } }, 'Quitar'))));
  }
  async function sumar(archivos) {
    ocupado = true; pintar(); montar(nota, cargando('Leyendo el informe para comprobar que sea tuyo… Puede tardar un minuto la primera vez.'));
    try {
      const r = await P.preparar(archivos, P.MAX_HOJAS - hojas.length, datos);
      hojas.push(...r.hojas); lote = P.nuevoLote();
      montar(nota, r.recorte ? aviso('aviso', `Entran hasta ${P.MAX_HOJAS} hojas: las demás quedaron afuera.`) : null);
    } catch (e) { montar(nota, aviso('peligro', P.textoError(e))); }
    ocupado = false; pintar();
  }
  async function mandar() {
    if (ocupado || !hojas.length) return;
    ocupado = true; pintar(); montar(nota, cargando('Enviando… no cierres esta pantalla.'));
    try { await P.enviarHojas(quien, hojas.map((x) => x.u), lote); P.cerrarLector(); alListo(hojas.length); }
    catch (e) { console.warn(e); ocupado = false; pintar(); montar(nota, aviso('peligro', P.textoError(e))); }
  }
}
function verGrande(u, n) { modal({ titulo: `Hoja ${n}`, ancho: 900, cuerpo: h('img.ap-grande', { src: u, alt: `Hoja ${n}` }) }); }

const LO_VEN = 'La app lee el informe en tu equipo para comprobar que sea tuyo. Lo ven solo los médicos de la Unidad.';
const GRACIAS = 'Tu médico ya tiene el aviso. Cuando lo revise y actualice tu informe, te llega un correo.';

export function subirDesdeCuenta(x) {
  const quien = x.k ? { k: x.k } : { lumen: x.lumen }, zona = h('div', cargando('Un momento…'));
  const m = modal({ titulo: 'Enviar el resultado de la biopsia', ancho: 620, cuerpo: h('div.ap-carga',
    h('p', `Estudio del ${verFecha(x.fecha)}. Mandá el informe de anatomía patológica que te dio el laboratorio: el PDF o una foto de cada hoja.`),
    zona,
    h('p.ayuda', LO_VEN)), alCerrar: () => P.cerrarLector() });
  P.abrirEnlace(quien).then((r) => montar(zona, cargador(quien, r, { alListo: () => { m.cerrar(); toast('Enviado. Tu médico ya tiene el aviso.', 'ok', 5000); } })), (e) => { console.warn(e); montar(zona, aviso('peligro', P.textoError(e))); });
}

/** Aviso según en qué está el resultado. Devuelve null si no hay nada que decir. */
export function avisoBiopsia(x) {
  const dia = verFecha(x.fecha), subir = (t) => h('button.btn-link', { type: 'button', onclick: () => subirDesdeCuenta(x) }, t);
  if (x.estado === 'espera') return aviso('aviso', h('span', h('strong', 'Falta el resultado de tu biopsia. '), `En tu estudio del ${dia} se tomaron muestras. `, x.dias < 25 ? 'Cuando el laboratorio te dé el informe, mandáselo a tu médico desde acá. ' : 'El informe ya debería estar listo: retiralo y mandáselo a tu médico. ', subir('Enviar el resultado')));
  if (x.estado === 'otra') return aviso('peligro', h('span', h('strong', 'Mandá de nuevo el resultado de tu biopsia. '), `Lo que subiste del estudio del ${dia} no se lee bien o no es el informe del laboratorio. `, subir('Enviar otra vez')));
  if (x.estado === 'subido') return aviso('ok', h('span', h('strong', 'Tu médico ya recibió el resultado de tu biopsia. '), 'Cuando actualice tu informe, te avisamos. ', subir('Agregar otra hoja')));
  if (x.estado === 'consulta') return aviso('info', h('span', h('strong', 'Tu médico ya vio el resultado de tu biopsia. '), `Pedí una consulta para hablar sobre tu estudio del ${dia}.`));
  if (x.estado === 'listo') return aviso('ok', h('span', h('strong', 'Tu informe está actualizado. '), `Tu médico ya vio el resultado de la biopsia de tu estudio del ${dia}: abrí de nuevo el informe para leerlo.`));
  return null;
}

/* ---------- Paciente: desde el correo, sin cuenta (…/#ap/<registro>.<enlace>) ---------- */
export function pantallaSubir(k, t, { onEntrar }) {
  const raiz = document.getElementById('app');
  const marco = (...c) => { montar(raiz, h('div.acceso', h('div.acceso-fondo', h('i'), h('i'), h('i'), h('i')), h('header.acceso-top', logo()), h('main.acceso-main.estado-publico', ...c), h('footer.acceso-pie', h('span', 'Unidad de Endoscopía · tus datos viajan cifrados')))); window.scrollTo(0, 0); };
  const gema = (i) => h('span.puerta-gema', icono(i, { tam: 26 }));
  const irApp = () => h('button.btn.btn--suave', { type: 'button', onclick: onEntrar }, 'Ir a METRIA');
  const fin = (i, titulo, texto) => marco(h('section.acceso-card.centro', { tabindex: -1 }, gema(i), h('h2', titulo), h('p', texto), irApp()));
  pedirDni();

  function pedirDni() {
    const dni = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 14, id: 'ap-dni', oninput: () => { ver(); error.textContent = ''; } });
    const error = h('p.form-error', { role: 'alert' });
    const btn = h('button.btn.btn--primario', { type: 'submit' }, 'Seguir'), falta = h('p.ayuda');
    const ver = () => { const ok = dni.value.replace(/[^0-9a-z]/gi, '').length >= 6; btn.disabled = !ok; falta.textContent = ok ? '' : 'Escribí tu DNI para seguir.'; return ok; };
    marco(h('form.acceso-card', { onsubmit: async (e) => {
      e.preventDefault(); if (!ver()) return;
      btn.disabled = true; btn.textContent = 'Buscando…'; error.textContent = '';
      try { const r = await P.abrirEnlace({ k, t, dni: dni.value.trim() }); subir(dni.value.trim(), r); }
      catch (er) {
        const c = String(er.code || '').replace(/^codigo\//, '');
        if (c === 'ap-cerrado') return fin('ok', 'Ya está', P.textoError(er));
        if (['ap-enlace', 'ap-bloqueado'].includes(c)) return fin('candado', 'Este enlace no se puede usar', P.textoError(er));
        btn.disabled = false; btn.textContent = 'Seguir'; error.textContent = P.textoError(er); dni.focus();
      }
    } }, gema('subir'), h('h2', 'Enviá el resultado de tu biopsia'), h('p', 'Para cuidar tus datos, primero escribí el DNI con el que te hiciste el estudio.'),
    h('div.campo', h('label', { for: 'ap-dni' }, 'DNI'), dni), error, btn, falta));
    ver(); setTimeout(() => dni.focus(), 60);
  }
  function subir(dni, r) {
    if (r.estado === 'cerrado') return fin('ok', 'Ya está', 'Tu médico ya vio el resultado: no hace falta mandarlo otra vez.');
    marco(h('section.acceso-card', gema('subir'), h('h2', 'Enviá el resultado de tu biopsia'),
      h('p', `Estudio del ${verFecha(r.fecha)}. Mandá el informe de anatomía patológica que te dio el laboratorio: el PDF o una foto de cada hoja.`),
      r.hojas ? aviso('ok', `Ya mandaste ${nHojas(r.hojas)}. Si falta alguna, agregala acá.`) : null,
      cargador({ k, t, dni }, { dni, nombre: r.nombre }, { alListo: (n) => fin('ok', '¡Listo! Ya lo mandaste', `Enviaste ${nHojas(n)}. ${GRACIAS}`) }),
      h('p.ayuda', LO_VEN)));
  }
}

/* ---------- Médico ---------- */
const renglon = (b) => { const t = [...new Set(Object.values(b.informes || {}).map((x) => TIPOS_LUMEN[x.tipo]).filter(Boolean))]; return `${t.length ? t.join(' y ') : TIPOS_LUMEN[b.tipo] || 'Endoscopía'} del ${verFecha(b.fecha)}`; };
const listaSubidos = (l, antes) => h('ul.ap-lista', ...l.map((b) => h('li', h('div', h('strong', b.nombre || 'Paciente'), h('small', `${renglon(b)} · ${nHojas(b.subido.n)} · ${fechaHora(b.subido.cuando)}`)),
  h('button.btn.btn--primario', { type: 'button', 'aria-label': `Ver el resultado de ${b.nombre || 'este paciente'}`, onclick: () => { antes?.(); verResultado(b); } }, 'VER'))));

export function tarjetaSubidos(biopsias) {
  const l = P.subidos(biopsias); if (!l.length) return null;
  return h('section.card.card--alerta-pro', { style: estiloSeccion('endoscopia') },
    h('div.alerta-pro', h('span.alerta-pro-ico.latido', icono('subir', { tam: 24 })), h('div', h('strong', l.length === 1 ? 'Un paciente mandó el resultado de su biopsia' : `${l.length} pacientes mandaron el resultado de su biopsia`), h('p', 'Miralo y adjuntalo a su informe.'))),
    listaSubidos(l));
}

const avisados = new Set();
/** Ventana al entrar y cada vez que llega uno. No se abre encima de otra: espera al próximo dibujo. */
export function ventanaSubidos(biopsias) {
  const l = P.subidos(biopsias), id = (b) => `${b.k}-${b.subido.cuando}`;
  if (!l.some((b) => !avisados.has(id(b))) || document.querySelector('.modal-fondo')) return;
  l.forEach((b) => avisados.add(id(b)));
  const m = modal({ titulo: l.length === 1 ? 'Llegó un resultado de biopsia' : `Llegaron ${l.length} resultados de biopsia`, ancho: 620,
    cuerpo: h('div', h('p', l.length === 1 ? 'Este paciente subió su informe de anatomía patológica:' : 'Estos pacientes subieron su informe de anatomía patológica:'), listaSubidos(l, () => m.cerrar())),
    acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Más tarde')] });
}

export function verResultado(b) {
  const zona = h('div.ap-ver', cargando('Abriendo las hojas…'));
  const m = modal({ titulo: b.nombre || 'Resultado de biopsia', ancho: 900, cuerpo: h('div', h('p.ayuda', `${renglon(b)}${b.medico ? ` · Informó ${b.medico}` : ''} · Lo mandó el ${fechaHora(b.subido.cuando)}`), zona) });
  const traer = async () => {
    try {
      const hojas = await P.verHojas(b);
      montar(zona, ...(hojas.length ? hojas.map((u, i) => h('img.ap-grande', { src: u, alt: `Hoja ${i + 1} de ${hojas.length}` })) : [aviso('aviso', 'Las hojas ya no están.')]), acciones(hojas.length));
      requestAnimationFrame(() => { m.cuerpo.scrollTop = 0; m.caja.querySelector('.modal-cab button')?.focus({ preventScroll: true }); });
    } catch (e) { console.warn(e); montar(zona, aviso('peligro', 'No se pudieron abrir. Revisá la conexión.'), h('button.btn.btn--suave', { type: 'button', onclick: () => { montar(zona, cargando('Abriendo las hojas…')); traer(); } }, 'Probar de nuevo')); }
  };
  traer();
  const hacer = (t, texto, si, f, listo, peligro) => h(`button.btn-link${peligro ? '.btn-peligro' : ''}`, { type: 'button', onclick: async (e) => {
    const b0 = e.currentTarget; if (!(await confirmar({ titulo: t, texto, si, peligro }))) return;
    b0.disabled = true;
    try { const r = await f(b.k); m.cerrar(); toast(listo(r), 'ok', 5000); } catch (er) { console.warn(er); b0.disabled = false; toast('No se pudo guardar. Revisá la conexión.', 'error'); }
  } }, t);
  function acciones(hay) {
    return h('div.ap-acciones',
      hay ? h('button.btn.btn--primario', { type: 'button', onclick: () => { window.open(`${CONFIG.lumen.url}#ap=${b.k}`, '_blank', 'noopener,noreferrer'); m.cerrar(); } }, 'Adjuntar a su informe en LUMEN') : null,
      hay ? h('p.ayuda', 'Se abre el informe original con estas hojas: cargás el resultado, cambiás el control si hace falta y firmás la versión nueva. Al paciente le llega el aviso solo.') : null,
      hacer('No se lee o no es el informe', 'Se borran estas hojas y se le pide al paciente que lo mande otra vez.', 'Pedir otra vez', P.pedirOtra, (r) => (r.avisado ? 'Se lo pedimos por correo' : 'Se lo pedimos en METRIA. No tiene correo cargado: avisale vos.'), true),
      hacer('Ya lo resolví sin cambiar el informe', 'Sale de tus pendientes. El paciente va a leer que ya viste el resultado y que pida una consulta.', 'Sí, ya está', P.darPorResuelto, () => 'Listo: salió de tus pendientes'));
  }
}
