/* ============================================================
   ¿Me corresponde una endoscopia alta (VEDA)?  (orientación para la portada)
   Función pura, hermana de engine/colon.js. Junta todas las indicaciones que
   aplican a la persona y manda la que pide el estudio más pronto («si coinciden
   dos indicaciones, rige el plazo más corto», protocolo HRU 24-12-2026).

   De dónde sale cada regla:
   - Barrett: ACG 2022. Reflujo semanal de 5 años o más + 3 o más de 6 factores
     → UNA endoscopia; si es normal y sin esofagitis no se repite.
     Seguimiento: 5 años (1 a <3 cm) o 3 años (3 a <10 cm) (ACG 2022, ESGE 2023).
   - Cirrosis: Baveno VI (rigidez <20 kPa y plaquetas >150.000 → se difiere) y
     AASLD (con betabloqueante no selectivo no hace falta la de tamizaje).
     Sin várices, 2 a 3 años; várices pequeñas, 1 a 2 años.
   - Lynch: NCCN 2025, desde los 30–40 años, cada 2–4 (PMS2 queda afuera).
   - Poliposis adenomatosa familiar: ESGE 2019, desde los 25, según Spigelman.
   - CDH1: centro de referencia (criterio HRU).
   - Atrofia o metaplasia extensa: MAPS III 2025 y ACG 2025, cada 3 años; cada 2 con
     familiar de 1.er grado con cáncer gástrico. Desde los 80, no de rutina.
   - Úlcera gástrica: control a las 8 semanas. Esofagitis C o D: 8 a 12 semanas.
   No están en el protocolo HRU y se sumaron porque son motivos frecuentes:
   - Dolor o ardor persistente de estómago: ACG/CAG 2017, VEDA desde los 60;
     antes, test de Helicobacter sin endoscopia.
   - Familiar de 1.er grado con cáncer de estómago: AGA 2025, considerar.
   No reemplaza la consulta: es una orientación.
   ============================================================ */

export const CATS_VEDA = [
  { id: 'no', nombre: 'No te corresponde por ahora', corto: 'No aún', desde: 0, hasta: 25, color: '#22c55e' },
  { id: 'consulta', nombre: 'Conversalo con tu médico', corto: 'Consultar', desde: 25, hasta: 50, color: '#06b6d4' },
  { id: 'programada', nombre: 'Endoscopia alta programada', corto: 'Programar', desde: 50, hasta: 75, color: '#f97316' },
  { id: 'rapida', nombre: 'Consulta rápida: endoscopia diagnóstica', corto: 'Rápida', desde: 75, hasta: 100, color: '#ef4444' },
];

