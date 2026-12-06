// Lo que el cliente contrató para consumir en su fiesta (sin React; probado en tests/contrato.test.mjs).
// Lo usan la ficha PDF de la reservación y el contrato PROFECO ("Menú incluye").

const COMIDA_EN_EXTRAS = /refresco|agua|jugo|pizza|hamburgues|boneless|nugget|taco|pastel|hot ?dog|papas|palomitas|comida|bebida|botana|snack|helado|dulce|postre|caf[eé]/i;
const CANTIDAD_DE_PIZZAS = /^\d+\s*pizzas?$/i;

const unico = (lista) => [...new Set(lista.filter(Boolean))];

export const menuDeReservacion = (ev = {}) => {
  const menu = [];
  const sabores = [].concat(ev.pizza || []).filter(Boolean);
  const alimentos = [].concat(ev.alimentos || []).filter(Boolean);
  const comidaExtra = (ev.extras || []).map(x => x.concepto || '').filter(c => COMIDA_EN_EXTRAS.test(c));
  // "7 pizzas" (del paquete o de extras) + sabor "Mitad y Mitad" → "7 pizzas Mitad y Mitad (...)".
  const cantidadPizzas = sabores.length ? [...alimentos, ...comidaExtra].find(a => CANTIDAD_DE_PIZZAS.test(a.trim())) : null;
  const sinLaCantidad = (a) => a !== cantidadPizzas;
  if (cantidadPizzas) {
    menu.push(`${cantidadPizzas.trim()} ${sabores.map(p => p.replace(/^pizzas?\s*/i, '')).join(' / ')}`);
  } else {
    sabores.forEach(p => menu.push(/pizza/i.test(p) ? p : `Pizza ${p}`));
  }
  alimentos.filter(sinLaCantidad).forEach(a => menu.push(a));
  [].concat(ev.agua || []).forEach(a => menu.push(/^agua/i.test(a) ? a : `Agua de ${a}`.replace('Agua de Natural', 'Agua natural')));
  if (ev.pastel && ev.pastel !== 'Sin definir') menu.push(`Pastel ${ev.pastel}${ev.tamañoPastel ? ` (${ev.tamañoPastel.toLowerCase()})` : ''}`);
  const adultos = [];
  if (parseInt(ev.adultosPaquete1, 10) > 0) adultos.push(`pizza (${parseInt(ev.adultosPaquete1, 10)})`);
  if (parseInt(ev.adultosPaquete21, 10) > 0) adultos.push(`hamburguesa (${parseInt(ev.adultosPaquete21, 10)})`);
  if (parseInt(ev.adultosPaquete22, 10) > 0) adultos.push(`boneless (${parseInt(ev.adultosPaquete22, 10)})`);
  if (ev.adultosPaquete3 && ev.adultosPaquete3 !== 'Sin definir') adultos.push(`tacos de canasta (${ev.adultosPaquete3})`);
  if (adultos.length) menu.push(`Comida para adultos: ${adultos.join(', ')}`);
  comidaExtra.filter(sinLaCantidad).forEach(c => menu.push(c));
  return unico(menu);
};
