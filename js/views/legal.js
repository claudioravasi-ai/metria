/* ============================================================
   Textos legales y vista de Privacidad, según la legislación argentina
   (Leyes 25.326, 26.529, 17.132, 27.553 y Código Civil y Comercial) y la de
   Tierra del Fuego (Constitución provincial, arts. 45 y 53; Ley provincial 885).
   Deben decir exactamente lo que la app hace (ver reglas-firebase.json).
   ============================================================ */

import { h } from '../core/dom.js';
import { icono } from '../core/iconos.js';
import { heroe, tarjeta, cargando, chip, aviso, modal, toast, confirmar, fechaHora, plegable, vacio } from '../core/ui.js';
import { CONFIG } from '../config.js';
import { backend, solicitar, VERSION_CONSENTIMIENTO } from '../data/servicio.js';
import { campo, fuerzaClave } from '../ui/campos.js';

const AAIP = 'La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.';
 /** Aviso médico-legal que va al pie de todas las pantallas. */
export const AVISO_MEDICO = {
  corto: 'En pocas palabras: la app te orienta y organiza tus turnos; quien decide es tu médico, en la consulta presencial.',
  largo: 'Metria es una plataforma de gestión de turnos médicos de endoscopia digestiva y de seguimiento de controles. Los cálculos, clasificaciones, fechas sugeridas y demás resultados que la app genera en forma automática a partir de los datos que carga el paciente son aproximados y tienen carácter exclusivamente informativo y orientativo: se basan en guías de sociedades científicas pensadas para la población general y no constituyen diagnóstico, indicación terapéutica, prescripción ni acto médico. Cada persona es particular y diferente. La última palabra y la decisión corresponden al médico tratante en la consulta presencial, quien puede ratificar, rectificar o dejar sin efecto, total o parcialmente, lo que aquí se exponga, según los antecedentes patológicos, la medicación, los hábitos, los estudios previos y la situación clínica de cada paciente (Ley 26.529, art. 2, y Código Civil y Comercial, art. 59). No es un servicio de emergencias: ante sangrado abundante, dolor intenso, desmayo u otro síntoma grave, llamá al 107 o concurrí a la guardia más cercana.',
};

/** Pie médico-legal (portada y app). */
export function pieLegal() {
  return h('div.pie-legal', { role: 'note' },
    h('p.pie-legal-corto', icono('info', { tam: 15 }), h('strong', AVISO_MEDICO.corto)),
    h('p.pie-legal-largo', AVISO_MEDICO.largo),
    h('p.pie-legal-links',
      h('button.btn-link', { type: 'button', onclick: () => verTexto('Política de privacidad', POLITICA()) }, 'Política de privacidad'), ' · ',
      h('button.btn-link', { type: 'button', onclick: () => verTexto('Términos de uso', TERMINOS()) }, 'Términos de uso'), ' · ',
      h('span', 'Emergencias: 107')));
}

const ACCESO = 'El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en el artículo 14, inciso 3 de la Ley N° 25.326.';

