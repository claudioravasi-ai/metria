/* Receta de la preparación colónica (sin pantalla). 23-12-2026
   La app elige la preparación que conviene a CADA paciente, arma la receta con su número y la firma de Configuración, igual que
   las órdenes de laboratorio y ECG. El médico después la transcribe a mano en su recetario. Las de OSEF las sube él.
   Reglas: ver FUENTES_PREP. Ninguna traba la confirmación y el médico siempre puede cambiar lo elegido. */

export const tieneColon = (tipo) => ['vcc', 'doble'].includes(tipo);
export const prepDe = (t, config) => (RP[t?.prep] ? t.prep : RP[config?.preparacion] ? config.preparacion : 'fosfodom');

/** Primero el nombre genérico (Ley 25.649); la marca es sugerencia. */
export const RP = {
  fosfodom: { generico: 'Fosfato monosódico 48 g/100 ml + fosfato disódico 18 g/100 ml', forma: 'solución oral, frasco de 45 ml', cantidad: '2 (dos) frascos', marca: 'Fosfo-Dom', corto: 'Fosfo-Dom 45 ml × 2 frascos' },
  peg4: { generico: 'Polietilenglicol 3350 con electrolitos', forma: 'polvo para preparar 4 litros de solución oral', cantidad: '1 (un) envase', marca: '', corto: 'Polietilenglicol para 4 litros' },
  peg2: { generico: 'Polietilenglicol 3350 con electrolitos y ácido ascórbico', forma: 'polvo para preparar 2 litros de solución oral', cantidad: '1 (un) envase', marca: '', corto: 'Polietilenglicol con ascorbato para 2 litros' },
  peg1: { generico: 'Polietilenglicol 3350 con electrolitos y ascorbato', forma: 'polvo para preparar 1 litro de solución oral en dos dosis (3 sobres)', cantidad: '1 (un) envase', marca: 'Sinastal One', corto: 'Sinastal One (polietilenglicol 1 litro)' },
  pico: { generico: 'Picosulfato de sodio con citrato de magnesio', forma: 'polvo para solución oral, sobres', cantidad: '2 (dos) sobres', marca: 'PicoPrep', corto: 'PicoPrep × 2 sobres' },
};
export const dxReceta = (tipo) => `Preparación colónica para videocolonoscopia${tipo === 'doble' ? ' (con endoscopia alta en el mismo acto)' : ''}`;

/** Usan el recetario especial de OSEF: OSEF, Plan SUMAR, Incluir Salud (ex PROFE) y PROMEFU. */
export const usaRecetarioOSEF = (cobertura) => /\bo\.?\s?s\.?\s?e\.?\s?f\b|estado\s+fueguino|obra social del estado.*(tierra del fuego|fueg)|\bsumar\b|incluir\s*salud|\bprofe\b|\bpro\.?\s?me\.?\s?fu\b/i.test(String(cobertura || ''));
export const numeroReceta = (anio, num) => `RP-${anio}-${String(num).padStart(6, '0')}`;


/* ---------- Qué preparación conviene a cada paciente ---------- */
export const FUENTES_PREP = [
  'US Multi-Society Task Force (Gastroenterology 2025): con insuficiencia renal o cardíaca, evitar preparaciones hiperosmolares; sin ascorbato en déficit de G6PD o fenilcetonuria; si hay riesgo de mala preparación, 4 litros de polietilenglicol en dos tomas más 15 mg de bisacodilo.',
  'Updated bowel preparation regimens for colonoscopy (Clinical Endoscopy, PMC13254635): polietilenglicol en mayores de 70 años, riñón, corazón, cirrosis con ascitis, embarazo y enfermedad inflamatoria activa; ahí no recomienda picosulfato con magnesio.',
  'US Multi-Society Task Force 2025: 2 litros se toleran mejor que 4 y limpian parecido en pacientes de bajo riesgo, siempre en dos tomas; con 1 litro de polietilenglicol y ascorbato la limpieza fue adecuada en el 83 % y todavía no se aconseja para uso general.',
  'Prospecto de Sinastal One (ANMAT, disposición 2888/2024): dosis, precauciones y contraindicaciones de la preparación de 1 litro.',
  'FDA 2008: el fosfato de sodio oral puede dañar el riñón; más riesgo con edad, diuréticos, remedios para la presión (IECA o ARA II) y antiinflamatorios.',
  'Weir y col. 2014: más hiponatremia con picosulfato que con polietilenglicol en mayores de 65 años.',
  'Bowel preparation in surgically altered anatomy (PMC13669947) e instructivo de colonoscopia del HRU: colostomía con recto cerrado (Hartmann) o de dos bocas, preparación por boca más enemas sin fosfato por el ano.',
];
/** Tipos de colostomía que marca el paciente. enemas = queda recto para lavar por el ano. */
export const OSTOMIAS = {
  munon: { nombre: 'Colostomía con el recto cerrado adentro (Hartmann, Chiffle)', corto: 'Colostomía con muñón rectal (Hartmann, Chiffle)', enemas: true },
  doble: { nombre: 'Colostomía de dos bocas (en asa o «cañón de escopeta»)', corto: 'Colostomía de dos bocas', enemas: true },
  definitiva: { nombre: 'Colostomía definitiva: me sacaron el recto y el ano (Miles)', corto: 'Colostomía definitiva sin recto (Miles)', enemas: false },
  ileostomia: { nombre: 'Ileostomía (la bolsa junta líquido, casi siempre del lado derecho)', corto: 'Ileostomía', enemas: false, elige: true },
  nose: { nombre: 'Tengo una bolsa, pero no sé qué operación fue', corto: 'Ostomía sin precisar', enemas: false, elige: true },
};
const minus = (t) => (t ? t[0].toLowerCase() + t.slice(1) : t);
export const ostomiaDe = (datos) => (datos?.antecedentes?.ostomia ? OSTOMIAS[datos.ostomia] ? datos.ostomia : 'nose' : null);

