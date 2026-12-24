/* ============================================================
   App del paciente
   Escucha sus ramas de la base en vivo: si el médico sube un estudio
   o cambia el plan desde otro equipo, se ve al instante.
   ============================================================ */

import { h, montar } from '../core/dom.js';
import { icono } from '../core/iconos.js';
import { tarjeta, chip, aviso, fmt, fmt0, fecha, duracion, estiloSeccion, SECCIONES, hoyISO, cerrarTodos } from '../core/ui.js';
import * as G from '../ui/graficos.js';
import { inclinar, contar, ecg } from '../ui/efectos.js';
import { evaluarPaciente } from '../engine/evaluar.js';
import * as GL from '../engine/glp1.js';
import { backend, estadoEstudio, purgarVencidos } from '../data/servicio.js';
import { CONFIG } from '../config.js';
import { marco, barraDemo } from './shell.js';
import { seccionMetabolismo, seccionCuerpo, seccionCorazon, seccionLaboratorio } from './secciones.js';
import { fichaDatos } from './datos-form.js';
import { completitud } from '../engine/riesgo.js';
import { vistaEstudiosPaciente } from './estudios.js';
import { vistaTratamientoPaciente, vistaTratamientoSugerido } from './tratamiento.js';
import { vistaPrivacidad } from './legal.js';
import { vistaManual } from './manual.js';
import { vistaPlan } from './plan.js';
import { TIPOS_LUMEN, cuantasEndoscopias, endoscopias, ponerAlDia, tratamientosDe } from '../data/lumen.js';
import { conLumen } from '../engine/calendario.js';
import { sumar, traidoDeLumen } from './lumen.js';
import { recetaNueva } from './recetas.js';
import { vistaMensajesPaciente, cerrarMensajes } from './mensajes.js';
import { vistaEndoPaciente, alEntrarEndo, avisoAutorizar, guardarBorradorEndo, olvidarBorradorEndo, plazoBorrador } from './endoscopia.js';
import { tarjetaControlesPaciente } from './seguimiento.js';
import { turnoActivo, estadoVisible, ESTADOS, ESTUDIOS, fechaCorta, hora as horaTurno, dentroDe48h, faltaTexto } from '../engine/endoscopia.js';

// Lo digestivo y endoscópico primero; lo metabólico y cardiovascular, como complemento
const ITEMS = ['inicio', 'endoscopia', 'estudios', 'datos', 'mensajes', 'plan', 'metabolismo', 'cuerpo', 'corazon', 'laboratorio', 'tratamiento', 'privacidad', 'ayuda'];
const COMPLEMENTOS = ['plan', 'metabolismo', 'cuerpo', 'corazon', 'laboratorio', 'tratamiento'];
/** Con los complementos apagados queda solo «Tratamiento», y solo para quien ya tiene un plan de su médico. */
const apagado = (i) => !CONFIG.complementos && COMPLEMENTOS.includes(i) && i !== 'tratamiento';
const PRINCIPALES = ['inicio', 'endoscopia', 'estudios', 'datos'];

