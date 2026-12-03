// Convierte las guías de docs/guias/*.md a PDF (con sus capturas) usando Google Chrome.
//
// Uso:  npm run guias-pdf
//
// Necesita Google Chrome instalado. Si está en otra ruta: CHROME="C:/ruta/chrome.exe" npm run guias-pdf
// Entiende el Markdown que usan las guías: títulos, párrafos, listas, tablas, citas (>),
// imágenes en su propio renglón, **negritas** y `código`.
import { readdirSync, readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const CARPETA = resolve('docs/guias');
const CHROME = process.env.CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find(existsSync);
if (!CHROME) {
  console.error('No encontré Google Chrome. Indica la ruta con la variable CHROME.');
  process.exit(1);
}
const VERSION = JSON.parse(readFileSync('package.json', 'utf8')).version;
const LOGO = pathToFileURL(resolve('public/img/logo en png.png')).href;

const escapar = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const enLinea = (s) => escapar(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

const ITEM = /^(\s*)([-*]|\d+\.)\s+(.*)$/;

// Lista (con sublistas por sangría) a partir de los renglones de la lista.
const lista = (renglones) => {
  const raiz = { hijos: [], sangria: -1 };
  const pila = [raiz];
  for (const r of renglones) {
    const m = ITEM.exec(r);
    if (!m) { // continuación del renglón anterior
      const ultimo = pila[pila.length - 1].hijos.at(-1);
      if (ultimo) ultimo.texto += ' ' + r.trim();
      continue;
    }
    const sangria = m[1].length;
    while (pila.length > 1 && sangria <= pila[pila.length - 1].sangria) pila.pop();
    const padre = pila[pila.length - 1];
    const item = { texto: m[3], ordenada: /\d/.test(m[2]), hijos: [], sangria };
    const ultimo = padre.hijos.at(-1);
    if (ultimo && sangria > ultimo.sangria) {
      ultimo.hijos.push(item);
      pila.push({ hijos: ultimo.hijos, sangria: ultimo.sangria });
    } else {
      padre.hijos.push(item);
    }
  }
  const html = (items) => {
    if (!items.length) return '';
    const tag = items[0].ordenada ? 'ol' : 'ul';
    return `<${tag}>${items.map(i => `<li>${enLinea(i.texto)}${html(i.hijos)}</li>`).join('')}</${tag}>`;
  };
  return html(raiz.hijos);
};

const tabla = (renglones) => {
  const celdas = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map(c => enLinea(c.trim()));
  const [enc, , ...filas] = renglones;
  return `<table><thead><tr>${celdas(enc).map(c => `<th>${c}</th>`).join('')}</tr></thead>`
    + `<tbody>${filas.map(f => `<tr>${celdas(f).map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
};

const markdownAHtml = (md) => {
  const renglones = md.replace(/\r\n/g, '\n').split('\n');
  const partes = [];
  let i = 0;
  while (i < renglones.length) {
    const r = renglones[i];
    if (!r.trim()) { i++; continue; }
    let m;
    if ((m = /^(#{1,3})\s+(.*)$/.exec(r))) { partes.push(`<h${m[1].length}>${enLinea(m[2])}</h${m[1].length}>`); i++; continue; }
    if (/^---+$/.test(r.trim())) { partes.push('<hr>'); i++; continue; }
    if ((m = /^!\[(.*)\]\((.*)\)$/.exec(r.trim()))) {
      partes.push(`<figure><img src="${m[2]}" alt="${escapar(m[1])}"><figcaption>${escapar(m[1])}</figcaption></figure>`);
      i++; continue;
    }
    if (r.startsWith('>')) {
      const bloque = [];
      while (i < renglones.length && renglones[i].startsWith('>')) bloque.push(renglones[i++].replace(/^>\s?/, ''));
      partes.push(`<blockquote>${enLinea(bloque.join(' '))}</blockquote>`);
      continue;
    }
    if (r.trim().startsWith('|')) {
      const bloque = [];
      while (i < renglones.length && renglones[i].trim().startsWith('|')) bloque.push(renglones[i++]);
      partes.push(tabla(bloque));
      continue;
    }
    if (ITEM.test(r)) {
      const bloque = [];
      while (i < renglones.length && renglones[i].trim() && (ITEM.test(renglones[i]) || /^\s+\S/.test(renglones[i]))) bloque.push(renglones[i++]);
      partes.push(lista(bloque));
      continue;
    }
    const parrafo = [];
    while (i < renglones.length && renglones[i].trim() && !/^(#|>|\||!\[|---)/.test(renglones[i].trim()) && !ITEM.test(renglones[i])) parrafo.push(renglones[i++].trim());
    partes.push(`<p>${enLinea(parrafo.join(' '))}</p>`);
  }
  return partes.join('\n');
};

const ESTILOS = `
@page { size: Letter; margin: 16mm 15mm 16mm 15mm; }
* { box-sizing: border-box; }
body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 10.5pt; line-height: 1.45; color: #1f2937; margin: 0; }
.portada { display: flex; align-items: center; gap: 18px; padding: 16px 20px; margin-bottom: 18px;
  background: linear-gradient(90deg, #0b2533, #12384a); border-radius: 10px; }
.portada img { width: 120px; }
.portada h1 { color: #fff; }
.portada .version { color: #cbd5e1; font-size: 9pt; margin-top: 6px; }
h1 { font-size: 21pt; color: #0891b2; margin: 0; line-height: 1.15; }
h2 { font-size: 15pt; color: #0e7490; border-bottom: 2px solid #f97316; padding-bottom: 3px; margin: 22px 0 10px; break-after: avoid; }
h3 { font-size: 12pt; color: #c2410c; margin: 16px 0 6px; break-after: avoid; }
p { margin: 6px 0; }
ul, ol { margin: 6px 0 6px 0; padding-left: 22px; }
li { margin: 2px 0; }
code { font-family: Consolas, monospace; background: #f1f5f9; padding: 0 4px; border-radius: 3px; font-size: 9.5pt; }
hr { display: none; }
blockquote { margin: 10px 0; padding: 8px 12px; background: #fff7ed; border-left: 4px solid #f97316; border-radius: 4px; break-inside: avoid; }
figure { margin: 10px 0 14px; text-align: center; break-inside: avoid; }
figure img { width: 84%; border: 1px solid #cbd5e1; border-radius: 6px; box-shadow: 0 2px 6px rgba(0,0,0,.12); }
figcaption { font-size: 8.5pt; color: #6b7280; margin-top: 3px; }
table { width: 100%; border-collapse: collapse; margin: 8px 0 12px; font-size: 9.5pt; break-inside: avoid; }
th { background: #0e7490; color: #fff; text-align: left; padding: 5px 7px; }
td { border-bottom: 1px solid #e2e8f0; padding: 5px 7px; vertical-align: top; }
tr:nth-child(even) td { background: #f8fafc; }
`;

const guias = readdirSync(CARPETA).filter(f => f.endsWith('.md'));
for (const archivo of guias) {
  const md = readFileSync(join(CARPETA, archivo), 'utf8');
  // El título (# ...) y su párrafo de presentación van en la portada.
  const [, titulo, resto] = /^#\s+(.*)\n([\s\S]*)$/.exec(md.replace(/\r\n/g, '\n'));
  const fecha = new Date().toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${escapar(titulo)}</title>
<style>${ESTILOS}</style></head><body>
<div class="portada"><img src="${LOGO}" alt="Sky Zone"><div><h1>${enLinea(titulo)}</h1>
<div class="version">Versión ${VERSION} · ${fecha}</div></div></div>
${markdownAHtml(resto)}
</body></html>`;
  const htmlRuta = join(CARPETA, archivo.replace(/\.md$/, '.tmp.html'));
  const pdfRuta = join(CARPETA, archivo.replace(/\.md$/, '.pdf'));
  writeFileSync(htmlRuta, html);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--allow-file-access-from-files',
    `--print-to-pdf=${pdfRuta}`, pathToFileURL(htmlRuta).href], { stdio: 'ignore' });
  unlinkSync(htmlRuta);
  console.log(`✓ ${pdfRuta}`);
}
