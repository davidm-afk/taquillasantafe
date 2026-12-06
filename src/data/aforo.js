// Aforo en tiempo real (sin React ni Firebase; probado en tests/aforo.test.mjs).
// Cuenta a las personas dentro del parque: saltadores (entradas, APOYO, visitas de pase anual),
// no saltadores (NO SALTADOR) y los invitados de las fiestas en curso.
import { esEntrada, cierreDelDia } from './entradas.js';
import { conceptosDeVenta } from './conceptos.js';

export const AFORO_MAXIMO = 250;
export const AFORO_ALERTA = 0.9; // amarillo desde el 90%

const esNoSaltador = (nombre) => /no\s*saltador/i.test(nombre || '');

// Personas que entraron con una venta de Taquilla.
export const personasDeVenta = (venta) => {
  let saltadores = 0;
  let noSaltadores = 0;
  if (Array.isArray(venta.cart) && venta.cart.length) {
    venta.cart.filter(esEntrada).forEach(i => {
      const qty = parseInt(i.qty, 10) || 1;
      if (esNoSaltador(i.originalName || i.nombre)) noSaltadores += qty; else saltadores += qty;
    });
  } else {
    // Ventas antiguas: solo el texto de entradas.
    conceptosDeVenta({ entradas: venta.entradas }).forEach(c => {
      if (esNoSaltador(c.nombre)) noSaltadores += c.qty; else saltadores += c.qty;
    });
  }
  return { saltadores, noSaltadores };
};

// Las horas de las fiestas se guardan sin a.m./p.m. ("02:00" = 2 de la tarde): las que son
// menores a las 10 se toman como de la tarde/noche (horario del parque).
export const horaDeFiesta = (hhmm, dia = new Date()) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ''));
  if (!m) return null;
  let h = parseInt(m[1], 10);
  if (h < 10) h += 12;
  const d = new Date(dia);
  d.setHours(h, parseInt(m[2], 10), 0, 0);
  return d.getTime();
};

const nivelDe = (total, maximo) => (total >= maximo ? 'rojo' : total >= maximo * AFORO_ALERTA ? 'amarillo' : 'verde');

// ventas: ventas de Taquilla de hoy; fiestas: reservaciones de hoy.
export const calcularAforo = (ventas = [], fiestas = [], ahora = Date.now(), maximo = AFORO_MAXIMO) => {
  const cierre = cierreDelDia(ahora);
  let saltadores = 0;
  let noSaltadores = 0;
  let salenPronto = 0;
  ventas.forEach(v => {
    if (v.area && v.area !== 'Taquilla') return;
    const entrada = v.timestamp || 0;
    const salida = v.exitTimestamp || cierre; // sin hora de salida: hasta el cierre
    if (entrada > ahora || salida <= ahora) return;
    const p = personasDeVenta(v);
    saltadores += p.saltadores;
    noSaltadores += p.noSaltadores;
    if (salida - ahora <= 30 * 60000) salenPronto += p.saltadores + p.noSaltadores;
  });
  let enFiestas = 0;
  let fiestasEnCurso = 0;
  fiestas.forEach(r => {
    const llegada = horaDeFiesta(r.horaLlegada, ahora);
    const salida = horaDeFiesta(r.horaSalida, ahora);
    if (llegada === null || salida === null || ahora < llegada || ahora >= salida) return;
    const personas = (parseInt(r.saltadores, 10) || 0) + (parseInt(r.saltadoresExtra, 10) || 0) + (parseInt(r.adultos, 10) || 0);
    enFiestas += personas;
    fiestasEnCurso += 1;
    if (salida - ahora <= 30 * 60000) salenPronto += personas;
  });
  const total = saltadores + noSaltadores + enFiestas;
  return { total, saltadores, noSaltadores, enFiestas, fiestasEnCurso, salenPronto, maximo, nivel: nivelDe(total, maximo), porcentaje: maximo ? total / maximo : 0 };
};
