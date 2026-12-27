/* ============================================================
   ¿El informe del laboratorio es de este paciente? (pedido de Claudio, 27-12-2026)
   Compara lo que se leyó de las hojas con el DNI, el nombre y el apellido del estudio. Los tres tienen que coincidir.
   Todo pasa en el teléfono: el texto leído no se guarda ni se manda.
   ============================================================ */
const limpio = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const palabras = (s) => limpio(s).replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((p) => p.length > 1 && !['de', 'del', 'la', 'las', 'los', 'da', 'di', 'san'].includes(p));
/* al leer una foto se confunden 0 con O, 1 con l, 5 con S y 8 con B: solo se corrige dentro de un número */
const numero = (s) => s.replace(/[oO]/g, '0').replace(/[lI|]/g, '1').replace(/[sS]/g, '5').replace(/B/g, '8').replace(/\D/g, '');
/** Iguales, o con una sola letra mal leída en palabras de 5 o más. */
export function parecidas(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, x = a.length - 1, y = b.length - 1;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  while (x >= i && y >= i && a[x] === b[y]) { x--; y--; }
  return Math.max(x, y) - i <= 0;
}
/** Documentos que la hoja nombra como tales («DNI 28.123.456», «Documento N° …»). */
export function documentos(texto) {
  const out = [], re = /(?:\bd\s?[.,]?\s?n\s?[.,]?\s?[il1]\b|\bdocumento\b|\bdoc\b|\bl\.\s?[ec]\.)[^0-9\n]{0,14}((?:[0-9oOlI|sSB][ .,-]{0,2}){6,9})/gi;
  for (const m of String(texto || '').matchAll(re)) { const n = numero(m[1]); if (n.length >= 6 && n.length <= 9 && /\d{3}/.test(m[1].replace(/[ .,-]/g, ''))) out.push(n.replace(/^0+/, '')); }
  return out;
}
const tieneDni = (texto, dni) => documentos(texto).includes(dni) || (String(texto || '').match(/\d(?:[ .,-]?\d){5,10}/g) || []).some((n) => n.replace(/\D/g, '').replace(/^0+/, '') === dni);
/** Apellido y nombre: «Gómez, Laura Inés». Alcanza el primer apellido y uno de los nombres, porque el laboratorio suele abreviar el resto. */
export function nombreEn(texto, nombre) {
  const hay = palabras(texto), esta = (p) => hay.some((q) => parecidas(p, q)), [ap, nom] = String(nombre || '').split(',');
  if (nom === undefined) { const l = palabras(nombre); return { apellido: l.filter(esta).length >= Math.min(2, l.length) && l.length > 0, nombre: l.filter(esta).length >= Math.min(2, l.length) && l.length > 0 }; }
  const a = palabras(ap), n = palabras(nom);
  return { apellido: a.length > 0 && esta(a[0]), nombre: n.length > 0 && n.some(esta) };
}
/** Una hoja sola: ¿trae el documento de otra persona? Devuelve ese número, o null. */
export function deOtro(texto, dni) {
  const d = String(dni || '').replace(/\D/g, '').replace(/^0+/, '');
  if (tieneDni(texto, d)) return null;
  return documentos(texto)[0] || null;
}
/** Una hoja sola: ¿el renglón «Paciente: …» nombra a otra persona? (ni el apellido ni el nombre son los suyos) */
export function nombraAOtro(texto, nombre) {
  for (const m of String(texto || '').matchAll(/(?:\bpaciente|\bapellidos? y nombres?|\bnombres? y apellidos?)\s*[:;.]\s*([^\n]{4,60})/gi)) {
    const quien = m[1].split(/\b(?:dni|d\.n\.i|doc|edad|sexo|hc|fecha|obra|h\.c)\b/i)[0];
    if (palabras(quien).filter((p) => p.length > 2).length < 2) continue;
    const n = nombreEn(quien, nombre);
    if (!n.apellido && !n.nombre) return true;
  }
  return false;
}
/** Todas las hojas juntas: { ok } o { ok:false, falta:'ilegible'|'dni'|'nombre', partes } */
export function comprobar(textos, { dni, nombre }) {
  const d = String(dni || '').replace(/\D/g, '').replace(/^0+/, ''), todo = textos.join('\n');
  if (textos.some((t) => deOtro(t, d) || nombraAOtro(t, nombre))) return { ok: false, falta: 'otro' };
  const n = nombreEn(todo, nombre), conDni = d.length >= 6 && tieneDni(todo, d);
  if (conDni && n.apellido && n.nombre) return { ok: true };
  if (!conDni && !n.apellido && !n.nombre && palabras(todo).length < 12) return { ok: false, falta: 'ilegible' };
  return { ok: false, falta: 'datos', partes: [!conDni && 'el DNI', !n.nombre && 'el nombre', !n.apellido && 'el apellido'].filter(Boolean) };
}
