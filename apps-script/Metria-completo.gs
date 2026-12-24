/**
 * METRIA — servidor completo en UN solo archivo (pegar entero en Código.gs).
 * Junta Purga.gs (borrado programado y acceso a la base) + Codigos.gs (códigos, DNI,
 * turnos de endoscopia, correos, recordatorios, lista de espera e IA).
 * Si en el proyecto hay otro archivo .gs con código viejo, hay que BORRARLO:
 * dos archivos con el mismo código dan error "already been declared".
 */

/**
 * Metria - borrado programado de estudios vencidos
 * ------------------------------------------------
 * Corre cada hora en Google Apps Script (gratis, sin plan Blaze).
 * Borra de la base los estudios descargados hace mas de 72 h y los que
 * nunca se abrieron y tienen mas de 30 dias, o llegaron a 3 descargas. Deja constancia en el
 * registro de accesos del paciente (sin datos clinicos).
 *
 * Usa el permiso de la cuenta de Google duena del proyecto de Firebase
 * (token OAuth): no hace falta guardar ninguna clave secreta.
 *
 * Va en el mismo proyecto que Codigos.gs. Instalacion: ver INSTALAR.md, paso 7.
 */

// Completar con la URL de la Realtime Database (la misma de js/config.js)
const DB = 'https://metria-e08ce-default-rtdb.firebaseio.com';
const HORAS_TRAS_DESCARGA = 72;
const DIAS_RETENCION = 30;          // nunca abiertos: 30 dias (Claudio, 18-11-2026; antes 90)
const MAX_DESCARGAS = 3;           // a la 3.a descarga el estudio vence

function api_(ruta, metodo, cuerpo) {
  const r = UrlFetchApp.fetch(DB + '/' + ruta + '.json?access_token=' + ScriptApp.getOAuthToken(), {
    method: metodo || 'get',
    contentType: 'application/json',
    payload: cuerpo ? JSON.stringify(cuerpo) : undefined,
    muteHttpExceptions: true,
  });
  if (r.getResponseCode() >= 300) throw new Error(ruta.split('/')[0] + ': HTTP ' + r.getResponseCode());
  return JSON.parse(r.getContentText() || 'null');
}

function venceEstudio_(m) {
  const porDescarga = m.descargadoEn ? m.descargadoEn + HORAS_TRAS_DESCARGA * 3600000 : Infinity;
  const porRetencion = (m.subidoEn || 0) + DIAS_RETENCION * 86400000;
  const porCupo = (m.descargas || 0) >= MAX_DESCARGAS ? 0 : Infinity;   // a la 3.a descarga vence en el acto
  return Math.min(porDescarga, porRetencion, porCupo);
}

function purgar() {
  const ahora = Date.now();
  const estudios = api_('estudios') || {};
  const avisos = api_('estudiosAviso') || {};
  let borrados = 0, avisados = 0;
  Object.keys(estudios).forEach(function (pac) {
    Object.keys(estudios[pac] || {}).forEach(function (id) {
      const m = estudios[pac][id];
      const vence = venceEstudio_(m);
      if (vence > ahora) {
        // Correo 24 h antes del borrado (una sola vez por estudio), 18-11-2026
        if (vence - ahora <= 24 * 3600000 && !(avisos[pac] && avisos[pac][id])) {
          try { if (avisoBorrado_(pac, id, m, vence)) avisados++; } catch (e) { console.error('Aviso de borrado', e); }
        }
        return;
      }
      api_('estudiosVenc/' + pac + '/' + id, 'delete');
      api_('estudiosArchivos/' + pac + '/' + id, 'delete');
      api_('estudios/' + pac + '/' + id, 'delete');
      api_('estudiosAviso/' + pac + '/' + id, 'delete');
      api_('auditoria/' + pac, 'post', { quien: 'sistema', accion: 'borrado-automatico', estudio: id, cuando: { '.sv': 'timestamp' } });
      historialSistema_(pac, id, m);   // historial general del coordinador (18-11-2026)
      delete estudios[pac][id];        // asi sus enlaces compartidos se borran en esta misma vuelta
      borrados++;
    });
  });
  // Avisos de estudios que ya no existen (borrados a mano o por la baja del paciente)
  Object.keys(avisos).forEach(function (pac) {
    Object.keys(avisos[pac] || {}).forEach(function (id) { if (!(estudios[pac] && estudios[pac][id])) api_('estudiosAviso/' + pac + '/' + id, 'delete'); });
  });
  console.log('Estudios vencidos borrados: ' + borrados + ' · avisos de borrado: ' + avisados);
  try { purgarCompartidos_(estudios); } catch (e) { console.error('Compartidos', e); }   // enlaces para otro medico vencidos
  try { purgarLecturas_(estudios); } catch (e) { console.error('Lecturas IA', e); }      // lecturas con IA: se borran con su estudio (Codigos.gs)
  limpiarCodigos_();      // codigos de ingreso vencidos (Codigos.gs)
  avisarCoordinador_();   // profesionales nuevos esperando autorizacion (Codigos.gs)
  try { mandarPendientes_(); } catch (e) { console.error('Correos pendientes', e); }
  try { recordatoriosEndo_(); } catch (e) { console.error('Recordatorios', e); }   // 48 h antes del turno (Codigos.gs)
  try { avisarEspera_(); } catch (e) { console.error('Lista de espera', e); }       // lugares liberados (Codigos.gs)
  try { purgarOrdenes_(); } catch (e) { console.error('Ordenes', e); }         // ordenes enviadas: 30 dias (Codigos.gs)
  try { purgarSinTerminar_(); } catch (e) { console.error('Pedidos sin terminar', e); }   // 2 h, o 30 dias con ordenes (Codigos.gs)
  try { avisosSeguimiento_(); } catch (e) { console.error('Seguimiento', e); }   // 30 dias antes de cada control de VEDA/VCC
}

/** Correo al paciente: su estudio se borra en menos de 24 h. Sin datos clinicos (ni el titulo del estudio). */
function avisoBorrado_(pac, id, m, vence) {
  const email = correoPaciente_(pac);
  if (!email || !cupoCorreo_()) return false;
  const app = PropertiesService.getScriptProperties().getProperty('APP_URL') || '';
  const cuando = Utilities.formatDate(new Date(vence), ZONA, "d/MM 'a las' HH:mm");
  const cargado = Utilities.formatDate(new Date(m.subidoEn || Date.now()), ZONA, 'd/MM/yyyy');
  const nunca = !m.descargadoEn;
  const html = '<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;padding:20px;background:#fff7ed;border-radius:18px">' +
    '<div style="border-radius:16px;padding:18px;color:#fff;background:#f59e0b;background-image:linear-gradient(135deg,#f59e0b,#f97316)">' +
    '<div style="font-size:12px;letter-spacing:3px;font-weight:bold">TUS ESTUDIOS · METRIA</div>' +
    '<div style="font-size:22px;font-weight:bold;margin:8px 0">Un estudio tuyo se borra en menos de 24 horas</div>' +
    '<div style="font-size:15px">Se borra el ' + esc_(cuando) + ' h</div></div>' +
    '<p style="color:#334155;font-size:14px">' + (nunca ? 'Tu médico te cargó un estudio el ' + esc_(cargado) + ' y todavía no lo abriste.' : 'Es un estudio que ya abriste.') +
    ' Por seguridad, los estudios se borran solos de la app. <strong>Entrá, descargalo y guardalo</strong> en tu teléfono o computadora.</p>' +
    (app ? '<p><a href="' + esc_(app) + '" style="display:inline-block;padding:10px 16px;border-radius:99px;background:#f97316;color:#fff;text-decoration:none;font-weight:bold">Abrir Metria</a></p>' : '') +
    '<p style="color:#64748b;font-size:12px">Si ya lo guardaste, no tenés que hacer nada. El original queda en la historia clínica de tu médico.</p></div>';
  api_('estudiosAviso/' + pac + '/' + id, 'put', Date.now());   // una sola vez por estudio
  MailApp.sendEmail({ to: email, name: 'Metria', subject: 'Un estudio tuyo se borra de Metria el ' + cuando + ' h', htmlBody: html, body: 'Un estudio tuyo se borra de Metria el ' + cuando + ' h. Entra, descargalo y guardalo. ' + app });
  return true;
}

/** Enlaces para otro medico: se borran al vencer o si el estudio ya no existe. */
function purgarCompartidos_(estudios) {
  const comp = api_('compartidos', 'get') || {};
  const ahora = Date.now();
  let n = 0;
  Object.keys(comp).forEach(function (tok) {
    const c = comp[tok] || {};
    const sigue = c.vence > ahora && c.pac && c.estudio && estudios[c.pac] && estudios[c.pac][c.estudio];
    if (sigue && c.listo) return;
    if (sigue && !c.listo && (c.creado || 0) > ahora - 3600000) return; // se esta subiendo
    if (c.listo && c.pac) {
      const nv = Object.keys(c.vistas || {}).length;
      const est = (estudios[c.pac] && estudios[c.pac][c.estudio]) || {};
      if (!(c.pac in NOMBRES_PAC_)) { const p = api_('pacientes/' + c.pac + '/perfil') || {}; NOMBRES_PAC_[c.pac] = [p.apellido, p.nombre].filter(String).join(', ') + (p.dni ? ' \u00b7 DNI ' + p.dni : ''); }
      const reg = { quien: 'sistema', nombre: 'Sistema', rol: 'sistema', accion: 'enlace-vencio', pac: c.pac, estudio: c.estudio || null, cuando: { '.sv': 'timestamp' },
        estudioTitulo: String(est.titulo || api_('compartidosPac/' + c.pac + '/' + tok + '/titulo') || 'Estudio').slice(0, 120), detalle: 'el otro m\u00e9dico lo abri\u00f3 ' + nv + (nv === 1 ? ' vez' : ' veces') };
      if (NOMBRES_PAC_[c.pac]) reg.pacNombre = NOMBRES_PAC_[c.pac];
      try { api_('historial', 'post', reg); } catch (e) { console.error('Historial compartido', e); }
    }
    api_('compartidosArchivos/' + tok, 'delete');
    api_('compartidos/' + tok, 'delete');
    if (c.pac) api_('compartidosPac/' + c.pac + '/' + tok, 'delete');
    n++;
  });
  if (n) console.log('Enlaces compartidos vencidos borrados: ' + n);
}

/** Historial general: el borrado automatico queda con el nombre del paciente y el titulo del estudio. */
const NOMBRES_PAC_ = {};
function historialSistema_(pac, id, m) {
  try {
    if (!(pac in NOMBRES_PAC_)) {
      const p = api_('pacientes/' + pac + '/perfil') || {};
      NOMBRES_PAC_[pac] = [p.apellido, p.nombre].filter(String).join(', ') + (p.dni ? ' \u00b7 DNI ' + p.dni : '');
    }
    const reg = { quien: 'sistema', nombre: 'Borrado autom\u00e1tico', rol: 'sistema', accion: 'borrado-automatico', pac: pac, estudio: id, cuando: { '.sv': 'timestamp' } };
    if (NOMBRES_PAC_[pac]) reg.pacNombre = NOMBRES_PAC_[pac];
    if (m && m.titulo) reg.estudioTitulo = String(m.titulo).slice(0, 120);
    api_('historial', 'post', reg);
  } catch (e) { console.error('Historial', e); }
}

/** Ejecutar UNA vez: programa purgar() cada hora. */
function instalarReloj() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('purgar').timeBased().everyHours(1).create();
  console.log('Listo: el borrado corre cada hora.');
}


/**
 * Metria - codigos de ingreso de pacientes y avisos al coordinador
 * -----------------------------------------------------------------
 * Va en el MISMO proyecto de Apps Script que Purga.gs (usa DB y api_).
 * Se publica como aplicacion web: Ejecutar como "Yo", acceso "Cualquier usuario".
 *
 * Pacientes (sin contrasena):
 *   pedir      -> genera un codigo de 6 numeros, guarda SOLO su hash en /codigos y lo manda por correo.
 *   verificar  -> si el codigo es correcto, lo borra y devuelve un token de Firebase (uid "pac_...").
 * Profesionales:
 *   avisoProfesional -> manda un correo al coordinador con los profesionales que esperan su OK
 *                      (los lee de la base: no confia en lo que mande la app).
 *
 * Propiedades del script (Configuracion del proyecto -> Propiedades del script):
 *   SA_EMAIL    client_email de la cuenta de servicio de Firebase
 *   SA_KEY      private_key de esa cuenta (con los \n tal cual vienen en el JSON)
 *   COORD_EMAIL correo del coordinador
 *   APP_URL     direccion publica de la app (para el enlace del aviso)
 *   FIREBASE_API_KEY  apiKey de js/config.js (para verificar quien pide el analisis con IA)
 *   ANTHROPIC_API_KEY clave de la API de Anthropic (opcional: activa la segunda opinion con IA y el resumen del estudio)
 *   DEEPSEEK_API_KEY  clave de la API de DeepSeek (opcional: segunda opinion del medico con DeepSeek; los datos van a China)
 *   IA_PROVEEDOR      'deepseek' o 'anthropic': quien hace la segunda opinion si estan las dos claves (sin esto: Anthropic)
 */

