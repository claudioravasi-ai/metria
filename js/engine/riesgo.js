/* ============================================================
   Riesgo del PACIENTE para la endoscopía (24-12-2026).
   Anestésico (clase ASA orientativa) + endoscópico (sangrado, aire, corazón, embarazo). NO mira los hallazgos: eso es la prioridad.
   Se calcula solo con lo que responde el paciente. «No lo sé» nunca cuenta como «no»: no deja llegar a verde y queda para confirmar.
   La clase ASA definitiva la asigna quien hace la anestesia.
   Fuentes: ASA Physical Status 2020 · ESGE/ESGENA 2015 (sedación: anestesiólogo si ASA ≥3 o vía aérea difícil; evaluar apnea, edad e IMC)
   · BSG/ESGE 2021 (antiagregantes y anticoagulantes) · AHA/ACC 2024 (corazón, presión ≥180/110, gliflozinas) · Guía multisociedad 2024 (GLP-1)
   · STOP-BANG (apnea) · ASGE 2012 (embarazo). Lo que ninguna fuente fija con un número (p. ej. acenocumarol) se deja a quien lo indicó.
   ============================================================ */

export const LUCES = {
  0: { nombre: 'Faltan datos', luz: 'gris', color: '#94a3b8', tono: 'neutro', que: 'El paciente todavía no respondió las preguntas de salud.' },
  1: { nombre: 'Riesgo bajo', luz: 'verde', color: '#16a34a', tono: 'ok', que: 'Sin recaudos especiales.' },
  2: { nombre: 'Riesgo moderado', luz: 'amarilla', color: '#eab308', tono: 'aviso', que: 'Se puede hacer con los recaudos indicados.' },
  3: { nombre: 'Riesgo alto', luz: 'naranja', color: '#ea580c', tono: 'peligro', que: 'Con anestesiólogo y lo indicado resuelto antes del día.' },
  4: { nombre: 'Riesgo muy alto', luz: 'roja', color: '#be123c', tono: 'peligro', que: 'No darlo por confirmado hasta tener la evaluación previa.' },
};
const ROMANOS = ['', 'I', 'II', 'III', 'IV'];
const NS = ['nose', 'No lo sé'];
const CUANDO = (t) => ({ k: 'cuando', t, una: true, ops: [['m3', 'Menos de 3 meses'], ['m12', 'Entre 3 meses y 1 año'], ['mas', 'Más de 1 año'], NS] });

