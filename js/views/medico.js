/* ============================================================
   App del profesional
   Panel con indicadores en vivo, lista de pacientes, ficha completa
   con el motor clínico, estudios, notas, accesos y (para el titular)
   la habilitación de otros profesionales.
   ============================================================ */

import { tarjetaSubidos, ventanaSubidos } from './patologia.js';
import { subidos } from '../data/patologia.js';
import { h } from '../core/dom.js';
import { icono } from '../core/iconos.js';
import { hoyISO, heroe, tarjeta, chip, aviso, toast, confirmar, modal, fmt, fmt0, fecha, fechaHora, vacio, estiloSeccion, SECCIONES, dniMascara, cargando, cerrarTodos } from '../core/ui.js';
import { evaluarPaciente } from '../engine/evaluar.js';
import { edad as calcEdad } from '../engine/anthro.js';
import * as GL from '../engine/glp1.js';
import { backend, purgarVencidos, purgarRetencion, verificarIdentidad, guardarNota, editarPacienteMedico, borrarPaciente, historial } from '../data/servicio.js';
import { vistaHistorial } from './historial.js';
import { CONFIG } from '../config.js';
import { vistaMensajesMedico, cerrarMensajes, abrirConversacion, sinResponder } from './mensajes.js';
import { vistaEndoMedico, conAvisos } from './endoscopia.js';
import { libroPaciente } from './recetas.js';
import { vistaSeguimientoMedico } from './seguimiento.js';
import * as DE from '../data/endoscopia.js';
import { ESTUDIOS, fechaCorta, hora as horaTurno } from '../engine/endoscopia.js';
import { bandeja as bandejaSeg, todosConLumen } from '../engine/calendario.js';
import { prioridadPaciente, NIVELES } from '../engine/prioridad.js';
import { LUCES, completitud, evaluarRiesgo, resumenRiesgo } from '../engine/riesgo.js';
import { luz, luzFila, panelRiesgo } from './riesgo.js';
import { campo, segmentado } from '../ui/campos.js';
import { marco, barraDemo, ambiente, agrupador, pintar } from './shell.js';
import { inclinar } from '../ui/efectos.js';
import { seccionMetabolismo, seccionCuerpo, seccionCorazon, seccionLaboratorio } from './secciones.js';
import { fichaDatos } from './datos-form.js';
import { riesgoCon, prioridadCon, CAMPOS_PRIORIDAD } from '../data/textos.js';
import { pieTextos } from './textos.js';
import { panelEstudiosMedico } from './estudios.js';
import { tratamientosDe } from '../data/lumen.js';
import { panelTratamientoMedico, vistaTratamientoSugerido } from './tratamiento.js';
import { vistaManual } from './manual.js';
import { vistaPlan } from './plan.js';
import { imprimirInforme } from './informe.js';
import { cambioClave, cambioCorreo, POLITICA, TERMINOS, verTexto } from './legal.js';

const CONFIG_APP = 'Metria';
const RIESGO = { 'muy-alto': ['Muy alto', 'peligro'], alto: ['Alto', 'peligro'], intermedio: ['Intermedio', 'aviso'], limite: ['Limítrofe', 'aviso'], bajo: ['Bajo', 'ok'] };
// Lo digestivo primero (datos, estudios, notas); lo metabólico y cardiovascular después, como complemento
const PESTANAS = [
  ['resumen', 'Resumen', 'grafico', 'panel'], ['datos', 'Datos', 'datos', 'datos'], ['estudios', 'Estudios', 'carpeta', 'estudios'], ['recetas', 'Recetas', 'archivo', 'endoscopia'], ['notas', 'Notas', 'editar', 'ayuda'],
  ['metabolismo', 'Metabolismo', 'llama', 'metabolismo'], ['cuerpo', 'Cuerpo', 'cuerpo', 'cuerpo'], ['corazon', 'Corazón', 'corazon', 'corazon'], ['laboratorio', 'Laboratorio', 'matraz', 'laboratorio'],
  ['tratamiento', 'Tratamiento sugerido', 'pildora', 'tratamiento'], ['plan', 'Plan integral', 'objetivo', 'plan'], ['accesos', 'Accesos', 'ojo', 'privacidad'],
];
const EXTRAS = ['metabolismo', 'cuerpo', 'corazon', 'laboratorio', 'plan'];

