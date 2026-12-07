// Pruebas de los cálculos de dinero de Eventos. Correr con: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calcularTotalVenta, calcularDesglose, calcularCostoBasePaquete, getInfoPaquete,
  congelarPrecios, preciosParaGuardar, combinarPrecios, PRECIOS_DEFECTO,
  getPrimerAbonoInfo, escaparHtml, escaparTextos, parseDateString, telefonoWhatsApp,
} from '../src/pages/eventos/calculos.js';

test('teléfono para WhatsApp', () => {
  assert.equal(telefonoWhatsApp('55 1234 5678'), '525512345678');
  assert.equal(telefonoWhatsApp('+52 1 55 1234 5678'), '525512345678');
  assert.equal(telefonoWhatsApp('5212345'), '');
  assert.equal(telefonoWhatsApp(''), '');
});

const catalogo = [
  { nombre: 'VIP L-J', precio: 899, tipoCobro: 'por_saltador', incluyePastel: true, area: 'Eventos' },
  { nombre: 'Fiesta $8390', precio: 8390, tipoCobro: 'total', area: 'Eventos' },
  { nombre: 'Paquete Simple', precio: 3000, tipoCobro: 'total', incluyePastel: false, area: 'Eventos' },
];

test('VIP se cobra por saltador con el precio del catálogo', () => {
  assert.equal(calcularTotalVenta({ paquete: 'VIP L-J', saltadores: 10 }, catalogo), 8990);
});

test('VIP sin L-J / V-D usa precio de fin de semana o entre semana según la fecha', () => {
  // 2026-12-05 es sábado, 2026-12-02 es miércoles
  assert.equal(getInfoPaquete('VIP', '2026-12-05', []).precio, 999);
  assert.equal(getInfoPaquete('VIP', '2026-12-02', []).precio, 899);
  assert.equal(getInfoPaquete('Platinum', '2026-12-05', []).tipoCobro, 'por_saltador');
});

test('paquete de precio cerrado suma saltadores extra', () => {
  const ev = { paquete: 'Fiesta $8390', saltadores: 18, saltadoresExtra: 3, precioSaltadorExtra: 420 };
  assert.equal(calcularCostoBasePaquete(ev.paquete, ev.saltadores, '', ev.saltadoresExtra, ev.precioSaltadorExtra, catalogo), 8390 + 3 * 420);
  assert.equal(calcularTotalVenta(ev, catalogo), 9650);
});

test('precio base manual reemplaza al del paquete', () => {
  assert.equal(calcularTotalVenta({ paquete: 'VIP L-J', saltadores: 10, precioBaseManual: 5000 }, catalogo), 5000);
  // cadena vacía = sin precio manual
  assert.equal(calcularTotalVenta({ paquete: 'VIP L-J', saltadores: 1, precioBaseManual: '' }, catalogo), 899);
});

test('pastel: incluido en VIP, cobrado por tamaño en otros paquetes', () => {
  assert.equal(calcularDesglose({ paquete: 'VIP L-J', saltadores: 1, pastel: 'Chocolate', tamañoPastel: 'Grande' }, catalogo).pastel, 0);
  assert.equal(calcularDesglose({ paquete: 'Paquete Simple', pastel: 'Chocolate', tamañoPastel: 'Grande' }, catalogo).pastel, 799);
  const precios = combinarPrecios({ pastel: { Grande: 850 } });
  assert.equal(calcularDesglose({ paquete: 'Paquete Simple', pastel: 'Chocolate', tamañoPastel: 'Grande' }, catalogo, precios).pastel, 850);
});

test('extras, decoración y comida de adultos se suman al total', () => {
  const ev = {
    paquete: 'Paquete Simple', extras: [{ concepto: 'Piñata', monto: 350 }], decoracionTipo: 'Personalizada', decoracionMonto: 1200,
    adultosPaquete1: 2, adultosPaquete21: 1, adultosPaquete22: 1, adultosPaquete3: '100 Tacos', adultosPaquete3Qty: 2,
  };
  const d = calcularDesglose(ev, catalogo);
  assert.equal(d.comidaAdultos, 2 * 180 + 220 + 220 + 2 * 1950);
  assert.equal(d.total, 3000 + 350 + 1200 + d.comidaAdultos);
});

