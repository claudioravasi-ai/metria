/* Cambiar los textos que arma la app: una caja por título, un renglón por punto. */
import { h } from '../core/dom.js';
import { icono } from '../core/iconos.js';
import { modal, toast, fechaHora } from '../core/ui.js';
import { cambiarTextos, volverTextos } from '../data/textos.js';

/** Quién lo cambió y el botón para cambiarlo. x: riesgoCon(...) o prioridadCon(...) · editar: { pac, que, campos, titulo, medico } o null (solo mirar) */
export function pieTextos(x, editar = null) {
  const { cambio, revisar } = x.tx || {};
  if (!cambio && !editar) return null;
  return h('div.tx-pie',
    cambio ? h('p.tto-cambio', icono('editar', { tam: 16 }), h('span', `Textos modificados por ${cambio.nombre} el ${fechaHora(cambio.cuando)}`)) : null,
    revisar ? h('p.rg-falta', 'Los datos cambiaron después de esa modificación: revisá que el texto siga siendo correcto.') : null,
    editar ? h('button.btn.btn--suave.tx-editar', { type: 'button', 'aria-label': editar.titulo, onclick: () => editarTextos(x, editar) }, icono('editar', { tam: 16 }), 'Editar') : null);
}

function editarTextos(x, { pac, que, campos, titulo, medico }) {
  const lineas = (t) => t.split('\n').map((r) => r.trim()).filter(Boolean).slice(0, 30).map((t) => t.slice(0, 500));
  const cajas = campos.map(([k]) => h('textarea', { id: `txm-${k}`, rows: Math.min(8, Math.max(2, x[k].length + 1)), maxlength: 4000, value: x[k].join('\n'), oninput: () => ver() }));
  const actual = () => Object.fromEntries(campos.map(([k], i) => [k, lineas(cajas[i].value)]));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b), antes = Object.fromEntries(campos.map(([k]) => [k, x[k]])), falta = h('p.ayuda', { 'aria-live': 'polite' });
  const guardar = async (btn, f, dice) => {
    btn.disabled = true;
    try { await f(); m.cerrar(); toast(dice, 'ok'); } catch (e) { console.error(e); toast('No se pudo guardar. Revisá la conexión.', 'error'); btn.disabled = false; ver(); }
  };
  const si = h('button.btn.btn--primario', { type: 'button', onclick: () => guardar(si, () => cambiarTextos(pac, que, actual(), x.tx.auto, medico), 'Textos guardados') }, icono('ok', { tam: 16 }), x.tx.revisar ? 'Están bien así' : 'Guardar cambio');
  function ver() { const nada = igual(actual(), antes); si.disabled = nada && !x.tx.revisar; si.lastChild.textContent = nada && x.tx.revisar ? 'Están bien así' : 'Guardar cambio'; falta.textContent = si.disabled ? 'Todavía no cambiaste nada.' : ''; }
  const volver = x.tx.cambio ? h('button.btn.btn--suave', { type: 'button', onclick: () => guardar(volver, () => volverTextos(pac, que, x.tx.auto, medico), 'Volvieron los textos de la app') }, 'Volver a los de la app') : null;
  const m = modal({ titulo, ancho: 640,
    cuerpo: h('div.form-pila.tx-form', h('p.ayuda', 'Un renglón por punto. Queda guardado con tu nombre, la fecha y la hora. Si la app detecta algo nuevo, lo agrega abajo de lo tuyo.'),
      ...campos.map(([k, t], i) => h('div.campo', h('label', { for: `txm-${k}` }, t), cajas[i])), falta),
    acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Cancelar'), volver, si].filter(Boolean) });
  ver();
}
