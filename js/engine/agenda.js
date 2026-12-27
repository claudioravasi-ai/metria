/* ============================================================
   Agendar el próximo control en Google Calendar.
   Arma el enlace que abre el calendario con la fecha puesta: la persona la revisa y toca «Guardar».
   METRIA no entra al calendario ni guarda nada. Al evento van solo la sigla del estudio y la fecha:
   nunca nombre, DNI, edad, síntomas ni hallazgos.
   ============================================================ */

const p2 = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const aFecha = (f) => { const [a, m, d] = f.split('-').map(Number); return new Date(a, m - 1, d); };
export const hoyISO = () => iso(new Date());

/** Suma días; si cae sábado o domingo, pasa al lunes (los recordatorios son para llamar o pedir turno). */
export function enDias(f, n) {
  const d = aFecha(f);
  d.setDate(d.getDate() + n);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return iso(d);
}
const enAnios = (f, n) => { const [a, m, d] = f.split('-').map(Number); return `${a + n}-${p2(m)}-${p2(Math.min(d, new Date(a + n, m, 0).getDate()))}`; };

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const fechaLarga = (f) => { const [a, m, d] = f.split('-').map(Number); return `${d} de ${MESES[m - 1]} de ${a}`; };

const NOTA = 'Recordatorio armado con METRIA. Es una orientación: la fecha la confirma tu médico.';
const TITULO = { control: (s) => `Control ${s}: pedir turno`, turno: (s) => `Pedir turno: ${s}`, consulta: () => 'Pedir consulta médica', fit: () => 'Repetir el test anual' };
const BOTON = { control: 'Agendar el control', turno: 'Recordarme pedir turno', consulta: 'Recordarme la consulta', fit: 'Agendar el test anual' };
const armar = (tipo, sigla, fecha) => ({ tipo, fecha, titulo: TITULO[tipo](sigla), boton: BOTON[tipo], enlace: enlaceGoogle(TITULO[tipo](sigla), fecha) });

/** Evento de todo el día (el fin que pide Google es el día siguiente). */
export function enlaceGoogle(titulo, fecha, detalle = NOTA) {
  const sig = aFecha(fecha);
  sig.setDate(sig.getDate() + 1);
  const n = (f) => f.replace(/-/g, '');
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(titulo)}&dates=${n(fecha)}/${n(iso(sig))}&details=${encodeURIComponent(detalle)}`;
}

/** Panel de próximo control: fecha exacta, o null si no hay control. Lo vencido o «ahora» pasa a pedir turno mañana. */
export function agendaPanel(fecha, sigla, hoy = hoyISO()) {
  if (!fecha) return null;
  return fecha > hoy ? armar('control', sigla, fecha) : armar('turno', sigla, enDias(hoy, 1));
}

/* Simuladores de la portada: qué se agenda según el «Cuándo» que se muestra.
   Con una respuesta nueva en engine/colon.js o engine/veda.js hay que sumarla acá (lo vigila pruebas/agenda-test.js). */
const REGLAS = [
  [/^Andá a la guardia/, () => null], // no se agenda una urgencia
  [/^(No hace falta|Solo si aparecen|No se recomienda|Se puede esperar|Primero, tratamiento)/, () => null],
  [/^Próxima en (\d+)/, (m) => ['control', +m[1]]],
  [/^Empezás (?:a|entre) los (\d+)/, (m, p) => ['control', +m[1] - p.edad]],
  [/repetí el FIT/, () => ['fit', 1]],
  [/^A los (\d+) (?:años|[oa] \d+ años) de la anterior/, (m, p) => ['control', +m[1] - p.pasaron]],
  [/^Al año o a los 2 años de la anterior/, (m, p) => ['control', 1 - p.pasaron]],
  [/^(Consultá con tu médico en los próximos días|Pedí la consulta ahora)/, () => ['consulta', 0, 1]],
  [/^(Programala|Ya te toca|Ya pasó el plazo|Te toca este año|Te corresponde este año|Dentro de los 12 meses|A las 8 )/, () => ['turno', 0, 7]],
  [/^(Consult|Al día: mirá el plazo|Ya te puede tocar|Hablalo|Decisión individual|Mirá el plazo|Buscá el informe|En tu próxima consulta)/, () => ['consulta', 0, 7]],
];

/** @returns null si no hay nada para agendar; undefined si la respuesta no está contemplada. */
export function agendaPaciente(cuando, { sigla, edad, pasaron = 0 }, hoy = hoyISO()) {
  for (const [re, f] of REGLAS) {
    const m = String(cuando).match(re);
    if (!m) continue;
    const r = f(m, { edad, pasaron });
    if (!r) return null;
    const [tipo, anios, dias] = r;
    if (dias) return armar(tipo, sigla, enDias(hoy, dias));
    return anios > 0 ? armar(tipo, sigla, enAnios(hoy, anios)) : armar('turno', sigla, enDias(hoy, 7));
  }
  return undefined;
}

/** Ícono de Google Calendar (dibujado: no se baja nada de afuera). */
export const ICONO_GOOGLE = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="#fff" d="M6 6h12v12H6z"/><path fill="#4285f4" d="M4 2h14v4H6v12H2V4a2 2 0 0 1 2-2z"/><path fill="#1967d2" d="M18 2h2a2 2 0 0 1 2 2v2h-4z"/><path fill="#fbbc04" d="M18 6h4v12h-4z"/><path fill="#34a853" d="M6 18h12v4H6z"/><path fill="#188038" d="M2 18h4v4H4a2 2 0 0 1-2-2z"/><path fill="#ea4335" d="M18 18h4l-4 4z"/><path fill="none" stroke="#4285f4" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" d="M8.6 9.7c.4-.7 1-1 1.6-1 .9 0 1.6.6 1.6 1.5s-.7 1.5-1.7 1.5c1.2 0 1.9.7 1.9 1.7s-.8 1.8-1.9 1.8c-.8 0-1.5-.4-1.8-1.1M13.9 9.9l1.7-1.1v6.3"/></svg>';