const MINUTOS_CODIGO = 10;
const MAX_INTENTOS = 5;
const MAX_POR_HORA = 5;          // codigos por correo por hora
const ZONA = 'America/Argentina/Buenos_Aires';

function doPost(e) {
  let r;
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.accion === 'pedir') r = pedir_(d);
    else if (d.accion === 'verificar') r = verificar_(d);
    else if (d.accion === 'avisoProfesional') r = avisarCoordinador_();
    else if (d.accion === 'ia') r = ia_(d);
    else if (d.accion === 'dni') r = dni_(d);
    else if (d.accion === 'endoCorreo') r = endoCorreo_(d);
    else if (d.accion === 'endoIA') r = endoIA_(d);
    else if (d.accion === 'endoEspera') r = endoEspera_();
    else if (d.accion === 'endoSello') r = endoSello_(d);
    else if (d.accion === 'claveAdmision') r = guardarClaveAdmision_(d);
    else if (d.accion === 'autorizarAdmision') r = autorizarAdmision_(d);
    else r = { ok: false, error: 'accion' };
  } catch (err) {
    console.error(err);
    r = { ok: false, error: 'servidor' };
  }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput('Metria: servidor de c\u00f3digos activo.');
}

/* ---------- utilidades ---------- */
function sha_(t) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(t), Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
function correo_(d) {
  const e = String(d.email || '').trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 120 ? e : null;
}
function hoy_() { return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd'); }
function b64_(x) {
  const bytes = typeof x === 'string' ? Utilities.newBlob(x).getBytes() : x;
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

/* ---------- pedir codigo ---------- */
function pedir_(d) {
  const email = correo_(d);
  if (!email) return { ok: false, error: 'correo' };
  const k = sha_(email);
  const ahora = Date.now();
  const previo = api_('codigos/' + k) || {};
  const envios = (previo.envios || []).filter(function (t) { return t > ahora - 3600000; });
  if (envios.length && ahora - envios[envios.length - 1] < 55000) return { ok: false, error: 'espera' };
  if (envios.length >= MAX_POR_HORA) return { ok: false, error: 'demasiados' };
  if (!cupoCorreo_('codigo')) return { ok: false, error: 'cupo' };

  // 6 numeros a partir de un UUID (aleatorio seguro)
  const codigo = String(parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 12), 16) % 1000000);
  const seis = ('000000' + codigo).slice(-6);
  api_('codigos/' + k, 'put', { h: sha_(seis + ':' + k), exp: ahora + MINUTOS_CODIGO * 60000, intentos: 0, envios: envios.concat([ahora]) });

  const html =
    '<div style="font-family:Arial,sans-serif;max-width:460px;margin:auto;padding:24px;border-radius:16px;background:#f5f8fb">' +
    '<h2 style="color:#4283aa;margin:0 0 8px">Metria</h2>' +
    '<p style="color:#333">Tu c\u00f3digo de ingreso es:</p>' +
    '<p style="font-size:34px;letter-spacing:10px;font-weight:bold;color:#0f172a;margin:12px 0">' + seis + '</p>' +
    '<p style="color:#555">Vence en ' + MINUTOS_CODIGO + ' minutos y sirve una sola vez.</p>' +
    '<p style="color:#888;font-size:12px">Si no lo pediste, ignor\u00e1 este correo. Nadie del consultorio te lo va a pedir.</p></div>';
  MailApp.sendEmail({
    to: email, name: 'Metria', subject: 'Tu c\u00f3digo de ingreso a Metria',
    body: 'Tu c\u00f3digo de ingreso a Metria es ' + seis + '. Vence en ' + MINUTOS_CODIGO + ' minutos y sirve una sola vez.',
    htmlBody: html,
  });
  return { ok: true };
}

/* ---------- verificar codigo ---------- */
function verificar_(d) {
  const email = correo_(d);
  const codigo = String(d.codigo || '').replace(/\D/g, '');
  if (!email || codigo.length !== 6) return { ok: false, error: 'incorrecto' };
  const k = sha_(email);
  const c = api_('codigos/' + k);
  if (!c || !c.h || c.exp < Date.now()) return { ok: false, error: 'vencido' };
  if (sha_(codigo + ':' + k) !== c.h) {
    const n = (c.intentos || 0) + 1;
    if (n >= MAX_INTENTOS) { api_('codigos/' + k, 'put', { envios: c.envios || [] }); return { ok: false, error: 'bloqueado' }; }
    api_('codigos/' + k + '/intentos', 'put', n);
    return { ok: false, error: 'incorrecto' };
  }
  api_('codigos/' + k, 'put', { envios: c.envios || [] }); // el codigo se borra: sirve una sola vez
  const uid = 'pac_' + k.slice(0, 24);
  // Segundo paso: si el paciente ya tiene ficha con DNI, el token se entrega recien despues del DNI
  const dni = api_('pacientes/' + uid + '/perfil/dni');
  if (dni) {
    const ticket = Utilities.getUuid();
    api_('pinTicket/' + uid, 'put', { h: sha_(ticket), exp: Date.now() + 5 * 60000, intentos: 0 });
    return { ok: true, dni: 'pedir', ticket: ticket };
  }
  return { ok: true, token: tokenFirebase_(uid) }; // paciente nuevo: carga su DNI al completar el alta
}

/* ---------- Segundo paso: el DNI de la ficha (reemplaza al PIN desde la 1.6.2) ----------
   5 errores con el mismo ticket -> hay que pedir otro codigo; 10 errores seguidos -> bloqueo de 15 minutos.
   Los contadores viven en /pines/<uid> (sin datos personales); al entrar bien se borran junto con el PIN viejo. */
function ticketDni_(d) {
  const email = correo_(d);
  if (!email) return { error: 'dni-vencido' };
  const uid = 'pac_' + sha_(email).slice(0, 24);
  const t = api_('pinTicket/' + uid);
  if (!t || t.exp < Date.now() || t.h !== sha_(String(d.ticket || ''))) return { error: 'dni-vencido' };
  return { uid: uid, t: t };
}
function fallaDni_(uid, t) {
  const n = (t.intentos || 0) + 1;
  const fallos = ((api_('pines/' + uid) || {}).fallos || 0) + 1;
  if (fallos >= 10) { api_('pines/' + uid, 'put', { fallos: 0, bloqueo: Date.now() + 15 * 60000 }); api_('pinTicket/' + uid, 'delete'); return 'dni-espera'; }
  api_('pines/' + uid + '/fallos', 'put', fallos);
  if (n >= MAX_INTENTOS) { api_('pinTicket/' + uid, 'delete'); return 'dni-bloqueado'; }
  api_('pinTicket/' + uid + '/intentos', 'put', n);
  return null;
}
function dni_(d) {
  const x = ticketDni_(d);
  if (x.error) return { ok: false, error: x.error };
  const p = api_('pines/' + x.uid) || {};
  if (p.bloqueo && p.bloqueo > Date.now()) return { ok: false, error: 'dni-espera' };
  const dni = String(api_('pacientes/' + x.uid + '/perfil/dni') || '').replace(/\D/g, '');
  if (!dni || dni !== String(d.dni || '').replace(/\D/g, '')) return { ok: false, error: fallaDni_(x.uid, x.t) || 'dni-incorrecto' };
  api_('pinTicket/' + x.uid, 'delete');
  api_('pines/' + x.uid, 'delete');
  return { ok: true, token: tokenFirebase_(x.uid) };
}

/** Token propio de Firebase (custom token) firmado con la cuenta de servicio. */
function tokenFirebase_(uid) {
  const props = PropertiesService.getScriptProperties();
  const sa = props.getProperty('SA_EMAIL');
  const clave = String(props.getProperty('SA_KEY') || '').replace(/\\n/g, '\n');
  const ahora = Math.floor(Date.now() / 1000);
  const cab = b64_(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const cuerpo = b64_(JSON.stringify({
    iss: sa, sub: sa,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
    iat: ahora, exp: ahora + 3600, uid: uid, claims: { pac: true },
  }));
  const firma = b64_(Utilities.computeRsaSha256Signature(cab + '.' + cuerpo, clave));
  return cab + '.' + cuerpo + '.' + firma;
}

/* ---------- aviso al coordinador ---------- */
function avisarCoordinador_() {
  const props = PropertiesService.getScriptProperties();
  const destino = props.getProperty('COORD_EMAIL');
  if (!destino) return { ok: true };
  const estados = api_('medicosEstado') || {};
  const avisados = api_('avisados') || {};
  const nuevos = Object.keys(estados).filter(function (uid) {
    if (estados[uid] !== 'pendiente' || avisados[uid]) return false;
    const m = api_('medicos/' + uid) || {};
    return String(m.email || '').toLowerCase() !== String(destino).toLowerCase(); // el coordinador no se avisa a si mismo
  });
  if (!nuevos.length) return { ok: true };
  const lista = nuevos.map(function (uid) {
    const m = api_('medicos/' + uid) || {};
    return '\u2022 ' + (m.nombre || '') + ' ' + (m.apellido || '') + ' \u2014 ' + ((m.matricula && m.matricula.tipo) || '') + ' ' + ((m.matricula && m.matricula.numero) || '') + ' \u2014 ' + (m.especialidad || '');
  });
  const app = props.getProperty('APP_URL') || '';
  const hay = nuevos.length === 1 ? 'Hay un profesional esperando tu autorización:' : 'Hay ' + nuevos.length + ' profesionales esperando tu autorización:';
  const pasos = 'Verificá la matrícula en SISA / REFEPS y autorizalos en Metria → Profesionales.';
  MailApp.sendEmail({
    to: destino, name: 'Metria', subject: 'Metria: profesionales esperando tu autorización',
    htmlBody: correoAviso_('Profesionales por autorizar', [hay].concat(lista, [pasos]), 'Profesionales METRIA', app ? app + '#medicos' : ''),
    body: hay + '\n\n' + lista.join('\n') + '\n\n' + pasos,
  });
  nuevos.forEach(function (uid) { api_('avisados/' + uid, 'put', Date.now()); });
  return { ok: true };
}

/** Limpieza de codigos vencidos (la llama purgar() cada hora). */
function limpiarCodigos_() {
  const todos = api_('codigos') || {};
  const ahora = Date.now();
  Object.keys(todos).forEach(function (k) {
    const c = todos[k];
    const vivos = (c.envios || []).filter(function (t) { return t > ahora - 3600000; });
    if ((!c.exp || c.exp < ahora) && !vivos.length) api_('codigos/' + k, 'delete');
  });
  const dias = api_('codigosDia') || {};
  Object.keys(dias).forEach(function (d) { if (d < hoy_()) api_('codigosDia/' + d, 'delete'); });
  ['endoCorreosDia', 'iaPacDia'].forEach(function (n) { const x = api_(n) || {}; Object.keys(x).forEach(function (dd) { if (dd < hoy_()) api_(n + '/' + dd, 'delete'); }); });
  const ia = api_('iaDia') || {};
  Object.keys(ia).forEach(function (d) { if (d < hoy_()) api_('iaDia/' + d, 'delete'); });
}

/* ---------- Segunda opinion con IA (solo medicos autorizados) ---------- */
const IA_MODELO = 'claude-opus-5-5';
const IA_MODELO_DEEPSEEK = 'deepseek-chat';
const IA_POR_DIA = 40;   // tope de analisis por medico por dia
const IA_SISTEMA =
  'Sos un asistente de apoyo a la decisi\u00f3n cl\u00ednica para m\u00e9dicos en Argentina. Recib\u00eds la ficha de un paciente adulto SIN datos identificatorios ' +
  '(edad, sexo, medidas, presi\u00f3n, h\u00e1bitos, enfermedades, medicaci\u00f3n, laboratorio y c\u00e1lculos autom\u00e1ticos de la app). ' +
  'Revisala con la evidencia m\u00e1s reciente que conozcas (ADA, AHA/ACC, ESC, KDIGO, consensos argentinos, prospectos ANMAT) y devolv\u00e9: ' +
  'un resumen cl\u00ednico breve; hallazgos y riesgos (inclu\u00ed lo que la app no reconoce); tratamiento a considerar seg\u00fan los hallazgos, ' +
  'con dosis y duraci\u00f3n (no propongas agonistas de GLP-1/GIP ni f\u00e1rmacos para bajar de peso, salvo que el paciente ya los tome y haya que tenerlo en cuenta); alimentaci\u00f3n y actividad f\u00edsica concretas; interacciones con la medicaci\u00f3n actual; efectos adversos a vigilar; ' +
  'controles con plazos; y advertencias (datos faltantes, contradicciones, contraindicaciones). Us\u00e1 solo f\u00e1rmacos disponibles en Argentina y aclaralo si no lo est\u00e1n. ' +
  'Escrib\u00ed en castellano rioplatense, claro y conciso, para un m\u00e9dico. No inventes datos que no est\u00e1n en la ficha.';
const IA_ESQUEMA = {
  type: 'object', additionalProperties: false,
  required: ['resumen', 'hallazgos', 'tratamiento', 'alimentacion', 'actividad', 'interacciones', 'efectosAdversos', 'controles', 'advertencias'],
  properties: {
    resumen: { type: 'string' },
    hallazgos: { type: 'array', items: { type: 'string' } },
    tratamiento: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['farmaco', 'dosis', 'titulacion', 'duracion', 'justificacion'],
      properties: { farmaco: { type: 'string' }, dosis: { type: 'string' }, titulacion: { type: 'string' }, duracion: { type: 'string' }, justificacion: { type: 'string' } } } },
    alimentacion: { type: 'array', items: { type: 'string' } },
    actividad: { type: 'array', items: { type: 'string' } },
    interacciones: { type: 'array', items: { type: 'string' } },
    efectosAdversos: { type: 'array', items: { type: 'string' } },
    controles: { type: 'array', items: { type: 'string' } },
    advertencias: { type: 'array', items: { type: 'string' } },
  },
};

