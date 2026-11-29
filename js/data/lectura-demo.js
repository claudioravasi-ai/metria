/* ============================================================
   Lectura informativa con IA — EJEMPLO de la demo (29-11-2026)
   Está escrita a mano (no la hizo ninguna IA) para mostrar el diseño
   sin gastar ni mandar datos. Corresponde al estudio de ejemplo de
   Laura (VEDA con Barrett C2M4 sin displasia en las biopsias).
   El formato es el mismo que va a devolver el servidor.
   Bibliografía revisada el 29-11-2026: los enlaces van a la búsqueda
   del título en PubMed o al sitio de cada sociedad.
   ============================================================ */

const pubmed = (titulo) => `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(titulo)}`;

export function lecturaDemo(fechaEstudio, generada) {
  return {
    version: 'lia-1',
    demo: true,
    generada,
    modelo: 'Ejemplo de la demo (escrito a mano, sin IA)',
    estudio: { tipo: 'Endoscopía digestiva alta (VEDA)', fecha: fechaEstudio, region: 'alta' },
    semaforo: {
      nivel: 'control',
      titulo: 'Para controlar con tiempo',
      texto: 'Lo que describe tu informe no es una urgencia, pero las guías recomiendan controlarlo cada cierto tiempo. Con los controles al día, el riesgo se mantiene bajo.',
    },
    resumen: [
      'En la parte final del esófago se vio un cambio del revestimiento llamado esófago de Barrett, de 2 cm alrededor de todo el esófago y hasta 4 cm en su punto más largo (Praga C2M4).',
      'Las biopsias no mostraron displasia: no se encontraron células con cambios previos al cáncer.',
      'El estómago y el duodeno no tienen hallazgos mencionados en el informe.',
      'Las guías internacionales recomiendan una nueva endoscopía con biopsias cada 3 años para un Barrett de este largo y sin displasia.',
    ],
    hallazgos: [
      {
        id: 'h1', organo: 'esofago', zona: 'distal', tono: 'control',
        nombre: 'Esófago de Barrett C2M4 sin displasia',
        simple: 'El final del esófago, donde se une con el estómago, cambió su revestimiento para protegerse del ácido del reflujo. Se parece al del intestino.',
        queEs: 'El esófago de Barrett es una «metaplasia intestinal»: las células normales del esófago se reemplazan por otras parecidas a las del intestino. Suele estar relacionado con el reflujo de muchos años. La medida «Praga C2M4» significa que el cambio rodea todo el esófago en 2 cm (C) y llega hasta 4 cm en su lengüeta más larga (M).',
        guias: [
          { texto: 'Para un Barrett de 3 cm o más y menos de 10 cm, sin displasia, la ESGE recomienda vigilancia endoscópica cada 3 años.', ref: [1] },
          { texto: 'El Colegio Americano de Gastroenterología (ACG) propone lo mismo: cada 3 años si mide 3 cm o más, sin displasia.', ref: [2] },
          { texto: 'En los controles se toman biopsias en los cuatro lados cada 2 cm (protocolo de Seattle) y de cualquier zona que se vea distinta.', ref: [1, 2] },
          { texto: 'Sin displasia, las guías NO recomiendan tratamientos para eliminar el Barrett (ablación).', ref: [1, 2] },
        ],
        frecuencia: 'En Barrett sin displasia, el riesgo de que aparezca un cáncer es bajo: según las guías, alrededor de 1 a 5 de cada 1000 personas por año. Por eso se controla, pero sin alarma.',
        ref: [1, 2, 4],
      },
    ],
    noMenciona: [
      'Si hay hernia hiatal ni de qué tamaño.',
      'Si hay esofagitis (inflamación por reflujo) y su grado.',
      'Si se buscó Helicobacter pylori en el estómago.',
    ],
    seguimiento: [
      { cuando: 'Cada 3 años', que: 'Nueva endoscopía alta con biopsias para controlar el Barrett.', ref: [1, 2], destacado: true },
      { cuando: 'Ahora', que: 'Tu estudio es de hace más de 3 años: según ese intervalo, el control ya correspondería. Conviene que lo hables con tu médico para programarlo.', ref: [1] },
      { cuando: 'Siempre', que: 'Si aparece alguna de las señales de alarma, no esperes al control: consultá antes.', ref: [1] },
    ],
    opciones: [
      { titulo: 'Medicación para el reflujo', texto: 'Las guías sugieren que las personas con Barrett tomen al menos una dosis diaria de un inhibidor de la bomba de protones (por ejemplo omeprazol o similares). La indicación, la dosis y el tiempo los decide un médico.', ref: [2, 3] },
      { titulo: 'Tratamiento endoscópico (ablación)', texto: 'Existe para Barrett CON displasia. Sin displasia, como en tu informe, no se recomienda.', ref: [1, 2] },
      { titulo: 'Cirugía antirreflujo', texto: 'Se puede conversar si el reflujo no se controla con medicación, pero no se indica para prevenir el cáncer en el Barrett.', ref: [2, 3] },
      { titulo: 'Aspirina u otros remedios para «prevenir»', texto: 'Las guías no los recomiendan de rutina solo por tener Barrett.', ref: [1] },
    ],
    habitos: [
      { titulo: 'Peso saludable', texto: 'Bajar de peso, si hay sobrepeso, mejora el reflujo.', ref: [3] },
      { titulo: 'No fumar', texto: 'El tabaco es un factor de riesgo del Barrett y del cáncer de esófago.', ref: [2] },
      { titulo: 'Cenar temprano', texto: 'Evitar comer 2 a 3 horas antes de acostarte ayuda con el reflujo nocturno.', ref: [3] },
      { titulo: 'Cabecera elevada', texto: 'Levantar la cabecera de la cama sirve si tenés reflujo de noche.', ref: [3] },
    ],
    alarma: [
      'Dificultad para tragar que empeora, o sensación de que la comida se traba.',
      'Dolor al tragar.',
      'Vómitos con sangre o con aspecto de borra de café.',
      'Materia fecal negra como alquitrán.',
      'Pérdida de peso sin causa.',
    ],
    consignas: [
      { icono: 'alerta', pregunta: '¿Es grave lo que tengo?', respuesta: 'Según lo que dice tu informe, no es una urgencia. El Barrett sin displasia es un hallazgo frecuente en personas con reflujo de años y las guías lo manejan con controles periódicos. Lo importante es no saltear esos controles.', ref: [1, 2] },
      { icono: 'objetivo', pregunta: '¿Se puede convertir en cáncer?', respuesta: 'Puede pasar, pero es poco frecuente: las guías calculan alrededor de 1 a 5 de cada 1000 personas por año con Barrett sin displasia. Los controles con biopsias sirven justamente para encontrar cualquier cambio a tiempo, cuando se puede tratar por endoscopía.', ref: [1, 2] },
      { icono: 'calendario', pregunta: '¿Cuándo me vuelvo a controlar?', respuesta: 'Para un Barrett de 4 cm sin displasia, la ESGE y el ACG recomiendan una endoscopía con biopsias cada 3 años. Como tu estudio tiene más de 3 años, el control ya correspondería: es un buen motivo para pedir un turno.', ref: [1, 2] },
      { icono: 'pildora', pregunta: '¿Tengo que tomar algún remedio?', respuesta: 'Las guías sugieren un protector de la acidez (inhibidor de la bomba de protones) en las personas con Barrett. Qué remedio, en qué dosis y por cuánto tiempo lo tiene que indicar un médico: esta lectura no indica tratamientos.', ref: [2, 3] },
      { icono: 'corazon', pregunta: '¿Qué puedo hacer yo en mi día a día?', respuesta: 'No fumar, cuidar el peso, cenar al menos 2 a 3 horas antes de acostarte y, si tenés reflujo de noche, elevar la cabecera de la cama. Son medidas que recomiendan las guías de reflujo.', ref: [2, 3] },
      { icono: 'estetoscopio', pregunta: '¿Me conviene una segunda opinión?', respuesta: 'Es tu derecho pedir tu información por escrito y consultar a otro médico. Si querés hacerlo, en la sección «Armá tu consulta» podés elegir las preguntas que te importan y llevarlas impresas.', ref: [] },
    ],
    preguntas: [
      '¿Cuándo me corresponde la próxima endoscopía con biopsias?',
      '¿Tengo hernia hiatal o esofagitis? El informe no lo dice.',
      '¿Necesito tomar un protector de la acidez todos los días? ¿Cuál y por cuánto tiempo?',
      '¿Me conviene hacer el control en un centro con experiencia en Barrett?',
      '¿Qué síntomas tienen que hacerme consultar antes del control?',
      '¿Mis familiares tienen que hacerse algún estudio?',
      '¿Puedo dejar los controles en algún momento?',
    ],
    glosario: [
      { t: 'Esófago de Barrett', d: 'Cambio del revestimiento del final del esófago, que se vuelve parecido al del intestino. Suele deberse al reflujo de años.' },
      { t: 'Metaplasia intestinal', d: 'Cuando un tejido se reemplaza por otro parecido al del intestino. Es lo que define al Barrett.' },
      { t: 'Displasia', d: 'Células con cambios que pueden ser previos a un cáncer. Se ve solo en la biopsia. En tu informe: sin displasia.' },
      { t: 'Praga C y M', d: 'Forma de medir el Barrett: C es lo que rodea todo el esófago y M el punto más largo, en centímetros.' },
      { t: 'Biopsia', d: 'Muestra muy chica de tejido que se toma durante la endoscopía y se analiza con microscopio.' },
      { t: 'Reflujo (ERGE)', d: 'Enfermedad por reflujo gastroesofágico: el contenido ácido del estómago sube al esófago.' },
      { t: 'Inhibidor de la bomba de protones', d: 'Remedio que baja la producción de ácido del estómago (omeprazol, pantoprazol, esomeprazol y otros).' },
      { t: 'Ablación', d: 'Tratamiento por endoscopía que elimina el tejido de Barrett. Se usa cuando hay displasia.' },
      { t: 'Vigilancia endoscópica', d: 'Endoscopías programadas cada cierto tiempo para controlar un hallazgo.' },
    ],
    limites: [
      'La IA leyó el texto del informe; no vio el estudio en vivo ni conoce toda tu historia clínica.',
      'Las fotos son pocas y no alcanzan para diagnosticar: se usaron solo como apoyo.',
      'Si algo de esta lectura no coincide con tu informe, vale tu informe y lo que diga tu médico.',
    ],
    bibliografia: [
      { n: 1, sociedad: 'ESGE', autores: 'Weusten BLAM, Bisschops R, Dinis-Ribeiro M, et al.', titulo: 'Diagnosis and management of Barrett esophagus: European Society of Gastrointestinal Endoscopy (ESGE) Guideline', fuente: 'Endoscopy 2023;55:1124-1146', anio: 2023, url: pubmed('Diagnosis and management of Barrett esophagus: European Society of Gastrointestinal Endoscopy (ESGE) Guideline') },
      { n: 2, sociedad: 'ACG', autores: 'Shaheen NJ, Falk GW, Iyer PG, et al.', titulo: 'Diagnosis and Management of Barrett\'s Esophagus: An Updated ACG Guideline', fuente: 'Am J Gastroenterol 2022;117:559-587', anio: 2022, url: pubmed('Diagnosis and Management of Barrett\'s Esophagus: An Updated ACG Guideline') },
      { n: 3, sociedad: 'ACG', autores: 'Katz PO, Dunbar KB, Schnoll-Sussman FH, et al.', titulo: 'ACG Clinical Guideline for the Diagnosis and Management of Gastroesophageal Reflux Disease', fuente: 'Am J Gastroenterol 2022;117:27-56', anio: 2022, url: pubmed('ACG Clinical Guideline for the Diagnosis and Management of Gastroesophageal Reflux Disease') },
      { n: 4, sociedad: 'Consenso internacional', autores: 'Sharma P, Dent J, Armstrong D, et al.', titulo: 'The development and validation of an endoscopic grading system for Barrett\'s esophagus: the Prague C & M criteria', fuente: 'Gastroenterology 2006;131:1392-1399', anio: 2006, url: pubmed('Prague C & M criteria Barrett esophagus endoscopic grading system') },
      { n: 5, sociedad: 'SEED', autores: 'Sociedad Española de Endoscopia Digestiva', titulo: 'Información para pacientes sobre endoscopía digestiva', fuente: 'wseed.org', anio: null, url: 'https://wseed.org' },
      { n: 6, sociedad: 'SEPD', autores: 'Sociedad Española de Patología Digestiva', titulo: 'Información para pacientes: reflujo y esófago de Barrett', fuente: 'sepd.es', anio: null, url: 'https://www.sepd.es' },
      { n: 7, sociedad: 'SAGE', autores: 'Sociedad Argentina de Gastroenterología', titulo: 'Sitio de la sociedad argentina de la especialidad', fuente: 'sage.org.ar', anio: null, url: 'https://www.sage.org.ar' },
    ],
  };
}