export const POLITICA = () => [
  ['Quién es responsable', `${CONFIG.consultorio}. ${CONFIG.responsable}. Contacto para ejercer tus derechos: ${CONFIG.contacto}. La base de datos está sujeta a inscripción en el Registro Nacional de Bases de Datos de la AAIP (Ley 25.326, art. 21).`],
  ['Marco legal', 'Este tratamiento de datos se rige por la Ley 25.326 de Protección de los Datos Personales y su Decreto 1558/2001, la Ley 26.529 de Derechos del Paciente, Historia Clínica y Consentimiento Informado, la Ley 17.132 (secreto profesional) y, en la Provincia de Tierra del Fuego, Antártida e Islas del Atlántico Sur, por su Constitución, que garantiza a toda persona el derecho a conocer lo que de ella conste en registros, su finalidad, y a exigir su rectificación y actualización, y prohíbe proporcionar esos datos a terceros salvo interés legítimo (art. 45), y el derecho a la salud (art. 53), y por la Ley provincial 885 de adhesión a la Ley 26.529.'],
  ['Qué datos guardamos', 'Identificación (nombre, apellido, DNI, fecha de nacimiento, sexo biológico, correo y teléfono opcional), datos de salud que cargás vos o tu médico para tu endoscopía (tus respuestas sobre enfermedades, remedios, alergias, peso y altura, y el motivo del estudio, que tu médico puede corregir según la orden), el riesgo orientativo que se calcula con ellas y la prioridad del estudio, con los cambios que un médico haga en esos textos, su nombre, la fecha y la hora (lo ve solo el equipo médico; si querés una copia, pedila al consultorio), el plan de tratamiento que un médico hubiera cargado y tu registro de síntomas, los estudios médicos que te cargue y los mensajes administrativos que intercambies con el consultorio (los ven solo vos y los profesionales autorizados, y se borran con tu cuenta) y la lista de tus endoscopías (qué estudio fue, la fecha, en cuánto tiempo conviene repetirlo, si había biopsias en estudio, si el informe pide actuar pronto y el enlace para abrirlo). Del informe se copian además los diagnósticos que tienen un tratamiento médico y ese tratamiento, para mostrarte «Tratamiento sugerido»: viaja cifrado desde LUMEN y se abre con la llave de tu QR y tu DNI. Si un médico lo cambia, se guardan el cambio, su nombre, la fecha y la hora. El informe completo no se guarda en Metria: queda en LUMEN, la app de la Unidad de Endoscopia, y el enlace lo podés usar solo vos. Los datos de salud son datos sensibles (arts. 2 y 7 de la Ley 25.326).'],
  ['Para qué', 'Únicamente para tu atención médica: gestionar tus turnos de endoscopia, organizar tus próximos controles, que puedas retirar tus estudios y que el equipo prepare tu estudio y tu sedación con seguridad: con tus respuestas la app calcula un riesgo orientativo que ve solo el equipo médico. Para calcular tus controles, tu médico puede anotar antecedentes tuyos o de tu familia (por ejemplo, un síndrome hereditario o la fecha de una cirugía por cáncer): están en la copia de datos que podés descargar. No se usan para publicidad, no se venden y no se ceden a terceros (art. 11).'],
  ['Quién los ve', 'Vos y los profesionales del consultorio autorizados uno por uno por el coordinador médico, todos obligados al secreto profesional (Ley 17.132, art. 11) y a la confidencialidad (Ley 25.326, art. 10). Cada apertura o descarga de un estudio queda registrada y la podés ver en esta sección. Además, el coordinador médico lleva un historial general de seguridad (quién entró y salió, qué ficha o estudio abrió, descargó o eliminó, con tu nombre y DNI, sin datos clínicos) que solo él puede ver, que nadie puede modificar y que se conserva aunque des de baja tu cuenta, como constancia de accesos a la historia clínica (Ley 26.529).'],
  ['Dónde se guardan', 'En Firebase (Google Cloud), un servicio de terceros cuyos servidores pueden estar fuera de la Argentina. Al registrarte prestás consentimiento expreso para esa transferencia internacional (art. 12). Los datos viajan cifrados (HTTPS) y el proveedor los cifra en sus servidores; no es un cifrado "de punta a punta": el consultorio y el proveedor técnico podrían acceder bajo las reglas de seguridad publicadas.'],
  ...(CONFIG.complementos ? [['Análisis con inteligencia artificial', 'Si tu médico lo pide, la app envía a la IA que configuró el consultorio —Anthropic (Claude, Estados Unidos) o DeepSeek (China)— una copia de tu ficha SIN nombre, DNI, correo ni fecha de nacimiento (solo edad, sexo, medidas, enfermedades, medicación y análisis) para obtener una segunda opinión de apoyo. El resultado lo revisa tu médico; la IA no decide tu tratamiento. Anthropic no usa esos datos para entrenar sus modelos. China no figura entre los países con protección de datos adecuada para la Argentina: por eso esa transferencia solo se hace con tu consentimiento expreso (art. 12 de la Ley 25.326), y la copia no lleva nada que te identifique. El resumen de tu estudio de endoscopia, si está activo, se hace siempre con Anthropic.']] : []),
  ['Estudios médicos', `No se guardan dentro de la app ni en tu equipo: quedan en la base y se traen solo cuando los abrís. Desde la primera vez que los abrís o los descargás quedan disponibles ${CONFIG.horasTrasDescarga} horas más; cumplido ese plazo la base deja de entregarlos y se borran definitivamente en el siguiente borrado programado (corre cada hora). También se borran a la ${CONFIG.maxDescargas}.ª descarga. Si nunca los abrís, se borran a los ${CONFIG.diasRetencionMaxima} días. 24 horas antes de que se borre un estudio te mandamos un correo (sin datos del estudio). Si decidís compartir un estudio con otro médico, el archivo se cifra en tu teléfono con una contraseña que no guardamos: quien tenga el enlace y la contraseña puede verlo y descargarlo hasta que venza (como máximo 3 días, o antes si lo anulás) y después se borra; queda registrado cuándo lo creaste y cuándo se abrió. El original queda en la historia clínica del prestador, que la conserva al menos 10 años (Ley 26.529, art. 18).`],
  ['Cuánto tiempo', 'Si creás la cuenta y no terminás de pedir el turno, lo que cargaste se guarda 2 horas desde lo último que completaste (30 días si la app te dio órdenes de estudios previos) y se borra solo en la siguiente limpieza, que corre cada hora. No se borra si ya tenés o tuviste un turno, estudios, un informe, mensajes, un pedido sobre tus datos o un lugar en la lista de espera, o si el consultorio verificó tu identidad o cargó algo en tu ficha. En esos casos tu ficha se conserva mientras tengas cuenta. Si pedís la baja, se suprimen tus datos de la app salvo lo que el consultorio deba conservar como historia clínica por obligación legal.'],
  ['Tus derechos', `Acceso (gratis cada 6 meses, respuesta en 10 días corridos), rectificación, actualización y supresión (respuesta en 5 días hábiles), y revocar tu consentimiento (arts. 14 a 16). Podés descargar tus datos y hacer pedidos desde Privacidad, o escribir a ${CONFIG.contacto}. ${ACCESO}`],
  ['Turnos de endoscopia', 'Para darte un turno guardamos tu cobertura y número de afiliado, teléfono, acompañante, los motivos del estudio, si se va a buscar Helicobacter pylori, antecedentes relevantes para la sedación y la preparación (también si tenés una colostomía y de qué tipo), las fechas de tu prequirúrgico, el consentimiento informado con tu firma, la orden médica si la subís y la fecha sugerida para el próximo control (los informes que se cargaron en Metria hasta diciembre de 2026 se conservan). Las órdenes del prequirúrgico se emiten con la firma del médico actuante. Te mandamos por correo el ticket, la preparación, las recomendaciones y el consentimiento. La orden médica se convierte en tu equipo en una imagen liviana (menos de 300 KB) antes de subirla; la app no guarda copia en tu teléfono ni en tu computadora, la ven solo vos y los profesionales del consultorio, y se borra si la quitás, si se cancela el turno o sola 7 días después de la fecha del turno. Con el código del ticket (o su QR) cualquiera que lo tenga puede ver solo el estado del turno (y si ya está autorizado); con la clave del sector, Admisión y Egresos ve además tu nombre y los últimos 3 números de tu DNI para autorizar el estudio, el tipo de estudio, la fecha y la hora, sin tu nombre ni DNI: no lo compartas. Si el servidor tiene IA configurada, se manda a Anthropic una descripción SIN nombre, DNI ni correo (estudio, edad, sexo y antecedentes) para explicarte la preparación con palabras simples. 48 horas antes del estudio te mandamos un recordatorio por correo. Si te anotás en la lista de espera, guardamos el estudio que esperás y te ofrecemos por correo los lugares que se liberan (tenés 12 horas para tomarlos). El turno lo confirma tu médico: antes de que te llegue la confirmación revisa la preparación y puede ajustarla. Si tu turno cambia, se suspende o se cancela, te avisamos por correo, con el motivo si el consultorio lo escribió; ese motivo también se ve con el código del turno. Las órdenes del prequirúrgico te llegan solas por correo (una por PDF, con tu nombre, DNI y cobertura); el consultorio guarda una copia 30 días para poder reenviártelas y después se borra sola. En la lista de espera otros pacientes solo ven un puesto y una fecha, nunca tu nombre. Al firmar el consentimiento (con el dedo, el lápiz, el mouse o escribiendo tu nombre) se guarda una huella digital (SHA-256) del texto y la firma, y el servidor del consultorio conserva una copia de esa huella con la fecha y la hora, para poder probar que el documento no se modificó. Si cancelás con menos de 48 horas, guardamos si fue por una razón médica y la que escribas, para que la vea tu médico. Al mismo consentimiento se suman la firma de tu médico y la tuya de puño y letra el día del estudio, con el número de DNI que mostraste y quién lo verificó (si firma un representante o familiar, su nombre, DNI y vínculo).'],
  ['Resultado de la biopsia', 'Si en tu endoscopía se tomaron muestras, guardamos tu nombre, DNI, correo, la fecha y el tipo de estudio para recordarte por correo que retires el resultado (a los 25 y a los 30 días). El correo no dice ningún diagnóstico y trae un enlace personal que pide tu DNI. Si nos mandás el informe del laboratorio, la app lo lee en tu equipo para comprobar que el DNI, el nombre y el apellido sean los tuyos: ese texto no se guarda ni se envía; para leer una foto baja el programa lector de un servicio público (jsDelivr), que no recibe tu informe. Las hojas las ven solo los médicos autorizados y se borran de Metria 7 días después de que tu médico las resuelve; el registro, a los 30 días. Si nunca lo mandás, el registro se borra a los 180 días, y si lo mandaste y nadie lo cerró, a los 365. La copia que tu médico suma a tu informe queda en LUMEN como parte del informe. Este texto es un modelo, a revisar por un abogado matriculado.'],
  ['Receta de la preparación', 'Si te vas a hacer una colonoscopia guardamos la receta de la preparación: número, medicamento, cobertura, médico y las fechas en que se emitió, tu médico la transcribió, la abriste y avisaste que la compraste. Sale con la firma que tu médico autorizó y se elige según los antecedentes, la edad y los remedios que cargaste al pedir el turno. La ven solo vos y los profesionales del consultorio, y viaja con el correo del turno. Si es de OSEF, guardamos además su número y el archivo, que se borra solo 7 días después del turno; el renglón del registro queda mientras tengas cuenta.'],
  ['Google Calendar', 'Si tocás el botón para agendar, se abre Google Calendar con un recordatorio ya escrito: solo lleva la sigla del estudio (VEDA o VCC) y la fecha, nunca tu nombre, tu DNI, tus síntomas ni lo que mostró el estudio. Se guarda en tu cuenta de Google solo si vos tocás «Guardar», y podés cambiarlo o borrarlo ahí. Metria no entra a tu calendario.'],
  ['Cómo se ingresa', `Pacientes: sin contraseña, con el código del correo y tu DNI. Cada ingreso pide un código de 6 números que se envía a tu correo desde la cuenta de Google del consultorio (vence a los ${CONFIG.minutosCodigo} minutos, sirve una sola vez y se guarda cifrado) y después tu DNI, que el servidor del consultorio compara con el de tu ficha (no se guarda ninguna contraseña ni PIN; los PIN creados antes de la versión 1.6.2 se borran al entrar). Tras 5 intentos fallidos hay que pedir otro código y tras 10 seguidos el ingreso se bloquea 15 minutos. Profesionales: correo verificado, contraseña de al menos 12 caracteres y autorización del coordinador, que verifica la matrícula; sin esa autorización no pueden ver ningún dato.`],
  ['Seguridad', `Reglas de acceso por persona en la base, cierre de sesión por ${CONFIG.minutosInactividad} minutos de inactividad, registro de accesos y borrado automático de estudios (art. 9 y Resolución AAIP 47/2018). Si ocurriera un incidente de seguridad, se notificará a los afectados y a la AAIP.`],
  ['Autoridad de control', AAIP],
];

