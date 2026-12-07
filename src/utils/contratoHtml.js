// Contrato PROFECO de eventos sociales (registro 6431-2024) en HTML para imprimir o guardar como
// PDF. Se dibuja con el MISMO formato del Word original (src/data/contratoPlantilla.js, generado de
// ese Word): hoja carta, márgenes de 2.5 cm arriba/abajo y 3 cm a los lados, Arial 12, texto
// justificado, mismas sangrías, numeración, tablas y número de página. Solo se llenan los espacios
// (los guiones bajos) que corresponden; los que se firman en persona se quedan en blanco:
// persona moral o física, nacionalidad, domicilio del consumidor, casillas sí/no y firmas.
import { escaparHtml as e } from '../pages/eventos/calculos';
import { PLANTILLA_CONTRATO } from '../data/contratoPlantilla';

const LINEA = 13.8;   // interlineado sencillo de Arial 12 en Word (pt)
// Logo del anexo como en el Word: tamaño y posición (pt) y el recorte de la imagen (fracción por lado).
const LOGO = { ancho: 146.1, alto: 78.55, x: -18, y: 12, separacion: 9, recorte: { l: 0.13104, r: 0.14298, t: 0.33381, b: 0.30713 } };

const mayus = (s) => String(s || '').toLocaleUpperCase('es-MX');
const capital = (s) => (s ? s.charAt(0).toLocaleUpperCase('es-MX') + s.slice(1) : '');
const cifra = (n) => (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// "siete mil pesos 00/100 M.N." -> "SIETE MIL PESOS" (el "00/100 M.N." ya viene en el contrato)
const letraSinCentavos = (letra) => mayus(String(letra || '').replace(/\s*\d{2}\/100 M\.N\.$/, ''));
const centavosDe = (letra) => (/(\d{2})\/100 M\.N\.$/.exec(String(letra || '')) || [])[1] || '00';

// Lo que va en cada espacio en blanco, por párrafo de la plantilla (en orden de aparición).
// undefined = se queda en blanco. "texto" = reemplaza todo el texto de esa celda.
const llenado = (d) => {
  const f = d.fechaFirma || {};
  const dia = f.diaDosDigitos || '';
  const mes = capital(f.mes || '');
  const anio = f.anio || '';
  const vigencia = d.vigencia ? d.vigencia.split('/') : [];
  return {
    blancos: {
      0: [d.numero],
      2: [mayus(d.consumidor)],
      32: [d.personas || undefined, dia, mes, d.horas, d.inicio, d.termino],
      38: [cifra(d.anticipo?.cifra?.replace(/[$,]/g, '')), letraSinCentavos(d.anticipo?.letra), String(d.porcentajeAnticipo ?? '')],
      40: [cifra(d.resta?.cifra?.replace(/[$,]/g, '')), letraSinCentavos(d.resta?.letra), String(d.porcentajeResta ?? '')],
      126: [dia, mes],
      166: [dia, mes],
      168: vigencia.length === 3 ? [vigencia[0], vigencia[1]] : [],
      210: [String(d.diasVigencia ?? '')],
      214: [dia, mes],
    },
    // Centavos de las cantidades con letra.
    centavos: { 38: centavosDe(d.anticipo?.letra), 40: centavosDe(d.resta?.letra) },
    // El año impreso en el contrato es el del evento.
    anio: anio ? [32, 126, 166, 168, 214] : [],
    anioValor: anio,
    // Anexo: primera columna (se agrega al texto) y valor de la segunda, según el renglón.
    etiquetas: {
      'Paquete:': (t) => `${t.trimEnd()} ${d.paquete || ''}`,
      'Otros:': (t) => (d.otrosDetalle ? `${t} ${d.otrosDetalle}` : t),
    },
    valores: [
      ['Paquete:', `$${cifra(d.precioPorPersona)} M.N. por persona.`],
      ['Número de personas', `${d.personasAnexo ?? ''} personas`],
      ['Otros:', `$ ${cifra(d.otros)} M.N.`],
      ['Subtotal', `$ ${cifra(d.subtotal)} M.N.`],
      ['I.V.A.', `$ ${cifra(d.iva)} M.N.`],
      ['Precio total', `$ ${cifra(d.total)} M.N.`],
      ['Anticipo', `$ ${cifra(d.pagado)} M.N.`],
      ['Resta', `$ ${cifra(d.restaMonto)} M.N.`],
      ['Costo por persona (invitado)', `$ ${cifra(d.costoInvitadoExtra)} M.N.`],
      ['Costo de ampliación de duración', `$ ${cifra(d.costoHoraAdicional)} M.N.`],
      ['Menú incluye:', d.menu || ''],
      ['Bienes:', d.bienes || ''],
      ['Servicios:', d.servicios || ''],
    ],
  };
};

const textoDe = (p) => (p.r || []).map(r => r[0]).join('');

// Cambia el n-ésimo grupo de guiones bajos por su valor (los que no tienen valor se quedan).
const llenarBlancos = (runs, valores) => {
  let n = 0;
  return runs.map(([t, f, sz]) => [t.replace(/_+/g, (m) => {
    const v = valores[n++];
    return v === undefined || v === null || v === '' ? m : String(v);
  }), f, sz]);
};

const htmlRuns = (runs) => runs.map(([t, f = '', sz]) => {
  let s = e(t).replace(/\n/g, '<br>');
  if (!s) return '';
  const estilo = sz ? ` style="font-size:${sz}pt"` : '';
  if (f.includes('b')) s = `<b>${s}</b>`;
  if (f.includes('u')) s = `<u>${s}</u>`;
  return estilo ? `<span${estilo}>${s}</span>` : s;
}).join('');

const estiloParrafo = (p) => {
  const css = [`line-height:${(LINEA * (p.lh || 1)).toFixed(2)}pt`];
  if (p.jc !== 'l') css.push(`text-align:${{ j: 'justify', c: 'center', r: 'right' }[p.jc]}`);
  const [izq = 0, primera = 0] = p.ind || [];
  if (izq) css.push(`padding-left:${izq}pt`);
  if (primera) css.push(`text-indent:${primera}pt`);
  if (p.sb) css.push(`margin-top:${p.sb}pt`);
  if (p.sa) css.push(`margin-bottom:${p.sa}pt`);
  return css.join(';');
};

const htmlParrafo = (p, runs, logo) => {
  const [, primera = 0] = p.ind || [];
  // Numeración automática de Word: la letra queda en la sangría francesa y el texto en la sangría.
  const etiqueta = p.num ? `<span class="num" style="width:${-primera}pt">${e(p.num)}</span>` : '';
  const img = p.logo && logo
    ? (() => {
      const { l, r, t, b } = LOGO.recorte;
      const w = LOGO.ancho / (1 - l - r);
      const h = LOGO.alto / (1 - t - b);
      return `<span class="logo" style="width:${LOGO.ancho}pt;height:${LOGO.alto}pt;margin:${LOGO.y}pt ${LOGO.separacion}pt 0 ${LOGO.x}pt"><img src="${e(logo)}" alt="" style="width:${w.toFixed(2)}pt;height:${h.toFixed(2)}pt;margin:${(-t * h).toFixed(2)}pt 0 0 ${(-l * w).toFixed(2)}pt"></span>`;
    })()
    : '';
  const contenido = htmlRuns(runs);
  return `<p style="${estiloParrafo(p)}">${img}${etiqueta}${contenido || '&#8203;'}</p>`;
};

export const htmlContrato = (d, logo) => {
  const ll = llenado(d);
  const parrafo = (p, valorCelda) => {
    let runs = (p.r || []).map(r => [...r]);
    if (valorCelda !== undefined) runs = [[valorCelda, (runs[0] || [])[1] || '']];
    if (ll.blancos[p.id]) runs = llenarBlancos(runs, ll.blancos[p.id]);
    if (ll.centavos[p.id]) runs = runs.map(([t, f, sz]) => [t.replace(/00\/100 M\.N\./g, `${ll.centavos[p.id]}/100 M.N.`), f, sz]);
    if (ll.anio.includes(p.id)) runs = runs.map(([t, f, sz]) => [t.replace(/2026/g, ll.anioValor), f, sz]);
    return htmlParrafo(p, runs, logo);
  };

  const tabla = (t) => {
    const ancho = t.cols.reduce((s, c) => s + c, 0);
    const filas = t.filas.map((fila, nf) => {
      const etiqueta = textoDe((fila[0] || [])[0] || {}).trim();
      const valor = (ll.valores.find(([k]) => etiqueta === k || etiqueta.startsWith(k + ' ') || (k.length > 12 && etiqueta.startsWith(k))) || [])[1];
      const celdas = fila.map((ps, i) => {
        const contenido = ps.map((p, j) => {
          const texto = textoDe(p);
          if (i === 0 && j === 0 && ll.etiquetas[texto.trim()]) return parrafo(p, ll.etiquetas[texto.trim()](texto));
          if (i === 1 && j === 0 && valor !== undefined) return parrafo(p, valor);
          return parrafo(p);
        }).join('');
        return `<td style="width:${t.cols[i]}pt">${contenido}</td>`;
      }).join('');
      const alto = (t.altos || [])[nf];
      return `<tr${alto ? ` style="height:${alto}pt"` : ''}>${celdas}</tr>`;
    }).join('');
    return `<table style="width:${ancho}pt;margin-left:${t.ind || 0}pt">${filas}</table>`;
  };

  const cuerpo = PLANTILLA_CONTRATO.map(b => {
    if (b.salto) return '<div class="salto"></div>';
    if (b.tabla) return tabla(b);
    if (b.columnas) {
      // Sección a dos columnas del Word (firmas): mitad de los párrafos en cada columna.
      const mitad = Math.ceil(b.bloques.length / 2);
      const col = (ps) => `<div style="width:${b.ancho}pt">${ps.map(p => parrafo(p)).join('')}</div>`;
      return `<div class="columnas" style="gap:${b.separacion}pt">${col(b.bloques.slice(0, mitad))}${col(b.bloques.slice(mitad))}</div>`;
    }
    return parrafo(b);
  }).join('\n');

  // El título es el nombre que propone el navegador al "Guardar como PDF" (sin caracteres que
  // Windows no acepta en un nombre de archivo).
  const cliente = String(d.consumidor || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  const titulo = `CONTRATO DE PRESTACIÓN DE SERVICIOS DE EVENTOS SOCIALES${cliente ? ` ${cliente}` : ''}`;

  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>${e(titulo)}</title>
<style>
  @page {
    size: letter;
    /* Márgenes del Word: 70.85pt arriba/abajo y 85.05pt a los lados. A la izquierda la página deja
       60pt y la hoja agrega 25.05pt, para que el logo del anexo pueda entrar al margen como en el original
       (el navegador recorta lo que sale del área de la página). */
    margin: 70.85pt 85.05pt 70.85pt 60pt;
    @bottom-right { content: counter(page); font-family: Cambria, 'Times New Roman', serif; font-size: 12pt; vertical-align: top; padding-top: 8pt; }
  }
  html { background: #e5e7eb; }
  body { margin: 0; color: #000; font-family: Arial, Helvetica, sans-serif; font-size: 12pt; }
  .barra { position: sticky; top: 0; z-index: 2; background: #0e2a3a; color: #fff; padding: 10px 16px; display: flex; gap: 12px; align-items: center; font: 14px Arial, sans-serif; }
  .barra button { white-space: nowrap; flex-shrink: 0; font-size: 15px; padding: 9px 16px; border: 0; border-radius: 8px; cursor: pointer; font-weight: bold; background: #22c55e; color: #fff; }
  .barra button.editar { background: #f59e0b; }
  .barra button.editar.activo { background: #0284c7; }
  .hoja[contenteditable="true"] { outline: 3px dashed #f59e0b; outline-offset: 6px; cursor: text; }
  .hoja { width: 612pt; box-sizing: border-box; padding: 70.85pt 85.05pt; margin: 18px auto; background: #fff; box-shadow: 0 2px 12px rgba(0,0,0,.18); }
  p { margin: 0; white-space: pre-wrap; orphans: 2; widows: 2; }
  .num { display: inline-block; text-indent: 0; }
  .logo { float: left; overflow: hidden; text-indent: 0; }
  .logo img { display: block; max-width: none; }
  table { border-collapse: collapse; table-layout: fixed; }
  td { box-sizing: border-box; border: 0.5pt solid #000; padding: 0 5.4pt; vertical-align: top; }
  tr { break-inside: avoid; }
  .salto { break-before: page; }
  .columnas { display: flex; break-inside: avoid; }
  @media print {
    html { background: none; }
    .barra { display: none; }
    .hoja[contenteditable="true"] { outline: none; }
    .hoja { width: auto; padding: 0 0 0 25.05pt; margin: 0; box-shadow: none; }
  }
</style></head>
<body>
<div class="barra">
  <button class="editar" id="editar" onclick="alternarEdicion()">✏️ Editar</button>
  <button onclick="window.print()">🖨️ Imprimir / Guardar como PDF</button>
  <span id="ayuda">Tamaño <b>Carta</b>, márgenes <b>Predeterminados</b> y sin "Encabezados y pies de página".</span>
</div>
<script>
  // Editar: el contrato se puede corregir a mano antes de imprimirlo (los cambios no se guardan
  // en el sistema; solo quedan en esta ventana y en el PDF que se imprima).
  function alternarEdicion() {
    var hoja = document.querySelector('.hoja');
    var boton = document.getElementById('editar');
    var ayuda = document.getElementById('ayuda');
    var editando = hoja.getAttribute('contenteditable') !== 'true';
    hoja.setAttribute('contenteditable', editando ? 'true' : 'false');
    boton.textContent = editando ? '✅ Terminar edición' : '✏️ Editar';
    boton.classList.toggle('activo', editando);
    ayuda.innerHTML = editando
      ? 'Haz clic en cualquier parte del contrato y escribe. Los cambios <b>no se guardan</b> en el sistema: imprime o guarda el PDF antes de cerrar esta ventana.'
      : 'Tamaño <b>Carta</b>, márgenes <b>Predeterminados</b> y sin "Encabezados y pies de página".';
    if (editando) hoja.focus();
  }
</script>
<div class="hoja">
${cuerpo}
</div>
</body></html>`;
};
