/* ============================================================
   Lectura informativa con IA — PDF con diseño propio (29-11-2026)
   Pedido de Claudio: «el PDF sale roto, mal encuadrado y muy básico».
   Antes se imprimía la pantalla; ahora se arma un documento aparte,
   pensado para hojas A4:
   - Tapa a página completa: título, estudio, nivel según las guías,
     contenido y el aviso «NO reemplaza».
   - Hojas interiores con encabezado numerado por sección, tarjetas que
     no se cortan entre hojas, hallazgos con sus cuatro miradas, mapa,
     línea de seguimiento, alarma, hoja de consulta para completar a
     mano, glosario a dos columnas y bibliografía con enlaces.
   - Pie en cada hoja con el aviso y el número de página.
   Se arma solo en el teléfono o la computadora del paciente: no se
   manda a ningún lado.
   ============================================================ */

import { h } from '../core/dom.js';
import { fecha, fechaHora } from '../core/ui.js';

const NIVEL = ['calma', 'control', 'pronto'];

/** [1, 2] → «[1, 2]» chiquito al final de una frase. */
const cita = (ref) => (ref || []).length ? h('sup.liap-cita', `[${ref.join(', ')}]`) : null;

function encabezado(num, titulo, sub) {
  return h('header.liap-cab', h('span.liap-num', num), h('div', h('h2', titulo), sub ? h('p', sub) : null));
}

/**
 * Documento para imprimir o guardar en PDF.
 * opciones: { tonos, organos, dibujo, aviso, elegidas: [índices de preguntas], propias: texto, soloHoja }
 */
