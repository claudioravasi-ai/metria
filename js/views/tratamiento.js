/* ============================================================
   Tratamiento con agonistas de GLP-1 / GIP ya indicado por un médico
   La app no evalúa candidatos ni sugiere fármacos (23-12-2026).
   - Médico: ajusta o suspende un plan existente y ve la tolerancia.
   - Paciente: ve su plan (dosis, calendario, cómo aplicarlo, olvidos,
     alarmas) y registra cómo se siente. Sin plan, la sección no aparece.
   ============================================================ */

import { TIPOS_LUMEN, cambiarTratamiento, tratamientosDe } from '../data/lumen.js';
import { h } from '../core/dom.js';
import { icono } from '../core/iconos.js';
import { heroe, tarjeta, chip, aviso, toast, confirmar, modal, fecha, fechaHora, fmt, fmt0, plegable, vacio, hoyISO } from '../core/ui.js';
import { segmentado, campo, leerNum } from '../ui/campos.js';
import * as GL from '../engine/glp1.js';
import { guardarPlan, registrarTolerancia, backend } from '../data/servicio.js';

function esquemaVisual(esq, hoy) {
  const vig = GL.pasoVigente(esq, hoy);
  return h('ol.titulacion', ...esq.map((p) => {
    const estado = vig && p.paso === vig.paso ? 'actual' : p.desde > hoy ? 'futuro' : 'hecho';
    return h(`li.tit-paso.tit-paso--${estado}`,
      h('span.tit-punto', estado === 'hecho' ? icono('ok', { tam: 14 }) : String(p.paso)),
      h('div.tit-txt', h('strong.num', `${GL.fmtDosis(p.dosis)} ${p.unidad}`), h('small', p.frecuencia === 'semanal' ? 'por semana' : 'por día')),
      h('div.tit-fechas', h('small', p.mantenimiento ? `Desde ${fecha(p.desde)}` : `${fecha(p.desde)} → ${fecha(p.hasta)}`), h('em', p.mantenimiento ? 'Mantenimiento' : `Semanas ${p.semanaDesde}–${p.semanaHasta}`)),
      estado === 'actual' ? chip('Ahora', 'ok') : null);
  }));
}