function medicoAutorizado_(idToken) {
  const props = PropertiesService.getScriptProperties();
  const r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + props.getProperty('FIREBASE_API_KEY'), {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken: String(idToken || '') }), muteHttpExceptions: true,
  });
  if (r.getResponseCode() !== 200) return null;
  const u = (JSON.parse(r.getContentText()).users || [])[0];
  if (!u || !u.emailVerified || String(u.localId).indexOf('pac_') === 0) return null;
  const esCoord = String(u.email || '').toLowerCase() === String(props.getProperty('COORD_EMAIL') || '').toLowerCase();
  return esCoord || api_('medicosEstado/' + u.localId) === 'aprobado' ? u.localId : null;
}

/** Quien hace la segunda opinion: IA_PROVEEDOR elige si estan las dos claves; si hay una sola, esa. */
function proveedorIA_(props) {
  const ant = props.getProperty('ANTHROPIC_API_KEY'), ds = props.getProperty('DEEPSEEK_API_KEY');
  const pref = String(props.getProperty('IA_PROVEEDOR') || '').toLowerCase();
  if (ds && (pref === 'deepseek' || !ant)) return { nombre: 'deepseek', clave: ds };
  return ant ? { nombre: 'anthropic', clave: ant } : null;
}

function ia_(d) {
  const props = PropertiesService.getScriptProperties();
  const prov = proveedorIA_(props);
  if (!prov) return { ok: false, error: 'ia-sin-clave' };
  const clave = prov.clave;
  const uid = medicoAutorizado_(d.idToken);
  if (!uid) return { ok: false, error: 'no-autorizado' };
  const k = 'iaDia/' + hoy_() + '/' + uid;
  const usados = api_(k) || 0;
  if (usados >= IA_POR_DIA) return { ok: false, error: 'cupo' };
  api_(k, 'put', usados + 1);
  if (prov.nombre === 'deepseek') return iaDeepSeek_(clave, d);

  const r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': clave, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'server-side-fallback-2026-07-01' },
    payload: JSON.stringify({
      model: IA_MODELO, max_tokens: 8000, fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: IA_ESQUEMA } },
      system: IA_SISTEMA,
      messages: [{ role: 'user', content: 'Ficha del paciente (sin datos identificatorios):\n' + JSON.stringify(d.datos || {}) }],
    }),
  });
  if (r.getResponseCode() !== 200) { console.error(r.getContentText()); return { ok: false, error: 'ia-error' }; }
  const m = JSON.parse(r.getContentText());
  if (m.stop_reason === 'refusal') return { ok: false, error: 'ia-rechazo' };
  const bloque = (m.content || []).filter(function (b) { return b.type === 'text'; }).pop();
  if (!bloque) return { ok: false, error: 'ia-error' };
  const resultado = JSON.parse(bloque.text);
  resultado.modelo = m.model;
  resultado.proveedor = 'anthropic';
  return { ok: true, resultado: resultado };
}

/** Segunda opinion con DeepSeek (servidores en China). Misma ficha sin datos identificatorios; pide JSON con el mismo esquema. */
function iaDeepSeek_(clave, d) {
  const r = UrlFetchApp.fetch('https://api.deepseek.com/chat/completions', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + clave },
    payload: JSON.stringify({
      model: IA_MODELO_DEEPSEEK, max_tokens: 8000, temperature: 0.3, response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: IA_SISTEMA + ' Respond\u00e9 SOLO con un objeto JSON v\u00e1lido que cumpla este esquema (JSON Schema): ' + JSON.stringify(IA_ESQUEMA) },
        { role: 'user', content: 'Ficha del paciente (sin datos identificatorios):\n' + JSON.stringify(d.datos || {}) },
      ],
    }),
  });
  if (r.getResponseCode() !== 200) { console.error(r.getContentText()); return { ok: false, error: 'ia-error' }; }
  const m = JSON.parse(r.getContentText());
  const txt = m.choices && m.choices[0] && m.choices[0].message ? m.choices[0].message.content : '';
  let resultado;
  try { resultado = JSON.parse(txt); } catch (e) { return { ok: false, error: 'ia-error' }; }
  if (!resultado || typeof resultado !== 'object') return { ok: false, error: 'ia-error' };
  // Lo que falte o venga con otro formato se completa para que la app lo muestre igual
  Object.keys(IA_ESQUEMA.properties).forEach(function (k) {
    const tipo = IA_ESQUEMA.properties[k].type;
    if (tipo === 'array' && !Array.isArray(resultado[k])) resultado[k] = resultado[k] ? [String(resultado[k])] : [];
    if (tipo === 'string' && typeof resultado[k] !== 'string') resultado[k] = resultado[k] ? String(resultado[k]) : '';
  });
  resultado.tratamiento = resultado.tratamiento.filter(function (t) { return t && typeof t === 'object'; });
  resultado.modelo = m.model || IA_MODELO_DEEPSEEK;
  resultado.proveedor = 'deepseek';
  return { ok: true, resultado: resultado };
}


/* =================================================================
   Turnos de endoscopia
   endoCorreo -> manda al paciente el ticket con QR, la preparacion, las
                 recomendaciones y el consentimiento (o las ordenes del
                 prequirurgico, o el aviso de reprogramacion). Solo al correo
                 del paciente duenio del turno: se comprueba en la base.
   endoIA     -> resumen personalizado del estudio para el paciente (sin
                 nombre, DNI ni correo). Opcional: requiere ANTHROPIC_API_KEY.
   ================================================================= */
const ENDO_CORREOS_POR_DIA = 20;  // pedidos por el propio paciente (los que manda el consultorio no tienen tope)
const ENDO_IA_POR_DIA = 6;        // por paciente
const IA_MODELO_PAC = 'claude-sonnet-5-5';

