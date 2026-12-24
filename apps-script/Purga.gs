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
const DB = 'https://COMPLETAR-default-rtdb.firebaseio.com';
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