export function documentoPDF(l, { tonos, organos, dibujo, aviso, elegidas = [], propias = '', soloHoja = false }) {
  const tono = tonos[l.semaforo?.nivel] || tonos.control;
  const k = Math.max(0, NIVEL.indexOf(l.semaforo?.nivel || 'control'));
  const estudioTxt = `${l.estudio?.tipo || 'Endoscopía digestiva'} · estudio del ${fecha(l.estudio?.fecha)}`;
  const raiz = h('div.liap', { style: { '--tono': tono.color } });

  /* ---------- Hoja de consulta (sirve sola o dentro del documento) ---------- */
  const marcadas = new Set(elegidas);
  const hojaConsulta = (num) => h('section.liap-sec.liap-sec--hoja',
    encabezado(num, 'Mi hoja de consulta', 'Para llevar a tu médico o a una segunda opinión. Marcá, anotá y llevá también tu informe original.'),
    h('ol.liap-check', ...(l.preguntas || []).map((p, i) => h(`li${marcadas.has(i) ? '.liap-check--si' : ''}`,
      h('span.liap-tilde', { 'aria-hidden': 'true' }, marcadas.has(i) ? '✓' : ''),
      h('div', h('p', p), ...Array.from({ length: soloHoja ? 1 : 2 }, () => h('i.liap-renglon')))))),
    h('div.liap-propias',
      h('strong', 'Mis otras dudas'),
      propias ? h('p', propias) : null,
      ...Array.from({ length: (propias ? 1 : 3) - (soloHoja ? 1 : 0) }, () => h('i.liap-renglon'))),
    h('p.liap-nota', 'Tenés derecho a recibir tu información por escrito para consultar a otro médico (Ley 26.529, art. 2 inc. g).'));

  if (soloHoja) {
    raiz.classList.add('liap--hoja');
    raiz.append(
      h('div.liap-hoja-cab',
        h('span.liap-marca', 'METRIA · Lectura informativa con IA'),
        h('strong', estudioTxt),
        h('span.liap-nivel-chip', h('i'), tono.nombre)),
      hojaConsulta('✎'),
      h('p.liap-aviso-final', aviso));
    return raiz;
  }

  /* ---------- Tapa ---------- */
  const secciones = [
    ['01', 'En 30 segundos'], ['02', 'Mapa y hallazgos'], ['03', 'Tus dudas, respondidas'], ['04', 'Seguimiento'],
    ['05', 'Opciones y hábitos'], ['06', 'Señales de alarma'], ['07', 'Mi hoja de consulta'], ['08', 'Glosario'], ['09', 'Bibliografía'],
  ];
  const tapa = h('section.liap-tapa',
    h('i.liap-luz.liap-luz--1'), h('i.liap-luz.liap-luz--2'), h('i.liap-luz.liap-luz--3'),
    h('div.liap-tapa-top', h('span.liap-marca.liap-marca--clara', '✦ METRIA · Lectura informativa con IA'), h('span.liap-tapa-fecha', `Lectura del ${fecha(new Date(l.generada || Date.now()).toISOString().slice(0, 10))}`)),
    h('div.liap-tapa-cuerpo',
      h('p.liap-tapa-pre', l.estudio?.tipo || 'Endoscopía digestiva'),
      h('h1', 'Tu estudio,', h('br'), h('em', 'explicado.')),
      h('p.liap-tapa-sub', `Estudio del ${fecha(l.estudio?.fecha)} · en palabras simples, con lo que dicen las guías médicas internacionales.`)),
    h('div.liap-nivel',
      h('div.liap-nivel-izq',
        h('small', 'Tu nivel según las guías'),
        h('strong', tono.nombre),
        h('div.liap-riel', ...NIVEL.map((n, i) => h(`span${i === k ? '.liap-riel--si' : ''}`, { style: { '--c': tonos[n].color } }, h('b'), tonos[n].nombre)))),
      h('div.liap-nivel-der', h('strong', l.semaforo?.titulo || tono.nombre), h('p', l.semaforo?.texto || tono.texto))),
    l.resumen?.[0] ? h('blockquote.liap-frase', h('small', 'Lo primero que tenés que saber'), h('p', l.resumen[0])) : null,
    h('div.liap-indice', h('small', 'Contenido'), h('ol', ...secciones.map(([n, t]) => h('li', h('b', n), t)))),
    h('div.liap-tapa-no', h('strong', 'NO reemplaza el diagnóstico ni el tratamiento de tu médico.'), h('span', ' Es información para entender tu estudio y preparar tus preguntas.')));

  /* ---------- 01 Resumen ---------- */
  const s1 = h('section.liap-sec',
    encabezado('01', 'Tu estudio en 30 segundos', 'Lo esencial de tu informe, en palabras simples.'),
    h('ol.liap-resumen', ...(l.resumen || []).map((t, i) => h('li', h('span', String(i + 1)), h('p', t)))),
    l.noMenciona?.length ? h('div.liap-caja.liap-caja--ambar',
      h('strong', 'Tu informe no menciona'),
      h('ul', ...l.noMenciona.map((t) => h('li', t))),
      h('small', 'No significa que esté mal: solo que no figura. Es una buena pregunta para tu médico.')) : null);

  /* ---------- 02 Mapa y hallazgos ---------- */
  const mapa = dibujo(l.estudio?.region, l.hallazgos || [], () => {});
  const s2 = h('section.liap-sec',
    encabezado('02', 'Mapa y hallazgos', 'Dónde está cada hallazgo y qué significa, desde cuatro miradas.'),
    h('div.liap-mapa',
      h('div.liap-mapa-dib', mapa),
      h('ol.liap-mapa-lista', ...(l.hallazgos || []).map((hz, i) => h('li', { style: { '--c': (tonos[hz.tono] || tono).color } },
        h('span', String(i + 1)), h('div', h('small', organos[hz.organo] || hz.organo || ''), h('strong', hz.nombre), h('p', hz.simple)))))),
    ...(l.hallazgos || []).map((hz, i) => h('article.liap-hz', { style: { '--c': (tonos[hz.tono] || tono).color } },
      h('header', h('span.liap-hz-n', String(i + 1)), h('div', h('small', `${organos[hz.organo] || ''}${hz.zona ? ` · ${hz.zona}` : ''}`), h('h3', hz.nombre)), h('span.liap-hz-tono', (tonos[hz.tono] || tono).nombre)),
      h('div.liap-hz-grid',
        h('div', h('b', 'En simple'), h('p', hz.simple)),
        h('div', h('b', 'Qué es'), h('p', hz.queEs)),
        h('div.liap-hz-guias', h('b', 'Qué dicen las guías'), h('ul', ...(hz.guias || []).map((g) => h('li', g.texto, ' ', cita(g.ref))))),
        hz.frecuencia ? h('div.liap-hz-ancho', h('b', '¿Es frecuente?'), h('p', hz.frecuencia)) : null))));

  /* ---------- 03 Dudas ---------- */
  const s3 = h('section.liap-sec',
    encabezado('03', 'Tus dudas, respondidas', 'Las preguntas que suele hacerse un paciente, con lo que dicen las guías.'),
    h('div.liap-dudas', ...(l.consignas || []).map((c) => h('article.liap-duda', h('strong', c.pregunta), h('p', c.respuesta, ' ', cita(c.ref))))));

  /* ---------- 04 Seguimiento ---------- */
  const s4 = h('section.liap-sec',
    encabezado('04', 'Seguimiento que describen las guías', 'Cuándo controlarte. El intervalo definitivo lo indica un médico.'),
    h('ol.liap-linea', ...(l.seguimiento || []).map((s) => h(`li${s.destacado ? '.liap-linea--dest' : ''}`, h('span', s.cuando), h('p', s.que, ' ', cita(s.ref))))));

  /* ---------- 05 Opciones y hábitos ---------- */
  const s5 = h('section.liap-sec',
    encabezado('05', 'Opciones que se suelen conversar', 'No son indicaciones: son temas para hablar con un médico.'),
    h('div.liap-grid2', ...(l.opciones || []).map((o) => h('article.liap-tarjeta', h('strong', o.titulo), h('p', o.texto, ' ', cita(o.ref))))),
    l.habitos?.length ? h('div.liap-habitos', h('h3', 'Lo que podés hacer vos'),
      h('div.liap-grid2', ...l.habitos.map((x) => h('article.liap-tarjeta.liap-tarjeta--verde', h('strong', x.titulo), h('p', x.texto, ' ', cita(x.ref)))))) : null);

  /* ---------- 06 Alarma ---------- */
  const s6 = h('section.liap-sec',
    encabezado('06', 'Señales para ir a una guardia', 'Si aparece alguna, no esperes al control.'),
    h('div.liap-alarma',
      h('ul', ...(l.alarma || []).map((t) => h('li', t))),
      h('div.liap-107', h('small', 'Emergencias'), h('strong', '107'))));

  /* ---------- 07 Hoja de consulta ---------- */
  const s7 = hojaConsulta('07');

  /* ---------- 08 Glosario ---------- */
  const s8 = h('section.liap-sec',
    encabezado('08', 'Glosario', 'Las palabras difíciles de tu informe.'),
    h('dl.liap-glosario', ...(l.glosario || []).map((g) => h('div', h('dt', g.t), h('dd', g.d)))));

  /* ---------- 09 Bibliografía, límites y legal ---------- */
  const s9 = h('section.liap-sec',
    encabezado('09', 'Bibliografía', 'Las guías y fuentes en las que se basa esta lectura. Los números [1] del texto llevan acá.'),
    h('ol.liap-bib', ...(l.bibliografia || []).map((b) => h('li',
      h('span.liap-bib-n', String(b.n)),
      h('div', h('span.liap-bib-soc', b.sociedad), h('strong', b.titulo),
        h('small', `${b.autores} ${b.fuente}${b.anio && !String(b.fuente).includes(b.anio) ? ` · ${b.anio}` : ''}`),
        b.url ? h('a', { href: b.url }, b.url.length > 90 ? `${b.url.slice(0, 87)}…` : b.url) : null)))),
    h('div.liap-final',
      l.limites?.length ? h('div.liap-caja', h('strong', 'Qué no pudo ver la IA'), h('ul', ...l.limites.map((t) => h('li', t)))) : null,
      h('div.liap-caja.liap-caja--legal',
        h('strong', 'Importante'),
        h('p', aviso),
        h('p', 'Esta lectura fue pedida por el paciente, por decisión propia. El médico que realizó el estudio no la solicitó, no la elaboró, no la revisó y no la avala; no forma parte del informe ni de la historia clínica y no modifica lo que él informó o indicó.'),
        h('p', 'Datos: sin nombre, DNI ni fecha de nacimiento; procesados por Anthropic PBC (EE. UU.) con consentimiento expreso del paciente (Ley 25.326).'),
        h('p.liap-meta', `Generada: ${fechaHora(l.generada)} · ${l.modelo || 'IA'} · versión ${l.version || '—'} · consentimiento ${l.consentimiento?.version || '—'}`))));

  raiz.append(tapa, h('div.liap-interior', s1, s2, s3, s4, s5, s6, s7, s8, s9));
  return raiz;
}
