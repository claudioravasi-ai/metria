/* ============================================================
   Resultado de la biopsia (27-12-2026). Quién escribe es el servidor (apps-script/Codigos.gs, «ap»):
   biopsias/<k>             registro por paciente y día                     (médicos)
   biopsiasArchivos/<k>/<i> cada hoja que mandó el paciente, en JPG         (médicos)
   biopsiasPac/<pac>/<k>    { fecha, tipo, estado, cuando }                 (su dueño)
   ============================================================ */
import { backend, auditar } from './servicio.js';
import { cerrarLector, hojasJPG, leerHoja } from './archivos.js';
import { comprobar, deOtro, nombraAOtro } from '../engine/identidad.js';

const B = () => backend();
export const MAX_HOJAS = 8;          // por envío
const DIAS = 180;                    // después ya no se le reclama
const dias = (iso, ahora) => Math.floor((ahora - new Date(`${iso}T12:00:00`).getTime()) / 864e5);

/** Lo que el paciente tiene que ver: lo que lleva el servidor y, si todavía no lo anotó, los informes con muestras de su lista. */
export function pendientes(bio, lumen, ahora = B().ahora()) {
  const l = Object.entries(bio || {}).map(([k, x]) => ({ k, ...x }));
  for (const [id, x] of Object.entries(lumen || {})) {
    if (!x.muestras || l.some((y) => y.fecha === x.fecha) || dias(x.fecha, ahora) > DIAS) continue;
    l.push({ lumen: id, fecha: x.fecha, tipo: x.tipo, estado: 'espera' });
  }
  return l.sort((a, b) => b.fecha.localeCompare(a.fecha)).map((x) => ({ ...x, dias: dias(x.fecha, ahora) }));
}
/** Los que ya subieron el resultado, del más viejo al más nuevo. */
export const subidos = (todas) => Object.entries(todas || {}).filter(([, b]) => b.estado === 'subido' && b.subido).map(([k, b]) => ({ k, ...b })).sort((a, b) => a.subido.cuando - b.subido.cuando);

/** { fecha, estado, hojas, dni, nombre }: con el DNI ya comprobado (correo) o con la sesión de su dueño. */
export const abrirEnlace = (q) => B().biopsia('apAbrir', q, !q.t);
/** Prepara las hojas en el teléfono (foto o PDF → JPG livianas) y las manda en un solo envío. `lote` evita que un reintento duplique. */
export const enviarHojas = (quien, hojas, lote) => B().biopsia('apSubir', { ...quien, lote, hojas }, !quien.t);
export const nuevoLote = () => [...crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(36)).join('');
/** Devuelve { hojas: [{ u, texto }], recorte }. Lee cada hoja en el equipo; si trae el DNI de otra persona, no se suma ninguna de ese envío. */
export async function preparar(archivos, lugar, quien) {
  const hojas = []; let recorte = false;
  for (const f of archivos) {
    const r = await hojasJPG(f, { max: lugar - hojas.length });
    for (const [i, u] of r.hojas.entries()) {
      let texto = r.textos[i] || '';
      if (texto.replace(/\s/g, '').length < 60) texto = await leerHoja(u, (t) => comprobar([t], quien).ok);
      const otro = deOtro(texto, quien.dni);
      if (otro) throw Object.assign(new Error(`No se subió: el informe dice DNI ${otro.replace(/\B(?=(\d{3})+(?!\d))/g, '.')} y el tuyo es ${String(quien.dni).replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}. Fijate si es el informe de otra persona. Si es el tuyo y el laboratorio lo escribió mal, pediles que lo corrijan.`), { code: 'orden/tipo' });
      if (nombraAOtro(texto, quien.nombre)) throw Object.assign(new Error('No se subió: el informe está a nombre de otra persona. Fijate si elegiste el archivo correcto. Si es el tuyo y el laboratorio escribió mal el nombre, pediles que lo corrijan.'), { code: 'orden/tipo' });
      hojas.push({ u, texto });
    }
    if (r.recortada) recorte = true;
    if (hojas.length >= lugar) { recorte = recorte || f !== archivos[archivos.length - 1]; break; }
  }
  return { hojas, recorte };
}
export { cerrarLector };
/** Los tres datos tienen que estar en el informe. null si está bien; si no, qué decirle. */
export function porQueNo(hojas, quien) {
  const r = comprobar(hojas.map((x) => x.texto), quien);
  if (r.ok) return null;
  const salida = ' Si no se puede, llevale el informe en papel a tu endoscopista.';
  if (r.falta === 'ilegible') return 'No se puede leer el informe. Sacá la foto otra vez: con luz, de frente, la hoja entera y sin sombras.' + salida;
  if (r.falta === 'otro') return 'El informe es de otra persona: fijate si elegiste el archivo correcto.';
  const l = r.partes, que = l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0];
  return `En lo que elegiste no coincide${l.length > 1 ? 'n' : ''} o no se lee${l.length > 1 ? 'n' : ''} ${que}. Agregá la hoja donde figuran tus datos, o sacá la foto otra vez, con luz y de frente.${salida}`;
}

export async function verHojas(b) {
  const v = await B().leer(`biopsiasArchivos/${b.k}`);
  if (b.pac) auditar(b.pac, 'abrio-patologia').catch(() => {});
  return Object.keys(v || {}).sort((x, y) => x - y).map((i) => v[i]).filter(Boolean);
}
export const pedirOtra = (k) => B().biopsia('apMedico', { k, que: 'otra' }, true);
export const darPorResuelto = (k) => B().biopsia('apMedico', { k, que: 'cerrar' }, true);

const ERRORES = {
  'ap-dni': 'Ese DNI no coincide con el del estudio. Revisalo y probá de nuevo.',
  'ap-enlace': 'Este enlace ya no sirve. Usá el del último correo o llevale el resultado a tu endoscopista.',
  'ap-bloqueado': 'Se probaron demasiados DNI con este enlace. Usá el del próximo correo o llevale el resultado a tu endoscopista.',
  'ap-cerrado': 'Tu médico ya vio el resultado: no hace falta mandarlo otra vez.',
  'ap-lleno': 'Ya mandaste el máximo de hojas. Si falta algo, llevaselo a tu endoscopista.',
  'ap-archivo': 'No se pudo recibir ese archivo. Probá con una foto de cada hoja.',
  'ap-no-autorizado': 'Se cerró tu sesión. Volvé a ingresar.',
  'no-autorizado': 'Se cerró tu sesión. Volvé a ingresar.',
  'sin-servidor': 'En la demostración no se mandan archivos.',
};
export const textoError = (e) => ERRORES[String(e?.code || '').replace(/^codigo\//, '')] || (e?.code === 'orden/tipo' ? e.message : 'No se pudo conectar. Revisá internet y probá de nuevo: no perdiste lo que elegiste.');
