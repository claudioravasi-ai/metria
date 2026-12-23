/* Receta de la preparación colónica: libro de recetas y emisión (médico), tarjeta y descarga (paciente). 23-12-2026 */
import { h } from '../core/dom.js';
import { icono } from '../core/iconos.js';
import { tarjeta, chip, aviso, vacio, modal, toast, fecha, fechaHora, hoyISO } from '../core/ui.js';
import { backend } from '../data/servicio.js';
import * as E from '../engine/endoscopia.js';
import * as R from '../engine/recetas.js';
import * as DR from '../data/recetas.js';
import { configCompleta } from '../data/endoscopia.js';
import { descargarBlob, mostrarEnVisor, tamanoLegible } from '../data/archivos.js';

const B = () => backend();
const verFecha = (iso) => String(iso || '').split('-').reverse().join('/');
const error = (e, txt = 'No se pudo guardar. Revisá la conexión.') => { console.error(e); toast(txt, 'error', 7000); };
const oficial = (r) => (r.externo ? `Receta OSEF ${r.externo}${r.token ? ` · token ${r.token}` : ''}` : '');
const esDigital = (r) => r.via === 'digital';
/** «PicoPrep × 2 sobres + bisacodilo + enemas de solución fisiológica» */
export const nombrePrep = (prep, x) => [R.RP[prep]?.corto, x?.bis && `bisacodilo × ${x.bis} comprimidos`, x?.enema && `${x.enema} enemas de solución fisiológica`].filter(Boolean).join(' + ');

/** Aviso de la receta de OSEF que subió el médico (sin adjuntos: se descarga con su cuenta). */
export const seccionesReceta = (r, t) => [['Ya podés descargar tu receta', [`Es la receta de la preparación para tu ${E.ESTUDIOS[t.tipo].corto} del ${E.fechaLarga(t.fecha)}.`, ...R.renglonesRp(r).map((x) => `${x.que}. ${x.como}`), `Número ${r.n}.`, 'Entrá a Metria → Endoscopia → Mis turnos y tocá «Descargar receta».']],
  ['Antes de tomarla', ['Comprala con tiempo y fijate hasta cuándo vale.', 'Tomala solo el día y a la hora que dice tu preparación.']]];
/** La receta digital va en el mismo correo del turno, en su propio PDF, igual que las órdenes de laboratorio y ECG. */
export const seccionOrden = (r, t) => (r && esDigital(r) && r.estado === 'emitida' ? [['Orden: Preparación para la colonoscopia', ['Rp/', ...R.renglonesRp(r).map((x) => `${x.que}. ${x.como}`), `Diagnóstico: ${R.dxReceta(t.tipo)}. Receta ${r.n}`]]] : []);

/* ======================= HOJA (mismo diseño que las otras órdenes) ======================= */
export function hojaReceta(r, { perfil = {}, t, config }) {
  const cfg = configCompleta(config), info = E.RECETA_INFO.preparacion, dni = String(perfil.dni || '').replace(/\D/g, ''), dig = esDigital(r);
  const dato = (k, v) => h('div', h('dt', k), h('dd', v || '—')), med = r.medico || cfg.medico.nombre || 'Médico/a actuante', mat = [cfg.medico.especialidad, r.matricula || cfg.medico.matricula].filter(Boolean).join(' · ');
  return h('div.ordenes-impresion', h('section.orden-hoja.rx', { style: { '--rx': info.color } },
    h('div.rx-banda', h('span', dig ? 'RECETA DIGITAL' : 'DATOS PARA EL RECETARIO DE OSEF'), h('span', `${r.n}${r.emitida ? ` · ${verFecha(r.emitida)}` : ''}`)),
    h('header.rx-cab', h('div.rx-lugar', h('strong', cfg.lugar.nombre), cfg.lugar.direccion ? h('small', cfg.lugar.direccion) : null, h('small', 'Endoscopia digestiva')),
      h('div.rx-medtop', h('strong', med), h('small', mat))),
    h('div.rx-tipo', h('span.rx-chip', info.tipo), h('h2.rx-tit', 'Preparación para la colonoscopia'), h('small', `Dónde: ${info.donde}`)),
    h('dl.rx-pac', dato('Paciente', r.paciente), dato('DNI', dni ? Number(dni).toLocaleString('es-AR') : ''), dato('Nacimiento', verFecha(perfil.fechaNac)),
      dato('Sexo', { F: 'Femenino', M: 'Masculino' }[perfil.sexo]), dato('Cobertura', r.cobertura || 'Particular'), dato('N.º de afiliado', r.afiliado)),
    h('div.rx-cuerpo', h('span.rx-sig', { 'aria-label': 'Receta' }, 'Rp/'), h('ol.rx-items', ...R.renglonesRp(r).map((x, k) => h('li', h('span.rx-n', String(k + 1).padStart(2, '0')), h('span.rx-txt', h('strong', x.que), h('br'), x.como), h('span.rx-check', { 'aria-hidden': 'true' }))))),
    h('p.rx-dx', h('strong', 'Diagnóstico / motivo'), R.dxReceta(t?.tipo)),
    dig ? h('div.rx-pie', h('aside.rx-tips', h('strong', 'Para tener en cuenta'), h('ul', ...info.tips.map((x) => h('li', x)))),
      h('div.rx-firma', cfg.medico.firma ? h('img', { src: cfg.medico.firma, alt: 'Firma del médico' }) : h('span.rx-sin-firma'), h('strong', med), h('small', mat), h('small.rx-autor', 'Firma autorizada · emitida con Metria'))) : null,
    h('footer.rx-legal', h('span', dig ? `${E.PIE_RECETA}${r.sello ? ` Control: ${r.sello.slice(0, 12)}.` : ''}` : oficial(r) || 'Falta hacerla en el recetario de OSEF.'), h('span.rx-legal-n', r.n))));
}
const textoCopia = (r, { perfil, t, config }) => {
  const c = configCompleta(config);
  return [`Paciente: ${r.paciente}`, `DNI: ${perfil.dni || ''}`, `Fecha de nacimiento: ${verFecha(perfil.fechaNac)}`, `Sexo: ${{ F: 'Femenino', M: 'Masculino' }[perfil.sexo] || ''}`, `Cobertura: ${r.cobertura || 'Particular'}`, `N.º de afiliado: ${r.afiliado || ''}`,
    ...R.renglonesRp(r).map((x, i) => `Rp/ ${i + 1}: ${x.que}. ${x.como}`), `Diagnóstico: ${R.dxReceta(t.tipo)}`, `Médico: ${c.medico.nombre} ${c.medico.matricula}`, `Referencia: ${r.n}`].join('\n');
};
const botonCopiar = (r, datos) => h('button.btn.btn--suave', { type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(textoCopia(r, datos)); toast('Datos copiados', 'ok'); } catch { toast('El navegador no dejó copiar. Pasalos mirando la hoja.', 'error', 6000); } } }, icono('archivo', { tam: 16 }), 'Copiar los datos');
async function imprimirHoja(r, datos) { const { imprimir } = await import('./endoscopia.js'); imprimir(hojaReceta(r, datos), `Receta ${r.n} - ${r.paciente || 'paciente'}`); }