export const GRUPOS = [['corazon', 'Corazón y circulación', 'corazon'], ['aire', 'Respiración y sueño', 'pulso'], ['cuerpo', 'Otras enfermedades', 'estetoscopio'], ['remedios', 'Remedios y sangre', 'pildora'], ['anestesia', 'Anestesia y hábitos', 'escudo'], ['panza', 'Intestino y cirugías', 'endoscopio']];
/** k: clave · g: grupo · t: pregunta · sub: lo que se pregunta si contesta que sí · que: cómo se lo nombra al médico. */
export const PREGUNTAS = [
  { k: 'corazon', g: 'corazon', que: 'enfermedad del corazón', t: '¿Tenés o tuviste una enfermedad del corazón?', ayuda: 'Infarto, stent, cirugía, insuficiencia cardíaca, arritmia o problema en una válvula.',
    sub: [{ k: 'cor', t: '¿Cuál? Podés marcar más de una', ops: [['infarto', 'Infarto'], ['stent', 'Stent o cirugía de las arterias del corazón'], ['ic', 'Insuficiencia cardíaca'], ['arritmia', 'Arritmia'], ['valvula', 'Válvula enferma u operada'], NS] },
      { ...CUANDO('El infarto, stent o cirugía, ¿cuándo fue el último?'), k: 'corCuando', si: (d) => d.cor?.infarto || d.cor?.stent }] },
  { k: 'marcapasos', g: 'corazon', que: 'marcapasos o desfibrilador', t: '¿Tenés marcapasos o desfibrilador?', sub: [{ k: 'mar', una: true, t: '¿Cuál de los dos?', ops: [['mp', 'Marcapasos'], ['cdi', 'Desfibrilador'], NS] }] },
  { k: 'acv', g: 'corazon', que: 'ACV', t: '¿Tuviste un ACV o un «ataque cerebral» pasajero?', sub: [{ ...CUANDO('¿Cuándo fue el último?'), k: 'acvCuando' }] },
  { k: 'hta', g: 'corazon', que: 'presión alta', t: '¿Tenés la presión alta?', sub: [{ k: 'htaBien', una: true, t: '¿Está controlada con el tratamiento?', ops: [['si', 'Sí'], ['no', 'No, suele estar alta'], NS] }] },
  { k: 'esfuerzo', g: 'corazon', que: 'falta de aire o dolor de pecho al esfuerzo', t: '¿Te falta el aire o te duele el pecho al subir dos pisos por escalera?', ayuda: 'Si no podés subirlos, contestá que sí.' },
  { k: 'pulmon', g: 'aire', que: 'enfermedad pulmonar', t: '¿Tenés asma, EPOC u otra enfermedad de los pulmones?', sub: [{ k: 'pul', t: '¿Cuál? Podés marcar más de una', ops: [['asma', 'Asma'], ['epoc', 'EPOC o enfisema'], ['oxigeno', 'Uso oxígeno en casa'], ['otra', 'Otra'], NS] }] },
  { k: 'apnea', g: 'aire', que: 'apnea del sueño', t: '¿Tenés apnea del sueño?', ayuda: 'Te la diagnosticaron, o usás un aparato para dormir (CPAP).' },
  { k: 'ronca', g: 'aire', que: 'ronquido fuerte o pausas al dormir', t: '¿Roncás muy fuerte o te vieron dejar de respirar dormido/a?' },
  { k: 'diabetes', g: 'cuerpo', que: 'diabetes', t: '¿Tenés diabetes?', sub: [{ k: 'dia', t: '¿Cómo la tratás?', ops: [['insulina', 'Con insulina'], ['pastillas', 'Con pastillas u otras inyecciones'], ['nada', 'Sin remedios'], NS] }, { k: 'diaBien', una: true, t: '¿Está controlada?', ops: [['si', 'Sí'], ['no', 'No, suele estar alta'], NS] }] },
  { k: 'renal', g: 'cuerpo', que: 'enfermedad renal', t: '¿Tenés una enfermedad de los riñones?', sub: [{ k: 'dialisis', una: true, t: '¿Hacés diálisis?', ops: [['si', 'Sí'], ['no', 'No'], NS] }] },
  { k: 'cirrosis', g: 'cuerpo', que: 'cirrosis o ascitis', t: '¿Tenés cirrosis o líquido en la panza (ascitis)?' },
  { k: 'neuro', g: 'cuerpo', que: 'enfermedad neurológica', t: '¿Tenés epilepsia, Parkinson u otra enfermedad neurológica o muscular?' },
  { k: 'otra', g: 'cuerpo', que: 'otra enfermedad importante', t: '¿Estás en tratamiento por cáncer, tenés un trasplante o estuviste internado/a en el último mes?' },
  { k: 'embarazo', g: 'cuerpo', que: 'embarazo', t: '¿Estás embarazada o puede ser que lo estés?', solo: ({ sexo, edad }) => sexo !== 'M' && !(edad != null && (edad < 10 || edad > 55)) },
  { k: 'medicacion', g: 'remedios', que: 'medicación', t: '¿Tomás algún remedio todos los días?', texto: { campo: 'medicacion', t: '¿Cuáles?', max: 300, ej: 'Enalapril, metformina…' } },
  { k: 'anticoagulante', g: 'remedios', que: 'anticoagulante', t: '¿Tomás un anticoagulante?', ayuda: 'Sintrom, warfarina, apixabán, rivaroxabán, dabigatrán, heparina…', sub: [{ k: 'aco', una: true, t: '¿Cuál?', ops: [['avk', 'Sintrom (acenocumarol)'], ['warfarina', 'Warfarina'], ['dabigatran', 'Dabigatrán'], ['directo', 'Apixabán, rivaroxabán o edoxabán'], ['heparina', 'Heparina inyectable'], NS] }] },
  { k: 'antiagregante', g: 'remedios', que: 'aspirina u otro antiagregante', t: '¿Tomás aspirina todos los días, clopidogrel o similar?', sub: [{ k: 'agr', t: '¿Cuál? Podés marcar más de una', ops: [['aspirina', 'Aspirina'], ['p2y12', 'Clopidogrel, prasugrel o ticagrelor'], NS] }] },
  { k: 'glp1', g: 'remedios', que: 'GLP-1', t: '¿Usás Ozempic, Wegovy, Mounjaro, Saxenda u otro parecido?', ayuda: 'Semaglutida, tirzepatida, liraglutida, dulaglutida.' },
  { k: 'sangra', g: 'remedios', que: 'tendencia a sangrar', t: '¿Sangrás con facilidad, o te dijeron que tenés pocas plaquetas o un problema de coagulación?' },
  { k: 'alergia', g: 'remedios', que: 'alergia', t: '¿Sos alérgico/a a algún remedio, alimento o al látex?', sub: [{ k: 'ale', una: true, t: '¿Al látex?', ops: [['si', 'Sí, al látex'], ['no', 'No, a otra cosa'], NS] }], texto: { campo: 'alergias', t: '¿A qué?', max: 200, ej: 'Penicilina, huevo…' } },
  { k: 'anestesiaPrev', g: 'anestesia', que: 'problema con una anestesia', t: '¿Vos o un familiar directo tuvieron un problema serio con una anestesia?' },
  { k: 'viaAerea', g: 'anestesia', que: 'vía aérea difícil', t: '¿Te cuesta abrir bien la boca o mover el cuello, o tuviste una cirugía o rayos en la garganta?' },
  { k: 'tabaco', g: 'anestesia', que: 'fuma', t: '¿Fumás?' },
  { k: 'consumo', g: 'anestesia', que: 'alcohol, drogas u opioides', t: '¿Tomás alcohol todos los días, consumís drogas o usás calmantes fuertes (morfina, tramadol, metadona)?', ayuda: 'Es para calcular bien la sedación. Lo ve solo el equipo médico.' },
  { k: 'constipacion', g: 'panza', que: 'constipación', t: '¿Vas de cuerpo menos de 3 veces por semana?' },
  { k: 'prepMala', g: 'panza', que: 'preparación anterior insuficiente', t: '¿En una colonoscopia anterior la limpieza no alcanzó?', ayuda: 'Si nunca te hiciste una, contestá que no.' },
  { k: 'eii', g: 'panza', que: 'Crohn o colitis ulcerosa', t: '¿Tenés enfermedad de Crohn o colitis ulcerosa?' },
  { k: 'cirugiaAbd', g: 'panza', que: 'cirugía abdominal', t: '¿Te operaron de la panza?' },
  { k: 'ostomia', g: 'panza', que: 'ostomía', t: '¿Tenés una bolsa en la panza (colostomía, Hartmann, Chiffle u otra)?', ostomia: true },
  { k: 'g6pd', g: 'panza', que: 'déficit de G6PD o fenilcetonuria', t: '¿Tenés déficit de G6PD (favismo) o fenilcetonuria?', ayuda: 'Son raras y de nacimiento. Si nunca te lo dijeron, contestá que no.' },
];
export const preguntasPara = (quien = {}) => PREGUNTAS.filter((p) => !p.solo || p.solo(quien));

