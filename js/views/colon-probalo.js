/* ============================================================
   Portada · «¿Te corresponde una colonoscopia?»
   Controles a la izquierda, medidor con aguja a la derecha. Nada se guarda.
   El motor está en engine/colon.js; las piezas comunes, en probalo-base.js.
   ============================================================ */

import { h } from '../core/dom.js';
import { CATS_COLON, evaluarColon } from '../engine/colon.js';
import { controles, bloque } from './probalo-base.js';

export function probaloColon() {
  const st = { sexo: 'F', edad: 50, previa: false, aniosPrevia: 5, resultado: 'normal', indicado: false, intervaloIndicado: 5, perdidaPeso: false, cambioHabito: false, sangreMoco: false, anemia: false, fit: 'no', condicion: 'ninguna', familiar: 'ninguno', familiares1: 1, edadFamiliar: 65 };
  let b = null;
  const { sl, seg, sw, grupo } = controles(st, () => { mostrar(); b.recalcular(); });

  // Preguntas que aparecen según la respuesta anterior
  const indicadoSl = sl('Me indicaron repetirla a los', 'intervaloIndicado', 1, 10, 'años', 'calendario');
  const previaExtra = h('div.colon-sub',
    sl('¿Cuántos años pasaron?', 'aniosPrevia', 0, 20, 'años', 'reloj'),
    seg('¿Qué mostró?', 'resultado', [['normal', 'Normal'], ['polipos', 'Pólipos'], ['mala', 'Mala limpieza o incompleta'], ['nose', 'No sé']]),
    seg('¿El médico te dijo cuándo repetirla?', 'indicado', [[false, 'No / no recuerdo'], [true, 'Sí']]),
    indicadoSl);
  const familiarExtra = h('div.colon-sub',
    seg('¿Cuántos familiares de 1.er grado?', 'familiares1', [[1, 'Uno'], [2, 'Dos o más']]),
    sl('Edad al diagnóstico (del más joven)', 'edadFamiliar', 20, 90, 'años', 'usuario'));
  const mostrar = () => { previaExtra.hidden = !st.previa; indicadoSl.hidden = !st.indicado; familiarExtra.hidden = st.familiar !== '1'; };
  mostrar();

  b = bloque({
    etiqueta: 'Colon y recto',
    titulo: 'Mové los controles y mirá si te corresponde una colonoscopia',
    bajada: 'Según las últimas guías (USPSTF, USMSTF, ACG, ESGE, AGA). Sin registrarte y sin guardar nada.',
    cats: CATS_COLON, medidor: 'Necesidad de colonoscopia',
    evaluar: () => evaluarColon({ ...st, intervaloIndicado: st.previa && st.indicado ? st.intervaloIndicado : null }),
    izquierda: [
      seg('Sexo biológico', 'sexo', [['F', 'Mujer'], ['M', 'Varón']], false),
      sl('Edad', 'edad', 18, 90, 'años', 'calendario'),
      grupo('En el último tiempo…', 'alerta',
        sw('Sangre o moco en la materia fecal', 'sangreMoco'),
        sw('Cambios en el hábito intestinal', 'cambioHabito', 'Cambió la forma en que vas de cuerpo normalmente'),
        sw('Pérdida de peso sin buscarla', 'perdidaPeso'),
        sw('Anemia por falta de hierro', 'anemia')),
      seg('¿Te hiciste una colonoscopia antes?', 'previa', [[false, 'No'], [true, 'Sí']]),
      previaExtra,
      seg('Test de sangre oculta en heces', 'fit', [['no', 'No me lo hice'], ['neg', 'Negativo (<1 año)'], ['negViejo', 'Negativo (>1 año)'], ['pos', 'Positivo']]),
      seg('¿Tenés o tuviste alguna de estas?', 'condicion', [['ninguna', 'Ninguna'], ['eii', 'Colitis ulcerosa o Crohn'], ['sindrome', 'Lynch o poliposis'], ['ccr', 'Cáncer de colon o recto']]),
      seg('Familiares con cáncer colorrectal o pólipo avanzado', 'familiar', [['ninguno', 'Ninguno'], ['1', '1.er grado'], ['2', '2.º grado'], ['3', '3.er grado']]),
      h('p.colon-ayuda', '1.er grado: padres, hermanos, hijos. 2.º: abuelos, tíos, nietos. 3.º: bisabuelos, primos.'),
      familiarExtra],
    aviso: 'Es una orientación aproximada, no un diagnóstico: la decisión la toma tu médico en la consulta presencial, según tus antecedentes, medicación y hábitos. Si tenés síntomas, consultá aunque el resultado diga otra cosa.',
  });
  return b.el;
}