const REMEDIOS = {
  presion: /enalapril|lisinopril|ramipril|perindopril|losart|valsart|telmisart|irbesart|candesart|olmesart|sacubitril/i,
  diuretico: /furosemida|torasemida|bumetanida|hidroclorotiazida|clortalidona|indapamida|espironolactona|eplerenona|amilorida|diur[eé]tic/i,
  aine: /ibuprofeno|diclofenac|naproxeno|ketorolac|meloxicam|piroxicam|etoricoxib|celecoxib|indometacina|ketoprofeno/i,
  sodio: /sertralina|fluoxetina|paroxetina|citalopram|venlafaxina|duloxetina|amitriptilina|clomipramina|imipramina|nortriptilina|carbamazepina|desmopresina/i,
  litio: /\blitio\b/i,
};
/** Por qué NO conviene una preparación en este paciente. Lista vacía = se puede. */
export function motivosContra(prep, datos = {}, edad = null) {
  const a = datos.antecedentes || {}, toma = (k) => REMEDIOS[k].test(datos.medicacion || ''), e = edad, m = [];
  const si = (c, t) => { if (c) m.push(t); };
  const os = ostomiaDe(datos);
  if (prep === 'peg4') { si(e != null && e < 9, 'menor de 9 años: la dosis va por peso'); return m; }
  const duda = (k) => datos.resp?.[k] === 'nose'; // «No lo sé» no cuenta como «no»
  si(a.renal, 'enfermedad renal'); si(a.corazon, 'enfermedad del corazón'); si(a.cirrosis, 'cirrosis o ascitis'); si(a.embarazo, 'embarazo posible o en curso');
  si(duda('renal'), 'no sabe si tiene enfermedad renal'); si(duda('corazon'), 'no sabe si tiene enfermedad del corazón'); si(duda('cirrosis'), 'no sabe si tiene cirrosis'); si(duda('embarazo'), 'no sabe si está embarazada');
  si(os, minus(OSTOMIAS[os]?.corto)); si(a.prepMala, 'una preparación anterior no alcanzó');
  if (prep === 'peg1') { // de 1 litro: limpia bien a menos personas y mueve más sales
    si(a.constipacion, 'constipación: con 1 litro puede no alcanzar'); si(a.eii, 'Crohn o colitis ulcerosa'); si(e != null && e > 70, `${e} años`);
    si(toma('diuretico'), 'toma diuréticos'); si(toma('presion'), 'toma remedios para la presión que actúan sobre el riñón'); si(toma('aine'), 'toma antiinflamatorios');
  }
  if (['peg2', 'peg1'].includes(prep)) { si(a.g6pd, 'déficit de G6PD o fenilcetonuria'); si(e != null && e < 18, 'menor de 18 años'); return m; }
  si(a.eii, 'Crohn o colitis ulcerosa');
  si(toma('diuretico'), 'toma diuréticos');
  if (prep === 'fosfodom') {
    si(e != null && e < 18, 'menor de 18 años'); si(e != null && e >= 65, `${e} años`);
    si(toma('presion'), 'toma remedios para la presión que actúan sobre el riñón'); si(toma('aine'), 'toma antiinflamatorios');
  } else if (prep === 'pico') {
    si(e != null && e < 9, 'menor de 9 años'); si(e != null && e > 70, `${e} años`);
    si(toma('sodio'), 'toma un remedio que baja el sodio'); si(toma('litio'), 'toma litio');
  }
  return m;
}
/** Con enfermedad renal, fosfato y magnesio no se ofrecen ni con una razón escrita. */
export const vedada = (prep, datos) => !!datos?.antecedentes?.renal && ['fosfodom', 'pico'].includes(prep);

/**
 * La preparación que elige la app: la de Configuración y, si no conviene, PicoPrep; si tampoco, polietilenglicol 4 litros.
 * prep null = no hay una segura para elegir sola (ileostomía, ostomía sin precisar, menor de 9 años): la elige el médico.
 */
