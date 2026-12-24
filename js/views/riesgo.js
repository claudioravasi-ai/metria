/* ============================================================
   Riesgo del paciente (24-12-2026): las preguntas que responde y lo que ve el médico.
   El mismo cuestionario sirve en «Pedir turno» y en «Mis datos»; se guarda una sola vez (pacientes/<uid>/endo/datos).
   El paciente NO ve el color: ve que completó sus datos. La luz y los recaudos son para el equipo.
   ============================================================ */
import { pieTextos } from './textos.js';
import { CAMPOS_RIESGO } from '../data/textos.js';
import { h } from '../core/dom.js';
import { icono } from '../core/iconos.js';
import { segmentado, fichas } from '../ui/campos.js';
import { clasesDe } from '../engine/meds.js';
import { GRUPOS, LUCES, preguntasPara, faltanRespuestas, completitud, respuestasPrevias } from '../engine/riesgo.js';
import { OSTOMIAS } from '../engine/recetas.js';

const RESPUESTAS = [{ valor: 'no', texto: 'No' }, { valor: 'si', texto: 'Sí' }, { valor: 'nose', texto: 'No lo sé' }];

/** Lo que ya se sabe del paciente (ficha de antes, remedios, plan) viene marcado: solo revisa y completa. */
export function prellenar(perfil, pac) {
  const cl = pac.clinica || {};
  const cls = clasesDe(cl.meds || []);
  const prev = pac.endo?.datos || {};
  const ant = { ...(prev.antecedentes || {}) };
  if (prev.resp) return JSON.parse(JSON.stringify({ det: {}, ...prev, peso: prev.peso || cl.antropo?.peso || '', talla: prev.talla || cl.antropo?.talla || '', telefono: prev.telefono || perfil.telefono || '' }));
  if (!pac.endo?.datos) {
    if (cls.has('avk') || cls.has('doac')) ant.anticoagulante = true;
    if (cls.has('antiagregante')) ant.antiagregante = true;
    if (cls.has('insulina')) ant.insulina = true;
    if (['sulfonilurea', 'metformina', 'dpp4', 'sglt2', 'meglitinida', 'pioglitazona'].some((c) => cls.has(c))) ant.antidiabeticos = true;
    if (cls.has('glp1') || pac.plan?.estado === 'activo') ant.glp1 = true;
    if (cl.patologias?.erc) ant.renal = true;
    if (cl.patologias?.sahos) ant.apnea = true;
  }
  const { resp, det } = respuestasPrevias({ antecedentes: ant, clinica: cl });
  if (prev.alergias) resp.alergia = 'si';
  if (prev.medicacion || cl.meds?.length) resp.medicacion = 'si';
  return {
    resp, det, cobertura: '', afiliado: '', acompNombre: '', acompTel: '', motivo: '', motivoTexto: '', derivante: '', alergias: '', medicacion: (cl.meds || []).map((m) => m.nombre).join(', '),
    ...prev, telefono: prev.telefono || perfil.telefono || '', peso: prev.peso || cl.antropo?.peso || '', talla: prev.talla || cl.antropo?.talla || '', antecedentes: ant,
  };
}

