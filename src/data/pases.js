// Pases anuales (sin React ni Firebase; probado en tests/pases.test.mjs).
//
// El QR del pase trae texto, por ejemplo:
//   SKY ZONE - PASE ANUAL
//   Folio: SZ-2611-UNG7NUMP
//   Titular: Regina Romero Muñoz
//   Sucursal: Santa Fe
//   Contratado: 28/11/2026
//   Vigencia: 31/12/2027
//   Informativo. No valida autenticidad.
// El mismo QR dice que no valida autenticidad: el cajero confirma los datos al registrarlo.
import { indiceBusqueda, normalizarTexto } from './waiver.js';

export const SUCURSAL = 'Santa Fe';
export const DURACION_VISITA_MIN = 120; // hora de salida sugerida para una visita con pase

const FOLIO = /SZ-\d{4}-[A-Z0-9]{8}/;
const dos = (n) => String(n).padStart(2, '0');

// Folio escrito a mano: sin espacios, en mayúsculas y con guiones (sz2611ung7nump -> SZ-2611-UNG7NUMP).
export const normalizarFolio = (texto) => {
  const t = String(texto || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = /^SZ(\d{4})([A-Z0-9]{8})$/.exec(t);
  return m ? `SZ-${m[1]}-${m[2]}` : String(texto || '').trim().toUpperCase();
};
export const folioValido = (folio) => /^SZ-\d{4}-[A-Z0-9]{8}$/.test(folio || '');

// 'DD/MM/AAAA' -> 'AAAA-MM-DD' (o '' si no es fecha válida)
export const fechaISODesdeTexto = (texto) => {
  const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(texto || ''));
  if (!m) return '';
  const [d, mes, a] = [+m[1], +m[2], +m[3]];
  const f = new Date(a, mes - 1, d);
  if (f.getFullYear() !== a || f.getMonth() !== mes - 1 || f.getDate() !== d) return '';
  return `${a}-${dos(mes)}-${dos(d)}`;
};

// Lee el texto del QR. Si solo trae el folio (o un lector que escribe el folio), también sirve.
// Devuelve { folio, titular, sucursal, contratado, vigencia } o null si no hay folio.
export const leerQR = (texto) => {
  const t = String(texto || '');
  const campo = (nombre) => {
    const m = new RegExp(`${nombre}\\s*:\\s*(.+)`, 'i').exec(t);
    return m ? m[1].trim() : '';
  };
  const folioCampo = campo('Folio');
  const folio = normalizarFolio((FOLIO.exec(folioCampo.toUpperCase()) || FOLIO.exec(t.toUpperCase()) || [folioCampo || t])[0]);
  if (!folioValido(folio)) return null;
  return {
    folio,
    titular: campo('Titular').replace(/\s+/g, ' '),
    sucursal: campo('Sucursal'),
    contratado: fechaISODesdeTexto(campo('Contratado')),
    vigencia: fechaISODesdeTexto(campo('Vigencia')),
  };
};

// Estado del pase en la fecha `hoy` ('AAAA-MM-DD').
export const estadoPase = (pase, hoy) => {
  if (!pase) return 'no-existe';
  if (pase.estado === 'cancelado') return 'cancelado';
  if (pase.vigencia && hoy > pase.vigencia) return 'vencido';
  if (pase.contratado && hoy < pase.contratado) return 'por-iniciar';
  return 'vigente';
};

export const MENSAJE_ESTADO = {
  vigente: 'Pase vigente',
  vencido: 'Pase VENCIDO',
  cancelado: 'Pase CANCELADO',
  'por-iniciar': 'El pase todavía no inicia',
  'no-existe': 'Folio no registrado',
};

export const diasParaVencer = (pase, hoy) => {
  if (!pase?.vigencia) return null;
  const [a, m, d] = hoy.split('-').map(Number);
  const [a2, m2, d2] = pase.vigencia.split('-').map(Number);
  return Math.round((new Date(a2, m2 - 1, d2) - new Date(a, m - 1, d)) / 86400000);
};

export const yaVisitoHoy = (pase, hoy) => pase?.ultimaVisitaDia === hoy;

// Datos capturados en "Registro por primera vez". Devuelve { errores, datos }.
export const validarPase = (p, hoy) => {
  const errores = {};
  const folio = normalizarFolio(p.folio);
  const titular = String(p.titular || '').trim().replace(/\s+/g, ' ');
  if (!folioValido(folio)) errores.folio = 'El folio tiene la forma SZ-2611-XXXXXXXX.';
  if (titular.length < 5) errores.titular = 'Escribe el nombre completo del titular.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.contratado || '')) errores.contratado = 'Falta la fecha de contratación.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.vigencia || '')) errores.vigencia = 'Falta la fecha de vigencia.';
  else if (p.contratado && p.vigencia < p.contratado) errores.vigencia = 'La vigencia no puede ser antes de la contratación.';
  const cel = String(p.celular || '').replace(/\D/g, '');
  if (cel && cel.length !== 10) errores.celular = 'El celular tiene 10 números.';
  const correo = String(p.correo || '').trim().toLowerCase();
  if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) errores.correo = 'Correo no válido.';
  if (p.vigencia && hoy && p.vigencia < hoy && !errores.vigencia) errores.aviso = 'Ojo: con esa vigencia el pase ya está vencido.';
  return {
    errores,
    datos: {
      folio, titular,
      nacimiento: p.nacimiento || '',
      celular: cel, correo,
      responsable: String(p.responsable || '').trim().replace(/\s+/g, ' '),
      contratado: p.contratado || '', vigencia: p.vigencia || '',
      sucursal: p.sucursal || SUCURSAL,
      waiverId: p.waiverId || null,
      busqueda: [...new Set([...indiceBusqueda({ nombreCompleto: titular, celular: cel }), ...indiceBusqueda({ nombreCompleto: p.responsable || '' }), folio.toLowerCase().replace(/-/g, '')])],
    },
  };
};

// ¿Los datos del QR coinciden con los guardados? (lista de diferencias para avisar al cajero)
export const diferenciasConQR = (pase, qr) => {
  if (!pase || !qr) return [];
  const dif = [];
  if (qr.titular && normalizarTexto(qr.titular) !== normalizarTexto(pase.titular)) dif.push(`Titular en el QR: ${qr.titular}`);
  if (qr.vigencia && qr.vigencia !== pase.vigencia) dif.push(`Vigencia en el QR: ${qr.vigencia.split('-').reverse().join('/')}`);
  if (qr.sucursal && normalizarTexto(qr.sucursal) !== normalizarTexto(SUCURSAL)) dif.push(`Sucursal del pase: ${qr.sucursal}`);
  return dif;
};