export const TERMINOS = () => [
  ['Qué es la app', `${CONFIG.app} es una plataforma de turnos médicos de endoscopia digestiva y de seguimiento de controles (endoscopia alta y colonoscopia), que además te permite retirar tus estudios. Con lo que respondés sobre tu salud calcula, para el equipo médico, un riesgo orientativo del estudio y de la sedación, según guías publicadas (ASA, ESGE, BSG, AHA/ACC).`],
  ['No reemplaza la consulta', AVISO_MEDICO.largo],
  ['Panel de próximo control', 'El panel que calcula cuándo repetir la endoscopía o la colonoscopía está realizado con inteligencia artificial y se basa en guías médicas publicadas. Es solo una orientación, puede equivocarse y no reemplaza la consulta con tu médico, que es quien decide. Al usarlo, aceptás estas condiciones. No guarda lo que marcás.'],
  ['Mensajes con el consultorio', 'Son solo para dudas administrativas (turnos, órdenes, papeles, horarios). No son una consulta médica ni una teleconsulta: por ese medio no se diagnostica, no se indican ni se cambian tratamientos y no se interpretan estudios (Leyes 17.132 y 27.553). La respuesta no es inmediata y no hay un plazo garantizado. Ante una urgencia, andá a una guardia o llamá al 107.'],
  ['Consentimiento informado', 'El consentimiento que firmás en la app informa sobre el estudio, sus riesgos y alternativas (Ley 26.529, arts. 5 a 7, y Código Civil y Comercial, art. 59). Podés hacer todas las preguntas que necesites antes del estudio y revocarlo en cualquier momento antes de que se realice.'],
  ['Medicación', 'La app no indica medicamentos por sí sola. «Tratamiento sugerido» es una copia de lo que figura en el informe de tu endoscopía, o del cambio que haya hecho tu médico: es quien decide la indicación y la dosis. La única receta que genera Metria es la de la preparación para la colonoscopia: sale recién cuando tu médico confirma el turno, con la firma que él autorizó, y no reemplaza a la receta de su recetario o de tu obra social, que la farmacia puede pedirte (Ley 27.553). Nunca te automediques.'],
  ['Historia clínica', 'La app no es la historia clínica oficial (Ley 26.529): el original queda en el consultorio. La app es un canal para que veas tus datos y retires tus estudios.'],
  ['Tu cuenta', 'Es personal: no compartas los códigos que te llegan ni tu contraseña (profesionales). Avisá enseguida si sospechás que alguien entró a tu cuenta o a tu correo.'],
  ['Ley aplicable', 'Estos términos y la política de privacidad se rigen por las leyes de la República Argentina y de la Provincia de Tierra del Fuego, Antártida e Islas del Atlántico Sur.'],
  ['Profesionales', 'Los profesionales declaran estar matriculados, usan la app bajo su responsabilidad profesional y se comprometen a la confidencialidad y al secreto profesional. El coordinador médico verifica la matrícula y autoriza a cada uno antes de que pueda entrar.'],
];

