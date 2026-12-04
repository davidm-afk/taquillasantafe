// Pruebas de métricas, costos y pedidos (src/data/metricas.js y src/data/compras.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resumirVentas, combinarResumenes, montosPorMetodo, costoDeProducto, margenDeVendidos, totalesDeMargen,
  rangoDePreset, periodoAnterior, diasEntre, cambioPorcentual,
} from '../src/data/metricas.js';
import { sugerirPedido, totalPedido, mensajePedido, telefonoWhatsApp, costosDeRecepcion } from '../src/data/compras.js';

const ts = (fecha, hora) => { const [a, m, d] = fecha.split('-').map(Number); return new Date(a, m - 1, d, hora, 15).getTime(); };
const ventasDia = [
  { area: 'Cafeteria', total: 117, timestamp: ts('2026-12-05', 13), metodoPago: 'Efectivo', pagoEfectivo: 117,
    cart: [{ nombre: 'Coca cola', precio: 39, qty: 2 }, { nombre: 'Combo Hamburguesa', precio: 39, qty: 1, drinkOption: 'Coca cola' }] },
  { area: 'Taquilla', total: 389, timestamp: ts('2026-12-05', 13), pagoEfectivo: 100, pagoVisa: 289, cart: [{ nombre: 'DAY PASS', precio: 389, qty: 1 }] },
  { area: 'Eventos', total: 5000, timestamp: ts('2026-12-05', 17), metodoPago: 'Transferencia' },
];

test('resumen de un día: totales por área, hora, forma de pago y productos', () => {
  const r = resumirVentas(ventasDia, '2026-12-05');
  assert.equal(r.total, 5506);
  assert.equal(r.tickets, 3);
  assert.equal(r.porArea.Cafeteria.total, 117);
  assert.equal(r.porHora[13], 506);
  assert.equal(r.porHora[17], 5000);
  assert.deepEqual(r.porMetodo, { Efectivo: 217, Tarjeta: 289, Transferencia: 5000, 'Link de pago/CLIP': 0 });
  assert.deepEqual(r.productos.find(p => p.nombre === 'Coca cola'), { area: 'Cafeteria', nombre: 'Coca cola', qty: 2, total: 78, bebidas: {} });
  assert.equal(r.productos.find(p => p.nombre === 'Abonos de eventos').total, 5000);
  assert.deepEqual(montosPorMetodo({ total: 50, metodoPago: 'Tarjeta (VISA)' }).Tarjeta, 50);
});

test('varios días: suma, promedio por día de la semana y filtro por caja', () => {
  const r1 = resumirVentas(ventasDia, '2026-12-05'); // sábado
  const r2 = resumirVentas([ventasDia[0]], '2026-12-12'); // sábado
  const r3 = resumirVentas([], '2026-12-07'); // lunes sin ventas
  const c = combinarResumenes([r1, r2, r3]);
  assert.equal(c.total, 5506 + 117);
  assert.equal(c.promedioDiaSemana[6], (5506 + 117) / 2);
  assert.equal(c.promedioDiaSemana[1], 0);
  assert.equal(c.productos[0].nombre, 'Abonos de eventos');
  assert.ok(c.productos[0].sinDetalle);
  assert.equal(c.porHora[17], 0, 'los abonos de Eventos no cuentan en horas pico');
  assert.equal(c.porHora[13], 506 + 117);
  const caf = combinarResumenes([r1, r2, r3], 'Cafeteria');
  assert.equal(caf.total, 234);
  assert.equal(caf.tickets, 2);
  assert.ok(caf.productos.every(p => p.area === 'Cafeteria'));
  assert.equal(caf.productos.find(p => p.nombre === 'Coca cola').qty, 4);
  assert.equal(caf.ticketPromedio, 117);
  assert.equal(caf.porHora[13], 234);
  assert.equal(caf.porHora[17], 0, 'el abono de Eventos no cuenta en Cafetería');
  assert.equal(caf.porMetodo.Efectivo, 234);
});

