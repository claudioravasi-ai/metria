/* Endoscopías del paciente: cuántas y cuáles; cada una se abre en LUMEN, igual que con el QR del papel. */
import { h } from '../core/dom.js';
import { icono } from '../core/iconos.js';
import { tarjeta, chip, aviso, vacio, modal, confirmar, toast, cargando, fechaHora } from '../core/ui.js';
import { backend } from '../data/servicio.js';
import { puedeEscanear, lectorQR, leerQRImagen } from '../ui/qr.js';
import { TIPOS_LUMEN, leerEnlace, enlaceLumen, cabezal, esDeOtraPersona, sumarEstudio, quitarEstudio, endoscopias, cuentaPorTipo, cuantasEndoscopias, ponerAlDia, textoControl, SIN_PLAZO } from '../data/lumen.js';

import { decidirPlazo } from './sin-plazo.js';
import { avisoBiopsia } from './patologia.js';
import { pendientes as biopsiasDe } from '../data/patologia.js';

const aISO = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const verFecha = (iso) => iso.split('-').reverse().join('/');

/** rol 'paciente' abre los informes; rol 'medico' ve cuáles hay y los puede sumar, pero la llave es solo del paciente. */
export function tarjetaEndoscopias({ pac, rol, lumen, llaves = {}, turnos, seg = null, bio = null }) {
  ponerAlDia(pac, lumen, llaves);
  const lista = endoscopias(lumen, turnos), ahora = backend().ahora(), esPac = rol === 'paciente';
  const biopsias = esPac ? biopsiasDe(bio, lumen, ahora).map(avisoBiopsia).filter(Boolean) : [];
  return tarjeta(esPac ? 'Tus endoscopías' : 'Endoscopías', { icono: 'endoscopio', seccion: 'endoscopia' },
    lista.length ? h('div.endo-cuenta', h('strong.num', String(cuantasEndoscopias(lista))), h('span', cuantasEndoscopias(lista) === 1 ? 'estudio' : 'estudios'),
      h('div.endo-tipos', ...cuentaPorTipo(lista).map(([k, n]) => chip(`${TIPOS_LUMEN[k]}: ${n}`, 'neutro')))) : vacio('endoscopio', 'Todavía no hay endoscopías', esPac ? 'Cuando te hagas una, sumala con el QR del papel que te dieron.' : 'Se suman con el QR del informe de LUMEN.'),
    biopsias.length ? h('div.avisos', ...biopsias) : null,
    lista.length ? h('ul.endo-lista', ...lista.map((x) => fila(x))) : null,
    h('button.btn.btn--suave', { type: 'button', onclick: () => sumar(pac, rol, lumen) }, icono('qr', { tam: 16 }), 'Sumar con el QR del informe'),
    esPac && lista.some((x) => x.id) ? h('p.ayuda', 'El informe se abre en LUMEN, la app de la Unidad de Endoscopia, y te pide el DNI. En Metria quedan qué estudio fue, la fecha, tu próximo control y el tratamiento sugerido.') : null);

  function fila(x) {
    const vencio = x.vence && x.vence < ahora;
    const nota = !x.id ? 'Realizado. Falta sumar el QR del informe.' : vencio ? 'El plazo para abrirlo terminó. Pedí uno nuevo en la Unidad de Endoscopia.' : x.vence ? `Se puede abrir hasta el ${verFecha(aISO(x.vence))}` : 'Informe en LUMEN';
    return h('li', h('div', h('strong', TIPOS_LUMEN[x.tipo]), h('small', `${verFecha(x.fecha)} · ${esPac || !vencio ? nota : 'Venció el plazo para que el paciente lo abra'}`), textoControl(x) ? h('small.endo-control', h('strong', 'Próximo control: '), textoControl(x), x.muestras ? ' (puede cambiar con la anatomía patológica)' : '') : esPac && x.id && x.tipo !== 'otro' ? h('small.endo-control', SIN_PLAZO.paciente) : null,
      !esPac && x.id && !x.control && x.tipo !== 'otro' ? h('small.endo-control', SIN_PLAZO.medico) : null, !esPac && x.id ? decidirPlazo(pac, x.id, seg, lumen) : null),
      x.id ? h('div.endo-acc',
        esPac ? h('button.btn.btn--primario', { type: 'button', disabled: !llaves[x.id], onclick: () => window.open(enlaceLumen(x.id, llaves[x.id]), '_blank', 'noopener,noreferrer') }, vencio ? 'Probar abrir' : 'Abrir informe') : null,
        h('button.btn-link.btn-peligro', { type: 'button', onclick: async () => {
          if (!(await confirmar({ titulo: 'Quitar de la lista', si: 'Quitar', peligro: true, texto: 'Se saca de la lista de Metria. El informe sigue guardado en LUMEN y lo podés volver a sumar con el QR.' }))) return;
          try { await quitarEstudio(pac, x.id); toast('Quitado de la lista', 'ok'); } catch (e) { console.error(e); toast('No se pudo quitar. Revisá la conexión.', 'error'); }
        } }, 'Quitar')) : null);
  }
}