function usuarioToken_(idToken) {
  const props = PropertiesService.getScriptProperties();
  const r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + props.getProperty('FIREBASE_API_KEY'), {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken: String(idToken || '') }), muteHttpExceptions: true,
  });
  if (r.getResponseCode() !== 200) return null;
  return (JSON.parse(r.getContentText()).users || [])[0] || null;
}
function esc_(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

function endoCorreo_(d) {
  const u = usuarioToken_(d.idToken);
  if (!u) return { ok: false, error: 'no-autorizado' };
  const datos = d.datos || {};
  let pac = String(u.localId || '');
  if (pac.indexOf('pac_') !== 0) {
    if (!medicoAutorizado_(d.idToken)) return { ok: false, error: 'no-autorizado' };
    pac = String(datos.pac || '');
  }
  if (!/^pac_[0-9a-f]{24}$/.test(pac)) return { ok: false, error: 'no-autorizado' };
  const perfil = api_('pacientes/' + pac + '/perfil') || {};
  const email = String(perfil.email || '').toLowerCase();
  if (!email || 'pac_' + sha_(email).slice(0, 24) !== pac) return { ok: false, error: 'correo' };
  let turno = null;
  if (datos.turno) {
    const t = api_('turnosEndo/' + pac + '/' + String(datos.turno).replace(/[.#$\[\]\/]/g, ''));
    if (!t || t.codigo !== datos.codigo) return { ok: false, error: 'turno' };
    // 23-12-2026: nadie recibe «confirmado» de un turno que el médico todavia no valido
    if (datos.tipo === 'turno' && t.estado === 'pedido') return { ok: false, error: 'sin-confirmar' };
    turno = t;
    // Sello de tiempo: el servidor guarda la huella del consentimiento la primera vez (no se puede cambiar despues)
    const cod = String(datos.codigo || '');
    if (t.consentimiento && t.consentimiento.huella && /^MTR-[2-9A-Z]{4}-[2-9A-Z]{4}$/.test(cod) && !api_('sellos/' + cod)) {
      api_('sellos/' + cod, 'put', { h: t.consentimiento.huella, t: Date.now(), pac: pac });
    }
  }
  const k = 'endoCorreosDia/' + hoy_() + '/' + pac;
  const n = api_(k) || 0;
  const esPaciente = String(u.localId || '').indexOf('pac_') === 0;
  if (esPaciente && n >= ENDO_CORREOS_POR_DIA) return { ok: false, error: 'demasiados' };
  api_(k, 'put', n + 1);
  const pendiente = 'correosPendientes/' + clavePendiente_(pac, datos);
  let salio = false;
  if (cupoCorreo_(AVISOS_TURNO[datos.tipo] ? 'turno' : 'resto')) {
    try { mandarEndo_(pac, email, perfil, datos); salio = true; } catch (e) { console.error('Correo', e); }
  }
  if (salio) api_(pendiente, 'delete');            // el aviso nuevo reemplaza a uno anterior del mismo turno que esperaba
  else api_(pendiente, 'put', { pac: pac, t: Date.now(), datos: datos });
  if (datos.tipo === 'pedido' && turno && turno.estado === 'pedido' && esPaciente) avisarPedido_(turno);
  // 10-11-2026: las ordenes salen sin revision del medico; el envio que anoto el paciente queda como enviado
  if (datos.tipo === 'ordenes' && /^[-\w]{10,40}$/.test(String(datos.envio || ''))) {
    try {
      const ev = api_('enviosEndo/' + datos.envio);
      if (ev && ev.pac === pac && ev.tipo === 'ordenes' && ev.estado === 'pendiente') api_('enviosEndo/' + datos.envio, 'patch', { estado: 'enviado', cerrado: { '.sv': 'timestamp' } });
    } catch (er) { console.warn(er); }
  }
  return salio ? { ok: true } : { ok: true, cola: true };
}

/** Arma y manda el correo (lo usan el envio en el momento y la cola de pendientes). */
function mandarEndo_(pac, email, perfil, datos) {
  const tk = datos.ticket;
  const asunto = { receta: 'Ya está tu receta de la preparación', mensaje: 'El consultorio respondió tu mensaje', consentimiento: 'Tu consentimiento firmado, turno ' + (datos.codigo || ''), pedido: 'Recibimos tu pedido de turno ' + (datos.codigo || '') + ' (falta confirmarlo)', cancelado: 'Tu turno ' + (datos.codigo || '') + ' se canceló', suspendido: 'Tu turno ' + (datos.codigo || '') + ' se suspendió', turno: 'Tu turno de endoscopia ' + (datos.codigo || '') + ' está confirmado', ordenes: 'Tus órdenes para el prequirúrgico', reprogramado: 'Tu turno ' + (datos.codigo || '') + ' cambió de día u hora', recordatorio: 'Recordatorio de tu turno ' + (datos.codigo || ''), espera: 'Se liberó un lugar para tu estudio' }[datos.tipo] || 'Metria';
  // Cada seccion es una tarjeta con color e icono segun el tema (estudio, preparacion, recomendaciones, consentimiento, orden)
  const estilo = function (t) {
    if (/^Tu estudio/.test(t)) return ['#0891b2', '🩺'];
    if (/^Preparaci/.test(t)) return ['#ea580c', '🥤'];
    if (/^Recomendaci/.test(t)) return ['#7c3aed', '⭐'];
    if (/^Consentimiento/.test(t)) return ['#475569', '✍️'];
    if (/^Orden/.test(t)) return ['#be185d', '📋'];
    return ['#0f766e', '📌'];
  };
  const secciones = (datos.secciones || []).slice(0, 40).map(function (s) {
    const e = estilo(String(s[0] || ''));
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:12px 0;border-radius:14px;background:#ffffff;border:1px solid #f1e4ee"><tr>' +
      '<td width="6" style="background:' + e[0] + ';border-radius:14px 0 0 14px"></td><td style="padding:12px 16px">' +
      '<div style="font-size:15px;font-weight:bold;color:' + e[0] + ';margin-bottom:6px">' + e[1] + ' ' + esc_(s[0]) + '</div>' +
      (s[1] || []).slice(0, 30).map(function (x) { return '<div style="padding:4px 0 4px 14px;border-left:2px solid #f1e4ee;margin:3px 0;color:#334155;font-size:14px;line-height:1.45">' + esc_(String(x).slice(0, 1200)) + '</div>'; }).join('') +
      '</td></tr></table>';
  }).join('');
  const importante = tk ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0;border-radius:14px;background:#fff7ed;border:1px solid #fed7aa"><tr><td style="padding:12px 16px;color:#9a3412;font-size:14px">' +
    '<b>⏰ Lo más importante</b><br>Presentate a las <b>' + esc_(tk.presentarse) + ' h</b> con DNI, credencial y este código: <b style="font-family:monospace;letter-spacing:1px">' + esc_(datos.codigo) + '</b>. Seguí la preparación paso a paso y, si el estudio es con sedación, vení acompañado/a.</td></tr></table>' : '';
  let ticket = '';
  if (tk) {
    const celda = function (k2, v) { return '<td style="padding:6px 10px"><div style="font-size:10px;letter-spacing:1px;text-transform:uppercase;opacity:.85">' + esc_(k2) + '</div><div style="font-size:16px;font-weight:bold">' + esc_(v) + '</div></td>'; };
    ticket = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:18px;overflow:hidden;background:#be185d;background-image:linear-gradient(135deg,#4c1d95,#be185d 55%,#f97316);color:#fff;font-family:Arial,sans-serif">' +
      '<tr><td style="padding:18px 20px" valign="top"><div style="font-size:12px;letter-spacing:3px;font-weight:bold">METRIA · PASE DE INGRESO</div>' +
      '<div style="font-size:30px;font-weight:bold;margin:10px 0 4px">ADM → ' + esc_(tk.estudio.indexOf('alta y baja') > -1 ? 'VEDA+VCC' : tk.estudio.indexOf('Video') > -1 ? 'VCC' : tk.estudio.indexOf('Recto') > -1 ? 'RSC' : 'VEDA') + '</div>' +
      '<div style="font-size:13px;opacity:.9">' + esc_(tk.estudio) + '</div>' +
      '<table role="presentation" style="color:#fff;margin-top:10px"><tr>' + celda('Paciente', tk.paciente) + celda('Estado', tk.estado) + '</tr><tr>' + celda('Fecha', tk.fecha) + celda('Hora', tk.hora + ' h') + '</tr><tr>' + celda('Presentarse', tk.presentarse + ' h') + celda('Lugar', tk.lugar) + '</tr></table></td>' +
      '<td width="170" align="center" valign="middle" style="padding:16px;border-left:2px dashed rgba(255,255,255,.6)">' + (datos.qr ? '<img src="cid:qr" width="140" height="140" alt="QR" style="background:#fff;border-radius:10px;padding:6px">' : '') +
      '<div style="font-family:monospace;font-size:16px;font-weight:bold;letter-spacing:2px;margin-top:8px">' + esc_(datos.codigo) + '</div>' +
      '<div style="font-size:11px;margin-top:6px"><a href="' + esc_(tk.url) + '" style="color:#fff">Ver el estado del turno</a></div></td></tr></table>';
  }
  const medico = datos.medico && datos.medico.nombre ? '<p style="color:#475569;font-size:13px">Firmadas por ' + esc_(datos.medico.nombre) + ' ' + esc_(datos.medico.matricula || '') + '. Van adjuntas <b>una por PDF</b>, para imprimir o presentar cada una donde te hagas el estudio.</p>' : '';
  const html = '<div style="font-family:Arial,sans-serif;max-width:680px;margin:auto;padding:20px;background:#fdf2f8;border-radius:18px">' +
    '<div style="font-size:12px;letter-spacing:3px;color:#be185d;font-weight:bold">METRIA \u00b7 ENDOSCOPIA DIGESTIVA</div><h2 style="color:#0f172a;margin:6px 0 14px;font-size:22px">' + esc_(asunto) + '</h2>' + ticket + importante + medico + secciones +
    '<p style="color:#64748b;font-size:12px;margin-top:20px">Ante dolor abdominal fuerte, fiebre, sangrado o dificultad para respirar después del estudio, andá a una guardia o llamá al 107. Este correo contiene datos de salud: no lo reenvíes.</p></div>';
  const opciones = { to: email, name: 'Metria', subject: asunto, htmlBody: html, body: asunto + '. Abrí la app Metria para ver el detalle.' };
  if (datos.qr) opciones.inlineImages = { qr: Utilities.newBlob(Utilities.base64Decode(String(datos.qr).slice(0, 200000)), 'image/png', 'qr.png') };
  try {
    // Órdenes: una receta por PDF (laboratorio, ECG, anestesia); el turno sigue en un solo PDF
    // Los avisos cortos (pedido, cancelacion, suspension) van sin PDF
    opciones.attachments = ['pedido', 'cancelado', 'suspendido', 'mensaje', 'receta'].indexOf(datos.tipo) > -1 ? [] : datos.tipo === 'ordenes' ? recetasPDF_(datos, pac, perfil) : [Utilities.newBlob(html, 'text/html', 'turno.html').getAs('application/pdf').setName(datos.tipo === 'consentimiento' ? 'consentimiento-firmado.pdf' : 'turno-endoscopia.pdf')];
    // La receta de la preparacion viaja con el turno, en su propio PDF
    if (datos.tipo === 'turno' || datos.tipo === 'reprogramado') opciones.attachments = opciones.attachments.concat(recetasPDF_(datos, pac, perfil));
    if (!opciones.attachments.length) delete opciones.attachments;
  } catch (e) { console.warn(e); }
  MailApp.sendEmail(opciones);
}

/** 23-12-2026 · Le avisa al coordinador que hay un turno para confirmar (sin nombre ni datos del paciente). */
function avisarPedido_(t) {
  try {
    const props = PropertiesService.getScriptProperties();
    const destino = props.getProperty('COORD_EMAIL');
    if (!destino || !cupoCorreo_()) return;
    const cuando = diaTexto_(new Date(inicioTurno_(t))) + ' a las ' + hhmm_(minutos_(t.hora));
    const app = props.getProperty('APP_URL') || '';
    const pide = 'Un paciente pidió un turno de ' + (ENDO_ESTUDIOS[t.tipo] || 'endoscopia') + ' para el ' + cuando + ' h.', vale = 'No vale hasta que lo confirmes en Endoscopia → Turnos → Por confirmar.';
    MailApp.sendEmail({ to: destino, name: 'Metria', subject: 'Turno para confirmar: ' + cuando,
      htmlBody: correoAviso_('Turno para confirmar', [pide, vale], 'Turnos METRIA', app ? app + '#endoscopia' : ''), body: pide + '\n\n' + vale });
  } catch (e) { console.warn(e); }
}

/* 10-11-2026 · Cada orden del prequirurgico va en su PDF, encuadrada como una receta:
   paciente, DNI, cobertura, un solo "Rp/", diagnostico y firma del medico (todo leido de la base). */
function ordenesDeSecciones_(secciones) {
  return (secciones || []).filter(function (s) { return /^Orden: /.test(String(s[0] || '')); }).slice(0, 6).map(function (s) {
    const o = { titulo: String(s[0]).replace(/^Orden: /, '').slice(0, 120), rp: [], dx: '' };
    (s[1] || []).slice(0, 20).forEach(function (x) {
      x = String(x || '').trim();
      if (!x || x === 'Rp/') return;
      if (/^Diagn[oó]stico:/.test(x)) o.dx = x.replace(/^Diagn[oó]stico:\s*/, '').slice(0, 300);
      else o.rp.push(x.replace(/^Rp\/\s*/, '').slice(0, 300));
    });
    return o;
  }).filter(function (o) { return o.rp.length; });
}
function recetaHTML_(o, n, total, p) {
  const INFO = {   // el mismo texto que RECETA_INFO de js/engine/endoscopia.js
    analitica: { tipo: 'Análisis de sangre', donde: 'Laboratorio de análisis clínicos', color: '#7c3aed', claro: '#f5f3ff',
      tips: ['Ayuno de 8 a 12 horas (podés tomar agua).', 'Si tomás anticoagulantes o antiagregantes, avisalo al hacerte la extracción.', 'Pedí los resultados impresos o en PDF y cargá la fecha en Metria.'] },
    ecg: { tipo: 'Cardiología', donde: 'Consultorio de cardiología o centro con electrocardiógrafo', color: '#e11d48', claro: '#fff1f2',
      tips: ['Pedí que un cardiólogo lo lea y lo informe por escrito: sin informe no sirve para la sedación.', 'Llevá tus estudios cardiológicos anteriores, si tenés.', 'Cargá la fecha del electrocardiograma en Metria cuando lo tengas.'] },
    anestesia: { tipo: 'Anestesiología', donde: 'Consultorio de anestesiología', color: '#0e7490', claro: '#ecfeff',
      tips: ['Llevá esta orden, tus análisis y el electrocardiograma con su informe.', 'Llevá la lista de los medicamentos que tomás, con las dosis.', 'Pedí el apto por escrito y cargá la fecha en Metria.'] },
    preparacion: { tipo: 'Medicamento', donde: 'Farmacia', color: '#c2410c', claro: '#fff7ed',
      tips: ['Comprala con varios días de anticipación.', 'Tomala solo el día y a la hora que dice tu preparación, no la del prospecto.', 'No la cambies por otro laxante sin preguntar: se eligió según tus antecedentes.'] },
  };
  const id = /laborat|sangre/i.test(o.titulo) ? 'analitica' : /electro|ECG/i.test(o.titulo) ? 'ecg' : /aneste/i.test(o.titulo) ? 'anestesia' : /preparaci/i.test(o.titulo) ? 'preparacion' : '';
  const med = id === 'preparacion';
  const inf = INFO[id] || { tipo: 'Orden médica', donde: '', color: '#be185d', claro: '#fdf2f8', tips: [] };
  const c = inf.color;
  const vale = id && p.validez && p.validez[id] ? p.validez[id] : 0;
  const dato = function (k, v) { return '<td width="33%" style="padding:7px 10px;border:1px solid #e4e7ec"><div style="font-size:7.5pt;letter-spacing:1px;color:#667085">' + esc_(k.toUpperCase()) + '</div><div style="font-size:10.5pt;font-weight:bold;color:#0f172a">' + esc_(v || '—') + '</div></td>'; };
  const items = o.rp.map(function (x, k) {
    return '<tr><td width="30" style="padding:8px 0;border-bottom:1px dashed #e4e7ec;font-family:Courier New,monospace;font-weight:bold;font-size:9pt;color:' + c + '">' + (k < 9 ? '0' : '') + (k + 1) + '</td>' +
      '<td style="padding:8px 6px;border-bottom:1px dashed #e4e7ec;font-size:11.5pt;color:#1a1f2b">' + esc_(x) + '</td>' +
      '<td width="16" style="padding:8px 0;border-bottom:1px dashed #e4e7ec"><div style="width:11px;height:11px;border:1.5px solid #98a2b3"></div></td></tr>';
  }).join('');
  const sub = [p.especialidad, p.matricula].filter(Boolean).join(' · ');
  return '<html><head><meta charset="utf-8"></head><body style="font-family:Arial,Helvetica,sans-serif;margin:0;padding:24px;color:#1a1f2b">' +
    '<table width="100%" cellpadding="0" cellspacing="0" style="border:1.5px solid ' + c + '">' +
    // banda de color
    '<tr><td style="background:' + c + ';color:#ffffff;padding:8px 22px;font-size:8.5pt;font-weight:bold;letter-spacing:2px"><table width="100%" cellpadding="0" cellspacing="0"><tr><td style="color:#ffffff">RECETA DIGITAL</td><td align="right" style="color:#ffffff">' + (med ? 'PREPARACIÓN' : 'ORDEN ' + n + ' DE ' + total) + ' · ' + esc_(p.fecha) + '</td></tr></table></td></tr>' +
    // consultorio y medico
    '<tr><td style="padding:14px 22px 10px;border-bottom:1px solid #eef0f4"><table width="100%" cellpadding="0" cellspacing="0"><tr>' +
    '<td valign="top"><div style="font-size:12.5pt;font-weight:bold;color:#0f172a">' + esc_(p.lugar) + '</div>' + (p.direccion ? '<div style="font-size:9pt;color:#667085">' + esc_(p.direccion) + '</div>' : '') + '<div style="font-size:9pt;color:#667085">Endoscopia digestiva</div></td>' +
    '<td valign="top" align="right"><div style="font-size:12.5pt;font-weight:bold;color:#0f172a">' + esc_(p.medico) + '</div><div style="font-size:9pt;color:#667085">' + esc_(sub) + '</div></td></tr></table></td></tr>' +
    // tipo y titulo
    '<tr><td style="padding:14px 22px 0"><span style="font-size:8pt;font-weight:bold;letter-spacing:1px;color:' + c + ';background:' + inf.claro + ';border:1px solid ' + c + ';padding:2px 9px">' + esc_(inf.tipo.toUpperCase()) + '</span>' +
    '<div style="font-size:17pt;font-weight:bold;color:#0f172a;margin-top:8px">' + esc_(o.titulo) + '</div>' + (inf.donde ? '<div style="font-size:9.5pt;color:#667085">Dónde: ' + esc_(inf.donde) + '</div>' : '') + '</td></tr>' +
    // paciente
    '<tr><td style="padding:12px 22px 0"><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">' +
    '<tr>' + dato('Paciente', p.paciente) + dato('DNI', p.dni) + dato('Cobertura', p.cobertura) + '</tr>' +
    '<tr>' + dato('N.º de afiliado', p.afiliado) + dato('Emitida', p.fecha) + dato('Se pide para', med ? 'Videocolonoscopia' : 'Endoscopia digestiva bajo sedación') + '</tr></table></td></tr>' +
    // Rp/ (uno solo) y renglones
    '<tr><td style="padding:16px 22px 0"><table width="100%" cellpadding="0" cellspacing="0"><tr><td width="70" valign="top" style="font-family:Georgia,Times New Roman,serif;font-style:italic;font-weight:bold;font-size:30pt;color:' + c + '">Rp/</td>' +
    '<td valign="top"><table width="100%" cellpadding="0" cellspacing="0">' + items + '</table></td></tr></table></td></tr>' +
    (o.dx ? '<tr><td style="padding:12px 22px 0"><div style="border-left:4px solid ' + c + ';background:#f8fafc;padding:8px 12px"><div style="font-size:7.5pt;letter-spacing:1px;color:#667085">DIAGNÓSTICO / MOTIVO</div><div style="font-size:10.5pt">' + esc_(o.dx) + '</div></div></td></tr>' : '') +
    // para tener en cuenta + firma
    '<tr><td style="padding:16px 22px 12px"><table width="100%" cellpadding="0" cellspacing="0"><tr>' +
    '<td valign="bottom">' + (inf.tips.length ? '<div style="background:' + inf.claro + ';border:1px solid ' + c + ';padding:8px 12px;font-size:9pt;color:#334155"><div style="font-weight:bold;color:' + c + '">Para tener en cuenta</div>' +
      inf.tips.map(function (t) { return '<div style="padding:1px 0">• ' + esc_(t) + '</div>'; }).join('') +
      (vale ? '<div style="font-weight:bold;margin-top:4px">El resultado sirve para tu endoscopia durante ' + vale + ' días.</div>' : '') + '</div>' : '') + '</td>' +
    '<td width="24"></td><td width="220" valign="bottom" align="center">' +
    (p.firma ? '<img src="' + p.firma + '" style="height:64px;max-width:200px">' : '<div style="height:64px"></div>') +
    '<div style="border-top:1.5px solid #344054;padding-top:4px;font-size:10.5pt;font-weight:bold;color:#0f172a">' + esc_(p.medico) + '</div>' +
    '<div style="font-size:8.5pt;color:#667085">' + esc_(sub) + '</div><div style="font-size:7.5pt;color:#667085;letter-spacing:.5px">Firma autorizada · emitida con Metria</div></td></tr></table></td></tr>' +
    // pie legal
    '<tr><td style="padding:8px 22px 10px;border-top:1px solid #eef0f4"><table width="100%" cellpadding="0" cellspacing="0"><tr><td style="font-size:7.5pt;color:#667085">' + (med ? 'Receta generada por Metria con la firma autorizada del médico actuante. Para la compra, la farmacia o tu cobertura pueden pedir la receta que el médico hace en su recetario: consultá en el consultorio.' : 'Orden generada por Metria a pedido del paciente con la firma autorizada del médico actuante. Consultá con tu cobertura si acepta órdenes digitales; si no, pedí la orden en papel en el consultorio.') + '</td>' +
    '<td width="40" align="right" style="font-size:9pt;font-weight:bold;color:' + c + '">' + n + '/' + total + '</td></tr></table></td></tr>' +
    '</table></body></html>';
}
function recetasPDF_(datos, pac, perfil) {
  const ords = ordenesDeSecciones_(datos.secciones);
  if (!ords.length) return [];
  const cfg = api_('endoConfig') || {};
  const med = cfg.medico || {}, lug = cfg.lugar || {};
  const endo = api_('pacientes/' + pac + '/endo/datos') || {};
  const dni = String(perfil.dni || '').replace(/\D/g, '');
  const firma = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(String(med.firma || '')) && String(med.firma).length < 400000 ? String(med.firma) : '';
  const p = {
    lugar: lug.nombre || 'Servicio de endoscopia', direccion: lug.direccion || '', fecha: Utilities.formatDate(new Date(), ZONA, 'dd/MM/yyyy'),
    paciente: [perfil.apellido, perfil.nombre].filter(Boolean).join(', ') || 'Paciente', dni: dni ? dni.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '—',
    cobertura: endo.cobertura || 'Particular', afiliado: endo.afiliado || '—', firma: firma,
    medico: med.nombre || 'Médico/a actuante', matricula: med.matricula || '', especialidad: med.especialidad || '',
    validez: { analitica: 90, ecg: 180, anestesia: 90, ...(cfg.validez || {}) },
  };
  const slug = function (t) { return String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40); };
  return ords.map(function (o, i) {
    return Utilities.newBlob(recetaHTML_(o, i + 1, ords.length, p), 'text/html', 'orden.html').getAs('application/pdf').setName((/preparaci/i.test(o.titulo) ? 'receta-' : 'orden-' + (i + 1) + '-') + slug(o.titulo) + '.pdf');
  });
}

/* 10-11-2026 · Las ordenes del prequirurgico quedan 30 dias en la bandeja del medico y se borran solas
   (la llama purgar() cada hora). */
const DIAS_ORDENES = 30;
function purgarOrdenes_() {
  const env = api_('enviosEndo') || {};
  const limite = Date.now() - DIAS_ORDENES * 86400000;
  let n = 0;
  Object.keys(env).forEach(function (id) {
    const e = env[id] || {};
    if (e.tipo !== 'ordenes' || (e.cerrado || e.creado || 0) > limite) return;
    api_('enviosEndo/' + id, 'delete');
    n++;
  });
  if (n) console.log('Ordenes de mas de ' + DIAS_ORDENES + ' dias borradas: ' + n);
}

/* Pacientes que crearon la cuenta y no terminaron de pedir el turno (24-12-2026): lo guardado se borra a las 2 horas de lo
   ultimo que cargaron, o a los 30 dias si la app les dio ordenes de estudios previos. La llama purgar() cada hora.
   NUNCA borra a quien tiene o tuvo algo en alguna de estas ramas, ni a quien tiene un plan de su medico.
   Misma cuenta que limiteBorrador en js/engine/endoscopia.js. */
const HORAS_BORRADOR = 2;
const DIAS_BORRADOR_ORDENES = 30;
const RAMAS_QUE_PROTEGEN = ['turnosEndo', 'esperaEndo', 'estudios', 'estudiosLumen', 'verificados', 'evaluaciones', 'seguimiento', 'mensajes', 'solicitudes', 'recetasPrep', 'textosMedico', 'tratamientoMedico'];
function claves_(ruta) {   // solo los nombres, sin bajar los datos
  const r = UrlFetchApp.fetch(DB + '/' + ruta + '.json?shallow=true&access_token=' + ScriptApp.getOAuthToken(), { muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) throw new Error(ruta + ': HTTP ' + r.getResponseCode());
  return Object.keys(JSON.parse(r.getContentText() || 'null') || {});
}
function limiteBorrador_(pac, desde) {
  const n = function (x) { return typeof x === 'number' ? x : 0; };
  const endo = pac.endo || {}, ordenes = n((endo.ordenes || {}).fecha);
  const ultimo = Math.max(n((pac.perfil || {}).creado), n(endo.actualizado), n((pac.clinica || {}).actualizado), desde || 0);
  return Math.max(ultimo + HORAS_BORRADOR * 3600000, ordenes ? ordenes + DIAS_BORRADOR_ORDENES * 86400000 : 0);
}
function purgarSinTerminar_() {
  const ahora = Date.now();
  // La primera vez solo anota la hora: los que ya estaban tienen 2 horas desde que se publica
  const desde = api_('limpiezaPacDesde');
  if (!desde) { api_('limpiezaPacDesde', 'put', ahora); return 0; }
  const quedan = {};
  // Si no se puede leer alguna rama, claves_ da error y no se borra a nadie
  RAMAS_QUE_PROTEGEN.forEach(function (rama) { claves_(rama).forEach(function (u) { quedan[u] = true; }); });
  const uids = {};
  claves_('pacientes').concat(claves_('indice')).forEach(function (u) { if (!quedan[u] && u.indexOf('pac_') === 0) uids[u] = true; });
  let n = 0;
  Object.keys(uids).forEach(function (uid) {
    const pac = api_('pacientes/' + uid) || {};
    if (pac.plan || limiteBorrador_(pac, desde) > ahora) return;
    if (api_('turnosEndo/' + uid)) return;   // lo pidio recien
    const dni = String((pac.perfil || {}).dni || '').replace(/\D/g, '');
    api_('indice/' + uid, 'delete');
    if (dni) api_('indiceDni/' + sha_('metria-dni:' + dni), 'delete');
    api_('auditoria/' + uid, 'delete');
    api_('pacientes/' + uid, 'delete');
    api_('historial', 'post', { quien: 'sistema', nombre: 'Borrado autom\u00e1tico', rol: 'sistema', accion: 'pedido-sin-terminar', cuando: { '.sv': 'timestamp' } });
    n++;
  });
  if (n) console.log('Pedidos sin terminar borrados: ' + n);
  return n;
}

function endoIA_(d) {
  const props = PropertiesService.getScriptProperties();
  const clave = props.getProperty('ANTHROPIC_API_KEY');
  if (!clave) return { ok: false, error: 'ia-sin-clave' };
  const u = usuarioToken_(d.idToken);
  if (!u) return { ok: false, error: 'no-autorizado' };
  const uid = String(u.localId);
  if (uid.indexOf('pac_') !== 0 && !medicoAutorizado_(d.idToken)) return { ok: false, error: 'no-autorizado' };
  const k = 'iaPacDia/' + hoy_() + '/' + uid;
  const n = api_(k) || 0;
  if (n >= ENDO_IA_POR_DIA) return { ok: false, error: 'cupo' };
  api_(k, 'put', n + 1);
  const r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': clave, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'server-side-fallback-2026-07-01' },
    payload: JSON.stringify({
      model: IA_MODELO_PAC, max_tokens: 1500, fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: { type: 'object', additionalProperties: false, required: ['resumen', 'claves'],
        properties: { resumen: { type: 'string' }, claves: { type: 'array', items: { type: 'string' } } } } } },
      system: 'Sos un médico gastroenterólogo que explica a un paciente adulto en Argentina, en castellano rioplatense simple y cálido, ' +
        'su endoscopia digestiva. Recibís datos SIN identificar (estudio, edad, sexo, antecedentes y la preparación ya indicada por su médico). ' +
        'Devolvé un resumen de 3 a 5 oraciones adaptado a sus antecedentes y de 3 a 6 puntos clave para no olvidar. ' +
        'No cambies ni contradigas la preparación ni la medicación indicadas; si algo depende del médico, decí que lo consulte. No inventes datos.',
      messages: [{ role: 'user', content: JSON.stringify(d.datos || {}).slice(0, 8000) }],
    }),
  });
  if (r.getResponseCode() !== 200) { console.error(r.getContentText()); return { ok: false, error: 'ia-error' }; }
  const m = JSON.parse(r.getContentText());
  if (m.stop_reason === 'refusal') return { ok: false, error: 'ia-rechazo' };
  const b = (m.content || []).filter(function (x) { return x.type === 'text'; }).pop();
  return b ? { ok: true, resultado: JSON.parse(b.text) } : { ok: false, error: 'ia-error' };
}


