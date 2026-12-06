// Pruebas de la tabla de ventas por concepto (src/data/conceptos.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tablaConceptos, conceptosDeVenta, detalleDeVenta, subtotalDe, ivaDe, claveConcepto } from '../src/data/conceptos.js';

test('IVA: subtotal = total / 1.16 e IVA = total - subtotal', () => {
  assert.equal(subtotalDe(518), 446.55);
  assert.equal(ivaDe(518), 71.45);
  assert.equal(subtotalDe(518) + ivaDe(518), 518);
  assert.equal(claveConcepto('  LOCKER '), claveConcepto('locker'));
  assert.equal(claveConcepto('Maquillaje'), claveConcepto('maquillaje'));
});

test('tabla: junta por nombre sin importar mayúsculas y deja vacío el precio si varía', () => {
  const ventas = [
    { id: 'a', total: 518, cart: [{ nombre: 'MEDIUM', precio: 259, qty: 2 }] },
    { id: 'b', total: 50, cart: [{ nombre: 'Locker', precio: 50, qty: 1 }] },
    { id: 'c', total: 339, cart: [{ nombre: 'LOCKER', precio: 80, qty: 1 }, { nombre: 'medium', precio: 259, qty: 1 }] },
  ];
  const t = tablaConceptos(ventas);
  const medium = t.filas.find(f => claveConcepto(f.concepto) === 'medium');
  assert.deepEqual([medium.cantidad, medium.precioIndividual, medium.total, medium.subtotal, medium.iva], [3, 259, 777, 669.83, 107.17]);
  const locker = t.filas.find(f => claveConcepto(f.concepto) === 'locker');
  assert.deepEqual([locker.cantidad, locker.precioIndividual, locker.total], [2, null, 130]);
  assert.deepEqual(locker.ventas.sort(), ['b', 'c']);
  assert.equal(t.total, 907);
  assert.ok(t.cuadra);
  assert.equal(t.ajustes.total, 0);
});

test('tabla: ventas editadas a mano van en "Descuentos y ajustes" y la tabla cuadra con lo cobrado', () => {
  const t = tablaConceptos([
    { id: 'x', total: 340, cart: [{ nombre: 'MEDIUM', precio: 259, qty: 2 }] },
    { id: 'y', total: 259, cart: [{ nombre: 'MEDIUM', precio: 259, qty: 1 }] },
  ]);
  assert.equal(t.filas[0].total, 777);
  assert.equal(t.ajustes.total, -178);
  assert.deepEqual(t.ajustes.ventas, ['x']);
  assert.equal(t.total, 599);
  assert.equal(t.totalCobrado, 599);
  assert.ok(t.cuadra);
});

test('ventas antiguas sin carrito: se leen del texto; combos se agrupan por combo', () => {
  const vieja = { id: 'v', total: 607, entradas: '2x MEDIUM ($259) | 1x SKY PASS (+1 calcetas) ($89)', adicionales: 'Ninguno' };
  assert.deepEqual(conceptosDeVenta(vieja), [
    { nombre: 'MEDIUM', qty: 2, precio: 259, total: 518 },
    { nombre: 'SKY PASS', qty: 1, precio: 89, total: 89 },
  ]);
  const soloAdicional = { entradas: 'Ninguna', adicionales: '1x Locker ($80)' };
  assert.equal(detalleDeVenta(soloAdicional), '1x Locker', 'ya no sale "Ninguna"');
  const combo = { cart: [{ nombre: 'Combo Hamburguesa (Sprite)', originalName: 'Combo Hamburguesa', drinkOption: 'Sprite', precio: 189, qty: 1 }] };
  assert.equal(conceptosDeVenta(combo)[0].nombre, 'Combo Hamburguesa');
});

test('SkySocks de todas las tallas en un solo renglón (el detalle conserva la talla)', () => {
  const ventas = [
    { id: 'a', total: 118, cart: [{ nombre: 'SkySocks (S)', precio: 59, qty: 2 }] },
    { id: 'b', total: 59, cart: [{ nombre: 'SKYSOCKS (L)', precio: 59, qty: 1 }] },
    { id: 'c', total: 59, adicionales: '1x SkySocks (XL) ($59)' },
  ];
  const t = tablaConceptos(ventas);
  assert.equal(t.filas.length, 1);
  assert.deepEqual([t.filas[0].concepto, t.filas[0].cantidad, t.filas[0].precioIndividual, t.filas[0].total], ['SkySocks', 4, 59, 236]);
  assert.deepEqual(t.filas[0].ventas, ['a', 'b', 'c']);
  assert.equal(detalleDeVenta(ventas[0]), '2x SkySocks (S)');
});