/** d: los datos del paciente (se modifican en el lugar). quien: { sexo, edad }. onCambio: cada vez que responde algo. */
export function cuestionario(d, { quien, onCambio = () => {}, medico = false } = {}) {
  d.resp ||= {}; d.det ||= {};
  const lista = preguntasPara(quien), el = h('div.rq'), refs = {};
  const grupos = [['medidas', 'Peso y talla', 'usuario'], ...GRUPOS];
  const deGrupo = (g) => lista.filter((p) => p.g === g);
  const faltaEn = (g) => { const f = faltanRespuestas(d, quien).map((x) => x.k); return g === 'medidas' ? f.filter((k) => ['peso', 'talla'].includes(k)) : deGrupo(g).map((p) => p.k).filter((k) => f.includes(k)); };
  let abierto = grupos.find(([g]) => faltaEn(g).length)?.[0] || null;

  const cambio = () => { cabezas(); onCambio(); };
  const texto = (campo, t, max, ej) => h('div.campo', h('label', { for: `rq-${campo}` }, t), h('textarea', { id: `rq-${campo}`, rows: 2, maxlength: max, placeholder: ej, value: d[campo] || '', oninput: (e) => { d[campo] = e.target.value; cambio(); } }));

  function detalle(p) {
    const caja = h('div.rq-sub');
    const pintar = () => caja.replaceChildren(...[
      ...(p.sub || []).filter((s) => !s.si || s.si(d.det)).map((s) => h('div.rq-det', { role: 'group', 'aria-label': s.t }, h('span', s.t),
        s.una ? segmentado(s.ops.map(([valor, t]) => ({ valor, texto: t })), d.det[s.k], (v) => { d.det[s.k] = v; if (p.texto) pintar(); cambio(); }, { etiqueta: s.t })
          : fichas(s.ops, d.det[s.k] ||= {}, (k, on) => {
            d.det[s.k][k] = on;
            if (on) for (const o of Object.keys(d.det[s.k])) if ((k === 'nose') !== (o === 'nose')) d.det[s.k][o] = false; // «No lo sé» y una respuesta concreta no van juntas
            pintar(); cambio();
          }))),
      p.texto && !(p.k === 'alergia' && d.det.ale === 'si') ? texto(p.texto.campo, p.texto.t, p.texto.max, p.texto.ej) : null,
      p.ostomia ? h('div.campo', h('label', { for: 'rq-ostomia' }, '¿Qué operación te hicieron?'), h('select', { id: 'rq-ostomia', onchange: (e) => { d.ostomia = e.target.value; cambio(); } },
        h('option', { value: '' }, 'Elegí una opción'), ...Object.entries(OSTOMIAS).map(([k, o]) => h('option', { value: k, selected: d.ostomia === k }, o.nombre))), h('small.ayuda', 'Suele figurar en el resumen de internación.')) : null,
    ].filter(Boolean));
    pintar();
    return caja;
  }
  function pregunta(p) {
    const lugar = h('div'), ver = () => lugar.replaceChildren(...(d.resp[p.k] === 'si' && (p.sub || p.texto || p.ostomia) ? [detalle(p)] : []));
    const fila = h('div.rq-preg', { 'data-k': p.k }, h('div.rq-txt', h('strong', p.t), p.ayuda ? h('small', p.ayuda) : null),
      segmentado(RESPUESTAS, d.resp[p.k], (v) => {
        d.resp[p.k] = v; if (v !== 'si' && p.texto) d[p.texto.campo] = '';
        ver(); cambio();
      }, { etiqueta: p.t }), lugar);
    ver(); refs[p.k] = fila;
    return fila;
  }
  function medida(k, t, u, max) {
    const inp = h('input', { id: `rq-${k}`, type: 'text', inputmode: 'decimal', maxlength: max, value: d[k] || '', disabled: d.resp[k] === 'nose', oninput: () => { d[k] = inp.value; cambio(); } });
    const no = h('input', { type: 'checkbox', checked: d.resp[k] === 'nose', onchange: () => { if (no.checked) { d.resp[k] = 'nose'; d[k] = ''; inp.value = ''; } else delete d.resp[k]; inp.disabled = no.checked; cambio(); } });
    const fila = h('div.rq-med', { 'data-k': k }, h('div.campo', h('label', { for: `rq-${k}` }, t), h('div.campo-sufijo', inp, h('span', u))), h('label.rq-nose', no, h('span', 'No lo sé')));
    refs[k] = fila; return fila;
  }
  const secciones = grupos.map(([g, t, ic]) => {
    const estado = h('span.rq-est'), cab = h('button.rq-cab', { type: 'button', onclick: () => abrir(abierto === g ? null : g) }, h('span.rq-ico', icono(ic, { tam: 20 })), h('strong', t), estado, icono('chevronAbajo', { tam: 18, clase: 'rq-flecha' }));
    const cuerpo = h('div.rq-cuerpo'), sec = h('section.rq-grupo', { 'data-g': g }, cab, cuerpo);
    return { g, sec, cab, cuerpo, estado, pie: null, lleno: false };
  });
  function llenar(s) {
    if (s.lleno) return;
    s.lleno = true;
    const ninguna = s.g === 'medidas' ? null : h('button.btn.btn--suave', { type: 'button', onclick: () => {
      for (const p of deGrupo(s.g)) if (!d.resp[p.k]) d.resp[p.k] = 'no';
      s.lleno = false; llenar(s); cambio(); s.seguir.focus({ preventScroll: true });
    } }, medico ? '«No» a las que faltan' : '«No» a todas las que faltan');
    const seguir = h('button.btn.btn--primario', { type: 'button', onclick: () => abrir(grupos.find(([g]) => faltaEn(g).length)?.[0] || null, true) });
    s.ninguna = ninguna; s.seguir = seguir;
    s.cuerpo.replaceChildren(...(s.g === 'medidas' ? [h('div.rq-meds', medida('peso', 'Peso', 'kg', 5), medida('talla', 'Talla', 'cm', 3))] : deGrupo(s.g).map(pregunta)), h('div.botones.rq-pie', ...[ninguna, seguir].filter(Boolean)));
    cabezas();
  }
  function cabezas() {
    const quedan = grupos.some(([g]) => faltaEn(g).length);
    for (const s of secciones) {
      const f = faltaEn(s.g).length, tot = s.g === 'medidas' ? 2 : deGrupo(s.g).length;
      s.sec.classList.toggle('rq-grupo--ok', !f);
      s.estado.replaceChildren(...(f ? [`${tot - f} de ${tot}`] : [icono('ok', { tam: 15 }), 'Listo']));
      s.cab.setAttribute('aria-expanded', String(abierto === s.g));
      s.cuerpo.hidden = abierto !== s.g;
      if (s.ninguna) s.ninguna.style.display = deGrupo(s.g).some((p) => !d.resp[p.k]) ? '' : 'none';
      if (s.seguir) { s.seguir.disabled = !!f; s.seguir.textContent = f ? `Falta${f > 1 ? 'n' : ''} ${f}` : quedan ? 'Seguir' : 'Listo'; }
    }
  }
  function abrir(g, mover = false) {
    abierto = g;
    const s = secciones.find((x) => x.g === g);
    if (s) llenar(s);
    cabezas();
    if (mover && s) setTimeout(() => s.sec.scrollIntoView({ block: 'start', behavior: 'smooth' }), 30);
  }
  el.append(...secciones.map((s) => s.sec));
  abrir(abierto);
  return {
    el,
    faltan: () => faltanRespuestas(d, quien),
    /** Lleva hasta la primera pregunta sin responder. */
    irAFalta() {
      const k = faltanRespuestas(d, quien)[0]?.k; if (!k) return;
      abrir(['peso', 'talla'].includes(k) ? 'medidas' : lista.find((p) => p.k === k).g);
      setTimeout(() => { refs[k]?.scrollIntoView({ block: 'center', behavior: 'smooth' }); refs[k]?.classList.add('rq-mira'); setTimeout(() => refs[k]?.classList.remove('rq-mira'), 1600); }, 40);
    },
    pct: () => completitud(d, quien).pct,
  };
}