export function verTexto(titulo, secciones) {
  const m = modal({
    titulo, ancho: 720, clase: 'modal--texto',
    cuerpo: h('div.texto-legal',
      ...secciones.map(([t, p]) => h('section', h('h4', t), h('p', p)))),
    acciones: [h('button.btn.btn--primario', { onclick: () => m.cerrar() }, 'Entendido')],
  });
}

/* ---------- Vista de Privacidad del paciente ---------- */
const ACCIONES = {
  'alta-cuenta': 'Creó la cuenta', subio: 'Subió un estudio', abrio: 'Abrió un estudio', descargo: 'Descargó un estudio',
  borro: 'Borró un estudio', 'borrado-automatico': 'Borrado automático por vencimiento', plan: 'Indicó o actualizó el plan',
  'verifico-identidad': 'Verificó la identidad', 'quito-verificacion': 'Quitó la verificación',
  'turno-endoscopia': 'Pidió un turno de endoscopia', 'entrego-receta': 'Se emitió la receta de tu preparación', 'descargo-receta': 'Abriste la receta de la preparación', 'vio-receta': 'Abrió la receta de tu preparación', 'vio-orden-medica': 'Abrió tu orden médica', 'orden-prequirurgico': 'Se emitieron órdenes del prequirúrgico', 'cambio-tratamiento': 'Cambió el tratamiento sugerido', 'cambio-textos': 'Editó los textos del riesgo o la prioridad de tu estudio', 'informe-endoscopia': 'Cargó el informe de la endoscopia', 'edito-datos': 'Editó los datos personales', 'baja-paciente': 'Dio de baja la cuenta',
};

