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