export function appMedico(perfil, { onSalir }) {
  const B = backend();
  const S = { listo: {}, indice: {}, solicitudes: {}, medicos: {}, estados: {}, ficha: null, filtro: 'prioridad', busqueda: '', seguimiento: {}, endo: { config: null, agenda: {}, ocupacion: {}, turnos: {}, esperas: {}, envios: {} } };
  const bajas = [];
  let bajasFicha = [];
  let form = null;

  /** Pedidos de turno que esperan que el médico los confirme (de hoy en adelante). */
  const esPedido = (t) => t.estado === 'pedido' && t.fecha >= hoyISO(B.ahora());
  const turnosDesdeHoy = () => Object.values(S.endo.turnos).flatMap((l) => Object.values(l || {})).filter((t) => t.fecha >= hoyISO(B.ahora())).sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`));
  const items = () => [
    { id: 'panel', badge: subidos(S.bio).length || null }, { id: 'pacientes', badge: null },
    { id: 'endoscopia', badge: (Object.values(S.endo.turnos).flatMap((l) => Object.values(l || {})).filter((t) => t.estado === 'suspendido' || esPedido(t)).length + DE.pendientesUnicos(S.endo.envios, S.endo.turnos).filter(({ e }) => S.endo.turnos?.[e.pac]?.[e.turno]?.estado !== 'pedido').length) || null },
    { id: 'seguimiento', badge: (() => { const b = bandejaSeg(S.seguimiento, hoyISO(B.ahora())); return b.ap.filter((x) => x.vencido).length + b.vencidos.length + b.inmediatos.length || null; })() },
    { id: 'mensajes', badge: sinResponder(S.msj) || null },
    ...(perfil.titular ? [{ id: 'medicos', badge: Object.entries(S.estados).filter(([uid, e]) => e === 'pendiente' && uid !== perfil.uid).length || null }, { id: 'historial' }] : []),
    { id: 'privacidad', nombre: 'Mi cuenta' }, { id: 'ayuda' },
  ];
  const ruta = () => {
    const [a, b] = location.hash.slice(1).split('/');
    if (a === 'ficha' && S.ficha) return { sec: 'pacientes', tab: PESTANAS.some(([k]) => k === b) ? b : 'resumen' };
    return { sec: ['panel', 'pacientes', 'endoscopia', 'seguimiento', 'mensajes', 'medicos', 'historial', 'privacidad', 'ayuda'].includes(a) ? a : 'panel' };
  };
  const ir = (id) => { if (id !== 'pacientes') cerrarFicha(); if (location.hash.slice(1) === id) render(); else location.hash = id; };
  // Los datos llegan de a uno: se juntan y se dibuja una vez, sin titilar ni interrumpir a quien está escribiendo
  const enVivo = agrupador(() => render(), () => !(S.listo.indice && S.listo.turnos && S.listo.seg) || !!(S.ficha && !(S.ficha.pac && S.ficha.listoEst)));
  const programar = () => enVivo.pedir();

  bajas.push(B.escuchar('mensajesEstado', (v) => { S.msj = v || {}; programar(); }));
  bajas.push(B.escuchar('indice', (v) => { S.indice = v || {}; S.listo.indice = true; if (!S.ficha) programar(); }));
  // Endoscopia: configuración, agenda, cupos y todos los turnos (en vivo)
  const endoVivo = () => { if (['endoscopia', 'panel'].includes(ruta().sec) || (ruta().sec === 'pacientes' && (!S.ficha || ruta().tab === 'recetas'))) programar(); };
  bajas.push(B.escuchar('endoConfig', (v) => { S.endo.config = v; endoVivo(); }));
  bajas.push(B.escucharDesde('agendaEndo', hoyISO(B.ahora()), (v) => { S.endo.agenda = v || {}; endoVivo(); }));
  bajas.push(B.escucharDesde('ocupacionEndo', hoyISO(B.ahora()), (v) => { S.endo.ocupacion = v || {}; endoVivo(); }));
  bajas.push(B.escuchar('textosMedico', (v) => { S.textos = v || {}; S.endo.textos = S.textos; programar(); }));
  bajas.push(B.escuchar('enviosEndo', (v) => { S.endo.envios = v || {}; endoVivo(); }));
  bajas.push(B.escuchar('esperaEndo', (v) => { S.endo.esperas = v || {}; endoVivo(); }));
  bajas.push(B.escuchar('turnosEndo', (v) => { S.endo.turnos = v || {}; S.listo.turnos = true; endoVivo(); enVivo.llego(); }));
  bajas.push(B.escuchar('recetasPrep', (v) => { S.endo.recetas = v || {}; endoVivo(); }));
  // Seguimiento a 10 años: estudios, hallazgos, histología y controles de todos los pacientes (en vivo)
  const segVivo = () => { S.seguimiento = todosConLumen(S.segBase, S.lumen); if (['seguimiento', 'endoscopia', 'panel'].includes(ruta().sec) || (S.ficha && ruta().tab === 'estudios')) programar(); };
  bajas.push(B.escuchar('seguimiento', (v) => { S.segBase = v || {}; S.listo.seg = true; segVivo(); enVivo.llego(); }));
  // Endoscopías informadas en LUMEN: qué estudio, la fecha y el próximo control (nunca el informe)
  bajas.push(B.escuchar('estudiosLumen', (v) => { S.lumen = v || {}; segVivo(); }));
  // Resultados de biopsia que mandaron los pacientes: ventana al entrar y cuando llega uno (27-12-2026)
  bajas.push(B.escuchar('biopsias', (v) => { S.bio = v || {}; programar(); }));
  bajas.push(B.escuchar('solicitudes', (v) => { S.solicitudes = v || {}; if (ruta().sec === 'panel') programar(); }));
  if (perfil.titular) {
    bajas.push(B.escuchar('medicos', (v) => { S.medicos = v || {}; programar(); }));
    bajas.push(B.escuchar('medicosEstado', (v) => { S.estados = v || {}; programar(); }));
    // Historial general (solo el coordinador): los últimos 2000 movimientos, en vivo
    bajas.push(B.escucharUltimos('historial', 2000, (v) => { S.historial = v || {}; if (ruta().sec === 'historial') programar(); }));
  }
  window.addEventListener('hashchange', render);
  purgarVencidos(perfil).then((n) => n && toast(`Se borraron ${n} estudios vencidos`, 'info'));
  const purga = setInterval(() => purgarVencidos(perfil), 10 * 60000);

  /* ---------- Ficha ---------- */
  /** Al guardar el estudio de un turno, el turno queda «realizado» con su informe (lo ve el paciente en Endoscopia). */
  async function alGuardarTurno(pac, turnoId, r) {
    const t = S.endo.turnos?.[pac]?.[turnoId];
    if (!t) return;
    const e = S.seguimiento?.[pac]?.estudios?.[r.id];
    await DE.guardarInforme(pac, turnoId, t, JSON.parse(JSON.stringify({ ...r.evaluacion.informe, texto: e?.texto || t.informe?.texto || '', resultado: r.evaluacion.resultado })));
  }

  function abrirFicha(uid) {
    if (S.ficha?.uid !== uid) historial('abrio-ficha', { pac: uid });
    cerrarFicha();
    S.ficha = { uid, pac: null, estudios: {}, auditoria: null, verif: null, notas: {} };
    try { sessionStorage.setItem('metria-ficha', uid); } catch { /* */ }
    const F = S.ficha;
    enVivo.abrir();
    bajasFicha.push(B.escuchar(`pacientes/${uid}`, (v) => {
      F.pac = v || {};
      if (ruta().tab === 'datos' && form?.sucio) { toast('El paciente actualizó su ficha desde otro equipo. Guardá o recargá la pestaña Datos.', 'info', 6000); return; }
      programar();
    }));
    bajasFicha.push(B.escuchar(`estudios/${uid}`, (v) => { F.estudios = v || {}; F.listoEst = true; if (ruta().tab !== 'datos') programar(); }));
    bajasFicha.push(B.escuchar(`estudiosLumen/${uid}`, (v) => { F.lumen = v || {}; if (['estudios', 'tratamiento', 'resumen'].includes(ruta().tab)) programar(); }));
    bajasFicha.push(B.escuchar(`tratamientoMedico/${uid}`, (v) => { F.ttoMedico = v || {}; if (ruta().tab === 'tratamiento') programar(); }));
    bajasFicha.push(B.escuchar(`turnosEndo/${uid}`, (v) => { F.turnos = v || {}; if (ruta().tab === 'estudios') programar(); }));
    bajasFicha.push(B.escuchar(`verificados/${uid}`, (v) => { F.verif = v; if (ruta().tab !== 'datos') programar(); }));
    bajasFicha.push(B.escuchar(`evaluaciones/${uid}`, (v) => { F.notas = v || {}; if (ruta().tab === 'notas') programar(); }));
    location.hash = 'ficha/resumen';
  }
  function cerrarFicha() {
    bajasFicha.forEach((f) => f && f());
    bajasFicha = [];
    S.ficha = null;
    try { sessionStorage.removeItem('metria-ficha'); } catch { /* */ }
  }

  function render() {
    if (detenido) return;
    // Cualquier dirección que no sea de ficha (p. ej. «Pacientes») cierra la ficha abierta
    if (S.ficha && !location.hash.startsWith('#ficha')) cerrarFicha();
    const r = ruta();
    let contenido;
    if (r.sec === 'pacientes' && S.ficha) contenido = vistaFicha(r.tab);
    else if (r.sec === 'pacientes') contenido = vistaPacientes();
    else if (r.sec === 'endoscopia') contenido = vistaEndoMedico({ perfil, indice: S.indice, ...S.endo, seguimiento: S.seguimiento, lumen: S.lumen, alGuardarTurno, abrirFicha, render: programar });
    else if (r.sec === 'seguimiento') contenido = vistaSeguimientoMedico({ indice: S.indice, seguimiento: S.seguimiento, lumen: S.lumen, turnos: S.endo.turnos, alGuardarTurno, abrirFicha, render: programar });
    else if (r.sec === 'mensajes') contenido = vistaMensajesMedico({ perfil, estados: S.msj, indice: S.indice, abrirFicha, render: programar });
    else if (r.sec === 'medicos' && perfil.titular) contenido = vistaMedicos();
    else if (r.sec === 'historial' && perfil.titular) contenido = vistaHistorial({ registros: S.historial, render: programar });
    else if (r.sec === 'privacidad') contenido = vistaCuenta();
    else if (r.sec === 'ayuda') contenido = vistaManual('medico');
    else contenido = vistaPanel();
    if (!(r.sec === 'pacientes' && r.tab === 'datos')) form = null;
    if (r.sec !== 'mensajes') { cerrarMensajes(); if (r.sec !== 'pacientes') abrirConversacion(null); }
    const clave = `${r.sec}/${r.tab || ''}`;
    const mismo = document.getElementById('contenido')?.dataset.sec === clave;
    const scroll = window.scrollY;
    pintar(marco({
      items: items(), principales: ['panel', 'pacientes', 'seguimiento', 'endoscopia'], actual: r.sec, onIr: ir, onSalir: salir,
      usuario: `${perfil.datos.nombre} ${perfil.datos.apellido}`, rolTexto: `${perfil.datos.matricula.tipo} ${perfil.datos.matricula.numero}${perfil.titular ? ' · Coordinador' : ''}`,
      extraTop: barraDemo(programar), contenido,
    }), mismo);
    const c = document.getElementById('contenido');
    c.dataset.sec = clave;
    if (r.tab) {
      const sec = PESTANAS.find(([k]) => k === r.tab)[3];
      c.setAttribute('style', Object.entries(estiloSeccion(sec)).map(([k, v]) => `${k}:${v}`).join(';'));
      ambiente(sec);
      // La pestaña activa siempre a la vista (en el teléfono las pestañas se deslizan)
      const pes = c.querySelector('.pestanas'), act = pes?.querySelector('[aria-current="page"]');
      if (pes && act) pes.scrollLeft = act.offsetLeft - pes.clientWidth / 2 + act.clientWidth / 2;
      pes?.dispatchEvent(new Event('scroll')); // muestra u oculta las flechas ya montadas
    }
    if (mismo) window.scrollTo(0, scroll); else window.scrollTo(0, 0);
    if (!form?.sucio) ventanaSubidos(S.bio);
  }

  /* ---------- Prioridad endoscópica (criterios publicados; ver engine/prioridad.js) ---------- */
  const prioridades = () => Object.fromEntries(Object.entries(S.indice).map(([uid, fila]) => [uid,
    prioridadCon(prioridadPaciente({ fila, turnos: S.endo.turnos?.[uid], espera: S.endo.esperas?.[uid], lumen: S.lumen?.[uid], controles: S.seguimiento?.[uid]?.controles, ahora: B.ahora() }), S.textos?.[uid]?.prioridad)]));
  const chipPrioridad = (pr) => (pr.nivel ? chip(NIVELES[pr.nivel].corto, NIVELES[pr.nivel].tono, 'endoscopio') : null);
  /** Riesgo del paciente (no de sus hallazgos): el de su ficha; si todavía no la completó, el de lo que puso en su último turno. */
  const riesgoDe = (uid) => {
    const p = S.indice[uid] || {};
    if (p.re?.n) return p.re;
    const t = Object.values(S.endo.turnos?.[uid] || {}).filter((x) => x.datos).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))[0];
    return t ? resumenRiesgo(t.datos, { edad: calcEdad(p.nac, new Date(B.ahora())), sexo: p.sx }) : { n: 0 };
  };

  /* ---------- Panel ---------- */
  function vistaPanel() {
    const filas = Object.values(S.indice);
    const cuenta = (f) => filas.filter(f).length;
    const PR = prioridades();
    filas.forEach((p) => { p._prio = null; });
    Object.entries(S.indice).forEach(([uid, p]) => { p._prio = String(PR[uid]?.nivel ?? 0); p._riesgo = String(riesgoDe(uid).n); });
    const urgentes = cuenta((p) => ['1', '2'].includes(p._prio));
    const altos = cuenta((p) => +p._riesgo >= 3);
    const pend = Object.entries(S.solicitudes).flatMap(([uid, s]) => Object.entries(s || {}).filter(([, x]) => x.estado === 'pendiente').map(([id, x]) => ({ uid, id, ...x })));
    const kpi = (id, t, v, sub, onclick) => inclinar(h('button.kpi-tile', { type: 'button', style: estiloSeccion(id), onclick },
      h('span.tile-ico', icono(SECCIONES[id].icono, { tam: 20 })), h('small', t), h('strong.num', String(v)), h('em', sub)), 5);
    const dist = (campo, orden, nombres, colores) => {
      const tot = filas.length || 1;
      return h('div.dist', ...orden.map((k) => {
        const n = cuenta((p) => p[campo] === k);
        return h('div.dist-fila', h('span', nombres[k]), h('div.dist-pista', h('div', { style: { width: `${(n / tot) * 100}%`, background: colores[k] } })), h('strong.num', String(n)));
      }));
    };
    const pedidos = turnosDesdeHoy().filter(esPedido);
    const proximos = turnosDesdeHoy().filter((t) => ['confirmado', 'admitido'].includes(t.estado)).slice(0, 5);
    const esperan = perfil.titular ? Object.entries(S.estados).filter(([uid, e]) => e === 'pendiente' && uid !== perfil.uid).map(([uid]) => S.medicos[uid]).filter(Boolean) : [];
    return h('div.seccion',
      heroe('panel', `Hola, ${perfil.datos.nombre}`, perfil.titular ? 'Coordinación · indicadores del consultorio en vivo' : 'Indicadores del consultorio, actualizados en vivo'),
      esperan.length ? h('section.card.card--alerta-pro', { style: estiloSeccion('medicos') },
        h('div.alerta-pro', h('span.alerta-pro-ico.latido', icono('estetoscopio', { tam: 24 })),
          h('div', h('strong', esperan.length === 1 ? 'Un profesional espera tu autorización' : `${esperan.length} profesionales esperan tu autorización`),
            h('p', esperan.map((m) => `${m.nombre} ${m.apellido} (${m.matricula.tipo} ${m.matricula.numero})`).join(' · '))),
          h('button.btn.btn--primario', { type: 'button', onclick: () => ir('medicos') }, 'Revisar'))) : null,
      tarjetaSubidos(S.bio),
      sinResponder(S.msj) ? aviso('info', h('span', h('strong', `${sinResponder(S.msj)} ${sinResponder(S.msj) === 1 ? 'mensaje administrativo' : 'conversaciones administrativas'} sin responder. `), h('button.btn-link', { type: 'button', onclick: () => ir('mensajes') }, 'Ver mensajes'))) : null,
      pedidos.length ? h('section.card.card--alerta-pro', { style: estiloSeccion('endoscopia') },
        h('div.alerta-pro', h('span.alerta-pro-ico.latido', icono('ticket', { tam: 24 })),
          h('div', h('strong', pedidos.length === 1 ? 'Un turno espera que lo confirmes' : `${pedidos.length} turnos esperan que los confirmes`),
            h('p', pedidos.slice(0, 3).map((t) => `${t.paciente?.n || 'Paciente'} · ${ESTUDIOS[t.tipo].corto} · ${fechaCorta(t.fecha)} ${horaTurno(t.hora)}`).join(' — ') + (pedidos.length > 3 ? ` y ${pedidos.length - 3} más` : ''))),
          h('button.btn.btn--primario', { type: 'button', onclick: () => ir('endoscopia') }, 'Revisar'))) : null,
      h('div.kpis',
        kpi('pacientes', 'Pacientes', filas.length, 'registrados', () => ir('pacientes')),
        kpi('endoscopia', 'Prioridad urgente o alta', urgentes, 'VEDA / VCC pendientes', () => { S.filtro = 'prioridad'; ir('pacientes'); }),
        kpi('estudios', 'Riesgo endoscópico alto', altos, 'por la salud del paciente', () => { S.filtro = 'riesgo'; ir('pacientes'); }),
        kpi('privacidad', 'Pedidos de pacientes', pend.length, 'acceso, rectificación, baja', () => [...document.querySelectorAll('.card-cab h3')].find((x) => x.textContent.startsWith('Pedidos de los pacientes'))?.closest('.card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))),
      h('div.grid-2',
        tarjeta('Prioridad endoscópica', { icono: 'endoscopio', seccion: 'endoscopia' }, dist('_prio', ['1', '2', '3', '0'],
          { 1: 'Urgente (≤ 2 sem.)', 2: 'Alta (≤ 6 sem.)', 3: 'Programada (≤ 1 año)', 0: 'Sin prioridad' },
          { 1: '#be123c', 2: '#f97316', 3: '#eab308', 0: '#94a3b8' })),
        tarjeta('Riesgo del paciente', { icono: 'escudo', seccion: 'endoscopia' }, dist('_riesgo', ['4', '3', '2', '1', '0'], Object.fromEntries(Object.entries(LUCES).map(([k, l]) => [k, l.nombre])), Object.fromEntries(Object.entries(LUCES).map(([k, l]) => [k, l.color])))),
        tarjeta('Próximos turnos confirmados', { icono: 'ticket', seccion: 'endoscopia' },
          proximos.length ? h('ul.lista', ...proximos.map((t) => h('li', h('strong', `${fechaCorta(t.fecha)} · ${horaTurno(t.hora)} h`), ` — ${t.paciente?.n || 'Paciente'} · ${ESTUDIOS[t.tipo].corto}`))) : h('p.ayuda', 'No hay turnos confirmados desde hoy.'))),
      tarjeta('Pedidos de los pacientes (Ley 25.326)', { icono: 'escudo', seccion: 'privacidad' },
        pend.length ? h('ul.pedidos', ...pend.map((p) => h('li.pedido',
          chip({ acceso: 'Acceso', rectificacion: 'Rectificación', baja: 'Supresión', revocacion: 'Revocación' }[p.tipo] || p.tipo, p.tipo === 'baja' ? 'peligro' : 'info'),
          h('div', h('strong', S.indice[p.uid]?.n || 'Paciente'), h('p', p.texto || '—'), h('small', `${fechaHora(p.cuando)} · plazo legal: ${p.tipo === 'acceso' ? '10 días corridos' : '5 días hábiles'}`)),
          h('div.botones', S.indice[p.uid] ? h('button.btn.btn--suave', { type: 'button', onclick: () => abrirFicha(p.uid) }, 'Abrir ficha') : null,
            h('button.btn.btn--primario', { type: 'button', onclick: async () => { await B.escribir(`solicitudes/${p.uid}/${p.id}/estado`, 'atendido'); toast('Pedido marcado como atendido', 'ok'); } }, 'Marcar atendido'))))) : vacio('okCirculo', 'Sin pedidos pendientes', '')),
      tarjeta('Mantenimiento', { icono: 'basura' },
        h('p.ayuda', `Los estudios vencidos se borran solos al abrir la app. Con este botón se revisan todos los estudios de todos los pacientes (incluidos los nunca abiertos de más de ${CONFIG.diasRetencionMaxima} días y los que llegaron a ${CONFIG.maxDescargas} descargas).`),
        h('button.btn.btn--suave', { type: 'button', onclick: async (e) => { e.target.disabled = true; const n = await purgarRetencion().catch(() => 0); toast(n ? `Se borraron ${n} estudios vencidos` : 'No había estudios vencidos', 'ok'); e.target.disabled = false; } }, icono('basura', { tam: 16 }), 'Barrer estudios vencidos')));
  }

  /* ---------- Lista de pacientes ---------- */
  function vistaPacientes() {
    const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const lista = h('div.lista-pacientes');
    const filtros = [['prioridad', 'Por prioridad endoscópica'], ['riesgo', 'Por riesgo del paciente'], ['todos', 'Todos (A-Z)'], ['incompletos', 'Ficha incompleta']];
    const PR = prioridades();
    const pintar = () => {
      const q = norm(S.busqueda);
      const filas = Object.entries(S.indice)
        .filter(([, p]) => !q || norm(p.n).includes(q) || (p.d3 && p.d3 === q.replace(/\D/g, '').slice(-3) && q.replace(/\D/g, '').length === 3))
        .filter(([uid, p]) => ['todos', 'prioridad', 'riesgo'].includes(S.filtro) || (S.filtro === 'incompletos' && (p.completo ?? 0) < 100))
        .sort((a, b) => a[1].n.localeCompare(b[1].n, 'es'));
      const fila = ([uid, p]) => {
        const e = calcEdad(p.nac, new Date(B.ahora()));
        const pr = PR[uid] || {};
        return h('button.pac', { type: 'button', onclick: () => abrirFicha(uid) },
          h('span.avatar', p.n.split(', ').reverse().map((x) => x[0]).join('').slice(0, 2)),
          h('div.pac-nombre', h('strong', p.n), h('small', `${e ?? '—'} años · ${p.sx === 'M' ? 'Varón' : 'Mujer'} · DNI ${dniMascara(p.d3)}`)),
          h('div.pac-datos',
            h('span.pac-dato', h('small', 'IMC'), h('strong.num', p.imc ? fmt(p.imc, 1) : '—')),
            luzFila(riesgoDe(uid)), chipPrioridad(pr),
            pr.proximos?.length ? h('small.pac-prox', 'Próxima ', pr.proximos.map((x) => `${x.que}: ${new Date(`${x.fecha}T12:00:00`).toLocaleDateString('es-AR', { month: 'short', year: 'numeric' })}`).join(' · ')) : null,
            h('span.pac-comp', { title: `Datos para el estudio: ${p.completo ?? 0} %` }, h('i', { style: { width: `${p.completo ?? 0}%` } }))),
          icono('chevron', { tam: 18, clase: 'pac-ir' }),
          S.filtro === 'prioridad' && pr.motivos?.length ? h('ul.pac-motivos', ...pr.motivos.slice(0, 3).map((m) => h('li', m))) : null);
      };
      if (S.filtro === 'riesgo' && filas.length) {
        const grupos = [4, 3, 2, 1, 0].map((n) => ({ n, filas: filas.filter(([uid]) => riesgoDe(uid).n === n) })).filter((g) => g.filas.length);
        lista.replaceChildren(...grupos.map((g) => h('section.grupo-prio', { style: { '--c1': LUCES[g.n].color, '--c2': LUCES[g.n].color } },
          h('header.grupo-prio-cab', h('strong', luz(g.n)), h('small', LUCES[g.n].que), h('span.num', String(g.filas.length))), ...g.filas.map(fila))),
        h('p.ayuda.criterios-prio', 'Riesgo de la persona para sedarla y hacerle el estudio, con lo que respondió en su ficha: clase ASA orientativa más corazón, respiración, remedios para la sangre, embarazo y vía aérea. No habla de sus lesiones: eso es la prioridad. La clase ASA final la asigna quien hace la anestesia.'));
        return;
      }
      if (S.filtro === 'prioridad' && filas.length) {
        const grupos = [1, 2, 3, 0].map((n) => ({ n, filas: filas.filter(([uid]) => (PR[uid]?.nivel || 0) === n) })).filter((g) => g.filas.length);
        lista.replaceChildren(...grupos.map((g) => h('section.grupo-prio', { style: { '--c1': NIVELES[g.n].c1, '--c2': NIVELES[g.n].c2 } },
          h('header.grupo-prio-cab', h('strong', NIVELES[g.n].nombre), NIVELES[g.n].plazo ? h('small', `Estudio ${NIVELES[g.n].plazo}`) : null, h('span.num', String(g.filas.length))),
          ...g.filas.map(fila))),
          h('p.ayuda.criterios-prio', 'La prioridad sale de dos cosas: los síntomas (los que confirmaste con la orden o, si no, los que marcó el paciente; alarma según NICE NG12) y los hallazgos (lo que firmaste en LUMEN: si pide actuar pronto y cuándo toca la próxima VEDA o VCC). METRIA no vuelve a calcular ese plazo: muestra el de LUMEN. Se suma el rastreo de colon de 50 a 75 años sin colonoscopia registrada. Orientativo: la decisión es del médico.'));
        return;
      }
      lista.replaceChildren(...(filas.length ? filas.map(fila) : [vacio('buscar', 'Sin resultados', S.busqueda ? 'Probá con otro apellido o con los 3 últimos dígitos del DNI.' : 'Todavía no hay pacientes registrados.')]));
    };
    const buscador = h('input', { type: 'search', placeholder: 'Buscar por apellido, nombre o 3 últimos dígitos del DNI', value: S.busqueda, 'aria-label': 'Buscar paciente' });
    buscador.addEventListener('input', () => { S.busqueda = buscador.value; pintar(); });
    const chipsF = h('div.filtros', ...filtros.map(([k, t]) => {
      const b = h('button.filtro', { type: 'button', 'aria-pressed': S.filtro === k }, t);
      b.onclick = () => { S.filtro = k; chipsF.querySelectorAll('.filtro').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); pintar(); };
      return b;
    }));
    pintar();
    return h('div.seccion', heroe('pacientes', 'Pacientes', `${Object.keys(S.indice).length} registrados · la lista se actualiza en vivo`),
      h('div.buscador', icono('buscar', { tam: 18 }), buscador), chipsF, lista);
  }

  /* ---------- Ficha ---------- */
  function vistaFicha(tab) {
    const F = S.ficha;
    if (!F.pac) return cargando('Abriendo la ficha…');
    const per = F.pac.perfil || {};
    const ev = evaluarPaciente(per, F.pac.clinica || {}, new Date(B.ahora()), { planActivo: F.pac.plan?.estado === 'activo' });
    const nombre = `${per.nombre} ${per.apellido}`;
    const dniEl = h('span.num', `DNI ${dniMascara(per.dni)}`);
    const verDni = h('button.btn-link', { type: 'button', onclick: () => { dniEl.textContent = `DNI ${Number(per.dni).toLocaleString('es-AR')}`; verDni.remove(); } }, 'mostrar');
    const cab = h('header.ficha-cab',
      h('button.btn-icono', { type: 'button', 'aria-label': 'Volver a la lista', onclick: () => { cerrarFicha(); location.hash = 'pacientes'; } }, icono('flechaIzq')),
      h('span.avatar.avatar--grande', `${per.nombre?.[0] || ''}${per.apellido?.[0] || ''}`),
      h('div.ficha-id', h('h2', nombre), h('small', `${ev.edad ?? '—'} años · ${per.sexo === 'M' ? 'Varón' : 'Mujer'} · `, dniEl, ' ', verDni, ` · ${per.email || ''}`)),
      h('div.ficha-acc',
        F.verif ? chip(`Identidad verificada ${fecha(F.verif.cuando)}`, 'ok', 'okCirculo') : h('button.btn.btn--primario', { type: 'button', onclick: async () => {
          if (await confirmar({ titulo: 'Verificar identidad', icono: 'huella', si: 'Sí, lo verifiqué', texto: `¿Constataste en la consulta el DNI ${Number(per.dni).toLocaleString('es-AR')} de ${nombre} con su documento?` })) {
            await verificarIdentidad(F.uid, perfil, true); toast('Identidad verificada', 'ok');
          }
        } }, icono('huella', { tam: 16 }), 'Verificar identidad'),
        h('button.btn.btn--suave', { type: 'button', onclick: () => imprimirInforme({ ev, F, medico: perfil, textos: S.textos?.[F.uid] }) }, icono('imprimir', { tam: 16 }), 'Imprimir informe'),
        h('button.btn.btn--suave', { type: 'button', onclick: () => { const u = F.uid; ir('mensajes'); abrirConversacion(u); } }, icono('mensaje', { tam: 16 }), 'Mensajes'),
        h('button.btn.btn--suave', { type: 'button', onclick: () => editarPaciente(F, per) }, icono('editar', { tam: 16 }), 'Editar'),
        perfil.titular ? h('button.btn.btn--suave.btn--rojo', { type: 'button', onclick: () => borrarPacienteUI(F, per) }, icono('basura', { tam: 16 }), 'Borrar') : null));
    const nav = h('nav.pestanas', { 'aria-label': 'Secciones de la ficha' }, ...PESTANAS.filter(([k]) => (CONFIG.complementos || !EXTRAS.includes(k)) && (k !== 'tratamiento' || F.pac.plan || tratamientosDe(F.lumen).length)).map(([k, t, ic, sec]) => h('a.pestana', { href: `#ficha/${k}`, 'aria-current': k === tab ? 'page' : null, style: estiloSeccion(sec) }, icono(ic, { tam: 16 }), t,
      k === 'estudios' && Object.keys(F.estudios).length ? h('span.nav-badge', String(Object.keys(F.estudios).length)) : null)));
    const tabs = conFlechas(nav);
    const irDatos = () => { location.hash = 'ficha/datos'; };
    let cuerpo;
    switch (tab) {
      case 'datos':
        form = fichaDatos({ uid: F.uid, perfil: per, pac: F.pac, quien: { rol: 'medico', uid: perfil.uid }, titulo: 'Datos del paciente', onGuardado: () => { form = null; } });
        cuerpo = form.el; break;
      case 'metabolismo': cuerpo = seccionMetabolismo(ev, { rol: 'medico', irDatos }); break;
      case 'cuerpo': cuerpo = seccionCuerpo(ev, { rol: 'medico', mediciones: F.pac.mediciones, irDatos }); break;
      case 'corazon': cuerpo = seccionCorazon(ev, { rol: 'medico', irDatos }); break;
      case 'laboratorio': cuerpo = seccionLaboratorio(ev, { rol: 'medico', irDatos }); break;
      case 'tratamiento': cuerpo = vistaTratamientoSugerido({ lumen: F.lumen, cambios: F.ttoMedico, plan: F.pac.plan, medico: perfil, pacUid: F.uid, verPlan: () => panelTratamientoMedico({ plan: F.pac.plan, tolerancia: F.pac.tolerancia, pacUid: F.uid, medico: perfil }) }); break;
      case 'plan': cuerpo = vistaPlan(ev, { rol: 'medico', pacUid: F.uid, medico: perfil }); break;
      case 'estudios': cuerpo = panelEstudiosMedico({ pacUid: F.uid, paciente: nombre, estudios: F.estudios, verificado: !!F.verif, lumen: F.lumen, turnos: F.turnos, seg: S.seguimiento?.[F.uid] }); break;
      case 'recetas': cuerpo = libroPaciente(conAvisos({ perfil, indice: S.indice, ...S.endo, render }), F.uid); break;
      case 'notas': cuerpo = vistaNotas(F); break;
      case 'accesos': cuerpo = vistaAccesos(F); break;
      default: cuerpo = resumen(ev, F);
    }
    return h('div.expediente', cab, tabs, h('div.ficha-cuerpo', cuerpo));
  }

  const riesgoFicha = (F) => {
    const per = F.pac.perfil || {}, ult = Object.values(F.turnos || S.endo.turnos?.[F.uid] || {}).filter((t) => t.datos).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))[0];
    return riesgoCon(evaluarRiesgo({ datos: F.pac.endo?.datos || ult?.datos || {}, edad: calcEdad(per.fechaNac, new Date(B.ahora())), sexo: per.sexo }), S.textos?.[F.uid]?.riesgo);
  };
  /** Prioridad y próxima VEDA / VCC: lo mismo que dice la lista, y lo mismo que dice LUMEN. */
  const proximosControles = (F) => {
    const pr = prioridades()[F.uid];
    if (!pr || !(pr.nivel || pr.proximos.length)) return null;
    return tarjeta('Prioridad y próximos controles', { icono: 'endoscopio', seccion: 'endoscopia' },
      h('div.chips', pr.nivel ? chip(NIVELES[pr.nivel].nombre, NIVELES[pr.nivel].tono, 'endoscopio') : null, ...pr.proximos.map((x) => chip(`Próxima ${x.que}: ${fecha(x.fecha)}`, x.fecha < pr.hoy ? 'peligro' : 'info', 'calendario'))),
      pr.motivos.length ? h('ul.lista', ...pr.motivos.map((m) => h('li', m))) : null,
      pieTextos(pr, { pac: F.uid, que: 'prioridad', campos: CAMPOS_PRIORIDAD, titulo: 'Editar los motivos de la prioridad', medico: perfil }));
  };
  function resumen(ev, F) {
    const p = ev.prevent;
    const dato = (sec, t, v, sub, tono) => h('div.res-dato', { style: estiloSeccion(sec) }, h('small', t), h('strong.num', v), sub ? h(`em${tono ? '.t-' + tono : ''}`, sub) : null);
    const alertas = [
      (ev.banderas.glp1 || F.pac.plan?.estado === 'activo') && F.pac.endo?.datos?.resp?.glp1 !== 'si' ? aviso('aviso', 'Usa un agonista de GLP-1: para una endoscopia con sedación, dieta líquida el día anterior y avisar al anestesiólogo.') : null,
      CONFIG.complementos && ev.glucemia?.id === 'dm-lab' ? aviso('aviso', 'Laboratorio en rango de diabetes sin diagnóstico cargado.') : null,
      CONFIG.complementos && ev.der.fib4 > 2.67 ? aviso('aviso', `FIB-4 ${fmt(ev.der.fib4, 2)}: probable fibrosis avanzada.`) : null,
      ev.pa?.id === 'crisis' ? aviso('peligro', 'Presión ≥ 180/120: evaluar urgencia hipertensiva.') : null,
    ].filter(Boolean);
    const plan = F.pac.plan;
    return h('div.seccion',
      panelRiesgo(riesgoFicha(F), { pre: F.pac.endo?.pre, abierto: true, editar: { pac: F.uid, medico: perfil } }),
      proximosControles(F),
      alertas.length ? h('div.avisos', ...alertas) : null,
      h('div.res-grid',
        ...(!CONFIG.complementos ? [] : [dato('cuerpo', 'IMC', ev.comp ? fmt(ev.comp.imc, 1) : '—', ev.comp?.categoria.nombre),
        dato('cuerpo', 'Cintura', ev.antropo.cintura ? `${ev.antropo.cintura} cm` : '—', ev.comp?.ict ? `ICT ${fmt(ev.comp.ict.valor, 2)}` : null),
        dato('metabolismo', 'TMB / GET', ev.ener ? `${fmt0(ev.ener.tmb)} / ${fmt0(ev.ener.get)}` : '—', 'kcal/día (Mifflin)'),
        dato('corazon', 'Riesgo CV', ev.categoria?.nombre || '—', p.ok ? `PREVENT ECV ${fmt(p.cvd10, 1)} % · ASCVD ${fmt(p.ascvd10, 1)} %` : 'PREVENT: faltan datos'),
        dato('corazon', 'Presión', ev.vitales.pas ? `${ev.vitales.pas}/${ev.vitales.pad}` : '—', ev.pa?.nombre),
        dato('laboratorio', 'LDL', Number.isFinite(ev.der.ldl) ? `${fmt0(ev.der.ldl)} mg/dL` : '—', ev.ldlObjetivo ? `Objetivo < ${ev.ldlObjetivo}` : null, Number.isFinite(ev.der.ldl) && ev.ldlObjetivo && ev.der.ldl >= ev.ldlObjetivo ? 'mal' : 'bien'),
        dato('laboratorio', 'HbA1c / glucemia', `${ev.labs.hba1c ? fmt(ev.labs.hba1c, 1) + ' %' : '—'} / ${ev.labs.glucosa ?? '—'}`, ev.glucemia?.nombre),
        dato('laboratorio', 'Filtrado (CKD-EPI)', Number.isFinite(ev.der.tfg) ? fmt0(ev.der.tfg) : '—', ev.der.erc ? `Estadio ${ev.der.erc.texto}` : null),
        dato('cuerpo', 'Obesidad (Lancet 2025)', ev.lancet?.nombre || '—', `Edmonton estadio ${ev.eoss.estadio}`)]),
        plan ? dato('tratamiento', 'Plan de dosis', `${GL.farmaco(plan.farmaco)?.comercial} · ${plan.estado}`, `Desde ${fecha(plan.inicio)}`) : null,
        dato('datos', 'Datos para el estudio', `${completitud(F.pac.endo?.datos || {}, { edad: ev.edad, sexo: ev.sexo }).pct} %`, F.pac.clinica?.actualizado ? `Actualizada ${fechaHora(F.pac.clinica.actualizado)} por ${F.pac.clinica.actualizadoPor === 'medico' ? 'un médico' : 'el paciente'}` : 'Sin datos clínicos')),
      tarjeta('Medicación', { icono: 'pildora' }, F.pac.endo?.datos?.medicacion ? h('p', F.pac.endo.datos.medicacion) : ev.meds.length ? h('ul.lista', ...ev.meds.map((m) => h('li', m.nombre))) : h('p.ayuda', 'Sin medicación cargada.')),
      F.pac.endo?.datos?.resp ? null : tarjeta('Antecedentes', { icono: 'corazon' }, Object.keys(ev.pat).length ? h('div.chips', ...Object.keys(ev.pat).map((k) => chip(k.replace(/([A-Z])/g, ' $1').toLowerCase(), 'neutro'))) : h('p.ayuda', 'Sin antecedentes cargados.')));
  }

  /* ---------- Editar o borrar un paciente ---------- */
  function editarPaciente(F, per) {
    const d = { nombre: per.nombre || '', apellido: per.apellido || '', dni: per.dni || '', fechaNac: per.fechaNac || '', sexo: per.sexo || 'F', telefono: per.telefono || '' };
    const err = h('div.form-error', { role: 'alert' });
    const f = (etq, k, props = {}) => { const c = campo(etq, { ...props, value: d[k] }); c.querySelector('input').addEventListener('input', (e) => { d[k] = e.target.value; }); return c; };
    const m = modal({
      titulo: 'Editar datos del paciente', ancho: 560,
      cuerpo: h('div',
        h('div.grid-form', f('Nombre', 'nombre', { maxlength: 60 }), f('Apellido', 'apellido', { maxlength: 60 }), f('DNI', 'dni', { inputmode: 'numeric', maxlength: 10 }),
          f('Fecha de nacimiento', 'fechaNac', { type: 'date' }),
          h('div.campo', h('label', 'Sexo biológico'), segmentado([{ valor: 'F', texto: 'Femenino' }, { valor: 'M', texto: 'Masculino' }], d.sexo, (v) => { d.sexo = v; })),
          f('Teléfono', 'telefono', { type: 'tel', maxlength: 25 })),
        h('p.ayuda', `Correo: ${per.email || '—'}. El correo no se cambia desde acá porque es la llave de ingreso del paciente: si cambió, que cree una cuenta nueva con el correo nuevo. Las medidas, la medicación y el laboratorio se editan en la pestaña «Datos».`),
        err),
      acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Cancelar'),
        h('button.btn.btn--primario', { type: 'button', onclick: async (e) => {
          const dni = String(d.dni).replace(/\D/g, '');
          if (!d.nombre.trim() || !d.apellido.trim()) { err.textContent = 'Completá nombre y apellido.'; return; }
          if (dni.length < 7 || dni.length > 9) { err.textContent = 'Revisá el DNI.'; return; }
          if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fechaNac)) { err.textContent = 'Revisá la fecha de nacimiento.'; return; }
          e.target.disabled = true;
          try { await editarPacienteMedico(F.uid, { ...d, dni }); m.cerrar(); toast('Datos del paciente actualizados', 'ok'); }
          catch (er) { console.error(er); err.textContent = 'No se pudo guardar.'; e.target.disabled = false; }
        } }, icono('ok', { tam: 16 }), 'Guardar')],
    });
  }

  async function borrarPacienteUI(F, per) {
    const nombre = `${per.nombre} ${per.apellido}`;
    const conf = h('input', { type: 'text', autocomplete: 'off', placeholder: per.apellido, id: 'borrar-conf' });
    const err = h('div.form-error', { role: 'alert' });
    const m = modal({
      titulo: 'Borrar paciente', ancho: 520,
      cuerpo: h('div',
        aviso('peligro', h('span', h('strong', 'No se puede deshacer. '), `Se borran de ${CONFIG_APP} la ficha, las mediciones, el plan, los estudios, las notas, los pedidos y los turnos de endoscopia de ${nombre} (los turnos futuros se cancelan y el horario queda libre).`)),
        h('p.ayuda', 'El registro de accesos se conserva (sin datos clínicos) como constancia. La historia clínica oficial del consultorio debe conservarse 10 años (Ley 26.529): descargá antes lo que necesites. Si el paciente pidió la baja (Ley 25.326), respondé dentro de los 5 días hábiles.'),
        h('div.campo', h('label', { for: 'borrar-conf' }, `Para confirmar, escribí el apellido: ${per.apellido}`), conf), err),
      acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Cancelar'),
        h('button.btn.btn--peligro', { type: 'button', onclick: async (e) => {
          if (conf.value.trim().toLowerCase() !== String(per.apellido).trim().toLowerCase()) { err.textContent = 'El apellido no coincide.'; return; }
          e.target.disabled = true; e.target.textContent = 'Borrando…';
          try { const uid = F.uid; cerrarFicha(); await borrarPaciente(uid); m.cerrar(); location.hash = 'pacientes'; toast(`${nombre} fue borrado/a`, 'ok', 5000); }
          catch (er) { console.error(er); err.textContent = 'No se pudo borrar. Revisá la conexión y las reglas de Firebase.'; e.target.disabled = false; e.target.textContent = 'Borrar definitivamente'; }
        } }, icono('basura', { tam: 16 }), 'Borrar definitivamente')],
    });
  }

  function vistaNotas(F) {
    const ta = h('textarea', { rows: 4, maxlength: 4000, 'aria-label': 'Nueva nota', placeholder: 'Evolución, decisiones, pedidos de estudios… (solo la ven los profesionales)' });
    const btn = h('button.btn.btn--primario', { type: 'button' }, icono('ok', { tam: 16 }), 'Guardar nota');
    btn.onclick = async () => { if (!ta.value.trim()) return; btn.disabled = true; try { await guardarNota(F.uid, ta.value.trim(), perfil); ta.value = ''; toast('Nota guardada', 'ok'); } catch { toast('No se pudo guardar', 'error'); } btn.disabled = false; };
    const notas = Object.values(F.notas || {}).sort((a, b) => b.cuando - a.cuando);
    return h('div.seccion', heroe('ayuda', 'Notas del equipo', 'Visibles solo para profesionales. No reemplazan la historia clínica oficial.'),
      tarjeta('Nueva nota', { icono: 'editar' }, ta, h('div.botones', btn)),
      notas.length ? h('div.notas', ...notas.map((n) => h('article.nota', h('header', h('strong', n.nombre), h('time', fechaHora(n.cuando))), h('p', n.texto)))) : vacio('editar', 'Sin notas', ''));
  }

  function vistaAccesos(F) {
    // Se trae recién al entrar en «Accesos», no con cada ficha que se abre
    if (!F.oyeAccesos) { F.oyeAccesos = true; bajasFicha.push(B.escuchar(`auditoria/${F.uid}`, (v) => { F.auditoria = v || {}; if (ruta().tab === 'accesos') programar(); })); }
    if (!F.auditoria) return h('div.seccion', heroe('privacidad', 'Registro de accesos', 'Quién abrió, descargó, subió o borró, y cuándo. El paciente ve este mismo registro.'), cargando('Buscando…'));
    const reg = Object.values(F.auditoria || {}).sort((a, b) => b.cuando - a.cuando);
    const ACC = { 'cambio-tratamiento': 'Cambió el tratamiento sugerido', 'cambio-textos': 'Editó los textos del riesgo o la prioridad', 'alta-cuenta': 'Creó la cuenta', subio: 'Subió un estudio', abrio: 'Abrió un estudio', 'entrego-receta': 'Entregó una receta', 'descargo-receta': 'Descargó la receta', 'vio-receta': 'Abrió la receta', 'vio-orden-medica': 'Abrió la orden médica', descargo: 'Descargó un estudio', borro: 'Borró un estudio', 'borrado-automatico': 'Borrado automático', plan: 'Plan indicado', 'verifico-identidad': 'Verificó identidad', 'quito-verificacion': 'Quitó verificación', 'turno-endoscopia': 'Turno de endoscopia', 'orden-prequirurgico': 'Órdenes del prequirúrgico', 'informe-endoscopia': 'Informe de endoscopia', 'edito-datos': 'Editó datos personales' };
    const tit = (id) => F.estudios[id]?.titulo || (id ? 'estudio ya borrado' : '');
    return h('div.seccion', heroe('privacidad', 'Registro de accesos', 'Quién abrió, descargó, subió o borró, y cuándo. El paciente ve este mismo registro.'),
      reg.length ? h('ul.auditoria', ...reg.map((r) => h('li', h('span.aud-ico', icono(r.accion === 'descargo' ? 'bajar' : r.accion === 'abrio' ? 'ojo' : 'info', { tam: 16 })),
        h('div', h('strong', ACC[r.accion] || r.accion), h('small', `${r.quien === F.uid ? 'Paciente' : r.quien === perfil.uid ? 'Vos' : r.quien === 'sistema' ? 'Sistema' : 'Otro profesional'}${r.estudio ? ' · ' + tit(r.estudio) : ''}`)), h('time', fechaHora(r.cuando))))) : vacio('ojo', 'Sin registros', ''));
  }

  /* ---------- Profesionales (solo el coordinador: "titular" en el código) ---------- */
  function vistaMedicos() {
    const lista = Object.entries(S.medicos).sort((a, b) => (S.estados[a[0]] === 'pendiente' ? -1 : 1) - (S.estados[b[0]] === 'pendiente' ? -1 : 1));
    const cambiar = async (uid, estado, m) => {
      if (estado === 'aprobado' && !(await confirmar({ titulo: 'Autorizar profesional', icono: 'estetoscopio', si: 'Autorizar', texto: `¿Verificaste la matrícula ${m.matricula.tipo} ${m.matricula.numero} de ${m.nombre} ${m.apellido} en SISA / REFEPS? Al autorizarlo podrá ver los datos de todos los pacientes.` }))) return;
      await B.escribir(`medicosEstado/${uid}`, estado);
      toast(estado === 'aprobado' ? 'Profesional autorizado: ya puede entrar' : 'Profesional suspendido: ya no puede entrar', 'ok');
    };
    return h('div.seccion', heroe('medicos', 'Profesionales', 'Como coordinador, autorizás a cada profesional: sin tu OK no puede entrar ni ver pacientes.'),
      aviso('info', h('span', 'Verificá cada matrícula en el ', h('a', { href: 'https://sisa.msal.gov.ar/sisa/#sisa', class: 'enlace-dedo', target: '_blank', rel: 'noopener' }, 'registro oficial (SISA / REFEPS)'), ' antes de autorizar.')),
      h('div.lista-medicos', ...lista.map(([uid, m]) => {
        const est = uid === perfil.uid ? 'titular' : S.estados[uid] || 'pendiente';
        return h('article.medico-fila',
          h('span.avatar', `${m.nombre[0]}${m.apellido[0]}`),
          h('div', h('strong', `${m.nombre} ${m.apellido}`), h('small', `${m.especialidad} · ${m.matricula.tipo} ${m.matricula.numero}${m.matricula.provincia ? ' (' + m.matricula.provincia + ')' : ''} · ${m.email}`)),
          chip({ titular: 'Coordinador', aprobado: 'Autorizado', pendiente: 'Esperando tu OK', suspendido: 'Suspendido' }[est], { titular: 'info', aprobado: 'ok', pendiente: 'aviso', suspendido: 'peligro' }[est]),
          est === 'titular' ? null : h('div.botones',
            est !== 'aprobado' ? h('button.btn.btn--primario', { type: 'button', onclick: () => cambiar(uid, 'aprobado', m) }, icono('ok', { tam: 16 }), 'Autorizar') : null,
            est === 'aprobado' ? h('button.btn.btn--suave', { type: 'button', onclick: () => cambiar(uid, 'suspendido', m) }, 'Suspender') : null));
      })));
  }

  function vistaCuenta() {
    return h('div.seccion', heroe('privacidad', 'Mi cuenta', 'Seguridad y documentos'),
      tarjeta('Datos profesionales', { icono: 'estetoscopio' }, h('p', h('strong', `${perfil.datos.nombre} ${perfil.datos.apellido}`), ` · ${perfil.datos.especialidad} · ${perfil.datos.matricula.tipo} ${perfil.datos.matricula.numero} · ${perfil.email}`)),
      tarjeta('Correo de ingreso', { icono: 'campana' }, cambioCorreo(perfil)),
      tarjeta('Contraseña', { icono: 'candado' }, cambioClave()),
      tarjeta('Compromiso de confidencialidad', { icono: 'escudo' }, h('p', 'Aceptaste resguardar la confidencialidad de los datos (Ley 25.326, art. 10) y el secreto profesional (Ley 17.132, art. 11). Cada apertura o descarga de un estudio queda registrada y la ve el paciente.'),
        h('div.botones', h('button.btn.btn--suave', { type: 'button', onclick: () => verTexto('Política de privacidad', POLITICA()) }, 'Política de privacidad'), h('button.btn.btn--suave', { type: 'button', onclick: () => verTexto('Términos de uso', TERMINOS()) }, 'Términos de uso'))));
  }

  let detenido = false;
  function detener() {
    if (detenido) return;
    detenido = true;
    enVivo.soltar();
    cerrarTodos();
    cerrarFicha();
    bajas.forEach((f) => f && f());
    clearInterval(purga);
    window.removeEventListener('hashchange', render);
  }
  async function salir() { detener(); await onSalir(); }

  // Reabrir la ficha si se recargó la página
  let previa = null;
  try { previa = sessionStorage.getItem('metria-ficha'); } catch { /* */ }
  if (previa && location.hash.startsWith('#ficha')) { const tab = location.hash.split('/')[1]; abrirFicha(previa); location.hash = `ficha/${tab || 'resumen'}`; }
  else programar(); // sigue «Abriendo tu espacio…» hasta tener los datos: no se ve el tablero vacío
  return { detener };
}

/* Flechas ‹ › para recorrer las pestañas cuando no entran (con mouse no hay otra forma de deslizarlas). */
function conFlechas(nav) {
  const flecha = (dir) => h(`button.pestanas-flecha.pestanas-flecha--${dir < 0 ? 'izq' : 'der'}`, {
    type: 'button', 'aria-label': dir < 0 ? 'Ver pestañas anteriores' : 'Ver más pestañas', tabindex: '-1',
    onclick: () => nav.scrollBy({ left: dir * Math.max(120, nav.clientWidth * 0.7), behavior: 'smooth' }),
  }, icono(dir < 0 ? 'flechaIzq' : 'flechaDer', { tam: 16 }));
  const marco = h('div.pestanas-marco', flecha(-1), nav, flecha(1));
  const actualizar = () => {
    const max = nav.scrollWidth - nav.clientWidth;
    marco.classList.toggle('hay-antes', nav.scrollLeft > 4);
    marco.classList.toggle('hay-despues', nav.scrollLeft < max - 4);
  };
  nav.addEventListener('scroll', actualizar, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(actualizar).observe(nav);
  window.addEventListener('resize', () => { if (nav.isConnected) actualizar(); }, { passive: true });
  return marco;
}
