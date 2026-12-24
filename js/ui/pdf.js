/* ============================================================
   PDF hecho en el teléfono o la computadora, sin servidor ni librerías.
   Hoja A4, letra Helvetica (la traen todos los lectores), texto que se
   puede seleccionar y buscar. Nada sale del equipo.
   ============================================================ */

const W = 595.28, H = 841.89, M = 42;
const lista = (s) => s.split(',').map(Number);
// Ancho de cada letra, de la 32 a la 255 (Windows-1252), en milésimas del cuerpo
const ANCHOS = {
  F1: lista('278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,376,744,402,222,556,333,1000,556,556,333,1000,667,333,1000,1000,611,1000,1000,222,222,333,333,350,556,1000,333,1000,500,333,944,1000,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,0,737,333,400,549,333,333,333,576,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500'),
  F2: lista('278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,376,744,402,278,556,500,1000,556,556,333,1000,667,333,1000,1000,611,1000,1000,278,278,500,500,350,556,1000,333,1000,556,333,944,1000,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,0,737,333,400,549,333,333,333,576,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,549,611,611,611,611,611,556,611,556'),
};
const ALTAS = { '€': 128, '‚': 130, '„': 132, '…': 133, 'Š': 138, 'Œ': 140, 'Ž': 142, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153, 'š': 154, 'œ': 156, 'ž': 158, 'Ÿ': 159 };
const CAMBIOS = { '→': 'a', '≠': 'distinto de', '−': '-', '⁹': '9', '₂': '2', 'μ': 'µ', '✓': 'Sí', '\t': ' ', '\u202f': ' ', '\u2009': ' ' };
/** Texto → códigos de letra. Lo que la hoja no puede dibujar se avisa ([emoji] o «?»), para que se note que había algo. */
const claro = (s) => String(s ?? '').normalize('NFC').replace(/≥\s*/g, 'al menos ').replace(/≤\s*/g, 'hasta ').replace(/\p{Extended_Pictographic}[\u{1F3FB}-\u{1F3FF}\uFE0F]*(\u200D\p{Extended_Pictographic}\uFE0F?)*/gu, (e) => (/[©®™]/.test(e) ? e : '[emoji]'));
function codigos(s) {
  const out = [];
  for (const c of claro(s)) {
    if (CAMBIOS[c] !== undefined) { for (const x of CAMBIOS[c]) out.push(x.codePointAt(0)); continue; }
    const n = c.codePointAt(0);
    if (n === 0xfe0f || n === 0x200d || (n < 32 && n !== 10)) continue;
    out.push(n === 10 ? 32 : n < 127 || (n >= 160 && n < 256) ? n : ALTAS[c] || 63);
  }
  return out;
}
const ancho = (s, f, t) => codigos(s).reduce((a, n) => a + (ANCHOS[f][n - 32] || 0), 0) * t / 1000;
const cadena = (s) => `(${codigos(s).map((n) => (n === 40 || n === 41 || n === 92 ? `\\${String.fromCharCode(n)}` : n > 126 ? `\\${n.toString(8)}` : String.fromCharCode(n))).join('')})`;
const rgb = (c) => [1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
const n2 = (v) => +v.toFixed(2);

/** Corta en renglones por palabra; una palabra más larga que el renglón se parte. Respeta los saltos de línea. */
export function renglones(texto, f, t, max) {
  const out = [];
  for (const parrafo of claro(texto).split('\n')) {
    let r = '';
    for (let p of parrafo.split(' ')) {
      if (r && ancho(`${r} ${p}`, f, t) <= max) { r += ` ${p}`; continue; }
      if (r) out.push(r);
      while (ancho(p, f, t) > max) { let k = [...p].length; while (k > 1 && ancho([...p].slice(0, k).join(''), f, t) > max) k--; out.push([...p].slice(0, k).join('')); p = [...p].slice(k).join(''); }
      r = p;
    }
    out.push(r);
  }
  return out;
}

export class PDF {
  /** cabecera(pdf, n) dibuja lo de arriba de cada hoja y devuelve dónde empieza el texto. */
  constructor({ titulo, cabecera, pie, logo = null }) {
    Object.assign(this, { titulo, cabecera, pie, logo, hojas: [], x: M, w: W - 2 * M, fin: H - 58 });
    this.hojaNueva();
  }
  hojaNueva() { this.hojas.push([]); this.y = this.cabecera(this, this.hojas.length); }
  /** Si no entran `alto` puntos, pasa a la hoja siguiente. */
  lugar(alto) { if (this.y + alto > this.fin) { this.hojaNueva(); return true; } return false; }
  op(s) { this.hojas.at(-1).push(s); }
  caja(x, y, w, h, { fondo, borde, radio = 0, grosor = 0.8 } = {}) {
    const k = radio * 0.5523, Y = H - y, p = n2;
    const d = radio ? `${p(x + radio)} ${p(Y)} m ${p(x + w - radio)} ${p(Y)} l ${p(x + w - radio + k)} ${p(Y)} ${p(x + w)} ${p(Y - radio + k)} ${p(x + w)} ${p(Y - radio)} c ${p(x + w)} ${p(Y - h + radio)} l ${p(x + w)} ${p(Y - h + radio - k)} ${p(x + w - radio + k)} ${p(Y - h)} ${p(x + w - radio)} ${p(Y - h)} c ${p(x + radio)} ${p(Y - h)} l ${p(x + radio - k)} ${p(Y - h)} ${p(x)} ${p(Y - h + radio - k)} ${p(x)} ${p(Y - h + radio)} c ${p(x)} ${p(Y - radio)} l ${p(x)} ${p(Y - radio + k)} ${p(x + radio - k)} ${p(Y)} ${p(x + radio)} ${p(Y)} c h` : `${p(x)} ${p(Y - h)} ${p(w)} ${p(h)} re`;
    this.op(`q ${fondo ? `${rgb(fondo)} rg ` : ''}${borde ? `${rgb(borde)} RG ${grosor} w ` : ''}${d} ${fondo && borde ? 'B' : fondo ? 'f' : 'S'} Q`);
  }
  /** Una línea de texto; y = base de la letra. */
  escribir(s, x, y, { t = 9.5, negrita = false, color = '#1e293b', derecha = false, espacio = 0 } = {}) {
    const f = negrita ? 'F2' : 'F1';
    const X = derecha ? x - ancho(s, f, t) - espacio * codigos(s).length : x;
    this.op(`BT ${rgb(color)} rg /${f} ${t} Tf ${espacio} Tc ${n2(X)} ${n2(H - y)} Td ${cadena(s)} Tj ET`);
  }
  imagen(x, y, w, h) { if (this.logo) this.op(`q ${n2(w)} 0 0 ${n2(h)} ${n2(x)} ${n2(H - y - h)} cm /L Do Q`); }

  altoFila([k, v, fuerte], izq = 160) { return Math.max(renglones(k, 'F1', 9, izq - 14).length, renglones(v || '—', fuerte ? 'F2' : 'F1', 9.5, this.w - izq).length) * 13.2 + 8; }
  /** `despues`: alto de lo que sigue, para que un título nunca quede solo al pie de la hoja. */
  titular(texto, despues = 30, color = '#be185d') {
    this.lugar(34 + Math.min(despues, 340));
    this.y += 10;
    this.caja(this.x, this.y, 3.5, 15, { fondo: color, radio: 1.7 });
    this.escribir(texto, this.x + 11, this.y + 12, { t: 12.5, negrita: true, color: '#0f172a' });
    this.y += 24;
  }
  parrafo(texto, { t = 9.5, negrita = false, color = '#334155', x = this.x, w = this.w, sep = 5 } = {}) {
    for (const r of renglones(texto, negrita ? 'F2' : 'F1', t, w)) { this.lugar(t * 1.4); this.escribir(r, x, this.y + t, { t, negrita, color }); this.y += t * 1.4; }
    this.y += sep;
  }
  /** Dato a la izquierda y valor a la derecha, con una línea fina entre filas. */
  filas(pares, { izq = 160 } = {}) {
    for (const [k, v, fuerte] of pares) {
      const a = renglones(k, 'F1', 9, izq - 14), b = renglones(v || '—', fuerte ? 'F2' : 'F1', 9.5, this.w - izq);
      let i = 0; const total = Math.max(a.length, b.length);
      if (total <= 25) this.lugar(total * 13.2 + 8);
      this.y += 3;
      for (; i < total; i++) {
        this.lugar(13.2);
        if (a[i]) this.escribir(a[i], this.x, this.y + 9.5, { t: 9, color: '#64748b' });
        if (b[i]) this.escribir(b[i], this.x + izq, this.y + 9.5, { t: 9.5, negrita: !!fuerte, color: '#1e293b' });
        this.y += 13.2;
      }
      this.y += 2; this.caja(this.x, this.y, this.w, 0.6, { fondo: '#e2e8f0' }); this.y += 1;
    }
    this.y += 6;
  }
  /** Recuadro que nunca se corta entre dos hojas (textos cortos). */
  recuadro(titulo, textos, { fondo = '#fdf2f8', borde = '#f9a8d4', color = '#9d174d' } = {}) {
    const ls = textos.flatMap((x) => [...renglones(x, 'F1', 9.5, this.w - 28), null]), alto = 34 + ls.reduce((a, l) => a + (l === null ? 4 : 13.5), 0);
    this.lugar(alto + 8); this.y += 6;
    this.caja(this.x, this.y, this.w, alto, { fondo, borde, radio: 9 });
    this.escribir(titulo, this.x + 14, this.y + 19, { t: 10.5, negrita: true, color });
    let y = this.y + 25;
    for (const l of ls) { if (l === null) { y += 4; continue; } this.escribir(l, this.x + 14, y + 10, { t: 9.5, color: '#334155' }); y += 13.5; }
    this.y += alto + 8;
  }

  /** Cierra el documento y devuelve el archivo. */
  archivo() {
    const total = this.hojas.length, enc = new TextEncoder(), partes = [], lugares = [];
    this.hojas.forEach((ops, i) => { const guardado = this.hojas; this.hojas = [ops]; this.pie(this, i + 1, total); this.hojas = guardado; });
    let pos = 0;
    const poner = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; partes.push(b); pos += b.length; };
    const objeto = (n, dic, flujo) => { lugares[n] = pos; poner(`${n} 0 obj\n`); if (flujo) { const b = typeof flujo === 'string' ? enc.encode(flujo) : flujo; poner(`<< ${dic} /Length ${b.length} >>\nstream\n`); poner(b); poner('\nendstream'); } else poner(`<< ${dic} >>`); poner('\nendobj\n'); };
    poner('%PDF-1.4\n%');
    poner(new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 10]));
    const P = (i) => 7 + i * 2;
    objeto(1, '/Type /Catalog /Pages 2 0 R /Lang (es-AR) /ViewerPreferences << /DisplayDocTitle true >>');
    objeto(2, `/Type /Pages /Count ${total} /Kids [${this.hojas.map((_, i) => `${P(i)} 0 R`).join(' ')}]`);
    objeto(3, '/Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding');
    objeto(4, '/Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding');
    objeto(5, `/Title ${cadena(this.titulo)} /Producer (Metria)`);
    if (this.logo) objeto(6, `/Type /XObject /Subtype /Image /Width ${this.logo.w} /Height ${this.logo.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, this.logo.datos);
    else objeto(6, '/Vacio true');
    this.hojas.forEach((ops, i) => {
      objeto(P(i), `/Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${this.logo ? ' /XObject << /L 6 0 R >>' : ''} >> /Contents ${P(i) + 1} 0 R`);
      objeto(P(i) + 1, '', ops.join('\n'));
    });
    const tabla = pos, n = lugares.length;
    poner(`xref\n0 ${n}\n0000000000 65535 f \n${lugares.slice(1).map((l) => `${String(l).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${n} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${tabla}\n%%EOF\n`);
    return new Blob(partes, { type: 'application/pdf' });
  }
}
export const HOJA = { W, H, M };

/** Un dibujo de la app como JPG sobre blanco, para el encabezado. null si no se pudo cargar: el PDF sale igual, sin logo. */
export async function logoJPG(url, lado = 180) {
  try {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = lado;
    const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, lado, lado); g.drawImage(img, 0, 0, lado, lado);
    return { w: lado, h: lado, datos: Uint8Array.from(atob(c.toDataURL('image/jpeg', 0.9).split(',')[1]), (x) => x.charCodeAt(0)) };
  } catch (e) { console.warn('Logo', e); return null; }
}