/* 25-12-2026 · El historial viene cerrado: se trae de la base recién al abrirlo, de a 20 y una sola vez. Al salir de Privacidad se olvida. */
const POR_VEZ = 20, ACC = { abierto: false, filas: [], mas: false, estado: '' };
export const olvidarAccesos = () => { ACC.abierto = false; ACC.filas = []; ACC.mas = false; ACC.estado = ''; };
function historialAccesos({ uid, estudios, quien }) {
  const titulos = Object.fromEntries(Object.entries(estudios || {}).map(([k, m]) => [k, m.titulo]));
  const cuerpo = h('div.plegable-cuerpo', { 'aria-live': 'polite' });
  const fila = ([, r]) => h('li', h('span.aud-ico', icono(r.accion === 'descargo' ? 'bajar' : r.accion === 'abrio' ? 'ojo' : r.accion?.startsWith('borr') ? 'basura' : 'info', { tam: 16 })),
    h('div', h('strong', ACCIONES[r.accion] || r.accion), h('small', `${quien(r.quien)}${r.estudio && titulos[r.estudio] ? ' · ' + titulos[r.estudio] : ''}`)), h('time', fechaHora(r.cuando)));
  const pintar = () => cuerpo.replaceChildren(...[
    ACC.filas.length ? h('ul.auditoria', ...ACC.filas.map(fila)) : ACC.estado === 'listo' ? vacio('ojo', 'Sin registros', '') : null,
    ACC.estado === 'trayendo' ? cargando('Buscando…') : null,
    ACC.estado === 'error' ? h('p', 'No se pudo traer el historial. Revisá la conexión.') : null,
    ACC.estado === 'error' || (ACC.estado === 'listo' && ACC.mas) ? h('div.botones', h('button.btn.btn--suave', { type: 'button', onclick: traer }, ACC.estado === 'error' ? 'Probar de nuevo' : 'Ver anteriores')) : null,
  ].filter(Boolean));
  async function traer() {
    if (ACC.estado === 'trayendo') return;
    ACC.estado = 'trayendo'; pintar();
    const antes = ACC.filas.map(([k]) => k).sort()[0] || null; // la más vieja que ya se trajo
    try {
      const v = Object.entries((await backend().leerUltimos(`auditoria/${uid}`, POR_VEZ + 1, antes)) || {}).sort(([a], [b]) => (a < b ? 1 : -1));
      if (!ACC.abierto) return; // lo cerró o se fue mientras llegaba
      ACC.mas = v.length > POR_VEZ; ACC.filas = [...ACC.filas, ...v.slice(0, POR_VEZ)].sort((a, b) => b[1].cuando - a[1].cuando); ACC.estado = 'listo';
    } catch (e) { console.warn('Historial', e); if (!ACC.abierto) return; ACC.estado = 'error'; }
    (document.querySelector('.accesos-pac')?.pintar || pintar)();
  }
  const el = h('details.plegable.movs.accesos-pac', { open: ACC.abierto, ontoggle: () => {
    if (el.open === ACC.abierto) return;
    if (el.open) { ACC.abierto = true; traer(); } else { olvidarAccesos(); pintar(); }
  } }, h('summary', h('span', 'Historial de accesos', h('small', 'Quién miró o cambió tus datos, y cuándo')), icono('chevronAbajo', { tam: 18 })), cuerpo);
  el.pintar = pintar; // si la pantalla se redibujó mientras llegaban los datos, se pinta la nueva
  pintar();
  return el;
}

