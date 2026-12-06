// Pruebas de recetas e insumos del inventario. Correr con: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { insumosDeVenta, recetaDeProducto, INSUMOS, RECETAS_DEFECTO, nombresInsumos } from '../src/data/insumos.js';

test('las recetas por defecto solo usan insumos que existen en el inventario', () => {
  const desconocidos = Object.values(RECETAS_DEFECTO).flat().map(r => r.insumo).filter(n => !INSUMOS.includes(n));
  assert.deepEqual(desconocidos, []);
});

test('una venta suma los insumos de cada producto por cantidad', () => {
  const r = insumosDeVenta([{ nombre: 'Nuggets', qty: 2 }, { nombre: 'Papas Francesa', qty: 1 }]);
  assert.deepEqual(r, [{ nombre: 'Nuggets', qty: 2 }, { nombre: 'Papas a la francesa', qty: 3 }]);
});

test('Combo Hamburguesa descuenta también la bebida elegida', () => {
  const r = insumosDeVenta([{ nombre: 'Combo Hamburguesa (Coca cola)', originalName: 'Combo Hamburguesa', drinkOption: 'Coca cola', qty: 1 }]);
  assert.ok(r.some(x => x.nombre === 'Coca Cola Original' && x.qty === 1));
  assert.ok(r.some(x => x.nombre === 'Carne para hamburguesa' && x.qty === 1));
});

test('la receta del catálogo reemplaza a la de defecto (incluida la de la bebida del combo)', () => {
  const catalogo = [{ nombre: 'Coca cola', receta: [{ insumo: 'Coca Cola Zero', qty: 1 }] }];
  const r = insumosDeVenta([{ nombre: 'Combo Hamburguesa (Coca cola)', originalName: 'Combo Hamburguesa', drinkOption: 'Coca cola', qty: 1 }], catalogo);
  assert.ok(r.some(x => x.nombre === 'Coca Cola Zero'));
  assert.ok(!r.some(x => x.nombre === 'Coca Cola Original'));
  assert.deepEqual(recetaDeProducto({ nombre: 'Jarra agua natural', receta: [] }), []);
});

test('productos sin receta no descuentan nada', () => {
  assert.deepEqual(insumosDeVenta([{ nombre: 'MEDIUM', qty: 3 }, { nombre: 'Jarra agua natural', qty: 1 }]), []);
});

test('el inventario conserva filas que no están en la lista oficial', () => {
  assert.ok(nombresInsumos({ 'Insumo nuevo': {} }).includes('Insumo nuevo'));
  assert.ok(nombresInsumos({}).includes('Agua Ciel 350 ml'));
});

import { esEntrada, calcetasDe, duracionDe } from '../src/data/entradas.js';

test('entradas del catálogo cuentan como entrada con su duración y calcetas', () => {
  const dayPass = { nombre: 'DAY PASS CON ALIMENTOS', categoria: 'Entradas', precio: 450 };
  assert.equal(esEntrada(dayPass), true);
  assert.equal(duracionDe(dayPass), 0);
  assert.equal(duracionDe({ nombre: 'Promo', categoria: 'Entradas', duration: 90 }), 90);
  assert.equal(calcetasDe({ nombre: 'Promo', categoria: 'Entradas', incCalcetas: 2 }), 2);
  // productos viejos sin campos: se usa la lista fija
  assert.equal(duracionDe({ nombre: 'STANDARD' }), 120);
  assert.equal(esEntrada({ nombre: 'Locker', categoria: 'Adicionales' }), false);
});

import { calcularFinal, aplicarSurtido, aplicarConteo, insumosPorAgotarse, filaInicial } from '../src/data/insumos.js';

test('inventario: el final incluye el ajuste y los registros viejos sin ajuste no cambian', () => {
  assert.equal(calcularFinal({ inicial: 10, entrada: 5, merma: 1, cortesia: 1, venta: 3 }), 10);
  assert.equal(calcularFinal({ inicial: 10, entrada: 5, merma: 1, cortesia: 1, venta: 3, ajuste: -2 }), 8);
  assert.equal(filaInicial({ final: 7 }).ajuste, 0);
});

