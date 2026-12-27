/* ============================================================
   «Acceso» (art. 14, Ley 25.326): copia de los datos del paciente en PDF.
   Va tal como está guardado, de lo que más importa a lo que menos:
   identidad → salud → endoscopías y controles → tratamiento → turnos →
   recetas → medidas y análisis → estudios → mensajes → pedidos → accesos.
   Se arma en el equipo del paciente. Se carga recién al tocar el botón.
   ============================================================ */

import { CONFIG } from '../config.js';
import { fecha, hoyISO } from '../core/ui.js';
import { exportarMisDatos, backend } from '../data/servicio.js';
import { tratamientosDe, textoControl, TIPOS_LUMEN } from '../data/lumen.js';
import { edad as calcEdad, ACTIVIDAD } from '../engine/anthro.js';
import { conLumen, VIGENTES, fechaControl, ANTECEDENTES_SEG } from '../engine/calendario.js';
import { ESTUDIOS, ESTADOS, ANTECEDENTES, estadoVisible, textoMotivos, fechaLarga, hora } from '../engine/endoscopia.js';
import { RP, OSTOMIAS, renglonesRp, estadoReceta, ESTADOS_RECETA } from '../engine/recetas.js';
import { preguntasPara } from '../engine/riesgo.js';
import * as GL from '../engine/glp1.js';
import { PDF, HOJA, logoJPG, renglones } from '../ui/pdf.js';
import { PAT, SINT, FAM, LABS } from './datos-form.js';

const ETQ = Object.fromEntries([...Object.values(PAT).flat(), ...SINT, ...FAM].map(([k, t]) => [k, t]));
const SI = { si: 'Sí', no: 'No', nose: 'No lo sé' };
const TABACO = { nunca: 'No fuma', ex: 'Ex fumador/a', actual: 'Fuma actualmente' }, ALCOHOL = { no: 'No consume', moderado: 'Moderado', riesgo: 'Más de 2 tragos por día' };
const PEDIDOS = { rectificacion: 'Corrección de un dato', baja: 'Baja de datos', revocacion: 'Retiro del consentimiento' };
const fechaHora = (t) => (t ? `${fecha(t)}, ${new Date(t).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })} h` : '—');
const vals = (o) => Object.values(o || {}).filter(Boolean);
const frase = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const cifra = (v) => { const n = typeof v === 'number' ? v : +String(v).replace(',', '.'); return Number.isFinite(n) ? n.toLocaleString('es-AR', { maximumFractionDigits: 2 }) : String(v); };
const marcados = (o) => Object.entries(o || {}).filter(([, v]) => v).map(([k, v]) => (k === 'dm2' && v !== true ? `Diabetes tipo 2 en ${v === '1grado' ? 'padres, hermanos o hijos' : 'otro familiar'}` : ETQ[k] || k));

/** Lo que contestó de una pregunta: la respuesta, el detalle y lo que escribió con sus palabras. */
function respuesta(p, d) {
  const x = d.det || {}, partes = [SI[d.resp[p.k]] || 'Sin responder'];
  if (d.resp[p.k] === 'si') {
    for (const s of p.sub || []) {
      if (s.si && !s.si(x)) continue;
      const v = x[s.k], ops = s.ops.filter(([k]) => (s.una ? v === k : v?.[k])).map(([, t]) => t);
      if (ops.length) partes.push(s.k === 'ale' ? (v === 'si' ? 'Al látex' : v === 'no' ? 'No es al látex' : 'No sabe si es al látex') : s.k === 'dialisis' ? `Diálisis: ${ops[0].toLowerCase()}` : /Bien$/.test(s.k) ? `Controlada: ${ops[0].toLowerCase()}` : /Cuando$/.test(s.k) ? `Hace: ${ops[0].toLowerCase()}` : ops.join(', '));
    }
    if (p.texto && d[p.texto.campo]) partes.push(d[p.texto.campo]);
    if (p.ostomia && d.ostomia) partes.push(OSTOMIAS[d.ostomia]?.corto || d.ostomia);
  }
  return partes.join('. ');
}

