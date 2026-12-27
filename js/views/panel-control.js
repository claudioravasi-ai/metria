/* ============================================================
   Dónde aparece el panel de próximo control (js/panel.js): en la portada, a lo ancho de toda la pantalla,
   y a pantalla completa desde «Seguimiento». Es el mismo panel en los dos lugares.
   No recibe datos del paciente y no guarda nada.
   ============================================================ */

import { h } from '../core/dom.js';
import { crearPanel } from '../panel.js';

let abierto = null;

/* Aviso. La conformidad va arriba del panel, al lado de la fecha (js/panel.js): modelo, a revisar por un abogado matriculado. */
const nota = () => h('div.portada-panel-nota', { role: 'note' }, h('span.nota-icono', { 'aria-hidden': 'true' }, '!'),
  h('p', h('strong', 'Es una orientación, no un diagnóstico: decide tu médico en la consulta.'), ' Si tenés síntomas, consultá aunque el resultado diga otra cosa. Lo que marcás en el panel no se guarda.'));

export function abrirPanel() {
  if (abierto) return;
  const antes = document.activeElement;
  // «Atrás» del teléfono cierra el panel y no saca de la pantalla en la que se estaba
  const cerrar = () => { if (history.state?.panel) history.back(); else quitar(); };
  const p = crearPanel({ cerrar });
  const capa = h('div', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Panel de próximo control', style: { position: 'fixed', inset: '0', zIndex: '80', overflow: 'auto', background: 'var(--fondo, #c3cec3)' } }, p.el, nota());
  const tecla = (e) => { if (e.key === 'Escape') cerrar(); };
  function quitar() {
    if (!abierto) return;
    abierto = null;
    window.removeEventListener('popstate', quitar); window.removeEventListener('hashchange', quitar); window.removeEventListener('keydown', tecla);
    capa.remove(); document.documentElement.style.overflow = '';
    antes?.focus?.();
  }
  abierto = capa;
  history.pushState({ panel: 1 }, '');
  window.addEventListener('popstate', quitar); window.addEventListener('hashchange', quitar); window.addEventListener('keydown', tecla);
  document.documentElement.style.overflow = 'hidden';
  document.body.append(capa);
  setTimeout(p.enfocar, 300);
}

/** Portada: el panel entero, de borde a borde. */
export const bloquePanel = () => h('section.portada-panel', { 'aria-label': 'Panel de próximo control: VEDA y colonoscopia' },
  h('div.seccion-titulo', h('h2', '¿Cuándo te toca la próxima VEDA o colonoscopia?'),
    h('p', 'Primero contestá si tenés síntomas; después, tus antecedentes y lo que mostró el estudio. Según las guías, sin registrarte y sin guardar nada.')),
  crearPanel().el,
  nota());
