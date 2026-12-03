import { taquillaProducts } from './products.js';

// Entradas de Taquilla: se reconocen por su categoría en el catálogo (antes solo por una lista
// fija en el código, así que las entradas creadas en Admin no calculaban hora de salida y se
// registraban como "adicionales"). La lista fija queda solo como respaldo para productos viejos.
const entradaFija = (item) => taquillaProducts.entradas.find(p => p.nombre === item.nombre);

export const esEntrada = (item) =>
  item.categoria === 'Entradas' || !!item.isEntrada || !!entradaFija(item) || (parseInt(item.incCalcetas) || 0) > 0;

// Calcetas incluidas en la entrada.
export const calcetasDe = (item) => parseInt(item.incCalcetas ?? entradaFija(item)?.incCalcetas ?? 0) || 0;

// Duración en minutos (0 = sin límite, como SKY PASS).
export const duracionDe = (item) => parseInt(item.duration ?? entradaFija(item)?.duration ?? 0) || 0;

const dosDigitos = (n) => String(n).padStart(2, '0');

// Hora de salida sugerida ('HH:MM', 24 h) = ahora + la mayor duración de las entradas del
// carrito. '' si ninguna entrada tiene límite de tiempo (SKY PASS, APOYO...).
export const horaSalidaSugerida = (carrito = [], ahora = Date.now()) => {
  const minutos = carrito.filter(esEntrada).reduce((max, item) => Math.max(max, duracionDe(item)), 0);
  if (minutos <= 0) return '';
  const d = new Date(ahora + minutos * 60 * 1000);
  return `${dosDigitos(d.getHours())}:${dosDigitos(d.getMinutes())}`;
};

// 'HH:MM' de hoy -> timestamp. null si está vacía o no es válida.
export const timestampDeHora = (hhmm, ahora = Date.now()) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  const d = new Date(ahora);
  d.setHours(+m[1], +m[2], 0, 0);
  return d.getTime();
};

// Hora para el ticket: '05:30 PM'.
export const horaParaTicket = (timestamp) => {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  const h = d.getHours();
  return `${dosDigitos(h % 12 === 0 ? 12 : h % 12)}:${dosDigitos(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`;
};
