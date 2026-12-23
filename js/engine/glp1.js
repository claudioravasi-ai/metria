/* ============================================================
   Tratamientos con agonistas de GLP-1 / GIP que un médico ya indicó.
   Desde el 23-12-2026 (pedido de Claudio) la app NO evalúa candidatos ni
   sugiere fármacos con los datos del paciente: METRIA es de endoscopia.
   Quedan solo el nombre, la aplicación y el calendario de dosis para
   mostrar los planes que ya existían, y las señales de alarma.
   ============================================================ */

import { clasesDe, CLASES } from './meds.js';
import { comorbilidades } from './obesity.js';


/* Curva media de descenso (efecto en tratamiento): pct(t) = emax·(1 − e^−(t/τ)^k) */
export const FARMACOS = [
  {
    id: 'sema-ob', generico: 'Semaglutida', comercial: 'Wegovy', via: 'Inyección subcutánea semanal', frecuencia: 'semanal', unidad: 'mg',
    para: ['obesidad'], color: '#3b82f6',
    disponible: 'Comercializado en Argentina desde octubre de 2025 (ANMAT), adultos y adolescentes desde 12 años.',
    pasos: [{ dosis: 0.25, dias: 28 }, { dosis: 0.5, dias: 28 }, { dosis: 1, dias: 28 }, { dosis: 1.7, dias: 28 }, { dosis: 2.4, dias: null }],
    mantenimiento: '2,4 mg por semana (1,7 mg si 2,4 mg no se tolera).',
    novedad: 'La UE (febrero de 2026) y EE.UU. (marzo de 2026) aprobaron 7,2 mg semanales tras ≥ 4 semanas con 2,4 mg (STEP UP: ~ −21 %). Verificar su aprobación en ANMAT antes de indicarla.',
    eficacia: { emax: 16, tau: 22, k: 1.3, texto: 'STEP-1: −14,9 % a 68 semanas (placebo −2,4 %).' },
    administracion: 'Una vez por semana, el mismo día, a cualquier hora, con o sin comidas. Abdomen, muslo o brazo, rotando el sitio.',
    olvido: 'Si faltan más de 2 días (48 h) para la próxima dosis, aplicarla apenas se recuerde; si faltan menos, saltearla. Si se omiten más de 2 semanas, consultar: puede ser necesario reiniciar la titulación.',
    respuesta: 'Evaluar a las 12–16 semanas con la dosis de mantenimiento: si el descenso es < 5 %, reconsiderar el tratamiento.',
  },
  {
    id: 'tirz', generico: 'Tirzepatida', comercial: 'Mounjaro', via: 'Inyección subcutánea semanal', frecuencia: 'semanal', unidad: 'mg',
    para: ['obesidad', 'dm2'], color: '#8b5cf6',
    disponible: 'Comercializado en Argentina desde diciembre de 2025 (obesidad y diabetes tipo 2).',
    pasos: [{ dosis: 2.5, dias: 28 }, { dosis: 5, dias: 28 }, { dosis: 7.5, dias: 28 }, { dosis: 10, dias: 28 }, { dosis: 12.5, dias: 28 }, { dosis: 15, dias: null }],
    mantenimiento: '5, 10 o 15 mg por semana: la dosis más alta tolerada que logre el objetivo. Subir de a 2,5 mg cada ≥ 4 semanas.',
    eficacia: { emax: 21.5, tau: 24, k: 1.3, texto: 'SURMOUNT-1: −15,0 / −19,5 / −20,9 % con 5 / 10 / 15 mg a 72 semanas. SURMOUNT-5: −20,2 % frente a −13,7 % con semaglutida.' },
    administracion: 'Una vez por semana, el mismo día, con o sin comidas. Abdomen, muslo o brazo, rotando el sitio.',
    olvido: 'Aplicar la dosis omitida dentro de los 4 días (96 h); si pasó más tiempo, saltearla y seguir el día habitual. Deben pasar al menos 3 días entre dos dosis.',
    respuesta: 'Evaluar a las 12–16 semanas con dosis efectiva: si el descenso es < 5 %, reconsiderar.',
  },
  {
    id: 'sema-dm', generico: 'Semaglutida', comercial: 'Ozempic', via: 'Inyección subcutánea semanal', frecuencia: 'semanal', unidad: 'mg',
    para: ['dm2'], color: '#0ea5e9',
    disponible: 'Aprobado en Argentina para diabetes tipo 2.',
    pasos: [{ dosis: 0.25, dias: 28 }, { dosis: 0.5, dias: 28 }, { dosis: 1, dias: 28 }, { dosis: 2, dias: null }],
    mantenimiento: '0,5 a 2 mg por semana según control glucémico. 1 mg es la dosis con beneficio renal (FLOW).',
    eficacia: { emax: 6.5, tau: 16, k: 1.2, texto: 'SUSTAIN: −4 a −6,5 % de peso; HbA1c −1,5 a −1,8 %.' },
    administracion: 'Una vez por semana, el mismo día, con o sin comidas.',
    olvido: 'Si faltan más de 2 días para la próxima dosis, aplicarla; si no, saltearla.',
    respuesta: 'Evaluar HbA1c a los 3 meses.',
  },
  {
    id: 'lira-ob', generico: 'Liraglutida', comercial: 'Saxenda', via: 'Inyección subcutánea diaria', frecuencia: 'diaria', unidad: 'mg',
    para: ['obesidad'], color: '#14b8a6',
    disponible: 'Aprobado en Argentina para obesidad.',
    pasos: [{ dosis: 0.6, dias: 7 }, { dosis: 1.2, dias: 7 }, { dosis: 1.8, dias: 7 }, { dosis: 2.4, dias: 7 }, { dosis: 3, dias: null }],
    mantenimiento: '3 mg por día.',
    eficacia: { emax: 8.4, tau: 14, k: 1.2, texto: 'SCALE: −8,0 % a 56 semanas (placebo −2,6 %).' },
    administracion: 'Una vez por día, a la misma hora, con o sin comidas.',
    olvido: 'Si pasaron menos de 12 h, aplicarla; si no, saltearla. Si se omiten más de 3 días, reiniciar con 0,6 mg y volver a titular.',
    respuesta: 'Suspender si a las 12 semanas con 3 mg el descenso es < 5 % (prospecto).',
  },
  {
    id: 'sema-oral', generico: 'Semaglutida oral', comercial: 'Rybelsus', via: 'Comprimido diario', frecuencia: 'diaria', unidad: 'mg',
    para: ['dm2'], color: '#06b6d4',
    disponible: 'Aprobado en Argentina para diabetes tipo 2 (verificar la presentación vigente).',
    pasos: [{ dosis: 3, dias: 30 }, { dosis: 7, dias: 30 }, { dosis: 14, dias: null }],
    mantenimiento: '7 o 14 mg por día.',
    eficacia: { emax: 4.5, tau: 16, k: 1.2, texto: 'PIONEER: −2 a −4,5 % de peso; HbA1c −1 a −1,4 %.' },
    administracion: 'En ayunas, con no más de 120 mL de agua, 30 minutos antes de comer o tomar otros medicamentos.',
    olvido: 'Saltear la dosis olvidada y tomar la siguiente al día siguiente.',
    respuesta: 'Evaluar HbA1c a los 3 meses.',
  },
  {
    id: 'dula', generico: 'Dulaglutida', comercial: 'Trulicity', via: 'Inyección subcutánea semanal', frecuencia: 'semanal', unidad: 'mg',
    para: ['dm2'], color: '#f59e0b',
    disponible: 'Aprobado en Argentina para diabetes tipo 2 (verificar disponibilidad).',
    pasos: [{ dosis: 0.75, dias: 28 }, { dosis: 1.5, dias: 28 }, { dosis: 3, dias: 28 }, { dosis: 4.5, dias: null }],
    mantenimiento: '1,5 a 4,5 mg por semana.',
    eficacia: { emax: 4.5, tau: 16, k: 1.2, texto: 'AWARD-11: −3 a −4,7 kg; REWIND: −12 % de eventos cardiovasculares.' },
    administracion: 'Una vez por semana, con o sin comidas.',
    olvido: 'Si faltan 3 días o más para la próxima dosis, aplicarla; si no, saltearla.',
    respuesta: 'Evaluar HbA1c a los 3 meses.',
  },
];