const algo = (o) => Object.values(o || {}).some(Boolean);
const num = (v, a, b) => { const n = +String(v ?? '').replace(',', '.'); return n >= a && n <= b ? n : null; };
/** Peso y talla ya convertidos a número (null si no están o no tienen sentido). */
export const medidas = (d = {}) => ({ peso: num(d.peso, 25, 350), talla: num(d.talla, 100, 230) });

/** Qué falta responder. Devuelve [{ k, t }]: la clave sirve para llevar a la persona hasta la pregunta. */
export function faltanRespuestas(d = {}, quien = {}) {
  const f = [], r = d.resp || {}, x = d.det || {}, m = medidas(d);
  if (!m.peso && r.peso !== 'nose') f.push({ k: 'peso', t: d.peso ? 'Revisá el peso' : 'Tu peso' });
  if (!m.talla && r.talla !== 'nose') f.push({ k: 'talla', t: d.talla ? 'Revisá la talla' : 'Tu talla' });
  for (const p of preguntasPara(quien)) {
    if (!['si', 'no', 'nose'].includes(r[p.k])) { f.push({ k: p.k, t: p.t }); continue; }
    if (r[p.k] !== 'si') continue;
    if ((p.sub || []).some((s) => (!s.si || s.si(x)) && (s.una ? !x[s.k] : !algo(x[s.k])))) f.push({ k: p.k, t: p.t });
    else if (p.texto && !String(d[p.texto.campo] || '').trim() && !(p.k === 'alergia' && x.ale === 'si')) f.push({ k: p.k, t: p.t });
    else if (p.ostomia && !d.ostomia) f.push({ k: p.k, t: p.t });
  }
  return f;
}
export function completitud(d, quien) {
  const total = preguntasPara(quien).length + 2, faltan = faltanRespuestas(d, quien);
  return { pct: Math.round(((total - faltan.length) / total) * 100), faltan, completo: !faltan.length };
}
/** Los «antecedentes» de siempre (preparación, consentimiento, recomendaciones) salen de las respuestas. */
export function antecedentesDe(d = {}) {
  if (!d.resp) return d.antecedentes || {};
  const r = d.resp, x = d.det || {}, a = {};
  for (const k of ['anticoagulante', 'antiagregante', 'glp1', 'corazon', 'marcapasos', 'pulmon', 'apnea', 'renal', 'constipacion', 'cirugiaAbd', 'ostomia', 'prepMala', 'eii', 'cirrosis', 'g6pd', 'embarazo', 'anestesiaPrev']) if (r[k] === 'si') a[k] = true;
  if (r.diabetes === 'si' && x.dia?.insulina) a.insulina = true;
  if (r.diabetes === 'si' && x.dia?.pastillas) a.antidiabeticos = true;
  if (r.alergia === 'si' && x.ale === 'si') a.latex = true;
  return a;
}

