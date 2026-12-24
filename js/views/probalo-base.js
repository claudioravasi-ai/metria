/* ============================================================
   Portada · piezas comunes de «¿te corresponde una colonoscopia?» y
   «¿te corresponde una endoscopia alta?»: los mismos controles, el mismo
   medidor y, en pantallas de una columna, el resultado a la vista mientras se
   contesta (el medidor queda más abajo). Nada se guarda.
   ============================================================ */

import { h } from '../core/dom.js';
import { icono } from '../core/iconos.js';
import { segmentado, deslizador, interruptor } from '../ui/campos.js';
import * as G from '../ui/graficos.js';

// Estilos propios de los dos bloques (archivo aparte para no tocar app.css)
function estilos() {
  if (document.querySelector('link[data-colon-css]')) return;
  document.head.append(h('link', { rel: 'stylesheet', href: 'css/colon.css', 'data-colon-css': '' }));
}

/** Controles atados a las respuestas `st`: cada cambio llama a alCambiar(). */
export function controles(st, alCambiar) {
  const poner = (k) => (v) => { st[k] = v; alCambiar(); };
  return {
    sl: (etq, k, min, max, u, ic) => deslizador({ etiqueta: etq, min, max, paso: 1, valor: st[k], unidad: u, icono: ic, onInput: poner(k) }).el,
    seg: (etq, k, ops, chico = true) => h('div.control', h('div.control-cab', h('label', etq)),
      segmentado(ops.map(([valor, texto]) => ({ valor, texto })), st[k], poner(k), { etiqueta: etq, pequeno: chico })),
    sw: (etq, k, desc) => interruptor(etq, st[k], poner(k), desc),
    grupo: (etq, ic, ...hijos) => h('div.control', h('div.control-cab', h('label', icono(ic, { tam: 16 }), etq)), h('div.colon-sintomas', ...hijos)),
  };
}

/** Bloque completo. evaluar() devuelve { categoria, valor, cuando, estudio, motivos }. */
export function bloque({ clase, etiqueta, titulo, bajada, cats, medidor, evaluar, izquierda, aviso }) {
  estilos();
  const corto = (v) => (cats.find((c) => v < c.hasta) || cats[cats.length - 1]).corto;
  const gauge = G.medidor({ min: 0, max: 100, unidad: 'orientación', etiqueta: medidor, formato: corto, bandas: cats.map((c) => ({ desde: c.desde, hasta: c.hasta, color: c.color, nombre: c.nombre })), marcas: [] });
  const estudio = h('strong.colon-kpi-txt');
  const cuando = h('strong.colon-kpi-txt');
  const motivos = h('ul.colon-motivos');
  const mini = h('button.colon-mini', { type: 'button', onclick: () => resultado.scrollIntoView({ behavior: 'smooth', block: 'start' }) });

  const resultado = h('div.probalo-resultado.colon-resultado',
    h('div.probalo-gauge', gauge.el),
    h('div.probalo-kpis', { 'aria-live': 'polite' },
      h('div.kpi-vidrio', { style: { '--c1': '#0ea5e9', '--c2': '#6366f1' } }, h('small', 'Qué estudio'), estudio),
      h('div.kpi-vidrio', { style: { '--c1': '#ec4899', '--c2': '#f97316' } }, h('small', 'Cuándo'), cuando)),
    motivos,
    h('p.colon-aviso', icono('info', { tam: 15 }), h('span', aviso)));

  const recalcular = () => {
    const r = evaluar();
    gauge.set(r.valor, r.categoria.nombre);
    estudio.textContent = r.estudio;
    cuando.textContent = r.cuando;
    motivos.replaceChildren(...r.motivos.map((m) => h('li', m)));
    mini.style.setProperty('--cat', r.categoria.color);
    mini.replaceChildren(h('span.colon-mini-punto'), h('span.colon-mini-txt', h('strong', r.categoria.nombre), h('small', r.cuando)), h('span.colon-mini-ver', 'Ver'));
  };
  queueMicrotask(recalcular);

  const el = h(`section.probalo.colon-probalo${clase ? `.${clase}` : ''}`, { 'data-revelar': '' },
    h('div.seccion-titulo', h('span.portada-etiqueta', icono('endoscopio', { tam: 14 }), etiqueta), h('h2', titulo), h('p', bajada)),
    h('div.probalo-grid', h('div.colon-izq', h('div.probalo-controles', ...izquierda), mini), resultado));
  return { el, recalcular };
}