test('inventario: un surtido suma a la entrada', () => {
  const f = aplicarSurtido({ inicial: -50, entrada: 0, venta: 3 }, 24);
  assert.equal(f.entrada, 24);
  assert.equal(f.final, -29);
});

test('inventario: un conteo físico deja el final en lo contado sin tocar el inicial', () => {
  const f = aplicarConteo({ inicial: -2838, venta: 10, ajuste: 0 }, 48);
  assert.equal(f.final, 48);
  assert.equal(f.inicial, -2838);
  assert.equal(f.ajuste, 48 - (-2848));
  // un segundo conteo el mismo día reemplaza el ajuste anterior
  const g = aplicarConteo({ ...f, venta: 12 }, 40);
  assert.equal(g.final, 40);
});

test('inventario: alertas de stock bajo', () => {
  const productos = { 'Fanta': { final: 3 }, 'Sprite': { final: 20 }, 'Fresca': { final: -4 } };
  const r = insumosPorAgotarse(productos, { 'Fanta': 6, 'Sprite': 6, 'Fresca': 1, 'Mundet': 5 });
  assert.deepEqual(r.map(x => x.nombre), ['Fresca', 'Fanta']);
});

import { horaSalidaSugerida, timestampDeHora, horaParaTicket } from '../src/data/entradas.js';

test('hora de salida: sugerida por la mayor duración, vacía si es sin límite', () => {
  const ahora = new Date(2026, 11, 3, 15, 10).getTime();
  assert.equal(horaSalidaSugerida([{ nombre: 'MEDIUM', categoria: 'Entradas', duration: 60 }, { nombre: 'Locker', categoria: 'Adicionales' }], ahora), '16:10');
  assert.equal(horaSalidaSugerida([{ nombre: 'MEDIUM', duration: 60, categoria: 'Entradas' }, { nombre: 'PREMIUM', duration: 180, categoria: 'Entradas' }], ahora), '18:10');
  assert.equal(horaSalidaSugerida([{ nombre: 'SKY PASS', categoria: 'Entradas', duration: 0 }], ahora), '21:00', 'SKY PASS sale al cierre');
  assert.equal(horaSalidaSugerida([{ nombre: 'MEDIUM', categoria: 'Entradas', duration: 60 }, { nombre: 'APOYO', categoria: 'Entradas', duration: 0 }], ahora), '16:10', 'APOYO sale con su hijo');
  assert.equal(horaSalidaSugerida([{ nombre: 'PREMIUM', categoria: 'Entradas', duration: 180 }, { nombre: 'NO SALTADOR', categoria: 'Entradas' }], ahora), '18:10');
  assert.equal(horaSalidaSugerida([{ nombre: 'NO SALTADOR', categoria: 'Entradas' }], ahora), '21:00', 'solo acompañante: al cierre');
  assert.equal(horaSalidaSugerida([{ nombre: 'PREMIUM', categoria: 'Entradas', duration: 180 }], new Date(2026, 11, 3, 19, 30).getTime()), '21:00', 'no pasa del cierre');
  assert.equal(horaSalidaSugerida([{ nombre: 'Locker', categoria: 'Adicionales' }], ahora), '');
});

test('hora de salida: formato del ticket y conversión', () => {
  const ahora = new Date(2026, 11, 3, 15, 10).getTime();
  const ts = timestampDeHora('17:30', ahora);
  assert.equal(new Date(ts).getHours(), 17);
  assert.equal(horaParaTicket(ts), '05:30 PM');
  assert.equal(horaParaTicket(timestampDeHora('00:05', ahora)), '12:05 AM');
  assert.equal(horaParaTicket(timestampDeHora('12:00', ahora)), '12:00 PM');
  assert.equal(timestampDeHora('25:00', ahora), null);
  assert.equal(timestampDeHora('', ahora), null);
});