/* ======================= MÉDICO ======================= */
const perfilDe = (pac) => B().leer(`pacientes/${pac}/perfil`).then((p) => p || {});
const edadDe = (p, en) => { if (!p.fechaNac) return null; const n = new Date(`${p.fechaNac}T12:00:00`), d = new Date(en); return d.getFullYear() - n.getFullYear() - (d.getMonth() < n.getMonth() || (d.getMonth() === n.getMonth() && d.getDate() < n.getDate()) ? 1 : 0); };

/** Ventana para elegir la preparación: cada opción dice si conviene y por qué. Devuelve { prep, extra, porque } o null si vuelve. */
function elegirPrep(x, edad, actual, titulo) {
  const datos = x.t.datos || {}, os = R.ostomiaDe(datos);
  return new Promise((res) => {
    const st = { prep: actual || null, motivo: '' };
    const contra = (k) => R.motivosContra(k, datos, edad);
    const razon = h('textarea', { id: 'prep-razon', rows: 2, maxlength: 200, oninput: () => { st.motivo = razon.value.trim(); revisar(); } });
    const caja = h('div.campo', h('label', { for: 'prep-razon' }, 'Por qué igual la indicás (queda en el turno)'), razon);
    const falta = h('p.ayuda.confirmar-falta', { 'aria-live': 'polite' }), suma = h('p.ayuda');
    const btn = h('button.btn.btn--primario', { type: 'button', onclick: () => m.cerrar({ prep: st.prep, extra: R.extrasPrep(st.prep, datos, edad), porque: st.motivo }) }, 'Usar esta preparación');
    const pide = () => st.prep && contra(st.prep).length > 0;
    const revisar = () => {
      caja.style.display = pide() ? '' : 'none';
      const f = !st.prep ? 'elegí una preparación' : pide() && st.motivo.length < 4 ? 'escribí la razón' : '', ex = st.prep ? R.extrasPrep(st.prep, datos, edad) : {};
      btn.disabled = !!f; falta.textContent = f ? `Para seguir, ${f}.` : '';
      suma.textContent = ex.bis || ex.enema ? `Se suma a la receta: ${[ex.bis && `${ex.bis} comprimidos de bisacodilo de 5 mg`, ex.enema && `${ex.enema} enemas de solución fisiológica de 250 ml`].filter(Boolean).join(' y ')}.` : '';
    };
    const m = modal({ titulo, ancho: 600, alCerrar: (v) => res(v || null),
      cuerpo: h('div', h('p', h('strong', x.t.paciente?.n || 'Paciente'), ` · ${E.ESTUDIOS[x.t.tipo].corto} · ${E.fechaLarga(x.t.fecha)}${edad != null ? ` · ${edad} años` : ''}`),
        os ? aviso('aviso', `${R.OSTOMIAS[os].corto}.${R.OSTOMIAS[os].elige ? ' La preparación depende de qué operación tiene: revisala antes de elegir y sumá tus indicaciones.' : ''}`) : null,
        h('div.prep-opciones', ...Object.entries(R.RP).filter(([k]) => !R.vedada(k, datos)).map(([k, p]) => { const c = contra(k); return h('label.check.prep-opcion', h('input', { type: 'radio', name: 'prep', checked: st.prep === k, onchange: () => { st.prep = k; revisar(); } }), h('span', h('strong', p.corto), h(`small.${c.length ? 'prep-no' : 'prep-si'}`, c.length ? `No conviene: ${c.join(', ')}` : R.OSTOMIAS[os]?.elige ? 'La más segura para sus sales; la cantidad depende de la operación' : 'Se puede usar en este paciente'))); })),
        R.vedada('pico', datos) ? h('p.ayuda', 'Con enfermedad renal no se ofrecen Fosfo-Dom ni PicoPrep: el fosfato y el magnesio se acumulan.') : null,
        suma, caja, falta),
      acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar(null) }, 'Volver'), btn] });
    revisar();
  });
}
const conPrep = (t, el, auto, distinta) => ({ ...t, prep: el.prep, prepExtra: Object.keys(el.extra || {}).length ? el.extra : null, porque: el.porque || '', auto, fijar: true, distinta });
const edadDelTurno = async (x) => edadDe(await perfilDe(x.pac), `${x.t.fecha}T12:00:00`);
/** La que elige la app para este paciente (o null si la tiene que elegir el médico). */
function elegidaSola(x, ctx, edad) {
  const a = R.prepAuto(x.t, configCompleta(ctx.config), edad);
  return { a, t: a.prep ? conPrep(x.t, { prep: a.prep, extra: R.extrasPrep(a.prep, x.t.datos, edad), porque: a.porque.join(', ') }, true, false) : null };
}
/** Fija la preparación antes de dejar firme el turno. Solo pregunta si no hay una segura para elegir sola. */
export async function definirPrep(x, ctx) {
  if (!R.tieneColon(x.t.tipo) || x.t.prep) return x.t;
  const edad = await edadDelTurno(x), { t } = elegidaSola(x, ctx, edad);
  if (t) return t;
  const el = await elegirPrep(x, edad, null, 'Elegí la preparación');
  return el && conPrep(x.t, el, false, true);
}
/** Dentro de «Confirmar turno»: qué preparación va, por qué, y el botón para cambiarla. */
export async function cajaPrep(x, ctx, alCambiar) {
  if (!R.tieneColon(x.t.tipo)) return { el: null, valor: () => x.t };
  const edad = await edadDelTurno(x), sola = elegidaSola(x, ctx, edad), el = h('div.prep-caja');
  let t = x.t.prep ? x.t : sola.t;
  const pintar = () => {
    el.replaceChildren(h('div', h('small', 'Preparación y receta'), h('strong', t ? nombrePrep(t.prep, t.prepExtra) : 'Falta elegirla'),
      h('p', !t ? `La app no la elige sola: ${sola.a.porque.join(', ')}.` : t.auto ? (t.porque ? `La eligió la app: ${t.porque}.` : 'Es la habitual del consultorio y este paciente no marcó nada que la contraindique.') : `La elegiste vos.${t.porque ? ` Razón: ${t.porque}.` : ''}`)),
    h('button.btn.btn--suave', { type: 'button', onclick: async () => { const n = await elegirPrep(x, edad, t?.prep, t ? 'Cambiar la preparación' : 'Elegí la preparación'); if (n) { t = conPrep(x.t, n, false, n.prep !== sola.a.prep); pintar(); } } }, icono('editar', { tam: 15 }), t ? 'Cambiar' : 'Elegir'));
    alCambiar(t);
  };
  pintar();
  return { el, valor: () => t };
}
/** Guarda la preparación y deja la receta hecha, con su número y la firma. Las de OSEF quedan para que las suba el médico. */
export async function dejarReceta(x, t, ctx) {
  if (!R.tieneColon(t.tipo)) return null;
  const cfg = configCompleta(ctx.config);
  try {
    if (t.fijar) await DR.cambiarPrep(x.pac, x.id, t, { prep: t.prep, extra: t.prepExtra || {}, porque: t.porque, auto: t.auto });
    const ya = R.recetaDe(ctx.recetas?.[x.pac], x.id);
    if (ya && ya.r.estado !== 'preparada') return ya.r;
    const rec = ya || await DR.prepararReceta(x.pac, x.id, t, cfg);
    if (!esDigital(rec.r)) { toast(`Receta ${rec.r.n}: hacela en el recetario de OSEF y subila desde «Recetas».`, 'info', 8000); return rec.r; }
    return await emitirSola(x, rec, cfg);
  } catch (e) { error(e, 'El turno quedó bien, pero la receta no se pudo hacer. Hacela desde Endoscopia → Recetas.'); return null; }
}
async function emitirSola(x, rec, cfg) {
  const falta = R.faltaFirma(cfg);
  if (falta.length) { toast(`La receta quedó sin emitir: falta ${falta.join(', ')} en Configuración.`, 'error', 9000); return rec.r; }
  const n = await DR.emitirDigital(x.pac, rec.id, rec.r, cfg);
  toast(`Receta ${n.n} hecha. Está en «Recetas», lista para transcribir.`, 'ok', 7000);
  return n;
}