const cat = (id) => CATS_VEDA.find((c) => c.id === id);
const enBanda = (id, f) => { const c = cat(id); return c.desde + (c.hasta - c.desde) * Math.min(0.92, Math.max(0.08, f)); };
const anios = (n) => `${n} ${n === 1 ? 'año' : 'años'}`;
const hace = (n) => (n ? `hace ${anios(n)}` : 'hace menos de un año');
const lista = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}` : l[0]);

/** Factores de riesgo de Barrett (ACG 2022). Hacen falta 3 o más, además del reflujo crónico. */
export function factoresBarrett(p) {
  return [p.sexo === 'M' && 'ser varón', p.edad > 50 && 'tener más de 50 años', p.europea && 'ascendencia europea', p.tabaco && 'fumar o haber fumado', p.obesidad && 'obesidad', p.familiarEsofago && 'un familiar directo con Barrett o cáncer de esófago'].filter(Boolean);
}

/**
 * @param {object} p
 *  sexo 'F'|'M', edad,
 *  sangreAlta, tragar, vomitos, perdidaPeso, anemia: bool (alarma), dolor: bool,
 *  reflujo: 'no' | 'corto' (<5 años) | 'largo' (semanal, 5 años o más),
 *  tabaco, obesidad, europea, familiarEsofago, familiarGastrico: bool,
 *  condicion: 'ninguna' | 'cirrosis' | 'lynch' | 'paf' | 'cdh1',
 *  betabloqueante: bool, baveno: 'si' | 'no' | 'nose',
 *  previa: bool, aniosPrevia, intervaloIndicado: number|null,
 *  hallazgo: 'normal' | 'barrett' | 'atrofia' | 'ulcera' | 'esofagitis' | 'varices' | 'nose'
 */
export function evaluarVeda(p) {
  const { edad } = p;

  // 1) Síntomas de alarma: se estudian ya, sin mirar plazos
  const alarma = [p.sangreAlta && 'vómitos con sangre o materia fecal negra', p.tragar && 'dificultad para tragar', p.vomitos && 'vómitos que se repiten', p.perdidaPeso && 'pérdida de peso no buscada', p.anemia && 'anemia por falta de hierro'].filter(Boolean);
  if (alarma.length) {
    const m = [];
    if (p.sangreAlta) m.push('Vomitar sangre o hacer materia fecal negra como alquitrán puede ser un sangrado: andá a una guardia ahora, no esperes un turno.');
    m.push(`Tenés ${lista(alarma)}: ${alarma.length > 1 ? 'son síntomas' : 'es un síntoma'} de alarma y se estudia${alarma.length > 1 ? 'n' : ''} a cualquier edad, sin esperar los plazos de control.`);
    if (p.tragar) m.push('Si se te trabó comida y no podés tragar ni la saliva, también es para la guardia.');
    if (p.anemia) m.push(p.sexo === 'F' && edad < 50
      ? 'Por la anemia, tu médico va a ver primero si se explica por la menstruación; si no, se suelen estudiar el estómago y el colon.'
      : 'Con anemia por falta de hierro se suelen estudiar el estómago y también el colon (AGA 2020, BSG 2021).');
    const peso = p.sangreAlta ? 5 : alarma.length + (p.tragar ? 1 : 0) + (edad >= 55 ? 0.5 : 0);
    return armar('rapida', peso / 5, p.sangreAlta ? 'Andá a la guardia ahora' : 'Consultá con tu médico en los próximos días', 'Endoscopia alta diagnóstica', m);
  }

  // 2) Todas las indicaciones que aplican; gana la que pide el estudio más pronto
  const c = [];
  const sumar = (id, f, cuando, estudio, ...m) => c.push(armar(id, f, cuando, estudio, m.filter(Boolean)));
  const NINGUNO = 'Ninguno por ahora';
  const informe = 'Llevá el informe a la consulta: el plazo exacto depende de lo que dice y de las biopsias.';
  const mayor = edad > 75 ? 'Pasados los 75, los controles se deciden con tu médico según tu estado de salud.' : null;
  const previa = !!p.previa, pasaron = p.aniosPrevia || 0;
  const hallazgo = previa ? (p.hallazgo || 'nose') : null;
  const indicado = previa && p.intervaloIndicado;

  // Dolor o ardor de estómago que no se va
  if (p.dolor) {
    if (edad >= 60 && !previa) sumar('programada', 0.55, 'Programala con tu médico', 'Endoscopia alta', 'Tenés molestias de estómago que no se van y 60 años o más: a esa edad se aconseja mirar con una endoscopia (ACG 2017).');
    else if (previa) sumar('consulta', 0.7, 'Consultá por la molestia', 'Lo define tu médico', 'Tenés molestias de estómago que no se van y ya te hiciste una endoscopia: tu médico ve si hace falta repetirla o cambiar el tratamiento.');
    else sumar('consulta', 0.6, 'Consultá por la molestia', 'Test de Helicobacter pylori', 'Con menos de 60 años y sin síntomas de alarma se empieza por buscar la bacteria Helicobacter pylori, con un test de aire o de materia fecal, sin endoscopia (ACG 2017).');
  }

  if (p.condicion === 'cdh1') {
    sumar('programada', 0.9, 'Pedí la consulta ahora', 'Seguimiento en centro especializado', 'La mutación CDH1 aumenta mucho el riesgo de cáncer de estómago: el seguimiento lo hace un centro de referencia, junto con genética.');
  } else if (indicado) {
    // El plazo que puso su médico manda sobre los plazos generales
    const resta = p.intervaloIndicado - pasaron;
    if (resta > 0) sumar('no', 0.6 - Math.min(0.5, resta / 20), `Próxima en ${anios(resta)}`, NINGUNO, `Te hiciste la última ${hace(pasaron)} y tu médico te indicó repetirla a los ${anios(p.intervaloIndicado)}: estás al día.`, 'Si aparecen síntomas nuevos, consultá antes.');
    else sumar('programada', 0.5 + Math.min(0.35, -resta / 10), 'Programala en los próximos meses', 'Endoscopia alta de control', `Te hiciste la última ${hace(pasaron)} y tu médico te indicó repetirla a los ${anios(p.intervaloIndicado)}: ya te corresponde.`, mayor);
  } else {
    controles(); condiciones(); reflujo();
  }

  if (p.familiarGastrico && hallazgo !== 'atrofia') sumar('consulta', 0.45, 'En tu próxima consulta', 'Test de Helicobacter pylori', 'Tenés un familiar directo con cáncer de estómago: conviene buscar y tratar el Helicobacter pylori, y hablar con tu médico si te hace falta una endoscopia (AGA 2025).');

  if (!c.length) {
    if (previa) return armar('no', 0.35, 'No hace falta repetirla', NINGUNO, ['Tu endoscopia fue normal o con cambios leves y no tenés síntomas ni factores de riesgo: no hace falta repetirla por control.', 'Si aparecen síntomas, consultá.']);
    return armar('no', 0.2, 'Solo si aparecen síntomas', NINGUNO, ['La endoscopia alta no se hace de rutina en personas sin síntomas ni factores de riesgo. En eso es distinta de la colonoscopia, que se aconseja a todos desde los 45 años.', 'Si tenés dificultad para tragar, sangrado, anemia o bajás de peso sin buscarlo, consultá pronto.']);
  }
  c.sort((a, b) => b.valor - a.valor);
  return { ...c[0], motivos: [...new Set(c.flatMap((x) => x.motivos))].slice(0, 5) };

  /* — Controles según lo que mostró la endoscopia anterior — */
  function controles() {
    if (hallazgo === 'ulcera') sumar('programada', 0.85, pasaron ? 'Ya pasó el plazo: pedí turno' : 'A las 8 semanas de la anterior', 'Endoscopia alta de control', 'Una úlcera de estómago se controla a las 8 semanas, con tratamiento, para confirmar que cicatrizó.', 'Tu médico puede decidir no repetirla si las biopsias fueron benignas, se encontró la causa y ya no tenés síntomas.');
    if (hallazgo === 'esofagitis') sumar('programada', 0.75, pasaron ? 'Ya pasó el plazo: pedí turno' : 'A las 8 a 12 semanas de la anterior', 'Endoscopia alta de control', 'La esofagitis grado C o D se controla a las 8 a 12 semanas, tomando el tratamiento, para confirmar que curó y descartar Barrett (ACG 2022).');
    if (hallazgo === 'barrett') {
      if (pasaron < 3) sumar('no', 0.7, 'A los 3 o 5 años de la anterior', NINGUNO, 'El esófago de Barrett sin displasia se controla a los 3 años si mide 3 cm o más, y a los 5 si mide menos (ACG 2022, ESGE 2023).', `Si tu informe dice «displasia», el control es mucho antes: consultá ya. ${informe}`);
      else sumar('programada', pasaron >= 5 ? 0.7 : 0.45, pasaron >= 5 ? 'Ya te toca: pedí turno' : 'Ya te puede tocar: consultá', 'Endoscopia alta de control', `Te hiciste la última ${hace(pasaron)}. El Barrett sin displasia se controla a los 3 años si mide 3 cm o más, y a los 5 si mide menos (ACG 2022, ESGE 2023).`, informe, mayor);
    }
    if (hallazgo === 'atrofia') {
      const plazo = p.familiarGastrico ? 2 : 3;
      const regla = `La atrofia o la metaplasia extensa se controla cada ${anios(plazo)}${p.familiarGastrico ? ' cuando hay un familiar directo con cáncer de estómago' : ''} (MAPS III 2025, ACG 2025). Si es leve y solo del antro, en general no necesita control.`;
      if (edad > 80) sumar('consulta', 0.4, 'Decisión individual con tu médico', 'Individualizar', 'Pasados los 80 años y sin síntomas, estos controles no se hacen de rutina (MAPS III 2025).');
      else if (pasaron < plazo) sumar('no', 0.7, `A los ${anios(plazo)} de la anterior, si es extensa`, NINGUNO, regla, informe);
      else sumar('programada', 0.5, 'Ya te toca, si es extensa', 'Endoscopia alta de control', `Te hiciste la última ${hace(pasaron)}. ${regla}`, informe, mayor);
      sumar('no', 0.1, '', '', 'Preguntá si ya te buscaron y trataron el Helicobacter pylori: es lo que más baja el riesgo.');
    }
    if (hallazgo === 'varices') {
      if (p.condicion === 'cirrosis' && p.betabloqueante) return; // lo explica condiciones()
      if (pasaron < 1) sumar('no', 0.8, 'Al año o a los 2 años de la anterior', NINGUNO, 'Las várices pequeñas se controlan cada 1 año si la enfermedad del hígado sigue activa, o cada 2 si está controlada. Si te las ligaron, los plazos son más cortos: seguí los de tu informe.');
      else sumar('programada', pasaron >= 2 ? 0.8 : 0.6, 'Consultá: ya te puede tocar', 'Endoscopia alta de control', `Te hiciste la última ${hace(pasaron)}. Las várices pequeñas se controlan cada 1 año si la enfermedad del hígado sigue activa, o cada 2 si está controlada.`);
    }
    if (hallazgo === 'nose') sumar('consulta', 0.2, 'Buscá el informe anterior', 'Depende del informe', `Te hiciste una endoscopia ${hace(pasaron)}, pero sin saber qué mostró no se puede decir si toca repetirla. ${informe}`);
  }

  /* — Enfermedades que piden endoscopia aunque no haya síntomas — */
  function condiciones() {
    if (p.condicion === 'cirrosis') {
      const descomp = 'Si tenés líquido en la panza, confusión o sangrado, consultá enseguida.';
      if (p.betabloqueante) sumar('no', 0.6, 'No hace falta para buscar várices', NINGUNO, 'Con cirrosis y tomando carvedilol, propranolol o nadolol, ya estás protegido del sangrado por várices: no hace falta la endoscopia para buscarlas (AASLD).', `No dejes el remedio por tu cuenta. ${descomp}`);
      else if (hallazgo === 'varices') { /* ya sumado en controles() */ }
      else if (previa) {
        if (pasaron < 2) sumar('no', 0.7, 'A los 2 o 3 años de la anterior', NINGUNO, 'Con cirrosis y sin várices, la endoscopia se repite a los 2 años si la enfermedad del hígado sigue activa, o a los 3 si está controlada.', descomp);
        else sumar('programada', pasaron >= 3 ? 0.65 : 0.45, pasaron >= 3 ? 'Ya te toca: pedí turno' : 'Ya te puede tocar: consultá', 'Endoscopia alta: buscar várices', `Te hiciste la última ${hace(pasaron)}. Con cirrosis y sin várices se repite a los 2 años si la enfermedad del hígado sigue activa, o a los 3 si está controlada.`, descomp);
      } else if (p.baveno === 'si') sumar('no', 0.6, 'Se puede esperar', 'Elastografía y plaquetas cada año', 'Con rigidez del hígado menor a 20 kPa y más de 150.000 plaquetas, el riesgo de várices importantes es muy bajo y la endoscopia se puede diferir (Baveno VI).', descomp);
      else if (p.baveno === 'no') sumar('programada', 0.65, 'Programala con tu médico', 'Endoscopia alta: buscar várices', 'Con cirrosis hay que saber si tenés várices en el esófago: se hace una endoscopia, salvo que tu médico te indique un betabloqueante.', descomp);
      else sumar('consulta', 0.85, 'Consultá con tu hepatólogo', 'Primero, elastografía y plaquetas', 'Con cirrosis, la elastografía y las plaquetas dicen si te hace falta la endoscopia para buscar várices: preguntá por esos dos estudios.', descomp);
    }
    if (p.condicion === 'lynch') {
      const pms2 = 'Si tu mutación es PMS2, en general no hace falta. En todos los casos conviene buscar Helicobacter pylori.';
      if (previa && pasaron < 2) sumar('no', 0.7, 'A los 2 a 4 años de la anterior', NINGUNO, 'Con síndrome de Lynch la endoscopia alta se repite cada 2 a 4 años (NCCN 2025).', pms2);
      else if (previa) sumar('programada', pasaron >= 4 ? 0.7 : 0.4, pasaron >= 4 ? 'Ya te toca: pedí turno' : 'Ya te puede tocar: consultá', 'Endoscopia alta cada 2 a 4 años', `Te hiciste la última ${hace(pasaron)}. Con síndrome de Lynch se repite cada 2 a 4 años (NCCN 2025).`, pms2, mayor);
      else if (edad < 30) sumar('no', 0.7, 'Empezás entre los 30 y los 40 años', NINGUNO, 'Con síndrome de Lynch la endoscopia alta empieza entre los 30 y los 40 años, y se repite cada 2 a 4 (NCCN 2025). La colonoscopia empieza antes.', pms2);
      else sumar('programada', edad >= 40 ? 0.65 : 0.4, 'Programala con tu médico', 'Endoscopia alta cada 2 a 4 años', 'Con síndrome de Lynch la endoscopia alta empieza entre los 30 y los 40 años, y se repite cada 2 a 4 (NCCN 2025).', pms2, mayor);
    }
    if (p.condicion === 'paf') {
      if (previa && pasaron < 5) sumar('consulta', 0.6, 'Mirá el plazo en tu informe', 'Endoscopia alta de control', 'Con poliposis adenomatosa familiar el control va de 6 meses a 5 años, según los pólipos del duodeno (ESGE 2019).', informe);
      else if (previa) sumar('programada', 0.75, 'Ya te toca: pedí turno', 'Endoscopia alta de control', `Te hiciste la última ${hace(pasaron)}. Con poliposis adenomatosa familiar el control nunca pasa de los 5 años (ESGE 2019).`, mayor);
      else if (edad < 25) sumar('no', 0.7, 'Empezás a los 25 años', NINGUNO, 'Con poliposis adenomatosa familiar la endoscopia alta empieza a los 25 años (ESGE 2019). La colonoscopia empieza en la adolescencia.');
      else sumar('programada', 0.75, 'Programala con tu médico', 'Endoscopia alta', 'Con poliposis adenomatosa familiar la endoscopia alta empieza a los 25 años y se repite según los pólipos del duodeno (ESGE 2019).', mayor);
    }
  }

  /* — Reflujo: búsqueda de Barrett — */
  function reflujo() {
    if (['barrett', 'esofagitis'].includes(hallazgo)) return;
    if (p.reflujo === 'corto') sumar('no', 0.8, 'Primero, tratamiento', NINGUNO, 'Tener reflujo hace menos de 5 años no pide una endoscopia de entrada: se empieza con tratamiento. Si no mejora en 8 semanas, consultá (ACG 2022).');
    if (p.reflujo !== 'largo') return;
    const f = factoresBarrett(p);
    const tenes = f.length ? `${f.length} de los 6 factores de riesgo (${lista(f)})` : 'ninguno de los 6 factores de riesgo';
    if (previa && hallazgo !== 'nose') sumar('no', 0.6, 'No hace falta repetirla', NINGUNO, 'El reflujo de años pide una sola endoscopia para buscar esófago de Barrett: si no lo mostró, no se repite (ACG 2022). Si el informe hablaba de esofagitis, preguntale a tu médico.');
    else if (f.length >= 3) sumar('programada', 0.35 + (f.length - 3) * 0.12, 'Programala con tu médico', 'Endoscopia alta, una sola vez', `Tenés reflujo desde hace 5 años o más y ${tenes}: corresponde una endoscopia para buscar esófago de Barrett (ACG 2022).`, 'Si sale normal y sin esofagitis, no hay que repetirla.', mayor);
    else sumar('consulta', 0.25 + f.length * 0.12, 'Hablalo en tu próxima consulta', 'Lo define tu médico', `Tenés reflujo desde hace 5 años o más y ${tenes}: la guía pide 3 o más para buscar Barrett con una endoscopia (ACG 2022).`, 'Igual conviene la consulta por el tratamiento. Si el reflujo no mejora con el remedio bien tomado, puede hacer falta la endoscopia.');
  }
}

function armar(id, f, cuando, estudio, motivos) {
  return { categoria: cat(id), valor: enBanda(id, f), cuando, estudio, motivos };
}