export function prepAuto(t, config, edad = null) {
  const base = prepDe({}, config), datos = t?.datos || {}, os = ostomiaDe(datos);
  if (OSTOMIAS[os]?.elige) return { prep: null, base, porque: [minus(OSTOMIAS[os].corto)] };
  const prep = [base, 'pico', 'peg4'].find((k) => !motivosContra(k, datos, edad).length) || null;
  const porque = prep === base ? [] : motivosContra(base, datos, edad);
  // Si la segunda opción tampoco servía, también se cuenta por qué
  if (prep === 'peg4' && base !== 'pico') for (const m of motivosContra('pico', datos, edad)) if (!porque.includes(m)) porque.push(m);
  return { prep: tieneColon(t?.tipo) ? prep : null, base, porque: prep ? porque : ['menor de 9 años: la dosis va por peso'] };
}
export const faltaElegirPrep = (t, config, edad) => tieneColon(t.tipo) && !t.prep && !prepAuto(t, config, edad).prep;

/**
 * Lo que se suma a la preparación: { bis: comprimidos de bisacodilo, enema: enemas de suero fisiológico }.
 * Constipación: 2 comprimidos antes de cada toma (instructivo HRU) o 15 mg la tarde anterior con polietilenglicol (USMSTF 2025).
 */
export function extrasPrep(prep, datos = {}, edad = null) {
  const a = datos.antecedentes || {}, x = {};
  const refuerzo = (a.constipacion || a.prepMala) && !a.eii && !a.embarazo && !(edad != null && edad < 18) && !OSTOMIAS[ostomiaDe(datos)]?.elige;
  if (refuerzo && prep !== 'peg1') x.bis = ['peg4', 'peg2'].includes(prep) ? 3 : 4;
  if (OSTOMIAS[ostomiaDe(datos)]?.enemas) x.enema = 2;
  return x;
}
const EN_LETRAS = { 2: 'dos', 3: 'tres', 4: 'cuatro' };
/** Los renglones del Rp/ de una receta. */
export function renglonesRp(r) {
  const m = RP[r.prep], l = [{ que: m.generico, como: `${m.forma[0].toUpperCase()}${m.forma.slice(1)}. Cantidad: ${m.cantidad}.${m.marca ? ` Sugerencia: ${m.marca}.` : ''}` }];
  const x = r.extra || {};
  if (x.bis) l.push({ que: 'Bisacodilo 5 mg', como: `Comprimidos. Cantidad: ${x.bis} (${EN_LETRAS[x.bis]}).` });
  if (x.enema) l.push({ que: 'Solución fisiológica (cloruro de sodio 0,9 %) de 250 ml, para enema', como: `Cantidad: ${x.enema} (${EN_LETRAS[x.enema]}), con ${x.enema} equipos descartables para enema.` });
  return l;
}

/** La receta vigente de un turno: la más nueva que no esté anulada. */
export const recetaDe = (recetas, turno) => Object.entries(recetas || {}).filter(([, r]) => r?.turno === turno && r.estado !== 'anulada').sort((x, y) => (y[1].num || 0) - (x[1].num || 0) || (y[1].anio || 0) - (x[1].anio || 0)).map(([id, r]) => ({ id, r }))[0] || null;
export const ESTADOS_RECETA = {
  preparada: ['Falta emitirla', 'aviso'], emitida: ['Emitida', 'info'], descargada: ['El paciente la vio', 'info'], comprada: ['Ya la compró', 'ok'], anulada: ['Anulada', 'neutro'], 'sin-efecto': ['Sin efecto: turno cancelado', 'neutro'],
};
export function estadoReceta(r, t) {
  if (r.estado === 'anulada') return 'anulada';
  if (!t || t.estado === 'cancelado') return 'sin-efecto';
  if (r.estado === 'preparada') return 'preparada';
  return r.comprada ? 'comprada' : r.descargada ? 'descargada' : 'emitida';
}
/** Turnos con colonoscopia que ya están confirmados y todavía no tienen receta. */
export const necesitaReceta = (t, recetas, id) => tieneColon(t?.tipo) && ['confirmado', 'suspendido'].includes(t.estado) && !recetaDe(recetas, id);

/** Las hechas por la app que el médico todavía no pasó a su recetario. */
export const faltaTranscribir = (r, t, hoy) => r?.estado === 'emitida' && r.via === 'digital' && !r.transcripta && !!t && ['confirmado', 'suspendido', 'admitido'].includes(t.estado) && t.fecha >= hoy;

/** Qué falta para entregar la receta de OSEF que sube el médico. */
export function faltaEntrega({ externo, archivo, revisada }) {
  return [!String(externo || '').trim() && 'el número de receta de OSEF', !archivo && 'el archivo de la receta', !revisada && 'marcar que la revisaste'].filter(Boolean);
}
/** Qué falta en Configuración para que la app emita sola. */
export const faltaFirma = (cfg) => [!cfg?.medico?.nombre && 'tu nombre', !cfg?.medico?.matricula && 'tu matrícula', !cfg?.medico?.firma && 'tu firma'].filter(Boolean);
