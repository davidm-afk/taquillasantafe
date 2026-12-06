// Pruebas del contrato PROFECO automático (src/data/contrato.js) y del menú (src/data/menuEvento.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numeroALetras, pesosConLetra, datosContrato, formatoNumeroContrato } from '../src/data/contrato.js';
import { menuDeReservacion } from '../src/data/menuEvento.js';

test('cantidades con letra', () => {
  assert.equal(numeroALetras(4990), 'cuatro mil novecientos noventa');
  assert.equal(numeroALetras(100), 'cien');
  assert.equal(numeroALetras(101), 'ciento uno');
  assert.equal(numeroALetras(21000), 'veintiún mil');
  assert.equal(numeroALetras(1500000), 'un millón quinientos mil');
  assert.equal(numeroALetras(35), 'treinta y cinco');
  assert.deepEqual(pesosConLetra(4990), { cifra: '$4,990.00', letra: 'cuatro mil novecientos noventa pesos 00/100 M.N.' });
  assert.equal(pesosConLetra(1).letra, 'un peso 00/100 M.N.');
  assert.equal(pesosConLetra(21).letra, 'veintiún pesos 00/100 M.N.');
  assert.equal(formatoNumeroContrato(7), 'C-0007');
});

const ev = {
  cliente: 'Laura Méndez', fecha: '2026-12-12', horaLlegada: '03:00', horaSalida: '06:00',
  saltadores: 20, saltadoresExtra: 2, adultos: 10, paquete: 'Fiesta de $8,390',
  pizza: ['Mitad y Mitad (Pepperoni / Queso)'], alimentos: ['Nuggets'], agua: ['Jamaica', 'Natural'],
  pastel: 'Oreo', tamañoPastel: 'Grande', adultosPaquete22: 10,
  extras: [{ concepto: '8 refrescos 2 lts', monto: 480 }, { concepto: 'Decoración globos', monto: 900 }],
};

test('menú: todo lo que el cliente contrató para consumir', () => {
  assert.deepEqual(menuDeReservacion(ev), [
    'Pizza Mitad y Mitad (Pepperoni / Queso)', 'Nuggets', 'Agua de Jamaica', 'Agua natural',
    'Pastel Oreo (grande)', 'Comida para adultos: boneless (10)', '8 refrescos 2 lts',
  ]);
});

test('menú: la cantidad de pizzas del paquete se junta con el sabor', () => {
  assert.deepEqual(menuDeReservacion({ pizza: ['Mitad y Mitad (Pepperoni / Queso)'], alimentos: ['7 pizzas', 'Bebida para los saltadores'] }),
    ['7 pizzas Mitad y Mitad (Pepperoni / Queso)', 'Bebida para los saltadores']);
  assert.deepEqual(menuDeReservacion({ pizza: ['Mitad y Mitad (Pepperoni / Queso)'], agua: ['Limón'], extras: [{ concepto: '7 pizzas', monto: 1750 }, { concepto: 'Bebida para los saltadores', monto: 390 }] }),
    ['7 pizzas Mitad y Mitad (Pepperoni / Queso)', 'Agua de Limón', 'Bebida para los saltadores']);
});

test('contrato: personas, horario, anticipo/resto, anexo y servicio', () => {
  const desglose = { base: 8390, precioUnitario: 8390, tipoCobro: 'total', total: 11570 };
  const d = datosContrato(ev, desglose, 5000, 12);
  assert.equal(d.numero, 'C-0012');
  assert.equal(d.personas, 32, 'cláusula segunda: saltadores + adultos');
  assert.equal(d.personasAnexo, 22, 'anexo: solo saltadores');
  assert.deepEqual([d.dia, d.mes, d.anio, d.inicio, d.termino, d.horas], ['12', 'diciembre', '2026', '15:00', '18:00', '3']);
  assert.equal(d.anticipo.cifra, '$5,000.00');
  assert.equal(d.resta.cifra, '$6,570.00');
  assert.equal(d.porcentajeAnticipo + d.porcentajeResta, 100);
  assert.equal(d.vigencia, '12/12/2026');
  assert.equal(d.precioPorPersona, 8390 / 22);
  assert.equal(d.otros, 3180);
  assert.equal(d.subtotal + d.iva, 11570);
  assert.equal(d.costoInvitadoExtra, 380);
  assert.equal(d.costoHoraAdicional, 1000);
  assert.equal(d.servicios, 'Fiesta infantil');
  assert.equal(d.diasVigencia, 0);
  const vip = datosContrato({ ...ev, paquete: 'VIP' }, { base: 13500, precioUnitario: 675, tipoCobro: 'por_saltador', total: 13500 }, 0, 1);
  assert.equal(vip.precioPorPersona, 675);
  assert.equal(vip.costoInvitadoExtra, 675, 'VIP: su precio fijo por persona');
  assert.equal(datosContrato({ ...ev, paquete: 'Grupos - Paquete A' }, desglose, 0, 1).servicios, 'Grupo de salto');
});
