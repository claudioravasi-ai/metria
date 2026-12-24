/* ============================================================
   ¿Me corresponde una colonoscopia?  (orientación para la portada)
   Función pura: recibe las respuestas y devuelve una de cuatro
   categorías, un valor 0–100 para el medidor y los motivos.

   Guías en las que se apoya:
   - USPSTF 2021 / ACS 2018 / USMSTF 2021 / ACG 2021: riesgo promedio
     de 45 a 75 años (colonoscopia cada 10 años, igual que LUMEN,
     o test inmunoquímico de sangre oculta —FIT— anual). 76–85: decisión individual. >85: no.
   - USMSTF 2017 (antecedentes familiares) y ACG 2021: un familiar de
     1.er grado <60 años o dos o más de 1.er grado a cualquier edad →
     colonoscopia desde los 40 o 10 años antes del caso más joven,
     cada 5 años. Un familiar de 1.er grado ≥60 → desde los 40, cada 10.
     Solo 2.º o 3.er grado → riesgo promedio.
   - FIT positivo → colonoscopia dentro de los 3 meses, máximo 6 (protocolo HRU
     24-12-2026; el riesgo sube con la demora: Corley, JAMA 2017).
   - Afinado el 24-12-2026 con el protocolo HRU: anemia por falta de hierro como
     alarma; estudio anterior con pólipos o mal preparado (12 meses) ya no cuenta como
     «normal, a los 10 años»; colitis ulcerosa/Crohn, Lynch o poliposis y cáncer de
     colon previo van por su propio calendario y nunca por FIT; con un familiar de
     1.er grado de 60 años o más también vale el FIT anual.
   - El protocolo propone un tope de 7,5 años entre colonoscopias. NO se aplica acá:
     es un borrador sin validar por el Servicio y LUMEN informa 10. Cuando se apruebe,
     se cambia INTERVALO_SCREENING (y RASTREO_COLON_MESES en vigilancia.js, y LUMEN).
   - AGA 2024 (CCR de inicio temprano), NICE NG12 y BSG/ACPGBI 2022:
     sangrado rectal, cambio del hábito evacuatorio o pérdida de peso
     no buscada se estudian a cualquier edad; no es screening.
   No reemplaza la consulta: es una orientación.
   ============================================================ */

export const CATS_COLON = [
  { id: 'no', nombre: 'No te corresponde por ahora', corto: 'No aún', desde: 0, hasta: 25, color: '#22c55e' },
  { id: 'screening', nombre: 'Screening poblacional', corto: 'Screening', desde: 25, hasta: 50, color: '#06b6d4' },
  { id: 'programada', nombre: 'Colonoscopia programada', corto: 'Programar', desde: 50, hasta: 75, color: '#f97316' },
  { id: 'rapida', nombre: 'Consulta rápida: colonoscopia diagnóstica', corto: 'Rápida', desde: 75, hasta: 100, color: '#ef4444' },
];

const cat = (id) => CATS_COLON.find((c) => c.id === id);
/** Ubica el valor dentro de la banda (f de 0 a 1). */
const enBanda = (id, f) => { const c = cat(id); return c.desde + (c.hasta - c.desde) * Math.min(0.92, Math.max(0.08, f)); };
/** Colonoscopia de rastreo con riesgo promedio: cada 10 años si es normal
 *  (USPSTF, USMSTF y ESGE). Desde el 24-12-2026, el mismo plazo en METRIA y en LUMEN (antes acá eran 5). */
export const INTERVALO_SCREENING = 10;
const NOTA_INTERVALO = 'Los 10 años valen si la colonoscopia fue completa, con buena limpieza y normal. Si tu informe dice otro plazo, vale el del informe.';
const anios = (n) => `${n} ${n === 1 ? 'año' : 'años'}`;
const hace = (n) => (n ? `hace ${anios(n)}` : 'hace menos de un año');

/**
 * @param {object} p
 *  sexo 'F'|'M', edad,
 *  previa: bool, aniosPrevia, intervaloIndicado: number|null (años que indicó el médico),
 *  resultado: 'normal' | 'polipos' | 'mala' (mala limpieza o incompleta) | 'nose',
 *  condicion: 'ninguna' | 'eii' | 'sindrome' | 'ccr',
 *  perdidaPeso, cambioHabito, sangreMoco, anemia: bool,
 *  fit: 'no' | 'neg' (último año) | 'negViejo' | 'pos',
 *  familiar: 'ninguno' | '1' | '2' | '3', familiares1: 1|2, edadFamiliar
 */