/* =================================================================
   Recordatorio automatico 48 h antes del turno (lo llama purgar() cada hora)
   Manda la preparacion resumida, la hora de presentarse y el enlace al ticket.
   Se marca en el turno para no repetirlo.
   ================================================================= */
const ENDO_ESTUDIOS = { veda: 'Endoscopia digestiva alta (VEDA)', vcc: 'Videocolonoscopia (VCC)', rsc: 'Rectosigmoidoscopia (rectoscopia)', doble: 'Endoscopia alta y baja (VEDA + VCC)' };
const ENDO_PREP = {
  peg4: { nombre: 'Polietilenglicol 4 litros en dosis dividida', tarde: '2 litros entre las 19 y las 21 h (un vaso cada 15 minutos)', manana: '2 litros desde las {ini} (un vaso cada 15 minutos), para terminar antes de las {fin}' },
  peg2: { nombre: 'Polietilenglicol 2 litros con ascorbato en dosis dividida', tarde: '1 litro de solucion + 500 ml de liquidos claros entre las 19 y las 21 h', manana: '1 litro de solucion + 500 ml de liquidos claros desde las {ini}, para terminar antes de las {fin}' },
  peg1: { nombre: 'Polietilenglicol 1 litro con ascorbato (Sinastal One)', tarde: 'a las 19 h el sobre Dosis 1 con agua hasta 500 ml, en media hora, y despues 500 ml de liquidos claros', manana: 'a las {ini} los sobres Dosis 2 A y 2 B juntos con agua hasta 500 ml, en media hora, y despues 500 ml de liquidos claros, para terminar antes de las {fin}' },
  // Igual que PREPARACIONES.pico de js/engine/endoscopia.js (texto de la preparacion del HRU)
  pico: { nombre: 'PicoPrep (picosulfato de sodio con magnesio) en dos tomas', liquidos: true, ayuno: 180,
    tarde: 'a las 17 h un sobre en un vaso de agua y despues, de a poco, al menos 2 litros de liquidos claros; la segunda toma, igual, a las 23:30 h', manana: 'no hay otra toma: ya tomaste las dos el dia anterior',
    tardeT: 'a las 20 h un sobre en un vaso de agua y despues, de a poco, al menos 2 litros de liquidos claros', mananaT: 'a las {10} h el segundo sobre en un vaso de agua y despues, de a poco, al menos 2 litros de liquidos claros' },
  fosfodom: { nombre: 'Fosfo-Dom (fosfato de sodio) en dos tomas de 45 ml', fosfato: true,
    tarde: 'a las 15 h un frasco de 45 ml en un vaso de agua y despues 1 litro de agua o liquidos claros; la segunda toma, igual, a las 22 h', manana: 'no hay otra toma: ya tomaste las dos el dia anterior',
    tardeT: 'a las 21 h un frasco de 45 ml en un vaso de agua y despues 1 litro de agua o liquidos claros', mananaT: 'a las 8 h el segundo frasco de 45 ml en un vaso de agua y despues 1 litro de agua o liquidos claros' },
};
const ENDO_PREP_RSC = {
  enema2: ['Primer enema de fosfato de sodio 2 horas antes (acostado/a sobre el lado izquierdo; aguantalo 5 a 10 minutos y despues al banio).', 'Segundo enema 1 hora antes, de la misma manera.'],
  enema1: ['Un enema de fosfato de sodio 2 horas antes (acostado/a sobre el lado izquierdo; aguantalo 5 a 10 minutos). Si no evacuas bien, un segundo enema 1 hora antes.'],
};
/** «lunes 11/01» siempre en castellano (EEEE depende del idioma del proyecto y salía «Monday»). */
function diaTexto_(d) {
  const iso = Utilities.formatDate(d, ZONA, 'yyyy-MM-dd');
  return ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][new Date(iso + 'T12:00:00Z').getUTCDay()] + ' ' + iso.slice(8, 10) + '/' + iso.slice(5, 7);
}
/** Correo corto para el coordinador: título, texto y un botón (nunca la dirección a la vista). */
function correoAviso_(titulo, parrafos, boton, url) {
  return '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:20px;background:#f0f9ff;border-radius:18px">' +
    '<div style="font-size:12px;letter-spacing:3px;color:#0369a1;font-weight:bold">METRIA</div>' +
    '<h2 style="color:#0f172a;margin:6px 0 14px;font-size:22px">' + esc_(titulo) + '</h2>' +
    parrafos.map(function (p) { return '<p style="color:#334155;font-size:15px;line-height:1.5;margin:0 0 12px">' + esc_(p) + '</p>'; }).join('') +
    (url ? '<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:18px"><tr><td bgcolor="#0369a1" style="border-radius:99px"><a href="' + esc_(url) + '" style="display:inline-block;padding:14px 26px;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold">' + esc_(boton) + '</a></td></tr></table>' : '') + '</div>';
}
function hhmm_(m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2); }
function minutos_(clave) { return parseInt(String(clave).slice(0, 2), 10) * 60 + parseInt(String(clave).slice(2, 4), 10); }
function inicioTurno_(t) { return Utilities.parseDate(t.fecha + ' ' + hhmm_(minutos_(t.hora)), ZONA, 'yyyy-MM-dd HH:mm').getTime(); }
function correoPaciente_(pac) {
  const email = String((api_('pacientes/' + pac + '/perfil/email') || '')).toLowerCase();
  return email && 'pac_' + sha_(email).slice(0, 24) === pac ? email : null;
}
/* 23-12-2026 · Correos por dia. El tope lo pone Google y se le pregunta a el (Gmail comun: unos 100 destinatarios por dia;
   Google Workspace: unos 1500): si la cuenta cambia, la app usa el lugar nuevo sola. Orden de prioridad:
   'turno' (pedido, confirmacion, cambio, cancelacion, recordatorio) usa todo; los codigos de ingreso y lo demas dejan
   siempre un resto para los turnos. Un aviso que no entra NO se pierde: va a /correosPendientes y sale en la pasada
   por hora que ya existia (purgar), apenas Google libera lugar. */