export function armarCopia(x, { quien, acciones, logo = null, ahora = Date.now() }) {
  const pac = x.paciente || {}, per = pac.perfil || {}, cl = pac.clinica || {}, d = pac.endo?.datos || {}, nombre = [per.apellido, per.nombre].filter(Boolean).join(', ');
  const anios = per.fechaNac ? calcEdad(per.fechaNac, new Date(ahora)) : null, dni = per.dni ? (/^\d+$/.test(per.dni) ? Number(per.dni).toLocaleString('es-AR') : per.dni) : '';
  const { W, H, M } = HOJA;

  const pdf = new PDF({ titulo: `Copia de datos de ${nombre}`, logo,
    cabecera: (p, n) => {
      if (n > 1) {
        p.escribir(CONFIG.unidad, M, 36, { t: 8.5, negrita: true, color: '#be185d' });
        p.escribir(`${nombre} · DNI ${dni || '—'}`, W - M, 36, { t: 8.5, color: '#64748b', derecha: true });
        p.caja(M, 44, W - 2 * M, 0.8, { fondo: '#f9a8d4' });
        return 58;
      }
      p.caja(0, 0, W, 96, { fondo: '#4c1d5f' }); p.caja(0, 96, W, 4, { fondo: '#ec4899' });
      const x0 = logo ? M + 66 : M;
      if (logo) { p.caja(M, 22, 52, 52, { fondo: '#ffffff', radio: 10 }); p.imagen(M + 4, 26, 44, 44); }
      p.escribir(CONFIG.unidad, x0, 44, { t: 17, negrita: true, color: '#ffffff' });
      p.escribir(CONFIG.hospital, x0, 63, { t: 11.5, color: '#fbcfe8' });
      p.escribir('Copia de tus datos personales y médicos', M, 126, { t: 15, negrita: true, color: '#0f172a' });
      p.escribir(`Emitida el ${fechaHora(ahora)} a pedido de su titular · Ley 25.326, art. 14`, M, 142, { t: 9, color: '#64748b' });
      return 156;
    },
    pie: (p, n, total) => {
      p.caja(M, H - 44, W - 2 * M, 0.6, { fondo: '#cbd5e1' });
      p.escribir('Documento confidencial: contiene datos de salud. Guardalo en un lugar seguro.', M, H - 30, { t: 8, color: '#64748b' });
      p.escribir(`Hoja ${n} de ${total}`, W - M, H - 30, { t: 8, color: '#64748b', derecha: true });
    } });

  /* ---------- Datos filiatorios: recuadro en dos columnas ---------- */
  const fil = [
    ['Apellido y nombre', nombre], ['DNI', dni],
    ['Fecha de nacimiento', per.fechaNac ? `${fecha(per.fechaNac)}${anios != null ? ` (${anios} años)` : ''}` : ''], ['Sexo', per.sexo === 'M' ? 'Masculino' : per.sexo === 'F' ? 'Femenino' : ''],
    ['Teléfono', d.telefono || per.telefono], ['Correo', per.email],
    ['Cobertura', d.cobertura], ['N.º de afiliado', d.afiliado],
    ['Acompañante', [d.acompNombre, d.acompTel].filter(Boolean).join(' · ')], ['Identidad', x.verificado?.cuando ? `Verificada con DNI el ${fecha(x.verificado.cuando)}` : 'Todavía no verificada en persona'],
  ];
  if (d.telefono && per.telefono && d.telefono.replace(/\D/g, '') !== per.telefono.replace(/\D/g, '')) fil.push(['Otro teléfono', per.telefono]);
  cajaFiliatoria(pdf, fil);

  let hay = 0;
  const seccion = (titulo, pares) => { const l = pares.filter((f) => f && f[1]); if (!l.length) return; hay++; pdf.titular(titulo, pdf.altoFila(l[0])); pdf.filas(l); };

  /* ---------- 1. Salud ---------- */
  const preg = d.resp ? preguntasPara({ sexo: per.sexo, edad: anios }) : [], que = (p) => frase(p.que), de = (r) => preg.filter((p) => d.resp[p.k] === r);
  const importa = ['alergia', 'anticoagulante', 'antiagregante', 'medicacion', 'embarazo', 'anestesiaPrev'];
  const si = de('si').sort((a, b) => (importa.indexOf(a.k) + 1 || 99) - (importa.indexOf(b.k) + 1 || 99));
  seccion('Tu salud: alergias, remedios y enfermedades', [
    ...si.map((p) => [que(p), respuesta(p, d), true]),
    !d.resp && d.alergias ? ['Alergias', d.alergias, true] : null, !d.resp && d.medicacion ? ['Medicación', d.medicacion, true] : null,
    !d.resp ? ['Antecedentes', ANTECEDENTES.filter(([k]) => d.antecedentes?.[k]).map(([, t]) => t).join(' · ')] : null,
    ['Medicación de tu ficha', vals(cl.meds).map((m) => m.nombre || m).join(' · ')],
    ['Enfermedades de tu ficha', [...marcados(cl.patologias), ...vals(cl.patologiasExtra).map((p) => p.texto || p)].join(' · ')],
    ['Antecedentes familiares', marcados(cl.familia).join(' · ')], ['Síntomas', marcados(cl.sintomas).join(' · ')],
    ['Respondiste «No lo sé»', de('nose').map(que).join(' · ')], ['Respondiste «No»', de('no').map(que).join(' · ')],
    ['Tabaco', TABACO[cl.habitos?.tabaco]], ['Alcohol', ALCOHOL[cl.habitos?.alcohol]], ['Actividad física', ACTIVIDAD.find((a) => a.id === cl.habitos?.actividad)?.nombre],
  ]);

  /* ---------- 2. Endoscopías y próximos controles ---------- */
  const seg = conLumen(x.seguimiento, x.endoscopias) || {};
  const ctl = vals(seg.controles).filter((c) => VIGENTES.includes(c.estado) && fechaControl(c)).sort((a, b) => fechaControl(a).localeCompare(fechaControl(b)));
  const estudio = (t) => TIPOS_LUMEN[t] || ESTUDIOS[t]?.corto || 'Endoscopía';
  seccion('Tus endoscopías y próximos controles', [
    ['Antecedentes que cambian tus controles', ANTECEDENTES_SEG.filter(([k]) => seg.antecedentes?.[k]).map(([k, t]) => (k === 'cirugiaCCR' && seg.antecedentes.cirugiaFecha ? `${t} (cirugía del ${fecha(seg.antecedentes.cirugiaFecha)})` : t)).join(' · ')],
    ...ctl.map((c) => ['Próximo control', `${estudio(c.tipo)}: ${fecha(fechaControl(c))}${c.estado === 'provisorio' ? ' (puede cambiar con la anatomía patológica)' : ''}`, true]),
    ...vals(x.endoscopias).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).map((e) => [`${estudio(e.tipo)} del ${fecha(e.fecha)}`, `El informe se abre con el QR en LUMEN.${textoControl(e) ? ` Control informado: ${textoControl(e)}.` : ''}`]),
    ...vals(x.biopsias).filter((b) => b.fecha).sort((b, c) => String(c.fecha).localeCompare(String(b.fecha))).map((b) => [`Resultado de la biopsia del ${fecha(b.fecha)}`, { espera: 'Todavía no lo mandaste.', otra: 'Tu médico pidió que lo mandes otra vez.', subido: 'Lo mandaste y espera la revisión de tu médico.', consulta: 'Tu médico ya lo vio: pedí una consulta.', listo: 'Tu médico ya lo vio y actualizó el informe.' }[b.estado] || 'Tu médico ya lo vio.']),
    ...vals(seg.estudios).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).map((e) => [`${estudio(e.tipo)} del ${fecha(e.fecha)}`, [e.indicacion && `Indicación: ${e.indicacion}.`, e.texto || 'Estudio cargado por tu médico.'].filter(Boolean).join(' ')]),
  ]);

  /* ---------- 3. Tratamiento ---------- */
  const plan = pac.plan?.farmaco ? pac.plan : null, f = plan && GL.farmaco(plan.farmaco);
  seccion('Tratamiento sugerido', [
    ...tratamientosDe(x.endoscopias, x.cambiosTratamiento).flatMap((t) => t.items.map((g) => [`${estudio(t.parte)} del ${fecha(t.fecha)}`, `${g.d ? `${g.d}: ` : ''}${g.t.join(' ')}${t.cambio ? ` (Modificado por el médico: ${t.cambio.nombre}, el ${fechaHora(t.cambio.cuando)})` : ''}`])),
    plan ? ['Plan de dosis indicado', [`${f ? `${f.generico} (${f.comercial})` : plan.farmaco}, desde el ${fecha(plan.inicio)}. Estado: ${plan.estado}.`, plan.indicadoPor?.nombre && `Médico: ${plan.indicadoPor.nombre} ${plan.indicadoPor.matricula || ''}`.trim() + '.', plan.notas].filter(Boolean).join(' ')] : null,
    ...vals(pac.tolerancia).sort((a, b) => b.fecha - a.fecha).map((t) => [`Registro del ${fecha(t.fecha)}`, [t.semana && `Semana ${t.semana}`, ...[['nauseas', 'náuseas'], ['vomitos', 'vómitos'], ['diarrea', 'diarrea'], ['constipacion', 'constipación'], ['dolor', 'dolor']].filter(([k]) => t[k] != null).map(([k, n]) => `${n} ${t[k]}`), t.peso && `peso ${cifra(t.peso)} kg`].filter(Boolean).join(' · ')]),
  ]);

  /* ---------- 4. Turnos ---------- */
  const previo = (n, p) => (p?.tiene ? `${n}${p.fecha ? ` del ${fecha(p.fecha)}` : ''}` : null);
  seccion('Tus turnos de endoscopia', Object.values(x.turnos || {}).sort((a, b) => b.fecha.localeCompare(a.fecha)).map((t) => [`${ESTUDIOS[t.tipo]?.corto || t.tipo} · ${ESTADOS[estadoVisible(t)]?.nombre || t.estado}`, [
    `${frase(fechaLarga(t.fecha))}, ${hora(t.hora)} h. Código ${t.codigo}.`,
    textoMotivos(t.datos) && `Motivo: ${textoMotivos(t.datos)}${t.datos.motivoTexto ? ` («${t.datos.motivoTexto}»)` : ''}.`,
    t.prep && RP[t.prep] && `Preparación: ${RP[t.prep].corto}.`, t.hp && 'Se busca Helicobacter pylori.',
    [previo('análisis de sangre', t.pre?.analitica), previo('electrocardiograma', t.pre?.ecg), previo('valoración anestesiológica', t.pre?.anestesia)].some(Boolean) && `Estudios previos: ${[previo('análisis de sangre', t.pre?.analitica), previo('electrocardiograma', t.pre?.ecg), previo('valoración anestesiológica', t.pre?.anestesia)].filter(Boolean).join(', ')}.`,
    vals(t.ordenMedica).length && `Orden médica subida: ${vals(t.ordenMedica).map((o) => o.nombre).join(', ')}.`,
    t.consentimiento?.fecha && `Consentimiento del estudio aceptado el ${fechaHora(t.consentimiento.fecha)}.`, t.motivo && `Aviso del consultorio: ${t.motivo}.`,
    t.informe?.texto && `Informe: ${t.informe.texto}`].filter(Boolean).join(' ')]));

  /* ---------- 5. Recetas ---------- */
  seccion('Tus recetas', vals(x.recetas).sort((a, b) => (b.creado || 0) - (a.creado || 0)).map((r) => [r.n, [RP[r.prep] && renglonesRp(r).map((i) => `${i.que}. ${i.como}`).join(' '), `${r.emitida ? `Emitida el ${fecha(r.emitida)}` : 'Sin emitir'}${r.medico ? `. Médico: ${`${r.medico} ${r.matricula || ''}`.trim()}` : ''}.`, ({ comprada: 'Marcaste que ya la compraste.', anulada: 'Anulada.', 'sin-efecto': 'Sin efecto: el turno se canceló.' })[estadoReceta(r, x.turnos?.[r.turno])]].filter(Boolean).join(' ')]));

  /* ---------- 6. Medidas y análisis ---------- */
  const an = cl.antropo || {}, vi = cl.vitales || {}, labs = cl.labs || {}, u = (v, un) => (v || v === 0 ? `${cifra(v)} ${un}` : '');
  seccion('Medidas y signos vitales', [
    ['Peso', u(an.peso || d.peso, 'kg')], ['Talla', u(an.talla || d.talla, 'cm')], ['Cintura', u(an.cintura, 'cm')], ['Cadera', u(an.cadera, 'cm')], ['Grasa corporal medida', u(an.grasa, '%')],
    ['Presión arterial', vi.pas ? `${cifra(vi.pas)}/${cifra(vi.pad)} mmHg` : ''], ['Frecuencia cardíaca', u(vi.fc, 'latidos por minuto')],
    ...vals(pac.mediciones).sort((a, b) => b.fecha - a.fecha).map((m) => [`Medición del ${fecha(m.fecha)}`, [m.peso && `${cifra(m.peso)} kg`, m.cintura && `cintura ${cifra(m.cintura)} cm`, m.pas && `presión ${cifra(m.pas)}/${cifra(m.pad)}`].filter(Boolean).join(' · ')]),
  ]);
  seccion(`Análisis de laboratorio${labs.fecha ? ` del ${fecha(labs.fecha)}` : ''}`, [
    ...LABS.map(([k, n, un]) => [n, u(labs[k], un)]), ...vals(cl.labsExtra).map((l) => [l.nombre || 'Otro análisis', [l.texto || (l.valor != null ? cifra(l.valor) : ''), l.unidad].filter(Boolean).join(' ')]),
  ]);

  /* ---------- 7. Estudios, mensajes y pedidos ---------- */
  seccion('Estudios subidos', vals(x.estudios).sort((a, b) => (b.subidoEn || 0) - (a.subidoEn || 0)).map((e) => [e.titulo || e.nombre, [e.fechaEstudio && `Hecho el ${fecha(e.fechaEstudio)}.`, `Subido el ${fechaHora(e.subidoEn)}.`, e.nota && `Nota: ${e.nota}`].filter(Boolean).join(' ')]));
  seccion('Mensajes con el consultorio', vals(x.mensajes).sort((a, b) => a.t - b.t).map((m) => [`${m.de === 'medico' ? `Médico: ${m.nombre || 'consultorio'}` : 'Vos'} · ${fechaHora(m.t)}`, m.texto]));
  seccion('Pedidos sobre tus datos', vals(x.solicitudes).sort((a, b) => b.cuando - a.cuando).map((s) => [`${PEDIDOS[s.tipo] || s.tipo} · ${fecha(s.cuando)}`, `${s.texto || 'Sin comentario.'} Estado: ${s.estado}.`]));

  if (!hay) pdf.parrafo('Todavía no hay datos médicos guardados.', { t: 10.5 });
  /* ---------- 8. Consentimiento y accesos ---------- */
  seccion('Privacidad y accesos', [
    ['Consentimiento de datos', per.consentimiento?.fecha ? `Aceptado el ${fechaHora(per.consentimiento.fecha)} (versión ${per.consentimiento.version}).` : ''],
    ['Cuenta creada', per.creado ? fechaHora(per.creado) : ''],
    ...vals(x.auditoria).sort((a, b) => b.cuando - a.cuando).map((r) => [fechaHora(r.cuando), `${acciones[r.accion] || r.accion} · ${quien(r.quien)}${r.estudio && x.estudios?.[r.estudio]?.titulo ? ` · ${x.estudios[r.estudio].titulo}` : ''}`]),
  ]);

  pdf.recuadro('Vos decidís qué datos das a conocer', [
    'Podés elegir qué datos dar a conocer. Si considerás que son abusivos los datos expuestos, podés solicitar dejar de compartirlos con tu médico.',
    `Pedilo en ${CONFIG.app}, en «Privacidad»: «Revocación» para dejar de compartir, «Rectificación» para corregir y «Supresión» para borrar. También por correo a ${CONFIG.contacto}.`,
  ]);
  pdf.parrafo('Esta copia no trae los archivos de tus estudios (se bajan desde «Estudios»), los informes de LUMEN (se abren con su QR) ni las notas y cálculos de trabajo del equipo médico. Podés pedirlos en el consultorio.', { t: 8.5, color: '#64748b' });
  return pdf;
}