export function vistaPrivacidad({ uid, perfil, estudios, medicos = {} }) {
  const B = backend();
  const quien = (q) => (q === uid ? 'Vos' : q === 'sistema' ? 'Sistema (borrado programado)' : medicos[q] ? `${medicos[q].nombre} ${medicos[q].apellido}` : 'Profesional del consultorio');
  const pedir = async (tipo, titulo, ayuda) => {
    const ta = h('textarea', { rows: 4, maxlength: 1000, placeholder: ayuda, 'aria-label': titulo });
    const ok = await new Promise((res) => {
      const m = modal({ titulo, ancho: 520, cuerpo: h('div', h('p.ayuda', 'Tu pedido le llega al consultorio. Te responden por correo en los plazos de la ley.'), ta), alCerrar: (v) => res(v),
        acciones: [h('button.btn.btn--suave', { onclick: () => m.cerrar(false) }, 'Cancelar'), h('button.btn.btn--primario', { onclick: () => m.cerrar(true) }, 'Enviar pedido')] });
    });
    if (!ok) return;
    try { await solicitar(uid, tipo, ta.value); toast('Pedido enviado', 'ok'); } catch { toast('No se pudo enviar el pedido', 'error'); }
  };

  return h('div.seccion',
    heroe('privacidad', 'Privacidad y seguridad', 'Tus datos de salud son tuyos. Acá ves quién accedió y ejercés tus derechos.'),
    h('div.grid-3',
      bloque('usuarios', 'Quién ve tus datos', 'Vos y los profesionales habilitados del consultorio, con secreto profesional.'),
      bloque('candado', 'Cómo se protegen', 'Correo verificado, reglas por persona en la base, cierre por inactividad y registro de accesos.'),
      bloque('reloj', 'Cuándo se borran', `Los estudios, ${CONFIG.horasTrasDescarga} h después de abrirlos o descargarlos (o a los ${CONFIG.diasRetencionMaxima} días).`)),
    tarjeta('Tus derechos (Ley 25.326)', { icono: 'escudo' },
      h('div.derechos',
        h('button.derecho', { type: 'button', onclick: async (ev) => {
          const b = ev.currentTarget, txt = b.querySelector('small');
          b.disabled = true; txt.textContent = 'Armando el PDF…';
          try { await (await import('./copia-datos.js')).descargarCopia(uid, ACCIONES, quien); toast('Se descargó el PDF con tus datos', 'ok'); }
          catch (e) { console.error(e); toast('No se pudo armar la copia. Revisá la conexión y probá de nuevo.', 'error', 6000); }
          b.disabled = false; txt.textContent = 'Descargá una copia de tus datos en PDF';
        } }, icono('bajar', { tam: 22 }), h('strong', 'Acceso'), h('small', 'Descargá una copia de tus datos en PDF')),
        h('button.derecho', { type: 'button', onclick: () => pedir('rectificacion', 'Pedir una corrección', 'Ej.: mi DNI está mal, es 12.345.678') }, icono('editar', { tam: 22 }), h('strong', 'Rectificación'), h('small', 'Corregir un dato que no podés editar')),
        h('button.derecho', { type: 'button', onclick: () => pedir('baja', 'Pedir la baja', 'Contanos si querés borrar toda tu cuenta o algún dato en particular') }, icono('basura', { tam: 22 }), h('strong', 'Supresión'), h('small', 'Pedir la baja de tus datos')),
        h('button.derecho', { type: 'button', onclick: () => pedir('revocacion', 'Revocar el consentimiento', 'Indicá qué consentimiento querés revocar') }, icono('x', { tam: 22 }), h('strong', 'Revocación'), h('small', 'Retirar tu consentimiento'))),
      h('p.ayuda', `Consentimiento aceptado el ${fechaHora(perfil.consentimiento?.fecha)} (versión ${perfil.consentimiento?.version || VERSION_CONSENTIMIENTO}).`)),
    historialAccesos({ uid, estudios, quien }),
    tarjeta('Cómo entrás', { icono: 'candado' },
      h('p', 'Tu cuenta no tiene contraseña que recordar ni que se pueda perder: cada vez que entrás te mandamos un código de 6 números a ', h('strong', perfil.email || 'tu correo'), '.'),
      h('ul.lista.lista--chica',
        h('li', `Vence a los ${CONFIG.minutosCodigo} minutos y sirve una sola vez: el próximo ingreso usa uno nuevo.`),
        h('li', 'Nadie del consultorio lo conoce ni te lo va a pedir.'),
        h('li', 'Para cambiar el correo, pedilo con «Rectificación» (arriba).'))),
    tarjeta('Documentos', { icono: 'texto' },
      h('div.botones', h('button.btn.btn--suave', { type: 'button', onclick: () => verTexto('Política de privacidad', POLITICA()) }, 'Política de privacidad'),
        h('button.btn.btn--suave', { type: 'button', onclick: () => verTexto('Términos de uso', TERMINOS()) }, 'Términos de uso')),
      h('p.ayuda.legal-pie', AAIP)));
}