/** Lo que trajo el botón «Sumar a METRIA» de LUMEN, una sola vez. Devuelve el enlace o null. */
export function traidoDeLumen() {
  try { const x = sessionStorage.getItem('metria-lumen'); sessionStorage.removeItem('metria-lumen'); return x ? enlaceLumen(...x.match(/^i=(.+)&k=(.+)$/).slice(1)) : null; } catch { return null; }
}
export function sumar(pac, rol, lumen, enlace = null) {
  let lector = null, m = null;
  const cuerpo = h('div.endo-sumar');
  const pedir = (error) => {
    const zona = h('div');
    const texto = h('input', { type: 'text', inputmode: 'url', id: 'lumen-enlace', autocomplete: 'off', autocapitalize: 'none', placeholder: 'https://…', oninput: () => { seguir.disabled = !texto.value.trim(); } });
    const seguir = h('button.btn.btn--suave', { type: 'button', disabled: true, onclick: () => leido(texto.value) }, 'Usar este enlace');
    cuerpo.replaceChildren(...[
      error ? aviso('peligro', error) : null,
      h('p', rol === 'paciente' ? 'Buscá el papel con el QR que te dieron después del estudio.' : 'Usá el QR que LUMEN muestra en «Entrega al paciente».'),
      h('div.endo-leer',
        puedeEscanear() ? h('button.btn.btn--primario', { type: 'button', onclick: () => { lector?.detener(); lector = lectorQR(leido); zona.replaceChildren(lector.el); } }, icono('qr', { tam: 16 }), 'Escanear con la cámara') : null,
        h('label.btn.btn--suave.subir-firma', icono('imagen', { tam: 16 }), 'Usar una foto del QR', h('input', { type: 'file', accept: 'image/*', onchange: async (e) => {
          const f = e.target.files[0]; if (!f) return;
          try { const t = await leerQRImagen(f); if (t) leido(t); else toast('No se encontró un QR en la foto. Probá más cerca y con luz.', 'error'); } catch { toast('No se pudo leer la foto', 'error'); }
          e.target.value = '';
        } }))), zona,
      h('div.campo', h('label', { for: 'lumen-enlace' }, 'O pegá el enlace'), texto, seguir)].filter(Boolean));
  };
  const leido = async (txt) => {
    lector?.detener();
    const e = leerEnlace(txt);
    if (!e) { pedir('Ese código no es de un informe de LUMEN. Ojo: el QR del ticket del turno es otro.'); return; }
    if (lumen?.[e.id]) { pedir('Ese estudio ya está en la lista.'); return; }
    cuerpo.replaceChildren(cargando('Consultando en LUMEN…'));
    let c;
    try { c = await cabezal(e.id); } catch (er) { console.warn(er); pedir('No hay conexión con LUMEN. Probá de nuevo en un momento.'); return; }
    if (!c) { pedir('Ese QR ya no está activo en LUMEN. Pedí uno nuevo en la Unidad de Endoscopia.'); return; }
    if (await esDeOtraPersona(c.cifrado, e, pac).catch(() => false)) {
      pedir(rol === 'paciente' ? 'Ese informe es de otro DNI: no se puede sumar a tu lista. Si es tuyo, revisá tu DNI en «Mis datos».' : 'Ese informe es de otro DNI: no es de este paciente. Si lo es, hay que revisar el DNI en METRIA y en LUMEN.');
      return;
    }
    revisar(e, c);
  };
  const revisar = (e, c) => {
    const hoy = aISO(backend().ahora());
    const tipo = h('select', { id: 'lumen-tipo' }, ...Object.entries(TIPOS_LUMEN).map(([k, n]) => h('option', { value: k, selected: k === c.tipo }, n)));
    const dia = h('input', { type: 'date', id: 'lumen-fecha', max: hoy, value: c.fecha || (c.dia ? aISO(c.dia) : ''), oninput: () => ver() });
    const btn = h('button.btn.btn--primario', { type: 'button', onclick: async () => {
      btn.disabled = true;
      try { await sumarEstudio(pac, e, { tipo: tipo.value, fecha: dia.value, vence: c.vence, control: c.control, muestras: c.muestras, urgente: c.urgente, cifrado: c.cifrado }, rol); m.cerrar(); toast('Estudio sumado a la lista', 'ok'); }
      catch (er) { console.error(er); toast('No se pudo guardar. Revisá la conexión.', 'error'); btn.disabled = false; }
    } }, 'Sumar a la lista');
    const falta = h('p.ayuda');
    const ver = () => { const ok = /^\d{4}-\d\d-\d\d$/.test(dia.value) && dia.value <= hoy; btn.disabled = !ok; falta.textContent = ok ? '' : 'Elegí la fecha del estudio (no puede ser futura).'; };
    ver();
    cuerpo.replaceChildren(h('p', h('strong', 'Encontramos el informe. '), 'Revisá que esté bien:'),
      h('div.campo', h('label', { for: 'lumen-tipo' }, 'Estudio'), tipo), h('div.campo', h('label', { for: 'lumen-fecha' }, 'Fecha en que se hizo'), dia),
      c.control ? h('p', h('strong', 'Próximo control: '), textoControl(c)) : h('p.ayuda', SIN_PLAZO[rol === 'paciente' ? 'paciente' : 'medico']), falta, btn);
  };
  pedir();
  m = modal({ titulo: 'Sumar una endoscopía', cuerpo, alCerrar: () => lector?.detener() });
  if (enlace) leido(enlace);
}
