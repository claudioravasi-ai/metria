/* Informes de LUMEN sin plazo de control (27-12-2026): el médico pone la fecha ahí mismo, donde lee el aviso.
   Si además quedó un control de un estudio anterior, se le pregunta si sigue vigente o ya no corre. */
import { h } from '../core/dom.js';
import { icono } from '../core/iconos.js';
import { aviso, modal, toast, fecha, hoyISO } from '../core/ui.js';
import { campo } from '../ui/campos.js';
import { backend } from '../data/servicio.js';
import * as S from '../data/seguimiento.js';
import * as C from '../engine/calendario.js';

const PLAZOS = [[3, '3 meses'], [6, '6 meses'], [12, '1 año'], [36, '3 años'], [60, '5 años'], [120, '10 años']];

/** Los botones de un informe sin plazo (id = estudio de LUMEN). null si no hay nada para decidir. */
export function decidirPlazo(pac, id, seg, lumen) {
  const l = C.sinPlazo(seg, lumen).filter((x) => x.id === id);
  if (!l.length) return null;
  return h('div.sin-plazo', ...l.map((x) => h('div.sin-plazo-item',
    ...x.anteriores.map(([cid, c]) => aviso('aviso', h('div', h('p', h('strong', `Quedó un control de antes: ${C.NOMBRE_ESTUDIO[c.tipo]} del ${fecha(C.fechaControl(c))}. `), 'El informe nuevo no trae plazo. ¿Ese control sigue corriendo?'),
      h('div.botones', boton('Sigue vigente', 'ok', () => S.sigueVigente(pac, cid, c, id), 'Queda como estaba'), boton('Ya no corre', 'x', () => S.anularControl(pac, cid, `Ya no corre: se hizo otro estudio el ${fecha(x.fecha)}`, c), 'Control anulado'))))),
    h('button.btn.btn--suave', { type: 'button', onclick: () => ponerFecha(pac, x) }, icono('calendario', { tam: 15 }), l.length > 1 ? `Poner fecha de control: ${C.NOMBRE_ESTUDIO[x.tipo]}` : 'Poner fecha de control'))));
}
function boton(texto, ic, hacer, listo) {
  return h('button.btn.btn--suave', { type: 'button', onclick: async (e) => {
    const bs = [...e.currentTarget.parentNode.children]; bs.forEach((b) => { b.disabled = true; });
    try { await hacer(); toast(listo, 'ok'); } catch (er) { console.error(er); toast('No se pudo guardar. Revisá la conexión.', 'error'); bs.forEach((b) => { b.disabled = false; }); }
  } }, icono(ic, { tam: 15 }), texto);
}

function ponerFecha(pac, x) {
  const hoy = hoyISO(backend().ahora());
  let motivo = '';
  const dia = campo('Fecha del control', { type: 'date', min: hoy, value: '' }), inp = dia.querySelector('input');
  const mot = campo('Motivo (opcional)', { maxlength: 300, placeholder: 'Ej.: antecedente familiar' }); mot.querySelector('input').addEventListener('input', (e) => { motivo = e.target.value; });
  const falta = h('p.ayuda', { 'aria-live': 'polite' });
  const guardar = h('button.btn.btn--primario', { type: 'button', onclick: async () => {
    guardar.disabled = true;
    try { await S.ponerControl(pac, x, inp.value, motivo); m.cerrar(); toast(`Control puesto para el ${fecha(inp.value)}`, 'ok'); }
    catch (e) { console.error(e); toast('No se pudo guardar. Revisá la conexión.', 'error'); guardar.disabled = false; }
  } }, 'Guardar fecha');
  const chips = PLAZOS.map(([n, t]) => { const f = C.sumarMesesISO(x.fecha, n); return h('button.filtro', { type: 'button', 'aria-pressed': false, disabled: f < hoy, onclick: () => { inp.value = f; ver(); } }, t); });
  const ver = () => {
    const ok = /^\d{4}-\d\d-\d\d$/.test(inp.value) && inp.value >= hoy; guardar.disabled = !ok;
    falta.textContent = ok ? 'El paciente la ve en «Tus próximos controles» y le avisamos por correo un mes antes.' : inp.value ? 'La fecha no puede ser pasada.' : 'Elegí un plazo o una fecha.';
    chips.forEach((b, i) => b.setAttribute('aria-pressed', String(C.sumarMesesISO(x.fecha, PLAZOS[i][0]) === inp.value)));
  };
  inp.addEventListener('input', ver); ver();
  const m = modal({ titulo: 'Poner fecha de control', ancho: 480,
    cuerpo: h('div', h('p', `${C.NOMBRE_ESTUDIO[x.tipo]} del ${fecha(x.fecha)}. ¿Cuándo hay que repetirla, contando desde ese día?`), h('div.filtros', ...chips), dia, mot, falta),
    acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Cancelar'), guardar] });
}