export function evaluarColon(p) {
  const edad = p.edad;
  const motivos = [];
  const sintomas = [p.sangreMoco && 'sangre o moco en la materia fecal', p.cambioHabito && 'cambio en el hábito evacuatorio', p.perdidaPeso && 'pérdida de peso no buscada', p.anemia && 'anemia por falta de hierro'].filter(Boolean);

  // Riesgo familiar
  let inicio = 45, intervalo = INTERVALO_SCREENING, familiarAlto = false, fam = 'promedio';
  if (p.familiar === '1') {
    const alto = p.familiares1 >= 2 || (Number.isFinite(p.edadFamiliar) && p.edadFamiliar < 60);
    const diezAntes = Number.isFinite(p.edadFamiliar) ? p.edadFamiliar - 10 : 40;
    inicio = Math.max(18, Math.min(40, diezAntes));
    if (alto) { intervalo = 5; familiarAlto = true; fam = 'alto'; } else { fam = 'moderado'; }
  }

  // 1) Síntomas de alarma o FIT positivo → estudio diagnóstico, no screening
  if (sintomas.length || p.fit === 'pos') {
    if (p.fit === 'pos') motivos.push('El test de sangre oculta en heces dio positivo: corresponde una colonoscopia cuanto antes, dentro de los 3 meses. Si ya te la hiciste después de ese test y fue normal, no hay que repetirla por esto.');
    const lista = sintomas.length > 1 ? `${sintomas.slice(0, -1).join(', ')} y ${sintomas[sintomas.length - 1]}` : sintomas[0];
    if (sintomas.length) motivos.push(`Tenés ${lista}: ${sintomas.length > 1 ? 'son síntomas de alarma que se estudian' : 'es un síntoma de alarma que se estudia'} a cualquier edad, no es screening (AGA 2024, NICE NG12).${p.fit === 'neg' || p.fit === 'negViejo' ? ' Un test de sangre oculta negativo no lo descarta.' : ''}`);
    if (p.sangreMoco) motivos.push('Si el sangrado es abundante, o te mareás o te desmayás, andá a una guardia.');
    if (p.anemia) motivos.push(p.sexo === 'F' && edad < 50 ? 'Por la anemia, tu médico va a ver primero si se explica por la menstruación.' : 'Con anemia por falta de hierro se suelen estudiar el colon y también el estómago (AGA 2020, BSG 2021).');
    if (edad < 45) motivos.push('Ser menor de 45 no descarta el estudio: el cáncer colorrectal en menores de 50 está en aumento y suele diagnosticarse tarde.');
    if (edad > 75) motivos.push('Pasados los 75, con síntomas, el estudio se decide con tu médico según tu estado de salud.');
    const peso = sintomas.length + (p.fit === 'pos' ? 2 : 0) + (p.sangreMoco && p.perdidaPeso ? 1 : 0) + (edad >= 50 ? 0.5 : 0);
    return armar('rapida', enBanda('rapida', peso / 5), 'Consultá con tu médico en los próximos días', 'Colonoscopia diagnóstica', motivos, fam);
  }

  // 2) Enfermedades con calendario propio: ni screening común ni FIT
  const propio = {
    eii: { min: 1, max: 3, plazo: 'cada 1 a 3 años, según el riesgo', texto: 'Con colitis ulcerosa o Crohn del colon, los controles empiezan a los 8 años de los primeros síntomas y después van en general cada 1 a 3 años, según la inflamación y tus antecedentes. Con colangitis esclerosante, desde el diagnóstico.' },
    sindrome: { min: 1, max: 2, plazo: 'cada 1 a 2 años', texto: 'Con síndrome de Lynch la colonoscopia se hace cada 2 años desde los 25 o los 35, según el gen. Con poliposis, cada 1 a 2 años desde la adolescencia (ESGE 2019). Se maneja junto con genética.' },
    ccr: { min: 1, max: 5, plazo: 'al año, a los 4 y a los 9 de la operación', texto: 'Después de operarte de cáncer de colon o recto, los controles son al año, a los 4 y a los 9 años de la operación, y después cada 5. Si era de recto, puede haber controles extra los primeros años.' },
  }[p.condicion];
  if (propio) {
    motivos.push(propio.texto, 'En tu caso no sirve el test de sangre oculta (FIT): el control es con colonoscopia.');
    if (edad > 75) motivos.push('Pasados los 75, seguir o no con los controles se decide con tu médico.');
    if (p.previa) {
      const max = p.intervaloIndicado || propio.max, min = p.intervaloIndicado || propio.min;
      if (p.intervaloIndicado) motivos.unshift(`Tu última colonoscopia fue ${hace(p.aniosPrevia)} y tu médico te indicó repetirla a los ${anios(p.intervaloIndicado)}.`);
      if (p.aniosPrevia < min) return armar('no', enBanda('no', 0.8), p.intervaloIndicado ? `Próxima en ${anios(max - p.aniosPrevia)}` : 'Al día: mirá el plazo en tu informe', 'Ninguno por ahora', motivos, fam);
      return armar('programada', enBanda('programada', p.aniosPrevia >= max ? 0.8 : 0.5), p.aniosPrevia >= max ? 'Ya te toca: pedí turno' : 'Ya te puede tocar: consultá', 'Colonoscopia de control', motivos, fam);
    }
    return armar('programada', enBanda('programada', 0.6), 'Consultalo con tu médico', `Colonoscopia ${propio.plazo}`, motivos, fam);
  }

  // 3) Mayores de 75 sin síntomas
  if (edad > 85) {
    motivos.push('Después de los 85 años sin síntomas no se recomienda el screening (USPSTF, USMSTF).');
    return armar('no', enBanda('no', 0.85), 'No se recomienda screening', 'Ninguno', motivos, fam);
  }
  if (edad > 75) {
    motivos.push('Entre 76 y 85 años sin síntomas el screening no es rutinario: se decide de forma individual con tu médico, según estudios previos y estado de salud.');
    if (p.previa && p.intervaloIndicado && p.aniosPrevia >= p.intervaloIndicado) {
      motivos.push(`Tu médico te indicó repetirla a los ${anios(p.intervaloIndicado)} y ya pasaron ${anios(p.aniosPrevia)}: conversalo en la próxima consulta.`);
      return armar('programada', enBanda('programada', 0.2), 'Hablalo con tu médico', 'Individualizar', motivos, fam);
    }
    return armar('no', enBanda('no', 0.75), 'Decisión individual con tu médico', 'Individualizar', motivos, fam);
  }

  // 4) Colonoscopia previa: ¿está al día?
  if (p.previa && !p.intervaloIndicado && p.resultado === 'mala') {
    motivos.push('Si la limpieza no fue buena o no se llegó hasta el final, el estudio no alcanza para quedarse tranquilo: se repite dentro de los 12 meses.');
    motivos.push(`Tu última colonoscopia fue ${hace(p.aniosPrevia)}${p.aniosPrevia >= 1 ? ': ya pasó ese plazo.' : '.'} Contale a tu médico cómo te fue con la preparación, para mejorarla.`);
    return armar('programada', enBanda('programada', p.aniosPrevia >= 1 ? 0.8 : 0.5), p.aniosPrevia >= 1 ? 'Ya pasó el plazo: pedí turno' : 'Dentro de los 12 meses de la anterior', 'Repetir la colonoscopia', motivos, fam);
  }
  if (p.previa && !p.intervaloIndicado && p.resultado === 'polipos') {
    const tope = familiarAlto ? 5 : INTERVALO_SCREENING;
    motivos.push(`Tu última colonoscopia fue ${hace(p.aniosPrevia)} y te sacaron pólipos. El control depende de cuántos eran, su tamaño y la biopsia: lo más común es de 3 a ${tope} años, y 1 año o menos si eran muchos o uno muy grande.`);
    motivos.push('Buscá el informe y el resultado de la biopsia: ahí tiene que figurar el plazo. El test de sangre oculta no reemplaza este control.');
    if (p.aniosPrevia < 3) return armar('no', enBanda('no', 0.85), 'Mirá el plazo en tu informe', 'Colonoscopia de control', motivos, fam);
    const vencida = p.aniosPrevia >= tope;
    return armar('programada', enBanda('programada', vencida ? 0.75 : 0.45), vencida ? 'Ya te toca: pedí turno' : 'Ya te puede tocar: consultá', 'Colonoscopia de control', motivos, fam);
  }
  if (p.previa) {
    const prox = p.intervaloIndicado || (familiarAlto ? 5 : INTERVALO_SCREENING);
    const resta = prox - p.aniosPrevia;
    const quien = p.intervaloIndicado ? `tu médico te indicó repetirla a los ${anios(p.intervaloIndicado)}` : `sin indicación especial se repite a los ${anios(prox)}${familiarAlto ? ' por tu antecedente familiar' : ' si fue normal'}`;
    if (resta > 0) {
      motivos.push(`Tu última colonoscopia fue ${hace(p.aniosPrevia)} y ${quien}: estás al día.`);
      motivos.push(`Te toca la próxima en ${anios(resta)}. Si aparecen síntomas, consultá antes.`);
      return armar('no', enBanda('no', 0.6 - Math.min(0.5, resta / 20)), `Próxima en ${anios(resta)}`, 'Ninguno por ahora', motivos, fam);
    }
    motivos.push(`Tu última colonoscopia fue ${hace(p.aniosPrevia)} y ${quien}: ya te corresponde repetirla.`);
    if (p.intervaloIndicado || familiarAlto) {
      motivos.push('Es un control de vigilancia o de riesgo aumentado: se programa, no se reemplaza por el test de sangre oculta.');
      return armar('programada', enBanda('programada', 0.4 + Math.min(0.5, -resta / 10)), 'Programala en los próximos meses', 'Colonoscopia de control', motivos, fam);
    }
    if (edad >= 45) {
      motivos.push('Con riesgo promedio podés repetir la colonoscopia o hacer el test de sangre oculta (FIT) cada año.');
      return armar('screening', enBanda('screening', 0.75), 'Te toca este año', 'Colonoscopia o FIT anual', motivos, fam);
    }
  }

  // 5) Antecedente familiar de 1.er grado
  if (p.familiar === '1') {
    const det = familiarAlto
      ? (p.familiares1 >= 2 ? 'dos o más familiares de primer grado con cáncer colorrectal o un pólipo avanzado' : `un familiar de primer grado diagnosticado a los ${p.edadFamiliar} años (antes de los 60)`)
      : `un familiar de primer grado diagnosticado a los ${p.edadFamiliar} años`;
    if (edad >= inicio && !familiarAlto && p.fit === 'neg') {
      motivos.push(`Tenés ${det}. Tu test de sangre oculta del último año fue negativo: con un familiar de 60 años o más vale repetirlo cada año, o hacer una colonoscopia cada ${anios(intervalo)} desde los 40.`);
      return armar('screening', enBanda('screening', 0.3), 'Al día: repetí el FIT al año', 'FIT anual', motivos, fam);
    }
    if (edad >= inicio) {
      motivos.push(`Tenés ${det}: tu riesgo es aumentado y te corresponde colonoscopia desde los ${inicio} años, cada ${anios(intervalo)} (USMSTF 2017, ACG 2021).`);
      if (!familiarAlto) motivos.push('Si no querés o no podés hacerte la colonoscopia, en tu caso también vale el test de sangre oculta (FIT) cada año.');
      if (familiarAlto) motivos.push('Conviene una consulta de asesoramiento genético (síndrome de Lynch u otros).');
      return armar('programada', enBanda('programada', familiarAlto ? 0.6 : 0.3), 'Programala con tu médico', `Colonoscopia cada ${anios(intervalo)}`, motivos, fam);
    }
    motivos.push(`Tenés ${det}: vas a necesitar colonoscopia desde los ${inicio} años (10 antes del diagnóstico del familiar, o a los 40), cada ${anios(intervalo)}.`);
    return armar('no', enBanda('no', 0.55 + (edad - inicio + 10) / 40), `Empezás a los ${inicio} años`, 'Ninguno por ahora', motivos, fam);
  }
  if (p.familiar === '2' || p.familiar === '3') {
    motivos.push(`Un familiar de ${p.familiar === '2' ? 'segundo' : 'tercer'} grado con cáncer colorrectal no cambia la edad de inicio: se sigue el esquema de riesgo promedio (USMSTF 2017). Si son varios del mismo lado de la familia, consultalo.`);
  }

  // 6) Riesgo promedio
  if (edad < 45) {
    motivos.push(`Sin síntomas ni antecedentes de primer grado, el screening empieza a los 45 años (USPSTF 2021, ACS 2018). Te faltan ${anios(45 - edad)}.`);
    return armar('no', enBanda('no', 0.15 + edad / 100), `Empezás a los 45 años`, 'Ninguno por ahora', motivos, fam);
  }
  if (p.fit === 'neg') {
    motivos.push('Tu test de sangre oculta del último año fue negativo: estás dentro del screening. Repetilo cada año, o pasá a colonoscopia cada 10 años si es normal.');
    return armar('screening', enBanda('screening', 0.2), 'Al día: repetí el FIT al año', 'FIT anual', motivos, fam);
  }
  motivos.push('Tenés entre 45 y 75 años, sin síntomas y con riesgo promedio: estás dentro del screening poblacional.');
  motivos.push(p.fit === 'negViejo'
    ? 'Tu último test de sangre oculta tiene más de un año: hay que repetirlo, o hacer una colonoscopia (cada 10 años si es normal).'
    : 'Las opciones son colonoscopia cada 10 años (si es normal) o test de sangre oculta inmunoquímico (FIT) cada año; si da positivo, colonoscopia.');
  motivos.push(NOTA_INTERVALO);
  if (p.sexo === 'F') motivos.push('Las recomendaciones son iguales para mujeres y varones.');
  return armar('screening', enBanda('screening', 0.4 + (edad - 45) / 100), 'Te corresponde este año', 'Colonoscopia o FIT anual', motivos, fam);
}

function armar(id, valor, cuando, estudio, motivos, riesgoFamiliar) {
  return { categoria: cat(id), valor, cuando, estudio, motivos, riesgoFamiliar };
}