const bloque = (ic, t, d) => h('div.bloque-priv', h('span', icono(ic, { tam: 22 })), h('strong', t), h('small', d));

/** Cambio de correo (solo profesionales). */
export function cambioCorreo(perfil) {
  const B = backend();
  if (B.modo === 'demo' && !B.usuario()?.uid?.startsWith('u')) return h('p.ayuda', `${perfil.email} · Las cuentas de ejemplo de la demo no se pueden modificar.`);
  const nuevo = h('input', { type: 'email', autocomplete: 'email', 'aria-label': 'Correo nuevo' });
  const clave = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Contraseña actual' });
  const btn = h('button.btn.btn--primario', { type: 'button' }, 'Cambiar correo');
  btn.onclick = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(nuevo.value.trim())) { toast('Revisá el correo nuevo', 'error'); return; }
    if (perfil.titular && !(await confirmar({ titulo: 'Sos el coordinador', texto: 'El rol de coordinador está atado a tu correo actual. Si lo cambiás, hay que actualizarlo también en las reglas de Firebase y en js/config.js; si no, dejás de ser coordinador.', si: 'Cambiar igual', peligro: true }))) return;
    btn.disabled = true;
    try {
      const r = await B.cambiarCorreo(clave.value, nuevo.value.trim());
      toast(r?.inmediato ? 'Correo actualizado' : 'Te mandamos un enlace al correo nuevo: el cambio se aplica cuando lo abrís.', 'ok', 7000);
      nuevo.value = clave.value = '';
    } catch (e) { toast(e.code === 'auth/email-already-in-use' ? 'Ese correo ya está en uso' : 'La contraseña no es correcta', 'error'); }
    finally { btn.disabled = false; }
  };
  return h('div', h('p.ayuda', `Correo actual: ${perfil.email}`),
    h('div.grid-form', h('div.campo', h('label', 'Correo nuevo'), nuevo), h('div.campo', h('label', 'Contraseña actual'), clave), h('div.campo', h('label', '\u00a0'), btn)));
}

export function cambioClave() {
  const B = backend();
  if (B.modo === 'demo' && !B.usuario()?.uid?.startsWith('u')) return h('p.ayuda', 'Las cuentas de ejemplo de la demo no tienen contraseña.');
  const act = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Contraseña actual' });
  const nue = h('input', { type: 'password', autocomplete: 'new-password', minlength: 10, 'aria-label': 'Nueva contraseña' });
  const btn = h('button.btn.btn--primario', { type: 'button' }, 'Cambiar contraseña');
  btn.onclick = async () => {
    if (nue.value.length < 10) { toast('La nueva contraseña debe tener al menos 10 caracteres', 'error'); return; }
    btn.disabled = true;
    try { await B.cambiarClave(act.value, nue.value); act.value = nue.value = ''; toast('Contraseña actualizada', 'ok'); }
    catch { toast('La contraseña actual no es correcta', 'error'); }
    finally { btn.disabled = false; }
  };
  return h('div.grid-form', h('div.campo', h('label', 'Contraseña actual'), act), h('div.campo', h('label', 'Nueva contraseña'), nue, fuerzaClave(nue)), h('div.campo', h('label', ' '), btn));
}

export { AAIP, plegable, aviso, confirmar, campo };