export function appPaciente(perfil, { onSalir, onBorrado }) {
  const B = backend();
  const uid = perfil.uid;
  const S = { perfil: perfil.datos, pac: {}, estudios: {}, auditoria: {}, verificado: null, listo: { pac: false, est: false }, turnos: {}, endoConfig: null, agenda: {}, ocupacion: {}, espera: null, esperaAnon: {}, seg: null };
  let form = null, pendiente = false, programado = false, inicioVisto = false;
  const bajas = [];

  // «Tratamiento sugerido» aparece cuando LUMEN trae uno, o si un médico ya había cargado un plan de dosis
  const items = () => ITEMS.filter((i) => !apagado(i) && (i !== 'tratamiento' || S.pac.plan || tratamientosDe(S.lumen).length));
  const seccion = () => { const s = location.hash.slice(1); return items().includes(s) ? s : 'inicio'; };
  const ir = (id) => { if (location.hash.slice(1) === id) render(); else location.hash = id; };

  // Si la persona está escribiendo, el cambio que llega de otro equipo espera a que salga del campo
  let esperandoFoco = false;
  function programar() {
    if (programado) return;
    const act = document.activeElement;
    if (act?.closest?.('#contenido') && act.matches('input, textarea, select')) {
      if (!esperandoFoco) { esperandoFoco = true; act.addEventListener('blur', () => { esperandoFoco = false; setTimeout(programar, 120); }, { once: true }); }
      return;
    }
    programado = true;
    requestAnimationFrame(() => { programado = false; render(); });
  }

  /** Todavía no tiene nada en la app: lo que cargue se borra si no termina el pedido. Es lo mismo que mira el servidor (RAMAS_QUE_PROTEGEN). */
  const hay = (o) => Object.keys(o || {}).length > 0;
  const esNuevo = () => S.listo.tur && S.listo.pac && S.listo.est && !hay(S.turnos) && !S.espera && !hay(S.estudios) && !hay(S.lumen) && !S.msj && !hay(S.segBase) && !S.verificado && !S.pac.plan && !hay(S.recetas);
  bajas.push(B.escuchar(`verificados/${uid}`, (v) => { S.verificado = v; if (seccion() !== 'datos') programar(); }));
  bajas.push(B.escuchar(`pacientes/${uid}`, (v) => {
    // Se borró lo guardado (venció el pedido o dio la baja): vuelve a empezar, sin dejar datos sueltos
    if (!v?.perfil) { setTimeout(() => { if (!detenido) { detener(); olvidarBorradorEndo(); onBorrado?.(); } }); return; }
    S.pac = v || {}; if (v?.perfil) S.perfil = v.perfil; S.listo.pac = true;
    if (seccion() === 'datos' && form?.sucio) { pendiente = true; mostrarBanner(); return; }
    programar();
  }));
  bajas.push(B.escuchar(`estudios/${uid}`, (v) => {
    S.estudios = v || {}; S.listo.est = true;
    // Lo vencido (p. ej. a la 3.ª descarga) se borra en el acto, sin esperar el reloj de un minuto
    if (Object.values(S.estudios).some((m) => estadoEstudio(m).id === 'vencido')) setTimeout(() => purgarVencidos(perfil), 300);
    if (seccion() !== 'datos') programar();
  }));
  // Turnos de endoscopia: los del paciente, la configuración y las fechas abiertas (sin datos de otros pacientes)
  bajas.push(B.escuchar(`turnosEndo/${uid}`, (v) => { S.turnos = v || {}; S.listo.tur = true; if (['endoscopia', 'inicio', 'estudios'].includes(seccion())) programar(); }));
  bajas.push(B.escuchar(`recetasPrep/${uid}`, (v) => { S.recetas = v || {}; if (['endoscopia', 'inicio'].includes(seccion())) programar(); }));
  bajas.push(B.escuchar(`estudiosLumen/${uid}`, (v) => {
    S.lumen = v || {}; S.seg = conLumen(S.segBase, S.lumen); if (seccion() !== 'datos') programar();
    const enlace = traidoDeLumen(); // viene del botón «Sumar a METRIA» de LUMEN
    if (enlace) { ir('estudios'); setTimeout(() => sumar(uid, 'paciente', S.lumen, enlace), 60); }
  }));
  bajas.push(B.escuchar(`estudiosLumenLlave/${uid}`, (v) => { S.lumenLlaves = v || {}; if (S.lumen) ponerAlDia(uid, S.lumen, S.lumenLlaves); if (seccion() === 'estudios') programar(); }));
  bajas.push(B.escuchar(`tratamientoMedico/${uid}`, (v) => { S.ttoMedico = v || {}; if (seccion() === 'tratamiento') programar(); }));
  bajas.push(B.escuchar(`mensajesEstado/${uid}`, (v) => { S.msj = v; if (seccion() !== 'datos') programar(); }));
  bajas.push(B.escuchar(`seguimiento/${uid}`, (v) => { S.segBase = v; S.seg = conLumen(S.segBase, S.lumen); if (['endoscopia', 'inicio'].includes(seccion())) programar(); }));
  bajas.push(B.escuchar(`esperaEndo/${uid}`, (v) => { S.espera = v; if (['endoscopia', 'inicio'].includes(seccion())) programar(); }));
  bajas.push(B.escuchar('esperaAnon', (v) => { S.esperaAnon = v || {}; if (seccion() === 'endoscopia') programar(); }));
  bajas.push(B.escuchar('endoConfig', (v) => { S.endoConfig = v; if (seccion() === 'endoscopia') programar(); }));
  bajas.push(B.escucharDesde('agendaEndo', hoyISO(B.ahora()), (v) => { S.agenda = v || {}; if (seccion() === 'endoscopia') programar(); }));
  bajas.push(B.escucharDesde('ocupacionEndo', hoyISO(B.ahora()), (v) => { S.ocupacion = v || {}; if (seccion() === 'endoscopia') programar(); }));
  bajas.push(B.escuchar(`compartidosPac/${uid}`, (v) => { S.compartidos = v || {}; if (seccion() === 'estudios') programar(); }));
  bajas.push(B.escuchar(`auditoria/${uid}`, (v) => { S.auditoria = v || {}; if (seccion() === 'privacidad') programar(); }));
  window.addEventListener('hashchange', render);
  purgarVencidos(perfil).then((n) => n && console.info(`Se borraron ${n} estudios vencidos`));
  // El contador de vencimiento de los estudios se refresca cada minuto
  // y lo vencido se borra aunque la app quede abierta
  const reloj = setInterval(() => {
    if (Object.values(S.estudios).some((m) => estadoEstudio(m).id === 'vencido')) purgarVencidos(perfil);
    if (['estudios', 'inicio'].includes(seccion())) programar();
  }, 60000);

  function mostrarBanner() {
    const c = document.getElementById('contenido');
    if (!c || c.querySelector('.banner-remoto')) return;
    c.prepend(aviso('aviso', h('span', 'Tus datos se actualizaron desde otro equipo o por tu médico. ',
      h('button.btn-link', { type: 'button', onclick: () => { pendiente = false; form = null; render(); } }, 'Ver la versión nueva'), ' (se descartan los cambios sin guardar).')));
    c.firstChild.classList.add('banner-remoto');
  }

  function render() {
    if (!S.listo.pac || detenido) return;
    const id = seccion();
    if (id === 'endoscopia' && document.getElementById('contenido')?.dataset.sec !== 'endoscopia') alEntrarEndo();
    const ev = evaluarPaciente(S.perfil, S.pac.clinica || {}, new Date(B.ahora()), { planActivo: S.pac.plan?.estado === 'activo' });
    const irDatos = () => ir('datos');
    let contenido;
    switch (id) {
      case 'datos':
        form = fichaDatos({ uid, perfil: S.perfil, pac: S.pac, quien: { rol: 'paciente', uid }, onGuardado: () => { form = null; } });
        contenido = form.el;
        break;
      case 'metabolismo': contenido = seccionMetabolismo(ev, { rol: 'paciente', irDatos }); break;
      case 'cuerpo': contenido = seccionCuerpo(ev, { rol: 'paciente', mediciones: S.pac.mediciones, irDatos }); break;
      case 'corazon': contenido = seccionCorazon(ev, { rol: 'paciente', irDatos }); break;
      case 'laboratorio': contenido = seccionLaboratorio(ev, { rol: 'paciente', irDatos }); break;
      case 'plan': contenido = vistaPlan(ev, { rol: 'paciente' }); break;
      case 'tratamiento': contenido = vistaTratamientoSugerido({ lumen: S.lumen, cambios: S.ttoMedico, plan: S.pac.plan, verPlan: () => vistaTratamientoPaciente({ ev, plan: S.pac.plan, tolerancia: S.pac.tolerancia, uid }) }); break;
      case 'estudios': contenido = vistaEstudiosPaciente({ uid, estudios: S.estudios, compartidos: S.compartidos, lumen: S.lumen, llaves: S.lumenLlaves, turnos: S.turnos }); break;
      case 'endoscopia': contenido = vistaEndoPaciente({ uid, perfil: S.perfil, pac: S.pac, turnos: S.turnos, recetas: S.recetas, config: S.endoConfig, agenda: S.agenda, ocupacion: S.ocupacion, nuevo: esNuevo(), espera: S.espera, esperaAnon: S.esperaAnon, seg: S.seg, render: programar }); break;
      case 'mensajes': contenido = vistaMensajesPaciente({ uid, perfil: S.perfil, estado: S.msj, render: programar }); break;
      case 'privacidad': contenido = vistaPrivacidad({ uid, perfil: S.perfil, auditoria: S.auditoria, estudios: S.estudios }); break;
      case 'ayuda': contenido = vistaManual('paciente'); break;
      default: contenido = inicio(ev);
    }
    if (id !== 'datos') form = null;
    if (id !== 'mensajes') cerrarMensajes();
    const nuevos = Object.values(S.estudios).filter((m) => estadoEstudio(m).id === 'nuevo').length;
    const scroll = window.scrollY;
    const mismo = document.getElementById('contenido')?.dataset.sec === id;
    montar(document.getElementById('app'), marco({
      items: items().map((i) => ({ id: i, grupo: CONFIG.complementos && COMPLEMENTOS.includes(i) ? 'Complementos' : ['privacidad', 'ayuda'].includes(i) ? 'Tu cuenta' : null, badge: i === 'mensajes' && S.msj?.paraPaciente ? 1 : i === 'estudios' && nuevos ? nuevos : i === 'endoscopia' && Object.values(S.turnos).filter(turnoActivo).length ? Object.values(S.turnos).filter(turnoActivo).length : null })),
      principales: PRINCIPALES, actual: id, onIr: ir, onSalir: salir,
      usuario: `${S.perfil.nombre} ${S.perfil.apellido}`, rolTexto: 'Paciente',
      extraTop: barraDemo(programar), contenido,
    }));
    document.getElementById('contenido').dataset.sec = id;
    if (mismo) window.scrollTo(0, scroll); else { window.scrollTo(0, 0); document.getElementById('contenido').focus({ preventScroll: true }); }
  }

  function inicio(ev) {
    const nombre = S.perfil.nombre;
    const hora = new Date().getHours();
    const saludo = hora < 12 ? 'Buen día' : hora < 20 ? 'Buenas tardes' : 'Buenas noches';
    const avisos = [];
    const lista = Object.entries(S.estudios);
    const nuevos = lista.filter(([, m]) => estadoEstudio(m).id === 'nuevo');
    const porVencer = lista.filter(([, m]) => estadoEstudio(m).id === 'descargado');
    if (nuevos.length) avisos.push(aviso('ok', h('span', h('strong', `Tenés ${nuevos.length === 1 ? 'un estudio nuevo' : nuevos.length + ' estudios nuevos'}. `), h('button.btn-link', { type: 'button', onclick: () => ir('estudios') }, 'Ver y descargar'))));
    for (const [, m] of porVencer) avisos.push(aviso('aviso', h('span', `«${m.titulo}» se borra en ${duracion(estadoEstudio(m).resta)}. ¿Lo guardaste en tu dispositivo?`)));
    if (S.msj?.paraPaciente) avisos.push(aviso('ok', h('span', h('strong', 'El consultorio respondió tu mensaje. '), h('button.btn-link', { type: 'button', onclick: () => ir('mensajes') }, 'Leer la respuesta'))));
    if (recetaNueva(S.recetas, S.turnos)) avisos.push(aviso('ok', h('span', h('strong', 'Ya está la receta de tu preparación. '), h('button.btn-link', { type: 'button', onclick: () => ir('endoscopia') }, 'Descargala'))));
    if (S.espera?.oferta?.vence > B.ahora()) avisos.push(aviso('ok', h('span', h('strong', '¡Se liberó un lugar para tu estudio! '), h('button.btn-link', { type: 'button', onclick: () => ir('endoscopia') }, 'Miralo y tomalo'))));
    for (const [id, t] of Object.entries(S.turnos)) if (t.fecha >= hoyISO(B.ahora())) { const a = avisoAutorizar(uid, id, t); if (a) avisos.push(a); }
    for (const t of Object.values(S.turnos).filter((x) => dentroDe48h(x, B.ahora()))) avisos.push(aviso('aviso', h('span', h('strong', `Tu ${ESTUDIOS[t.tipo].corto} es ${faltaTexto(t, B.ahora())} a las ${horaTurno(t.hora)}. `), h('button.btn-link', { type: 'button', onclick: () => ir('endoscopia') }, 'Repasá la preparación'))));
    const ttos = tratamientosDe(S.lumen), salud = completitud(S.pac.endo?.datos || {}, { edad: ev.edad, sexo: ev.sexo });
    if (esNuevo()) {
      const p = plazoBorrador(S.pac);
      avisos.push(aviso('aviso', h('span', h('strong', 'Todavía no pediste tu turno. '), p.vencido ? 'Tus datos están por borrarse. ' : `Guardamos tus datos hasta ${p.texto.replace(/^a /, '')}${p.largo ? ', mientras esperás los estudios' : ''}. `, h('button.btn-link', { type: 'button', onclick: () => ir('endoscopia') }, 'Pedir mi turno'))));
    } else if (!salud.completo) avisos.push(aviso('info', h('span', 'Completá tus datos de salud: hacen falta para hacerte el estudio con seguridad. ', h('button.btn-link', { type: 'button', onclick: () => ir('datos') }, 'Completar'))));
    const plan = S.pac.plan;
    if (plan?.estado === 'activo') {
      const vig = GL.pasoVigente(GL.esquema(plan.farmaco, plan.inicio), hoyISO(B.ahora()));
      const f = GL.farmaco(plan.farmaco);
      if (vig) avisos.push(aviso('info', h('span', h('strong', `Tu dosis: ${GL.fmtDosis(vig.dosis)} mg de ${f.generico} ${f.frecuencia === 'semanal' ? 'por semana' : 'por día'}. `), h('button.btn-link', { type: 'button', onclick: () => ir('tratamiento') }, 'Ver calendario'))));
    }
    const pesos = Object.values(S.pac.mediciones || {}).sort((a, b) => a.fecha - b.fecha).map((m) => m.peso).filter(Boolean);
    const p = ev.prevent;
    const labsMal = ev.labsInt.filter((l) => l.estado !== 'ok').length;

    // Los números suben desde 0 solo la primera vez que se abre Inicio (no en cada actualización en vivo)
    const animar = !inicioVisto;
    inicioVisto = true;
    const cifra = (v, f) => { const el = h('strong.num'); if (animar) contar(el, v, f, 1100); else el.textContent = f(v); return el; };
    const tile = (id, titulo, valor, sub, extra, grande = false) => inclinar(h(`button.tile${grande ? '.tile--grande' : ''}`, { type: 'button', style: estiloSeccion(id), onclick: () => ir(id) },
      h('div.tile-cab', h('span.tile-ico', icono(SECCIONES[id].icono, { tam: 20 })), h('span', titulo), icono('chevron', { tam: 16, clase: 'tile-ir' })),
      h('div.tile-valor', valor), sub ? h('div.tile-sub', sub) : null, extra || null), 5);

    const anilloComp = h('div.completo.completo--grande', h('svg', { viewBox: '0 0 36 36' }, h('circle', { cx: 18, cy: 18, r: 15.5, fill: 'none', stroke: 'rgba(255,255,255,.25)', 'stroke-width': 3 }), h('circle', { cx: 18, cy: 18, r: 15.5, fill: 'none', stroke: '#fff', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-dasharray': `${salud.pct} 100`, pathLength: 100, transform: 'rotate(-90 18 18)' })), h('span.num', `${salud.pct}%`));

    return h('div.seccion',
      h('section.bienvenida', { style: estiloSeccion('inicio') },
        h('div', h('small.fecha-larga', new Date(B.ahora()).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })), h('h1', `${saludo}, ${nombre}`), h('p', 'Tus turnos de endoscopia, tus próximos controles y tus estudios, en un solo lugar.')),
        h('div.bienvenida-comp', anilloComp, h('small', salud.completo ? 'Datos completos' : 'Datos para tu estudio')),
        ecg({ alto: 60 })),
      avisos.length ? h('div.avisos', ...avisos) : null,
      tarjetaControlesPaciente(S.seg),
      puertasPortal(lista.length, nuevos.length),
      h('div.bento',
        tile('datos', 'Mis datos', h('strong.num', `${salud.pct} %`), salud.completo ? 'Completo' : `Falta${salud.faltan.length > 1 ? 'n' : ''} ${salud.faltan.length} respuesta${salud.faltan.length > 1 ? 's' : ''}`),
        ttos.length ? tile('tratamiento', 'Tratamiento sugerido', h('strong', TIPOS_LUMEN[ttos[0].parte]), `Informe del ${fecha(ttos[0].fecha)}`) : null,
        tile('mensajes', 'Mensajes', h('strong', S.msj?.paraPaciente ? 'Respuesta nueva' : 'Escribir'), 'Solo dudas administrativas'),
        tile('privacidad', 'Privacidad', h('strong', 'Protegida'), 'Quién vio tus datos')),
      CONFIG.complementos ? h('section.bloque-extra',
        h('div.bloque-extra-cab', h('h2', 'Complementos'), h('p', 'Metabolismo, cuerpo y corazón: un agregado para cuidarte también por fuera de lo digestivo.')),
      h('div.bento.bento--extra',
        tile('cuerpo', 'Cuerpo', ev.comp ? h('span', cifra(ev.comp.imc, (v) => fmt(v, 1)), h('small', ' IMC')) : '—', ev.comp ? chip(ev.comp.categoria.nombre, ev.comp.categoria.id === 'normal' ? 'ok' : ['sobrepeso', 'bajo'].includes(ev.comp.categoria.id) ? 'aviso' : 'peligro') : 'Cargá peso y talla', pesos.length > 1 ? G.mini(pesos, 'var(--c1)') : null, true),
        tile('metabolismo', 'Metabolismo', ev.ener ? h('span', cifra(ev.ener.tmb, fmt0), h('small', ' kcal basal')) : '—', ev.ener ? `Gasto total ≈ ${fmt0(ev.ener.get)} kcal/día` : 'Faltan datos'),
        tile('corazon', 'Corazón', ev.categoria ? h('strong', { style: { color: ev.categoria.color } }, ev.categoria.nombre) : '—', p.ok ? `${fmt(p.cvd10, 1)} % de riesgo a 10 años` : 'Completá presión y colesterol', null, true),
        tile('laboratorio', 'Laboratorio', ev.labsInt.length ? h('span', cifra(ev.labsInt.length - labsMal, fmt0), h('small', ` de ${ev.labsInt.length} en rango`)) : '—', ev.labs.fecha ? `Análisis del ${fecha(ev.labs.fecha)}` : 'Sin análisis cargados'),
        plan ? tile('tratamiento', 'Tratamiento', h('strong', GL.farmaco(plan.farmaco)?.comercial || 'Plan'), plan.estado === 'activo' ? `Desde el ${fecha(plan.inicio)}` : `Plan ${plan.estado}`) : null,
        tile('plan', 'Plan integral', ev.plan?.dieta ? h('span', cifra(ev.plan.dieta.kcal, fmt0), h('small', ' kcal/día')) : h('strong', '—'), ev.plan?.dieta ? ev.plan.dieta.patron : 'Completá tus datos'),
        )) : null,
      tarjeta('Varios equipos a la vez', { icono: 'dispositivos', clase: 'card--sutil' }, h('p.ayuda', 'Podés usar la app en el teléfono, la tablet y la computadora al mismo tiempo: los cambios se sincronizan solos.')));
  }

  /** Las dos opciones principales del portal: descargar estudios o pedir un turno de endoscopia. */
  function puertasPortal(nEst, nNuevos) {
    const prox = Object.values(S.turnos).filter(turnoActivo).sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
    const nEndo = cuantasEndoscopias(endoscopias(S.lumen, S.turnos));
    const op = (id, titulo, texto, extra, cta) => inclinar(h('button.portal-op', { type: 'button', style: estiloSeccion(id), onclick: () => ir(id) },
      h('span.portal-op-ico', icono(SECCIONES[id].icono, { tam: 28 })), h('div', h('strong', titulo), h('p', texto), extra), h('span.portal-op-ir', cta, icono('flechaDer', { tam: 16 }))), 5);
    return h('div.portal-ops',
      op('estudios', 'Descargar mis estudios', [nEst ? `${nEst} ${nEst === 1 ? 'estudio disponible' : 'estudios disponibles'}` : null, nEndo ? `${nEndo} ${nEndo === 1 ? 'endoscopía' : 'endoscopías'}` : null].filter(Boolean).join(' · ') || 'Cuando tu médico cargue un estudio, aparece acá.', nNuevos ? chip(`${nNuevos} nuevo${nNuevos > 1 ? 's' : ''}`, 'ok') : null, 'Ver estudios'),
      op('endoscopia', 'Turno de endoscopia', prox ? `${ESTUDIOS[prox.tipo].corto} · ${fechaCorta(prox.fecha)} · ${horaTurno(prox.hora)} h` : 'Endoscopia alta, baja o ambas: pedilo en 4 pasos.', prox ? chip(ESTADOS[estadoVisible(prox)].nombre, ESTADOS[estadoVisible(prox)].tono) : null, prox ? 'Ver mi turno' : 'Solicitar turno'));
  }

  let detenido = false;
  function detener() {
    if (detenido) return;
    detenido = true;
    cerrarTodos();
    bajas.forEach((f) => f && f());
    clearInterval(reloj);
    window.removeEventListener('hashchange', render);
  }
  async function salir() { await guardarBorradorEndo(); detener(); await onSalir(); }

  render();
  return { detener, guardar: guardarBorradorEndo };
}
