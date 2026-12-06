// Pruebas del aforo en tiempo real (src/data/aforo.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularAforo, personasDeVenta, horaDeFiesta } from '../src/data/aforo.js';

const hoy = (h, m = 0) => new Date(2026, 11, 5, h, m).getTime();

test('personas de una venta: saltadores, APOYO y NO SALTADOR; calcetas y lockers no cuentan', () => {
  const v = { cart: [
    { nombre: 'MEDIUM', categoria: 'Entradas', qty: 2 },
    { nombre: 'APOYO', categoria: 'Entradas', qty: 1 },
    { nombre: 'NO SALTADOR', categoria: 'Entradas', qty: 2 },
    { nombre: 'SkySocks (M)', categoria: 'Adicionales', qty: 3 },
    { nombre: 'Locker', categoria: 'Adicionales', qty: 1 },
  ] };
  assert.deepEqual(personasDeVenta(v), { saltadores: 3, noSaltadores: 2 });
  assert.deepEqual(personasDeVenta({ entradas: '2x MEDIUM ($259) | 1x NO SALTADOR ($0)' }), { saltadores: 2, noSaltadores: 1 });
});

test('aforo: solo quien sigue dentro; sin hora de salida cuenta hasta el cierre; fiestas en curso', () => {
  const ventas = [
    { area: 'Taquilla', timestamp: hoy(14), exitTimestamp: hoy(17), cart: [{ nombre: 'PREMIUM', categoria: 'Entradas', qty: 4 }, { nombre: 'NO SALTADOR', categoria: 'Entradas', qty: 1 }] },
    { area: 'Taquilla', timestamp: hoy(12), exitTimestamp: hoy(13), cart: [{ nombre: 'MEDIUM', categoria: 'Entradas', qty: 10 }] }, // ya salieron
    { area: 'Taquilla', timestamp: hoy(15), exitTimestamp: null, entradas: '2x SKY PASS ($289)' }, // hasta las 21:00
    { area: 'Cafeteria', timestamp: hoy(15), cart: [{ nombre: 'Agua', qty: 5 }] },
  ];
  const fiestas = [
    { horaLlegada: '03:00', horaSalida: '06:00', saltadores: 20, adultos: 10 }, // 3 pm a 6 pm: en curso
    { horaLlegada: '11:00', horaSalida: '02:00', saltadores: 15, adultos: 5 }, // ya terminó
  ];
  const a = calcularAforo(ventas, fiestas, hoy(16, 45));
  assert.deepEqual([a.saltadores, a.noSaltadores, a.enFiestas, a.total], [6, 1, 30, 37]);
  assert.equal(a.salenPronto, 5, 'la venta que sale a las 5 pm');
  assert.equal(a.nivel, 'verde');
  assert.equal(calcularAforo(ventas, fiestas, hoy(16, 45), 40).nivel, 'amarillo');
  assert.equal(calcularAforo(ventas, fiestas, hoy(16, 45), 37).nivel, 'rojo');
  assert.equal(horaDeFiesta('02:00', hoy(9)), hoy(14));
  assert.equal(horaDeFiesta('11:30', hoy(9)), hoy(11, 30));
});
