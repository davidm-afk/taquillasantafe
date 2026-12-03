// Pruebas de validación del waiver. Correr con: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsearFecha, formatearFechaEscrita, edad, validarAdulto, validarMenor } from '../src/data/waiver.js';
import { RESPONSIVA, lineaCierre } from '../src/data/responsiva.js';

const hoy = new Date(2026, 11, 3);
const adultoOk = { nombre: ' Ana  ', apellido1: 'Pérez', apellido2: 'López', nacimiento: '15/06/1990', genero: 'Femenino', correo: 'Ana@Correo.com ', cp: '01210', celular: '55 1234 5678' };

test('fechas: formato al escribir, fechas imposibles y edad', () => {
  assert.equal(formatearFechaEscrita('01012000'), '01/01/2000');
  assert.equal(formatearFechaEscrita('0101'), '01/01');
  assert.equal(parsearFecha('31/02/2000'), null);
  assert.equal(edad(parsearFecha('04/12/2008'), hoy), 17);
  assert.equal(edad(parsearFecha('03/12/2008'), hoy), 18);
});

test('adulto válido: datos limpios', () => {
  const { errores, datos } = validarAdulto(adultoOk, hoy);
  assert.deepEqual(errores, {});
  assert.equal(datos.nombreCompleto, 'Ana Pérez López');
  assert.equal(datos.correo, 'ana@correo.com');
  assert.equal(datos.celular, '5512345678');
  assert.equal(datos.nacimiento, '1990-06-15');
});

test('adulto: menor de edad no puede firmar y los datos se validan', () => {
  assert.ok(validarAdulto({ ...adultoOk, nacimiento: '04/12/2008' }, hoy).errores.nacimiento.includes('mayor de edad'));
  const { errores } = validarAdulto({ nombre: '', apellido1: '', nacimiento: '', correo: 'x', cp: '123', celular: '555' }, hoy);
  assert.deepEqual(Object.keys(errores).sort(), ['apellido1', 'celular', 'correo', 'cp', 'genero', 'nacimiento', 'nombre']);
  // segundo apellido es opcional
  assert.deepEqual(validarAdulto({ ...adultoOk, apellido2: '' }, hoy).errores, {});
});

test('menores: deben ser menores de 18', () => {
  assert.deepEqual(validarMenor({ nombre: 'Leo', apellido1: 'Pérez', apellido2: '', nacimiento: '10/10/2018' }, hoy).errores, {});
  assert.ok(validarMenor({ nombre: 'Leo', apellido1: 'Pérez', nacimiento: '10/10/2000' }, hoy).errores.nacimiento);
});

test('responsiva: tiene el espacio para el nombre y la línea de cierre con fecha', () => {
  const texto = RESPONSIVA.flat().map(s => s.t).join(' ');
  assert.ok(texto.includes('{NOMBRE}'));
  assert.ok(texto.includes('artículos 1913 y 1916'));
  assert.ok(lineaCierre(hoy).includes('el día 3 de diciembre del año 2026'));
});

import { aplicarTecla } from '../src/data/waiver.js';

test('teclado: nombres con mayúscula inicial, fecha con diagonales, límites de dígitos', () => {
  const texto = { modo: 'texto' };
  let v = '';
  for (const k of ['J', 'O', 'S', 'É', 'ESPACIO', 'M', 'A']) v = aplicarTecla(v, k, texto);
  assert.equal(v, 'José Ma');
  assert.equal(aplicarTecla('José', 'ESPACIO', texto), 'José ');
  assert.equal(aplicarTecla('José ', 'ESPACIO', texto), 'José ');
  const fecha = { modo: 'numero', fecha: true };
  v = '';
  for (const k of '15061990') v = aplicarTecla(v, k, fecha);
  assert.equal(v, '15/06/1990');
  assert.equal(aplicarTecla(v, 'BORRAR', fecha), '15/06/199');
  assert.equal(aplicarTecla('01210', '9', { modo: 'numero', max: 5 }), '01210');
  assert.equal(aplicarTecla('ana', '@gmail.com', { modo: 'correo' }), 'ana@gmail.com');
  assert.equal(aplicarTecla('ana@gmail.com', '@hotmail.com', { modo: 'correo' }), 'ana@gmail.com');
});

import { indiceBusqueda, terminosBusqueda, coincideBusqueda, mesesCumple, cumpleEnMes, edadDesdeISO, fechaCorta } from '../src/data/waiver.js';

test('búsqueda: encuentra por inicio de nombre, apellidos, menores o celular, sin acentos', () => {
  const adulto = { nombreCompleto: 'Miguel Ramírez González', celular: '5578079827' };
  const menores = [{ nombreCompleto: 'Sophia Ramírez González' }];
  const w = { busqueda: indiceBusqueda(adulto, menores) };
  assert.ok(coincideBusqueda(w, terminosBusqueda('migu ram')));
  assert.ok(coincideBusqueda(w, terminosBusqueda('RAMIREZ gonzález')));
  assert.ok(coincideBusqueda(w, terminosBusqueda('sophia')));
  assert.ok(coincideBusqueda(w, terminosBusqueda('9827')));
  assert.ok(coincideBusqueda(w, terminosBusqueda('5578079827')));
  assert.ok(!coincideBusqueda(w, terminosBusqueda('miguel perez')));
  assert.ok(!coincideBusqueda(w, terminosBusqueda('m')), 'una sola letra no busca');
  assert.deepEqual(terminosBusqueda('  Ana   ana '), ['ana']);
});

test('cumpleaños: meses del registro y del mes actual', () => {
  const adulto = { nacimiento: '1982-09-11' };
  const menores = [{ nacimiento: '2018-09-27' }, { nacimiento: '2016-12-29' }];
  assert.deepEqual(mesesCumple(adulto, menores), [9, 12]);
  assert.ok(cumpleEnMes('2016-12-29', 12));
  assert.ok(!cumpleEnMes('2016-12-29', 1));
  assert.equal(edadDesdeISO('2016-12-29', hoy), 9);
  assert.equal(edadDesdeISO('2016-12-03', hoy), 10);
  assert.equal(fechaCorta('2016-12-29'), '29/12/2016');
});