/** datos del paciente → { nivel 0-4, asa, completo, motivos[], recaudos[], interconsultas[], estudios[], confirmar[], imc } */
export function evaluarRiesgo({ datos = {}, edad = null, sexo = null } = {}) {
  const viejo = !datos.resp, ant = datos.antecedentes || {}, x = datos.det || {}, r = datos.resp || {};
  const si = (k) => (viejo ? !!ant[k] : r[k] === 'si');
  const { peso, talla } = medidas(datos), imc = peso && talla ? peso / (talla / 100) ** 2 : null;
  const quien = { edad, sexo }, comp = completitud(datos, quien);
  let asa = 1, endo = 1;
  const motivos = [], recaudos = [], interconsultas = [], estudios = [];
  const mas = (l, t) => { if (t && !l.includes(t)) l.push(t); };
  /** a: clase ASA que le toca · e: riesgo propio del estudio · t: motivo · y lo que hay que hacer antes. */
  const suma = (a, e, t, { rec = [], inter = [], est = [] } = {}) => {
    asa = Math.max(asa, a); endo = Math.max(endo, e); motivos.push({ n: Math.max(a, e), t });
    rec.forEach((v) => mas(recaudos, v)); inter.forEach((v) => mas(interconsultas, v)); est.forEach((v) => mas(estudios, v));
  };
  const ANEST = 'Anestesiología, antes del día: definir dónde y con qué anestesia se hace';

  // Edad y peso
  if (edad != null && edad >= 80) suma(1, 2, `${edad} años`, { rec: ['Turno temprano, sedación en dosis menores y cuidar la hidratación durante la preparación'] });
  if (imc) {
    const v = `IMC ${imc.toFixed(1).replace('.', ',')}`;
    if (imc >= 40) suma(3, 3, `Obesidad severa (${v})`, { rec: ['Anestesiólogo en sala, con plan para vía aérea difícil'], inter: [ANEST] });
    else if (imc >= 30) suma(2, 2, `Obesidad (${v})`, { rec: ['Controlar el oxígeno de cerca durante la sedación'] });
    else if (imc >= 25) motivos.push({ n: 1, t: `Sobrepeso (${v}): no cambia el riesgo` });
    else if (imc < 18.5) suma(1, 2, `Bajo peso (${v})`, { rec: ['Ajustar la dosis de la sedación al peso'] });
  }
  // Corazón
  const reciente = (c) => c === 'm3', enElAnio = (c) => ['m3', 'm12', 'nose'].includes(c);
  const corazon = si('corazon'), cor = x.cor || {};
  if (corazon) {
    const coro = cor.infarto || cor.stent, nom = [cor.infarto && 'infarto', cor.stent && 'stent o cirugía coronaria'].filter(Boolean).join(' y ');
    if (coro && reciente(x.corCuando)) suma(4, 4, `${nom[0].toUpperCase()}${nom.slice(1)} hace menos de 3 meses`, { rec: ['Postergar la endoscopía si no es urgente'], inter: ['Cardiología, antes de confirmar: cuándo es seguro hacerla y qué remedios no se pueden cortar'], est: ['Electrocardiograma'] });
    else if (coro) suma(3, 3, `Antecedente de ${nom}`, { inter: [enElAnio(x.corCuando) ? 'Cardiología: fue hace menos de un año (o no sabe cuándo)' : null].filter(Boolean), est: ['Electrocardiograma'] });
    if (cor.stent && enElAnio(x.corCuando)) mas(recaudos, 'Stent de menos de 12 meses (o sin fecha): no suspender ningún antiagregante sin cardiología');
    if (cor.ic) suma(si('esfuerzo') ? 4 : 3, si('esfuerzo') ? 4 : 3, `Insuficiencia cardíaca${si('esfuerzo') ? ' con síntomas al esfuerzo' : ''}`, { rec: ['Evitar las preparaciones que mueven líquidos (Fosfo-Dom, PicoPrep)'], inter: ['Cardiología'], est: ['Electrocardiograma', 'Ecocardiograma, si no tiene uno del último año o empeoró'] });
    if (cor.valvula) suma(3, 3, 'Enfermedad valvular', { inter: ['Cardiología'], est: ['Electrocardiograma', 'Ecocardiograma, si no tiene uno del último año o empeoró'] });
    if (cor.arritmia) suma(2, 2, 'Arritmia', { est: ['Electrocardiograma'] });
    if (!algo({ ...cor, nose: false })) suma(3, 3, 'Enfermedad del corazón sin precisar', { inter: ['Cardiología'], est: ['Electrocardiograma'] });
  }
  if (si('esfuerzo') && !(corazon && cor.ic)) suma(3, 3, 'Falta de aire o dolor de pecho al subir dos pisos', { inter: ['Cardiología o clínica médica, antes de sedar'], est: ['Electrocardiograma', 'Ecocardiograma, si la falta de aire es nueva o empeoró'] });
  if (si('marcapasos')) suma(3, 3, x.mar === 'cdi' ? 'Desfibrilador implantado' : 'Marcapasos', { rec: ['Que traiga el carnet del dispositivo', 'Si se usa bisturí eléctrico: preferir bipolar o pulsos cortos, con la placa lejos del dispositivo'], inter: [x.mar === 'mp' ? 'Cardiología: último control del marcapasos' : 'Cardiología o electrofisiología: control y si hay que apagar la descarga durante el estudio y volver a prenderla'] });
  if (si('acv')) { const c = x.acvCuando; if (reciente(c)) suma(4, 4, 'ACV hace menos de 3 meses', { rec: ['Postergar la endoscopía si no es urgente'], inter: ['Neurología, antes de confirmar'] }); else suma(3, 3, 'Antecedente de ACV', { rec: ['No suspender su antiagregante o anticoagulante sin consultar'], inter: c === 'nose' ? ['Neurología: no sabe cuándo fue'] : [] }); }
  if (si('hta')) { const mal = x.htaBien === 'no'; suma(mal ? 3 : 2, mal ? 3 : 2, `Presión alta${mal ? ' no controlada' : ''}`, { rec: ['Tomar la presión antes de empezar: con 180/110 o más, considerar postergar'], inter: mal ? ['Clínica médica o cardiología: controlar la presión antes'] : [] }); }
  // Aire
  if (si('pulmon')) {
    const p = x.pul || {};
    if (p.oxigeno) suma(4, 4, 'Usa oxígeno en casa', { rec: ['Hacerla en el hospital, con anestesiólogo'], inter: ['Neumonología, antes de confirmar', ANEST], est: ['Saturación de oxígeno en reposo'] });
    else if (p.epoc) suma(3, 3, 'EPOC', { rec: ['Que use y traiga sus inhaladores'], inter: ['Neumonología, si está peor que lo habitual'], est: ['Saturación de oxígeno en reposo'] });
    else if (p.asma && !p.otra) suma(2, 2, 'Asma', { rec: ['Que use y traiga sus inhaladores; si está con crisis, postergar'] });
    else suma(3, 3, 'Enfermedad pulmonar sin precisar', { inter: ['Neumonología: precisar el diagnóstico'], est: ['Saturación de oxígeno en reposo'] });
  }
  if (si('apnea')) suma(3, 3, 'Apnea del sueño', { rec: ['Anestesiólogo en sala; que traiga su CPAP si usa', 'Vigilarlo más tiempo después de la sedación'] });
  else if (si('ronca')) {
    const puntos = 1 + (si('hta') ? 1 : 0) + (imc > 35 ? 1 : 0) + (edad > 50 ? 1 : 0) + (sexo === 'M' ? 1 : 0); // STOP-BANG con lo que se sabe (faltan cansancio, pausas y cuello)
    const alto = puntos >= 5 || (imc > 35 && puntos >= 3);
    if (puntos >= 3) suma(alto ? 3 : 2, alto ? 3 : 2, `Posible apnea sin diagnosticar (STOP-BANG parcial: ${puntos})`, { rec: ['Tratarlo como si tuviera apnea: controlar el oxígeno y vigilarlo más tiempo'], est: ['Estudio del sueño: pedirlo, sin que demore la endoscopía'] });
    else suma(1, 2, 'Ronquido fuerte o pausas al dormir', { rec: ['Controlar el oxígeno de cerca durante la sedación'] });
  }
  // Otras enfermedades
  if (viejo ? ant.insulina || ant.antidiabeticos : si('diabetes')) {
    const ins = viejo ? ant.insulina : x.dia?.insulina, mal = x.diaBien === 'no';
    suma(mal ? 3 : 2, mal ? 3 : 2, `Diabetes${ins ? ' con insulina' : ''}${mal ? ' no controlada' : ''}`, { rec: ['Primer turno de la mañana y medir la glucemia al llegar', ins ? 'Ajustar la insulina del día de la preparación y del estudio' : 'Definir qué pastillas no toma ese día'], inter: mal ? ['Diabetología o clínica médica: mejorar el control antes'] : [], est: ['Glucemia y hemoglobina glicosilada'] });
  }
  if (/gliflozin|jardiance|forxiga|invokana/i.test(datos.medicacion || '')) suma(1, 2, 'Toma una gliflozina', { rec: ['Gliflozina: suspenderla 3 a 4 días antes, por riesgo de cetoacidosis (avisar a quien la indicó)'] });
  if (si('renal')) suma(3, 3, x.dialisis === 'si' ? 'Enfermedad renal en diálisis' : 'Enfermedad renal', { rec: ['Preparar el colon solo con polietilenglicol', x.dialisis === 'si' ? 'Coordinar con el día de diálisis' : null], inter: ['Nefrología'], est: ['Creatinina, filtrado e ionograma'] });
  if (si('cirrosis')) suma(3, 3, 'Cirrosis o ascitis', { rec: ['Riesgo de sangrado y de confusión con la sedación'], inter: ['Hepatología'], est: ['Hemograma con plaquetas, coagulograma y hepatograma'] });
  if (si('neuro')) suma(2, 2, 'Enfermedad neurológica o muscular', { rec: ['No suspender su medicación neurológica: tomarla con un sorbo de agua', 'Preguntar si se atraganta: riesgo de aspiración'] });
  if (si('otra')) suma(3, 3, 'Cáncer en tratamiento, trasplante o internación reciente', { inter: ['Especialista que lo trata: si está en condiciones y cuándo conviene'], est: ['Hemograma completo'] });
  if (si('embarazo')) suma(2, 3, 'Embarazo posible o en curso', { rec: ['Hacerla solo si es imprescindible; si se puede, después del parto o en el segundo trimestre'], inter: ['Obstetricia, antes de confirmar'], est: ['Prueba de embarazo, si no está confirmado'] });
  // Remedios y sangre
  if (si('anticoagulante')) {
    const a = x.aco, dir = ['directo', 'dabigatran'].includes(a);
    suma(1, 3, 'Toma anticoagulante', { inter: ['Quien indicó el anticoagulante (hematología o cardiología): si se suspende, cuándo y cómo'],
      rec: [a === 'warfarina' ? 'Warfarina: para estudio con biopsias se sigue, con RIN en rango; si se van a sacar pólipos, suspender 5 días antes y confirmar RIN menor de 1,5'
        : a === 'dabigatran' ? 'Dabigatrán: para biopsias, no tomar la dosis de esa mañana; para sacar pólipos, última toma 3 días antes (5 días si el filtrado es de 30 a 50)'
          : a === 'directo' ? 'Anticoagulante directo: para biopsias, no tomar la dosis de esa mañana; para sacar pólipos, última toma 3 días antes'
            : a === 'avk' ? 'Acenocumarol: los días de suspensión los define quien lo indicó; confirmar el RIN antes del estudio' : 'Precisar cuál toma: los días de suspensión cambian con cada uno'],
      est: [dir ? 'Creatinina con filtrado' : a === 'heparina' ? 'Hemograma con plaquetas' : 'RIN'] });
  }
  if (si('antiagregante')) {
    const p2 = x.agr?.p2y12, sin = !viejo && !p2 && !x.agr?.aspirina;
    if (p2) suma(1, 3, 'Toma clopidogrel, prasugrel o ticagrelor', { rec: cor.stent && enElAnio(x.corCuando) ? [] : ['Para biopsias se sigue tomando; para sacar pólipos, suspender 7 días antes solo si el riesgo de trombosis es bajo, y seguir con la aspirina si la toma'], inter: ['Cardiología, si tiene stent o no se sabe por qué lo toma'] });
    else suma(1, 2, viejo || sin ? 'Toma un antiagregante, sin precisar cuál' : 'Toma aspirina', { rec: [viejo || sin ? 'Precisar cuál toma: la aspirina no se suspende; el clopidogrel puede requerirlo si se sacan pólipos' : 'La aspirina no se suspende'] });
  }
  if (si('anticoagulante') && si('antiagregante')) mas(recaudos, 'Toma las dos cosas (anticoagulante y antiagregante): más riesgo de sangrado');
  if (si('glp1')) suma(1, 2, 'Usa GLP-1', { rec: ['Dieta líquida las 24 horas previas; si tiene náuseas, vómitos o está subiendo la dosis, avisar al anestesiólogo (riesgo de estómago lleno)'] });
  if (si('sangra')) suma(2, 3, 'Tendencia a sangrar', { inter: ['Hematología, antes de tomar biopsias o sacar pólipos'], est: ['Hemograma con plaquetas y coagulograma'] });
  if (viejo ? ant.latex || datos.alergias : si('alergia')) suma(1, 2, `Alergia${datos.alergias ? `: ${datos.alergias}` : ant.latex || x.ale === 'si' ? ' al látex' : ''}`, { rec: [ant.latex || x.ale === 'si' ? 'Sala y materiales sin látex' : null, 'Avisar la alergia al anestesiólogo antes de elegir la sedación'] });
  // Anestesia y hábitos
  if (si('anestesiaPrev')) suma(1, 3, 'Problema serio con una anestesia (propio o familiar)', { inter: [ANEST], rec: ['Conseguir el informe de esa anestesia, si existe'] });
  if (si('viaAerea')) suma(1, 3, 'Posible vía aérea difícil', { inter: [ANEST], rec: ['Anestesiólogo en sala, con plan para vía aérea difícil'] });
  if (si('consumo')) suma(3, 3, 'Alcohol diario, drogas u opioides', { rec: ['La sedación habitual puede no alcanzar o resultar excesiva: anestesiólogo en sala'], inter: [ANEST] });
  if (si('tabaco')) suma(2, 2, 'Fuma', { rec: ['No fumar desde el día anterior'] });

  // «No lo sé»: queda para confirmar y no deja llegar a verde
  const confirmar = viejo ? [] : [...(r.peso === 'nose' || r.talla === 'nose' ? ['peso o talla'] : []), ...preguntasPara(quien).filter((p) => r[p.k] === 'nose').map((p) => p.que),
    ...preguntasPara(quien).filter((p) => r[p.k] === 'si' && (p.sub || []).some((s) => (!s.si || s.si(x)) && (s.una ? x[s.k] === 'nose' : x[s.k]?.nose))).map((p) => `${p.que}: falta precisar`)];
  if (r.embarazo === 'nose' && preguntasPara(quien).some((p) => p.k === 'embarazo')) mas(estudios, 'Prueba de embarazo');
  if (r.renal === 'nose') mas(estudios, 'Creatinina, filtrado e ionograma');
  if (r.sangra === 'nose' || r.anticoagulante === 'nose') mas(estudios, 'Hemograma con plaquetas y coagulograma');
  let nivel = Math.max(asa, endo);
  if (confirmar.length) nivel = Math.max(nivel, 2);
  if (asa >= 3) mas(recaudos, 'ASA III o más: sedación a cargo de un anestesiólogo');
  if (!comp.completo && nivel < 3) nivel = 0; // con datos incompletos solo se muestra lo que ya es alto
  motivos.sort((a, b) => b.n - a.n);
  // Lo que frena el estudio va primero, y no se pide dos veces la misma interconsulta: queda la más urgente
  recaudos.sort((a, b) => /^Postergar/.test(b) - /^Postergar/.test(a));
  interconsultas.sort((a, b) => /antes de confirmar/.test(b) - /antes de confirmar/.test(a));
  const vistas = new Set(), unicas = interconsultas.filter((t) => { const q = t.split(/[ ,:]/)[0]; return !vistas.has(q) && vistas.add(q); });
  return { nivel, asa, asaTexto: `ASA ${ROMANOS[asa]}`, endo, completo: comp.completo, pct: comp.pct, faltan: comp.faltan, imc, motivos: motivos.map((m) => m.t), detalle: motivos, recaudos, interconsultas: unicas, estudios, confirmar };
}
/** Lo mínimo para la lista de pacientes: nivel, clase y si está completo. Sin diagnósticos. */
export const resumenRiesgo = (datos, quien) => { const e = evaluarRiesgo({ datos: datos || {}, ...quien }); return { n: e.nivel, a: e.asa, c: e.completo }; };
/** Respuestas de arranque a partir de lo que ya estaba cargado. Solo lo que se sabe que SÍ: lo demás lo contesta el paciente. */
export function respuestasPrevias({ antecedentes = {}, clinica = {} } = {}) {
  const resp = {}, det = {}, p = clinica.patologias || {}, a = antecedentes, pon = (k, c) => { if (c) resp[k] = 'si'; };
  for (const { k } of PREGUNTAS) pon(k, a[k]);
  pon('diabetes', a.insulina || a.antidiabeticos || p.dm1 || p.dm2); if (a.insulina || a.antidiabeticos) det.dia = { ...(a.insulina ? { insulina: true } : {}), ...(a.antidiabeticos ? { pastillas: true } : {}) };
  if (a.latex) { resp.alergia = 'si'; det.ale = 'si'; }
  pon('hta', p.hta); pon('acv', p.acv); pon('renal', p.erc); pon('apnea', p.sahos);
  const cor = { ...(p.iam ? { infarto: true } : {}), ...(p.revasc ? { stent: true } : {}), ...(p.ic ? { ic: true } : {}), ...(p.fa ? { arritmia: true } : {}) };
  if (algo(cor)) { resp.corazon = 'si'; det.cor = cor; }
  return { resp, det };
}
/** Deja solo claves y valores conocidos antes de guardar. */
export function limpiarRespuestas({ resp = {}, det = {} } = {}) {
  const r = {}, x = {};
  for (const k of ['peso', 'talla']) if (resp[k] === 'nose') r[k] = 'nose';
  for (const p of PREGUNTAS) {
    if (!['si', 'no', 'nose'].includes(resp[p.k])) continue;
    r[p.k] = resp[p.k];
    if (resp[p.k] !== 'si') continue;
    for (const s of p.sub || []) {
      if (s.si && !s.si(det)) continue;
      if (s.una) { if (s.ops.some(([o]) => o === det[s.k])) x[s.k] = det[s.k]; }
      else { const l = Object.fromEntries(s.ops.filter(([o]) => det[s.k]?.[o]).map(([o]) => [o, true])); if (algo(l)) x[s.k] = l; }
    }
  }
  return { resp: r, ...(Object.keys(x).length ? { det: x } : {}) };
}