const RESERVA_CORREO = { turno: 0, codigo: 15, resto: 30 };
const AVISOS_TURNO = { pedido: 'pedido', turno: 'confirmado', reprogramado: 'confirmado', suspendido: 'suspendido', cancelado: 'cancelado' };
function cupoCorreo_(prioridad) {
  return MailApp.getRemainingDailyQuota() > RESERVA_CORREO[prioridad || 'resto'];
}
function clavePendiente_(pac, datos) {
  return pac + '_' + String(datos.turno || 'x').replace(/[.#$\[\]\/]/g, '') + '_' + (AVISOS_TURNO[datos.tipo] ? 'turno' : datos.tipo);
}
function mandarPendientes_() {
  const cola = api_('correosPendientes') || {};
  Object.keys(cola).sort(function (a, b) { return cola[a].t - cola[b].t; }).forEach(function (k) {
    const p = cola[k], d = p.datos || {};
    const turno = d.turno ? api_('turnosEndo/' + p.pac + '/' + d.turno) : null;
    // Si el turno cambio mientras esperaba (o ya paso), ese aviso no corresponde mas
    const viejo = Date.now() - p.t > 4 * 86400000 || (d.turno && (!turno || (AVISOS_TURNO[d.tipo] && (turno.estado !== AVISOS_TURNO[d.tipo] || inicioTurno_(turno) < Date.now()))));
    const email = viejo ? null : correoPaciente_(p.pac);
    if (!email) { api_('correosPendientes/' + k, 'delete'); return; }
    if (!cupoCorreo_(AVISOS_TURNO[d.tipo] ? 'turno' : 'resto')) return;
    try { mandarEndo_(p.pac, email, api_('pacientes/' + p.pac + '/perfil') || {}, d); api_('correosPendientes/' + k, 'delete'); }
    catch (e) { console.error('Correo pendiente', e); }
  });
}
function prepTexto_(t, cfg) {
  const m = minutos_(t.hora);
  const ant = (t.datos && t.datos.antecedentes) || {};
  const out = [];
  const tardeTurno = m >= 12 * 60;
  let ayuno = 120;
  const sedacion = t.tipo !== 'rsc' || !!(cfg && cfg.rscSedacion);
  if (t.tipo === 'vcc' || t.tipo === 'doble') {
    const p = ENDO_PREP[t.prep] || ENDO_PREP[(cfg && cfg.preparacion) || 'fosfodom'] || ENDO_PREP.peg4;
    const x = t.prepExtra || {}, bolsa = !!ant.ostomia;
    const liquidos = p.liquidos || x.bis || bolsa;
    ayuno = p.ayuno || 120;
    out.push('Hasta el dia del estudio: dieta baja en residuos (sin frutas, verduras, legumbres, semillas ni cereales integrales) y sin hierro por boca.' + (p.fosfato ? ' El dia anterior, tampoco lacteos.' : ''));
    out.push(liquidos ? 'Dia anterior: todo el dia SOLO liquidos claros (agua, caldo colado, te, jugos sin pulpa, gelatina no roja). Nada solido ni leche.' : 'Dia anterior: desayuno y almuerzo livianos; despues del almuerzo, SOLO liquidos claros (agua, caldo colado, te, jugos sin pulpa, gelatina no roja).');
    out.push('Preparacion: ' + p.nombre + '. Primera toma: ' + (tardeTurno && p.tardeT ? p.tardeT : p.tarde) + '. Segunda toma: ' + (tardeTurno && p.mananaT ? p.mananaT : p.manana).replace('{10}', hhmm_(Math.min(600, m - 300))).replace('{ini}', hhmm_(Math.max(0, m - 300))).replace('{fin}', hhmm_(Math.max(0, m - 120))) + '.');
    out.push('Si te da nauseas, para media hora y segui mas despacio. Tus remedios, al menos 2 horas antes de cada toma.');
    if (x.bis) out.push(x.bis === 3 ? 'Bisacodilo: 3 comprimidos de 5 mg a las 15 h del dia anterior.' : 'Bisacodilo: 2 comprimidos de 5 mg antes de cada toma.');
    if (x.enema) out.push('Enemas de solucion fisiologica (250 ml) por el ano para el recto que quedo cerrado: el primero a las ' + hhmm_(m - 180) + ' y el segundo a las ' + hhmm_(m - 120) + '. Acostado/a sobre el lado izquierdo, sin forzar; aguantalo 5 a 10 minutos. No uses enemas de fosfato (Fleet, Enemol).');
    if (bolsa) out.push('Usa una bolsa abierta y trae bolsa y placa de repuesto.');
    if (p.fosfato) out.push('El fosfato deshidrata: toma mucho liquido claro. Si tenes problemas de rinion o de corazon, o tomas remedios para la presion o diureticos, consulta antes de tomarlo.');
  } else if (t.tipo === 'rsc') {
    const sinFosfato = (ant.ostomia && ['munon', 'doble'].indexOf(t.datos.ostomia) > -1) || ant.renal || ant.corazon || ((t.paciente && t.paciente.edad) || 0) >= 65;
    if (sinFosfato) out.push('Preparacion con 2 enemas de solucion fisiologica de 250 ml (no uses los de fosfato, Fleet o Enemol): el primero a las ' + hhmm_(m - 180) + ' y el segundo a las ' + hhmm_(m - 120) + ', acostado/a sobre el lado izquierdo; aguantalos 5 a 10 minutos y despues al banio.');
    else {
      out.push('Preparacion con enemas (comprá en la farmacia el enema de fosfato de sodio, por ejemplo Fleet o Enemol):');
      (ENDO_PREP_RSC[(cfg && cfg.prepRsc) || 'enema2'] || ENDO_PREP_RSC.enema2).forEach(function (x) { out.push(x); });
    }
    if (!sedacion) out.push('Podes tomar un desayuno liviano; despues del enema no comas nada.');
  } else {
    out.push('Ayuno de solidos de 8 horas: no comas nada desde las ' + hhmm_(Math.max(0, m - 480)) + '.');
  }
  if (sedacion) out.push('Liquidos claros solo hasta las ' + hhmm_(Math.max(0, m - ayuno)) + ' (' + (ayuno / 60) + ' horas antes). Despues, nada por boca.');
  if (ant.glp1) out.push('Usas un GLP-1 (semaglutida, tirzepatida...): el dia anterior hace solo dieta liquida y avisa si tenes nauseas o vomitos.');
  if (ant.anticoagulante || ant.antiagregante) out.push('Anticoagulantes o antiagregantes: segui exactamente lo que te indico tu medico; no los suspendas por tu cuenta.');
  if (ant.insulina || ant.antidiabeticos) out.push('Diabetes: la manana del estudio no tomes las pastillas ni te apliques insulina rapida; medi tu glucemia.');
  if (sedacion) out.push('Veni con un adulto que te acompanie: despues de la sedacion no podes manejar ni irte solo/a.');
  out.push('Traé DNI, credencial de la cobertura, el codigo del ticket y los estudios prequirurgicos.');
  return out;
}

/* 23-12-2026 · La orden medica que subio el paciente se borra sola 7 dias despues de la fecha del turno
   (usa los turnos que recordatoriosEndo_ ya leyo: no agrega relojes ni lecturas). */
function purgarOrdenMedica_(turnos) {
  const limite = Date.now() - 7 * 86400000;
  Object.keys(turnos).forEach(function (pac) {
    Object.keys(turnos[pac] || {}).forEach(function (id) {
      const t = turnos[pac][id];
      if (!t || !t.ordenMedica || (t.estado !== 'cancelado' && inicioTurno_(t) > limite)) return;
      if (t.estado === 'suspendido') return; // todavia espera lugar
      api_('ordenMedicaArchivos/' + pac + '/' + id, 'delete');
      api_('turnosEndo/' + pac + '/' + id + '/ordenMedica', 'delete');
    });
  });
}

/* 23-12-2026 · El archivo de la receta se borra solo 7 dias despues del turno (o si se cancelo). El renglon del libro
   (numero, sello, fechas) queda. Solo las de OSEF tienen archivo. Una vez por dia. */
function purgarRecetas_(turnos) {
  const limite = Date.now() - 7 * 86400000, libro = api_('recetasPrep') || {};
  Object.keys(libro).forEach(function (pac) {
    Object.keys(libro[pac] || {}).forEach(function (id) {
      const r = libro[pac][id], t = (turnos[pac] || {})[r.turno];
      if (!r.archivo || r.archivoBorrado || (t && t.estado !== 'cancelado' && (t.estado === 'suspendido' || inicioTurno_(t) > limite))) return;
      api_('recetasPrepArchivos/' + pac + '/' + id, 'delete');
      api_('recetasPrep/' + pac + '/' + id + '/archivoBorrado', 'put', { '.sv': 'timestamp' });
    });
  });
}

function recordatoriosEndo_() {
  const turnos = api_('turnosEndo') || {};
  const cfg = api_('endoConfig') || {};
  const props = PropertiesService.getScriptProperties();
  const app = props.getProperty('APP_URL') || '';
  const ahora = Date.now();
  let enviados = 0;
  Object.keys(turnos).forEach(function (pac) {
    Object.keys(turnos[pac] || {}).forEach(function (id) {
      const t = turnos[pac][id];
      if (!t || t.estado !== 'confirmado' || t.recordatorio) return;
      const ini = inicioTurno_(t);
      if (ini <= ahora || ini - ahora > 48 * 3600000) return;          // solo dentro de las 48 h previas
      if (t.creado && ahora - t.creado < 6 * 3600000) return;           // recien sacado: ya recibio todo
      const email = correoPaciente_(pac);
      if (!email || !cupoCorreo_('turno')) return;
      const lugar = cfg.lugar ? (cfg.lugar.nombre || '') + (cfg.lugar.direccion ? ', ' + cfg.lugar.direccion : '') : '';
      const fecha = diaTexto_(new Date(ini));
      const estado = app ? app + '?turno=' + encodeURIComponent(t.codigo) : '';
      const pasos = prepTexto_(t, cfg).map(function (x) { return '<li style="margin:4px 0">' + esc_(x) + '</li>'; }).join('');
      const html = '<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;padding:20px;background:#fdf2f8;border-radius:18px">' +
        '<div style="border-radius:16px;padding:18px;color:#fff;background:#be185d;background-image:linear-gradient(135deg,#4c1d95,#be185d 55%,#f97316)">' +
        '<div style="font-size:12px;letter-spacing:3px;font-weight:bold">RECORDATORIO · METRIA</div>' +
        '<div style="font-size:24px;font-weight:bold;margin:8px 0">' + esc_(ENDO_ESTUDIOS[t.tipo] || 'Endoscopia') + '</div>' +
        '<div style="font-size:16px">' + esc_(fecha) + ' · ' + hhmm_(minutos_(t.hora)) + ' h · presentate a las ' + hhmm_(minutos_(t.hora) - 30) + '</div>' +
        '<div style="font-size:13px;opacity:.9;margin-top:6px">' + esc_(lugar) + '</div>' +
        '<div style="font-family:monospace;font-size:18px;font-weight:bold;letter-spacing:2px;margin-top:10px">' + esc_(t.codigo) + '</div></div>' +
        '<h3 style="color:#be185d">Tu preparación</h3><ul style="padding-left:18px;color:#334155;font-size:14px">' + pasos + '</ul>' +
        (t.autorizado ? '' : '<p style="padding:12px 14px;border-radius:12px;background:#fff7ed;color:#9a3412;font-size:14px"><b>¿Ya autorizaste el estudio?</b> Si todavía no, pasá por Admisión y Egresos con tu DNI, la credencial y la orden médica.</p>') +
        (estado ? '<p><a href="' + esc_(estado) + '" style="display:inline-block;padding:10px 16px;border-radius:99px;background:#be185d;color:#fff;text-decoration:none;font-weight:bold">Ver mi ticket y el estado del turno</a></p>' : '') +
        '<p style="color:#64748b;font-size:12px">Si no podés venir, cancelá el turno desde la app: el lugar se le ofrece a otra persona de la lista de espera. Datos de salud: no reenvíes este correo.</p></div>';
      MailApp.sendEmail({ to: email, name: 'Metria', subject: 'Recordatorio: tu estudio es el ' + fecha + ' a las ' + hhmm_(minutos_(t.hora)), htmlBody: html, body: 'Recordatorio de tu turno ' + t.codigo + ' el ' + fecha + '. Abri Metria para ver la preparacion.' });
      api_('turnosEndo/' + pac + '/' + id + '/recordatorio', 'put', Date.now());
      api_('turnosEndo/' + pac + '/' + id + '/historial', 'post', { cuando: { '.sv': 'timestamp' }, que: 'Recordatorio enviado por correo (48 h antes)', por: 'sistema' });
      enviados++;
    });
  });
  if (enviados) console.log('Recordatorios enviados: ' + enviados);
  purgarOrdenMedica_(turnos);
  if (new Date().getHours() === 4) purgarRecetas_(turnos);
}

/* =================================================================
   Seguimiento a 10 años: aviso al paciente 30 dias antes de cada control
   (VEDA / VCC) que la app agendo. Misma logica que controlesParaAvisar()
   en js/engine/calendario.js. Se manda una sola vez por control.
   ================================================================= */
const SEG_ESTUDIOS = { veda: 'Endoscopia alta (VEDA)', vcc: 'Colonoscopia (VCC)', rsc: 'Rectosigmoidoscopia' };
/** Controles que informo LUMEN (estudiosLumen/<pac>/<id>/control = meses). Misma cuenta que conLumen() en js/engine/calendario.js:
    en cada parte (alta / baja) vale solo el estudio mas nuevo. */
function controlesConLumen_(seg, lumen) {
  const de = { veda: 'alta', vcc: 'baja' }, partes = function (t) { return t === 'doble' ? ['alta', 'baja'] : t === 'veda' ? ['alta'] : ['baja']; };
  const guardados = (seg && seg.controles) || {}, estudios = (seg && seg.estudios) || {}, ultimo = {}, out = {};
  const ver = function (p, f) { if (f && !(ultimo[p] >= f)) ultimo[p] = f; };
  Object.keys(estudios).forEach(function (k) { partes(estudios[k].tipo).forEach(function (p) { ver(p, estudios[k].fecha); }); });
  Object.keys(lumen || {}).forEach(function (id) { Object.keys(lumen[id].control || {}).forEach(function (t) { ver(de[t], lumen[id].fecha); }); });
  Object.keys(guardados).forEach(function (k) {
    if (k.indexOf('lumen-') === 0) return;
    const c = guardados[k], e = estudios[c.estudio], p = c.parte === 'rsc' ? 'baja' : c.parte;
    if (!(e && ultimo[p] && e.fecha < ultimo[p])) out[k] = c;
  });
  Object.keys(lumen || {}).forEach(function (id) {
    const x = lumen[id];
    Object.keys(x.control || {}).forEach(function (t) {
      const m = Number(x.control[t]), k = 'lumen-' + id + '-' + t, g = guardados[k] || {};
      if (!(m > 0) || x.fecha < ultimo[de[t]]) return;
      const a = x.fecha.split('-').map(Number), d = new Date(Date.UTC(a[0], a[1] - 1 + m, 1));
      d.setUTCDate(Math.min(a[2], new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
      const f = d.toISOString().slice(0, 10);
      out[k] = { tipo: t, fecha: f, ajuste: g.ajuste, avisado: !g.fecha || g.fecha === f ? g.avisado : null, estado: g.estado === 'anulado' || g.estado === 'turno' ? g.estado : x.muestras ? 'provisorio' : 'definitivo' };
    });
  });
  return out;
}
function avisosSeguimiento_() {
  const seg = api_('seguimiento') || {}, lumen = api_('estudiosLumen') || {};
  const app = PropertiesService.getScriptProperties().getProperty('APP_URL') || '';
  const hoy = hoy_();
  const dias = function (iso) { return Math.round((Utilities.parseDate(iso, ZONA, 'yyyy-MM-dd').getTime() - Utilities.parseDate(hoy, ZONA, 'yyyy-MM-dd').getTime()) / 86400000); };
  let enviados = 0;
  Object.keys(Object.assign({}, seg, lumen)).forEach(function (pac) {
    const controles = controlesConLumen_(seg[pac], lumen[pac]);
    Object.keys(controles).forEach(function (id) {
      const c = controles[id];
      if (!c || c.avisado || ['provisorio', 'definitivo', 'turno'].indexOf(c.estado) < 0) return;
      const f = (c.ajuste && c.ajuste.fecha) || c.fecha;
      if (!f || f < hoy || dias(f) > 30) return;
      const email = correoPaciente_(pac);
      if (!email || !cupoCorreo_()) return;
      const mes = Utilities.formatDate(Utilities.parseDate(f, ZONA, 'yyyy-MM-dd'), ZONA, 'd/MM/yyyy');
      const estudio = SEG_ESTUDIOS[c.tipo] || 'Endoscopia';
      const html = '<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;padding:20px;background:#f0fdfa;border-radius:18px">' +
        '<div style="border-radius:16px;padding:18px;color:#fff;background:#0d9488;background-image:linear-gradient(135deg,#0d9488,#6366f1)">' +
        '<div style="font-size:12px;letter-spacing:3px;font-weight:bold">TU PRÓXIMO CONTROL · METRIA</div>' +
        '<div style="font-size:24px;font-weight:bold;margin:8px 0">' + esc_(estudio) + '</div>' +
        '<div style="font-size:16px">Te corresponde alrededor del ' + esc_(mes) + '</div></div>' +
        '<p style="color:#334155;font-size:14px">Según tu último estudio' + (c.estado === 'provisorio' ? ' (fecha provisoria: falta el informe de anatomía patológica)' : '') + ', se acerca la fecha de tu control. Pedí tu turno desde la app.</p>' +
        (app ? '<p><a href="' + esc_(app) + '" style="display:inline-block;padding:10px 16px;border-radius:99px;background:#0d9488;color:#fff;text-decoration:none;font-weight:bold">Pedir mi turno en Metria</a></p>' : '') +
        '<p style="color:#64748b;font-size:12px">Es una orientación según las guías; la indicación final es la de tu médico. Datos de salud: no reenvíes este correo.</p></div>';
      MailApp.sendEmail({ to: email, name: 'Metria', subject: 'Se acerca tu control: ' + estudio, htmlBody: html, body: 'Se acerca tu control de ' + estudio + ' (alrededor del ' + mes + '). Pedi tu turno en Metria.' });
      if (id.indexOf('lumen-') === 0) api_('seguimiento/' + pac + '/controles/' + id + '/fecha', 'put', c.fecha);   // si LUMEN corrige la fecha, se vuelve a avisar
      api_('seguimiento/' + pac + '/controles/' + id + '/avisado', 'put', Date.now());
      api_('seguimiento/' + pac + '/historial', 'post', { cuando: { '.sv': 'timestamp' }, por: 'sistema', que: 'Aviso por correo al paciente: control de ' + estudio + ' el ' + mes });
      enviados++;
    });
  });
  if (enviados) console.log('Avisos de seguimiento enviados: ' + enviados);
}

/* =================================================================
   Lista de espera: cada lugar libre se le ofrece primero a quien se anoto
   antes; si en 12 h no lo toma, pasa al siguiente. Misma logica que
   nuevasOfertas() en js/engine/endoscopia.js.
   ================================================================= */
const HORAS_OFERTA = 12;
function diaISO_(t) { return Utilities.formatDate(new Date(t), ZONA, 'yyyy-MM-dd'); }
function cuposDe_(dia) {
  if (!dia || dia.cerrada) return [];
  const paso = Math.max(10, +dia.minutos || 30), hasta = minutos_(dia.hasta), out = [];
  for (let m = minutos_(dia.desde); m + paso <= hasta; m += paso) out.push(('0' + Math.floor(m / 60)).slice(-2) + ('0' + (m % 60)).slice(-2));
  return out;
}
function libres_(dia, ocup, tipo) {
  const cupos = cuposDe_(dia), n = tipo === 'doble' ? 2 : 1, paso = Math.max(10, +dia.minutos || 30), out = [];
  for (let i = 0; i + n <= cupos.length; i++) {
    const tramo = cupos.slice(i, i + n);
    if (n === 2 && minutos_(tramo[1]) - minutos_(tramo[0]) !== paso) continue;
    // también si el turno se dio con otro horario o duración (la fecha se volvió a abrir distinta)
    if (tramo.some(function (c) { return Object.keys(ocup || {}).some(function (k) { return ocup[k] && Math.abs(minutos_(k) - minutos_(c)) < paso; }); })) continue;
    out.push({ hora: tramo[0], cupos: tramo });
  }
  return out;
}
function endoEspera_() {
  const ult = api_('esperaUltima') || 0;
  if (Date.now() - ult < 60000) return { ok: true };   // como mucho una vez por minuto
  api_('esperaUltima', 'put', Date.now());
  avisarEspera_();
  return { ok: true };
}
const DIAS_ANTICIPACION = 7;
function avisarEspera_() {
  const esperas = api_('esperaEndo') || {};
  if (!Object.keys(esperas).length) return;
  const agenda = api_('agendaEndo') || {};
  const ocup = api_('ocupacionEndo') || {};
  const cfg = api_('endoConfig') || {};
  const app = PropertiesService.getScriptProperties().getProperty('APP_URL') || '';
  const ahora = Date.now(), hoy = diaISO_(ahora), limite = diaISO_(ahora + 60 * 86400000);
  const tomar = function (f, cupos) { ocup[f] = ocup[f] || {}; cupos.forEach(function (k) { ocup[f][k] = 'oferta'; }); };
  const lista = Object.keys(esperas).map(function (p) { return { pac: p, e: esperas[p] }; })
    .filter(function (x) { return x.e && ['veda', 'vcc', 'rsc', 'doble'].indexOf(x.e.tipo) > -1; })
    .sort(function (a, b) { return (a.e.creado || 0) - (b.e.creado || 0); });
  lista.forEach(function (x) { if (x.e.oferta && x.e.oferta.vence > ahora) tomar(x.e.oferta.fecha, x.e.oferta.cupos || []); });
  const primero = diaISO_(ahora + DIAS_ANTICIPACION * 86400000);   // igual que el pedido: 7 dias de anticipacion
  const fechas = Object.keys(agenda).filter(function (f) { return f >= primero && f <= limite && !agenda[f].cerrada; }).sort();
  lista.forEach(function (x) {
    const e = x.e;
    if (e.oferta && e.oferta.vence > ahora) return;
    for (let i = 0; i < fechas.length; i++) {
      const f = fechas[i];
      if (e.antesDe && f >= e.antesDe) break;
      const l = libres_(agenda[f], ocup[f], e.tipo).filter(function (z) { return !(e.ofrecidos && e.ofrecidos[f + '_' + z.hora]); })[0];
      if (!l) continue;
      tomar(f, l.cupos);
      const oferta = { tipo: e.tipo, fecha: f, hora: l.hora, cupos: l.cupos, vence: ahora + HORAS_OFERTA * 3600000 };
      api_('esperaEndo/' + x.pac + '/oferta', 'put', oferta);
      api_('esperaEndo/' + x.pac + '/ofrecidos/' + f + '_' + l.hora, 'put', ahora);
      const email = correoPaciente_(x.pac);
      if (email && cupoCorreo_('turno')) {
        const cuando = diaTexto_(Utilities.parseDate(f, ZONA, 'yyyy-MM-dd')) + ' a las ' + hhmm_(minutos_(l.hora));
        const vence = Utilities.formatDate(new Date(oferta.vence), ZONA, 'd/MM HH:mm');
        const html = '<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:20px;background:#fdf2f8;border-radius:18px">' +
          '<div style="border-radius:16px;padding:18px;color:#fff;background:#7c3aed;background-image:linear-gradient(135deg,#7c3aed,#ec4899)">' +
          '<div style="font-size:12px;letter-spacing:3px;font-weight:bold">LISTA DE ESPERA · METRIA</div>' +
          '<div style="font-size:22px;font-weight:bold;margin:8px 0">Se liberó un lugar: ' + esc_(cuando) + '</div>' +
          '<div>' + esc_(ENDO_ESTUDIOS[e.tipo] || '') + (cfg.lugar && cfg.lugar.nombre ? ' · ' + esc_(cfg.lugar.nombre) : '') + '</div></div>' +
          '<p style="color:#334155">Te lo ofrecemos primero a vos porque estás en la lista de espera. Entrá a la app → Endoscopia → <b>Tomar este lugar</b> antes del <b>' + esc_(vence) + '</b>. Después se le ofrece a la siguiente persona.</p>' +
          (app ? '<p><a href="' + esc_(app) + '#endoscopia" style="display:inline-block;padding:10px 16px;border-radius:99px;background:#7c3aed;color:#fff;text-decoration:none;font-weight:bold">Abrir Metria</a></p>' : '') +
          '<p style="color:#64748b;font-size:12px">Si ya tenías un turno, lo conservás hasta que tu médico confirme este.</p></div>';
        MailApp.sendEmail({ to: email, name: 'Metria', subject: 'Se liberó un lugar para tu estudio: ' + cuando, htmlBody: html, body: 'Se liberó un lugar ' + cuando + '. Entrá a Metria para tomarlo antes del ' + vence + '.' });
      }
      break;
    }
  });
}


/** Devuelve el sello del consentimiento (al medico autorizado o al paciente duenio del turno). */
/* 23-12-2026 · Admision y Egresos autoriza desde el QR del turno, sin usuario: con la clave del sector.
   La clave la elige el medico en Configuracion; aca se guarda SOLO su huella (con sal) en /claveAdmision, que la app no puede leer.
   10 errores en una hora -> una hora sin aceptar claves. */
function guardarClaveAdmision_(d) {
  if (!medicoAutorizado_(d.idToken)) return { ok: false, error: 'no-autorizado' };
  const clave = String(d.clave || '').trim();
  if (clave.length < 6 || clave.length > 40) return { ok: false, error: 'clave-corta' };
  const sal = Utilities.getUuid();
  api_('claveAdmision', 'put', { sal: sal, h: sha_(sal + ':' + clave), t: Date.now() });
  api_('claveAdmisionIntentos', 'delete');
  return { ok: true };
}
function autorizarAdmision_(d) {
  const cod = String(d.codigo || '');
  if (!/^MTR-[2-9A-Z]{4}-[2-9A-Z]{4}$/.test(cod)) return { ok: false, error: 'turno' };
  const c = api_('claveAdmision');
  if (!c || !c.h) return { ok: false, error: 'sin-clave' };
  const i = api_('claveAdmisionIntentos') || { n: 0, desde: Date.now() };
  const vigente = Date.now() - i.desde < 3600000;
  if (vigente && i.n >= 10) return { ok: false, error: 'bloqueado' };
  if (sha_(c.sal + ':' + String(d.clave || '').trim()) !== c.h) {
    api_('claveAdmisionIntentos', 'put', vigente ? { n: i.n + 1, desde: i.desde } : { n: 1, desde: Date.now() });
    return { ok: false, error: 'clave' };
  }
  const publico = api_('estadoTurno/' + cod);
  if (!publico || !publico.t) return { ok: false, error: 'turno' };
  const todos = api_('turnosEndo') || {};
  const pac = Object.keys(todos).filter(function (p) { const x = (todos[p] || {})[publico.t]; return x && x.codigo === cod; })[0];
  const t = pac && todos[pac][publico.t];
  if (!t || ['pedido', 'confirmado'].indexOf(t.estado) < 0) return { ok: false, error: 'turno' };
  if (d.paso === 'autorizar' && t.autorizadoPor !== 'admision') {
    const ruta = 'turnosEndo/' + pac + '/' + publico.t;
    api_(ruta, 'patch', { autorizado: { '.sv': 'timestamp' }, autorizadoPor: 'admision' });
    api_(ruta + '/historial', 'post', { cuando: { '.sv': 'timestamp' }, que: 'Autorizado por Admision y Egresos (con el QR y la clave del sector)', por: 'admision' });
    api_('estadoTurno/' + cod, 'patch', { autorizado: true, actualizado: { '.sv': 'timestamp' } });
    t.autorizadoPor = 'admision';
  }
  // Lo minimo para comprobar que es la persona: nombre y ultimos 3 numeros del DNI
  return { ok: true, turno: { nombre: (t.paciente && t.paciente.n) || '', dni3: String(api_('pacientes/' + pac + '/perfil/dni') || '').slice(-3), estado: t.estado, autorizado: t.autorizadoPor === 'admision' } };
}

function endoSello_(d) {
  const cod = String(d.codigo || '');
  if (!/^MTR-[2-9A-Z]{4}-[2-9A-Z]{4}$/.test(cod)) return { ok: false, error: 'turno' };
  const u = usuarioToken_(d.idToken);
  if (!u) return { ok: false, error: 'no-autorizado' };
  const s = api_('sellos/' + cod);
  if (!s) return { ok: true, sello: null };
  if (String(u.localId) !== s.pac && !medicoAutorizado_(d.idToken)) return { ok: false, error: 'no-autorizado' };
  return { ok: true, sello: { h: s.h, t: s.t } };
}


/* 23-12-2026 · La lectura informativa con IA se quito (el paciente ya tiene su informe explicado en LUMEN).
   Esto queda para borrar, junto con su estudio, las que se hayan armado antes. */
/** Lecturas con IA cuyo estudio ya no existe (borrado, vencido o baja del paciente): se borran (lo llama purgar). */
function purgarLecturas_(estudios) {
  const lect = api_('lecturasIA') || {};
  let n = 0;
  Object.keys(lect).forEach(function (pac) {
    Object.keys(lect[pac] || {}).forEach(function (id) {
      if (!(estudios[pac] && estudios[pac][id])) { api_('lecturasIA/' + pac + '/' + id, 'delete'); n++; }
    });
  });
  // Permisos de pacientes dados de baja
  const perm = api_('lecturaIAPermiso') || {};
  Object.keys(perm).forEach(function (pac) { if (!api_('pacientes/' + pac + '/perfil')) api_('lecturaIAPermiso/' + pac, 'delete'); });
  // Contadores de dias pasados (solo un numero, sin datos de nadie)
  const dias = api_('lecturaIADia') || {};
  const hoy = hoy_();
  Object.keys(dias).forEach(function (k) { if (k < hoy) api_('lecturaIADia/' + k, 'delete'); });
  if (n) console.log('Lecturas con IA borradas junto con su estudio: ' + n);
}
