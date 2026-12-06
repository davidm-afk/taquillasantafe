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

// El parque cierra a las 9:00 p.m. (SKY PASS y demás entradas sin límite salen a esa hora).
export const HORA_CIERRE = 21;

// APOYO (papá que entra a acompañar) y NO SALTADOR (papá que solo se queda en el parque) no
// tienen tiempo propio: salen a la misma hora que la entrada de su hijo en la misma venta.
export const esAcompanante = (item) => /\bapoyo\b|no\s*saltador/i.test(item?.originalName || item?.nombre || '');

export const cierreDelDia = (ahora = Date.now()) => {
  const d = new Date(ahora);
  d.setHours(HORA_CIERRE, 0, 0, 0);
  return d.getTime();
};

// Hora de salida sugerida ('HH:MM', 24 h):
// - entradas con tiempo (MEDIUM, STANDARD...): ahora + la mayor duración, sin pasar del cierre;
// - entradas sin límite (SKY PASS, DAY PASS...): la hora de cierre;
// - venta solo de APOYO / NO SALTADOR: la hora de cierre.
// '' si no hay entradas o si ya pasó la hora de cierre y no hay tiempo que sumar.
export const horaSalidaSugerida = (carrito = [], ahora = Date.now()) => {
  const entradas = carrito.filter(esEntrada);
  if (!entradas.length) return '';
  const propias = entradas.filter(i => !esAcompanante(i));
  const minutos = propias.reduce((max, item) => Math.max(max, duracionDe(item)), 0);
  const sinLimite = propias.some(i => duracionDe(i) <= 0) || propias.length === 0;
  const cierre = cierreDelDia(ahora);
  let salida;
  if (sinLimite && cierre > ahora) salida = cierre;
  else if (minutos > 0) salida = cierre > ahora ? Math.min(ahora + minutos * 60000, cierre) : ahora + minutos * 60000;
  else return '';
  const d = new Date(salida);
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