/** Subir la receta de OSEF: 1 los datos listos para copiar, 2 lo que devolvió OSEF. */
async function subirOsef(x, rec, ctx) {
  let perfil; try { perfil = await perfilDe(x.pac); } catch (e) { return error(e, 'No se pudieron traer los datos del paciente.'); }
  const cfg = configCompleta(ctx.config), { r, id } = rec;
  const st = { externo: '', token: '', emitida: hoyISO(B().ahora()), archivo: null, revisada: false };
  const falta = h('p.ayuda.confirmar-falta', { 'aria-live': 'polite' });
  const btn = h('button.btn.btn--primario', { type: 'button', disabled: true }, icono('ok', { tam: 16 }), 'Entregar al paciente');
  const revisar = () => { const f = R.faltaEntrega(st); btn.disabled = !!f.length; falta.textContent = f.length ? `Falta: ${f.join(', ')}.` : ''; };
  const texto = (etq, k, extra = {}, ayuda = '') => h('div.campo', h('label', { for: `rc-${k}` }, etq), h('input', { id: `rc-${k}`, type: 'text', autocomplete: 'off', value: st[k], oninput: (e) => { st[k] = e.target.value; revisar(); }, ...extra }), ayuda ? h('small.ayuda', ayuda) : null);
  const nomArch = h('p.ayuda', { 'aria-live': 'polite' }, 'Todavía no elegiste el archivo.');
  const input = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,application/pdf', hidden: true, onchange: async () => {
    const f = input.files[0]; input.value = ''; if (!f) return;
    nomArch.textContent = 'Preparando…';
    try { st.archivo = await DR.archivoLiviano(f); nomArch.textContent = `✓ ${st.archivo.nombre} · ${tamanoLegible(st.archivo.blob.size)}`; if (st.archivo.recortada) toast('El PDF tiene más de 3 hojas: se toman las 3 primeras.', 'info', 7000); }
    catch (e) { st.archivo = null; nomArch.textContent = 'Todavía no elegiste el archivo.'; toast(e.code === 'orden/tipo' ? e.message : 'No se pudo leer ese archivo.', 'error', 7000); }
    revisar();
  } });
  const verArch = h('button.btn-link', { type: 'button', onclick: () => { if (st.archivo) verArchivo('Receta que vas a entregar', async () => st.archivo.blob, st.archivo.mime); else toast('Primero elegí el archivo', 'info'); } }, 'Verlo');
  const url = cfg.recetario.osef, datos = { perfil, t: x.t, config: ctx.config };
  btn.onclick = async () => {
    btn.disabled = true;
    const p = ctx.perfil.datos;
    try {
      const n = await DR.entregarReceta(x.pac, id, r, { ...st, medico: `${p.nombre} ${p.apellido}`, matricula: `${p.matricula?.tipo || ''} ${p.matricula?.numero || ''}`.trim() });
      m.cerrar(); toast(`Receta ${r.n} entregada`, 'ok');
      await ctx.avisarReceta(x, n);
    } catch (e) { error(e, 'No se pudo entregar. Revisá la conexión y probá de nuevo.'); revisar(); }
  };
  const m = modal({ titulo: `Receta de OSEF · ${r.n}`, ancho: 760,
    cuerpo: h('div.receta-emitir',
      h('h3.endo-sub', '1 · Hacela en el recetario de OSEF'), hojaReceta(r, datos),
      h('div.botones', botonCopiar(r, datos), /^https:\/\//.test(url || '') ? h('a.btn.btn--suave', { href: url, target: '_blank', rel: 'noopener noreferrer' }, icono('flechaDer', { tam: 16 }), 'Abrir OSEF') : null),
      h('h3.endo-sub', '2 · Subí la receta'),
      h('div.receta-paso', texto('Número de receta de OSEF', 'externo', { maxlength: 40 }), texto('Token (si te lo dio)', 'token', { maxlength: 40 }), texto('Fecha de la receta', 'emitida', { type: 'date', max: hoyISO(B().ahora()) })),
      h('div.campo', h('span.etiqueta', 'Archivo de la receta (PDF o foto)'), h('div.botones', h('button.btn.btn--suave', { type: 'button', onclick: () => input.click() }, icono('subir', { tam: 16 }), 'Elegir archivo'), verArch), input, nomArch),
      h('label.check', h('input', { type: 'checkbox', onchange: (e) => { st.revisada = e.target.checked; revisar(); } }), h('span', `La revisé: es para ${r.paciente}, DNI ${perfil.dni || '—'}, y la emití yo.`)), falta),
    acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Volver'), btn] });
  revisar();
}
/** La receta hecha por la app, para mirarla mientras se transcribe. */
async function verDigital(x, rec, ctx) {
  let perfil; try { perfil = await perfilDe(x.pac); } catch (e) { return error(e, 'No se pudieron traer los datos del paciente.'); }
  const { r } = rec, datos = { perfil, t: x.t, config: ctx.config }, pend = r.estado === 'emitida' && !r.transcripta;
  const m = modal({ titulo: `Receta ${r.n}`, ancho: 760, cuerpo: h('div.receta-emitir', hojaReceta(r, datos),
    h('div.botones', botonCopiar(r, datos), h('button.btn.btn--suave', { type: 'button', onclick: () => imprimirHoja(r, datos) }, icono('imprimir', { tam: 16 }), 'Imprimir o guardar PDF'))),
  acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Volver'), pend ? h('button.btn.btn--primario', { type: 'button', onclick: async (ev) => { if (await transcripta(x, rec, ev.currentTarget)) m.cerrar(); } }, icono('ok', { tam: 16 }), 'Ya la transcribí') : null].filter(Boolean) });
}
async function transcripta(x, rec, b) {
  b.disabled = true;
  try { await DR.marcarTranscripta(x.pac, rec.id, rec.r); toast(`Receta ${rec.r.n}: transcripta`, 'ok'); return true; } catch (e) { error(e); b.disabled = false; return false; }
}
async function verArchivo(titulo, traer, mime) {
  const visor = h('div.visor', h('div.visor-carga', h('p', 'Trayendo la receta…'))); let limpiar = () => {};
  modal({ titulo, ancho: 760, cuerpo: visor, alCerrar: () => limpiar() });
  try { limpiar = await mostrarEnVisor(await traer(), { mime, nombre: mime === 'application/pdf' ? 'receta.pdf' : 'receta.jpg', titulo }, visor); }
  catch (e) { console.warn(e); visor.replaceChildren(vacio('alerta', ...problema(e))); }
}
const problema = (e) => (e.code === 'receta/alterada' ? ['No la uses', 'El archivo no coincide con el que entregó el médico. Avisá al consultorio.'] : ['No disponible', e.code === 'receta/no-esta' ? 'El archivo ya se borró: se guarda hasta 7 días después del turno.' : 'No hay conexión o no tenés permiso para verla.']);

function anular(x, rec) {
  const motivo = h('input', { id: 'rc-motivo', type: 'text', maxlength: 200, oninput: () => { btn.disabled = motivo.value.trim().length < 4; } });
  const btn = h('button.btn.btn--peligro', { type: 'button', disabled: true, onclick: async () => { btn.disabled = true; try { await DR.anularReceta(x.pac, rec.id, rec.r, motivo.value); m.cerrar(); toast(`Receta ${rec.r.n} anulada`, 'ok'); } catch (e) { error(e); btn.disabled = false; } } }, 'Anular receta');
  const m = modal({ titulo: `Anular ${rec.r.n}`, ancho: 520, cuerpo: h('div', h('p', 'El número no se vuelve a usar y queda en el libro como anulada. El paciente deja de verla.'),
    rec.r.transcripta || (rec.r.via === 'osef' && rec.r.estado === 'emitida') ? aviso('aviso', `Ya la pasaste ${rec.r.via === 'osef' ? 'a OSEF' : 'a tu recetario'}: anulala también ahí.`) : null, h('div.campo', h('label', { for: 'rc-motivo' }, 'Motivo'), motivo)),
    acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Volver'), btn] });
}

const todas = (ctx) => Object.entries(ctx.recetas || {}).flatMap(([pac, l]) => Object.entries(l || {}).map(([id, r]) => ({ pac, id, r, t: ctx.turnos?.[pac]?.[r.turno] })));
const sinReceta = (ctx) => Object.entries(ctx.turnos || {}).flatMap(([pac, l]) => Object.entries(l || {}).filter(([id, t]) => t.fecha >= hoyISO(B().ahora()) && R.necesitaReceta(t, ctx.recetas?.[pac], id)).map(([id, t]) => ({ pac, id, t })));
const porEmitir = (ctx) => todas(ctx).filter((y) => R.estadoReceta(y.r, y.t) === 'preparada' && ['confirmado', 'suspendido', 'admitido'].includes(y.t.estado) && y.t.fecha >= hoyISO(B().ahora()));
const porTranscribir = (ctx) => todas(ctx).filter((y) => R.faltaTranscribir(y.r, y.t, hoyISO(B().ahora())));
export const recetasPendientes = (ctx) => porEmitir(ctx).length + sinReceta(ctx).length + porTranscribir(ctx).length;

/** Lo que se ve y se hace de la receta en cada turno. */
export function recetaDelTurno(x, ctx) {
  if (!R.tieneColon(x.t.tipo) || !['confirmado', 'suspendido', 'admitido'].includes(x.t.estado)) return { chip: null, accion: null };
  const rec = R.recetaDe(ctx.recetas?.[x.pac], x.id), est = rec && R.estadoReceta(rec.r, x.t), falta = rec && R.faltaTranscribir(rec.r, x.t, hoyISO(B().ahora()));
  return { falta: !rec || est === 'preparada', chip: chip(rec ? `Receta: ${falta ? 'para transcribir' : R.ESTADOS_RECETA[est][0].toLowerCase()} · ${R.RP[rec.r.prep].corto}` : 'Sin receta de la preparación', rec && !falta ? R.ESTADOS_RECETA[est][1] : 'aviso', 'archivo'),
    accion: !rec ? botonPreparar(x, ctx) : est === 'preparada' ? botonEmitir(x, rec, ctx) : esDigital(rec.r) ? h('button.btn.btn--suave', { type: 'button', onclick: () => verDigital(x, rec, ctx) }, icono('archivo', { tam: 15 }), 'Ver receta') : null,
    cambiar: x.t.estado !== 'admitido' ? h('button.btn.btn--suave', { type: 'button', onclick: () => cambiarPreparacion(x, rec, ctx) }, icono('editar', { tam: 15 }), 'Cambiar preparación') : null };
}
const botonEmitir = (x, rec, ctx) => (esDigital(rec.r)
  ? h('button.btn.btn--primario', { type: 'button', onclick: async (ev) => { const b = ev.currentTarget; b.disabled = true; try { const n = await emitirSola(x, rec, configCompleta(ctx.config)); if (n.estado === 'emitida') await ctx.avisarPrep(x, n); } catch (e) { error(e); } b.disabled = false; } }, icono('editar', { tam: 15 }), 'Emitir receta')
  : h('button.btn.btn--primario', { type: 'button', onclick: () => subirOsef(x, rec, ctx) }, icono('subir', { tam: 15 }), 'Subir receta de OSEF'));
const botonPreparar = (x, ctx) => h('button.btn.btn--suave', { type: 'button', onclick: async (ev) => { const b = ev.currentTarget; b.disabled = true; try { const t = await definirPrep(x, ctx); if (t) { const r = await dejarReceta(x, t, ctx); if (r) await ctx.avisarPrep({ ...x, t }, r); } } catch (e) { error(e); } b.disabled = false; } }, icono('mas', { tam: 15 }), 'Hacer la receta');
/** Otra preparación con el turno ya confirmado: se anula la receta anterior, sale una nueva y el paciente recibe las indicaciones. */
async function cambiarPreparacion(x, rec, ctx) {
  try {
    const actual = x.t.prep || rec?.r.prep, el = await elegirPrep(x, await edadDelTurno(x), actual, 'Cambiar la preparación');
    if (!el || (el.prep === actual && JSON.stringify(R.extrasPrep(el.prep, x.t.datos)) === JSON.stringify(x.t.prepExtra || {}) && rec)) return;
    const t = await DR.cambiarPrep(x.pac, x.id, x.t, el);
    if (rec) await DR.anularReceta(x.pac, rec.id, rec.r, 'Se cambió la preparación');
    const r = await dejarReceta(x, t, { ...ctx, recetas: null });
    if (rec && (rec.r.transcripta || rec.r.externo)) toast(`La receta ${rec.r.n} ya la habías pasado a tu recetario: anulala también ahí.`, 'info', 10000);
    await ctx.avisarPrep({ ...x, t }, r);
  } catch (e) { error(e); }
}

/** Un renglón del libro: qué es, su código oficial y todo su seguimiento. */
function renglon(y, ctx, { nombre = false } = {}) {
  const { r, t } = y, est = R.estadoReceta(r, t), x = { pac: y.pac, id: r.turno, t }, rec = { id: y.id, r }, viva = r.estado !== 'anulada';
  return h('li.receta-fila', h('div', h('strong', nombre ? r.paciente || 'Paciente' : nombrePrep(r.prep, r.extra)), h('small.num', r.n),
    h('small', [nombre ? nombrePrep(r.prep, r.extra) : null, r.cobertura || 'Particular', t ? `${E.ESTUDIOS[t.tipo].corto} del ${E.fechaCorta(t.fecha)}` : null].filter(Boolean).join(' · ')), oficial(r) ? h('small.num.receta-codigo', oficial(r)) : null,
    r.entregada ? h('small', `Emitida ${fechaHora(r.entregada)}${r.transcripta ? ` · transcripta ${fecha(r.transcripta)}` : ''}${r.descargada ? ` · vista por el paciente ${fecha(r.descargada)}` : ''}${r.comprada ? ` · comprada ${fecha(r.comprada)}` : ''}`) : null, r.motivo ? h('small', `Motivo: ${r.motivo}`) : null),
  chip(...R.ESTADOS_RECETA[est]), h('div.botones',
    est === 'preparada' && ['confirmado', 'suspendido', 'admitido'].includes(t.estado) ? botonEmitir(x, rec, ctx) : null,
    R.faltaTranscribir(r, t, hoyISO(B().ahora())) ? h('button.btn.btn--primario', { type: 'button', onclick: (ev) => transcripta(x, rec, ev.currentTarget) }, icono('ok', { tam: 15 }), 'Ya la transcribí') : null,
    r.estado === 'emitida' && esDigital(r) && t ? h('button.btn-link', { type: 'button', onclick: () => verDigital(x, rec, ctx) }, 'Ver receta') : null,
    r.archivo && r.estado === 'emitida' && !r.archivoBorrado ? h('button.btn-link', { type: 'button', onclick: () => verArchivo(`${r.n} · ${r.paciente}`, () => DR.traerReceta(y.pac, y.id, r), r.archivo.mime) }, 'Ver receta') : null,
    viva ? h('button.btn-link.btn-peligro', { type: 'button', onclick: () => anular(x, rec) }, 'Anular') : null));
}
const delPaciente = (ctx, pac) => todas(ctx).filter((y) => y.pac === pac).sort((a, b) => b.r.anio - a.r.anio || b.r.num - a.r.num);

/** El libro de UN paciente (en su ficha). */
export function libroPaciente(ctx, pac) {
  const l = delPaciente(ctx, pac), faltan = sinReceta(ctx).filter((y) => y.pac === pac);
  return tarjeta(`Libro de recetas${l.length ? ` (${l.length})` : ''}`, { icono: 'archivo', seccion: 'endoscopia' },
    l.length || faltan.length ? h('ul.receta-lista', ...faltan.map((y) => filaSin(y, ctx)), ...l.map((y) => renglon(y, ctx))) : h('p.ayuda', 'Todavía no tiene. Se arma sola, con su número, cuando confirmás una colonoscopia.'));
}
const filaSin = (y, ctx) => h('li.receta-fila', h('div', h('strong', y.t.paciente?.n || 'Paciente'), h('small', `${E.ESTUDIOS[y.t.tipo].corto} del ${E.fechaCorta(y.t.fecha)} · ${y.t.datos?.cobertura || 'Particular'}`)), h('div.botones', botonPreparar(y, ctx)));

const M = { q: '', abierto: new Set() };
const sinTilde = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function tabRecetas(ctx) {
  const porFecha = (a, b) => a.t.fecha.localeCompare(b.t.fecha), emitir_ = porEmitir(ctx).sort(porFecha), pasar = porTranscribir(ctx).sort(porFecha), faltan = sinReceta(ctx).sort((a, b) => a.t.fecha.localeCompare(b.t.fecha));
  const nombres = [...new Set(todas(ctx).map((y) => y.pac))].map((pac) => ({ pac, l: delPaciente(ctx, pac) })).map((g) => ({ ...g, n: g.l[0].r.paciente || 'Paciente' })).sort((a, b) => a.n.localeCompare(b.n, 'es'));
  const caja = h('div.ord-envs');
  const pintar = () => {
    const g = nombres.filter((x) => sinTilde(x.n + x.l.map((y) => ` ${y.r.n} ${y.r.externo || ''}`).join('')).includes(sinTilde(M.q)));
    caja.replaceChildren(...(g.length ? g.map((x) => h('details.ord-env', { open: M.abierto.has(x.pac), ontoggle: (e) => { M.abierto[e.currentTarget.open ? 'add' : 'delete'](x.pac); } },
      h('summary.ord-env-fila', h('span.envio-ico', icono('usuario', { tam: 18 })), h('span.ord-env-quien', h('strong', x.n), h('small', `Última: ${x.l[0].r.n}`)), h('span.ord-env-n', `${x.l.length} ${x.l.length === 1 ? 'receta' : 'recetas'}`), h('span.ord-env-flecha', { 'aria-hidden': 'true' }, '›')),
      h('div.ord-env-cuerpo', h('ul.receta-lista', ...x.l.map((y) => renglon(y, ctx)))))) : [vacio('archivo', nombres.length ? 'Nadie con ese nombre' : 'Todavía no hay', nombres.length ? 'Probá con otra parte del nombre o con el número de receta.' : 'Cada paciente va a tener acá su propio libro. Ninguna receta se borra.')]));
  };
  pintar();
  return h('div.endo-med',
    faltan.length ? tarjeta(`Sin receta (${faltan.length})`, { icono: 'alerta', seccion: 'endoscopia' }, h('p.ayuda', 'Colonoscopias confirmadas que hoy no tienen una receta vigente.'), h('ul.receta-lista', ...faltan.map((y) => filaSin(y, ctx)))) : null,
    emitir_.length ? tarjeta(`Falta emitir (${emitir_.length})`, { icono: 'subir', seccion: 'endoscopia' }, h('p.ayuda', 'Las de OSEF, Plan SUMAR, Incluir Salud y PROMEFU las hacés en el recetario de OSEF y las subís acá.'), h('ul.receta-lista', ...emitir_.map((y) => renglon(y, ctx, { nombre: true })))) : null,
    tarjeta(`Para transcribir (${pasar.length})`, { icono: 'editar', seccion: 'endoscopia' }, h('p.ayuda', 'La app ya las hizo, con número y firma, al confirmar cada colonoscopia, y el paciente ya las tiene. Pasalas a tu recetario y marcalas.'),
      pasar.length ? h('ul.receta-lista', ...pasar.map((y) => renglon(y, ctx, { nombre: true }))) : h('p', 'No queda ninguna para transcribir.')),
    tarjeta('Libro de cada paciente', { icono: 'archivo', seccion: 'endoscopia' },
      nombres.length ? h('div.campo', h('label', { for: 'libro-q' }, 'Buscar por nombre o número de receta'), h('input', { id: 'libro-q', type: 'search', autocomplete: 'off', value: M.q, oninput: (e) => { M.q = e.target.value.trim(); pintar(); } })) : null, caja));
}

/* ======================= PACIENTE ======================= */
export function tarjetaReceta(ctx, id, t) {
  if (!R.tieneColon(t.tipo) || !['confirmado', 'suspendido', 'admitido'].includes(t.estado)) return null;
  const rec = R.recetaDe(ctx.recetas, id), est = rec ? R.estadoReceta(rec.r, t) : 'preparada', lista = est !== 'preparada';
  const cuerpo = [];
  if (!lista) cuerpo.push(h('p', 'Tu médico está haciendo la receta de la preparación. Cuando esté, te avisamos por correo y la ves acá.'));
  else {
    const { r } = rec, dig = esDigital(r);
    cuerpo.push(h('div.receta-pac', h('span.rx-sig', { 'aria-hidden': 'true' }, 'Rp/'), h('div', ...R.renglonesRp(r).map((m) => h('div.receta-item', h('strong', m.que), h('small', m.como))), h('small.num', r.n), oficial(r) ? h('small.num.receta-codigo', oficial(r)) : null)),
      h('p.ayuda', `Emitida el ${verFecha(r.emitida)} por ${r.medico} ${r.matricula}. Comprala con tiempo y tomala solo el día y a la hora que dice tu preparación.`),
      dig ? h('p.ayuda', r.transcripta ? `Tu médico ya la pasó a su recetario el ${fecha(r.transcripta)}: pedísela para la farmacia.` : 'Para comprarla, la farmacia puede pedirte la receta que hace tu médico en su recetario. La está preparando con estos mismos datos.') : null,
      h('div.botones', dig ? h(`button.btn.${r.descargada ? 'btn--suave' : 'btn--primario'}`, { type: 'button', onclick: () => verMia(ctx, rec, t) }, icono('archivo', { tam: 16 }), 'Ver receta') : r.archivoBorrado ? null : h(`button.btn.${r.descargada ? 'btn--suave' : 'btn--primario'}`, { type: 'button', onclick: async (ev) => {
        const b = ev.currentTarget; b.disabled = true;
        try { descargarBlob(await DR.traerReceta(ctx.uid, rec.id, r), `receta-${r.n}.${r.archivo.mime === 'application/pdf' ? 'pdf' : 'jpg'}`); await DR.marcarPaciente(ctx.uid, rec.id, r, 'descargada').catch((e) => console.warn(e)); }
        catch (e) { console.error(e); toast(problema(e).join('. '), 'error', 8000); }
        b.disabled = false;
      } }, icono('bajar', { tam: 16 }), 'Descargar receta'),
      r.comprada ? null : h('button.btn.btn--suave', { type: 'button', onclick: async (ev) => { const b = ev.currentTarget; b.disabled = true; try { await DR.marcarPaciente(ctx.uid, rec.id, r, 'comprada'); toast('¡Listo! Ya tenés la preparación.', 'ok'); } catch (e) { error(e); b.disabled = false; } } }, icono('ok', { tam: 16 }), 'Ya la compré')));
  }
  return tarjeta('Receta de la preparación', { icono: 'archivo', seccion: 'endoscopia', clase: 'receta-card', extra: chip(...(lista ? (est === 'comprada' ? ['Ya la compraste', 'ok'] : ['Ya la tenés', 'info']) : ['En camino', 'aviso'])) }, ...cuerpo);
}
function verMia(ctx, rec, t) {
  const datos = { perfil: ctx.perfil, t, config: ctx.config };
  const m = modal({ titulo: `Receta ${rec.r.n}`, ancho: 760, cuerpo: h('div.receta-emitir', hojaReceta(rec.r, datos)),
    acciones: [h('button.btn.btn--suave', { type: 'button', onclick: () => m.cerrar() }, 'Volver'), h('button.btn.btn--primario', { type: 'button', onclick: () => imprimirHoja(rec.r, datos) }, icono('imprimir', { tam: 16 }), 'Imprimir o guardar PDF')] });
  DR.marcarPaciente(ctx.uid, rec.id, rec.r, 'descargada').catch((e) => console.warn(e));
}
/** Para el inicio: hay una receta nueva sin descargar. */
export const recetaNueva = (recetas, turnos) => Object.entries(turnos || {}).some(([id, t]) => ['confirmado', 'suspendido'].includes(t.estado) && ((x) => x && R.estadoReceta(x.r, t) === 'emitida')(R.recetaDe(recetas, id)));
/** Las recetas del paciente, todas juntas y solo las suyas. */
export function misRecetas(recetas, turnos) {
  const l = Object.values(recetas || {}).filter((r) => r.estado !== 'preparada').sort((a, b) => b.anio - a.anio || b.num - a.num);
  return l.length ? tarjeta('Mis recetas', { icono: 'archivo' }, h('ul.receta-lista', ...l.map((r) => h('li.receta-fila', h('div', h('strong', nombrePrep(r.prep, r.extra)), h('small.num', r.n), r.emitida ? h('small', `Emitida el ${verFecha(r.emitida)}`) : null, oficial(r) ? h('small.num.receta-codigo', oficial(r)) : null), chip(...(r.comprada && r.estado !== 'anulada' ? ['Ya la compraste', 'ok'] : r.descargada && r.estado !== 'anulada' ? ['La viste', 'info'] : R.ESTADOS_RECETA[R.estadoReceta(r, turnos?.[r.turno])])))))) : null;
}