/* ---------- Médico ---------- */
/** La luz, siempre con su palabra: el color solo no alcanza. */
export function luz(n, { chico = false, asa = null } = {}) {
  const l = LUCES[n] || LUCES[0];
  return h(`span.luz.luz--${l.luz}`, { class: chico ? 'luz--chica' : '', title: `Luz ${l.luz}: ${l.nombre.toLowerCase()}. ${l.que}` }, h('i', { 'aria-hidden': 'true' }), h('span', l.nombre, asa ? h('small', ` · ${asa}`) : null));
}
const ROMANOS = ['', 'I', 'II', 'III', 'IV'];
export const luzFila = (r) => luz(r?.n || 0, { chico: true, asa: r?.n && r.a ? `ASA ${ROMANOS[r.a]}` : null });

/** Riesgo y qué hacer antes. ev: evaluarRiesgo(...) · pre: prequirúrgico cargado (para decir qué ya tiene). */
export function panelRiesgo(ev, { pre = {}, aviso = null, abierto = ev.nivel >= 3, alAbrir = null, editar = null } = {}) {
  const l = LUCES[ev.nivel];
  const ya = (t) => (/^Electrocardiograma/.test(t) && pre.ecg?.tiene ? `${t} (ya cargó uno)` : /^Anestesiología/.test(t) && pre.anestesia?.tiene && pre.anestesia.apto !== false ? `${t} (ya tiene el apto)` : t);
  const col = (ic, t, items) => (items.length ? h('div.rg-col', h('h5', icono(ic, { tam: 16 }), t), h('ul', ...items.map((x) => h('li', ya(x))))) : null);
  const hay = ev.recaudos.length + ev.interconsultas.length + ev.estudios.length;
  const falta = !ev.completo ? h('p.rg-falta', ev.pct ? `Al paciente le falta${ev.faltan.length > 1 ? 'n' : ''} ${ev.faltan.length} respuesta${ev.faltan.length > 1 ? 's' : ''} en su ficha: lo de abajo es solo lo que ya se sabe.` : 'El paciente todavía no completó sus datos de salud.') : null;
  return h(`section.rg.rg--${l.luz}`, { 'aria-label': 'Riesgo del paciente' },
    h('details', { open: abierto, ontoggle: (e) => alAbrir?.(e.currentTarget.open) },
      h('summary', luz(ev.nivel, { asa: ev.nivel ? ev.asaTexto : null }), h('span.rg-res', ev.motivos.slice(0, 2).join(' · ') || l.que), icono('chevronAbajo', { tam: 18, clase: 'rg-flecha' })),
      h('div.rg-cuerpo',
        ev.nivel ? h('p.rg-que', l.que) : null, falta, aviso,
        ev.motivos.length ? h('ul.rg-motivos', ...ev.motivos.map((m) => h('li', m))) : ev.completo ? h('p.ayuda', 'Sin enfermedades ni remedios que cambien el riesgo.') : null,
        ev.confirmar.length ? h('p.rg-confirmar', h('strong', 'Confirmar con el paciente: '), `${ev.confirmar.join(', ')}. No lo sabe, y no se toma como «no».`) : null,
        hay ? h('div.rg-cols', col('usuarios', 'Interconsulta', ev.interconsultas), col('matraz', 'Estudios a pedir', ev.estudios), col('escudo', 'Recaudos', ev.recaudos)) : null,
        pieTextos(ev, editar && { que: 'riesgo', campos: CAMPOS_RIESGO, titulo: 'Editar los textos del riesgo', ...editar }),
        h('p.rg-pie', 'Clase ASA orientativa: la definitiva la asigna quien hace la anestesia. Según ASA 2020, ESGE 2015 (sedación), BSG/ESGE 2021, AHA/ACC 2024, guía multisociedad de GLP-1 2024 y STOP-BANG.'))));
}
