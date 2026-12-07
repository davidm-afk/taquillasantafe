// Cálculos y utilidades de Eventos (sin React): precios, fechas, abonos y textos.
// Se usan desde la página de Eventos y sus modales, y se prueban en tests/.

// Teléfono a formato de WhatsApp (México): 10 dígitos -> 52 + número. '' si no es válido.
export const telefonoWhatsApp = (tel) => {
  const d = String(tel || '').replace(/\D/g, '');
  if (d.length === 10) return `52${d}`;
  if (d.length === 12 && d.startsWith('52')) return d;
  if (d.length === 13 && d.startsWith('521')) return `52${d.slice(3)}`;
  return d.length >= 10 ? d : '';
};

// Escapa texto antes de meterlo en el HTML de los recibos que se abren en otra ventana.
// Sin esto, un nombre de cliente con código (<script>, <img onerror>) se ejecutaba al imprimir.
export const escaparHtml = (valor) => String(valor ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
export const escaparTextos = (obj) => Object.fromEntries(
  Object.entries(obj || {}).map(([k, v]) => [k, typeof v === 'string' ? escaparHtml(v) : v])
);

// Auxiliar: Analizar cadenas de fecha en ambos formatos (dd/mm/yyyy o yyyy-mm-dd o ISO)
export const parseDateString = (fechaStr) => {
  if (!fechaStr) return null;
  if (fechaStr instanceof Date) return isNaN(fechaStr.getTime()) ? null : fechaStr;
  if (typeof fechaStr !== 'string') return null;
  const str = fechaStr.trim();
  if (str.includes('/')) {
    const parts = str.split('/').map(Number);
    if (parts.length === 3) {
      const [day, month, year] = parts;
      if (year && month && day) return new Date(year, month - 1, day);
    }
  } else if (str.includes('-')) {
    if (str.includes('T')) {
      const d = new Date(str);
      if (!isNaN(d.getTime())) return d;
    }
    const cleanStr = str.split(' ')[0];
    const parts = cleanStr.split('-').map(Number);
    if (parts.length === 3) {
      if (parts[0] > 1000) {
        return new Date(parts[0], parts[1] - 1, parts[2]);
      } else {
        return new Date(parts[2], parts[1] - 1, parts[0]);
      }
    }
  }
  const fallback = new Date(str);
  return isNaN(fallback.getTime()) ? null : fallback;
};

// Formateador de fecha a dd/mm/yyyy para visualización de alta fidelidad incluyendo el día de la semana
export const formatFecha = (fechaStr) => {
  if (!fechaStr) return 'Sin fecha';
  if (typeof fechaStr !== 'string') return String(fechaStr);
  
  let formattedDate = fechaStr;
  if (fechaStr.includes('-')) {
    const parts = fechaStr.split('-');
    formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`; // Convertir a dd/mm/yyyy
  }
  
  return formattedDate; // e.g. "30/05/2026"
};

// Obtener etiqueta legible del día de la semana
export const getDiaSemanaLabel = (fechaStr) => {
  if (!fechaStr || typeof fechaStr !== 'string') return '';
  const dateObj = parseDateString(fechaStr);
  if (!dateObj || isNaN(dateObj.getTime())) return '';
  const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  return dias[dateObj.getDay()];
};

// Auto-formateador de entrada de fecha dd/mm/yyyy para inyección automática de slashes
export const formatDatePickerInput = (value) => {
  const clean = value.replace(/\D/g, ''); // Remover todo lo que no sea dígito
  let formatted = '';
  if (clean.length > 0) {
    formatted += clean.substring(0, 2);
  }
  if (clean.length > 2) {
    formatted += '/' + clean.substring(2, 4);
  }
  if (clean.length > 4) {
    formatted += '/' + clean.substring(4, 8);
  }
  return formatted;
};

// Normalizar campo de catering: soporta string legacy o array nuevo
export const normalizeToArray = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter(v => v && v !== 'Sin definir');
  if (val === 'Sin definir') return [];
  return [val];
};

// Lista de paquetes estándar del parque (se complementará con paquetes de Firestore)
export const paquetesEstandar = [
  'Sin definir', 'Platinum', 'VIP', 'NTP $6299', 'NTP $6100', 'Grupos', 'Evento Privado',
  'Grupos - Paquete A', 'Grupos - Paquete B', 'Grupos - Paquete C'
];

export const staffVendedores = [
  'Sin definir', 'Isaac', 'Jeshua', 'Fernanda', 'David', 'Tania', 'Monserrat', 'Brigitte', 'Javier', 'Valentina', 'Sandy', 'Yunn', 'Redes Sociales'
];

// Nombres de meses en español para filtros
export const mesesNombres = [
  { index: 0, nombre: 'Enero' },
  { index: 1, nombre: 'Febrero' },
  { index: 2, nombre: 'Marzo' },
  { index: 3, nombre: 'Abril' },
  { index: 4, nombre: 'Mayo' },
  { index: 5, nombre: 'Junio' },
  { index: 6, nombre: 'Julio' },
  { index: 7, nombre: 'Agosto' },
  { index: 8, nombre: 'Septiembre' },
  { index: 9, nombre: 'Octubre' },
  { index: 10, nombre: 'Noviembre' },
  { index: 11, nombre: 'Diciembre' }
];

// Obtiene la información del primer abono registrado (o en su defecto fecha de alta/creación)
export const getPrimerAbonoInfo = (ev) => {
  if (!ev) return null;

  // 1. Revisar si hay abonos registrados y localizar el primer abono por fecha más antigua
  if (Array.isArray(ev.abonos) && ev.abonos.length > 0) {
    let primerAbono = null;
    let earliestDate = null;

    for (const ab of ev.abonos) {
      if (ab && ab.fecha) {
        const d = parseDateString(String(ab.fecha).trim());
        if (d && !isNaN(d.getTime())) {
          if (!earliestDate || d.getTime() < earliestDate.getTime()) {
            earliestDate = d;
            primerAbono = ab;
          }
        }
      }
    }

    if (primerAbono && primerAbono.fecha) {
      let fechaStr = String(primerAbono.fecha).trim();
      if (fechaStr.includes('-')) {
        const parts = fechaStr.split('T')[0].split('-');
        if (parts.length === 3) {
          if (parts[0].length === 4) {
            fechaStr = `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
          } else {
            fechaStr = `${parts[0].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[2]}`;
          }
        }
      }
      return {
        fecha: fechaStr,
        monto: parseFloat(primerAbono.monto) || 0,
        metodoPago: primerAbono.metodoPago || '',
        esAbono: true,
        dateObj: earliestDate
      };
    }

    const primer = ev.abonos[0];
    if (primer) {
      return {
        fecha: String(primer.fecha || 'Sin fecha'),
        monto: parseFloat(primer.monto) || 0,
        metodoPago: primer.metodoPago || '',
        esAbono: true,
        dateObj: parseDateString(primer.fecha)
      };
    }
  }

  // 2. Si aún no tiene abonos, usar timestamp de creación
  if (ev.timestamp) {
    const d = new Date(typeof ev.timestamp === 'number' ? ev.timestamp : parseInt(ev.timestamp));
    if (!isNaN(d.getTime())) {
      const pad = (n) => String(n).padStart(2, '0');
      d.setHours(0, 0, 0, 0);
      return {
        fecha: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`,
        monto: 0,
        metodoPago: '',
        esAbono: false,
        dateObj: d
      };
    }
  }

  return null;
};

// Obtiene el objeto Date (medianoche local) de la fecha de reservación / primer abono
export const getPrimerAbonoDateObj = (ev) => {
  const info = getPrimerAbonoInfo(ev);
  if (info && info.dateObj) {
    const d = new Date(info.dateObj);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  return null;
};

// ─── Precios ──────────────────────────────────────────────────────────────────
// Precios que no vienen del catálogo de paquetes. Admin puede cambiarlos (se guardan en
// configuracion/precios); si no hay configuración, se usan estos.
export const PRECIOS_DEFECTO = {
  pastel: { Chico: 699, Grande: 799, Rectangular: 899 },
  adultos: { paquete1: 180, paquete21: 220, paquete22: 220 },
  tacos: { '100 Tacos': 1950, '200 Tacos': 2650, '300 Tacos': 3350 },
  vip: { lj: 899, vd: 999 },
  platinum: { lj: 999, vd: 1099 },
  grupos: { 'Grupos - Paquete A': 280, 'Grupos - Paquete B': 380, 'Grupos - Paquete C': 460 },
  ntp: { 'NTP $6299': 6299, 'NTP $6100': 6100 },
};

// Combina una configuración parcial con los precios por defecto (sección por sección).
export const combinarPrecios = (config) => {
  const res = {};
  Object.keys(PRECIOS_DEFECTO).forEach(seccion => {
    res[seccion] = { ...PRECIOS_DEFECTO[seccion], ...((config && config[seccion]) || {}) };
  });
  return res;
};

const num = (v) => Number(v) || 0;

// Determina si un paquete incluye el pastel de cortesía (sin costo)
export const esPastelIncluido = (paqueteNombre, paqueteDb = null) => {
  if (!paqueteNombre || paqueteNombre === 'Sin definir') return false;
  const pUpper = String(paqueteNombre).toUpperCase();
  // Regla de negocio: VIP y Platinum siempre incluyen pastel, sin importar el paquete específico ni tamaño
  if (pUpper.includes('VIP') || pUpper.includes('PLATINUM')) return true;
  if (pUpper.includes('EVENTO PRIVADO')) return true;
  if (paqueteDb && paqueteDb.incluyePastel) return true;
  return false;
};

// Calcula el costo del pastel (0 si es de cortesía / incluido, o según tamaño si se cobra)
export const calcularPrecioPastel = (pastelSabor, tamañoPastel, paqueteNombre, paqueteDb = null, precios = PRECIOS_DEFECTO) => {
  if (!pastelSabor || pastelSabor === 'Sin definir') return 0;
  if (esPastelIncluido(paqueteNombre, paqueteDb)) return 0;
  return num((precios.pastel || PRECIOS_DEFECTO.pastel)[tamañoPastel]);
};

// Obtiene la configuración de precio de un paquete con fallback para VIP / Platinum / Grupos / NTP
export const getInfoPaquete = (paqueteNombre, fechaStr = '', paquetesFirestore = [], precios = PRECIOS_DEFECTO) => {
  if (!paqueteNombre || paqueteNombre === 'Sin definir') {
    return { precio: 0, tipoCobro: 'total', paqueteDb: null };
  }
  const p = combinarPrecios(precios);

  const list = (paquetesFirestore && paquetesFirestore.length > 0)
    ? paquetesFirestore
    : (((typeof window !== 'undefined' && window.PRODUCTOS_GLOBALES) || []).filter(x => x.area === 'Eventos' || x.categoria === 'Paquetes'));

  const cleanNombre = String(paqueteNombre).trim().toLowerCase();
  const matches = list.filter(x => (x.nombre || '').trim().toLowerCase() === cleanNombre);
  // Si hay más de un producto, preferir aquel con precio > 0 o tipoCobro definido
  const paqueteDb = matches.find(x => (Number(x.precio) > 0) || x.tipoCobro) || matches[0] || null;

  let precio = paqueteDb ? num(paqueteDb.precio) : 0;
  let tipoCobro = paqueteDb?.tipoCobro;

  const pUpper = String(paqueteNombre).toUpperCase();
  const esVip = pUpper.includes('VIP');
  const esPlatinum = pUpper.includes('PLATINUM');

  // Todo paquete VIP o Platinum se cobra SIEMPRE por saltador
  if (esVip || esPlatinum) {
    tipoCobro = 'por_saltador';
  }

  // Si no hay precio en el catálogo o es 0, se usan los precios de respaldo
  if (precio === 0) {
    let esFinDeSemana = true;
    if (fechaStr) {
      const d = parseDateString(fechaStr);
      if (d && !isNaN(d.getTime())) {
        const dia = d.getDay(); // 0: Dom, 1: Lun, ..., 4: Jue, 5: Vie, 6: Sab
        esFinDeSemana = (dia === 0 || dia === 5 || dia === 6);
      }
    }

    if (esPlatinum) {
      if (pUpper.includes('L-J')) precio = num(p.platinum.lj);
      else if (pUpper.includes('V-D')) precio = num(p.platinum.vd);
      else precio = esFinDeSemana ? num(p.platinum.vd) : num(p.platinum.lj);
    } else if (esVip) {
      if (pUpper.includes('L-J')) precio = num(p.vip.lj);
      else if (pUpper.includes('V-D')) precio = num(p.vip.vd);
      else precio = esFinDeSemana ? num(p.vip.vd) : num(p.vip.lj);
    } else if (p.grupos[paqueteNombre] !== undefined) {
      precio = num(p.grupos[paqueteNombre]);
      tipoCobro = 'por_saltador';
    } else if (p.ntp[paqueteNombre] !== undefined) {
      precio = num(p.ntp[paqueteNombre]);
      tipoCobro = 'total';
    }
  }

  return { precio, tipoCobro: tipoCobro || 'total', paqueteDb };
};

// Calcula el costo base del paquete (número de saltadores * precio unitario si es por saltador)
export const calcularCostoBasePaquete = (paqueteNombre, numSaltadores, fechaStr = '', extraJumpers = 0, precioExtraJumper = 0, paquetesFirestore = [], precios = PRECIOS_DEFECTO) => {
  const { precio, tipoCobro } = getInfoPaquete(paqueteNombre, fechaStr, paquetesFirestore, precios);
  return costoBaseConPrecio(precio, tipoCobro, numSaltadores, extraJumpers, precioExtraJumper);
};

const costoBaseConPrecio = (precio, tipoCobro, numSaltadores, extraJumpers, precioExtraJumper) => {
  const saltadoresCount = parseInt(numSaltadores) || 0;
  if (tipoCobro === 'por_saltador') {
    return saltadoresCount * precio;
  }
  const extraCount = parseInt(extraJumpers) || 0;
  const precioExtra = parseFloat(precioExtraJumper) || 0;
  return precio + (extraCount * precioExtra);
};

const tienePrecioManual = (ev) =>
  ev.precioBaseManual !== undefined && ev.precioBaseManual !== null && ev.precioBaseManual !== '';

// Precio por saltador escrito a mano (opción "Nombre a elegir manualmente").
export const PAQUETE_MANUAL = 'Otro (Elegir manualmente)';
const tienePrecioSaltadorManual = (ev) =>
  ev.precioSaltadorManual !== undefined && ev.precioSaltadorManual !== null && ev.precioSaltadorManual !== '';

// Precio del paquete que aplica a una reservación: el congelado al venderla (si sigue con el
// mismo paquete) o el del catálogo actual (eventos viejos o si se cambió de paquete).
const infoPaqueteDeEvento = (ev, paquetesFirestore, precios) => {
  // Paquete con nombre escrito a mano y precio por saltador escrito a mano.
  if (tienePrecioSaltadorManual(ev)) {
    return { precio: num(ev.precioSaltadorManual), tipoCobro: 'por_saltador', paqueteDb: null, congelado: false };
  }
  const congelado = ev.preciosCongelados?.paquete;
  if (congelado && congelado.nombre === ev.paquete) {
    return {
      precio: num(congelado.precio),
      tipoCobro: congelado.tipoCobro || 'total',
      paqueteDb: { incluyePastel: !!congelado.incluyePastel },
      congelado: true,
    };
  }
  return { ...getInfoPaquete(ev.paquete, ev.fecha, paquetesFirestore, precios), congelado: false };
};

// Desglose completo del costo de una reservación. ÚNICO lugar donde se calcula el dinero de un
// evento: lo usan el formulario, la edición, los abonos, las métricas, los reportes y el PDF.
export const calcularDesglose = (ev, paquetesFirestore = [], preciosActuales = PRECIOS_DEFECTO) => {
  const vacio = { base: 0, precioUnitario: 0, tipoCobro: 'total', baseManual: false, congelado: false, extras: 0, decoracion: 0, pastel: 0, pastelIncluido: false, adultos1: 0, adultos21: 0, adultos22: 0, tacos: 0, comidaAdultos: 0, total: 0, paqueteDb: null };
  if (!ev) return vacio;

  // Si la reservación congeló sus precios al venderse, se usan esos y no los actuales.
  const fc = ev.preciosCongelados;
  const precios = fc
    ? combinarPrecios({ ...combinarPrecios(preciosActuales), pastel: fc.pastel, adultos: fc.adultos, tacos: fc.tacos })
    : combinarPrecios(preciosActuales);

  const info = infoPaqueteDeEvento(ev, paquetesFirestore, precios);
  const baseManual = tienePrecioManual(ev);
  const base = baseManual
    ? (parseFloat(ev.precioBaseManual) || 0)
    : costoBaseConPrecio(info.precio, info.tipoCobro, ev.saltadores, ev.saltadoresExtra, ev.precioSaltadorExtra);

  const extras = ev.extras ? ev.extras.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0) : 0;
  const decoracion = (ev.decoracionTipo === 'Personalizada') ? (parseFloat(ev.decoracionMonto) || 0) : 0;

  const pastelIncluido = esPastelIncluido(ev.paquete, info.paqueteDb);
  const pastel = calcularPrecioPastel(ev.pastel, ev.tamañoPastel, ev.paquete, info.paqueteDb, precios);

  // Paquetes de comida para adultos
  const adultos1 = (parseInt(ev.adultosPaquete1) || 0) * num(precios.adultos.paquete1);
  const adultos21 = (parseInt(ev.adultosPaquete21) || 0) * num(precios.adultos.paquete21);
  const adultos22 = (parseInt(ev.adultosPaquete22) || 0) * num(precios.adultos.paquete22);
  const tacos = precios.tacos[ev.adultosPaquete3] !== undefined
    ? (parseInt(ev.adultosPaquete3Qty) || 1) * num(precios.tacos[ev.adultosPaquete3])
    : 0;
  const comidaAdultos = adultos1 + adultos21 + adultos22 + tacos;

  return {
    base, precioUnitario: info.precio, tipoCobro: info.tipoCobro, baseManual, congelado: info.congelado,
    extras, decoracion, pastel, pastelIncluido,
    adultos1, adultos21, adultos22, tacos, comidaAdultos,
    total: base + extras + decoracion + pastel + comidaAdultos,
    paqueteDb: info.paqueteDb,
  };
};

// Total de una reservación (ver calcularDesglose).
export const calcularTotalVenta = (ev, paquetesFirestore = [], precios = PRECIOS_DEFECTO) =>
  calcularDesglose(ev, paquetesFirestore, precios).total;

// Precios a guardar en la reservación al crearla o al cambiarle el paquete, para que un cambio
// posterior en el catálogo no altere lo ya vendido.
export const congelarPrecios = (ev, paquetesFirestore = [], precios = PRECIOS_DEFECTO) => {
  const p = combinarPrecios(precios);
  const info = tienePrecioSaltadorManual(ev)
    ? { precio: num(ev.precioSaltadorManual), tipoCobro: 'por_saltador', paqueteDb: null }
    : getInfoPaquete(ev.paquete, ev.fecha, paquetesFirestore, p);
  return {
    paquete: {
      nombre: ev.paquete || '',
      precio: info.precio,
      tipoCobro: info.tipoCobro,
      incluyePastel: esPastelIncluido(ev.paquete, info.paqueteDb),
    },
    pastel: p.pastel,
    adultos: p.adultos,
    tacos: p.tacos,
    congeladoEn: Date.now(),
  };
};

// Al editar: si la reservación ya tenía precios congelados y sigue con el mismo paquete, se
// conservan; si cambió de paquete (o es un evento viejo sin congelar), se congelan los actuales.
export const preciosParaGuardar = (evNuevo, evAnterior, paquetesFirestore = [], precios = PRECIOS_DEFECTO) => {
  const anterior = evAnterior?.preciosCongelados;
  if (anterior && anterior.paquete?.nombre === evNuevo.paquete) return anterior;
  return congelarPrecios(evNuevo, paquetesFirestore, precios);
};

// Auxiliares para clasificación y visualización por Tipo de Evento / Paquete
export const getTipoEventoFamilia = (paquete) => {
  if (!paquete || paquete.trim() === '' || paquete === 'Sin definir') {
    return 'Sin definir';
  }
  const p = paquete.trim();
  const upper = p.toUpperCase();

  if (upper.includes('VIP')) return 'VIP';
  if (upper.includes('PLATINUM')) return 'Platinum';
  if (upper.includes('8390') || upper.includes('8,390')) return 'Fiesta $8,390';
  if (upper.includes('7590') || upper.includes('7,590')) return 'Paquete $7,590';
  if (upper.includes('6299') || upper.includes('6,299')) return 'NTP $6,299';
  if (upper.includes('6550') || upper.includes('6,550') || upper.includes('6650') || upper.includes('6,650') || upper.includes('6555') || upper.includes('6,555')) {
    return 'Paquete $6,550 / $6,650';
  }
  if (upper.includes('6100') || upper.includes('6,100')) return 'NTP $6,100';
  if (upper.includes('4690') || upper.includes('4,690')) return 'Fiesta $4,690';
  if (upper.includes('9900') || upper.includes('9,900')) return 'Paquete $9,900';
  if (upper.includes('GRUPO')) return 'Grupos';
  if (upper.includes('EVENTO PRIVADO') || upper.includes('PRIVADO')) return 'Evento Privado';
  if (upper.includes('PROMOC') || upper.includes('DAY PASS') || upper.includes(' DP') || upper.includes('DIA DEL NIÑO') || upper.includes('250')) {
    return 'Promociones / Cortesías';
  }
  if (upper.includes('CORPORATIVO')) return 'Corporativo';
  if (upper.includes('PERSONALIZADO')) return 'Personalizado';

  return p;
};

export const getTipoIcon = (tipo) => {
  const upper = (tipo || '').toUpperCase();
  if (upper.includes('VIP')) return '👑';
  if (upper.includes('PLATINUM')) return '⭐';
  if (upper.includes('8390') || upper.includes('8,390')) return '🎈';
  if (upper.includes('7590') || upper.includes('7,590')) return '🎁';
  if (upper.includes('6299') || upper.includes('6,299')) return '🎪';
  if (upper.includes('6550') || upper.includes('6,550') || upper.includes('6650')) return '🎂';
  if (upper.includes('6100') || upper.includes('6,100')) return '🎉';
  if (upper.includes('4690') || upper.includes('4,690')) return '🍕';
  if (upper.includes('9900') || upper.includes('9,900')) return '💎';
  if (upper.includes('GRUPO')) return '👥';
  if (upper.includes('PRIVADO')) return '🔒';
  if (upper.includes('PROMOC') || upper.includes('DAY PASS') || upper.includes('CORTES')) return '🏷️';
  if (upper.includes('CORPORATIVO')) return '🏢';
  if (upper.includes('PERSONALIZADO')) return '🛠️';
  if (upper.includes('SIN DEFINIR')) return '❓';
  return '📦';
};