export const farmaco = (id) => FARMACOS.find((f) => f.id === id);
export const fmtDosis = (n) => String(n).replace('.', ',');

/** Señales de alarma para el paciente (consulta urgente). */
export const ALARMAS = [
  'Dolor abdominal intenso y persistente, que puede irradiarse a la espalda, con o sin vómitos (posible pancreatitis).',
  'Vómitos o diarrea que impiden tomar líquidos, orinar poco o mareos al pararse (deshidratación).',
  'Dolor en la parte alta derecha del abdomen, fiebre u ojos amarillos (vesícula).',
  'Bulto en el cuello, ronquera persistente o dificultad para tragar.',
  'Pérdida brusca de la visión en un ojo.',
  'Ideas de lastimarse o tristeza que empeora.',
  'Hinchazón de cara o labios, ronchas generalizadas o falta de aire (alergia).',
];

/* ---------- Titulación ---------- */
const DIA = 86400000;

/** Esquema con fechas a partir de un inicio 'AAAA-MM-DD'. */
export function esquema(id, inicioISO, hastaPaso = null) {
  const f = farmaco(id);
  if (!f) return [];
  const t0 = new Date(inicioISO + 'T12:00:00');
  let d = 0;
  const pasos = hastaPaso != null ? f.pasos.slice(0, hastaPaso + 1) : f.pasos;
  return pasos.map((p, i) => {
    const desde = new Date(t0.getTime() + d * DIA);
    const fin = i === pasos.length - 1 ? null : p.dias;
    const hasta = fin ? new Date(t0.getTime() + (d + fin - 1) * DIA) : null;
    const item = {
      paso: i + 1, dosis: p.dosis, unidad: f.unidad, frecuencia: f.frecuencia,
      desde: desde.toISOString().slice(0, 10), hasta: hasta ? hasta.toISOString().slice(0, 10) : null,
      semanaDesde: Math.floor(d / 7) + 1, semanaHasta: fin ? Math.floor((d + fin - 1) / 7) + 1 : null,
      mantenimiento: !fin,
    };
    d += fin || 0;
    return item;
  });
}

/** Paso vigente de un esquema para una fecha. */
export function pasoVigente(esq, hoyISO) {
  if (!esq?.length) return null;
  let actual = null;
  for (const p of esq) if (p.desde <= hoyISO) actual = p;
  return actual;
}