/* ======================= MÉDICO ======================= */
/** Solo aparece si el paciente ya tiene un plan cargado: se ajusta, se suspende o se sigue la tolerancia. */
export function panelTratamientoMedico({ plan, tolerancia, pacUid, medico }) {
  const st = { farmaco: plan.farmaco, inicio: plan.inicio, notas: plan.notas || '' };
  const hoy = hoyISO(backend().ahora());
  const vista = h('div.plan-vista');
  const sel = h('select', { 'aria-label': 'Fármaco' }, ...GL.FARMACOS.map((f) => h('option', { value: f.id, selected: f.id === st.farmaco }, `${f.generico} (${f.comercial})`)));
  const ini = h('input', { type: 'date', value: st.inicio, 'aria-label': 'Fecha de inicio' });
  const notas = h('textarea', { rows: 3, maxlength: 600, 'aria-label': 'Indicaciones para el paciente', placeholder: 'Indicaciones para el paciente: día de aplicación, alimentación, cuándo consultar…' }, st.notas);
  const pintar = () => {
    const f = GL.farmaco(st.farmaco);
    vista.replaceChildren(esquemaVisual(GL.esquema(st.farmaco, st.inicio), hoy),
      h('div.grid-2.grid-2--compacto', h('div', h('h4.sub', 'Cómo se aplica'), h('p', f.administracion)), h('div', h('h4.sub', 'Si se olvida una dosis'), h('p', f.olvido))));
  };
  sel.onchange = () => { st.farmaco = sel.value; pintar(); };
  ini.onchange = () => { if (ini.value) { st.inicio = ini.value; pintar(); } };
  notas.oninput = () => { st.notas = notas.value; };
  pintar();
  const btn = h('button.btn.btn--primario', { type: 'button' }, icono('ok', { tam: 18 }), 'Actualizar plan');
  btn.onclick = async () => {
    if (!(await confirmar({ titulo: 'Actualizar plan', icono: 'jeringa', color: '#2563eb', si: 'Actualizar', texto: `El paciente verá en su app ${GL.farmaco(st.farmaco).generico} (${GL.farmaco(st.farmaco).comercial}) con el calendario de dosis desde el ${fecha(st.inicio)}. Recordá emitir la receta por una plataforma registrada.` }))) return;
    btn.disabled = true;
    try { await guardarPlan(pacUid, { farmaco: st.farmaco, inicio: st.inicio, notas: st.notas.slice(0, 600), estado: 'activo' }, medico); toast('Plan actualizado. El paciente ya lo ve.', 'ok'); }
    catch (e) { console.error(e); toast('No se pudo guardar el plan.', 'error'); }
    finally { btn.disabled = false; }
  };
  const suspender = plan.estado === 'activo' ? h('button.btn.btn--suave', { type: 'button', onclick: async () => {
    if (await confirmar({ titulo: 'Suspender tratamiento', texto: 'El plan queda como suspendido en la app del paciente.', si: 'Suspender', peligro: true })) {
      await guardarPlan(pacUid, { ...plan, estado: 'suspendido', suspendido: hoy }, medico); toast('Plan suspendido', 'ok');
    }
  } }, 'Suspender') : null;
  return h('div.seccion',
    heroe('tratamiento', 'Tratamiento indicado', 'Plan que ya cargó un médico: calendario, indicaciones y tolerancia'),
    tarjeta(`Plan actual (${plan.estado})`, { icono: 'jeringa', clase: 'plan-armado' },
      aviso(plan.estado === 'activo' ? 'ok' : 'info', `Indicado por ${plan.indicadoPor?.nombre || '—'} (${plan.indicadoPor?.matricula || ''}) el ${fecha(plan.fecha)}.`),
      plan.estado === 'activo' ? aviso('aviso', 'Si va a hacerse una endoscopia con sedación: dieta líquida el día anterior y avisar al anestesiólogo.') : null,
      h('div.grid-form', h('div.campo', h('label', 'Fármaco'), sel), h('div.campo', h('label', 'Fecha de inicio'), ini), h('div.campo.campo--ancho', h('label', 'Indicaciones para el paciente'), notas)),
      vista, h('div.plan-acc', btn, suspender)),
    tolerancia && Object.keys(tolerancia).length ? tarjeta('Cómo se siente el paciente (registro semanal)', { icono: 'pulso' }, tablaTolerancia(tolerancia)) : null);
}

function tablaTolerancia(tol) {
  const filas = Object.values(tol).sort((a, b) => a.fecha - b.fecha);
  const sintomas = [['nauseas', 'Náuseas'], ['vomitos', 'Vómitos'], ['diarrea', 'Diarrea'], ['constipacion', 'Constipación'], ['dolor', 'Dolor abdominal']];
  const nivel = ['—', 'Leve', 'Moderado', 'Intenso'];
  return h('div.tabla-scroll', h('table.tabla',
    h('thead', h('tr', h('th', 'Fecha'), h('th', 'Sem.'), ...sintomas.map(([, t]) => h('th', t)), h('th', 'Peso'))),
    h('tbody', ...filas.reverse().map((f) => h('tr',
      h('td', fecha(f.fecha)), h('td', f.semana ?? '—'),
      ...sintomas.map(([k]) => h('td', h(`span.nivel.nivel--${f[k] || 0}`, nivel[f[k] || 0]))),
      h('td.num', f.peso ? `${fmt(f.peso, 1)} kg` : '—'))))));
}

/* ======================= TRATAMIENTO SUGERIDO (24-12-2026) =======================
   Lo médico del informe firmado en LUMEN, por diagnóstico y copiado tal cual. Metria no agrega ni calcula nada.
   El médico lo puede cambiar: queda quién, la fecha y la hora, y el original a la vista.
   El plan de dosis que un médico ya hubiera cargado sigue abajo. */
const grupos = (items) => items.map((g) => h('section.tto-dx', h('h4', g.d || 'Otras indicaciones'), h('ul', ...g.t.map((t) => h('li', t)))));
const SIN_TTO = 'El informe no indica un tratamiento médico.';