test('costos: por receta, a mano, combos con bebida y margen total', () => {
  const costos = { 'Coca Cola Original': 12, 'Pan para hamburguesa': 5, 'Carne para hamburguesa': 18, 'Queso amarillo': 3 };
  const catalogo = [
    { area: 'Cafeteria', nombre: 'Coca cola', precio: 39 },
    { area: 'Cafeteria', nombre: 'Combo Hamburguesa', precio: 39, receta: [{ insumo: 'Pan para hamburguesa', qty: 1 }, { insumo: 'Carne para hamburguesa', qty: 1 }, { insumo: 'Queso amarillo', qty: 1 }] },
    { area: 'Taquilla', nombre: 'DAY PASS', precio: 389, costo: 20 },
    { area: 'Cafeteria', nombre: 'Pizza', precio: 99 },
  ];
  assert.deepEqual(costoDeProducto(catalogo[0], costos), { costo: 12, fuente: 'receta' });
  assert.deepEqual(costoDeProducto(catalogo[2], costos), { costo: 20, fuente: 'manual' });
  assert.deepEqual(costoDeProducto(catalogo[3], costos), { costo: null, fuente: null }, 'sin costo de la pizza congelada');
  const vendidos = combinarResumenes([resumirVentas(ventasDia, '2026-12-05')]).productos;
  const filas = margenDeVendidos(vendidos, catalogo, costos);
  const combo = filas.find(f => f.nombre === 'Combo Hamburguesa');
  assert.equal(combo.costo, 26 + 12, 'hamburguesa + la coca elegida');
  assert.equal(filas.find(f => f.nombre === 'Abonos de eventos').costo, null);
  const t = totalesDeMargen(filas);
  assert.equal(t.costo, 24 + 38 + 20);
  assert.equal(t.ventasConCosto, 78 + 39 + 389);
  assert.ok(t.cobertura > 0 && t.cobertura < 1);
});

test('rangos de fechas y comparación', () => {
  assert.deepEqual(rangoDePreset('mes', '2026-12-04'), { desde: '2026-12-01', hasta: '2026-12-04' });
  assert.deepEqual(rangoDePreset('mesPasado', '2026-01-15'), { desde: '2025-12-01', hasta: '2025-12-31' });
  assert.deepEqual(rangoDePreset('7', '2026-12-04'), { desde: '2026-11-28', hasta: '2026-12-04' });
  assert.deepEqual(periodoAnterior({ desde: '2026-12-01', hasta: '2026-12-04' }), { desde: '2026-11-27', hasta: '2026-11-30' });
  assert.equal(diasEntre('2026-02-27', '2026-03-02').length, 4);
  assert.equal(cambioPorcentual(120, 100), 0.2);
  assert.equal(cambioPorcentual(5, 0), null);
});

test('pedidos: sugerencia, total, WhatsApp y costos al recibir', () => {
  const s = sugerirPedido(['Coca Cola Original', 'Sprite', 'Fanta'], { 'Coca Cola Original': 3, Sprite: 40, Fanta: -2 }, { 'Coca Cola Original': 10, Sprite: 10, Fanta: 6 }, { 'Coca Cola Original': 12 });
  assert.deepEqual(s, [
    { insumo: 'Coca Cola Original', cantidad: 17, costoUnitario: 12 },
    { insumo: 'Fanta', cantidad: 12, costoUnitario: 0 },
  ]);
  assert.equal(totalPedido(s), 204);
  assert.equal(telefonoWhatsApp('55 1234 5678'), '525512345678');
  const m = mensajePedido({ contacto: 'Luis' }, s);
  assert.ok(m.includes('Hola Luis') && m.includes('• 17 Coca Cola Original'));
  assert.deepEqual(costosDeRecepcion([{ insumo: 'A', cantidad: 5, costoUnitario: 10 }, { insumo: 'B', cantidad: 5, costoUnitario: 0 }, { insumo: 'C', cantidad: 5, recibido: 0, costoUnitario: 9 }]), { A: 10 });
});
