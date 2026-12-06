// Datos para llenar el contrato PROFECO de eventos (registro 6431-2024) a partir de la
// reservación (sin React ni Firebase; probado en tests/contrato.test.mjs).
// Lo que se firma en persona (persona moral o física, domicilio del consumidor, casillas de
// publicidad y firmas) se deja en blanco a propósito.
import { menuDeReservacion } from './menuEvento.js';
import { getTipoEventoFamilia } from '../pages/eventos/calculos.js';
import { horaDeFiesta } from './aforo.js';

export const COSTO_INVITADO_EXTRA = 380;      // cualquier paquete que no sea VIP ni Platinum
export const COSTO_HORA_ADICIONAL = 1000;
export const DIAS_VIGENCIA_PRESUPUESTO = 0;   // el contrato se firma el día del evento

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const UNIDADES = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const CENTENAS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

const menorDeMil = (n) => {
  if (n === 0) return '';
  if (n === 100) return 'cien';
  const c = Math.floor(n / 100);
  const r = n % 100;
  let t = CENTENAS[c];
  if (r) {
    const dec = r < 30 ? UNIDADES[r] : `${DECENAS[Math.floor(r / 10)]}${r % 10 ? ` y ${UNIDADES[r % 10]}` : ''}`;
    t = t ? `${t} ${dec}` : dec;
  }
  return t;
};

// Entero a letra en español: 4990 -> "cuatro mil novecientos noventa".
export const numeroALetras = (n) => {
  const entero = Math.floor(Math.abs(Number(n) || 0));
  if (entero === 0) return 'cero';
  const millones = Math.floor(entero / 1e6);
  const miles = Math.floor((entero % 1e6) / 1000);
  const resto = entero % 1000;
  const partes = [];
  if (millones) partes.push(millones === 1 ? 'un millón' : `${menorDeMil(millones).replace(/uno$/, 'un')} millones`);
  if (miles) partes.push(miles === 1 ? 'mil' : `${menorDeMil(miles).replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un')} mil`);
  if (resto) partes.push(menorDeMil(resto));
  return partes.join(' ');
};

// 4990.5 -> { cifra: '$4,990.50', letra: 'cuatro mil novecientos noventa pesos 50/100 M.N.' }
export const pesosConLetra = (monto) => {
  const m = Math.round((Number(monto) || 0) * 100) / 100;
  const entero = Math.floor(m);
  const centavos = Math.round((m - entero) * 100);
  return {
    cifra: `$${m.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    // "un peso", "veintiún pesos", "ciento un pesos"
    letra: `${numeroALetras(entero).replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un')} ${entero === 1 ? 'peso' : 'pesos'} ${String(centavos).padStart(2, '0')}/100 M.N.`,
  };
};

export const formatoNumeroContrato = (n) => `C-${String(n).padStart(4, '0')}`;

const fechaPartes = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return { dia: '', mes: '', mesNumero: '', anio: '' };
  return { dia: String(parseInt(m[3], 10)), mes: MESES[parseInt(m[2], 10) - 1], mesNumero: m[2], diaDosDigitos: m[3], anio: m[1] };
};

const hora24 = (hhmm) => {
  const ts = horaDeFiesta(hhmm, new Date(2000, 0, 1));
  if (ts === null) return '';
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// ev: la reservación; desglose: calcularDesglose(ev); abonado: lo pagado hasta ahora.
export const datosContrato = (ev, desglose, abonado, numero) => {
  const f = fechaPartes(ev.fecha);
  const saltadores = (parseInt(ev.saltadores, 10) || 0) + (parseInt(ev.saltadoresExtra, 10) || 0);
  const adultos = parseInt(ev.adultos, 10) || 0;
  const llegada = horaDeFiesta(ev.horaLlegada, new Date(2000, 0, 1));
  const salida = horaDeFiesta(ev.horaSalida, new Date(2000, 0, 1));
  const horas = llegada !== null && salida !== null && salida > llegada ? Math.round(((salida - llegada) / 3600000) * 10) / 10 : '';
  const total = Number(desglose.total) || 0;
  const pagado = Math.min(Number(abonado) || 0, total);
  const resta = Math.max(0, total - pagado);
  const porcentaje = (x) => (total > 0 ? Math.round((x / total) * 100) : 0);
  const familia = getTipoEventoFamilia(ev.paquete);
  const esVipPlatinum = familia === 'VIP' || familia === 'Platinum';
  const precioPorPersona = desglose.tipoCobro === 'por_saltador' || esVipPlatinum
    ? Number(desglose.precioUnitario) || 0
    : (saltadores ? (Number(desglose.base) || 0) / saltadores : Number(desglose.base) || 0);
  const otros = Math.max(0, total - (Number(desglose.base) || 0));
  const subtotal = Math.round((total / 1.16) * 100) / 100;
  return {
    numero: numero ? formatoNumeroContrato(numero) : '',
    consumidor: ev.cliente || '',
    personas: saltadores + adultos,
    dia: f.dia, mes: f.mes, anio: f.anio,
    horas: horas === '' ? '' : String(horas),
    inicio: hora24(ev.horaLlegada),
    termino: hora24(ev.horaSalida),
    anticipo: pesosConLetra(pagado), porcentajeAnticipo: porcentaje(pagado),
    resta: pesosConLetra(resta), porcentajeResta: total > 0 ? 100 - porcentaje(pagado) : 0,
    fechaFirma: f,
    vigencia: f.dia ? `${f.diaDosDigitos}/${f.mesNumero}/${f.anio}` : '',
    paquete: ev.paquete || '',
    precioPorPersona,
    personasAnexo: saltadores,
    otros,
    otrosDetalle: [...new Set((ev.extras || []).map(x => String(x.concepto || '').trim()).filter(Boolean))].join(', '),
    subtotal,
    iva: Math.round((total - subtotal) * 100) / 100,
    total,
    pagado,
    restaMonto: resta,
    costoInvitadoExtra: esVipPlatinum ? precioPorPersona : COSTO_INVITADO_EXTRA,
    costoHoraAdicional: COSTO_HORA_ADICIONAL,
    menu: menuDeReservacion(ev).join(', '),
    bienes: `Uso de inmueble, ${saltadores} pares de Skysocks`,
    servicios: familia === 'Grupos' ? 'Grupo de salto' : 'Fiesta infantil',
    diasVigencia: DIAS_VIGENCIA_PRESUPUESTO,
  };
};
