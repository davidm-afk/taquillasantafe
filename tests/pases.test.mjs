// Pruebas de pases anuales (src/data/pases.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerQR, normalizarFolio, folioValido, estadoPase, yaVisitoHoy, validarPase, diferenciasConQR, diasParaVencer } from '../src/data/pases.js';
import { coincideBusqueda, terminosBusqueda } from '../src/data/waiver.js';

const QR = `SKY ZONE - PASE ANUAL
Folio: SZ-2611-UNG7NUMP
Titular: Regina Romero Muñoz
Sucursal: Santa Fe
Contratado: 28/11/2026
Vigencia: 31/12/2027
Informativo. No valida autenticidad.`;

test('QR: se leen folio, titular, sucursal y fechas', () => {
  assert.deepEqual(leerQR(QR), {
    folio: 'SZ-2611-UNG7NUMP', titular: 'Regina Romero Muñoz', sucursal: 'Santa Fe',
    contratado: '2026-11-28', vigencia: '2027-12-31',
  });
  assert.equal(leerQR(QR.replace(/\n/g, '\r\n')).titular, 'Regina Romero Muñoz', 'con saltos de línea de Windows');
  assert.equal(leerQR('SZ-2611-EJ2PZEG7').folio, 'SZ-2611-EJ2PZEG7', 'solo el folio');
  assert.equal(leerQR('hola'), null);
});

test('folio: se acomoda lo que escribe el cajero', () => {
  assert.equal(normalizarFolio(' sz 2611 ung7nump '), 'SZ-2611-UNG7NUMP');
  assert.equal(normalizarFolio('sz-2611-ung7nump'), 'SZ-2611-UNG7NUMP');
  assert.ok(folioValido('SZ-2611-EZUXYV8G'));
  assert.ok(!folioValido('SZ-26-ABC'));
});

test('estado: vigente, vencido, cancelado, por iniciar y visita del día', () => {
  const p = { contratado: '2026-11-28', vigencia: '2027-12-31' };
  assert.equal(estadoPase(p, '2026-12-04'), 'vigente');
  assert.equal(estadoPase(p, '2027-12-31'), 'vigente', 'el último día todavía vale');
  assert.equal(estadoPase(p, '2028-01-01'), 'vencido');
  assert.equal(estadoPase(p, '2026-11-01'), 'por-iniciar');
  assert.equal(estadoPase({ ...p, estado: 'cancelado' }, '2026-12-04'), 'cancelado');
  assert.equal(estadoPase(null, '2026-12-04'), 'no-existe');
  assert.ok(yaVisitoHoy({ ultimaVisitaDia: '2026-12-04' }, '2026-12-04'));
  assert.ok(!yaVisitoHoy({ ultimaVisitaDia: '2026-12-03' }, '2026-12-04'));
  assert.equal(diasParaVencer(p, '2027-12-01'), 30);
});

test('registro por primera vez: validación, búsqueda y diferencias con el QR', () => {
  const { errores, datos } = validarPase({ ...leerQR(QR), celular: '55 1234 5678', responsable: 'Laura Muñoz' }, '2026-12-04');
  assert.deepEqual(errores, {});
  assert.equal(datos.celular, '5512345678');
  assert.ok(coincideBusqueda(datos, terminosBusqueda('regina rom')));
  assert.ok(coincideBusqueda(datos, terminosBusqueda('laura')), 'también por el responsable');
  assert.ok(datos.busqueda.includes('sz2611ung7nump'));
  const mal = validarPase({ folio: 'x', titular: 'Ana', contratado: '', vigencia: '' }, '2026-12-04').errores;
  assert.deepEqual(Object.keys(mal).sort(), ['contratado', 'folio', 'titular', 'vigencia']);
  assert.ok(validarPase({ ...leerQR(QR), vigencia: '2026-01-01', contratado: '2025-01-01' }, '2026-12-04').errores.aviso);
  assert.deepEqual(diferenciasConQR(datos, leerQR(QR)), []);
  assert.equal(diferenciasConQR(datos, { ...leerQR(QR), titular: 'Otra Persona' }).length, 1);
});
