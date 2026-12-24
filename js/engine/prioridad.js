/* ============================================================
   Prioridad endoscópica de cada paciente (para el médico)
   Ordena a quién hay que hacerle una VEDA o una VCC primero, con
   criterios publicados (no con el uso de GLP-1):
   - Síntomas de alarma → derivación urgente (NICE NG12 y BSG:
     sangrado rectal, anemia ferropénica, disfagia o vómitos
     persistentes: estudio dentro de las 2 semanas).
   - Hallazgos: si el informe de LUMEN pide actuar pronto, urgente. Y la
     próxima VEDA o VCC, con el plazo que LUMEN escribió en el informe:
     acá no se vuelve a calcular, para que las dos apps digan lo mismo.
   - El riesgo del PACIENTE es otra cosa: está en engine/riesgo.js.
   - Rastreo de cáncer colorrectal 50-75 años sin colonoscopia
     registrada (Programa Nacional de Argentina y ESGE; USMSTF desde 45).
   ============================================================ */

import { ESTUDIOS, turnoActivo, motivosDe } from './endoscopia.js';

const fechaCorta = (f) => new Date(`${f}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

export const NIVELES = {
  1: { nombre: 'Prioridad 1 · Urgente', corto: 'Urgente', plazo: 'dentro de 2 semanas', tono: 'peligro', c1: '#be123c', c2: '#f43f5e' },
  2: { nombre: 'Prioridad 2 · Alta', corto: 'Alta', plazo: 'dentro de 6 semanas', tono: 'peligro', c1: '#ea580c', c2: '#f97316' },
  3: { nombre: 'Prioridad 3 · Programada', corto: 'Programada', plazo: 'dentro del año', tono: 'aviso', c1: '#ca8a04', c2: '#eab308' },
  0: { nombre: 'Sin prioridad endoscópica', corto: 'Sin prioridad', plazo: '', tono: 'neutro', c1: '#64748b', c2: '#94a3b8' },
};

const ALARMA = { sangrado: 'sangrado digestivo', anemia: 'anemia o falta de hierro', digestivo: 'dificultad para tragar o vómitos' };
const DIA = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const sumarMeses = (f, m) => { const d = new Date(`${f}T12:00:00`); d.setMonth(d.getMonth() + m); return iso(d); };

/**
 * lumen: endoscopías sumadas desde LUMEN · controles: los de su seguimiento (acá se usan los que informó LUMEN)
 * fila: fila del índice ({ nac }) · turnos: { id: turno } del paciente · espera: entrada de la lista de espera
 * Devuelve { nivel, motivos[], proximos [{ fecha, que }] (VEDA y VCC), activo (turno vigente) }
 */
export function prioridadPaciente({ fila = {}, turnos = {}, espera = null, lumen = {}, controles = {}, ahora = Date.now() }) {
  const lista = Object.values(turnos || {}).sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
  const hoy = iso(ahora);
  const edad = fila.nac ? Math.floor((ahora - new Date(`${fila.nac}T12:00:00`)) / (365.25 * DIA)) : null;
  const activo = lista.find(turnoActivo) || null;
  const motivos = [];
  let nivel = 0;
  const subir = (n, m) => { if (!nivel || n < nivel) nivel = n; motivos.push({ n, m }); };

  // 1) Síntomas del pedido que todavía no se estudió. Si el médico los corrigió con la orden a la vista, valen esos
  for (const t of lista.filter((x) => x.estado !== 'realizado' && x.estado !== 'cancelado')) {
    const m = motivosDe(t.datos), segun = t.datos?.motivoOrden ? 'según la orden médica' : 'según el paciente';
    const al = m.map((k) => ALARMA[k]).filter(Boolean);
    if (m.includes('peso') && m.includes('acidez') && edad >= 55) al.push('baja de peso con acidez o dolor de estómago desde los 55 años');
    if (al.length) subir(1, `${al.length > 1 ? 'Síntomas' : 'Síntoma'} de alarma ${segun}: ${al.join(' y ')} (NICE NG12: estudio dentro de las 2 semanas)`);
    if (m.includes('sangreOculta')) subir(2, `Test de sangre oculta positivo ${segun}: colonoscopía sin demora`);
    if (m.includes('peso') && !(m.includes('acidez') && edad >= 55)) subir(2, `Baja de peso sin explicación ${segun}`);
    if (m.includes('habito')) subir(3, `Cambio del ritmo intestinal ${segun}: pedir sangre oculta en materia fecal ayuda a ordenar la urgencia (NICE NG12)`);
  }

  // 2) Hallazgos: lo que dice el informe. LUMEN manda; los informes viejos cargados en METRIA valen solo si no hay uno de LUMEN posterior
  const proximos = {}, anotar = (parte, fecha, que) => { const p = parte === 'rsc' ? 'baja' : parte; if (!proximos[p] || fecha < proximos[p].fecha) proximos[p] = { fecha, que }; };
  const estL = Object.values(lumen || {}).filter((x) => x?.fecha).sort((a, b) => b.fecha.localeCompare(a.fecha)), hechoDespues = (f) => lista.some((t) => t.estado === 'realizado' && t.fecha > f) || estL.some((x) => x.fecha > f);
  for (const x of estL) if (x.urgente && !hechoDespues(x.fecha)) subir(1, `${ESTUDIOS[x.tipo]?.corto || 'Endoscopía'} del ${fechaCorta(x.fecha)}: el informe de LUMEN pide actuar pronto`);
  const hechos = lista.filter((t) => t.informe?.resultado).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const ultimo = hechos[0];
  const deLumen = estL.flatMap((x) => Object.keys(x.control || {}).map((t) => ({ parte: t === 'veda' ? 'alta' : 'baja', fecha: x.fecha })));
  const yaInformado = (p, f) => deLumen.some((x) => x.parte === (p === 'rsc' ? 'baja' : p) && x.fecha >= f);
  if (ultimo) {
    const res = ultimo.informe.resultado;
    for (const p of res.partes || []) {
      if (!Number.isFinite(p.meses) || yaInformado(p.id, ultimo.fecha)) continue;
      const fecha = p.fecha || sumarMeses(ultimo.fecha, p.meses);
      if (p.meses > 0) anotar(p.id, fecha, p.id === 'alta' ? 'VEDA' : 'VCC');
      if (p.meses === 0) { subir(1, `${p.nombre}: conducta inmediata según el informe (${ultimo.fecha ? fechaCorta(ultimo.fecha) : ''})`); continue; }
      const dias = (new Date(`${fecha}T12:00:00`) - ahora) / DIA;
      const alto = ['alto', 'muy-alto'].includes(p.riesgo);
      if (dias < 0) subir(alto ? 2 : 3, `${p.nombre}: control VENCIDO desde el ${fechaCorta(fecha)}`);
      else if (dias <= 90 && alto) subir(2, `${p.nombre}: control el ${fechaCorta(fecha)}`);
      else if (dias <= 365) subir(3, `${p.nombre}: control el ${fechaCorta(fecha)}`);
    }
    if (res.provisorio) motivos.push({ n: 9, m: 'Falta cargar la anatomía patológica (resultado provisorio)' });
  }
  for (const c of Object.values(controles || {})) {
    if (!c.lumen || !['provisorio', 'definitivo'].includes(c.estado)) continue;
    const fecha = c.ajuste?.fecha || c.fecha, dias = (new Date(`${fecha}T12:00:00`) - ahora) / DIA, corto = c.intervalo <= 12, que = ESTUDIOS[c.tipo].corto;
    anotar(c.parte, fecha, que);
    if (dias < 0) subir(corto ? 2 : 3, `${que}: control VENCIDO desde el ${fechaCorta(fecha)} (informe de LUMEN)`);
    else if (dias <= 90 && corto) subir(2, `${que}: control el ${fechaCorta(fecha)} (informe de LUMEN)`);
    else if (dias <= 365) subir(3, `${que}: control el ${fechaCorta(fecha)} (informe de LUMEN)`);
  }

  // 3) Rastreo de cáncer colorrectal
  const colonHecho = lista.some((t) => ['vcc', 'doble'].includes(t.tipo) && t.estado === 'realizado') || Object.values(lumen || {}).some((x) => ['vcc', 'doble'].includes(x?.tipo));
  if (edad !== null && edad >= 50 && edad <= 75 && !colonHecho && !(activo && ['vcc', 'doble'].includes(activo.tipo))) {
    subir(3, `Rastreo de cáncer colorrectal pendiente (${edad} años, sin colonoscopia registrada en Metria)`);
  }
  if (espera) motivos.push({ n: 9, m: `En lista de espera para ${ESTUDIOS[espera.tipo]?.corto || espera.tipo}` });
  if (activo) motivos.push({ n: 9, m: `Turno ${ESTUDIOS[activo.tipo].corto} el ${fechaCorta(activo.fecha)}` });

  return { nivel, motivos: motivos.sort((a, b) => a.n - b.n).map((x) => x.m), proximos: ['alta', 'baja'].map((k) => proximos[k]).filter(Boolean), activo, edad, hoy };
}