export function vistaTratamientoSugerido({ lumen, cambios = {}, plan = null, verPlan = null, medico = null, pacUid = null }) {
  const l = tratamientosDe(lumen, cambios), vigente = {};
  for (const x of l) vigente[x.parte] ||= x; // manda el informe más nuevo de cada estudio
  const actuales = Object.values(vigente), viejos = l.filter((x) => !actuales.includes(x));
  const bloque = (x, editable) => h('article.tto-inf',
    h('header', h('strong', TIPOS_LUMEN[x.parte]), h('small', `Informe del ${fecha(x.fecha)}`)),
    x.cambio ? h('p.tto-cambio', icono('editar', { tam: 16 }), h('span', `Modificado por ${x.cambio.nombre} el ${fechaHora(x.cambio.cuando)}`)) : null,
    medico && x.viejo ? aviso('alerta', 'El informe de LUMEN se corrigió después de este cambio. Compará con el original y, si hace falta, actualizalo.') : null,
    x.items.length ? grupos(x.items) : h('p', SIN_TTO),
    x.cambios.length ? h('details.tto-orig', h('summary', x.cambio ? 'Ver lo que decía el informe' : 'Ver los cambios anteriores'),
      x.cambio ? (x.original.length ? grupos(x.original) : h('p', SIN_TTO)) : null,
      x.cambios.length > 1 || !x.cambio ? h('div.tto-hist', h('h4', 'Historial'), h('ul', ...x.cambios.map((c) => h('li', `${fechaHora(c.cuando)} · ${c.nombre}${c.items === c.base ? ' · volvió al original' : ''}`)))) : null) : null,
    medico && editable ? h('div.tto-acc', h('button.btn.btn--suave', { type: 'button', onclick: () => editarTratamiento(x, pacUid, medico) }, icono('editar', { tam: 16 }), 'Cambiar tratamiento'),
      x.cambio ? h('button.btn.btn--suave', { type: 'button', onclick: async () => {
        if (!await confirmar({ titulo: 'Volver al original', texto: 'El paciente va a ver otra vez lo que dice el informe de LUMEN. Tu cambio queda en el historial.', si: 'Volver al original' })) return;
        try { await cambiarTratamiento(pacUid, x, null, medico); toast('Volvió el tratamiento del informe', 'ok'); } catch (e) { console.error(e); toast('No se pudo guardar. Revisá la conexión.', 'error'); }
      } }, 'Volver al original') : null) : null);
  return h('div.seccion',
    heroe('tratamiento', 'Tratamiento sugerido', medico ? 'El tratamiento médico del informe de LUMEN, por diagnóstico' : 'Lo que tu médico aconsejó en el informe de tu endoscopía'),
    actuales.length ? tarjeta(medico ? 'Según el último informe' : 'Según tu último informe', { icono: 'pildora' }, ...actuales.map((x) => bloque(x, true)),
      h('p.ayuda', medico ? 'Acá va solo el tratamiento médico. Los procedimientos, las biopsias y los estudios siguen en el informe de LUMEN, que no cambia.' : 'Tu informe completo puede tener otras indicaciones: leelo también. No empieces, cambies ni dejes un remedio por tu cuenta: ante una duda, consultá a tu médico.'))
      : plan ? null : tarjeta('Todavía no hay un tratamiento', { icono: 'pildora' }, h('p', medico ? 'Aparece solo cuando se suma el informe de LUMEN con el QR del paciente.' : 'Aparece solo cuando sumás el informe de tu endoscopía con el QR del papel.')),
    viejos.length ? h('details.datos-extra', h('summary', icono('reloj', { tam: 22 }), h('div', h('strong', 'Informes anteriores'), h('small', `${viejos.length} de antes`))), h('div.seccion', ...viejos.map((x) => bloque(x, false)))) : null,
    plan && verPlan ? h('details.datos-extra', { open: !actuales.length }, h('summary', icono('jeringa', { tam: 22 }), h('div', h('strong', 'Plan de dosis'), h('small', 'El que ya había cargado un médico en Metria'))), verPlan()) : null);
}

