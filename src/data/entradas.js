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
