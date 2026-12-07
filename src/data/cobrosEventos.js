// Tipo y descripción de cada cobro de Eventos (sin React ni Firebase; probado en
// tests/cobrosEventos.test.mjs).
//   Anticipo  = el primer pago de la reservación (si no la liquida)
//   Abono     = los pagos siguientes que todavía dejan saldo
//   Liquidado = el pago que deja el saldo en $0 (el día del evento o antes)

const num = (v) => parseFloat(v) || 0;

export const tipoDeCobro = ({ pagadoAntes = 0, numPagosAntes = 0, monto = 0, totalEvento = 0 }) => {
  if (totalEvento > 0 && totalEvento - (num(pagadoAntes) + num(monto)) <= 0.009) return 'Liquidado';
  return numPagosAntes === 0 ? 'Anticipo' : 'Abono';
};

// 'AAAA-MM-DD' (o 'DD/MM/AAAA') -> 'DD/MM/AA'
export const fechaCortaEvento = (fecha) => {
  const s = String(fecha || '');
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[3]}/${m[2]}/${m[1].slice(2)}`;
  m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  return m ? `${m[1]}/${m[2]}/${m[3].slice(2)}` : s;
};

export const descripcionCobro = (tipo, cliente, fechaEvento) =>
  `${tipo} · ${cliente || 'Sin nombre'} · Evento ${fechaCortaEvento(fechaEvento)}`;

// Para cobros guardados antes de este cambio: el tipo se deduce del orden de los abonos de su
// reservación. Devuelve null si el abono no está en la reservación.
export const tipoDeAbonoGuardado = (reservacion, abonoFolio) => {
  const abonos = reservacion?.abonos || [];
  const i = abonos.findIndex(a => a.folio === abonoFolio);
  if (i < 0) return null;
  const pagadoAntes = abonos.slice(0, i).reduce((s, a) => s + num(a.monto), 0);
  return tipoDeCobro({ pagadoAntes, numPagosAntes: i, monto: num(abonos[i].monto), totalEvento: num(reservacion.costoTotal) });
};

// Cliente de un cobro viejo a partir de su texto: "Anticipo/Abono - Folio E-000002 - Cliente 139".
export const clienteDeTextoViejo = (texto) => {
  const m = /Folio\s+\S+\s+-\s+(.+)$/.exec(String(texto || ''));
  return m ? m[1].trim() : '';
};

// "Fecha del abono" escrita (DD/MM/AAAA) -> Date local a las 00:00, o null si no es una fecha real.
const fechaEscrita = (texto) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(texto || '').trim());
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return d.getDate() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 ? d : null;
};
const mismoDia = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

// Mensaje de error de la fecha del abono, o null si está bien. No se aceptan fechas futuras.
export const validarFechaAbono = (texto, ahora = Date.now()) => {
  const d = fechaEscrita(texto);
  if (!d) return 'La fecha del abono no es válida. Usa el formato DD/MM/AAAA.';
  const hoy = new Date(ahora);
  if (d > hoy && !mismoDia(d, hoy)) return 'La fecha del abono no puede ser posterior a hoy.';
  return null;
};

// Momento (ms) con el que el cobro entra en las ventas: si la fecha escrita es hoy, la hora real;
// si es un día anterior (abono capturado tarde), las 12:00 de ese día.
export const momentoDelAbono = (texto, ahora = Date.now()) => {
  const d = fechaEscrita(texto);
  if (!d || mismoDia(d, new Date(ahora))) return ahora;
  d.setHours(12, 0, 0, 0);
  return d.getTime();
};
