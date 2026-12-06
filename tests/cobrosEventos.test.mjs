// Pruebas del tipo de cobro de Eventos (src/data/cobrosEventos.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tipoDeCobro, descripcionCobro, fechaCortaEvento, tipoDeAbonoGuardado, clienteDeTextoViejo } from '../src/data/cobrosEventos.js';

test('Anticipo, Abono y Liquidado', () => {
  assert.equal(tipoDeCobro({ pagadoAntes: 0, numPagosAntes: 0, monto: 3000, totalEvento: 10000 }), 'Anticipo');
  assert.equal(tipoDeCobro({ pagadoAntes: 3000, numPagosAntes: 1, monto: 2000, totalEvento: 10000 }), 'Abono');
  assert.equal(tipoDeCobro({ pagadoAntes: 5000, numPagosAntes: 2, monto: 5000, totalEvento: 10000 }), 'Liquidado', 'el que deja saldo en 0');
  assert.equal(tipoDeCobro({ pagadoAntes: 0, numPagosAntes: 0, monto: 10000, totalEvento: 10000 }), 'Liquidado', 'pago total desde el principio');
  assert.equal(tipoDeCobro({ pagadoAntes: 0, numPagosAntes: 0, monto: 500, totalEvento: 0 }), 'Anticipo', 'sin total conocido no se marca liquidado');
});

test('descripción con cliente y fecha del evento', () => {
  assert.equal(descripcionCobro('Liquidado', 'Laura Méndez', '2026-12-12'), 'Liquidado · Laura Méndez · Evento 12/12/26');
  assert.equal(fechaCortaEvento('12/12/2026'), '12/12/26');
  assert.equal(clienteDeTextoViejo('Anticipo/Abono - Folio E-000002 - Cliente 139'), 'Cliente 139');
});

test('cobros guardados antes: tipo según el orden de sus abonos', () => {
  const r = { costoTotal: 10000, abonos: [{ folio: 'A', monto: 4000 }, { folio: 'B', monto: 1000 }, { folio: 'C', monto: 5000 }] };
  assert.equal(tipoDeAbonoGuardado(r, 'A'), 'Anticipo');
  assert.equal(tipoDeAbonoGuardado(r, 'B'), 'Abono');
  assert.equal(tipoDeAbonoGuardado(r, 'C'), 'Liquidado');
  assert.equal(tipoDeAbonoGuardado(r, 'X'), null);
});