function cajaFiliatoria(pdf, datos) {
  const w = pdf.w, col = (w - 28) / 2, partes = [];
  for (let i = 0; i < datos.length; i += 2) partes.push(datos.slice(i, i + 2).map(([k, v]) => [k, renglones(v || '—', 'F2', 10.5, col - 12)]));
  const altos = partes.map((f) => 16 + Math.max(...f.map(([, l]) => l.length)) * 13), alto = 36 + altos.reduce((a, b) => a + b, 0);
  pdf.caja(pdf.x, pdf.y, w, alto, { fondo: '#faf5ff', borde: '#c4b5fd', radio: 10, grosor: 1 });
  pdf.escribir('DATOS FILIATORIOS', pdf.x + 14, pdf.y + 20, { t: 9, negrita: true, color: '#6d28d9', espacio: 0.8 });
  let y = pdf.y + 30;
  partes.forEach((f, i) => {
    f.forEach(([k, l], j) => {
      const x = pdf.x + 14 + j * col;
      pdf.escribir(k, x, y + 8, { t: 8, color: '#64748b' });
      l.forEach((r, n) => pdf.escribir(r, x, y + 20 + n * 13, { t: 10.5, negrita: true, color: '#0f172a' }));
    });
    y += altos[i];
  });
  pdf.y += alto + 8;
}

/** Trae todo, arma el PDF y lo baja. */
export async function descargarCopia(uid, acciones, quien) {
  const [datos, logo] = await Promise.all([exportarMisDatos(uid), logoJPG('icons/logo-256.png')]);
  const ahora = backend().ahora(), pdf = armarCopia(datos, { acciones, quien, logo, ahora }), p = datos.paciente?.perfil || {};
  const a = document.createElement('a');
  a.href = URL.createObjectURL(pdf.archivo());
  a.download = `Mis datos - ${[p.apellido, p.nombre].filter(Boolean).join(' ').replace(/[\\/:*?"<>|]/g, '')} - ${hoyISO(ahora)}.pdf`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