/** Una caja por diagnóstico, un renglón por indicación. */
function editarTratamiento(x, pacUid, medico) {
  const lineas = (t) => t.split('\n').map((r) => r.trim()).filter(Boolean);
  const partida = [...x.items.map((g) => ({ d: g.d, t: [...g.t] }))];
  for (const g of x.original) if (!partida.some((p) => p.d === g.d)) partida.push({ d: g.d, t: [] }); // un diagnóstico que se había vaciado se puede volver a completar
  if (!partida.some((g) => !g.d)) partida.push({ d: '', t: [] });
  const cajas = partida.map((g, i) => h('textarea', { id: `tto-${i}`, rows: Math.max(2, g.t.length + 1), maxlength: 3000, value: g.t.join('\n'), oninput: () => ver() }));
  const actual = () => partida.map((g, i) => ({ d: g.d, t: lineas(cajas[i].value).slice(0, 20).map((t) => t.slice(0, 1000)) })).filter((g) => g.t.length);
  const antes = JSON.stringify(x.items), falta = h('p.ayuda', { 'aria-live': 'polite' });
  const si = h('button.btn.btn--primario', { type: 'button', onclick: async () => {
    si.disabled = true;
    try { await cambiarTratamiento(pacUid, x, actual(), medico); m.cerrar(); toast('Cambio guardado: el paciente ya lo ve', 'ok'); }
    catch (e) { console.error(e); toast('No se pudo guardar. Revisá la conexión.', 'error'); ver(); }
  } }, icono('ok', { tam: 16 }), 'Guardar cambio');
  function ver() { const a = actual(), igual = JSON.stringify(a) === antes; si.disabled = !a.length || igual; falta.textContent = !a.length ? 'Escribí al menos una indicación.' : igual ? 'Todavía no cambiaste nada.' : ''; }
  const m = modal({ titulo: `Cambiar tratamiento · ${TIPOS_LUMEN[x.parte]}`, ancho: 640,
    cuerpo: h('div.form-pila', h('p.ayuda', 'Un renglón por indicación. Queda guardado con tu nombre, la fecha y la hora; el informe de LUMEN no cambia.'),
      ...partida.map((g, i) => h('div.campo', h('label', { for: `tto-${i}` }, g.d || 'Otras indicaciones'), cajas[i])), falta),
    acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Cancelar'), si] });
  ver();
}

/* ======================= PACIENTE ======================= */
export function vistaTratamientoPaciente({ ev, plan, tolerancia, uid }) {
  const hoy = hoyISO(backend().ahora());
  if (plan && plan.estado === 'activo') {
    const f = GL.farmaco(plan.farmaco);
    const esq = GL.esquema(plan.farmaco, plan.inicio);
    const vig = GL.pasoVigente(esq, hoy);
    const sig = vig ? esq[vig.paso] : esq[0];
    const semana = Math.max(0, Math.floor((new Date(hoy) - new Date(plan.inicio)) / 604800000) + 1);
    const out = [heroe('tratamiento', 'Mi tratamiento', `${f.generico} (${f.comercial}) · indicado por ${plan.indicadoPor?.nombre || 'tu médico'}`)];
    out.push(h('section.card.dosis-hoy',
      h('div.dosis-hoy-cab',
        h('div', h('small', plan.inicio > hoy ? 'Empezás el' : 'Tu dosis actual'), h('strong.num.dosis-num', plan.inicio > hoy ? fecha(plan.inicio) : `${GL.fmtDosis(vig.dosis)} ${f.unidad}`), h('span', f.frecuencia === 'semanal' ? 'una vez por semana' : 'una vez por día')),
        h('div.dosis-semana', h('small', 'Semana'), h('strong.num', String(semana)))),
      sig && vig && !vig.mantenimiento ? aviso('info', `Próximo paso: ${GL.fmtDosis(sig.dosis)} ${f.unidad} desde el ${fecha(sig.desde)}, solo si toleraste bien la dosis actual. Si tenés náuseas fuertes, avisá a tu médico antes de subir.`) : vig?.mantenimiento ? aviso('ok', 'Ya estás en la dosis de mantenimiento.') : null,
      plan.notas ? h('div.nota-medico', icono('estetoscopio', { tam: 18 }), h('div', h('small', 'Indicaciones de tu médico'), h('p', plan.notas))) : null));
    out.push(tarjeta('Mi calendario de dosis', { icono: 'calendario' }, esquemaVisual(esq, hoy)));
    out.push(h('div.grid-2',
      tarjeta('Cómo aplicarlo', { icono: 'jeringa' }, h('p', f.administracion), h('p.ayuda', 'Guardá las lapiceras sin abrir en la heladera (2–8 °C), nunca en el congelador.')),
      tarjeta('Si me olvido una dosis', { icono: 'reloj' }, h('p', f.olvido))));
    out.push(tarjeta('¿Cómo te sentiste esta semana?', { icono: 'pulso' }, formTolerancia(uid, semana, ev.antropo.peso), tolerancia ? tablaTolerancia(tolerancia) : null));
    out.push(tarjeta('Para sentirte mejor', { icono: 'chispa' }, h('ul.lista',
      h('li', 'Comé porciones chicas, despacio, y frená apenas te sientas lleno/a.'),
      h('li', 'Evitá frituras, comidas muy grasas y el alcohol: empeoran las náuseas.'),
      h('li', 'Tomá 1,5 a 2 litros de agua por día (más si tenés diarrea o vómitos).'),
      h('li', 'Priorizá proteínas en cada comida y hacé ejercicios de fuerza 2–3 veces por semana para cuidar los músculos.'),
      h('li', 'Antes de una cirugía, endoscopía o sedación, avisá que usás este medicamento.'))));
    out.push(h('section.card.alarmas', h('header.card-cab', h('span.card-ico', icono('alerta', { tam: 18 })), h('h3', 'Consultá de inmediato si tenés…')), h('ul.lista', ...GL.ALARMAS.map((t) => h('li', t)))));
    return h('div.seccion', ...out);
  }

  // Plan suspendido: solo se informa (la app no sugiere fármacos)
  return h('div.seccion',
    heroe('tratamiento', 'Mi tratamiento', 'El plan que te indicó tu médico'),
    aviso('info', `Tu plan con ${GL.farmaco(plan?.farmaco)?.generico || 'medicación'} está ${plan?.estado || 'sin cargar'}. No lo retomes por tu cuenta: hablalo con tu médico.`));
}

function formTolerancia(uid, semana, peso) {
  const st = { nauseas: 0, vomitos: 0, diarrea: 0, constipacion: 0, dolor: 0, peso: peso ? +peso : null };
  const filas = [['nauseas', 'Náuseas'], ['vomitos', 'Vómitos'], ['diarrea', 'Diarrea'], ['constipacion', 'Constipación'], ['dolor', 'Dolor de panza']];
  const pesoCampo = campo('Peso de hoy (opcional)', { type: 'number', value: st.peso ?? '' }, { sufijo: 'kg' });
  pesoCampo.querySelector('input').oninput = (e) => { st.peso = leerNum(e.target.value); };
  const btn = h('button.btn.btn--primario', { type: 'button' }, icono('ok', { tam: 16 }), 'Enviar a mi médico');
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      await registrarTolerancia(uid, { semana, ...st });
      toast('Gracias. Tu médico ya lo puede ver.', 'ok');
      if (st.dolor >= 3 || st.vomitos >= 3) toast('Dolor o vómitos intensos: consultá hoy mismo a tu médico o a una guardia.', 'error', 9000);
    } catch { toast('No se pudo enviar', 'error'); }
    finally { btn.disabled = false; }
  };
  return h('div.tolerancia',
    ...filas.map(([k, t]) => h('div.tol-fila', h('span', t), segmentado([0, 1, 2, 3].map((v) => ({ valor: String(v), texto: ['Nada', 'Leve', 'Moderado', 'Intenso'][v] })), '0', (v) => { st[k] = +v; }, { etiqueta: t, pequeno: true }))),
    h('div.tol-pie', pesoCampo, btn));
}