test('precio congelado: un cambio posterior en el catálogo no altera el evento vendido', () => {
  const ev = { paquete: 'VIP L-J', saltadores: 10 };
  ev.preciosCongelados = congelarPrecios(ev, catalogo);
  const catalogoNuevo = [{ ...catalogo[0], precio: 1050 }];
  assert.equal(calcularTotalVenta(ev, catalogoNuevo), 8990);
  // aunque el paquete se oculte del catálogo, el evento conserva su precio
  assert.equal(calcularTotalVenta(ev, [{ nombre: 'Otro', precio: 1 }]), 8990);
  // cambiar la cantidad de saltadores sí cambia el total (con el precio congelado)
  assert.equal(calcularTotalVenta({ ...ev, saltadores: 12 }, catalogoNuevo), 12 * 899);
});

test('precio congelado: al cambiar de paquete se toma el precio actual del nuevo', () => {
  const ev = { paquete: 'VIP L-J', saltadores: 10 };
  ev.preciosCongelados = congelarPrecios(ev, catalogo);
  const editado = { ...ev, paquete: 'Fiesta $8390' };
  assert.equal(calcularTotalVenta(editado, catalogo), 8390);
  assert.equal(preciosParaGuardar(editado, ev, catalogo).paquete.precio, 8390);
  assert.equal(preciosParaGuardar({ ...ev, saltadores: 20 }, ev, [{ ...catalogo[0], precio: 1 }]).paquete.precio, 899);
});

test('precio congelado: los precios de pastel y comida de adultos también quedan fijos', () => {
  const ev = { paquete: 'Paquete Simple', pastel: 'Vainilla', tamañoPastel: 'Chico', adultosPaquete1: 1 };
  ev.preciosCongelados = congelarPrecios(ev, catalogo);
  const preciosNuevos = combinarPrecios({ pastel: { Chico: 999 }, adultos: { paquete1: 500 } });
  const d = calcularDesglose(ev, catalogo, preciosNuevos);
  assert.equal(d.pastel, 699);
  assert.equal(d.adultos1, 180);
});

test('eventos viejos (sin congelar) siguen usando el catálogo actual', () => {
  assert.equal(calcularTotalVenta({ paquete: 'Fiesta $8390' }, [{ ...catalogo[1], precio: 9000 }]), 9000);
});

test('los precios por defecto no cambiaron', () => {
  assert.deepEqual(PRECIOS_DEFECTO.pastel, { Chico: 699, Grande: 799, Rectangular: 899 });
  assert.deepEqual(PRECIOS_DEFECTO.tacos, { '100 Tacos': 1950, '200 Tacos': 2650, '300 Tacos': 3350 });
});

test('primer abono = el de fecha más antigua, en cualquier formato de fecha', () => {
  const info = getPrimerAbonoInfo({ abonos: [{ fecha: '20/11/2026', monto: 500 }, { fecha: '2026-11-05', monto: 1000 }] });
  assert.equal(info.fecha, '05/11/2026');
  assert.equal(info.monto, 1000);
  assert.equal(parseDateString('31/12/2026').getMonth(), 11);
});

test('escapar HTML de los recibos', () => {
  assert.equal(escaparHtml('<img src=x onerror="a()">'), '&lt;img src=x onerror=&quot;a()&quot;&gt;');
  assert.deepEqual(escaparTextos({ cliente: 'A&B', monto: 5 }), { cliente: 'A&amp;B', monto: 5 });
});

test('paquete con nombre manual: el costo es el precio por saltador escrito por el número de saltadores', async () => {
  const { calcularDesglose, congelarPrecios } = await import('../src/pages/eventos/calculos.js');
  const ev = { paquete: 'Paquete especial escuela', fecha: '2026-12-20', saltadores: 12, precioSaltadorManual: 350, extras: [{ concepto: 'Globos', monto: 200 }] };
  const d = calcularDesglose(ev);
  assert.equal(d.base, 4200);
  assert.equal(d.precioUnitario, 350);
  assert.equal(d.tipoCobro, 'por_saltador');
  assert.equal(d.total, 4400);
  const congelado = congelarPrecios(ev);
  assert.equal(congelado.paquete.precio, 350);
  assert.equal(congelado.paquete.tipoCobro, 'por_saltador');
  // Un precio total manual sigue mandando sobre el precio por saltador.
  assert.equal(calcularDesglose({ ...ev, precioBaseManual: 3000 }).base, 3000);
});
