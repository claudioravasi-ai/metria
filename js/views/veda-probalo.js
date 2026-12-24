/* ============================================================
   Portada · «¿Te corresponde una endoscopia alta?»
   Mismo formato que el bloque de colon. Nada se guarda.
   El motor está en engine/veda.js; las piezas comunes, en probalo-base.js.
   ============================================================ */

import { h } from '../core/dom.js';
import { CATS_VEDA, evaluarVeda } from '../engine/veda.js';
import { controles, bloque } from './probalo-base.js';

export function probaloVeda() {
  const st = { sexo: 'F', edad: 50, sangreAlta: false, tragar: false, vomitos: false, perdidaPeso: false, anemia: false, dolor: false, reflujo: 'no', tabaco: false, obesidad: false, europea: false, familiarEsofago: false, familiarGastrico: false, condicion: 'ninguna', betabloqueante: false, baveno: 'nose', previa: false, aniosPrevia: 2, hallazgo: 'normal', indicado: false, intervaloIndicado: 3 };
  let b = null;
  const { sl, seg, sw, grupo } = controles(st, () => { mostrar(); b.recalcular(); });

  // Preguntas que aparecen según la respuesta anterior
  const reflujoExtra = h('div.colon-sub', grupo('¿Cuáles de estas tenés?', 'usuario',
    sw('Fumo o fumé', 'tabaco'),
    sw('Obesidad', 'obesidad', 'Índice de masa corporal de 30 o más'),
    sw('Ascendencia europea', 'europea', 'La guía lo cuenta porque el Barrett es más frecuente'),
    sw('Familiar directo con Barrett o cáncer de esófago', 'familiarEsofago', 'Padres, hermanos o hijos')));
  const bavenoSeg = seg('¿Elastografía menor a 20 kPa y más de 150.000 plaquetas?', 'baveno', [['si', 'Sí, las dos'], ['no', 'No'], ['nose', 'No sé']]);
  const cirrosisExtra = h('div.colon-sub',
    seg('¿Tomás carvedilol, propranolol o nadolol?', 'betabloqueante', [[false, 'No'], [true, 'Sí']]),
    bavenoSeg);
  const indicadoSl = sl('Me indicaron repetirla a los', 'intervaloIndicado', 1, 10, 'años', 'calendario');
  const previaExtra = h('div.colon-sub',
    sl('¿Cuántos años pasaron?', 'aniosPrevia', 0, 20, 'años', 'reloj'),
    seg('¿Qué mostró?', 'hallazgo', [['normal', 'Normal o gastritis leve'], ['barrett', 'Esófago de Barrett'], ['atrofia', 'Atrofia o metaplasia'], ['ulcera', 'Úlcera de estómago sin control'], ['esofagitis', 'Esofagitis C o D sin control'], ['varices', 'Várices'], ['nose', 'No sé']]),
    seg('¿El médico te dijo cuándo repetirla?', 'indicado', [[false, 'No / no recuerdo'], [true, 'Sí']]),
    indicadoSl);
  const mostrar = () => {
    reflujoExtra.hidden = st.reflujo !== 'largo';
    cirrosisExtra.hidden = st.condicion !== 'cirrosis';
    bavenoSeg.hidden = st.betabloqueante || st.previa;
    previaExtra.hidden = !st.previa;
    indicadoSl.hidden = !st.indicado;
  };
  mostrar();

  b = bloque({
    clase: 'veda-probalo',
    etiqueta: 'Esófago, estómago y duodeno',
    titulo: 'Mové los controles y mirá si te corresponde una endoscopia alta',
    bajada: 'También se llama VEDA. Según las últimas guías (ACG, ESGE, MAPS III, AGA, Baveno). Sin registrarte y sin guardar nada.',
    cats: CATS_VEDA, medidor: 'Necesidad de endoscopia alta',
    evaluar: () => evaluarVeda({ ...st, intervaloIndicado: st.previa && st.indicado ? st.intervaloIndicado : null }),
    izquierda: [
      seg('Sexo biológico', 'sexo', [['F', 'Mujer'], ['M', 'Varón']], false),
      sl('Edad', 'edad', 18, 90, 'años', 'calendario'),
      grupo('En el último tiempo…', 'alerta',
        sw('Vómitos con sangre o materia fecal negra', 'sangreAlta', 'Negra y pegajosa, como alquitrán'),
        sw('Dificultad para tragar', 'tragar', 'La comida se frena o duele al pasar'),
        sw('Vómitos que se repiten', 'vomitos'),
        sw('Pérdida de peso sin buscarla', 'perdidaPeso'),
        sw('Anemia por falta de hierro', 'anemia'),
        sw('Dolor o ardor de estómago que no se va', 'dolor')),
      seg('Acidez o reflujo todas las semanas', 'reflujo', [['no', 'No'], ['corto', 'Hace menos de 5 años'], ['largo', 'Hace 5 años o más']]),
      reflujoExtra,
      seg('¿Te hiciste una endoscopia alta antes?', 'previa', [[false, 'No'], [true, 'Sí']]),
      previaExtra,
      seg('¿Tenés alguna de estas?', 'condicion', [['ninguna', 'Ninguna'], ['cirrosis', 'Cirrosis'], ['lynch', 'Síndrome de Lynch'], ['paf', 'Poliposis familiar'], ['cdh1', 'Mutación CDH1']]),
      cirrosisExtra,
      grupo('En tu familia', 'usuarios', sw('Cáncer de estómago en un familiar directo', 'familiarGastrico', 'Padres, hermanos o hijos'))],
    aviso: 'Es una orientación aproximada, no un diagnóstico: la decisión la toma tu médico en la consulta presencial, según tus antecedentes, medicación y hábitos. Si tenés síntomas, consultá aunque el resultado diga otra cosa.',
  });
  return b.el;
}
