/* ============================================================
   Textos que arma la app (riesgo y prioridad) y que el médico puede cambiar (24-12-2026)
   textosMedico/<pac>/<riesgo|prioridad>/<v>  { items, base, cuando, por, nombre }: cada cambio. No se pisan: vale el último.
   Los ven solo los médicos. El color, la clase ASA y las fechas no son textos: salen de los datos.
   ============================================================ */
import { backend, auditar } from './servicio.js';

const leer = (t) => { try { const o = JSON.parse(t); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
const lista = (x) => (Array.isArray(x) ? x.filter((t) => typeof t === 'string') : []);

/** auto: { clave: [renglones] } → { valores, cambio: { nombre, cuando }|null, revisar }
    Renglón que el médico no tocó: sigue a la app. El que cambió o quitó: queda como lo dejó. Lo nuevo que detecta la app aparece siempre. */
export function conTextos(auto, cambios) {
  const u = Object.values(cambios || {}).sort((a, b) => b.cuando - a.cuando)[0];
  if (!u || u.items === u.base) return { valores: auto, cambio: null, revisar: false };
  const items = leer(u.items), base = leer(u.base), valores = {};
  let revisar = false;
  for (const k of Object.keys(auto)) {
    const i = lista(items[k]), b = lista(base[k]), a = auto[k];
    valores[k] = [...i.filter((t) => a.includes(t) || !b.includes(t)), ...a.filter((t) => !b.includes(t) && !i.includes(t))];
    if (b.some((t) => !i.includes(t) && !a.includes(t))) revisar = true; // cambió el dato del que salía un renglón que el médico había tocado
  }
  return { valores, cambio: u, revisar };
}
export const cambiarTextos = async (pac, que, items, auto, medico) => {
  const B = backend(), d = medico.datos || medico;
  await B.escribir(`textosMedico/${pac}/${que}/${B.nuevaClave()}`, { items: JSON.stringify(items), base: JSON.stringify(auto), cuando: B.TS, por: B.usuario().uid, nombre: `${d.nombre} ${d.apellido}`.slice(0, 120) });
  await auditar(pac, 'cambio-textos');
};
export const volverTextos = (pac, que, auto, medico) => cambiarTextos(pac, que, auto, auto, medico);

export const CAMPOS_RIESGO = [['motivos', 'Motivos del riesgo'], ['interconsultas', 'Interconsulta'], ['estudios', 'Estudios a pedir'], ['recaudos', 'Recaudos']];
export const CAMPOS_PRIORIDAD = [['motivos', 'Motivos de la prioridad']];
const con = (campos) => (x, cambios) => { const auto = Object.fromEntries(campos.map(([k]) => [k, x[k] || []])), r = conTextos(auto, cambios); return { ...x, ...r.valores, tx: { auto, cambio: r.cambio, revisar: r.revisar } }; };
export const riesgoCon = con(CAMPOS_RIESGO);
export const prioridadCon = con(CAMPOS_PRIORIDAD);
