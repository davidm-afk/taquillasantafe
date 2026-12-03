import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Sidebar from '../components/Sidebar';
import ArqueoModal from '../components/ArqueoModal';
import OrdenarPaquetesModal from '../components/OrdenarPaquetesModal';
import { useProductos } from '../context/ProductosContext';
import { useAuth } from '../context/AuthContext';
import { db } from '../config/firebase';
import { collection, addDoc, onSnapshot, query, doc, updateDoc, deleteDoc } from 'firebase/firestore';

// Escapa texto antes de meterlo en el HTML de los recibos que se abren en otra ventana.
// Sin esto, un nombre de cliente con código (<script>, <img onerror>) se ejecutaba al imprimir.
const escaparHtml = (valor) => String(valor ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const escaparTextos = (obj) => Object.fromEntries(
  Object.entries(obj || {}).map(([k, v]) => [k, typeof v === 'string' ? escaparHtml(v) : v])
);

// Auxiliar: Analizar cadenas de fecha en ambos formatos (dd/mm/yyyy o yyyy-mm-dd o ISO)
const parseDateString = (fechaStr) => {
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
const formatFecha = (fechaStr) => {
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
const getDiaSemanaLabel = (fechaStr) => {
  if (!fechaStr || typeof fechaStr !== 'string') return '';
  const dateObj = parseDateString(fechaStr);
  if (!dateObj || isNaN(dateObj.getTime())) return '';
  const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  return dias[dateObj.getDay()];
};

// Auto-formateador de entrada de fecha dd/mm/yyyy para inyección automática de slashes
const formatDatePickerInput = (value) => {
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
const normalizeToArray = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter(v => v && v !== 'Sin definir');
  if (val === 'Sin definir') return [];
  return [val];
};

// Lista de paquetes estándar del parque (se complementará con paquetes de Firestore)
const paquetesEstandar = [
  'Sin definir', 'Platinum', 'VIP', 'NTP $6299', 'NTP $6100', 'Grupos', 'Evento Privado',
  'Grupos - Paquete A', 'Grupos - Paquete B', 'Grupos - Paquete C'
];

const staffVendedores = [
  'Sin definir', 'Isaac', 'Jeshua', 'Fernanda', 'David', 'Tania', 'Monserrat', 'Brigitte', 'Javier', 'Valentina', 'Sandy', 'Yunn', 'Redes Sociales'
];

// Nombres de meses en español para filtros
const mesesNombres = [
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
const getPrimerAbonoInfo = (ev) => {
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
const getPrimerAbonoDateObj = (ev) => {
  const info = getPrimerAbonoInfo(ev);
  if (info && info.dateObj) {
    const d = new Date(info.dateObj);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  return null;
};

// Determina si un paquete incluye el pastel de cortesía (sin costo)
const esPastelIncluido = (paqueteNombre, paqueteDb = null) => {
  if (!paqueteNombre || paqueteNombre === 'Sin definir') return false;
  const pUpper = String(paqueteNombre).toUpperCase();
  // Regla de negocio: VIP y Platinum siempre incluyen pastel, sin importar el paquete específico ni tamaño
  if (pUpper.includes('VIP') || pUpper.includes('PLATINUM')) return true;
  if (pUpper.includes('EVENTO PRIVADO')) return true;
  if (paqueteDb && paqueteDb.incluyePastel) return true;
  return false;
};

// Calcula el costo del pastel (0 si es de cortesía / incluido, o según tamaño si se cobra)
const calcularPrecioPastel = (pastelSabor, tamañoPastel, paqueteNombre, paqueteDb = null) => {
  if (!pastelSabor || pastelSabor === 'Sin definir') return 0;
  if (esPastelIncluido(paqueteNombre, paqueteDb)) return 0;
  
  if (tamañoPastel === 'Chico') return 699;
  if (tamañoPastel === 'Grande') return 799;
  if (tamañoPastel === 'Rectangular') return 899;
  return 0;
};

// Obtiene la configuración de precio de un paquete con fallback inteligente para VIP / Platinum / Grupos
const getInfoPaquete = (paqueteNombre, fechaStr = '', paquetesFirestore = []) => {
  if (!paqueteNombre || paqueteNombre === 'Sin definir') {
    return { precio: 0, tipoCobro: 'total', paqueteDb: null };
  }

  const list = (paquetesFirestore && paquetesFirestore.length > 0)
    ? paquetesFirestore
    : ((window.PRODUCTOS_GLOBALES || []).filter(p => p.area === 'Eventos' || p.categoria === 'Paquetes'));

  const cleanNombre = String(paqueteNombre).trim().toLowerCase();
  const matches = list.filter(p => (p.nombre || '').trim().toLowerCase() === cleanNombre);
  // Si hay más de un producto, preferir aquel con precio > 0 o tipoCobro definido
  const paqueteDb = matches.find(p => (Number(p.precio) > 0) || p.tipoCobro) || matches[0] || null;

  let precio = paqueteDb ? (Number(paqueteDb.precio) || 0) : 0;
  let tipoCobro = paqueteDb?.tipoCobro;

  const pUpper = String(paqueteNombre).toUpperCase();
  const esVip = pUpper.includes('VIP');
  const esPlatinum = pUpper.includes('PLATINUM');

  // Todo paquete VIP o Platinum se cobra SIEMPRE por saltador
  if (esVip || esPlatinum) {
    tipoCobro = 'por_saltador';
  }

  // Si no hay precio en DB o es 0, aplicar precios oficiales de catálogo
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
      if (pUpper.includes('L-J')) precio = 999;
      else if (pUpper.includes('V-D')) precio = 1099;
      else precio = esFinDeSemana ? 1099 : 999;
    } else if (esVip) {
      if (pUpper.includes('L-J')) precio = 899;
      else if (pUpper.includes('V-D')) precio = 999;
      else precio = esFinDeSemana ? 999 : 899;
    } else if (paqueteNombre === 'Grupos - Paquete A') {
      precio = 280;
      tipoCobro = 'por_saltador';
    } else if (paqueteNombre === 'Grupos - Paquete B') {
      precio = 380;
      tipoCobro = 'por_saltador';
    } else if (paqueteNombre === 'Grupos - Paquete C') {
      precio = 460;
      tipoCobro = 'por_saltador';
    } else if (paqueteNombre === 'NTP $6299') {
      precio = 6299;
      tipoCobro = 'total';
    } else if (paqueteNombre === 'NTP $6100') {
      precio = 6100;
      tipoCobro = 'total';
    }
  }

  return { precio, tipoCobro: tipoCobro || 'total', paqueteDb };
};

// Calcula el costo base del paquete (número de saltadores * precio unitario si es por saltador)
const calcularCostoBasePaquete = (paqueteNombre, numSaltadores, fechaStr = '', extraJumpers = 0, precioExtraJumper = 0, paquetesFirestore = []) => {
  const { precio, tipoCobro } = getInfoPaquete(paqueteNombre, fechaStr, paquetesFirestore);
  const saltadoresCount = parseInt(numSaltadores) || 0;

  if (tipoCobro === 'por_saltador') {
    return saltadoresCount * precio;
  } else {
    const extraCount = parseInt(extraJumpers) || 0;
    const precioExtra = parseFloat(precioExtraJumper) || 0;
    return precio + (extraCount * precioExtra);
  }
};

// Estimación de recaudación contable (incluyendo extras, decoración y precio base manual)
const calcularTotalVenta = (ev, paquetesFirestore = []) => {
  if (!ev) return 0;
  let totalBase = 0;
  if (ev.precioBaseManual !== undefined && ev.precioBaseManual !== null && ev.precioBaseManual !== '') {
    totalBase = parseFloat(ev.precioBaseManual) || 0;
  } else {
    totalBase = calcularCostoBasePaquete(
      ev.paquete,
      ev.saltadores,
      ev.fecha,
      ev.saltadoresExtra,
      ev.precioSaltadorExtra,
      paquetesFirestore
    );
  }

  const totalExtras = ev.extras ? ev.extras.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0) : 0;
  const totalDecoracion = (ev.decoracionTipo === 'Personalizada') ? (parseFloat(ev.decoracionMonto) || 0) : 0;

  // Calcular precio del pastel (VIP y Platinum incluyen pastel sin importar tamaño)
  const infoP = getInfoPaquete(ev.paquete, ev.fecha, paquetesFirestore);
  const totalPastel = calcularPrecioPastel(ev.pastel, ev.tamañoPastel, ev.paquete, infoP.paqueteDb);

  // PAQUETES DE COMIDA PARA ADULTOS
  const costPaquete1 = (parseInt(ev.adultosPaquete1) || 0) * 180;
  const costPaquete21 = (parseInt(ev.adultosPaquete21) || 0) * 220;
  const costPaquete22 = (parseInt(ev.adultosPaquete22) || 0) * 220;
  let costPaquete3 = 0;
  if (ev.adultosPaquete3 === '100 Tacos') costPaquete3 = (parseInt(ev.adultosPaquete3Qty) || 1) * 1950;
  else if (ev.adultosPaquete3 === '200 Tacos') costPaquete3 = (parseInt(ev.adultosPaquete3Qty) || 1) * 2650;
  else if (ev.adultosPaquete3 === '300 Tacos') costPaquete3 = (parseInt(ev.adultosPaquete3Qty) || 1) * 3350;

  return totalBase + totalExtras + totalDecoracion + totalPastel + costPaquete1 + costPaquete21 + costPaquete22 + costPaquete3;
};

const Eventos = () => {
  const { user } = useAuth();
  const [showArqueo, setShowArqueo] = useState(false);
  
  // Paquetes de Firestore (inventario administrable)
  const { getActivos } = useProductos();
  const paquetesFirestore = getActivos('Eventos') || [];

  // Mantener window.PRODUCTOS_GLOBALES actualizado para cálculos síncronos
  useEffect(() => {
    if (paquetesFirestore.length > 0) {
      window.PRODUCTOS_GLOBALES = window.PRODUCTOS_GLOBALES || [];
      paquetesFirestore.forEach(p => {
        const idx = window.PRODUCTOS_GLOBALES.findIndex(x => x.id === p.id);
        if (idx >= 0) window.PRODUCTOS_GLOBALES[idx] = p;
        else window.PRODUCTOS_GLOBALES.push(p);
      });
    }
  }, [paquetesFirestore]);

  // Combinar nombres de paquetes de Firestore con los estándares para compatibilidad
  const todosPaquetes = ['Sin definir', ...paquetesFirestore.map(p => p.nombre), 'Otro (Elegir manualmente)'];

  // Tab activa dentro del formulario de creación
  const [formTab, setFormTab] = useState('cliente');
  
  // Estados para el formulario de nueva reservación (18 campos opcionales)
  const [cliente, setCliente] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [codigoPostal, setCodigoPostal] = useState('');
  
  const [fecha, setFecha] = useState(''); // Representado como dd/mm/yyyy
  const [festejado, setFestejado] = useState('');
  const [adultos, setAdultos] = useState('');
  const [saltadores, setSaltadores] = useState('');
  const [paquete, setPaquete] = useState('Sin definir');
  const [customPaquete, setCustomPaquete] = useState(''); // Estado para paquete manual
  const [espacio, setEspacio] = useState('Sin definir'); // Espacio designado
  
  const [alimentos, setAlimentos] = useState([]);
  const [pizza, setPizza] = useState([]);
  const [pizzaMitad1, setPizzaMitad1] = useState('Pepperoni');
  const [pizzaMitad2, setPizzaMitad2] = useState('Queso');
  const [agua, setAgua] = useState([]);
  const [pastel, setPastel] = useState('Sin definir');
  
  const [horaLlegada, setHoraLlegada] = useState('');
  const [horaSalida, setHoraSalida] = useState(''); // Hora de salida
  
  // Estados para Conceptos Extras del Formulario de Creación
  const [extrasForm, setExtrasForm] = useState([]);
  const [nuevoExtraConceptoForm, setNuevoExtraConceptoForm] = useState('');
  const [nuevoExtraMontoForm, setNuevoExtraMontoForm] = useState('');
  const [horaGlow, setHoraGlow] = useState('');
  const [horaAlimentos, setHoraAlimentos] = useState('');
  const [horaPastel, setHoraPastel] = useState('');
  
  // Nuevos Estados para Vendedor, Decoración y Piñata
  const [vendedor, setVendedor] = useState('');
  const [decoracionTipo, setDecoracionTipo] = useState('No incluye');
  const [decoracionConcepto, setDecoracionConcepto] = useState('');
  const [decoracionMonto, setDecoracionMonto] = useState('');
  const [horaPinata, setHoraPinata] = useState('');
  const [cronogramaExtraForm, setCronogramaExtraForm] = useState([]);
  const [adultosPaquete1, setAdultosPaquete1] = useState('');
  const [adultosPaquete21, setAdultosPaquete21] = useState('');
  const [adultosPaquete22, setAdultosPaquete22] = useState('');
  const [adultosPaquete3, setAdultosPaquete3] = useState('Sin definir');
  const [adultosPaquete3Qty, setAdultosPaquete3Qty] = useState('');
  const [tamañoPastel, setTamañoPastel] = useState('');
  const [notasExtra, setNotasExtra] = useState([]);
  const [nuevaNota, setNuevaNota] = useState('');
  
  // Estados para precio base manual y extras
  const [isEditingPrecioBase, setIsEditingPrecioBase] = useState(false);
  const [manualPrecioBase, setManualPrecioBase] = useState('');
  const [tempPrecioBase, setTempPrecioBase] = useState('');
  const [saltadoresExtra, setSaltadoresExtra] = useState('');
  const [precioSaltadorExtra, setPrecioSaltadorExtra] = useState('');

  // Listado de reservaciones y estado de carga
  const [eventosReservados, setEventosReservados] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Reservación seleccionada para edición
  const [editingReservacion, setEditingReservacion] = useState(null);

  // Reservación seleccionada para abonos/pagos parciales
  const [abonosReservacion, setAbonosReservacion] = useState(null);

  // Estado para la simulación del Calendario estilo Google Calendar
  const [showCalendar, setShowCalendar] = useState(false);
  const [calendarDate, setCalendarDate] = useState(new Date());

  // Estado para la búsqueda de eventos
  const [searchTerm, setSearchTerm] = useState('');

  // Estado para modal de búsqueda y gestión de eventos por vendedor
  const [showVendedorModal, setShowVendedorModal] = useState(false);
  // Estado para modal de búsqueda y gestión de eventos por tipo de paquete
  const [showTipoModal, setShowTipoModal] = useState(false);
  // Estado para modal de reordenamiento de paquetes
  const [showOrdenarModal, setShowOrdenarModal] = useState(false);

  // Estados para filtrar las métricas por período (día seleccionado, semana actual, mes actual o todo)
  const [metricPeriod, setMetricPeriod] = useState('mes'); // 'dia', 'semana', 'mes', 'todos'
  const [metricDate, setMetricDate] = useState(() => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  });

  // Estado para la ficha A4 de reservación a imprimir
  const [printReservacionData, setPrintReservacionData] = useState(null);

  const handlePrintReservacion = (ev) => {
    setPrintReservacionData(ev);
    setTimeout(() => {
      document.body.classList.add('print-reservation');
      window.print();
      document.body.classList.remove('print-reservation');
      setPrintReservacionData(null);
    }, 200);
  };

  // Escuchar reservaciones en tiempo real desde Firestore
  useEffect(() => {
    const q = query(collection(db, 'reservaciones'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      // Ordenar por fecha (más próxima primero)
      docs.sort((a, b) => {
        if (!a.fecha) return 1;
        if (!b.fecha) return -1;
        return new Date(a.fecha) - new Date(b.fecha);
      });
      setEventosReservados(docs);
      setLoading(false);
    }, (err) => {
      console.error("Firestore Error:", err);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleCrearEvento = async (e) => {
    e.preventDefault();
    if (!cliente.trim()) {
      alert("Por favor ingresa al menos el nombre del cliente para identificar la reservación.");
      return;
    }

    let fechaDb = '';
    if (fecha.trim()) {
      // Validación del Formato dd/mm/yyyy
      const dateRegex = /^\d{2}\/\d{2}\/\d{4}$/;
      if (!dateRegex.test(fecha.trim())) {
        alert("Por favor ingresa la fecha en formato DD/MM/YYYY (ejemplo: 30/05/2026).");
        return;
      }
      // Convertir de dd/mm/yyyy a yyyy-mm-dd para ordenación cronológica perfecta en Firestore
      const parts = fecha.trim().split('/');
      fechaDb = `${parts[2]}-${parts[1]}-${parts[0]}`;
    }

    // Validación Anti-Empalme para espacios designados (excepto Cafetería y Sin definir) en el mismo día
    if (fechaDb && espacio && espacio !== 'Sin definir' && espacio !== 'Cafeteria') {
      const espacioOcupado = eventosReservados.some(ev => ev.fecha === fechaDb && ev.espacio === espacio);
      if (espacioOcupado) {
        alert(`⚠️ ADVERTENCIA: El espacio "${espacio}" ya se encuentra ocupado/reservado para el día ${fecha}. Por favor selecciona otro espacio o cambia la fecha.`);
        return;
      }
    }

    const finalPaquete = paquete === 'Otro (Elegir manualmente)' ? customPaquete.trim() : paquete;

    const reservacionData = {
      cliente: cliente.trim(),
      telefono: telefono.trim(),
      email: email.trim(),
      codigoPostal: codigoPostal.trim(),
      fecha: fechaDb,
      festejado: festejado.trim(),
      adultos: parseInt(adultos) || 0,
      saltadores: parseInt(saltadores) || 0,
      paquete: finalPaquete,
      espacio: espacio,
      alimentos: alimentos,
      pizza: pizza.map(p => p === 'Mitad y Mitad' ? `Mitad y Mitad (${pizzaMitad1} / ${pizzaMitad2})` : p),
      pizzaMitad1: pizza.includes('Mitad y Mitad') ? pizzaMitad1 : '',
      pizzaMitad2: pizza.includes('Mitad y Mitad') ? pizzaMitad2 : '',
      agua: agua,
      pastel: pastel,
      horaLlegada: horaLlegada,
      horaSalida: horaSalida,
      horaGlow: horaGlow,
      horaAlimentos: horaAlimentos,
      horaPastel: horaPastel,
      estado: "Pendiente",
      extras: extrasForm, // Guardar extras locales
      abonos: [], // Inicializar abonos vacíos
      vendedor: vendedor.trim(),
      decoracionTipo: decoracionTipo,
      decoracionConcepto: decoracionTipo === 'Personalizada' ? decoracionConcepto.trim() : '',
      decoracionMonto: decoracionTipo === 'Personalizada' ? (parseFloat(decoracionMonto) || 0) : 0,
      horaPinata: horaPinata,
      cronogramaExtra: cronogramaExtraForm,
      adultosPaquete1: parseInt(adultosPaquete1) || 0,
      adultosPaquete21: parseInt(adultosPaquete21) || 0,
      adultosPaquete22: parseInt(adultosPaquete22) || 0,
      adultosPaquete3: adultosPaquete3,
      adultosPaquete3Qty: adultosPaquete3 !== 'Sin definir' ? (parseInt(adultosPaquete3Qty) || 1) : 0,
      tamañoPastel: tamañoPastel,
      notasExtra: notasExtra,
      precioBaseManual: manualPrecioBase !== '' ? (parseFloat(manualPrecioBase) || 0) : null,
      saltadoresExtra: parseInt(saltadoresExtra) || 0,
      precioSaltadorExtra: parseFloat(precioSaltadorExtra) || 0,
      timestamp: Date.now()
    };

    // Asignar costo total calculado a la reservación
    reservacionData.costoTotal = calcularTotalVenta(reservacionData, paquetesFirestore);

    try {
      await addDoc(collection(db, 'reservaciones'), reservacionData);
      
      // Limpiar estados
      setCliente('');
      setTelefono('');
      setEmail('');
      setCodigoPostal('');
      setFecha('');
      setFestejado('');
      setAdultos('');
      setSaltadores('');
      setPaquete('Sin definir');
      setCustomPaquete('');
      setEspacio('Sin definir');
      setAlimentos([]);
      setPizza([]);
      setPizzaMitad1('Pepperoni');
      setPizzaMitad2('Queso');
      setAgua([]);
      setPastel('Sin definir');
      setHoraLlegada('');
      setHoraSalida('');
      setHoraGlow('');
      setHoraAlimentos('');
      setHoraPastel('');
      setVendedor('');
      setDecoracionTipo('No incluye');
      setDecoracionConcepto('');
      setDecoracionMonto('');
      setHoraPinata('');
      setCronogramaExtraForm([]);
      setAdultosPaquete1('');
      setAdultosPaquete21('');
      setAdultosPaquete22('');
      setAdultosPaquete3('Sin definir');
      setAdultosPaquete3Qty('');
      setTamañoPastel('');
      setNotasExtra([]);
      setNuevaNota('');
      setIsEditingPrecioBase(false);
      setManualPrecioBase('');
      setTempPrecioBase('');
      setSaltadoresExtra('');
      setPrecioSaltadorExtra('');
      setExtrasForm([]); // Limpiar extras
      setNuevoExtraConceptoForm('');
      setNuevoExtraMontoForm('');
      
      setFormTab('cliente'); // Regresar a la primera pestaña
      alert("¡Reservación agregada con éxito!");
    } catch (err) {
      console.error("Error creating reservation:", err);
      alert("Error al conectar con la base de datos.");
    }
  };

  // Convertir fecha de UI a formato apto para cálculo de precio (yyyy-mm-dd)
  const getFechaCalculo = () => {
    if (!fecha) return '';
    const dateRegex = /^\d{2}\/\d{2}\/\d{4}$/;
    if (!dateRegex.test(fecha.trim())) return '';
    const parts = fecha.trim().split('/');
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  };

  // Precio dinámico en el formulario de creación (base + extras + decoración + base manual)
  const infoPaqueteForm = getInfoPaquete(paquete, getFechaCalculo(), paquetesFirestore);
  const precioFormularioBase = (manualPrecioBase !== '' && manualPrecioBase !== null && manualPrecioBase !== undefined)
    ? (parseFloat(manualPrecioBase) || 0)
    : calcularCostoBasePaquete(paquete, saltadores, getFechaCalculo(), saltadoresExtra, precioSaltadorExtra, paquetesFirestore);

  const totalExtrasForm = extrasForm.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0);
  const totalDecoracionForm = (decoracionTipo === 'Personalizada') ? (parseFloat(decoracionMonto) || 0) : 0;
  const finalBaseForm = precioFormularioBase;

  // Calcular precio del pastel en el formulario (VIP y Platinum siempre incluyen pastel sin costo)
  const totalPastelForm = calcularPrecioPastel(pastel, tamañoPastel, paquete, infoPaqueteForm.paqueteDb);

  const costPaquete1Form = (parseInt(adultosPaquete1) || 0) * 180;
  const costPaquete21Form = (parseInt(adultosPaquete21) || 0) * 220;
  const costPaquete22Form = (parseInt(adultosPaquete22) || 0) * 220;
  let costPaquete3Form = 0;
  if (adultosPaquete3 === '100 Tacos') costPaquete3Form = (parseInt(adultosPaquete3Qty) || 1) * 1950;
  else if (adultosPaquete3 === '200 Tacos') costPaquete3Form = (parseInt(adultosPaquete3Qty) || 1) * 2650;
  else if (adultosPaquete3 === '300 Tacos') costPaquete3Form = (parseInt(adultosPaquete3Qty) || 1) * 3350;

  const precioFormulario = finalBaseForm + totalExtrasForm + totalDecoracionForm + totalPastelForm + costPaquete1Form + costPaquete21Form + costPaquete22Form + costPaquete3Form;

  // Obtener reservaciones filtradas por período para las tarjetas de métricas
  const getFilteredEventsForMetrics = () => {
    if (metricPeriod === 'todos') {
      return eventosReservados;
    }
    
    if (metricPeriod === 'dia') {
      return eventosReservados.filter(ev => ev.fecha === metricDate);
    }
    
    if (metricPeriod === 'semana') {
      const start = new Date();
      const day = start.getDay();
      const diffToMonday = start.getDate() - day + (day === 0 ? -6 : 1);
      start.setDate(diffToMonday);
      start.setHours(0, 0, 0, 0);
      
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);
      
      return eventosReservados.filter(ev => {
        const evDate = parseDateString(ev.fecha);
        return evDate && evDate >= start && evDate <= end;
      });
    }
    
    if (metricPeriod === 'mes') {
      const start = new Date();
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
      
      const end = new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59, 999);
      
      return eventosReservados.filter(ev => {
        const evDate = parseDateString(ev.fecha);
        return evDate && evDate >= start && evDate <= end;
      });
    }

    if (metricPeriod === 'mes_proximo') {
      const start = new Date();
      const nextMonthStart = new Date(start.getFullYear(), start.getMonth() + 1, 1, 0, 0, 0, 0);
      const nextMonthEnd = new Date(start.getFullYear(), start.getMonth() + 2, 0, 23, 59, 59, 999);
      
      return eventosReservados.filter(ev => {
        const evDate = parseDateString(ev.fecha);
        return evDate && evDate >= nextMonthStart && evDate <= nextMonthEnd;
      });
    }
    
    return eventosReservados;
  };
  
  const metricEvents = getFilteredEventsForMetrics();

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar area="Eventos" />
      
      <div style={{ flex: 1, padding: '20px 20px 20px 0', display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div>
            <h1 className="text-gradient-blue" style={{ margin: '0 0 5px 0', fontSize: '2.2rem' }}>Eventos & Fiestas</h1>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Gestión y Reservaciones Especiales • Sucursal Santa Fe</p>
          </div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="neu-button"
              style={{ 
                padding: '12px 20px', 
                fontSize: '1rem', 
                fontWeight: 'bold', 
                color: 'var(--accent-blue)', 
                height: '46px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                cursor: 'pointer'
              }}
              onClick={() => setShowVendedorModal(true)}
              title="Buscar y filtrar eventos por vendedor"
            >
              👤 Eventos por Vendedor
            </button>
            <button
              type="button"
              className="neu-button"
              style={{ 
                padding: '12px 20px', 
                fontSize: '1rem', 
                fontWeight: 'bold', 
                color: 'var(--accent-blue)', 
                height: '46px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                cursor: 'pointer'
              }}
              onClick={() => setShowTipoModal(true)}
              title="Buscar y filtrar ventas de eventos por tipo de paquete (VIP, Platinum, 8390, etc.)"
            >
              🏷️ Eventos por Tipo
            </button>
            <button
              type="button"
              className="neu-button"
              style={{ 
                padding: '12px 20px', 
                fontSize: '1rem', 
                fontWeight: 'bold', 
                color: 'var(--accent-blue)', 
                height: '46px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                cursor: 'pointer'
              }}
              onClick={() => setShowOrdenarModal(true)}
              title="Decidir el orden en que aparecen los paquetes en las listas desplegables"
            >
              ↕️ Ordenar Paquetes
            </button>
            <button
              type="button"
              className="neu-button"
              style={{ 
                padding: '12px 22px', 
                fontSize: '1rem', 
                fontWeight: 'bold', 
                color: 'var(--accent-blue)', 
                height: '46px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                cursor: 'pointer'
              }}
              onClick={() => setShowArqueo(true)}
            >
              ⚖️ Arqueo de Caja
            </button>
            <button
              type="button"
              className="neu-button"
              style={{ 
                padding: '12px 28px', 
                fontSize: '1rem', 
                fontWeight: 'bold', 
                color: 'var(--accent-blue)', 
                minWidth: '200px', 
                height: '46px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                cursor: 'pointer'
              }}
              onClick={() => setShowCalendar(true)}
            >
              📅 Calendario
            </button>
          </div>
        </div>

        {/* Filtro de Período para Métricas */}
        <div className="neu-box" style={{ padding: '15px 20px', marginBottom: '25px', display: 'flex', gap: '20px', alignItems: 'center', flexWrap: 'wrap', background: 'var(--bg-color)', borderRadius: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>📍 MOSTRAR RESUMEN POR:</span>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={metricPeriod === 'dia' ? 'neu-button' : 'neu-box'}
                onClick={() => setMetricPeriod('dia')}
                style={{ padding: '8px 16px', fontSize: '0.78rem', fontWeight: 'bold', border: metricPeriod === 'dia' ? '2px solid var(--accent-blue)' : 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
              >
                📅 Día Estimado
              </button>
              <button
                type="button"
                className={metricPeriod === 'semana' ? 'neu-button' : 'neu-box'}
                onClick={() => setMetricPeriod('semana')}
                style={{ padding: '8px 16px', fontSize: '0.78rem', fontWeight: 'bold', border: metricPeriod === 'semana' ? '2px solid var(--accent-blue)' : 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
              >
                🗓️ Semana Actual
              </button>
              <button
                type="button"
                className={metricPeriod === 'mes' ? 'neu-button' : 'neu-box'}
                onClick={() => setMetricPeriod('mes')}
                style={{ padding: '8px 16px', fontSize: '0.78rem', fontWeight: 'bold', border: metricPeriod === 'mes' ? '2px solid var(--accent-blue)' : 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
              >
                📊 Mes Actual
              </button>
              <button
                type="button"
                className={metricPeriod === 'mes_proximo' ? 'neu-button' : 'neu-box'}
                onClick={() => setMetricPeriod('mes_proximo')}
                style={{ padding: '8px 16px', fontSize: '0.78rem', fontWeight: 'bold', border: metricPeriod === 'mes_proximo' ? '2px solid var(--accent-blue)' : 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
              >
                🔮 Mes Próximo
              </button>
              <button
                type="button"
                className={metricPeriod === 'todos' ? 'neu-button' : 'neu-box'}
                onClick={() => setMetricPeriod('todos')}
                style={{ padding: '8px 16px', fontSize: '0.78rem', fontWeight: 'bold', border: metricPeriod === 'todos' ? '2px solid var(--accent-blue)' : 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
              >
                🌎 Todo Histórico
              </button>
            </div>
          </div>
          
          {metricPeriod === 'dia' && (
            <div className="animate-fade-in" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>ELEGIR FECHA:</span>
              <input
                type="date"
                className="neu-input"
                value={metricDate}
                onChange={(e) => setMetricDate(e.target.value)}
                style={{ padding: '6px 12px', fontSize: '0.82rem', width: '160px', height: '36px', cursor: 'pointer' }}
              />
            </div>
          )}
        </div>

        {/* Tarjetas de Métricas Premium */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '30px' }}>
          <div className="neu-box" style={{ padding: '20px', textAlign: 'center' }}>
            <p style={{ margin: '0 0 8px 0', color: 'var(--text-muted)', fontWeight: 'bold', fontSize: '0.8rem' }}>RESERVAS REGISTRADAS</p>
            <h2 className="text-gradient-blue" style={{ margin: 0, fontSize: '2.2rem' }}>
              {metricEvents.length}
            </h2>
          </div>
          <div className="neu-box" style={{ padding: '20px', textAlign: 'center' }}>
            <p style={{ margin: '0 0 8px 0', color: 'var(--text-muted)', fontWeight: 'bold', fontSize: '0.8rem' }}>SALTADORES TOTALES</p>
            <h2 style={{ margin: 0, fontSize: '2.2rem', color: 'var(--accent-orange)' }}>
              {metricEvents.reduce((acc, curr) => acc + (parseInt(curr.saltadores) || 0), 0)}
            </h2>
          </div>
          <div className="neu-box" style={{ padding: '20px', textAlign: 'center' }}>
            <p style={{ margin: '0 0 8px 0', color: 'var(--text-muted)', fontWeight: 'bold', fontSize: '0.8rem' }}>ADULTOS TOTALES</p>
            <h2 style={{ margin: 0, fontSize: '2.2rem', color: 'var(--accent-orange)' }}>
              {metricEvents.reduce((acc, curr) => acc + (parseInt(curr.adultos) || 0), 0)}
            </h2>
          </div>
          <div className="neu-box" style={{ padding: '20px', textAlign: 'center' }}>
            <p style={{ margin: '0 0 8px 0', color: 'var(--text-muted)', fontWeight: 'bold', fontSize: '0.8rem' }}>RECAUDACIÓN ESTIMADA</p>
            <h2 className="text-gradient-blue" style={{ margin: 0, fontSize: '2.2rem' }}>
              ${metricEvents.reduce((acc, curr) => acc + calcularTotalVenta(curr, paquetesFirestore), 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
            </h2>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '30px', flexWrap: 'wrap' }}>
          
          {/* Formulario de Nueva Reservación (Con Pestañas de Navegación) */}
          <div className="neu-box" style={{ padding: '25px', flex: '1', minWidth: '340px', alignSelf: 'flex-start' }}>
            <h3 className="text-gradient-blue" style={{ margin: '0 0 15px 0', fontSize: '1.4rem' }}>🎟️ Crear Reservación</h3>
            
            {/* Pestañas (Tabs) */}
            <div style={{ display: 'flex', gap: '5px', marginBottom: '20px', borderBottom: '1px solid var(--bg-color)', paddingBottom: '10px', overflowX: 'auto' }}>
              {['cliente', 'evento', 'catering', 'horarios', 'extras'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFormTab(tab)}
                  className={formTab === tab ? 'neu-button' : 'neu-box'}
                  style={{
                    padding: '8px 12px',
                    fontSize: '0.75rem',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                    borderRadius: '8px',
                    textTransform: 'uppercase',
                    color: formTab === tab ? 'var(--accent-blue)' : 'var(--text-muted)',
                    border: formTab === tab ? '1.5px solid var(--accent-blue)' : 'none'
                  }}
                >
                  {tab === 'cliente' ? '👤 Cliente' : tab === 'evento' ? '🎉 Evento' : tab === 'catering' ? '🍕 Comida' : tab === 'horarios' ? '⏰ Horas' : '➕ Extras'}
                </button>
              ))}
            </div>

            <form onSubmit={handleCrearEvento} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              
              {/* Contenido según la pestaña activa */}
              {formTab === 'cliente' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>👤 NOMBRE COMPLETO</label>
                    <input 
                      type="text" 
                      placeholder="Persona que hace la reservación" 
                      className="neu-input" 
                      value={cliente}
                      onChange={(e) => setCliente(e.target.value)}
                      style={{ marginTop: '5px' }}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>📞 NÚMERO DE TELÉFONO</label>
                    <input 
                      type="tel" 
                      placeholder="10 dígitos (opcional)" 
                      className="neu-input" 
                      value={telefono}
                      onChange={(e) => setTelefono(e.target.value)}
                      style={{ marginTop: '5px' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>✉️ CORREO ELECTRÓNICO</label>
                    <input 
                      type="email" 
                      placeholder="ejemplo@gmail.com (opcional)" 
                      className="neu-input" 
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      style={{ marginTop: '5px' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>📮 CÓDIGO POSTAL</label>
                    <input 
                      type="text" 
                      placeholder="C.P. (opcional)" 
                      className="neu-input" 
                      value={codigoPostal}
                      onChange={(e) => setCodigoPostal(e.target.value)}
                      style={{ marginTop: '5px' }}
                      maxLength={5}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>👤 NOMBRE DE VENDEDOR</label>
                    <select 
                      className="neu-input" 
                      value={vendedor || 'Sin definir'}
                      onChange={(e) => setVendedor(e.target.value)}
                      style={{ marginTop: '5px' }}
                    >
                      {staffVendedores.map((name) => (
                        <option key={name} value={name}>{name === 'Sin definir' ? 'Seleccionar vendedor' : name}</option>
                      ))}
                      {vendedor && !staffVendedores.includes(vendedor) && (
                        <option value={vendedor}>{vendedor}</option>
                      )}
                    </select>
                  </div>
                </div>
              )}

              {formTab === 'evento' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>📅 FECHA DEL EVENTO (DD/MM/YYYY)</label>
                    <input 
                      type="text" 
                      placeholder="DD/MM/YYYY (ej: 30/05/2026)" 
                      className="neu-input" 
                      value={fecha}
                      onChange={(e) => setFecha(formatDatePickerInput(e.target.value))}
                      style={{ marginTop: '5px' }}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '15px' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🎁 PAQUETE</label>
                        <button
                          type="button"
                          onClick={() => setShowOrdenarModal(true)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--accent-blue)',
                            fontSize: '0.76rem',
                            fontWeight: 'bold',
                            cursor: 'pointer',
                            padding: '0 2px',
                            textDecoration: 'underline'
                          }}
                          title="Cambiar el orden en el que aparecen los paquetes"
                        >
                          ↕️ Ordenar lista
                        </button>
                      </div>
                      <select 
                        className="neu-input"
                        value={paquete.startsWith('Grupos') ? 'Grupos' : paquete}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === 'Grupos') {
                            setPaquete('Grupos - Paquete A');
                          } else {
                            setPaquete(val);
                          }
                          if (val === 'VIP' || val === 'Platinum' || val?.includes('VIP') || val?.includes('Platinum')) {
                            setDecoracionTipo('Neon');
                          } else {
                            setDecoracionTipo('No incluye');
                          }
                          setDecoracionConcepto('');
                          setDecoracionMonto('');
                        }}
                        style={{ marginTop: '5px' }}
                      >
                        <option value="Sin definir">Sin definir</option>
                        {paquetesFirestore.map(p => (
                          <option key={p.id} value={p.nombre}>{p.nombre}{p.subtitle ? ` — ${p.subtitle}` : ''}</option>
                        ))}
                        {!paquetesFirestore.some(p => p.nombre === 'Grupos') && (
                          <option value="Grupos">Grupos</option>
                        )}
                        <option value="Otro (Elegir manualmente)">Nombre a elegir manualmente</option>
                      </select>
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🏡 ESPACIO ASIGNADO</label>
                      <select 
                        className="neu-input"
                        value={espacio}
                        onChange={(e) => setEspacio(e.target.value)}
                        style={{ marginTop: '5px' }}
                      >
                        <option value="Sin definir">Sin definir</option>
                        <option value="salon 1">Salón 1</option>
                        <option value="salon 2">Salón 2</option>
                        <option value="salon 3">Salón 3</option>
                        <option value="Tapanco">Tapanco</option>
                        <option value="Cafeteria">Cafetería</option>
                      </select>
                    </div>
                  </div>

                  {paquete.startsWith('Grupos') && (
                    <div className="animate-fade-in">
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>📋 PLAN DE GRUPOS DETALLADO</label>
                      <select
                        className="neu-input"
                        value={paquete}
                        onChange={(e) => setPaquete(e.target.value)}
                        style={{ marginTop: '5px' }}
                      >
                        <option value="Grupos - Paquete A">A: 90 minutos de salto + SkySocks en $280 por persona</option>
                        <option value="Grupos - Paquete B">B: 3 horas de salto + SkySocks en $380 por persona</option>
                        <option value="Grupos - Paquete C">C: DayPass salto ilimitado + SkySocks en $460 por persona</option>
                      </select>
                      <p style={{ fontSize: '0.75rem', color: 'var(--accent-orange)', margin: '5px 0 0 0', fontWeight: 'bold' }}>
                        * Nota: Reservas a partir de 5 personas.
                      </p>
                    </div>
                  )}

                  {paquete === 'Otro (Elegir manualmente)' && (
                    <div className="animate-fade-in">
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>ESPECIFICAR NOMBRE DE PAQUETE</label>
                      <input 
                        type="text" 
                        placeholder="Escribe el nombre del paquete" 
                        className="neu-input" 
                        value={customPaquete}
                        onChange={(e) => setCustomPaquete(e.target.value)}
                        style={{ marginTop: '5px' }}
                        required
                      />
                    </div>
                  )}

                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🎂 NOMBRE DEL FESTEJADO Y EDAD</label>
                    <input 
                      type="text" 
                      placeholder="Ej. Sofía cumpliendo 8 (opcional)" 
                      className="neu-input" 
                      value={festejado}
                      onChange={(e) => setFestejado(e.target.value)}
                      style={{ marginTop: '5px' }}
                    />
                  </div>
                  
                  <div style={{ display: 'flex', gap: '15px' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>👥 ADULTOS APROX.</label>
                      <input 
                        type="number" 
                        placeholder="Ej. 10 (opcional)" 
                        className="neu-input" 
                        value={adultos}
                        onChange={(e) => setAdultos(e.target.value)}
                        style={{ marginTop: '5px' }}
                        min="0"
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🧒 SALTADORES TOTALES</label>
                      <input 
                        type="number" 
                        placeholder="Ej. 15 (opcional)" 
                        className="neu-input" 
                        value={saltadores}
                        onChange={(e) => setSaltadores(e.target.value)}
                        style={{ marginTop: '5px' }}
                        min="0"
                      />
                    </div>
                  </div>
                  {(() => {
                    const paqueteSel = (paquetesFirestore || []).find(p => p.nombre === paquete);
                    if (paqueteSel && paqueteSel.tipoCobro === 'por_saltador') return null;
                    return (
                      <div style={{ display: 'flex', gap: '15px', marginBottom: '15px' }}>
                        <div style={{ flex: 1 }}>
                          <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>SALTADORES EXTRA</label>
                          <input 
                            type="number" 
                            className="neu-input" 
                            value={saltadoresExtra}
                            onChange={(e) => setSaltadoresExtra(e.target.value)}
                            style={{ marginTop: '5px' }}
                            min="0"
                          />
                        </div>
                        <div style={{ flex: 1 }}>
                          <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>PRECIO X EXTRA ($)</label>
                          <input 
                            type="number" 
                            className="neu-input" 
                            value={precioSaltadorExtra}
                            onChange={(e) => setPrecioSaltadorExtra(e.target.value)}
                            style={{ marginTop: '5px' }}
                            min="0"
                          />
                        </div>
                      </div>
                    );
                  })()}

                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>
                      🎈 DECORACIÓN
                      {(() => {
                        const pDb = (paquetesFirestore || []).find(p => p.nombre === paquete);
                        return (pDb && pDb.incluyeDecoracion) ? ' (Incluida en el Paquete)' : '';
                      })()}
                    </label>
                    <select 
                      className="neu-input"
                      value={decoracionTipo}
                      onChange={(e) => {
                        setDecoracionTipo(e.target.value);
                        if (e.target.value !== 'Personalizada') {
                          setDecoracionConcepto('');
                          setDecoracionMonto('');
                        }
                      }}
                      style={{ marginTop: '5px' }}
                    >
                      <option value="Neon">Neon (Por defecto para VIP/Platinum)</option>
                      <option value="No incluye">No incluye</option>
                      <option value="Personalizada">Personalizada</option>
                    </select>
                  </div>

                  {decoracionTipo === 'Personalizada' && (
                    <div className="animate-fade-in" style={{ display: 'flex', gap: '15px' }}>
                      <div style={{ flex: 1.5 }}>
                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Concepto de Decoración</label>
                        <input 
                          type="text" 
                          placeholder="Ej. Temática Mario Bros" 
                          className="neu-input" 
                          value={decoracionConcepto}
                          onChange={(e) => setDecoracionConcepto(e.target.value)}
                          style={{ marginTop: '5px' }}
                          required
                        />
                      </div>
                      <div style={{ flex: 1 }}>
                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Monto ($)</label>
                        <input 
                          type="number" 
                          placeholder="Ej. 1500" 
                          className="neu-input" 
                          value={decoracionMonto}
                          onChange={(e) => setDecoracionMonto(e.target.value)}
                          style={{ marginTop: '5px' }}
                          min="0"
                          required
                        />
                      </div>
                    </div>
                  )}
                  

                </div>
              )}

              {formTab === 'catering' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                  {/* ALIMENTOS: Hotdogs, Hamburguesas, Nuggets, Boneless */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🌭 ALIMENTOS</label>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                      {[
                        { label: 'Hotdogs', icon: '🌭' },
                        { label: 'Hamburguesas', icon: '🍔' },
                        { label: 'Nuggets', icon: '🍗' },
                        { label: 'Boneless', icon: '🍖' }
                      ].map(({ label, icon }) => {
                        const isSelected = alimentos.includes(label);
                        return (
                          <button
                            key={label}
                            type="button"
                            onClick={() => setAlimentos(prev => isSelected ? prev.filter(x => x !== label) : [...prev, label])}
                            className={isSelected ? 'neu-button' : 'neu-box'}
                            style={{
                              padding: '7px 14px', fontSize: '0.78rem', cursor: 'pointer', borderRadius: '8px',
                              border: isSelected ? '1.5px solid var(--accent-orange)' : 'none',
                              color: isSelected ? 'var(--accent-orange)' : 'var(--text-muted)',
                              fontWeight: isSelected ? 'bold' : 'normal',
                            }}
                          >
                            {isSelected ? '✓ ' : ''}{icon} {label}
                          </button>
                        );
                      })}
                    </div>
                    {alimentos.length > 0 && (
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '5px 0 0 0', fontStyle: 'italic' }}>
                        Seleccionado: {alimentos.join(', ')}
                      </p>
                    )}
                  </div>

                  {/* PIZZAS: Pepperoni, Queso, Hawaiana, Mitad y Mitad */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🍕 PIZZAS</label>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                      {['Pepperoni', 'Queso', 'Hawaiana', 'Mitad y Mitad'].map(opt => {
                        const isSelected = pizza.includes(opt);
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setPizza(prev => isSelected ? prev.filter(x => x !== opt) : [...prev, opt])}
                            className={isSelected ? 'neu-button' : 'neu-box'}
                            style={{
                              padding: '7px 14px', fontSize: '0.78rem', cursor: 'pointer', borderRadius: '8px',
                              border: isSelected ? '1.5px solid var(--accent-success)' : 'none',
                              color: isSelected ? 'var(--accent-success)' : 'var(--text-muted)',
                              fontWeight: isSelected ? 'bold' : 'normal',
                            }}
                          >
                            {isSelected ? '✓ ' : ''}{opt === 'Pepperoni' ? '🍕 Pepperoni' : opt === 'Queso' ? '🧀 Queso' : opt === 'Hawaiana' ? '🍍 Hawaiana' : '🌓 Mitad y Mitad'}
                          </button>
                        );
                      })}
                    </div>

                    {/* Selector de dos sabores para Mitad y Mitad */}
                    {pizza.includes('Mitad y Mitad') && (
                      <div style={{ marginTop: '10px', padding: '12px', background: 'rgba(16, 185, 129, 0.08)', borderRadius: '10px', border: '1px dashed var(--accent-success)' }}>
                        <label style={{ fontSize: '0.75rem', color: 'var(--accent-success)', fontWeight: 'bold', display: 'block', marginBottom: '8px' }}>
                          🌓 Elegir los 2 sabores para Pizza Mitad y Mitad:
                        </label>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                          <div>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Primera Mitad:</span>
                            <select
                              className="neu-input"
                              value={pizzaMitad1}
                              onChange={(e) => setPizzaMitad1(e.target.value)}
                              style={{ fontSize: '0.78rem', padding: '6px 10px', width: '100%' }}
                            >
                              <option value="Pepperoni">🍕 Pepperoni</option>
                              <option value="Queso">🧀 Queso</option>
                              <option value="Hawaiana">🍍 Hawaiana</option>
                            </select>
                          </div>
                          <div>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Segunda Mitad:</span>
                            <select
                              className="neu-input"
                              value={pizzaMitad2}
                              onChange={(e) => setPizzaMitad2(e.target.value)}
                              style={{ fontSize: '0.78rem', padding: '6px 10px', width: '100%' }}
                            >
                              <option value="Pepperoni">🍕 Pepperoni</option>
                              <option value="Queso">🧀 Queso</option>
                              <option value="Hawaiana">🍍 Hawaiana</option>
                            </select>
                          </div>
                        </div>
                        <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', margin: '6px 0 0 0', fontStyle: 'italic' }}>
                          Combinación: Mitad {pizzaMitad1} y Mitad {pizzaMitad2}
                        </p>
                      </div>
                    )}

                    {pizza.length > 0 && (
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '5px 0 0 0', fontStyle: 'italic' }}>
                        Seleccionado: {pizza.map(p => p === 'Mitad y Mitad' ? `Mitad y Mitad (${pizzaMitad1} / ${pizzaMitad2})` : p).join(', ')}
                      </p>
                    )}
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🥤 SABOR DE AGUA</label>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                      {['Limón', 'Jamaica', 'Horchata', 'Natural'].map(opt => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setAgua(prev => prev.includes(opt) ? prev.filter(x => x !== opt) : [...prev, opt])}
                          className={agua.includes(opt) ? 'neu-button' : 'neu-box'}
                          style={{
                            padding: '7px 14px', fontSize: '0.78rem', cursor: 'pointer', borderRadius: '8px',
                            border: agua.includes(opt) ? '1.5px solid var(--accent-blue)' : 'none',
                            color: agua.includes(opt) ? 'var(--accent-blue)' : 'var(--text-muted)',
                            fontWeight: agua.includes(opt) ? 'bold' : 'normal',
                          }}
                        >
                          {agua.includes(opt) ? '✓ ' : ''}{opt}
                        </button>
                      ))}
                    </div>
                    {agua.length > 0 && (
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '5px 0 0 0', fontStyle: 'italic' }}>
                        Seleccionado: {agua.join(', ')}
                      </p>
                    )}
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🎂 SABOR DE PASTEL</label>
                    <select 
                      className="neu-input"
                      value={pastel}
                      onChange={(e) => setPastel(e.target.value)}
                      style={{ marginTop: '5px' }}
                    >
                      <option value="Sin definir">Sin definir</option>
                      <option value="Oreo">Oreo</option>
                      <option value="Choco Xt">Choco Xt</option>
                      <option value="Fresa Pay">Fresa Pay</option>
                      <option value="Choco Fresa">Choco Fresa</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>
                      🎂 TAMAÑO DEL PASTEL
                      {esPastelIncluido(paquete, infoPaqueteForm.paqueteDb) && (
                        <span style={{ fontSize: '0.72rem', color: 'var(--accent-success)', marginLeft: '6px' }}>(Incluido en el paquete)</span>
                      )}
                    </label>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                      {['Chico', 'Grande', 'Rectangular'].map(size => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setTamañoPastel(prev => prev === size ? '' : size)}
                          className={tamañoPastel === size ? 'neu-button' : 'neu-box'}
                          style={{ padding: '7px 14px', fontSize: '0.78rem', cursor: 'pointer', borderRadius: '8px', border: tamañoPastel === size ? '1.5px solid var(--accent-warning)' : 'none', color: tamañoPastel === size ? 'var(--accent-warning)' : 'var(--text-muted)', fontWeight: tamañoPastel === size ? 'bold' : 'normal' }}
                        >
                          {tamañoPastel === size ? '✓ ' : ''}{size}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{ marginTop: '15px', borderTop: '1px solid var(--bg-color)', paddingTop: '15px' }}>
                    <label style={{ fontSize: '0.85rem', color: 'var(--accent-blue)', fontWeight: 'bold', display: 'block', marginBottom: '8px' }}>🍔 PAQUETES DE COMIDA PARA ADULTOS (Opcional)</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
                        <div style={{ flex: 2, fontSize: '0.8rem' }}>
                          <strong>Paquete 1:</strong> 2 Rebanadas de Pizza, Agua y Rebanada de pastel ($180 c/u)
                        </div>
                        <input 
                          type="number" 
                          placeholder="Cant." 
                          className="neu-input" 
                          value={adultosPaquete1}
                          onChange={(e) => setAdultosPaquete1(e.target.value)}
                          style={{ flex: 1, fontSize: '0.8rem', padding: '6px 12px' }}
                          min="0"
                        />
                      </div>
                      <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
                        <div style={{ flex: 2, fontSize: '0.8rem' }}>
                          <strong>Paquete 2.1:</strong> Hamburguesa, Agua y Rebanada de pastel ($220 c/u)
                        </div>
                        <input 
                          type="number" 
                          placeholder="Cant." 
                          className="neu-input" 
                          value={adultosPaquete21}
                          onChange={(e) => setAdultosPaquete21(e.target.value)}
                          style={{ flex: 1, fontSize: '0.8rem', padding: '6px 12px' }}
                          min="0"
                        />
                      </div>
                      <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
                        <div style={{ flex: 2, fontSize: '0.8rem' }}>
                          <strong>Paquete 2.2:</strong> Boneless, Agua y Rebanada de pastel ($220 c/u)
                        </div>
                        <input 
                          type="number" 
                          placeholder="Cant." 
                          className="neu-input" 
                          value={adultosPaquete22}
                          onChange={(e) => setAdultosPaquete22(e.target.value)}
                          style={{ flex: 1, fontSize: '0.8rem', padding: '6px 12px' }}
                          min="0"
                        />
                      </div>
                      <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
                        <div style={{ flex: 2 }}>
                          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Paquete 3 (Tacos de Canasta)</label>
                          <select 
                            className="neu-input"
                            value={adultosPaquete3}
                            onChange={(e) => {
                              setAdultosPaquete3(e.target.value);
                              if (e.target.value !== 'Sin definir' && !adultosPaquete3Qty) {
                                setAdultosPaquete3Qty('1');
                              }
                            }}
                            style={{ marginTop: '3px', fontSize: '0.8rem', padding: '6px 12px' }}
                          >
                            <option value="Sin definir">No incluye tacos</option>
                            <option value="100 Tacos">100 Tacos + 4 Refrescos (2L) - $1,950</option>
                            <option value="200 Tacos">200 Tacos + 6 Refrescos (2L) - $2,650</option>
                            <option value="300 Tacos">300 Tacos + 6 Refrescos (2L) - $3,350</option>
                          </select>
                        </div>
                        {adultosPaquete3 !== 'Sin definir' && (
                          <div style={{ flex: 1 }}>
                            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Cant. Paq.</label>
                            <input 
                              type="number" 
                              className="neu-input" 
                              value={adultosPaquete3Qty}
                              onChange={(e) => setAdultosPaquete3Qty(e.target.value)}
                              style={{ marginTop: '3px', fontSize: '0.8rem', padding: '6px 12px' }}
                              min="1"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {formTab === 'horarios' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', gap: '15px' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>⏰ HORA LLEGADA</label>
                      <input 
                        type="time" 
                        className="neu-input" 
                        value={horaLlegada}
                        onChange={(e) => setHoraLlegada(e.target.value)}
                        style={{ marginTop: '5px' }}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🚪 HORA SALIDA</label>
                      <input 
                        type="time" 
                        className="neu-input" 
                        value={horaSalida}
                        onChange={(e) => setHoraSalida(e.target.value)}
                        style={{ marginTop: '5px' }}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '15px' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>✨ HORA SHOW GLOW</label>
                      <input 
                        type="time" 
                        className="neu-input" 
                        value={horaGlow}
                        onChange={(e) => setHoraGlow(e.target.value)}
                        style={{ marginTop: '5px' }}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🍕 HORA ALIMENTOS</label>
                      <input 
                        type="time" 
                        className="neu-input" 
                        value={horaAlimentos}
                        onChange={(e) => setHoraAlimentos(e.target.value)}
                        style={{ marginTop: '5px' }}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '15px' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🍰 HORA DEL PASTEL</label>
                      <input 
                        type="time" 
                        className="neu-input" 
                        value={horaPastel}
                        onChange={(e) => setHoraPastel(e.target.value)}
                        style={{ marginTop: '5px' }}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🪅 HORA DE PIÑATA</label>
                      <input 
                        type="time" 
                        className="neu-input" 
                        value={horaPinata}
                        onChange={(e) => setHoraPinata(e.target.value)}
                        style={{ marginTop: '5px' }}
                      />
                    </div>
                  </div>
                  
                  <div style={{ marginTop: '15px', borderTop: '1px solid var(--bg-color)', paddingTop: '15px' }}>
                    <label style={{ fontSize: '0.85rem', color: 'var(--accent-blue)', fontWeight: 'bold', display: 'block', marginBottom: '8px' }}>⏰ CRONOGRAMA ADICIONAL (Opcional)</label>
                    {cronogramaExtraForm.length === 0 ? (
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontStyle: 'italic', margin: '0 0 10px 0' }}>No hay horas adicionales programadas.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '10px' }}>
                        {cronogramaExtraForm.map((item, idx) => (
                          <div key={item.id} style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                            <input 
                              type="text" 
                              placeholder="Ej: Pastel 2, Comida 2, Glow 2" 
                              className="neu-input" 
                              value={item.concepto}
                              onChange={(e) => {
                                const updated = [...cronogramaExtraForm];
                                updated[idx].concepto = e.target.value;
                                setCronogramaExtraForm(updated);
                              }}
                              style={{ flex: 1.5, fontSize: '0.8rem', padding: '6px 12px' }}
                            />
                            <input 
                              type="time" 
                              className="neu-input" 
                              value={item.hora}
                              onChange={(e) => {
                                const updated = [...cronogramaExtraForm];
                                updated[idx].hora = e.target.value;
                                setCronogramaExtraForm(updated);
                              }}
                              style={{ flex: 1, fontSize: '0.8rem', padding: '6px 12px' }}
                            />
                            <button
                              type="button"
                              className="neu-button"
                              onClick={() => {
                                setCronogramaExtraForm(cronogramaExtraForm.filter(x => x.id !== item.id));
                              }}
                              style={{ color: 'var(--accent-danger)', padding: '6px 12px', fontSize: '0.8rem', fontWeight: 'bold' }}
                            >
                              Eliminar
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      className="neu-button"
                      onClick={() => {
                        setCronogramaExtraForm([...cronogramaExtraForm, { id: Date.now() + Math.random(), concepto: '', hora: '' }]);
                      }}
                      style={{ fontSize: '0.8rem', padding: '6px 15px', color: 'var(--accent-blue)', fontWeight: 'bold' }}
                    >
                      ➕ Agregar hora adicional
                    </button>
                  </div>
                </div>
              )}

              {/* PESTAÑA 5: EXTRAS */}
              {formTab === 'extras' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>➕ Conceptos Extras del Evento</label>
                  
                  {extrasForm.length === 0 ? (
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic', margin: '0 0 10px 0' }}>
                      No hay conceptos extras agregados a esta reservación.
                    </p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '10px' }}>
                      {extrasForm.map((ext, idx) => (
                        <div 
                          key={idx} 
                          className="neu-box animate-fade-in" 
                          style={{ 
                            padding: '8px 12px', 
                            display: 'flex', 
                            justifyContent: 'space-between', 
                            alignItems: 'center', 
                            background: 'var(--bg-color)', 
                            boxShadow: 'var(--shadow-inset)',
                            borderRadius: '8px'
                          }}
                        >
                          <span style={{ fontSize: '0.8rem', fontWeight: '600' }}>{ext.concepto}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <strong style={{ fontSize: '0.8rem', color: 'var(--accent-blue)' }}>
                              ${parseFloat(ext.monto).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </strong>
                            <button
                              type="button"
                              onClick={() => {
                                const filtrados = extrasForm.filter((_, i) => i !== idx);
                                setExtrasForm(filtrados);
                              }}
                              style={{ 
                                border: 'none', 
                                background: 'none', 
                                color: 'var(--accent-danger)', 
                                cursor: 'pointer', 
                                fontSize: '0.85rem',
                                padding: '2px'
                              }}
                              title="Eliminar extra"
                            >
                              🗑️
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '10px', flexDirection: 'column', background: 'rgba(59, 130, 246, 0.02)', padding: '12px', borderRadius: '10px', border: '1px dashed rgba(59, 130, 246, 0.2)', marginBottom: '5px' }}>
                    <div>
                      <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Concepto</label>
                      <input 
                        type="text" 
                        className="neu-input" 
                        placeholder="Ej. Renta de salón extra, descorche" 
                        value={nuevoExtraConceptoForm}
                        onChange={(e) => setNuevoExtraConceptoForm(e.target.value)}
                        style={{ marginTop: '5px' }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Monto ($)</label>
                      <div style={{ display: 'flex', gap: '10px' }}>
                        <input 
                          type="number" 
                          className="neu-input" 
                          placeholder="Ej. 1500" 
                          value={nuevoExtraMontoForm}
                          onChange={(e) => setNuevoExtraMontoForm(e.target.value)}
                          style={{ marginTop: '5px', flex: 1 }}
                          min="0"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!nuevoExtraConceptoForm.trim()) {
                              alert("Por favor escribe un concepto para el extra.");
                              return;
                            }
                            if (!nuevoExtraMontoForm || parseFloat(nuevoExtraMontoForm) <= 0) {
                              alert("Por favor ingresa un monto válido mayor a 0.");
                              return;
                            }
                            setExtrasForm([...extrasForm, { concepto: nuevoExtraConceptoForm.trim(), monto: parseFloat(nuevoExtraMontoForm) }]);
                            setNuevoExtraConceptoForm('');
                            setNuevoExtraMontoForm('');
                          }}
                          className="neu-button"
                          style={{ padding: '8px 15px', color: 'var(--accent-blue)', fontWeight: 'bold', fontSize: '0.8rem', marginTop: '5px' }}
                        >
                          ➕ Agregar
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Notas Extra */}
                  <div style={{ borderTop: '1px dashed rgba(59, 130, 246, 0.2)', paddingTop: '12px', marginTop: '4px' }}>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>📝 NOTAS EXTRA (aparecen en el PDF)</label>
                    {notasExtra.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', margin: '8px 0' }}>
                        {notasExtra.map((nota, idx) => (
                          <div key={idx} className="neu-box animate-fade-in" style={{ padding: '6px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-color)', boxShadow: 'var(--shadow-inset)', borderRadius: '8px' }}>
                            <span style={{ fontSize: '0.8rem' }}>📝 {nota}</span>
                            <button type="button" onClick={() => setNotasExtra(notasExtra.filter((_, i) => i !== idx))} style={{ border: 'none', background: 'none', color: 'var(--accent-danger)', cursor: 'pointer', fontSize: '0.85rem', padding: '2px' }}>🗑️</button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                      <input
                        type="text"
                        className="neu-input"
                        placeholder="Ej. Helado de limón de cortesía"
                        value={nuevaNota}
                        onChange={(e) => setNuevaNota(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!nuevaNota.trim()) return; setNotasExtra([...notasExtra, nuevaNota.trim()]); setNuevaNota(''); }}}
                        style={{ flex: 1 }}
                      />
                      <button
                        type="button"
                        className="neu-button"
                        onClick={() => { if (!nuevaNota.trim()) return; setNotasExtra([...notasExtra, nuevaNota.trim()]); setNuevaNota(''); }}
                        style={{ padding: '8px 14px', color: 'var(--accent-blue)', fontWeight: 'bold', fontSize: '0.8rem', whiteSpace: 'nowrap' }}
                      >
                        ➕ Agregar nota
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Vista Previa de Costo Automático con soporte de Extras (Visible en todo momento) */}
              {paquete !== 'Sin definir' && (
                <div className="neu-box animate-fade-in" style={{ padding: '12px', borderLeft: '4px solid var(--accent-success)', background: 'rgba(16, 185, 129, 0.05)', fontSize: '0.85rem', marginTop: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '10px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>
                      Costo Base ({paquete}{infoPaqueteForm.tipoCobro === 'por_saltador' && Number(infoPaqueteForm.precio) > 0 ? ` — ${parseInt(saltadores) || 0} salt. × $${Number(infoPaqueteForm.precio).toLocaleString('es-MX', { minimumFractionDigits: 2 })}` : ''}):
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {isEditingPrecioBase ? (
                        <>
                          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                            <span style={{ position: 'absolute', left: '8px', color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: 'bold' }}>$</span>
                            <input 
                              type="number" 
                              className="neu-input" 
                              style={{ width: '110px', padding: '3px 8px 3px 20px', height: '26px', fontSize: '0.85rem', textAlign: 'right', fontWeight: 'bold' }}
                              value={tempPrecioBase}
                              onChange={(e) => setTempPrecioBase(e.target.value)}
                              placeholder="0.00"
                              min="0"
                              step="any"
                              autoFocus
                            />
                          </div>
                          <button
                            type="button"
                            className="neu-button"
                            style={{ padding: '3px 10px', fontSize: '0.7rem', color: 'var(--accent-success)', height: '26px', display: 'flex', alignItems: 'center', fontWeight: 'bold' }}
                            onClick={() => {
                              const val = parseFloat(tempPrecioBase);
                              if (tempPrecioBase.trim() === '' || isNaN(val) || val < 0) {
                                alert("Por favor ingresa un precio manual válido mayor o igual a 0.");
                                return;
                              }
                              setManualPrecioBase(tempPrecioBase.trim());
                              setIsEditingPrecioBase(false);
                            }}
                          >
                            💾 Guardar Precio
                          </button>
                          <button
                            type="button"
                            className="neu-button"
                            style={{ padding: '3px 8px', fontSize: '0.7rem', color: 'var(--text-muted)', height: '26px', display: 'flex', alignItems: 'center' }}
                            onClick={() => setIsEditingPrecioBase(false)}
                          >
                            ✕ Cancelar
                          </button>
                        </>
                      ) : (
                        <>
                          <strong style={{ color: manualPrecioBase !== '' ? 'var(--accent-blue)' : 'var(--text-main)', fontSize: '1rem' }}>
                            ${((manualPrecioBase !== '') ? parseFloat(manualPrecioBase) || 0 : precioFormularioBase).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                          </strong>
                          {manualPrecioBase !== '' && (
                            <span style={{ fontSize: '0.65rem', background: 'rgba(59, 130, 246, 0.15)', color: 'var(--accent-blue)', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
                              MANUAL
                            </span>
                          )}
                          <button
                            type="button"
                            className="neu-button"
                            style={{ padding: '3px 8px', fontSize: '0.7rem', color: 'var(--accent-blue)', height: '24px', display: 'flex', alignItems: 'center', fontWeight: 'bold' }}
                            onClick={() => {
                              setTempPrecioBase(manualPrecioBase !== '' ? manualPrecioBase : String(precioFormularioBase));
                              setIsEditingPrecioBase(true);
                            }}
                          >
                            {manualPrecioBase !== '' ? '✏️ Modificar' : '✏️ Precio Manual'}
                          </button>
                          {manualPrecioBase !== '' && (
                            <button
                              type="button"
                              className="neu-button"
                              style={{ padding: '3px 8px', fontSize: '0.7rem', color: 'var(--accent-danger)', height: '24px', display: 'flex', alignItems: 'center', fontWeight: 'bold' }}
                              onClick={() => {
                                setManualPrecioBase('');
                                setIsEditingPrecioBase(false);
                              }}
                              title="Restaurar al precio calculado según catálogo"
                            >
                              ↺ Restaurar
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  
                  {(paquete === 'NTP $6299' || paquete === 'NTP $6100') && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '4px', paddingLeft: '10px' }}>
                      * Mínimo 15 niños.
                      {(parseInt(saltadores) || 0) > 15 && ` Extras: ${(parseInt(saltadores) || 0) - 15} x $420.`}
                    </div>
                  )}

                  {extrasForm.length > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', borderTop: '1px dashed var(--bg-color)', paddingTop: '4px' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Conceptos Extras ({extrasForm.length}):</span>
                      <strong style={{ color: 'var(--text-main)' }}>${totalExtrasForm.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong>
                    </div>
                  )}

                  {pastel && pastel !== 'Sin definir' && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', borderTop: '1px dashed var(--bg-color)', paddingTop: '4px' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Pastel ({tamañoPastel || 'Sin tamaño'}):</span>
                      {totalPastelForm > 0 ? (
                        <strong style={{ color: 'var(--text-main)' }}>${totalPastelForm.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong>
                      ) : (
                        <strong style={{ color: 'var(--accent-success)', fontSize: '0.85rem' }}>Cortesía (Incluido)</strong>
                      )}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', fontSize: '0.95rem', color: 'var(--accent-success)', borderTop: '1.5px solid var(--bg-color)', paddingTop: '6px', marginTop: '4px' }}>
                    <span>💰 COSTO ESTIMADO TOTAL:</span>
                    <span>${precioFormulario.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>
              )}

              <button 
                type="submit" 
                className="neu-button" 
                style={{ padding: '12px', color: 'var(--accent-blue)', fontWeight: 'bold', marginTop: '10px' }}
              >
                💾 GUARDAR RESERVACIÓN
              </button>
            </form>
          </div>

          {/* Listado de Reservaciones de la Semana en Curso / Resultados de Búsqueda */}
          <div className="neu-box" style={{ padding: '25px', flex: '2', minWidth: '400px' }}>
            <h3 className="text-gradient-blue" style={{ margin: '0 0 5px 0', fontSize: '1.4rem' }}>
              {searchTerm.trim() ? '🔍 Resultados de Búsqueda' : '📅 Reservaciones de la Semana'}
            </h3>
            <p style={{ margin: '0 0 15px 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {searchTerm.trim() ? 'Mostrando todos los eventos que coinciden con tu búsqueda.' : 'Mostrando los eventos programados para la semana en curso. Abre el calendario para explorar más.'}
            </p>
            <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
              <input 
                type="text" 
                className="neu-input" 
                placeholder="Buscar por cliente, teléfono o vendedor..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ flex: 1, padding: '10px 15px' }}
              />
              <button
                type="button"
                className="neu-button"
                onClick={() => setShowVendedorModal(true)}
                title="Filtrar eventos por vendedor"
                style={{
                  padding: '10px 16px',
                  fontSize: '0.85rem',
                  fontWeight: 'bold',
                  color: 'var(--accent-blue)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  cursor: 'pointer'
                }}
              >
                👤 Por Vendedor
              </button>
              <button
                type="button"
                className="neu-button"
                onClick={() => setShowTipoModal(true)}
                title="Filtrar eventos por tipo de paquete"
                style={{
                  padding: '10px 16px',
                  fontSize: '0.85rem',
                  fontWeight: 'bold',
                  color: 'var(--accent-blue)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  cursor: 'pointer'
                }}
              >
                🏷️ Por Tipo
              </button>
            </div>
            
            {(() => {
              if (loading) {
                return <p style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Cargando reservaciones...</p>;
              }

              // Calcular límites de la semana actual (Lunes 00:00:00 a Domingo 23:59:59)
              const start = new Date();
              const day = start.getDay();
              const diffToMonday = start.getDate() - day + (day === 0 ? -6 : 1);
              start.setDate(diffToMonday);
              start.setHours(0, 0, 0, 0);
              
              const end = new Date(start);
              end.setDate(start.getDate() + 6);
              end.setHours(23, 59, 59, 999);

              const eventosSemana = eventosReservados.filter(ev => {
                if (searchTerm.trim() !== '') {
                  const term = searchTerm.toLowerCase();
                  return (ev.cliente && ev.cliente.toLowerCase().includes(term)) || 
                         (ev.telefono && ev.telefono.includes(term)) ||
                         (ev.vendedor && ev.vendedor.toLowerCase().includes(term)) ||
                         (ev.paquete && ev.paquete.toLowerCase().includes(term));
                }
                const evDate = parseDateString(ev.fecha);
                return evDate && evDate >= start && evDate <= end;
              });

              if (eventosSemana.length === 0) {
                return <p style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                  {searchTerm.trim() ? 'No se encontraron reservaciones que coincidan con la búsqueda.' : 'No hay reservaciones registradas para esta semana.'}
                </p>;
              }

              // Agrupar eventos por fecha
              const eventosPorDia = {};
              eventosSemana.forEach(ev => {
                if (!ev.fecha) return;
                if (!eventosPorDia[ev.fecha]) {
                  eventosPorDia[ev.fecha] = [];
                }
                eventosPorDia[ev.fecha].push(ev);
              });

              // Ordenar las fechas cronológicamente
              const fechasOrdenadas = Object.keys(eventosPorDia).sort();

              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
                  {fechasOrdenadas.map((fechaKey) => {
                    const eventosDia = eventosPorDia[fechaKey];
                    const diaSemana = getDiaSemanaLabel(fechaKey);
                    const fechaFormateada = formatFecha(fechaKey);

                    return (
                      <div key={fechaKey} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <h4 className="text-gradient-orange" style={{ margin: '0 0 5px 0', fontSize: '1.15rem', fontWeight: 'bold', borderBottom: '2px dashed rgba(255, 107, 53, 0.3)', paddingBottom: '6px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                          ⚡ {diaSemana} ({fechaFormateada})
                        </h4>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                          {eventosDia.map((ev) => {
                            const totalEvento = calcularTotalVenta(ev, paquetesFirestore);
                            const totalAbonado = ev.abonos ? ev.abonos.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0) : 0;
                            const saldoRestante = Math.max(0, totalEvento - totalAbonado);

                            return (
                              <div 
                                key={ev.id} 
                                className="neu-box" 
                                style={{ 
                                  padding: '20px', 
                                  display: 'flex', 
                                  flexDirection: 'column', 
                                  gap: '15px', 
                                  background: 'var(--bg-color)', 
                                  boxShadow: 'var(--shadow-inset)' 
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                  <div>
                                    <h4 style={{ margin: '0 0 5px 0', color: 'var(--text-main)', fontSize: '1.2rem' }}>{ev.cliente}</h4>
                                    <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                                      📅 <strong>{formatFecha(ev.fecha)}</strong> <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginLeft: '4px' }}>({getDiaSemanaLabel(ev.fecha)})</span> • Paquete: <strong>{ev.paquete}</strong> • Saltadores: <strong>{ev.saltadores || 0}</strong> • Adultos: <strong>{ev.adultos || 0}</strong>
                                    </p>
                                    
                                    {/* Fecha del primer abono / reservación */}
                                    {(() => {
                                      const infoAbono = getPrimerAbonoInfo(ev);
                                      if (!infoAbono) return null;
                                      return (
                                        <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                          💳 {infoAbono.esAbono ? 'Primer abono:' : 'Registrado el:'}{' '}
                                          <strong style={{ color: 'var(--accent-blue)' }}>{infoAbono.fecha}</strong>
                                          {infoAbono.esAbono && infoAbono.monto > 0 && (
                                            <span style={{ marginLeft: '4px', color: 'var(--accent-success)', fontWeight: 'bold' }}>
                                              (${infoAbono.monto.toLocaleString('es-MX', { minimumFractionDigits: 2 })})
                                            </span>
                                          )}
                                          {ev.vendedor && ev.vendedor !== 'Sin definir' && (
                                            <span style={{ marginLeft: '8px', color: 'var(--text-muted)' }}>
                                              • Vendedor: <strong style={{ color: 'var(--accent-orange)' }}>{ev.vendedor}</strong>
                                            </span>
                                          )}
                                        </p>
                                      );
                                    })()}

                                    {/* Cotización y Estado de Abonos */}
                                    <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                      <div style={{ fontSize: '0.85rem', color: 'var(--text-main)' }}>
                                        💵 Costo Total: <strong>${totalEvento.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong>
                                      </div>
                                      {totalAbonado > 0 && (
                                        <div style={{ fontSize: '0.8rem', color: 'var(--accent-blue)', display: 'flex', gap: '8px' }}>
                                          <span>Abonado: <strong>${totalAbonado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong></span>
                                          <span style={{ color: saldoRestante === 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                                            • Pendiente: <strong>${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong>
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '5px' }}>
                                    <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                                      {totalAbonado > 0 && saldoRestante === 0 ? (
                                        <span style={{ 
                                          fontSize: '0.7rem', 
                                          padding: '4px 8px', 
                                          borderRadius: '12px', 
                                          background: 'rgba(16, 185, 129, 0.2)',
                                          color: 'var(--accent-success)',
                                          fontWeight: 'bold',
                                          border: '1px solid var(--accent-success)'
                                        }}>
                                          LIQUIDADO
                                        </span>
                                      ) : (
                                        <span style={{ 
                                          fontSize: '0.7rem', 
                                          padding: '4px 8px', 
                                          borderRadius: '12px', 
                                          background: 'rgba(239, 68, 68, 0.15)',
                                          color: 'var(--accent-danger)',
                                          fontWeight: 'bold',
                                          border: '1px solid var(--accent-danger)'
                                        }}>
                                          POR LIQUIDAR
                                        </span>
                                      )}
                                    </div>
                                    <div style={{ display: 'flex', gap: '8px', marginTop: '5px' }}>
                                      <button
                                        type="button"
                                        onClick={() => setEditingReservacion(ev)}
                                        className="neu-button"
                                        style={{ padding: '6px 12px', fontSize: '0.8rem', color: 'var(--accent-blue)' }}
                                      >
                                        ✏️ Editar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setAbonosReservacion(ev)}
                                        className="neu-button"
                                        style={{ padding: '6px 12px', fontSize: '0.8rem', color: 'var(--accent-success)', fontWeight: 'bold' }}
                                      >
                                        💰 Abonar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handlePrintReservacion(ev)}
                                        className="neu-button"
                                        style={{ padding: '6px 12px', fontSize: '0.8rem', color: 'var(--text-main)' }}
                                        title="Generar ficha PDF de reservación"
                                      >
                                        📄 PDF
                                      </button>
                                    </div>
                                  </div>
                                </div>

                                {/* Desglose de Datos Opcionales (Coloreados si existen, gris con borde discontinuo si faltan) */}
                                <div style={{ borderTop: '1px solid var(--bg-color)', paddingTop: '10px' }}>
                                  <div style={{ fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                    Detalles de Reservación:
                                  </div>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                    
                                    {/* Espacio Asignado */}
                                    <span style={{ 
                                      fontSize: '0.75rem', 
                                      padding: '4px 10px', 
                                      borderRadius: '8px', 
                                      background: ev.espacio && ev.espacio !== 'Sin definir' ? 'rgba(59, 130, 246, 0.1)' : 'rgba(239, 68, 68, 0.05)', 
                                      color: ev.espacio && ev.espacio !== 'Sin definir' ? 'var(--accent-blue)' : 'var(--accent-danger)', 
                                      border: ev.espacio && ev.espacio !== 'Sin definir' ? 'none' : '1px dashed rgba(239, 68, 68, 0.3)',
                                      fontWeight: ev.espacio && ev.espacio !== 'Sin definir' ? 'bold' : 'normal'
                                    }}>
                                      🏡 Espacio: {ev.espacio && ev.espacio !== 'Sin definir' ? (ev.espacio === 'salon 1' ? 'Salón 1' : ev.espacio === 'salon 2' ? 'Salón 2' : ev.espacio === 'salon 3' ? 'Salón 3' : ev.espacio === 'Cafeteria' ? 'Cafetería' : ev.espacio) : 'Sin asignar'}
                                    </span>

                                    {/* Teléfono */}
                                    <span style={{ 
                                      fontSize: '0.75rem', 
                                      padding: '4px 10px', 
                                      borderRadius: '8px', 
                                      background: ev.telefono ? 'rgba(59, 130, 246, 0.1)' : 'rgba(239, 68, 68, 0.05)', 
                                      color: ev.telefono ? 'var(--accent-blue)' : 'var(--accent-danger)', 
                                      border: ev.telefono ? 'none' : '1px dashed rgba(239, 68, 68, 0.3)' 
                                    }}>
                                      📞 {ev.telefono ? ev.telefono : 'Teléfono Faltante'}
                                    </span>

                                    {/* Festejado */}
                                    <span style={{ 
                                      fontSize: '0.75rem', 
                                      padding: '4px 10px', 
                                      borderRadius: '8px', 
                                      background: ev.festejado ? 'rgba(139, 92, 246, 0.1)' : 'rgba(107, 114, 128, 0.05)', 
                                      color: ev.festejado ? 'var(--accent-purple)' : 'var(--text-muted)', 
                                      border: ev.festejado ? 'none' : '1px dashed rgba(107, 114, 128, 0.3)' 
                                    }}>
                                      🎂 {ev.festejado ? `Festejad@: ${ev.festejado}` : 'Festejad@ Faltante'}
                                    </span>

                                    {/* Alimentos - array-aware */}
                                    {(() => {
                                      const alimArr = Array.isArray(ev.alimentos) ? ev.alimentos : (ev.alimentos && ev.alimentos !== 'Sin definir' ? [ev.alimentos] : []);
                                      if (alimArr.length === 0) return null;
                                      return (
                                        <span style={{ fontSize: '0.75rem', padding: '4px 10px', borderRadius: '8px', background: 'rgba(249, 115, 22, 0.1)', color: 'var(--accent-orange)' }}>
                                          🌭 Alimentos: {alimArr.join(', ')}
                                        </span>
                                      );
                                    })()}

                                    {/* Pizza - array-aware */}
                                    {(() => {
                                      const pizzaArr = Array.isArray(ev.pizza) ? ev.pizza : (ev.pizza && ev.pizza !== 'Sin definir' ? [ev.pizza] : []);
                                      const hasPizza = pizzaArr.length > 0;
                                      return (
                                        <span style={{ fontSize: '0.75rem', padding: '4px 10px', borderRadius: '8px', background: hasPizza ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.05)', color: hasPizza ? 'var(--accent-success)' : 'var(--accent-warning)', border: hasPizza ? 'none' : '1px dashed rgba(245, 158, 11, 0.3)' }}>
                                          🍕 Pizza: {hasPizza ? pizzaArr.join(', ') : 'Pendiente'}
                                        </span>
                                      );
                                    })()}

                                    {/* Agua - array-aware */}
                                    {(() => {
                                      const aguaArr = Array.isArray(ev.agua) ? ev.agua : (ev.agua && ev.agua !== 'Sin definir' ? [ev.agua] : []);
                                      const hasAgua = aguaArr.length > 0;
                                      return (
                                        <span style={{ fontSize: '0.75rem', padding: '4px 10px', borderRadius: '8px', background: hasAgua ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.05)', color: hasAgua ? 'var(--accent-success)' : 'var(--accent-warning)', border: hasAgua ? 'none' : '1px dashed rgba(245, 158, 11, 0.3)' }}>
                                          🥤 Agua: {hasAgua ? aguaArr.join(', ') : 'Pendiente'}
                                        </span>
                                      );
                                    })()}

                                    {/* Pastel */}
                                    <span style={{ 
                                      fontSize: '0.75rem', 
                                      padding: '4px 10px', 
                                      borderRadius: '8px', 
                                      background: ev.pastel && ev.pastel !== 'Sin definir' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.05)', 
                                      color: ev.pastel && ev.pastel !== 'Sin definir' ? 'var(--accent-success)' : 'var(--accent-warning)', 
                                      border: ev.pastel && ev.pastel !== 'Sin definir' ? 'none' : '1px dashed rgba(245, 158, 11, 0.3)' 
                                    }}>
                                      🍰 Pastel: {ev.pastel && ev.pastel !== 'Sin definir' ? ev.pastel : 'Pendiente'}
                                    </span>

                                    {/* Horarios */}
                                    <span style={{ 
                                      fontSize: '0.75rem', 
                                      padding: '4px 10px', 
                                      borderRadius: '8px', 
                                      background: ev.horaLlegada ? 'rgba(59, 130, 246, 0.1)' : 'rgba(107, 114, 128, 0.05)', 
                                      color: ev.horaLlegada ? 'var(--accent-blue)' : 'var(--text-muted)', 
                                      border: ev.horaLlegada ? 'none' : '1px dashed rgba(107, 114, 128, 0.3)' 
                                    }}>
                                      ⏰ {ev.horaLlegada ? `Llegada: ${ev.horaLlegada}` : 'Horario sin definir'}
                                      {ev.horaSalida ? ` - Salida: ${ev.horaSalida}` : ''}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Modal Overlay para Edición y Rellenado */}
      {editingReservacion && (
        <EditReservacionModal 
          reservacion={editingReservacion} 
          eventosReservados={eventosReservados} // Pasar listado completo para validación anti-empalme
          paquetesFirestore={paquetesFirestore}
          onClose={() => setEditingReservacion(null)} 
        />
      )}

      {/* Modal Overlay para Gestión de Anticipos */}
      {abonosReservacion && (
        <AbonarLiquidarModal 
          reservacion={abonosReservacion} 
          paquetesFirestore={paquetesFirestore}
          user={user}
          onClose={() => setAbonosReservacion(null)} 
        />
      )}

      {/* Modal de Simulación de Google Calendar */}
      {showCalendar && (
        <GoogleCalendarModal
          eventosReservados={eventosReservados}
          calendarDate={calendarDate}
          setCalendarDate={setCalendarDate}
          onClose={() => setShowCalendar(false)}
          onEditEvent={(ev) => {
            setEditingReservacion(ev);
            setShowCalendar(false);
          }}
          onAbonarEvent={(ev) => {
            setAbonosReservacion(ev);
            setShowCalendar(false);
          }}
          onPrintEvent={(ev) => handlePrintReservacion(ev)}
        />
      )}

      {/* Modal de Búsqueda y Gestión de Eventos por Vendedor */}
      {showVendedorModal && (
        <VendedorEventsModal
          eventosReservados={eventosReservados}
          paquetesFirestore={paquetesFirestore}
          onClose={() => setShowVendedorModal(false)}
          onEditEvent={(ev) => {
            setEditingReservacion(ev);
          }}
          onAbonarEvent={(ev) => {
            setAbonosReservacion(ev);
          }}
          onPrintEvent={(ev) => handlePrintReservacion(ev)}
        />
      )}

      {/* Modal de Búsqueda y Gestión de Eventos por Tipo de Paquete */}
      {showTipoModal && (
        <TipoEventsModal
          eventosReservados={eventosReservados}
          paquetesFirestore={paquetesFirestore}
          onClose={() => setShowTipoModal(false)}
          onEditEvent={(ev) => {
            setEditingReservacion(ev);
          }}
          onAbonarEvent={(ev) => {
            setAbonosReservacion(ev);
          }}
          onPrintEvent={(ev) => handlePrintReservacion(ev)}
        />
      )}

      {/* Modal para Ordenar Paquetes de Eventos */}
      <OrdenarPaquetesModal
        isOpen={showOrdenarModal}
        onClose={() => setShowOrdenarModal(false)}
      />

      {/* Elemento Portal de Impresión de Reservación en A4 */}
      {printReservacionData && (
        <PDFReservacionPrint event={printReservacionData} />
      )}

      {/* Modal de Arqueo de Caja para Eventos */}
      {showArqueo && (
        <ArqueoModal area="Eventos" cajeroNombre={user?.nombre || 'Eventos'} onClose={() => setShowArqueo(false)} />
      )}
    </div>
  );
};

// Componente Modal de Edición de Reservación
const EditReservacionModal = ({ reservacion, eventosReservados, paquetesFirestore, onClose }) => {
  // Buscar si coincide con un paquete administrable en Firestore (por nombre exacto o case-insensitive)
  const paqueteEnFirestore = (paquetesFirestore || []).find(
    p => p.nombre === reservacion.paquete || p.nombre?.trim().toLowerCase() === (reservacion.paquete || '').trim().toLowerCase()
  );

  const esGrupos = Boolean(reservacion.paquete && reservacion.paquete.startsWith('Grupos'));
  const esEstandar = Boolean(paquetesEstandar.some(p => p.toLowerCase() === (reservacion.paquete || '').trim().toLowerCase()));

  // Si está en Firestore, conservar el nombre oficial de Firestore
  // Si es Grupos o estándar, conservar el paquete original
  // Si no tiene paquete o es 'Sin definir', 'Sin definir'
  // Si no coincide con ninguno, es un paquete manual ('Otro (Elegir manualmente)')
  const initialPaquete = paqueteEnFirestore
    ? paqueteEnFirestore.nombre
    : (esGrupos || esEstandar)
      ? reservacion.paquete
      : (!reservacion.paquete || reservacion.paquete === 'Sin definir')
        ? 'Sin definir'
        : 'Otro (Elegir manualmente)';

  const initialCustomPaquete = initialPaquete === 'Otro (Elegir manualmente)'
    ? (reservacion.paquete || '')
    : '';

  const [cliente, setCliente] = useState(reservacion.cliente || '');
  const [telefono, setTelefono] = useState(reservacion.telefono || '');
  const [email, setEmail] = useState(reservacion.email || '');
  const [codigoPostal, setCodigoPostal] = useState(reservacion.codigoPostal || '');
  
  // Convertir de yyyy-mm-dd de Firestore a dd/mm/yyyy para la visualización del input
  const inicialFecha = reservacion.fecha && reservacion.fecha.includes('-')
    ? (() => {
        const parts = reservacion.fecha.split('-');
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      })()
    : (reservacion.fecha || '');
  
  const [fecha, setFecha] = useState(inicialFecha);
  const [festejado, setFestejado] = useState(reservacion.festejado || '');
  const [adultos, setAdultos] = useState(reservacion.adultos || '');
  const [saltadores, setSaltadores] = useState(reservacion.saltadores || '');
  const [saltadoresExtra, setSaltadoresExtra] = useState(reservacion.saltadoresExtra || '');
  const [precioSaltadorExtra, setPrecioSaltadorExtra] = useState(reservacion.precioSaltadorExtra || '');
  const [paquete, setPaquete] = useState(initialPaquete);
  const [customPaquete, setCustomPaquete] = useState(initialCustomPaquete);
  const [espacio, setEspacio] = useState(reservacion.espacio || 'Sin definir'); // Nuevo campo en edición
  const [showOrdenarModal, setShowOrdenarModal] = useState(false);
  
  let initialMitad1 = reservacion.pizzaMitad1 || 'Pepperoni';
  let initialMitad2 = reservacion.pizzaMitad2 || 'Queso';
  const initialPizza = normalizeToArray(reservacion.pizza).map(p => {
    if (typeof p === 'string' && p.startsWith('Mitad y Mitad')) {
      const match = p.match(/Mitad y Mitad\s*\((.*?)\s*\/\s*(.*?)\)/i);
      if (match) {
        initialMitad1 = match[1].trim();
        initialMitad2 = match[2].trim();
      }
      return 'Mitad y Mitad';
    }
    return p;
  });

  const [alimentos, setAlimentos] = useState(normalizeToArray(reservacion.alimentos));
  const [pizza, setPizza] = useState(initialPizza);
  const [pizzaMitad1, setPizzaMitad1] = useState(initialMitad1);
  const [pizzaMitad2, setPizzaMitad2] = useState(initialMitad2);
  const [agua, setAgua] = useState(normalizeToArray(reservacion.agua));
  const [pastel, setPastel] = useState(reservacion.pastel || 'Sin definir');
  
  const [horaLlegada, setHoraLlegada] = useState(reservacion.horaLlegada || '');
  const [horaSalida, setHoraSalida] = useState(reservacion.horaSalida || ''); // Nuevo campo en edición
  const [horaGlow, setHoraGlow] = useState(reservacion.horaGlow || '');
  const [horaAlimentos, setHoraAlimentos] = useState(reservacion.horaAlimentos || '');
  const [horaPastel, setHoraPastel] = useState(reservacion.horaPastel || '');
  
  // Nuevos Estados en Edición
  const [vendedor, setVendedor] = useState(reservacion.vendedor || '');
  const [decoracionTipo, setDecoracionTipo] = useState(reservacion.decoracionTipo || 'No incluye');
  const [decoracionConcepto, setDecoracionConcepto] = useState(reservacion.decoracionConcepto || '');
  const [decoracionMonto, setDecoracionMonto] = useState(reservacion.decoracionMonto || '');
  const [horaPinata, setHoraPinata] = useState(reservacion.horaPinata || '');
  const [cronogramaExtra, setCronogramaExtra] = useState(reservacion.cronogramaExtra || []);
  const [adultosPaquete1, setAdultosPaquete1] = useState(reservacion.adultosPaquete1 || '');
  const [adultosPaquete21, setAdultosPaquete21] = useState(reservacion.adultosPaquete21 || '');
  const [adultosPaquete22, setAdultosPaquete22] = useState(reservacion.adultosPaquete22 || '');
  const [adultosPaquete3, setAdultosPaquete3] = useState(reservacion.adultosPaquete3 || 'Sin definir');
  const [adultosPaquete3Qty, setAdultosPaquete3Qty] = useState(reservacion.adultosPaquete3Qty || '');
  const [tamañoPastel, setTamañoPastel] = useState(reservacion.tamañoPastel || '');
  const [notasExtra, setNotasExtra] = useState(reservacion.notasExtra || []);
  const [nuevaNota, setNuevaNota] = useState('');
  
  // Estados para precio base manual
  const [manualPrecioBase, setManualPrecioBase] = useState(
    reservacion.precioBaseManual !== undefined && reservacion.precioBaseManual !== null ? String(reservacion.precioBaseManual) : ''
  );
  const [isEditingPrecioBase, setIsEditingPrecioBase] = useState(false);
  const [tempPrecioBase, setTempPrecioBase] = useState('');
  const [guardandoPrecioManual, setGuardandoPrecioManual] = useState(false);

  const handleGuardarPrecioManualModal = async () => {
    const val = parseFloat(tempPrecioBase);
    if (tempPrecioBase.trim() === '' || isNaN(val) || val < 0) {
      alert("Por favor ingresa un precio manual válido mayor o igual a 0.");
      return;
    }
    const nuevoPrecioStr = tempPrecioBase.trim();
    setManualPrecioBase(nuevoPrecioStr);
    setIsEditingPrecioBase(false);
    try {
      setGuardandoPrecioManual(true);
      await updateDoc(doc(db, 'reservaciones', reservacion.id), {
        precioBaseManual: val
      });
      reservacion.precioBaseManual = val;
    } catch (err) {
      console.error("Error al guardar precio manual:", err);
    } finally {
      setGuardandoPrecioManual(false);
    }
  };

  const handleRestaurarPrecioAutomaticoModal = async () => {
    setManualPrecioBase('');
    setIsEditingPrecioBase(false);
    try {
      await updateDoc(doc(db, 'reservaciones', reservacion.id), {
        precioBaseManual: null
      });
      reservacion.precioBaseManual = null;
    } catch (err) {
      console.error("Error al restaurar precio automático:", err);
    }
  };
  
  const [estado, setEstado] = useState(reservacion.estado || 'Pendiente');
  const [submitting, setSubmitting] = useState(false);

  // Estados para Conceptos Extras
  const [extras, setExtras] = useState(reservacion.extras || []);
  const [nuevoExtraConcepto, setNuevoExtraConcepto] = useState('');
  const [nuevoExtraMonto, setNuevoExtraMonto] = useState('');

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!cliente.trim()) {
      alert("El nombre del cliente no puede estar vacío.");
      return;
    }

    let fechaDb = '';
    if (fecha.trim()) {
      // Validación del Formato dd/mm/yyyy
      const dateRegex = /^\d{2}\/\d{2}\/\d{4}$/;
      if (!dateRegex.test(fecha.trim())) {
        alert("Por favor ingresa la fecha en formato DD/MM/YYYY (ejemplo: 30/05/2026).");
        return;
      }
      const parts = fecha.trim().split('/');
      fechaDb = `${parts[2]}-${parts[1]}-${parts[0]}`;
    }

    // Validación Anti-Empalme para espacios designados (excepto Cafetería y Sin definir) en el mismo día
    if (fechaDb && espacio && espacio !== 'Sin definir' && espacio !== 'Cafeteria') {
      const espacioOcupado = eventosReservados.some(ev => ev.id !== reservacion.id && ev.fecha === fechaDb && ev.espacio === espacio);
      if (espacioOcupado) {
        alert(`⚠️ ADVERTENCIA: El espacio "${espacio}" ya se encuentra ocupado/reservado para el día ${fecha} por otro evento. Por favor selecciona otro espacio o cambia la fecha.`);
        return;
      }
    }

    setSubmitting(true);
    
    try {
      const finalPaquete = paquete === 'Otro (Elegir manualmente)' ? customPaquete.trim() : paquete;

      const updateData = {
        cliente: cliente.trim(),
        telefono: telefono.trim(),
        email: email.trim(),
        codigoPostal: codigoPostal.trim(),
        fecha: fechaDb,
        festejado: festejado.trim(),
        adultos: parseInt(adultos) || 0,
        saltadores: parseInt(saltadores) || 0,
        paquete: finalPaquete,
        espacio: espacio,
        alimentos: alimentos,
        pizza: pizza.map(p => p === 'Mitad y Mitad' ? `Mitad y Mitad (${pizzaMitad1} / ${pizzaMitad2})` : p),
        pizzaMitad1: pizza.includes('Mitad y Mitad') ? pizzaMitad1 : '',
        pizzaMitad2: pizza.includes('Mitad y Mitad') ? pizzaMitad2 : '',
        agua: agua,
        pastel: pastel,
        horaLlegada: horaLlegada,
        horaSalida: horaSalida,
        horaGlow: horaGlow,
        horaAlimentos: horaAlimentos,
        horaPastel: horaPastel,
        estado: estado,
        extras: extras, // Guardar la lista de extras
        vendedor: vendedor.trim(),
        decoracionTipo: decoracionTipo,
        decoracionConcepto: decoracionTipo === 'Personalizada' ? decoracionConcepto.trim() : '',
        decoracionMonto: decoracionTipo === 'Personalizada' ? (parseFloat(decoracionMonto) || 0) : 0,
        horaPinata: horaPinata,
        cronogramaExtra: cronogramaExtra,
        adultosPaquete1: parseInt(adultosPaquete1) || 0,
        adultosPaquete21: parseInt(adultosPaquete21) || 0,
        adultosPaquete22: parseInt(adultosPaquete22) || 0,
        adultosPaquete3: adultosPaquete3,
        adultosPaquete3Qty: adultosPaquete3 !== 'Sin definir' ? (parseInt(adultosPaquete3Qty) || 1) : 0,
        tamañoPastel: tamañoPastel,
        notasExtra: notasExtra,
        precioBaseManual: (manualPrecioBase !== '' && manualPrecioBase !== null && manualPrecioBase !== undefined) ? (parseFloat(manualPrecioBase) || 0) : null,
        saltadoresExtra: parseInt(saltadoresExtra) || 0,
        precioSaltadorExtra: parseFloat(precioSaltadorExtra) || 0,
        costoTotal: totalEventoModal
      };
      await updateDoc(doc(db, 'reservaciones', reservacion.id), updateData);
      alert("¡Reservación actualizada correctamente en la base de datos!");
      onClose();
    } catch (err) {
      console.error("Error updating document:", err);
      alert("Error al intentar guardar los cambios.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (window.confirm("¿Estás seguro de que deseas eliminar permanentemente esta reservación?")) {
      try {
        await deleteDoc(doc(db, 'reservaciones', reservacion.id));
        alert("Reservación eliminada exitosamente.");
        onClose();
      } catch (err) {
        console.error("Error deleting document:", err);
        alert("Error al eliminar la reservación.");
      }
    }
  };

  const getFechaCalculoModal = () => {
    if (!fecha) return '';
    const dateRegex = /^\d{2}\/\d{2}\/\d{4}$/;
    if (!dateRegex.test(fecha.trim())) return '';
    const parts = fecha.trim().split('/');
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  };

  const infoPaqueteModal = getInfoPaquete(paquete, getFechaCalculoModal(), paquetesFirestore);
  const precioCalculadoModal = calcularCostoBasePaquete(
    paquete,
    saltadores,
    getFechaCalculoModal(),
    saltadoresExtra,
    precioSaltadorExtra,
    paquetesFirestore
  );

  const totalExtrasModal = extras.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0);
  const totalDecoracionModal = (decoracionTipo === 'Personalizada') ? (parseFloat(decoracionMonto) || 0) : 0;
  const finalBaseModal = (manualPrecioBase !== '' && manualPrecioBase !== null && manualPrecioBase !== undefined) ? (parseFloat(manualPrecioBase) || 0) : precioCalculadoModal;

  // Calcular precio del pastel en el modal (VIP y Platinum siempre incluyen pastel sin costo)
  const totalPastelModal = calcularPrecioPastel(pastel, tamañoPastel, paquete, infoPaqueteModal.paqueteDb);

  const costPaquete1Modal = (parseInt(adultosPaquete1) || 0) * 180;
  const costPaquete21Modal = (parseInt(adultosPaquete21) || 0) * 220;
  const costPaquete22Modal = (parseInt(adultosPaquete22) || 0) * 220;
  let costPaquete3Modal = 0;
  if (adultosPaquete3 === '100 Tacos') costPaquete3Modal = (parseInt(adultosPaquete3Qty) || 1) * 1950;
  else if (adultosPaquete3 === '200 Tacos') costPaquete3Modal = (parseInt(adultosPaquete3Qty) || 1) * 2650;
  else if (adultosPaquete3 === '300 Tacos') costPaquete3Modal = (parseInt(adultosPaquete3Qty) || 1) * 3350;

  const totalEventoModal = finalBaseModal + totalExtrasModal + totalDecoracionModal + totalPastelModal + costPaquete1Modal + costPaquete21Modal + costPaquete22Modal + costPaquete3Modal;

  return (
    <div className="modal-overlay" style={{ display: 'flex', position: 'fixed', zIndex: 1000, left: 0, top: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', overflowY: 'auto', padding: '20px' }}>
      <div className="neu-box" style={{ padding: '30px', width: '100%', maxWidth: '650px', background: 'var(--bg-color)', borderRadius: '16px', maxHeight: '90vh', overflowY: 'auto' }}>
        
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 className="text-gradient-blue" style={{ marginTop: 0, marginBottom: 0 }}>✏️ Editar / Rellenar Reservación</h2>
          <button 
            type="button" 
            onClick={handleDelete}
            className="neu-button"
            style={{ color: 'var(--accent-danger)', padding: '8px 15px', fontSize: '0.8rem', fontWeight: 'bold' }}
          >
            🗑️ Eliminar Reserva
          </button>
        </div>

        <form onSubmit={handleUpdate} style={{ display: 'flex', flexDirection: 'column', gap: '20px', textAlign: 'left' }}>
          
          {/* SECCIÓN 1: DATOS DEL CLIENTE */}
          <div style={{ borderBottom: '1px solid var(--bg-color)', paddingBottom: '15px' }}>
            <h4 style={{ color: 'var(--accent-blue)', margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.5px' }}>👤 Datos del Cliente</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Nombre completo</label>
                <input type="text" className="neu-input" value={cliente} onChange={(e) => setCliente(e.target.value)} style={{ marginTop: '5px' }} required />
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Teléfono</label>
                <input type="tel" className="neu-input" value={telefono} onChange={(e) => setTelefono(e.target.value)} style={{ marginTop: '5px' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Correo electrónico</label>
                <input type="email" className="neu-input" value={email} onChange={(e) => setEmail(e.target.value)} style={{ marginTop: '5px' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Código Postal</label>
                <input type="text" className="neu-input" value={codigoPostal} onChange={(e) => setCodigoPostal(e.target.value)} style={{ marginTop: '5px' }} maxLength={5} />
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Vendedor</label>
                <select 
                  className="neu-input" 
                  value={vendedor || 'Sin definir'}
                  onChange={(e) => setVendedor(e.target.value)}
                  style={{ marginTop: '5px' }}
                >
                  {staffVendedores.map((name) => (
                    <option key={name} value={name}>{name === 'Sin definir' ? 'Seleccionar vendedor' : name}</option>
                  ))}
                  {vendedor && !staffVendedores.includes(vendedor) && (
                    <option value={vendedor}>{vendedor}</option>
                  )}
                </select>
              </div>
            </div>
          </div>

          {/* SECCIÓN 2: DATOS DEL EVENTO */}
          <div style={{ borderBottom: '1px solid var(--bg-color)', paddingBottom: '15px' }}>
            <h4 style={{ color: 'var(--accent-blue)', margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.5px' }}>🎉 Datos del Evento</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Fecha del evento (DD/MM/YYYY)</label>
                <input type="text" placeholder="DD/MM/YYYY" className="neu-input" value={fecha} onChange={(e) => setFecha(formatDatePickerInput(e.target.value))} style={{ marginTop: '5px' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Festejado y edad</label>
                <input type="text" className="neu-input" value={festejado} onChange={(e) => setFestejado(e.target.value)} style={{ marginTop: '5px' }} />
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Adultos</label>
                  <input type="number" className="neu-input" value={adultos} onChange={(e) => setAdultos(e.target.value)} style={{ marginTop: '5px' }} min="0" />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Saltadores Totales</label>
                  <input type="number" className="neu-input" value={saltadores} onChange={(e) => setSaltadores(e.target.value)} style={{ marginTop: '5px' }} min="0" />
                </div>
              </div>
              {(() => {
                const paqueteDb = (window.PRODUCTOS_GLOBALES || []).find(p => p.nombre === paquete);
                if (paqueteDb && paqueteDb.tipoCobro === 'por_saltador') return null;
                return (
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Saltadores Extra</label>
                      <input type="number" className="neu-input" value={saltadoresExtra} onChange={(e) => setSaltadoresExtra(e.target.value)} style={{ marginTop: '5px' }} min="0" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Precio x Extra ($)</label>
                      <input type="number" className="neu-input" value={precioSaltadorExtra} onChange={(e) => setPrecioSaltadorExtra(e.target.value)} style={{ marginTop: '5px' }} min="0" />
                    </div>
                  </div>
                );
              })()}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Paquete de Fiesta</label>
                  <button
                    type="button"
                    onClick={() => setShowOrdenarModal(true)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent-blue)',
                      fontSize: '0.76rem',
                      fontWeight: 'bold',
                      cursor: 'pointer',
                      padding: '0 2px',
                      textDecoration: 'underline'
                    }}
                    title="Cambiar el orden en el que aparecen los paquetes"
                  >
                    ↕️ Ordenar lista
                  </button>
                </div>
                <select 
                  className="neu-input" 
                  value={paquete.startsWith('Grupos') ? 'Grupos' : paquete} 
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'Grupos') {
                      setPaquete('Grupos - Paquete A');
                    } else {
                      setPaquete(val);
                    }
                    if (val === 'VIP' || val === 'Platinum' || val?.includes('VIP') || val?.includes('Platinum')) {
                      setDecoracionTipo('Neon');
                    } else {
                      setDecoracionTipo('No incluye');
                    }
                    setDecoracionConcepto('');
                    setDecoracionMonto('');
                  }} 
                  style={{ marginTop: '5px' }}
                >
                  <option value="Sin definir">Sin definir</option>
                  {paquetesFirestore.map(p => (
                    <option key={p.id} value={p.nombre}>{p.nombre}{p.subtitle ? ` — ${p.subtitle}` : ''}</option>
                  ))}
                  {!paquetesFirestore.some(p => p.nombre === 'Grupos') && (
                    <option value="Grupos">Grupos</option>
                  )}
                  {paquete && paquete !== 'Sin definir' && paquete !== 'Otro (Elegir manualmente)' && !paquete.startsWith('Grupos') && !paquetesFirestore.some(p => p.nombre === paquete) && (
                    <option value={paquete}>{paquete}</option>
                  )}
                  <option value="Otro (Elegir manualmente)">Nombre a elegir manualmente</option>
                </select>
              </div>

              {paquete.startsWith('Grupos') && (
                <div className="animate-fade-in" style={{ gridColumn: 'span 2' }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>📋 Plan de Grupos Detallado</label>
                  <select
                    className="neu-input"
                    value={paquete}
                    onChange={(e) => setPaquete(e.target.value)}
                    style={{ marginTop: '5px' }}
                  >
                    <option value="Grupos - Paquete A">A: 90 minutos de salto + SkySocks en $280 por persona</option>
                    <option value="Grupos - Paquete B">B: 3 horas de salto + SkySocks en $380 por persona</option>
                    <option value="Grupos - Paquete C">C: DayPass salto ilimitado + SkySocks en $460 por persona</option>
                  </select>
                  <p style={{ fontSize: '0.75rem', color: 'var(--accent-orange)', margin: '5px 0 0 0', fontWeight: 'bold' }}>
                    * Reserva a partir de 5 personas.
                  </p>
                </div>
              )}
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🏡 Espacio Designado</label>
                <select className="neu-input" value={espacio} onChange={(e) => setEspacio(e.target.value)} style={{ marginTop: '5px' }}>
                  <option value="Sin definir">Sin definir</option>
                  <option value="salon 1">Salón 1</option>
                  <option value="salon 2">Salón 2</option>
                  <option value="salon 3">Salón 3</option>
                  <option value="Tapanco">Tapanco</option>
                  <option value="Cafeteria">Cafetería</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>
                  🎈 Decoración
                  {(() => {
                    const pDb = (window.PRODUCTOS_GLOBALES || []).find(p => p.nombre === paquete);
                    return (pDb && pDb.incluyeDecoracion) ? ' (Incluida en el Paquete)' : '';
                  })()}
                </label>
                <select 
                  className="neu-input" 
                  value={decoracionTipo} 
                  onChange={(e) => {
                    setDecoracionTipo(e.target.value);
                    if (e.target.value !== 'Personalizada') {
                      setDecoracionConcepto('');
                      setDecoracionMonto('');
                    }
                  }} 
                  style={{ marginTop: '5px' }}
                >
                  <option value="Neon">Neon (Por defecto para VIP/Platinum)</option>
                  <option value="No incluye">No incluye</option>
                  <option value="Personalizada">Personalizada</option>
                </select>
              </div>

              {decoracionTipo === 'Personalizada' && (
                <div style={{ display: 'flex', gap: '10px' }}>
                  <div style={{ flex: 1.5 }}>
                    <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Concepto de Decoración</label>
                    <input 
                      type="text" 
                      placeholder="Ej. Temática Mario Bros" 
                      className="neu-input" 
                      value={decoracionConcepto}
                      onChange={(e) => setDecoracionConcepto(e.target.value)}
                      style={{ marginTop: '5px' }}
                      required
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Monto ($)</label>
                    <input 
                      type="number" 
                      placeholder="Ej. 1500" 
                      className="neu-input" 
                      value={decoracionMonto}
                      onChange={(e) => setDecoracionMonto(e.target.value)}
                      style={{ marginTop: '5px' }}
                      min="0"
                      required
                    />
                  </div>
                </div>
              )}
              
              {paquete === 'Otro (Elegir manualmente)' && (
                <div className="animate-fade-in" style={{ gridColumn: 'span 2' }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Especificar nombre del paquete:</label>
                  <input 
                    type="text" 
                    placeholder="Escribe el nombre del paquete" 
                    className="neu-input" 
                    value={customPaquete}
                    onChange={(e) => setCustomPaquete(e.target.value)}
                    style={{ marginTop: '5px' }}
                    required
                  />
                </div>
              )}
            </div>

            {/* Costo automático dinámico en edición con soporte de extras y precio manual */}
            <div className="neu-box animate-fade-in" style={{ marginTop: '15px', padding: '15px', borderLeft: '4px solid var(--accent-success)', background: 'rgba(16, 185, 129, 0.05)', fontSize: '0.85rem' }}>
              <div style={{ fontWeight: 'bold', color: 'var(--accent-success)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                💰 Resumen de Cotización
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '10px' }}>
                <span style={{ color: 'var(--text-muted)' }}>
                  Costo Base ({paquete}{infoPaqueteModal.tipoCobro === 'por_saltador' && Number(infoPaqueteModal.precio) > 0 ? ` — ${parseInt(saltadores) || 0} salt. × $${Number(infoPaqueteModal.precio).toLocaleString('es-MX', { minimumFractionDigits: 2 })}` : ''}):
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {isEditingPrecioBase ? (
                    <>
                      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                        <span style={{ position: 'absolute', left: '8px', color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: 'bold' }}>$</span>
                        <input
                          type="number"
                          className="neu-input"
                          style={{ width: '110px', padding: '3px 8px 3px 20px', height: '26px', fontSize: '0.85rem', textAlign: 'right', fontWeight: 'bold' }}
                          value={tempPrecioBase}
                          onChange={(e) => setTempPrecioBase(e.target.value)}
                          placeholder="0.00"
                          min="0"
                          step="any"
                          autoFocus
                        />
                      </div>
                      <button
                        type="button"
                        className="neu-button"
                        style={{ padding: '3px 10px', fontSize: '0.7rem', color: 'var(--accent-success)', height: '26px', display: 'flex', alignItems: 'center', fontWeight: 'bold' }}
                        onClick={handleGuardarPrecioManualModal}
                        disabled={guardandoPrecioManual}
                      >
                        {guardandoPrecioManual ? 'Guardando...' : '💾 Guardar Precio'}
                      </button>
                      <button
                        type="button"
                        className="neu-button"
                        style={{ padding: '3px 8px', fontSize: '0.7rem', color: 'var(--text-muted)', height: '26px', display: 'flex', alignItems: 'center' }}
                        onClick={() => setIsEditingPrecioBase(false)}
                      >
                        ✕ Cancelar
                      </button>
                    </>
                  ) : (
                    <>
                      <strong style={{ color: manualPrecioBase !== '' ? 'var(--accent-blue)' : 'var(--text-main)', fontSize: '1rem' }}>
                        ${((manualPrecioBase !== '') ? parseFloat(manualPrecioBase) || 0 : precioCalculadoModal).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                      </strong>
                      {manualPrecioBase !== '' && (
                        <span style={{ fontSize: '0.65rem', background: 'rgba(59, 130, 246, 0.15)', color: 'var(--accent-blue)', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
                          MANUAL
                        </span>
                      )}
                      <button
                        type="button"
                        className="neu-button"
                        style={{ padding: '3px 8px', fontSize: '0.7rem', color: 'var(--accent-blue)', height: '24px', display: 'flex', alignItems: 'center', fontWeight: 'bold', whiteSpace: 'nowrap' }}
                        onClick={() => {
                          setTempPrecioBase(manualPrecioBase !== '' ? manualPrecioBase : (precioCalculadoModal > 0 ? String(precioCalculadoModal) : ''));
                          setIsEditingPrecioBase(true);
                        }}
                      >
                        {manualPrecioBase !== '' ? '✏️ Modificar' : '✏️ Precio Manual'}
                      </button>
                      {manualPrecioBase !== '' && (
                        <button
                          type="button"
                          className="neu-button"
                          style={{ padding: '3px 8px', fontSize: '0.7rem', color: 'var(--accent-danger)', height: '24px', display: 'flex', alignItems: 'center', fontWeight: 'bold', whiteSpace: 'nowrap' }}
                          onClick={handleRestaurarPrecioAutomaticoModal}
                          title="Restaurar al precio calculado según catálogo"
                        >
                          ↺ Restaurar
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {(paquete === 'NTP $6299' || paquete === 'NTP $6100') && (
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '6px', paddingLeft: '10px' }}>
                  * Incluye hasta 15 niños.
                  {(parseInt(saltadores) || 0) > 15 && ` Niños extras: ${(parseInt(saltadores) || 0) - 15} x $420.`}
                </div>
              )}

               {extras.length > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', borderTop: '1px dashed var(--bg-color)', paddingTop: '6px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Conceptos Extras ({extras.length}):</span>
                  <strong style={{ color: 'var(--text-main)' }}>${totalExtrasModal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong>
                </div>
              )}

              {pastel && pastel !== 'Sin definir' && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', borderTop: '1px dashed var(--bg-color)', paddingTop: '6px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Pastel ({tamañoPastel || 'Sin tamaño'}):</span>
                  {totalPastelModal > 0 ? (
                    <strong style={{ color: 'var(--text-main)' }}>${totalPastelModal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong>
                  ) : (
                    <strong style={{ color: 'var(--accent-success)', fontSize: '0.85rem' }}>Cortesía (Incluido)</strong>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', color: 'var(--accent-success)', fontSize: '1rem', borderTop: '2px solid var(--bg-color)', paddingTop: '8px', marginTop: '6px' }}>
                <span>TOTAL DEL EVENTO:</span>
                <span>${totalEventoModal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          </div>

          {/* SECCIÓN 3: ALIMENTOS Y BEBIDAS */}
          <div style={{ borderBottom: '1px solid var(--bg-color)', paddingBottom: '15px' }}>
            <h4 style={{ color: 'var(--accent-blue)', margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.5px' }}>🍕 Alimentos y Bebidas (Catering)</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              {/* ALIMENTOS: Hotdogs, Hamburguesas, Nuggets, Boneless */}
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🌭 Alimentos</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                  {[
                    { label: 'Hotdogs', icon: '🌭' },
                    { label: 'Hamburguesas', icon: '🍔' },
                    { label: 'Nuggets', icon: '🍗' },
                    { label: 'Boneless', icon: '🍖' }
                  ].map(({ label, icon }) => {
                    const isSelected = alimentos.includes(label);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => setAlimentos(prev => isSelected ? prev.filter(x => x !== label) : [...prev, label])}
                        className={isSelected ? 'neu-button' : 'neu-box'}
                        style={{
                          padding: '7px 14px', fontSize: '0.78rem', cursor: 'pointer', borderRadius: '8px',
                          border: isSelected ? '1.5px solid var(--accent-orange)' : 'none',
                          color: isSelected ? 'var(--accent-orange)' : 'var(--text-muted)',
                          fontWeight: isSelected ? 'bold' : 'normal',
                        }}
                      >
                        {isSelected ? '✓ ' : ''}{icon} {label}
                      </button>
                    );
                  })}
                </div>
                {alimentos.length > 0 && (
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '5px 0 0 0', fontStyle: 'italic' }}>
                    Seleccionado: {alimentos.join(', ')}
                  </p>
                )}
              </div>

              {/* PIZZAS: Pepperoni, Queso, Hawaiana, Mitad y Mitad */}
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>🍕 Pizza</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                  {['Pepperoni', 'Queso', 'Hawaiana', 'Mitad y Mitad'].map(opt => {
                    const isSelected = pizza.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setPizza(prev => isSelected ? prev.filter(x => x !== opt) : [...prev, opt])}
                        className={isSelected ? 'neu-button' : 'neu-box'}
                        style={{
                          padding: '7px 14px', fontSize: '0.78rem', cursor: 'pointer', borderRadius: '8px',
                          border: isSelected ? '1.5px solid var(--accent-success)' : 'none',
                          color: isSelected ? 'var(--accent-success)' : 'var(--text-muted)',
                          fontWeight: isSelected ? 'bold' : 'normal'
                        }}
                      >
                        {isSelected ? '✓ ' : ''}{opt === 'Pepperoni' ? '🍕 Pepperoni' : opt === 'Queso' ? '🧀 Queso' : opt === 'Hawaiana' ? '🍍 Hawaiana' : '🌓 Mitad y Mitad'}
                      </button>
                    );
                  })}
                </div>

                {/* Selector de dos sabores para Mitad y Mitad */}
                {pizza.includes('Mitad y Mitad') && (
                  <div style={{ marginTop: '10px', padding: '12px', background: 'rgba(16, 185, 129, 0.08)', borderRadius: '10px', border: '1px dashed var(--accent-success)' }}>
                    <label style={{ fontSize: '0.75rem', color: 'var(--accent-success)', fontWeight: 'bold', display: 'block', marginBottom: '8px' }}>
                      🌓 Elegir los 2 sabores para la Pizza Mitad y Mitad:
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Primera Mitad:</span>
                        <select
                          className="neu-input"
                          value={pizzaMitad1}
                          onChange={(e) => setPizzaMitad1(e.target.value)}
                          style={{ fontSize: '0.78rem', padding: '6px 10px', width: '100%' }}
                        >
                          <option value="Pepperoni">🍕 Pepperoni</option>
                          <option value="Queso">🧀 Queso</option>
                          <option value="Hawaiana">🍍 Hawaiana</option>
                        </select>
                      </div>
                      <div>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Segunda Mitad:</span>
                        <select
                          className="neu-input"
                          value={pizzaMitad2}
                          onChange={(e) => setPizzaMitad2(e.target.value)}
                          style={{ fontSize: '0.78rem', padding: '6px 10px', width: '100%' }}
                        >
                          <option value="Pepperoni">🍕 Pepperoni</option>
                          <option value="Queso">🧀 Queso</option>
                          <option value="Hawaiana">🍍 Hawaiana</option>
                        </select>
                      </div>
                    </div>
                    <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', margin: '6px 0 0 0', fontStyle: 'italic' }}>
                      Combinación: Mitad {pizzaMitad1} y Mitad {pizzaMitad2}
                    </p>
                  </div>
                )}

                {pizza.length > 0 && (
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '5px 0 0 0', fontStyle: 'italic' }}>
                    Seleccionado: {pizza.map(p => p === 'Mitad y Mitad' ? `Mitad y Mitad (${pizzaMitad1} / ${pizzaMitad2})` : p).join(', ')}
                  </p>
                )}
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Agua</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                  {['Limón', 'Jamaica', 'Horchata', 'Natural'].map(opt => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setAgua(prev => prev.includes(opt) ? prev.filter(x => x !== opt) : [...prev, opt])}
                      className={agua.includes(opt) ? 'neu-button' : 'neu-box'}
                      style={{ padding: '7px 14px', fontSize: '0.78rem', cursor: 'pointer', borderRadius: '8px', border: agua.includes(opt) ? '1.5px solid var(--accent-blue)' : 'none', color: agua.includes(opt) ? 'var(--accent-blue)' : 'var(--text-muted)', fontWeight: agua.includes(opt) ? 'bold' : 'normal' }}
                    >
                      {agua.includes(opt) ? '✓ ' : ''}{opt}
                    </button>
                  ))}
                </div>
                {agua.length > 0 && <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '5px 0 0 0', fontStyle: 'italic' }}>Seleccionado: {agua.join(', ')}</p>}
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Pastel</label>
                <select className="neu-input" value={pastel} onChange={(e) => setPastel(e.target.value)} style={{ marginTop: '5px' }}>
                  <option value="Sin definir">Sin definir</option>
                  <option value="Oreo">Oreo</option>
                  <option value="Choco Xt">Choco Xt</option>
                  <option value="Fresa Pay">Fresa Pay</option>
                  <option value="Choco Fresa">Choco Fresa</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>
                  Tamaño del Pastel
                  {esPastelIncluido(paquete, infoPaqueteModal.paqueteDb) && (
                    <span style={{ fontSize: '0.72rem', color: 'var(--accent-success)', marginLeft: '6px' }}>(Incluido en el paquete)</span>
                  )}
                </label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                  {['Chico', 'Grande', 'Rectangular'].map(size => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setTamañoPastel(prev => prev === size ? '' : size)}
                      className={tamañoPastel === size ? 'neu-button' : 'neu-box'}
                      style={{ padding: '7px 14px', fontSize: '0.78rem', cursor: 'pointer', borderRadius: '8px', border: tamañoPastel === size ? '1.5px solid var(--accent-warning)' : 'none', color: tamañoPastel === size ? 'var(--accent-warning)' : 'var(--text-muted)', fontWeight: tamañoPastel === size ? 'bold' : 'normal' }}
                    >
                      {tamañoPastel === size ? '✓ ' : ''}{size}
                    </button>
                  ))}
                </div>
              </div>

              {/* PAQUETES DE COMIDA PARA ADULTOS */}
              <div style={{ borderTop: '1px solid var(--bg-color)', paddingTop: '15px', marginTop: '15px' }}>
                <label style={{ fontSize: '0.78rem', color: 'var(--accent-blue)', fontWeight: 'bold', display: 'block', marginBottom: '8px' }}>🍔 Paquetes de Comida para Adultos (Opcional)</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '15px', marginBottom: '10px' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Paquete 1 Qty ($180)</label>
                    <input 
                      type="number" 
                      className="neu-input" 
                      value={adultosPaquete1} 
                      onChange={(e) => setAdultosPaquete1(e.target.value)} 
                      style={{ marginTop: '3px', fontSize: '0.8rem', padding: '5px 10px' }} 
                      min="0"
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Paq 2.1 Hamburguesa ($220)</label>
                    <input 
                      type="number" 
                      className="neu-input" 
                      value={adultosPaquete21} 
                      onChange={(e) => setAdultosPaquete21(e.target.value)} 
                      style={{ marginTop: '3px', fontSize: '0.8rem', padding: '5px 10px' }} 
                      min="0"
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Paq 2.2 Boneless ($220)</label>
                    <input 
                      type="number" 
                      className="neu-input" 
                      value={adultosPaquete22} 
                      onChange={(e) => setAdultosPaquete22(e.target.value)} 
                      style={{ marginTop: '3px', fontSize: '0.8rem', padding: '5px 10px' }} 
                      min="0"
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
                  <div style={{ flex: 2 }}>
                    <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Paquete 3 (Tacos de Canasta)</label>
                    <select 
                      className="neu-input"
                      value={adultosPaquete3}
                      onChange={(e) => {
                        setAdultosPaquete3(e.target.value);
                        if (e.target.value !== 'Sin definir' && !adultosPaquete3Qty) {
                          setAdultosPaquete3Qty('1');
                        }
                      }}
                      style={{ marginTop: '3px', fontSize: '0.8rem', padding: '5px 10px' }}
                    >
                      <option value="Sin definir">No incluye tacos</option>
                      <option value="100 Tacos">100 Tacos + 4 Refrescos (2L) - $1,950</option>
                      <option value="200 Tacos">200 Tacos + 6 Refrescos (2L) - $2,650</option>
                      <option value="300 Tacos">300 Tacos + 6 Refrescos (2L) - $3,350</option>
                    </select>
                  </div>
                  {adultosPaquete3 !== 'Sin definir' && (
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Cant. Paq.</label>
                      <input 
                        type="number" 
                        className="neu-input" 
                        value={adultosPaquete3Qty}
                        onChange={(e) => setAdultosPaquete3Qty(e.target.value)}
                        style={{ marginTop: '3px', fontSize: '0.8rem', padding: '5px 10px' }}
                        min="1"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* SECCIÓN 4: HORARIOS Y ESTADO */}
          <div>
            <h4 style={{ color: 'var(--accent-blue)', margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.5px' }}>⏰ Horarios e Indicadores</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '15px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Hora Llegada</label>
                  <input type="time" className="neu-input" value={horaLlegada} onChange={(e) => setHoraLlegada(e.target.value)} style={{ marginTop: '5px' }} />
                </div>
                <div>
                  <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Hora Salida</label>
                  <input type="time" className="neu-input" value={horaSalida} onChange={(e) => setHoraSalida(e.target.value)} style={{ marginTop: '5px' }} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                <div>
                  <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Hora Show Glow</label>
                  <input type="time" className="neu-input" value={horaGlow} onChange={(e) => setHoraGlow(e.target.value)} style={{ marginTop: '5px' }} />
                </div>
                <div>
                  <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Hora Alimentos</label>
                  <input type="time" className="neu-input" value={horaAlimentos} onChange={(e) => setHoraAlimentos(e.target.value)} style={{ marginTop: '5px' }} />
                </div>
              </div>
            </div>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
              <div>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Hora Pastel</label>
                <input type="time" className="neu-input" value={horaPastel} onChange={(e) => setHoraPastel(e.target.value)} style={{ marginTop: '5px' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Hora Piñata</label>
                <input type="time" className="neu-input" value={horaPinata} onChange={(e) => setHoraPinata(e.target.value)} style={{ marginTop: '5px' }} />
              </div>
            </div>

            {/* SECCIÓN 4.5: CRONOGRAMA ADICIONAL EN EDICIÓN */}
            <div style={{ borderTop: '1px solid var(--bg-color)', paddingTop: '15px', marginTop: '10px', marginBottom: '15px' }}>
              <label style={{ fontSize: '0.75rem', color: 'var(--accent-blue)', fontWeight: 'bold', display: 'block', marginBottom: '8px' }}>⏰ Cronograma Adicional</label>
              {cronogramaExtra.length === 0 ? (
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontStyle: 'italic', margin: '0 0 10px 0' }}>No hay horas adicionales programadas.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '10px' }}>
                  {cronogramaExtra.map((item, idx) => (
                    <div key={item.id || idx} style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                      <input 
                        type="text" 
                        placeholder="Ej: Pastel 2, Comida 2, Glow 2" 
                        className="neu-input" 
                        value={item.concepto}
                        onChange={(e) => {
                          const updated = [...cronogramaExtra];
                          updated[idx].concepto = e.target.value;
                          setCronogramaExtra(updated);
                        }}
                        style={{ flex: 1.5, fontSize: '0.8rem', padding: '6px 12px' }}
                      />
                      <input 
                        type="time" 
                        className="neu-input" 
                        value={item.hora}
                        onChange={(e) => {
                          const updated = [...cronogramaExtra];
                          updated[idx].hora = e.target.value;
                          setCronogramaExtra(updated);
                        }}
                        style={{ flex: 1, fontSize: '0.8rem', padding: '6px 12px' }}
                      />
                      <button
                        type="button"
                        className="neu-button"
                        onClick={() => {
                          setCronogramaExtra(cronogramaExtra.filter((_, i) => i !== idx));
                        }}
                        style={{ color: 'var(--accent-danger)', padding: '6px 12px', fontSize: '0.8rem', fontWeight: 'bold' }}
                      >
                        Eliminar
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="neu-button"
                onClick={() => {
                  setCronogramaExtra([...cronogramaExtra, { id: Date.now() + Math.random(), concepto: '', hora: '' }]);
                }}
                style={{ fontSize: '0.75rem', padding: '6px 15px', color: 'var(--accent-blue)', fontWeight: 'bold' }}
              >
                ➕ Agregar hora adicional
              </button>
            </div>
          </div>

          {/* SECCIÓN 5: CONCEPTOS EXTRAS */}
          <div style={{ borderTop: '2px solid var(--bg-color)', paddingTop: '15px', marginTop: '5px' }}>
            <h4 style={{ color: 'var(--accent-blue)', margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>➕ Conceptos Extras</span>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'none' }}>Suman al total final</span>
            </h4>
            
            {/* Lista de Extras */}
            {extras.length === 0 ? (
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontStyle: 'italic', margin: '0 0 15px 0' }}>
                No se han registrado conceptos extras.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '15px' }}>
                {extras.map((ext, idx) => (
                  <div 
                    key={idx} 
                    className="neu-box animate-fade-in" 
                    style={{ 
                      padding: '8px 12px', 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center', 
                      background: 'var(--bg-color)', 
                      boxShadow: 'var(--shadow-inset)',
                      borderRadius: '8px'
                    }}
                  >
                    <span style={{ fontSize: '0.85rem', fontWeight: '600' }}>{ext.concepto}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <strong style={{ fontSize: '0.85rem', color: 'var(--accent-blue)' }}>
                        ${parseFloat(ext.monto).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                      </strong>
                      <button
                        type="button"
                        onClick={() => {
                          const filtrados = extras.filter((_, i) => i !== idx);
                          setExtras(filtrados);
                        }}
                        style={{ 
                          border: 'none', 
                          background: 'none', 
                          color: 'var(--accent-danger)', 
                          cursor: 'pointer', 
                          fontSize: '0.9rem',
                          padding: '2px'
                        }}
                        title="Eliminar extra"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            
            {/* Formulario para Agregar Extra */}
            <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-end', background: 'rgba(59, 130, 246, 0.03)', padding: '12px', borderRadius: '10px', border: '1px dashed rgba(59, 130, 246, 0.2)' }}>
              <div style={{ flex: 2 }}>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Concepto</label>
                <input 
                  type="text" 
                  className="neu-input" 
                  placeholder="Ej. Renta de salón extra, descorche" 
                  value={nuevoExtraConcepto}
                  onChange={(e) => setNuevoExtraConcepto(e.target.value)}
                  style={{ marginTop: '5px' }}
                />
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>Monto ($)</label>
                <input 
                  type="number" 
                  className="neu-input" 
                  placeholder="Ej. 1500" 
                  value={nuevoExtraMonto}
                  onChange={(e) => setNuevoExtraMonto(e.target.value)}
                  style={{ marginTop: '5px' }}
                  min="0"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!nuevoExtraConcepto.trim()) {
                    alert("Por favor escribe un concepto para el extra.");
                    return;
                  }
                  if (!nuevoExtraMonto || parseFloat(nuevoExtraMonto) <= 0) {
                    alert("Por favor ingresa un monto válido mayor a 0.");
                    return;
                  }
                  setExtras([...extras, { concepto: nuevoExtraConcepto.trim(), monto: parseFloat(nuevoExtraMonto) }]);
                  setNuevoExtraConcepto('');
                  setNuevoExtraMonto('');
                }}
                className="neu-button"
                style={{ padding: '9px 15px', color: 'var(--accent-blue)', fontWeight: 'bold', fontSize: '0.85rem' }}
              >
                ➕ Agregar
              </button>
            </div>
          </div>

          {/* SECCIÓN: NOTAS EXTRA */}
          <div style={{ borderTop: '2px solid var(--bg-color)', paddingTop: '15px', marginTop: '5px' }}>
            <h4 style={{ color: 'var(--accent-blue)', margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>📝 Notas Extra</span>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'none' }}>Aparecen en el PDF impreso</span>
            </h4>
            {notasExtra.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                {notasExtra.map((nota, idx) => (
                  <div key={idx} className="neu-box animate-fade-in" style={{ padding: '8px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-color)', boxShadow: 'var(--shadow-inset)', borderRadius: '8px' }}>
                    <span style={{ fontSize: '0.85rem' }}>📝 {nota}</span>
                    <button type="button" onClick={() => setNotasExtra(notasExtra.filter((_, i) => i !== idx))} style={{ border: 'none', background: 'none', color: 'var(--accent-danger)', cursor: 'pointer', fontSize: '0.9rem', padding: '2px' }}>🗑️</button>
                  </div>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <input
                type="text"
                className="neu-input"
                placeholder="Ej. Helado de limón de cortesía"
                value={nuevaNota}
                onChange={(e) => setNuevaNota(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!nuevaNota.trim()) return; setNotasExtra([...notasExtra, nuevaNota.trim()]); setNuevaNota(''); }}}
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className="neu-button"
                onClick={() => { if (!nuevaNota.trim()) return; setNotasExtra([...notasExtra, nuevaNota.trim()]); setNuevaNota(''); }}
                style={{ padding: '9px 15px', color: 'var(--accent-blue)', fontWeight: 'bold', fontSize: '0.85rem', whiteSpace: 'nowrap' }}
              >
                ➕ Agregar nota
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '15px', marginTop: '20px' }}>
            <button
              type="submit"
              className="neu-button"
              disabled={submitting}
              style={{ flex: 1, color: 'var(--accent-success)', fontWeight: 'bold' }}
            >
              {submitting ? 'GUARDANDO...' : '💾 GUARDAR CAMBIOS'}
            </button>
            <button
              type="button"
              className="neu-button"
              onClick={onClose}
              disabled={submitting}
              style={{ flex: 1, color: 'var(--accent-danger)', fontWeight: 'bold' }}
            >
              CANCELAR
            </button>
          </div>
        </form>

        {showOrdenarModal && (
          <OrdenarPaquetesModal
            isOpen={showOrdenarModal}
            onClose={() => setShowOrdenarModal(false)}
          />
        )}
      </div>
    </div>
  );
};

// Componente Modal de Gestión de Anticipos (Abonar/Liquidar)
const AbonarLiquidarModal = ({ reservacion, paquetesFirestore = [], onClose, user }) => {
  const [abonos, setAbonos] = useState(reservacion.abonos || []);
  const [fechaAbono, setFechaAbono] = useState(() => {
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const yyyy = today.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  });
  const [metodoPago, setMetodoPago] = useState('Efectivo');
  const [tipoTarjeta, setTipoTarjeta] = useState('');
  const [montoAbono, setMontoAbono] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const totalEvento = calcularTotalVenta(reservacion, paquetesFirestore);
  const totalAbonado = abonos.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0);
  const saldoRestante = Math.max(0, totalEvento - totalAbonado);

  const limpiarFechaReservacion = (fechaDb) => {
    if (!fechaDb) return '00000000';
    if (fechaDb.includes('-')) {
      const [yyyy, mm, dd] = fechaDb.split('-');
      return `${dd}${mm}${yyyy}`;
    }
    return fechaDb.replace(/[\/\-]/g, '');
  };

  const formatFechaTicket = (fechaStr) => {
    if (!fechaStr) return 'Sin fecha';
    if (fechaStr.includes('-')) {
      const [y, m, d] = fechaStr.split('-');
      return `${d}/${m}/${y}`;
    }
    return fechaStr;
  };

  const getCommonTicketStyles = () => `
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
      color: #000 !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: 'Courier New', Courier, monospace;
      background: #fff;
      display: flex;
      justify-content: center;
      padding: 10px;
    }
    .ticket {
      width: 290px;
      max-width: 100%;
      border: 2px solid #000;
      border-radius: 6px;
      padding: 14px 10px;
      font-size: 12px;
      line-height: 1.35;
      background: #fff;
    }
    .header {
      text-align: center;
      border-bottom: 2px solid #000;
      padding-bottom: 8px;
      margin-bottom: 8px;
    }
    .header h1 {
      font-size: 22px;
      font-weight: 900;
      letter-spacing: 2px;
      margin-bottom: 2px;
    }
    .header .sub {
      font-size: 13px;
      font-weight: bold;
      text-transform: uppercase;
      margin-bottom: 4px;
    }
    .header .address {
      font-size: 10.5px;
      font-weight: bold;
      line-height: 1.25;
    }
    .meta {
      font-size: 11.5px;
      font-weight: bold;
      border-bottom: 1px dashed #000;
      padding-bottom: 6px;
      margin-bottom: 8px;
    }
    .meta-row {
      display: flex;
      justify-content: space-between;
      margin: 2px 0;
    }
    .title-badge {
      text-align: center;
      font-size: 13px;
      font-weight: 900;
      letter-spacing: 0.5px;
      border: 2px solid #000;
      padding: 5px;
      margin: 8px 0;
      text-transform: uppercase;
    }
    .section-title {
      font-size: 11.5px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin: 6px 0 3px 0;
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin: 3px 0;
      font-size: 12px;
    }
    .row .lbl {
      font-weight: bold;
      color: #000;
      min-width: 90px;
    }
    .row .val {
      font-weight: bold;
      text-align: right;
      max-width: 65%;
      word-break: break-word;
    }
    .divider-dashed {
      border-top: 1px dashed #000;
      margin: 8px 0;
    }
    .divider-double {
      border-top: 2px solid #000;
      margin: 8px 0;
    }
    .table-abonos {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
      margin: 6px 0;
    }
    .table-abonos th {
      border-bottom: 2px solid #000;
      border-top: 1px solid #000;
      padding: 4px 2px;
      text-align: left;
      font-weight: 900;
      font-size: 11px;
    }
    .table-abonos td {
      padding: 5px 2px;
      border-bottom: 1px dashed #000;
      font-weight: bold;
    }
    .monto-highlight {
      border: 2px solid #000;
      padding: 8px 6px;
      margin: 8px 0;
      text-align: center;
    }
    .monto-highlight .monto-lbl {
      font-size: 12px;
      font-weight: 900;
      text-transform: uppercase;
    }
    .monto-highlight .monto-val {
      font-size: 22px;
      font-weight: 900;
      margin-top: 3px;
    }
    .status-badge {
      border: 2px solid #000;
      padding: 6px 4px;
      text-align: center;
      font-weight: 900;
      font-size: 12px;
      margin: 8px 0;
      text-transform: uppercase;
    }
    .whatsapp-box {
      border: 1px dashed #000;
      border-radius: 4px;
      padding: 6px 4px;
      text-align: center;
      font-size: 11px;
      line-height: 1.3;
      margin: 9px 0;
      font-weight: bold;
    }
    .rules-box {
      font-size: 10.5px;
      line-height: 1.25;
      margin: 8px 0;
      border-top: 1px dashed #000;
      padding-top: 6px;
    }
    .rules-box .rules-title {
      font-weight: 900;
      text-align: center;
      text-transform: uppercase;
      margin-bottom: 4px;
      font-size: 11px;
    }
    .footer-despedida {
      text-align: center;
      margin-top: 8px;
      border-top: 2px solid #000;
      padding-top: 8px;
      font-size: 12px;
      font-weight: 900;
      line-height: 1.35;
    }
    @media print {
      @page { margin: 0; size: auto; }
      body { padding: 0; margin: 0; }
      .ticket {
        border: none !important;
        padding: 0 0 10mm 0 !important;
        width: 100% !important;
        max-width: 72mm !important;
      }
    }
  `;

  const getTicketHeaderHtml = (folio, hoy) => {
    const dd = String(hoy.getDate()).padStart(2, '0');
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const yyyy = hoy.getFullYear();
    const hh = String(hoy.getHours()).padStart(2, '0');
    const min = String(hoy.getMinutes()).padStart(2, '0');
    const ss = String(hoy.getSeconds()).padStart(2, '0');

    return `
      <div class="header">
        <h1>SKY ZONE</h1>
        <div class="sub">Sucursal Santa Fe</div>
        <div class="address">
          SKY ZONE SANTA FE<br>
          Prol. Paseo de la Reforma 400, Santa Fe, Zedec Sta Fé,<br>
          Álvaro Obregón, 01210 Ciudad de México, CDMX
        </div>
      </div>

      <div class="meta">
        <div class="meta-row">
          <span>FOLIO: <strong>${escaparHtml(folio)}</strong></span>
          <span>CAJA: <strong>EVENTOS</strong></span>
        </div>
        <div class="meta-row">
          <span>FECHA: <strong>${dd}/${mm}/${yyyy}</strong></span>
          <span>HORA: <strong>${hh}:${min}:${ss}</strong></span>
        </div>
        <div class="meta-row">
          <span>Cajero: <strong>${escaparHtml((user?.nombre || 'Administración').toUpperCase())}</strong></span>
        </div>
      </div>
    `;
  };

  const getTicketFooterHtml = () => `
    <div class="whatsapp-box">
      ★ RESERVACIONES Y EVENTOS ★<br>
      Para reservar tu evento privado, contáctanos<br>
      vía WhatsApp al siguiente número:<br>
      <strong>+52 55 5476 5425</strong>
    </div>

    <div class="rules-box">
      <div class="rules-title">Reglas de Seguridad del Parque</div>
      1. Uso obligatorio de SkySocks en trampolines.<br>
      2. Respete las instrucciones del Staff en todo momento.<br>
      3. Prohibido saltar bajo la influencia de alcohol y/o drogas.<br>
      4. Saltadores que incumplan las reglas tras 3 avisos serán retirados 5 minutos sin derecho a reembolso.
    </div>

    <div class="footer-despedida">
      <div>¡GRACIAS POR VOLAR CON NOSOTROS!</div>
      <div style="margin-top: 4px; font-style: italic; letter-spacing: 1px;">HAVE FUN, FLY SAFE!</div>
    </div>
  `;

  // Imprimir Ticket Individual de Abono
  const imprimirTicketAbono = (abOriginal) => {
    const ab = escaparTextos(abOriginal);
    const rv = escaparTextos(reservacion);
    const hoy = new Date();
    const fechaEvento = formatFechaTicket(reservacion.fecha);
    const iva = totalEvento - (totalEvento / 1.16);
    const subtotal = totalEvento - iva;

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Ticket Abono - ${ab.folio}</title>
  <style>${getCommonTicketStyles()}</style>
</head>
<body>
  <div class="ticket">
    ${getTicketHeaderHtml(ab.folio, hoy)}

    <div class="title-badge">COMPROBANTE DE ANTICIPO</div>

    <div class="section-title">DATOS DEL EVENTO</div>
    <div class="row">
      <span class="lbl">Cliente:</span>
      <span class="val">${rv.cliente || '---'}</span>
    </div>
    <div class="row">
      <span class="lbl">Paquete:</span>
      <span class="val">${rv.paquete || '---'}</span>
    </div>
    <div class="row">
      <span class="lbl">Fecha Evento:</span>
      <span class="val">${fechaEvento}</span>
    </div>
    ${rv.horaInicio ? `
    <div class="row">
      <span class="lbl">Horario:</span>
      <span class="val">${rv.horaInicio}${rv.horaFin ? ' - ' + rv.horaFin : ''}</span>
    </div>` : ''}
    ${rv.telefono ? `
    <div class="row">
      <span class="lbl">Teléfono:</span>
      <span class="val">${rv.telefono}</span>
    </div>` : ''}

    <div class="divider-dashed"></div>

    <div class="section-title">DETALLE DEL PAGO</div>
    <div class="row">
      <span class="lbl">Fecha de Pago:</span>
      <span class="val">${ab.fecha || '---'}</span>
    </div>
    <div class="row">
      <span class="lbl">Forma de Pago:</span>
      <span class="val" style="text-transform: uppercase;">${ab.tipoTarjeta ? `TARJETA ${ab.tipoTarjeta}` : (ab.metodoPago || '---')}</span>
    </div>

    <div class="monto-highlight">
      <div class="monto-lbl">ABONO RECIBIDO</div>
      <div class="monto-val">$${parseFloat(ab.monto).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</div>
    </div>

    <div class="divider-dashed"></div>

    <div class="section-title">ESTADO DE CUENTA DEL EVENTO</div>
    <div class="row">
      <span class="lbl">Subtotal:</span>
      <span class="val">$${subtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="row">
      <span class="lbl">IVA Incluido (16%):</span>
      <span class="val">$${iva.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="row" style="font-size: 13px; font-weight: 900; margin-top: 4px;">
      <span class="lbl">PRECIO TOTAL:</span>
      <span class="val">$${totalEvento.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="row" style="font-size: 12.5px; font-weight: 900; margin-top: 2px;">
      <span class="lbl">Total Abonado:</span>
      <span class="val">$${totalAbonado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="row" style="font-size: 13px; font-weight: 900; margin-top: 2px;">
      <span class="lbl">Saldo Restante:</span>
      <span class="val">$${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>

    ${saldoRestante === 0 ? `
    <div class="status-badge">★★★ EVENTO TOTALMENTE LIQUIDADO ★★★</div>
    ` : `
    <div class="status-badge">*** SALDO PENDIENTE POR LIQUIDAR ***</div>
    `}

    <div class="divider-double"></div>

    ${getTicketFooterHtml()}
  </div>
  <script>window.onload = () => { window.print(); };<\/script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=380,height=650');
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  };

  // Imprimir Recibo Total del Evento (Estado de Cuenta General con todos los abonos)
  const imprimirReciboTotalEvento = () => {
    const rv = escaparTextos(reservacion);
    const hoy = new Date();
    const fechaEvento = formatFechaTicket(reservacion.fecha);
    const iva = totalEvento - (totalEvento / 1.16);
    const subtotal = totalEvento - iva;
    const revFolioLimpio = limpiarFechaReservacion(reservacion.fecha);
    const folioGeneral = `REC-${revFolioLimpio}-${(reservacion.id || 'EV').substring(0, 5).toUpperCase()}`;

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Recibo Total Evento - ${rv.cliente || 'SkyZone'}</title>
  <style>${getCommonTicketStyles()}</style>
</head>
<body>
  <div class="ticket">
    ${getTicketHeaderHtml(folioGeneral, hoy)}

    <div class="title-badge">RECIBO TOTAL / ESTADO DE CUENTA</div>

    <div class="section-title">DATOS DEL EVENTO</div>
    <div class="row">
      <span class="lbl">Cliente:</span>
      <span class="val">${rv.cliente || '---'}</span>
    </div>
    ${rv.telefono ? `
    <div class="row">
      <span class="lbl">Teléfono:</span>
      <span class="val">${rv.telefono}</span>
    </div>` : ''}
    <div class="row">
      <span class="lbl">Paquete:</span>
      <span class="val">${rv.paquete || '---'}</span>
    </div>
    <div class="row">
      <span class="lbl">Fecha Evento:</span>
      <span class="val">${fechaEvento}</span>
    </div>
    ${rv.horaInicio ? `
    <div class="row">
      <span class="lbl">Horario:</span>
      <span class="val">${rv.horaInicio}${rv.horaFin ? ' - ' + rv.horaFin : ''}</span>
    </div>` : ''}
    ${rv.espacio && reservacion.espacio !== 'Sin definir' ? `
    <div class="row">
      <span class="lbl">Espacio:</span>
      <span class="val">${rv.espacio}</span>
    </div>` : ''}
    ${rv.numSaltadores || reservacion.numInvitados ? `
    <div class="row">
      <span class="lbl">Invitados:</span>
      <span class="val">${rv.numSaltadores || reservacion.numInvitados}</span>
    </div>` : ''}

    <div class="divider-dashed"></div>

    <div class="section-title">DESGLOSE FINANCIERO</div>
    <div class="row">
      <span class="lbl">Subtotal:</span>
      <span class="val">$${subtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="row">
      <span class="lbl">IVA (16%):</span>
      <span class="val">$${iva.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="row" style="font-size: 14px; font-weight: 900; margin: 4px 0;">
      <span class="lbl">TOTAL EVENTO:</span>
      <span class="val">$${totalEvento.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>

    <div class="divider-dashed"></div>

    <div class="section-title">HISTORIAL DE ABONOS REGISTRADOS (${abonos.length})</div>
    ${abonos.length === 0 ? `
      <div style="text-align: center; font-style: italic; padding: 6px 0;">No se han registrado abonos aún.</div>
    ` : `
      <table class="table-abonos">
        <thead>
          <tr>
            <th>FECHA</th>
            <th>MÉTODO</th>
            <th>FOLIO</th>
            <th style="text-align: right;">MONTO</th>
          </tr>
        </thead>
        <tbody>
          ${abonos.map(escaparTextos).map(ab => `
            <tr>
              <td>${ab.fecha}</td>
              <td style="text-transform: uppercase;">${ab.tipoTarjeta ? `TARJETA ${ab.tipoTarjeta}` : (ab.metodoPago || '---')}</td>
              <td style="font-size: 10px;">${ab.folio}</td>
              <td style="text-align: right;">$${parseFloat(ab.monto).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `}

    <div class="divider-double"></div>

    <div class="row" style="font-size: 13px; font-weight: 900;">
      <span class="lbl">TOTAL ABONADO:</span>
      <span class="val">$${totalAbonado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="row" style="font-size: 14px; font-weight: 900; margin-top: 3px;">
      <span class="lbl">SALDO RESTANTE:</span>
      <span class="val">$${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>

    ${saldoRestante === 0 ? `
    <div class="status-badge">★★★ EVENTO TOTALMENTE LIQUIDADO ★★★</div>
    ` : `
    <div class="status-badge">*** SALDO PENDIENTE: $${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ***</div>
    `}

    <div class="divider-double"></div>

    ${getTicketFooterHtml()}
  </div>
  <script>window.onload = () => { window.print(); };<\/script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=380,height=720');
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  };

  const registrarAbono = async (e) => {
    e.preventDefault();
    if (!fechaAbono.trim()) {
      alert("Por favor ingresa la fecha del pago.");
      return;
    }
    const dateRegex = /^\d{2}\/\d{2}\/\d{4}$/;
    if (!dateRegex.test(fechaAbono.trim())) {
      alert("La fecha del abono debe estar en formato DD/MM/YYYY.");
      return;
    }
    const monto = parseFloat(montoAbono);
    if (isNaN(monto) || monto <= 0) {
      alert("Por favor ingresa un monto válido mayor a $0.00.");
      return;
    }
    if (totalEvento > 0 && monto > saldoRestante) {
      alert(`El monto ingresado ($${monto.toLocaleString('es-MX', { minimumFractionDigits: 2 })}) supera al saldo restante del evento ($${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })}).`);
      return;
    }
    // Validar la tarjeta ANTES de marcar "Guardando...": antes se validaba después y el
    // botón se quedaba bloqueado en "Guardando..." hasta cerrar el modal.
    if (metodoPago === 'Tarjeta' && !tipoTarjeta) {
      alert("Por favor selecciona el tipo de tarjeta (AMEX, VISA o MASTERCARD).");
      return;
    }
    if (submitting) return;

    setSubmitting(true);

    // Generar Folio
    const fechaPagoLimpia = fechaAbono.trim().replace(/[\/\-]/g, '');
    const fechaRevLimpia = limpiarFechaReservacion(reservacion.fecha);
    const randomNum = Math.floor(100 + Math.random() * 900);
    const folio = `${fechaPagoLimpia}-${fechaRevLimpia}-${randomNum}`;

    const nuevoAbono = {
      folio,
      fecha: fechaAbono.trim(),
      metodoPago: metodoPago === 'Tarjeta' ? `Tarjeta (${tipoTarjeta})` : metodoPago,
      tipoTarjeta: metodoPago === 'Tarjeta' ? tipoTarjeta : null,
      monto
    };

    // Crear timestamp a partir de la fecha introducida (12:00 PM para evitar problemas de zona horaria)
    const [dd, mm, yyyy] = fechaAbono.trim().split('/');
    const abonoDateObj = new Date(parseInt(yyyy), parseInt(mm) - 1, parseInt(dd), 12, 0, 0);
    const abonoIsoString = abonoDateObj.toISOString();
    const abonoTimestamp = abonoDateObj.getTime();

    const nuevosAbonos = [...abonos, nuevoAbono];

    try {
      await updateDoc(doc(db, 'reservaciones', reservacion.id), {
        abonos: nuevosAbonos
      });
      
      // Registrar en la colección 'ventas' para que aparezca en el Dashboard
      await addDoc(collection(db, 'ventas'), {
        area: 'Eventos',
        cajero: user?.nombre || 'Admin',
        total: monto,
        metodoPago: metodoPago === 'Tarjeta' ? `Tarjeta (${tipoTarjeta})` : metodoPago,
        tipoTarjeta: metodoPago === 'Tarjeta' ? tipoTarjeta : null,
        pagoEfectivo: metodoPago === 'Efectivo' ? monto : 0,
        pagoTarjeta: metodoPago === 'Tarjeta' ? monto : 0,
        pagoAmex: (metodoPago === 'Tarjeta' && tipoTarjeta === 'AMEX') ? monto : 0,
        pagoVisa: (metodoPago === 'Tarjeta' && tipoTarjeta === 'VISA') ? monto : 0,
        pagoMastercard: (metodoPago === 'Tarjeta' && tipoTarjeta === 'MASTERCARD') ? monto : 0,
        pagoTransferencia: metodoPago === 'Transferencia' ? monto : 0,
        pagoClip: metodoPago === 'Link de pago/CLIP' ? monto : 0,
        fecha: abonoIsoString,
        timestamp: abonoTimestamp,
        productos: `Anticipo/Abono - Folio ${folio}`
      });

      setAbonos(nuevosAbonos);
      setMontoAbono('');
      setTipoTarjeta('');
      alert(`¡Anticipo registrado correctamente!\nFolio generado: ${folio}`);
    } catch (err) {
      console.error("Error al registrar abono:", err);
      alert("Error al conectar con la base de datos.");
    } finally {
      setSubmitting(false);
    }
  };

  const eliminarAbono = async (idx, folio) => {
    if (window.confirm(`¿Estás seguro de que deseas eliminar permanentemente el abono con folio ${folio}?`)) {
      const filtrados = abonos.filter((_, i) => i !== idx);
      try {
        await updateDoc(doc(db, 'reservaciones', reservacion.id), {
          abonos: filtrados
        });
        setAbonos(filtrados);
        alert("Abono eliminado exitosamente.");
      } catch (err) {
        console.error("Error al eliminar abono:", err);
        alert("Hubo un error al eliminar el abono.");
      }
    }
  };

  return (
    <div className="modal-overlay" style={{ display: 'flex', position: 'fixed', zIndex: 1000, left: 0, top: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', overflowY: 'auto', padding: '20px' }}>
      <div className="neu-box" style={{ padding: '30px', width: '100%', maxWidth: '650px', background: 'var(--bg-color)', borderRadius: '16px', maxHeight: '90vh', overflowY: 'auto', textAlign: 'left' }}>
        
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '2px solid var(--bg-color)', paddingBottom: '12px' }}>
          <h2 className="text-gradient-blue" style={{ marginTop: 0, marginBottom: 0, fontSize: '1.6rem' }}>💰 Registrar / Liquidar Anticipos</h2>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button 
              type="button" 
              onClick={imprimirReciboTotalEvento}
              className="neu-button"
              style={{ padding: '8px 16px', fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--accent-blue)', display: 'flex', alignItems: 'center', gap: '6px' }}
              title="Imprimir ticket del recibo total del evento con subtotal, IVA y desglose de abonos"
            >
              🖨️ Recibo Total Evento
            </button>
            <button 
              type="button" 
              onClick={onClose}
              className="neu-button"
              style={{ padding: '8px 15px', fontSize: '0.8rem', fontWeight: 'bold' }}
            >
              Cerrar [X]
            </button>
          </div>
        </div>

        <div style={{ marginBottom: '20px' }}>
          <h4 style={{ margin: '0 0 5px 0', color: 'var(--text-main)', fontSize: '1.2rem' }}>Cliente: {reservacion.cliente}</h4>
          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            📅 Fecha Evento: <strong>{reservacion.fecha ? formatFecha(reservacion.fecha) : 'Sin fecha'}</strong> • Paquete: <strong>{reservacion.paquete}</strong>
          </p>
        </div>

        {/* Tarjetas de Saldos */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '15px', marginBottom: '25px' }}>
          <div className="neu-box" style={{ padding: '12px', textAlign: 'center', background: 'var(--bg-color)', boxShadow: 'var(--shadow-inset)' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>COSTO TOTAL</span>
            <h4 style={{ margin: '5px 0 0 0', fontSize: '1.2rem', color: 'var(--text-main)' }}>
              ${totalEvento.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
            </h4>
          </div>
          <div className="neu-box" style={{ padding: '12px', textAlign: 'center', background: 'var(--bg-color)', boxShadow: 'var(--shadow-inset)' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>TOTAL ABONADO</span>
            <h4 style={{ margin: '5px 0 0 0', fontSize: '1.2rem', color: 'var(--accent-blue)' }}>
              ${totalAbonado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
            </h4>
          </div>
          <div className="neu-box" style={{ padding: '12px', textAlign: 'center', background: 'var(--bg-color)', boxShadow: 'var(--shadow-inset)' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>SALDO RESTANTE</span>
            <h4 style={{ margin: '5px 0 0 0', fontSize: '1.2rem', color: saldoRestante === 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
              ${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
            </h4>
          </div>
        </div>

        {/* Insignia de Liquidación */}
        {totalEvento > 0 && totalAbonado > 0 && saldoRestante === 0 && (
          <div className="neu-box animate-fade-in" style={{ padding: '15px', textAlign: 'center', background: 'rgba(16, 185, 129, 0.08)', border: '2px solid var(--accent-success)', borderRadius: '12px', marginBottom: '25px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
            <h3 style={{ margin: 0, color: 'var(--accent-success)', fontSize: '1.2rem', fontWeight: 'bold' }}>🎉 EVENTO TOTALMENTE LIQUIDADO</h3>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>No se requieren abonos adicionales para esta reservación.</p>
          </div>
        )}

        {/* Advertencia si el evento tiene costo $0 */}
        {totalEvento === 0 && (
          <div className="neu-box animate-fade-in" style={{ padding: '14px', textAlign: 'center', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid var(--accent-danger)', borderRadius: '12px', marginBottom: '25px' }}>
            <h4 style={{ margin: '0 0 4px 0', color: 'var(--accent-danger)', fontSize: '0.95rem' }}>⚠️ Costo del evento no configurado ($0.00)</h4>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              El paquete asignado ({reservacion.paquete}) no tiene costo en el catálogo o la reservación no tiene precio definido. Puedes editar la reservación para asignarle un precio manual.
            </p>
          </div>
        )}

        {/* Historial de Abonos */}
        <div style={{ marginBottom: '25px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
            <h4 style={{ color: 'var(--accent-blue)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.5px', fontSize: '0.9rem' }}>
              📜 Historial de Abonos Registrados ({abonos.length})
            </h4>
            <button
              type="button"
              onClick={imprimirReciboTotalEvento}
              className="neu-button"
              style={{ padding: '6px 12px', fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--accent-blue)', display: 'flex', alignItems: 'center', gap: '6px' }}
              title="Imprimir ticket del recibo completo con todos los abonos"
            >
              🖨️ Recibo Completo
            </button>
          </div>
          
          {abonos.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.85rem', textAlign: 'center', padding: '15px', border: '1px dashed var(--bg-color)', borderRadius: '10px' }}>
              No se han registrado abonos para esta reservación.
            </p>
          ) : (
            <div style={{ maxHeight: '180px', overflowY: 'auto', border: '1px solid var(--bg-color)', borderRadius: '10px', padding: '5px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--bg-color)', textAlign: 'left' }}>
                    <th style={{ padding: '8px', color: 'var(--text-muted)' }}>Folio del Pago</th>
                    <th style={{ padding: '8px', color: 'var(--text-muted)' }}>Fecha</th>
                    <th style={{ padding: '8px', color: 'var(--text-muted)' }}>Método</th>
                    <th style={{ padding: '8px', color: 'var(--text-muted)' }}>Monto</th>
                    <th style={{ padding: '8px', color: 'var(--text-muted)', textAlign: 'center' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {abonos.map((ab, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--bg-color)' }}>
                      <td style={{ padding: '8px', fontFamily: 'monospace', fontWeight: 'bold' }}>{ab.folio}</td>
                      <td style={{ padding: '8px' }}>{ab.fecha}</td>
                      <td style={{ padding: '8px' }}>
                        <span style={{ 
                          fontSize: '0.7rem', 
                          padding: '2px 6px', 
                          borderRadius: '8px', 
                          background: ab.metodoPago === 'Efectivo' 
                            ? 'rgba(16, 185, 129, 0.1)' 
                            : ab.metodoPago === 'Debito' 
                              ? 'rgba(245, 158, 11, 0.1)' 
                              : ab.metodoPago === 'Credito'
                                ? 'rgba(236, 72, 153, 0.1)'
                                : ab.metodoPago === 'Transferencia'
                                  ? 'rgba(139, 92, 246, 0.1)'
                                  : (ab.metodoPago?.includes('CLIP') || ab.metodoPago?.includes('Link'))
                                    ? 'rgba(249, 115, 22, 0.15)'
                                    : 'rgba(59, 130, 246, 0.1)',
                          color: ab.metodoPago === 'Efectivo' 
                            ? 'var(--accent-success)' 
                            : ab.metodoPago === 'Debito' 
                              ? 'var(--accent-warning)' 
                              : ab.metodoPago === 'Credito'
                                ? '#ec4899'
                                : ab.metodoPago === 'Transferencia'
                                  ? '#8b5cf6'
                                  : (ab.metodoPago?.includes('CLIP') || ab.metodoPago?.includes('Link'))
                                    ? '#ea580c'
                                    : 'var(--accent-blue)',
                          fontWeight: 'bold'
                        }}>
                          {ab.tipoTarjeta ? `Tarjeta (${ab.tipoTarjeta})` : ab.metodoPago}
                        </span>
                      </td>
                      <td style={{ padding: '8px', fontWeight: 'bold' }}>
                        ${parseFloat(ab.monto).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ padding: '8px', textAlign: 'center' }}>
                        <div style={{ display: 'flex', gap: '4px', justifyContent: 'center', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={() => imprimirTicketAbono(ab)}
                            style={{ border: 'none', background: 'none', color: 'var(--accent-blue)', cursor: 'pointer', fontSize: '1rem' }}
                            title="Imprimir ticket de este abono"
                          >
                            🖨️
                          </button>
                          <button
                            type="button"
                            onClick={() => eliminarAbono(idx, ab.folio)}
                            style={{ border: 'none', background: 'none', color: 'var(--accent-danger)', cursor: 'pointer', fontSize: '1rem' }}
                            title="Eliminar registro"
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Formulario de Registro (Solo si el saldo es mayor a 0) */}
        {saldoRestante > 0 && (
          <div className="neu-box" style={{ padding: '20px', background: 'rgba(59, 130, 246, 0.02)', border: '1px dashed rgba(59, 130, 246, 0.3)', borderRadius: '12px' }}>
            <h4 style={{ color: 'var(--accent-blue)', margin: '0 0 15px 0', textTransform: 'uppercase', letterSpacing: '0.5px', fontSize: '0.9rem' }}>
              ✍️ Registrar Nuevo Abono
            </h4>
            <form onSubmit={registrarAbono} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div style={{ display: 'flex', gap: '15px' }}>
                <div style={{ flex: 1.5 }}>
                  <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>📅 FECHA DEL ABONO</label>
                  <input 
                    type="text" 
                    className="neu-input" 
                    value={fechaAbono}
                    onChange={(e) => setFechaAbono(e.target.value)}
                    style={{ marginTop: '5px' }}
                    required
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>💳 MÉTODO DE PAGO</label>
                  <select 
                    className="neu-input"
                    value={metodoPago}
                    onChange={(e) => {
                      setMetodoPago(e.target.value);
                      if (e.target.value !== 'Tarjeta') setTipoTarjeta('');
                    }}
                    style={{ marginTop: '5px' }}
                  >
                    <option value="Efectivo">Efectivo</option>
                    <option value="Tarjeta">Tarjeta</option>
                    <option value="Transferencia">Transferencia</option>
                    <option value="Link de pago/CLIP">Link de pago/CLIP</option>
                  </select>
                </div>
              </div>

              {metodoPago === 'Tarjeta' && (
                <div className="animate-fade-in" style={{ padding: '12px', background: 'var(--bg-color)', borderRadius: '10px', border: '1px solid var(--accent-blue)' }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--accent-blue)', fontWeight: 'bold', marginBottom: '8px' }}>
                    💳 SELECCIONA EL TIPO DE TARJETA (OBLIGATORIO):
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                    {['AMEX', 'VISA', 'MASTERCARD'].map(brand => (
                      <button
                        key={brand}
                        type="button"
                        className={tipoTarjeta === brand ? 'neu-button' : 'neu-box'}
                        onClick={() => setTipoTarjeta(brand)}
                        style={{
                          padding: '10px 4px',
                          cursor: 'pointer',
                          borderRadius: '8px',
                          fontWeight: 'bold',
                          fontSize: '0.85rem',
                          border: tipoTarjeta === brand ? '2px solid var(--accent-blue)' : '1px solid transparent',
                          color: tipoTarjeta === brand ? 'var(--accent-blue)' : 'var(--text-main)',
                          background: tipoTarjeta === brand ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-color)',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        {brand === 'AMEX' && '🟦 '}
                        {brand === 'VISA' && '🔵 '}
                        {brand === 'MASTERCARD' && '🔴 '}
                        {brand}
                      </button>
                    ))}
                  </div>
                  {!tipoTarjeta && (
                    <p style={{ margin: '6px 0 0 0', fontSize: '0.72rem', color: 'var(--accent-danger)', fontWeight: 600 }}>
                      * Obligatorio seleccionar AMEX, VISA o MASTERCARD
                    </p>
                  )}
                </div>
              )}
              
              <div style={{ display: 'flex', gap: '15px', alignItems: 'flex-end', borderTop: '1px solid var(--bg-color)', paddingTop: '12px' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>💰 MONTO A ABONAR ($)</label>
                  <input 
                    type="number" 
                    className="neu-input" 
                    placeholder={`Ingresa el monto (Monto máximo disponible: $${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })})`}
                    value={montoAbono}
                    onChange={(e) => setMontoAbono(e.target.value)}
                    style={{ marginTop: '5px', width: '100%', fontSize: '1.1rem', fontWeight: 'bold' }}
                    min="0.01"
                    step="0.01"
                    required
                  />
                </div>
                <button
                  type="submit"
                  className="neu-button"
                  disabled={submitting}
                  style={{ padding: '12px 25px', color: 'var(--accent-success)', fontWeight: 'bold', fontSize: '0.95rem', minWidth: '160px', height: '44px' }}
                >
                  {submitting ? 'Guardando...' : '💾 Registrar Abono'}
                </button>
              </div>
            </form>
            <p style={{ margin: '8px 0 0 0', fontSize: '0.7rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
              * Se generará automáticamente un número de folio concatenado al registrar.
            </p>
          </div>
        )}

      </div>
    </div>
  );
};

// Componente de Simulación de Google Calendar
const GoogleCalendarModal = ({ 
  eventosReservados, 
  calendarDate, 
  setCalendarDate, 
  onClose, 
  onEditEvent, 
  onAbonarEvent,
  onPrintEvent
}) => {
  const [selectedEventDetail, setSelectedEventDetail] = useState(null);
  const [selectedDayEvents, setSelectedDayEvents] = useState(null);

  const meses = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];

  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();

  const prevMonth = () => {
    setCalendarDate(new Date(year, month - 1, 1));
  };

  const nextMonth = () => {
    setCalendarDate(new Date(year, month + 1, 1));
  };

  const goToday = () => {
    setCalendarDate(new Date());
  };

  // Matemática de grilla mensual (42 celdas)
  const firstDayIndexRaw = new Date(year, month, 1).getDay();
  const firstDayIndex = firstDayIndexRaw === 0 ? 6 : firstDayIndexRaw - 1;
  const totalDays = new Date(year, month + 1, 0).getDate();
  const prevTotalDays = new Date(year, month, 0).getDate();

  const dayCells = [];

  // Días previos
  for (let i = firstDayIndex - 1; i >= 0; i--) {
    dayCells.push({
      day: prevTotalDays - i,
      month: month === 0 ? 11 : month - 1,
      year: month === 0 ? year - 1 : year,
      isCurrentMonth: false
    });
  }

  // Días actuales
  for (let i = 1; i <= totalDays; i++) {
    dayCells.push({
      day: i,
      month: month,
      year: year,
      isCurrentMonth: true
    });
  }

  // Días posteriores
  const remainingCells = 42 - dayCells.length;
  for (let i = 1; i <= remainingCells; i++) {
    dayCells.push({
      day: i,
      month: month === 11 ? 0 : month + 1,
      year: month === 11 ? year + 1 : year,
      isCurrentMonth: false
    });
  }

  const pad = (n) => String(n).padStart(2, '0');

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;

  const getBadgeStyles = (paquete) => {
    switch (paquete) {
      case 'VIP':
        return { bg: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6', border: '1px solid rgba(139, 92, 246, 0.3)' };
      case 'Platinum':
        return { bg: 'rgba(59, 130, 246, 0.15)', color: 'var(--accent-blue)', border: '1px solid rgba(59, 130, 246, 0.3)' };
      case 'NTP $6299':
      case 'NTP $6100':
        return { bg: 'rgba(16, 185, 129, 0.15)', color: 'var(--accent-success)', border: '1px solid rgba(16, 185, 129, 0.3)' };
      case 'Grupos':
        return { bg: 'rgba(245, 158, 11, 0.15)', color: 'var(--accent-warning)', border: '1px solid rgba(245, 158, 11, 0.3)' };
      case 'Evento Privado':
        return { bg: 'rgba(107, 114, 128, 0.2)', color: 'var(--text-main)', border: '1px solid var(--text-muted)' };
      default:
        return { bg: 'rgba(59, 130, 246, 0.1)', color: 'var(--accent-blue)', border: '1px solid rgba(59, 130, 246, 0.2)' };
    }
  };

  return (
    <div className="modal-overlay" style={{ display: 'flex', position: 'fixed', zIndex: 1000, left: 0, top: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)', justifyContent: 'center', alignItems: 'center', padding: '20px' }}>
      <div className="neu-box animate-fade-in" style={{ padding: '25px', width: '95vw', maxWidth: '1200px', height: '90vh', background: 'var(--bg-color)', borderRadius: '20px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        
        {/* Header de Calendario */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '2px solid var(--bg-color)', paddingBottom: '15px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
            <h2 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.8rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
              📅 Calendario de Eventos
            </h2>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button onClick={prevMonth} className="neu-button" style={{ padding: '6px 12px', fontWeight: 'bold' }}>&lt;</button>
              <span style={{ fontSize: '1.2rem', fontWeight: 'bold', color: 'var(--text-main)', minWidth: '150px', textAlign: 'center' }}>
                {meses[month]} {year}
              </span>
              <button onClick={nextMonth} className="neu-button" style={{ padding: '6px 12px', fontWeight: 'bold' }}>&gt;</button>
              <button onClick={goToday} className="neu-button" style={{ padding: '6px 15px', fontWeight: 'bold', marginLeft: '10px', fontSize: '0.85rem' }}>Hoy</button>
            </div>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="neu-button"
            style={{ padding: '8px 18px', fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--accent-danger)' }}
          >
            Cerrar [X]
          </button>
        </div>

        {/* Nombres de días de la semana */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '5px', textAlign: 'center', marginBottom: '8px' }}>
          {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d, i) => (
            <div key={i} style={{ fontWeight: 'bold', fontSize: '0.85rem', color: i === 5 || i === 6 ? 'var(--accent-blue)' : 'var(--text-muted)', paddingBottom: '5px' }}>
              {d}
            </div>
          ))}
        </div>

        {/* Grilla del Calendario (Días del mes) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gridTemplateRows: 'repeat(6, minmax(130px, 1fr))', gap: '5px', flex: 1, overflowY: 'auto' }}>
          {dayCells.map((cell, idx) => {
            const cellDateStr = `${cell.year}-${pad(cell.month + 1)}-${pad(cell.day)}`;
            const isToday = cellDateStr === todayStr;
            const cellEvents = eventosReservados.filter(ev => ev.fecha === cellDateStr);

            return (
              <div 
                key={idx} 
                className="neu-box"
                onClick={() => {
                  if (cellEvents.length > 0) {
                    setSelectedDayEvents({
                      dateLabel: `${cell.day} de ${meses[cell.month]} ${cell.year}`,
                      events: cellEvents
                    });
                  }
                }}
                style={{ 
                  padding: '8px', 
                  background: cell.isCurrentMonth ? 'var(--bg-color)' : 'rgba(0,0,0,0.02)', 
                  boxShadow: 'var(--shadow-inset)',
                  borderRadius: '10px', 
                  display: 'flex', 
                  flexDirection: 'column', 
                  opacity: cell.isCurrentMonth ? 1 : 0.45,
                  minHeight: '130px',
                  minWidth: 0,
                  border: isToday ? '2px solid var(--accent-blue)' : '1px solid transparent',
                  position: 'relative',
                  cursor: cellEvents.length > 0 ? 'pointer' : 'default'
                }}
              >
                {/* Indicador de número de día */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '5px' }}>
                  <span style={{ 
                    fontSize: '0.8rem', 
                    fontWeight: 'bold', 
                    color: isToday ? '#fff' : 'var(--text-main)',
                    background: isToday ? 'var(--accent-blue)' : 'transparent',
                    padding: isToday ? '2px 6px' : '0',
                    borderRadius: isToday ? '50%' : 'none',
                    display: 'inline-block',
                    textAlign: 'center',
                    minWidth: isToday ? '20px' : 'auto'
                  }}>
                    {cell.day}
                  </span>
                </div>

                {/* Listado de eventos en esta celda (1 más caro, +N más si hay excedente) */}
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px', overflow: 'hidden', paddingRight: '2px' }}>
                  {(() => {
                    const sortedCellEvents = [...cellEvents].sort((a, b) => calcularTotalVenta(b) - calcularTotalVenta(a));
                    const previewEvents = sortedCellEvents.slice(0, 1);
                    const remainingCount = cellEvents.length - 1;

                    return (
                      <>
                        {previewEvents.map((ev) => {
                          const badge = getBadgeStyles(ev.paquete);
                          return (
                            <button
                              key={ev.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedEventDetail(ev);
                              }}
                              style={{
                                background: badge.bg,
                                color: badge.color,
                                border: badge.border,
                                borderRadius: '6px',
                                padding: '3px 6px',
                                fontSize: '0.68rem',
                                fontWeight: 'bold',
                                textAlign: 'left',
                                cursor: 'pointer',
                                width: '100%',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                transition: 'transform 0.1s ease',
                              }}
                              title={`${ev.cliente} - ${ev.paquete} ($${calcularTotalVenta(ev).toLocaleString('es-MX', { minimumFractionDigits: 2 })})`}
                              onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.02)'}
                              onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1.0)'}
                            >
                              👥 {ev.cliente} ({ev.paquete})
                            </button>
                          );
                        })}
                        {remainingCount > 0 && (
                          <div style={{
                            fontSize: '0.68rem',
                            fontWeight: 'bold',
                            color: 'var(--accent-blue)',
                            textAlign: 'center',
                            padding: '2px 0',
                            marginTop: '2px',
                            background: 'rgba(59, 130, 246, 0.05)',
                            borderRadius: '4px',
                            border: '1px dashed rgba(59, 130, 246, 0.2)'
                          }}>
                            +{remainingCount} más
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>
            );
          })}
        </div>

      </div>

      {/* Modal de Detalle de Evento Seleccionado */}
      {selectedEventDetail && (
        <EventDetailModal
          event={selectedEventDetail}
          onClose={() => setSelectedEventDetail(null)}
          onEdit={() => {
            onEditEvent(selectedEventDetail);
            setSelectedEventDetail(null);
          }}
          onAbonar={() => {
            onAbonarEvent(selectedEventDetail);
            setSelectedEventDetail(null);
          }}
          onPrint={() => {
            onPrintEvent(selectedEventDetail);
            setSelectedEventDetail(null);
          }}
        />
      )}

      {/* Modal de Eventos del Día */}
      {selectedDayEvents && (
        <DayEventsModal
          dateLabel={selectedDayEvents.dateLabel}
          events={selectedDayEvents.events}
          onClose={() => setSelectedDayEvents(null)}
          onSelectEvent={(ev) => {
            setSelectedEventDetail(ev);
            setSelectedDayEvents(null);
          }}
          getBadgeStyles={getBadgeStyles}
        />
      )}
    </div>
  );
};

// Componente Interno para Detalle de Evento Ficha Técnica
const EventDetailModal = ({ event, onClose, onEdit, onAbonar, onPrint }) => {
  const totalEvento = calcularTotalVenta(event);
  const totalAbonado = event.abonos ? event.abonos.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0) : 0;
  const saldoRestante = Math.max(0, totalEvento - totalAbonado);

  return (
    <div className="modal-overlay" style={{ display: 'flex', position: 'fixed', zIndex: 1100, left: 0, top: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' }}>
      <div className="neu-box animate-fade-in" style={{ padding: '30px', width: '90%', maxWidth: '700px', background: 'var(--bg-color)', borderRadius: '16px', border: '1px solid rgba(59, 130, 246, 0.2)', textAlign: 'left', maxHeight: '85vh', overflowY: 'auto' }}>
        
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '2px solid var(--bg-color)', paddingBottom: '12px' }}>
          <h3 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.5rem' }}>Ficha Técnica de Evento</h3>
          <button 
            type="button" 
            onClick={onClose}
            className="neu-button"
            style={{ padding: '6px 12px', fontSize: '0.8rem', fontWeight: 'bold' }}
          >
            Regresar
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
          {/* Columna Izquierda: Información Básica */}
          <div>
            <h4 style={{ margin: '0 0 12px 0', color: 'var(--accent-blue)', textTransform: 'uppercase', letterSpacing: '0.5px', fontSize: '0.85rem' }}>👤 Datos del Cliente</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.85rem' }}>
              <div><strong>Nombre:</strong> {event.cliente}</div>
              <div><strong>Teléfono:</strong> {event.telefono || 'Faltante'}</div>
              <div><strong>Email:</strong> {event.email || 'Faltante'}</div>
              <div><strong>Código Postal:</strong> {event.codigoPostal || 'Faltante'}</div>
            </div>

            <h4 style={{ margin: '15px 0 12px 0', color: 'var(--accent-blue)', textTransform: 'uppercase', letterSpacing: '0.5px', fontSize: '0.85rem' }}>🎉 Detalles de la Fiesta</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.85rem' }}>
              <div><strong>Fecha del Evento:</strong> {event.fecha ? formatFecha(event.fecha) : 'Sin fecha'} ({getDiaSemanaLabel(event.fecha)})</div>
              {(() => {
                const infoAbono = getPrimerAbonoInfo(event);
                if (!infoAbono) return null;
                return (
                  <div style={{ background: 'rgba(59, 130, 246, 0.08)', padding: '6px 10px', borderRadius: '8px', borderLeft: '3px solid var(--accent-blue)', margin: '2px 0' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      🗓️ {infoAbono.esAbono ? 'Día del Primer Abono (Reservación):' : 'Fecha de Registro:'}
                    </span>
                    <div style={{ fontSize: '0.92rem', fontWeight: 'bold', color: 'var(--accent-blue)', marginTop: '2px' }}>
                      {infoAbono.fecha}
                      {infoAbono.esAbono && infoAbono.monto > 0 && (
                        <span style={{ color: 'var(--accent-success)', marginLeft: '6px', fontSize: '0.82rem' }}>
                          (${infoAbono.monto.toLocaleString('es-MX', { minimumFractionDigits: 2 })})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}
              <div><strong>Festejad@:</strong> {event.festejado || 'Faltante'}</div>
              <div><strong>Paquete:</strong> <strong style={{ color: 'var(--text-main)' }}>{event.paquete}</strong></div>
              <div><strong>👤 Vendedor / Asesor:</strong> <span style={{ fontWeight: 'bold', color: 'var(--accent-orange)' }}>{event.vendedor || 'Sin definir'}</span></div>
              <div><strong>Espacio Asignado:</strong> <span style={{ fontWeight: 'bold', color: 'var(--accent-blue)' }}>{event.espacio && event.espacio !== 'Sin definir' ? (event.espacio === 'salon 1' ? 'Salón 1' : event.espacio === 'salon 2' ? 'Salón 2' : event.espacio === 'salon 3' ? 'Salón 3' : event.espacio === 'Cafeteria' ? 'Cafetería' : event.espacio) : 'Sin definir'}</span></div>
              <div><strong>Saltadores:</strong> {event.saltadores || 0} niños • <strong>Adultos:</strong> {event.adultos || 0}</div>
            </div>
          </div>

          {/* Columna Derecha: Alimentos y Tiempos */}
          <div>
            <h4 style={{ margin: '0 0 12px 0', color: 'var(--accent-blue)', textTransform: 'uppercase', letterSpacing: '0.5px', fontSize: '0.85rem' }}>🍕 Catering y F&B</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.85rem' }}>
              {Array.isArray(event.alimentos) && event.alimentos.length > 0 && (
                <div><strong>Alimentos:</strong> {event.alimentos.join(', ')}</div>
              )}
              <div><strong>Pizza:</strong> {Array.isArray(event.pizza) ? (event.pizza.length > 0 ? event.pizza.join(', ') : 'Pendiente') : (event.pizza && event.pizza !== 'Sin definir' ? event.pizza : 'Pendiente')}</div>
              <div><strong>Agua:</strong> {Array.isArray(event.agua) ? (event.agua.length > 0 ? event.agua.join(', ') : 'Pendiente') : (event.agua && event.agua !== 'Sin definir' ? event.agua : 'Pendiente')}</div>
              <div><strong>Pastel sabor:</strong> {event.pastel && event.pastel !== 'Sin definir' ? event.pastel : 'Pendiente'}</div>
              {event.adultosPaquete1 > 0 && <div><strong>Paq. 1 Adultos:</strong> {event.adultosPaquete1} pzas (${(event.adultosPaquete1 * 180).toLocaleString('es-MX')})</div>}
              {event.adultosPaquete21 > 0 && <div><strong>Paq. 2.1 Adultos (Hamburguesa):</strong> {event.adultosPaquete21} pzas (${(event.adultosPaquete21 * 220).toLocaleString('es-MX')})</div>}
              {event.adultosPaquete22 > 0 && <div><strong>Paq. 2.2 Adultos (Boneless):</strong> {event.adultosPaquete22} pzas (${(event.adultosPaquete22 * 220).toLocaleString('es-MX')})</div>}
              {event.adultosPaquete3 && event.adultosPaquete3 !== 'Sin definir' && (
                <div>
                  <strong>Paq. 3 Adultos ({event.adultosPaquete3}):</strong> {event.adultosPaquete3Qty || 1} paq. (${((event.adultosPaquete3Qty || 1) * (event.adultosPaquete3 === '100 Tacos' ? 1950 : event.adultosPaquete3 === '200 Tacos' ? 2650 : 3350)).toLocaleString('es-MX')})
                </div>
              )}
            </div>

            <h4 style={{ margin: '15px 0 12px 0', color: 'var(--accent-blue)', textTransform: 'uppercase', letterSpacing: '0.5px', fontSize: '0.85rem' }}>⏰ Cronograma</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.85rem' }}>
              <div><strong>Hora de Llegada:</strong> {event.horaLlegada || 'Sin definir'}</div>
              {event.horaGlow && <div><strong>Hora Show Glow:</strong> {event.horaGlow}</div>}
              {event.horaAlimentos && <div><strong>Hora Alimentos:</strong> {event.horaAlimentos}</div>}
              {event.horaPinata && <div><strong>Hora Piñata:</strong> {event.horaPinata}</div>}
              {event.horaPastel && <div><strong>Hora Pastel:</strong> {event.horaPastel}</div>}
              {Array.isArray(event.cronogramaExtra) && event.cronogramaExtra.map((item, idx) => (
                item && item.concepto && item.hora ? (
                  <div key={idx}><strong>{item.concepto}:</strong> {item.hora}</div>
                ) : null
              ))}
              <div><strong>Hora de Salida:</strong> {event.horaSalida || 'Sin definir'}</div>
            </div>
          </div>
        </div>

        {/* Sección de Conceptos Extras */}
        {Array.isArray(event.extras) && event.extras.length > 0 && (
          <div style={{ marginBottom: '20px', background: 'rgba(0,0,0,0.01)', padding: '12px', borderRadius: '10px', border: '1px solid var(--bg-color)' }}>
            <h4 style={{ margin: '0 0 8px 0', color: 'var(--accent-purple)', textTransform: 'uppercase', letterSpacing: '0.5px', fontSize: '0.8rem', fontWeight: 'bold' }}>➕ Cargos Extras</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {event.extras.map((ext, idx) => (
                ext && ext.concepto ? (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                    <span>• {ext.concepto}</span>
                    <strong>${parseFloat(ext.monto || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong>
                  </div>
                ) : null
              ))}
            </div>
          </div>
        )}

        {/* Desglose de Abonos Registrados */}
        {Array.isArray(event.abonos) && event.abonos.length > 0 && (
          <div style={{ marginBottom: '20px', background: 'rgba(0,0,0,0.02)', padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--bg-color)' }}>
            <h4 style={{ margin: '0 0 8px 0', color: 'var(--accent-blue)', textTransform: 'uppercase', letterSpacing: '0.5px', fontSize: '0.8rem', fontWeight: 'bold' }}>
              💳 Historial de Abonos ({event.abonos.length})
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {event.abonos.map((ab, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem', padding: '4px 0', borderBottom: idx < event.abonos.length - 1 ? '1px dashed rgba(0,0,0,0.06)' : 'none' }}>
                  <span>
                    <strong>{idx === 0 ? '⭐ 1er Abono (Reservación):' : `Abono #${idx + 1}:`}</strong>{' '}
                    <span style={{ color: 'var(--text-main)', fontWeight: 'bold' }}>{ab.fecha}</span>
                    <span style={{ color: 'var(--text-muted)', marginLeft: '6px', fontSize: '0.75rem' }}>({ab.tipoTarjeta ? `Tarjeta (${ab.tipoTarjeta})` : (ab.metodoPago || 'Efectivo')})</span>
                  </span>
                  <strong style={{ color: 'var(--accent-success)' }}>
                    ${parseFloat(ab.monto || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </strong>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Sección Contable */}
        <div className="neu-box" style={{ padding: '15px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '15px', background: 'var(--bg-color)', boxShadow: 'var(--shadow-inset)', marginBottom: '25px', borderRadius: '12px' }}>
          <div style={{ textAlign: 'center' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>COSTO TOTAL</span>
            <div style={{ fontSize: '1.1rem', fontWeight: 'bold', color: 'var(--text-main)', marginTop: '4px' }}>
              ${totalEvento.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>TOTAL ABONADO</span>
            <div style={{ fontSize: '1.1rem', fontWeight: 'bold', color: 'var(--accent-blue)', marginTop: '4px' }}>
              ${totalAbonado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>SALDO RESTANTE</span>
            <div style={{ fontSize: '1.1rem', fontWeight: 'bold', color: saldoRestante === 0 ? 'var(--accent-success)' : 'var(--accent-danger)', marginTop: '4px' }}>
              ${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        {/* Botones de Acción */}
        <div style={{ display: 'flex', gap: '15px' }}>
          <button
            type="button"
            onClick={onEdit}
            className="neu-button"
            style={{ flex: 1, padding: '12px', color: 'var(--accent-blue)', fontWeight: 'bold', fontSize: '0.9rem', cursor: 'pointer' }}
          >
            ✏️ Editar Fiesta
          </button>
          <button
            type="button"
            onClick={onAbonar}
            className="neu-button"
            style={{ flex: 1, padding: '12px', color: 'var(--accent-success)', fontWeight: 'bold', fontSize: '0.9rem', cursor: 'pointer' }}
          >
            💰 Abonar / Liquidar
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="neu-button"
            style={{ flex: 1, padding: '12px', color: 'var(--text-main)', fontWeight: 'bold', fontSize: '0.9rem', cursor: 'pointer' }}
          >
            📄 Generar PDF
          </button>
        </div>

      </div>
    </div>
  );
};

// Componente para desplegar la lista de eventos de un día
const DayEventsModal = ({ dateLabel, events, onClose, onSelectEvent, getBadgeStyles }) => {
  return (
    <div className="modal-overlay" style={{ display: 'flex', position: 'fixed', zIndex: 1050, left: 0, top: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: '20px' }}>
      <div className="neu-box animate-fade-in" style={{ padding: '35px', width: '100%', maxWidth: '500px', maxHeight: '75vh', background: 'var(--bg-color)', borderRadius: '18px', display: 'flex', flexDirection: 'column', overflow: 'hidden', border: '1px solid rgba(59, 130, 246, 0.2)' }}>
        
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '2px solid var(--bg-color)', paddingBottom: '12px' }}>
          <h3 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.35rem' }}>📅 Eventos del Día</h3>
          <button 
            type="button" 
            onClick={onClose}
            className="neu-button"
            style={{ padding: '6px 12px', fontSize: '0.8rem', fontWeight: 'bold' }}
          >
            Cerrar [X]
          </button>
        </div>

        <p style={{ margin: '0 0 15px 0', fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>
          📅 {dateLabel} ({events.length} {events.length === 1 ? 'fiesta' : 'fiestas'})
        </p>

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto', paddingRight: '5px' }}>
          {events.map((ev) => {
            const badge = getBadgeStyles(ev.paquete);
            const totalAbonado = ev.abonos ? ev.abonos.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0) : 0;
            const totalEvento = calcularTotalVenta(ev);
            const isLiquidado = totalAbonado > 0 && totalEvento - totalAbonado === 0;

            return (
              <button
                key={ev.id}
                onClick={() => onSelectEvent(ev)}
                className="neu-box"
                style={{
                  width: '100%',
                  padding: '15px',
                  background: 'var(--bg-color)',
                  boxShadow: 'var(--shadow-inset)',
                  borderRadius: '12px',
                  border: '1px solid transparent',
                  cursor: 'pointer',
                  textAlign: 'left',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  transition: 'transform 0.1s ease, border-color 0.15s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'scale(1.01)';
                  e.currentTarget.style.borderColor = 'rgba(59, 130, 246, 0.2)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'scale(1)';
                  e.currentTarget.style.borderColor = 'transparent';
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <span style={{ 
                    alignSelf: 'flex-start',
                    fontSize: '0.65rem', 
                    padding: '2px 8px', 
                    borderRadius: '8px', 
                    background: badge.bg, 
                    color: badge.color, 
                    border: badge.border,
                    fontWeight: 'bold'
                  }}>
                    {ev.paquete}
                  </span>
                  <strong style={{ fontSize: '0.95rem', color: 'var(--text-main)' }}>{ev.cliente}</strong>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    🏡 Espacio: {ev.espacio && ev.espacio !== 'Sin definir' ? (ev.espacio === 'salon 1' ? 'Salón 1' : ev.espacio === 'salon 2' ? 'Salón 2' : ev.espacio === 'salon 3' ? 'Salón 3' : ev.espacio === 'Cafeteria' ? 'Cafetería' : ev.espacio) : 'Sin asignar'}
                  </span>
                  {(() => {
                    const infoAbono = getPrimerAbonoInfo(ev);
                    if (!infoAbono) return null;
                    return (
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        💳 {infoAbono.esAbono ? '1er Abono:' : 'Registro:'} <strong style={{ color: 'var(--accent-blue)' }}>{infoAbono.fecha}</strong>
                      </span>
                    );
                  })()}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '5px' }}>
                  <span style={{ 
                    fontSize: '0.68rem', 
                    padding: '3px 6px', 
                    borderRadius: '8px', 
                    background: isLiquidado ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.12)',
                    color: isLiquidado ? 'var(--accent-success)' : 'var(--accent-danger)',
                    fontWeight: 'bold'
                  }}>
                    {isLiquidado ? 'LIQUIDADO' : 'POR LIQUIDAR'}
                  </span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>
                    ⏰ {ev.horaLlegada || 'S/H'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// Componente Modal de Búsqueda y Gestión de Eventos por Vendedor
const VendedorEventsModal = ({
  eventosReservados = [],
  paquetesFirestore = [],
  onClose,
  onEditEvent,
  onAbonarEvent,
  onPrintEvent
}) => {
  const [selectedVendedor, setSelectedVendedor] = useState('');
  const [filterStatus, setFilterStatus] = useState('todos'); // 'todos', 'liquidado', 'anticipo', 'pendiente'
  const [filterPeriodo, setFilterPeriodo] = useState('todos'); // 'todos', 'proximos', 'pasados'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEventDetail, setSelectedEventDetail] = useState(null);

  // Estados para filtrar eventos por fecha de reservación (fecha de primer abono)
  const [filtroTipoFechaAbono, setFiltroTipoFechaAbono] = useState('todos'); // 'todos', 'mes', 'rango'
  const [filtroMesAbono, setFiltroMesAbono] = useState(() => String(new Date().getMonth())); // 0 a 11
  const [filtroAnoAbono, setFiltroAnoAbono] = useState(() => String(new Date().getFullYear())); // '2026', 'todos', etc.
  const [fechaInicioAbono, setFechaInicioAbono] = useState(''); // 'YYYY-MM-DD'
  const [fechaFinAbono, setFechaFinAbono] = useState(''); // 'YYYY-MM-DD'

  // Función para evaluar si un evento coincide con el filtro de fecha de reservación (primer abono)
  const coincideFiltroFechaAbono = useCallback((ev) => {
    if (filtroTipoFechaAbono === 'todos') return true;

    const abonoDate = getPrimerAbonoDateObj(ev);
    if (!abonoDate) return false;

    if (filtroTipoFechaAbono === 'mes') {
      if (filtroMesAbono !== 'todos') {
        if (abonoDate.getMonth() !== parseInt(filtroMesAbono, 10)) return false;
      }
      if (filtroAnoAbono !== 'todos') {
        if (abonoDate.getFullYear() !== parseInt(filtroAnoAbono, 10)) return false;
      }
      return true;
    }

    if (filtroTipoFechaAbono === 'rango') {
      if (fechaInicioAbono) {
        const startParts = fechaInicioAbono.split('-').map(Number);
        if (startParts.length === 3) {
          const startDate = new Date(startParts[0], startParts[1] - 1, startParts[2], 0, 0, 0);
          if (abonoDate < startDate) return false;
        }
      }
      if (fechaFinAbono) {
        const endParts = fechaFinAbono.split('-').map(Number);
        if (endParts.length === 3) {
          const endDate = new Date(endParts[0], endParts[1] - 1, endParts[2], 23, 59, 59, 999);
          if (abonoDate > endDate) return false;
        }
      }
      return true;
    }

    return true;
  }, [filtroTipoFechaAbono, filtroMesAbono, filtroAnoAbono, fechaInicioAbono, fechaFinAbono]);

  // Etiqueta legible del filtro de fecha actual
  const getFiltroFechaLabel = useCallback(() => {
    if (filtroTipoFechaAbono === 'todos') return null;
    if (filtroTipoFechaAbono === 'mes') {
      const mesNombre = filtroMesAbono !== 'todos' ? mesesNombres[parseInt(filtroMesAbono, 10)]?.nombre : 'Todos los meses';
      const anoTexto = filtroAnoAbono !== 'todos' ? filtroAnoAbono : 'todos los años';
      return `${mesNombre} ${anoTexto}`;
    }
    if (filtroTipoFechaAbono === 'rango') {
      if (fechaInicioAbono && fechaFinAbono) {
        return `del ${formatFecha(fechaInicioAbono)} al ${formatFecha(fechaFinAbono)}`;
      } else if (fechaInicioAbono) {
        return `desde ${formatFecha(fechaInicioAbono)}`;
      } else if (fechaFinAbono) {
        return `hasta ${formatFecha(fechaFinAbono)}`;
      }
      return 'Rango de fechas';
    }
    return null;
  }, [filtroTipoFechaAbono, filtroMesAbono, filtroAnoAbono, fechaInicioAbono, fechaFinAbono]);

  // Extraer lista unificada de vendedores y estadísticas (con soporte para filtro por fecha de abono)
  const { vendedoresList, sellerStatsMap, statsGlobal } = useMemo(() => {
    const map = {};
    let gEventos = 0;
    let gVenta = 0;
    let gAbonado = 0;
    let gSaltadores = 0;

    // Inicializar con la lista de staff oficial
    staffVendedores.forEach(s => {
      if (s && s !== 'Sin definir') {
        map[s] = { count: 0, totalVenta: 0, totalAbonado: 0, totalSaltadores: 0, liquidados: 0, conAnticipo: 0, sinAbono: 0 };
      }
    });

    // Contabilizar desde eventos reales en Firestore
    eventosReservados.forEach(ev => {
      // Aplicar filtro de fecha de reservación (primer abono)
      if (!coincideFiltroFechaAbono(ev)) return;

      const v = (ev.vendedor && ev.vendedor.trim() && ev.vendedor !== 'Sin definir') 
        ? ev.vendedor.trim() 
        : 'Sin vendedor asignado';
      
      if (!map[v]) {
        map[v] = { count: 0, totalVenta: 0, totalAbonado: 0, totalSaltadores: 0, liquidados: 0, conAnticipo: 0, sinAbono: 0 };
      }
      map[v].count += 1;
      const venta = calcularTotalVenta(ev, paquetesFirestore);
      const abonado = ev.abonos ? ev.abonos.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0) : 0;
      map[v].totalVenta += venta;
      map[v].totalAbonado += abonado;
      map[v].totalSaltadores += (parseInt(ev.saltadores) || 0);

      const saldo = Math.max(0, venta - abonado);
      if (saldo <= 0) map[v].liquidados += 1;
      else if (abonado > 0) map[v].conAnticipo += 1;
      else map[v].sinAbono += 1;

      gEventos += 1;
      gVenta += venta;
      gAbonado += abonado;
      gSaltadores += (parseInt(ev.saltadores) || 0);
    });

    const list = Object.keys(map).sort((a, b) => {
      // Ordenar primero por cantidad de eventos descendente
      if (map[b].count !== map[a].count) return map[b].count - map[a].count;
      return a.localeCompare(b);
    });

    return { 
      vendedoresList: list, 
      sellerStatsMap: map,
      statsGlobal: {
        totalEventos: gEventos,
        totalVenta: gVenta,
        totalCobrado: gAbonado,
        saldoPendiente: Math.max(0, gVenta - gAbonado),
        totalSaltadores: gSaltadores
      }
    };
  }, [eventosReservados, paquetesFirestore, coincideFiltroFechaAbono]);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Filtrar eventos del vendedor seleccionado
  const eventosDelVendedor = useMemo(() => {
    if (!selectedVendedor) return [];
    
    return eventosReservados.filter(ev => {
      const v = (ev.vendedor && ev.vendedor.trim() && ev.vendedor !== 'Sin definir') 
        ? ev.vendedor.trim() 
        : 'Sin vendedor asignado';
      
      if (v !== selectedVendedor) return false;

      // Filtro de fecha de reservación (fecha de primer abono)
      if (!coincideFiltroFechaAbono(ev)) return false;

      // Filtro de búsqueda textual
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesCliente = ev.cliente && ev.cliente.toLowerCase().includes(q);
        const matchesTel = ev.telefono && ev.telefono.includes(q);
        const matchesFestejado = ev.festejado && ev.festejado.toLowerCase().includes(q);
        const matchesPaquete = ev.paquete && ev.paquete.toLowerCase().includes(q);
        const infoAbono = getPrimerAbonoInfo(ev);
        const matchesFechaAbono = infoAbono && infoAbono.fecha.includes(q);
        if (!matchesCliente && !matchesTel && !matchesFestejado && !matchesPaquete && !matchesFechaAbono) return false;
      }

      // Filtro de estatus financiero
      const totalEvento = calcularTotalVenta(ev, paquetesFirestore);
      const totalAbonado = ev.abonos ? ev.abonos.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0) : 0;
      const saldoRestante = Math.max(0, totalEvento - totalAbonado);

      if (filterStatus === 'liquidado' && saldoRestante > 0) return false;
      if (filterStatus === 'anticipo' && (totalAbonado === 0 || saldoRestante <= 0)) return false;
      if (filterStatus === 'pendiente' && totalAbonado > 0) return false;

      // Filtro de período cronológico (fecha del evento/fiesta)
      if (filterPeriodo !== 'todos') {
        const evDate = parseDateString(ev.fecha);
        if (evDate) {
          if (filterPeriodo === 'proximos' && evDate < today) return false;
          if (filterPeriodo === 'pasados' && evDate >= today) return false;
        }
      }

      return true;
    }).sort((a, b) => {
      // Ordenar por fecha de primer abono (más reciente primero), o fallback a fecha del evento
      const dateA = getPrimerAbonoDateObj(a) || parseDateString(a.fecha);
      const dateB = getPrimerAbonoDateObj(b) || parseDateString(b.fecha);
      const timeA = dateA ? dateA.getTime() : 0;
      const timeB = dateB ? dateB.getTime() : 0;
      return timeB - timeA;
    });
  }, [selectedVendedor, eventosReservados, searchQuery, filterStatus, filterPeriodo, coincideFiltroFechaAbono, paquetesFirestore]);

  // Métricas del vendedor seleccionado
  const statsVendedorActual = useMemo(() => {
    if (!selectedVendedor) return null;
    return sellerStatsMap[selectedVendedor] || {
      count: 0,
      totalVenta: 0,
      totalAbonado: 0,
      totalSaltadores: 0,
      liquidados: 0,
      conAnticipo: 0,
      sinAbono: 0
    };
  }, [selectedVendedor, sellerStatsMap]);

  return (
    <div 
      className="modal-overlay" 
      style={{ 
        display: 'flex', 
        position: 'fixed', 
        zIndex: 1000, 
        left: 0, 
        top: 0, 
        width: '100%', 
        height: '100%', 
        backgroundColor: 'rgba(0,0,0,0.75)', 
        backdropFilter: 'blur(8px)', 
        justifyContent: 'center', 
        alignItems: 'center', 
        padding: '20px' 
      }}
    >
      <div 
        className="neu-box animate-fade-in" 
        style={{ 
          padding: '25px', 
          width: '95vw', 
          maxWidth: '1200px', 
          height: '92vh', 
          background: 'var(--bg-color)', 
          borderRadius: '20px', 
          display: 'flex', 
          flexDirection: 'column', 
          overflow: 'hidden' 
        }}
      >
        {/* Cabecera del Modal */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid var(--bg-color)', paddingBottom: '15px', marginBottom: '15px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '1.8rem' }}>👤</span>
              <h2 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.6rem' }}>
                Búsqueda y Gestión de Eventos por Vendedor
              </h2>
            </div>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Filtra reservaciones vendidas, analiza metas comerciales, comisiones y seguimiento de saldos.
            </p>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="neu-button"
            style={{ padding: '8px 18px', fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--accent-danger)' }}
          >
            Cerrar [X]
          </button>
        </div>

        {/* Barra de Selección de Vendedor */}
        <div className="neu-box" style={{ padding: '15px', marginBottom: '15px', background: 'var(--bg-color)' }}>
          <div style={{ display: 'flex', gap: '15px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ flex: '1', minWidth: '240px' }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                SELECCIONAR VENDEDOR:
              </label>
              <select
                className="neu-input"
                value={selectedVendedor}
                onChange={(e) => {
                  setSelectedVendedor(e.target.value);
                  setSearchQuery('');
                  setFilterStatus('todos');
                  setFilterPeriodo('todos');
                }}
                style={{ width: '100%', padding: '10px 14px', fontSize: '0.95rem', fontWeight: 'bold' }}
              >
                <option value="">— Ver Resumen General (Todos los Vendedores) —</option>
                {vendedoresList.map(v => {
                  const s = sellerStatsMap[v] || { count: 0 };
                  return (
                    <option key={v} value={v}>
                      👤 {v} ({s.count} {s.count === 1 ? 'evento' : 'eventos'})
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Acceso Rápido en Botones / Pills para vendedores activos */}
            <div style={{ flex: '2', minWidth: '300px' }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                ACCESO RÁPIDO A VENDEDORES CON EVENTOS:
              </label>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', maxHeight: '70px', overflowY: 'auto' }}>
                <button
                  type="button"
                  className={selectedVendedor === '' ? 'neu-button' : 'neu-box'}
                  onClick={() => setSelectedVendedor('')}
                  style={{
                    padding: '6px 12px',
                    fontSize: '0.78rem',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                    color: selectedVendedor === '' ? 'var(--accent-blue)' : 'var(--text-muted)',
                    border: selectedVendedor === '' ? '1.5px solid var(--accent-blue)' : 'none'
                  }}
                >
                  🌐 Todos ({statsGlobal.totalEventos})
                </button>
                {vendedoresList.filter(v => sellerStatsMap[v]?.count > 0).map(v => {
                  const isSel = selectedVendedor === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      className={isSel ? 'neu-button' : 'neu-box'}
                      onClick={() => setSelectedVendedor(v)}
                      style={{
                        padding: '6px 12px',
                        fontSize: '0.78rem',
                        fontWeight: 'bold',
                        cursor: 'pointer',
                        color: isSel ? 'var(--accent-blue)' : 'var(--text-main)',
                        border: isSel ? '1.5px solid var(--accent-blue)' : 'none'
                      }}
                    >
                      {v} <span style={{ opacity: 0.7, fontSize: '0.72rem' }}>({sellerStatsMap[v].count})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Barra de Filtro por Fecha de Reservación (Primer Abono) */}
        <div 
          className="neu-box animate-fade-in" 
          style={{ 
            padding: '12px 18px', 
            marginBottom: '15px', 
            background: 'var(--bg-color)', 
            borderRadius: '16px',
            border: filtroTipoFechaAbono !== 'todos' ? '1.5px solid var(--accent-blue)' : '1px solid rgba(255,255,255,0.06)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '1.2rem' }}>💳</span>
              <span style={{ fontSize: '0.82rem', fontWeight: 'bold', color: 'var(--accent-blue)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Filtrar por Fecha de Reservación (Primer Abono):
              </span>
              {filtroTipoFechaAbono !== 'todos' && (
                <span style={{ 
                  padding: '2px 8px', 
                  borderRadius: '6px', 
                  fontSize: '0.72rem', 
                  fontWeight: 'bold', 
                  background: 'rgba(59, 130, 246, 0.15)', 
                  color: 'var(--accent-blue)' 
                }}>
                  Filtro activo: {getFiltroFechaLabel()}
                </span>
              )}
            </div>

            {filtroTipoFechaAbono !== 'todos' && (
              <button
                type="button"
                onClick={() => {
                  setFiltroTipoFechaAbono('todos');
                  setFechaInicioAbono('');
                  setFechaFinAbono('');
                }}
                className="neu-button"
                style={{ padding: '4px 10px', fontSize: '0.75rem', color: 'var(--accent-danger)', fontWeight: 'bold', cursor: 'pointer' }}
              >
                ✕ Ver Todos los Tiempos
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginTop: '10px' }}>
            {/* Botones de Modalidad */}
            <div style={{ display: 'flex', gap: '4px', background: 'rgba(0,0,0,0.04)', padding: '3px', borderRadius: '8px' }}>
              <button
                type="button"
                className={filtroTipoFechaAbono === 'todos' ? 'neu-button' : 'neu-box'}
                onClick={() => setFiltroTipoFechaAbono('todos')}
                style={{
                  padding: '6px 12px',
                  fontSize: '0.76rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  borderRadius: '6px',
                  color: filtroTipoFechaAbono === 'todos' ? 'var(--accent-blue)' : 'var(--text-muted)',
                  border: filtroTipoFechaAbono === 'todos' ? '1.5px solid var(--accent-blue)' : 'none'
                }}
              >
                🌐 Todos
              </button>
              <button
                type="button"
                className={filtroTipoFechaAbono === 'mes' ? 'neu-button' : 'neu-box'}
                onClick={() => {
                  setFiltroTipoFechaAbono('mes');
                  if (filtroMesAbono === 'todos') setFiltroMesAbono(String(new Date().getMonth()));
                }}
                style={{
                  padding: '6px 12px',
                  fontSize: '0.76rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  borderRadius: '6px',
                  color: filtroTipoFechaAbono === 'mes' ? 'var(--accent-blue)' : 'var(--text-muted)',
                  border: filtroTipoFechaAbono === 'mes' ? '1.5px solid var(--accent-blue)' : 'none'
                }}
              >
                📅 Por Mes
              </button>
              <button
                type="button"
                className={filtroTipoFechaAbono === 'rango' ? 'neu-button' : 'neu-box'}
                onClick={() => setFiltroTipoFechaAbono('rango')}
                style={{
                  padding: '6px 12px',
                  fontSize: '0.76rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  borderRadius: '6px',
                  color: filtroTipoFechaAbono === 'rango' ? 'var(--accent-blue)' : 'var(--text-muted)',
                  border: filtroTipoFechaAbono === 'rango' ? '1.5px solid var(--accent-blue)' : 'none'
                }}
              >
                🗓️ Rango de Fechas
              </button>
            </div>

            {/* Accesos rápidos solicitados */}
            <div style={{ display: 'flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={(filtroTipoFechaAbono === 'mes' && filtroMesAbono === '8') ? 'neu-button' : 'neu-box'}
                onClick={() => {
                  setFiltroTipoFechaAbono('mes');
                  setFiltroMesAbono('8');
                  setFiltroAnoAbono(String(new Date().getFullYear()));
                }}
                title="Filtrar eventos reservados en Septiembre"
                style={{
                  padding: '5px 11px',
                  fontSize: '0.75rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  borderRadius: '6px',
                  color: (filtroTipoFechaAbono === 'mes' && filtroMesAbono === '8') ? 'var(--accent-blue)' : 'var(--text-main)',
                  border: (filtroTipoFechaAbono === 'mes' && filtroMesAbono === '8') ? '1.5px solid var(--accent-blue)' : 'none'
                }}
              >
                🍂 Septiembre
              </button>

              <button
                type="button"
                className={(filtroTipoFechaAbono === 'mes' && filtroMesAbono === '9') ? 'neu-button' : 'neu-box'}
                onClick={() => {
                  setFiltroTipoFechaAbono('mes');
                  setFiltroMesAbono('9');
                  setFiltroAnoAbono(String(new Date().getFullYear()));
                }}
                title="Filtrar eventos reservados en Octubre"
                style={{
                  padding: '5px 11px',
                  fontSize: '0.75rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  borderRadius: '6px',
                  color: (filtroTipoFechaAbono === 'mes' && filtroMesAbono === '9') ? 'var(--accent-blue)' : 'var(--text-main)',
                  border: (filtroTipoFechaAbono === 'mes' && filtroMesAbono === '9') ? '1.5px solid var(--accent-blue)' : 'none'
                }}
              >
                🎃 Octubre
              </button>

              <button
                type="button"
                className={(filtroTipoFechaAbono === 'mes' && filtroMesAbono === String(new Date().getMonth())) ? 'neu-button' : 'neu-box'}
                onClick={() => {
                  setFiltroTipoFechaAbono('mes');
                  setFiltroMesAbono(String(new Date().getMonth()));
                  setFiltroAnoAbono(String(new Date().getFullYear()));
                }}
                style={{
                  padding: '5px 11px',
                  fontSize: '0.75rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  borderRadius: '6px',
                  color: (filtroTipoFechaAbono === 'mes' && filtroMesAbono === String(new Date().getMonth())) ? 'var(--accent-blue)' : 'var(--text-muted)',
                  border: (filtroTipoFechaAbono === 'mes' && filtroMesAbono === String(new Date().getMonth())) ? '1.5px solid var(--accent-blue)' : 'none'
                }}
              >
                ⭐ Este Mes
              </button>

              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  let m = now.getMonth() - 1;
                  let y = now.getFullYear();
                  if (m < 0) {
                    m = 11;
                    y -= 1;
                  }
                  setFiltroTipoFechaAbono('mes');
                  setFiltroMesAbono(String(m));
                  setFiltroAnoAbono(String(y));
                }}
                className="neu-box"
                style={{
                  padding: '5px 11px',
                  fontSize: '0.75rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  borderRadius: '6px',
                  color: 'var(--text-muted)'
                }}
              >
                ⏪ Mes Pasado
              </button>
            </div>
          </div>

          {/* Desplegables de Mes y Año si se elige Por Mes */}
          {filtroTipoFechaAbono === 'mes' && (
            <div className="animate-fade-in" style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', marginTop: '10px', background: 'rgba(0,0,0,0.02)', padding: '8px 12px', borderRadius: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>MES:</label>
                <select
                  className="neu-input"
                  value={filtroMesAbono}
                  onChange={(e) => setFiltroMesAbono(e.target.value)}
                  style={{ padding: '6px 12px', fontSize: '0.82rem', fontWeight: 'bold' }}
                >
                  <option value="todos">Todos los meses</option>
                  {mesesNombres.map(m => (
                    <option key={m.index} value={String(m.index)}>{m.nombre}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>AÑO:</label>
                <select
                  className="neu-input"
                  value={filtroAnoAbono}
                  onChange={(e) => setFiltroAnoAbono(e.target.value)}
                  style={{ padding: '6px 12px', fontSize: '0.82rem', fontWeight: 'bold' }}
                >
                  <option value="todos">Todos los años</option>
                  <option value="2024">2024</option>
                  <option value="2025">2025</option>
                  <option value="2026">2026</option>
                  <option value="2027">2027</option>
                </select>
              </div>

              {getFiltroFechaLabel() && (
                <span style={{ fontSize: '0.78rem', color: 'var(--accent-blue)', fontWeight: 'bold', marginLeft: 'auto' }}>
                  📅 Eventos con primer abono en <u>{getFiltroFechaLabel()}</u>
                </span>
              )}
            </div>
          )}

          {/* Selector de Rango Personalizado de Fechas (Inicio y Fin) */}
          {filtroTipoFechaAbono === 'rango' && (
            <div className="animate-fade-in" style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', marginTop: '10px', background: 'rgba(0,0,0,0.02)', padding: '8px 12px', borderRadius: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>FECHA INICIO:</label>
                <input
                  type="date"
                  className="neu-input"
                  value={fechaInicioAbono}
                  onChange={(e) => setFechaInicioAbono(e.target.value)}
                  style={{ padding: '6px 10px', fontSize: '0.82rem' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>FECHA FIN:</label>
                <input
                  type="date"
                  className="neu-input"
                  value={fechaFinAbono}
                  onChange={(e) => setFechaFinAbono(e.target.value)}
                  style={{ padding: '6px 10px', fontSize: '0.82rem' }}
                />
              </div>

              {(fechaInicioAbono || fechaFinAbono) && (
                <button
                  type="button"
                  onClick={() => {
                    setFechaInicioAbono('');
                    setFechaFinAbono('');
                  }}
                  className="neu-button"
                  style={{ padding: '5px 10px', fontSize: '0.74rem', color: 'var(--accent-danger)' }}
                >
                  Limpiar fechas
                </button>
              )}

              {getFiltroFechaLabel() && (
                <span style={{ fontSize: '0.78rem', color: 'var(--accent-blue)', fontWeight: 'bold', marginLeft: 'auto' }}>
                  🗓️ Rango: <u>{getFiltroFechaLabel()}</u>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Contenido Principal */}
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '15px' }}>
          
          {/* CASO A: RESUMEN GENERAL (No hay vendedor individual seleccionado) */}
          {selectedVendedor === '' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              {/* Tarjetas de Métricas Globales */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '15px' }}>
                <div className="neu-box" style={{ padding: '16px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 5px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>TOTAL EVENTOS</p>
                  <h3 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.8rem' }}>{statsGlobal.totalEventos}</h3>
                </div>
                <div className="neu-box" style={{ padding: '16px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 5px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>SALTADORES TOTALES</p>
                  <h3 style={{ margin: 0, fontSize: '1.8rem', color: 'var(--accent-orange)' }}>{statsGlobal.totalSaltadores}</h3>
                </div>
                <div className="neu-box" style={{ padding: '16px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 5px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>VENTA PROYECTADA</p>
                  <h3 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.8rem' }}>
                    ${statsGlobal.totalVenta.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
                <div className="neu-box" style={{ padding: '16px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 5px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>TOTAL COBRADO</p>
                  <h3 style={{ margin: 0, fontSize: '1.8rem', color: 'var(--accent-success)' }}>
                    ${statsGlobal.totalCobrado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
                <div className="neu-box" style={{ padding: '16px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 5px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>SALDO POR COBRAR</p>
                  <h3 style={{ margin: 0, fontSize: '1.8rem', color: 'var(--accent-danger)' }}>
                    ${statsGlobal.saldoPendiente.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
              </div>

              {/* Tabla Comparativa de Vendedores */}
              <div className="neu-box" style={{ padding: '20px' }}>
                <h3 className="text-gradient-blue" style={{ margin: '0 0 12px 0', fontSize: '1.2rem' }}>
                  📊 Rendimiento por Vendedor
                </h3>
                <p style={{ margin: '0 0 15px 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Haz clic en "Ver Eventos" para inspeccionar todas las reservaciones asignadas a cada vendedor.
                </p>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid var(--bg-color)', color: 'var(--text-muted)', fontSize: '0.78rem', textTransform: 'uppercase' }}>
                        <th style={{ padding: '10px 12px' }}>#</th>
                        <th style={{ padding: '10px 12px' }}>Vendedor</th>
                        <th style={{ padding: '10px 12px', textAlign: 'center' }}>Eventos</th>
                        <th style={{ padding: '10px 12px', textAlign: 'center' }}>Saltadores</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Venta Total</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Cobrado</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Saldo Restante</th>
                        <th style={{ padding: '10px 12px', textAlign: 'center' }}>Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vendedoresList.map((v, idx) => {
                        const s = sellerStatsMap[v] || { count: 0, totalVenta: 0, totalAbonado: 0, totalSaltadores: 0 };
                        const saldo = Math.max(0, s.totalVenta - s.totalAbonado);
                        return (
                          <tr 
                            key={v} 
                            style={{ 
                              borderBottom: '1px solid rgba(0,0,0,0.05)', 
                              backgroundColor: idx % 2 === 0 ? 'transparent' : 'rgba(0,0,0,0.02)',
                              cursor: 'pointer'
                            }}
                            onClick={() => setSelectedVendedor(v)}
                          >
                            <td style={{ padding: '12px', fontWeight: 'bold', color: 'var(--text-muted)' }}>{idx + 1}</td>
                            <td style={{ padding: '12px', fontWeight: 'bold', color: 'var(--text-main)' }}>
                              👤 {v}
                            </td>
                            <td style={{ padding: '12px', textAlign: 'center', fontWeight: 'bold' }}>
                              <span style={{ 
                                padding: '3px 8px', 
                                borderRadius: '12px', 
                                background: s.count > 0 ? 'rgba(59, 130, 246, 0.15)' : 'rgba(0,0,0,0.05)',
                                color: s.count > 0 ? 'var(--accent-blue)' : 'var(--text-muted)'
                              }}>
                                {s.count}
                              </span>
                            </td>
                            <td style={{ padding: '12px', textAlign: 'center', color: 'var(--accent-orange)', fontWeight: 'bold' }}>
                              {s.totalSaltadores}
                            </td>
                            <td style={{ padding: '12px', textAlign: 'right', fontWeight: 'bold' }}>
                              ${s.totalVenta.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '12px', textAlign: 'right', color: 'var(--accent-success)', fontWeight: 'bold' }}>
                              ${s.totalAbonado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '12px', textAlign: 'right', color: saldo > 0 ? 'var(--accent-danger)' : 'var(--accent-success)', fontWeight: 'bold' }}>
                              ${saldo.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '12px', textAlign: 'center' }}>
                              <button
                                type="button"
                                className="neu-button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedVendedor(v);
                                }}
                                style={{ padding: '6px 12px', fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--accent-blue)' }}
                              >
                                Ver Eventos →
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* CASO B: VENDEDOR INDIVIDUAL SELECCIONADO */}
          {selectedVendedor !== '' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              
              {/* Tarjetas de Métricas del Vendedor */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                <div className="neu-box" style={{ padding: '14px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 4px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>EVENTOS VENDIDOS</p>
                  <h3 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.7rem' }}>{statsVendedorActual.count}</h3>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    🟢 {statsVendedorActual.liquidados} liq. • 🟡 {statsVendedorActual.conAnticipo} ant. • 🔴 {statsVendedorActual.sinAbono} pend.
                  </div>
                </div>
                <div className="neu-box" style={{ padding: '14px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 4px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>SALTADORES (NIÑOS)</p>
                  <h3 style={{ margin: 0, fontSize: '1.7rem', color: 'var(--accent-orange)' }}>{statsVendedorActual.totalSaltadores}</h3>
                </div>
                <div className="neu-box" style={{ padding: '14px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 4px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>TOTAL VENTA</p>
                  <h3 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.7rem' }}>
                    ${statsVendedorActual.totalVenta.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
                <div className="neu-box" style={{ padding: '14px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 4px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>COBRADO / ABONADO</p>
                  <h3 style={{ margin: 0, fontSize: '1.7rem', color: 'var(--accent-success)' }}>
                    ${statsVendedorActual.totalAbonado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
                <div className="neu-box" style={{ padding: '14px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 4px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>SALDO POR COBRAR</p>
                  <h3 style={{ margin: 0, fontSize: '1.7rem', color: (statsVendedorActual.totalVenta - statsVendedorActual.totalAbonado) > 0 ? 'var(--accent-danger)' : 'var(--accent-success)' }}>
                    ${Math.max(0, statsVendedorActual.totalVenta - statsVendedorActual.totalAbonado).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
              </div>

              {/* Filtros Internos del Vendedor */}
              <div className="neu-box" style={{ padding: '14px 18px', display: 'flex', gap: '15px', alignItems: 'center', flexWrap: 'wrap', background: 'var(--bg-color)' }}>
                <div style={{ flex: '2', minWidth: '220px' }}>
                  <input
                    type="text"
                    className="neu-input"
                    placeholder="Buscar cliente, teléfono, paquete o fecha de abono..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '0.85rem' }}
                  />
                </div>

                {/* Filtro de Estatus */}
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>ESTADO:</span>
                  {[
                    { key: 'todos', label: 'Todos' },
                    { key: 'liquidado', label: '🟢 Liquidados' },
                    { key: 'anticipo', label: '🟡 Con Anticipo' },
                    { key: 'pendiente', label: '🔴 Sin Abono' }
                  ].map(tab => (
                    <button
                      key={tab.key}
                      type="button"
                      className={filterStatus === tab.key ? 'neu-button' : 'neu-box'}
                      onClick={() => setFilterStatus(tab.key)}
                      style={{
                        padding: '6px 10px',
                        fontSize: '0.75rem',
                        fontWeight: 'bold',
                        cursor: 'pointer',
                        color: filterStatus === tab.key ? 'var(--accent-blue)' : 'var(--text-muted)',
                        border: filterStatus === tab.key ? '1.5px solid var(--accent-blue)' : 'none'
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Filtro de Período */}
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>FECHA:</span>
                  {[
                    { key: 'todos', label: 'Todos' },
                    { key: 'proximos', label: '📅 Próximos' },
                    { key: 'pasados', label: '⏳ Pasados' }
                  ].map(tab => (
                    <button
                      key={tab.key}
                      type="button"
                      className={filterPeriodo === tab.key ? 'neu-button' : 'neu-box'}
                      onClick={() => setFilterPeriodo(tab.key)}
                      style={{
                        padding: '6px 10px',
                        fontSize: '0.75rem',
                        fontWeight: 'bold',
                        cursor: 'pointer',
                        color: filterPeriodo === tab.key ? 'var(--accent-blue)' : 'var(--text-muted)',
                        border: filterPeriodo === tab.key ? '1.5px solid var(--accent-blue)' : 'none'
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Listado de Eventos */}
              {eventosDelVendedor.length === 0 ? (
                <div className="neu-box" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <p style={{ fontSize: '1.1rem', margin: '0 0 8px 0' }}>No se encontraron eventos para {selectedVendedor}</p>
                  <p style={{ fontSize: '0.85rem', margin: 0 }}>
                    {searchQuery || filterStatus !== 'todos' || filterPeriodo !== 'todos'
                      ? 'Prueba modificando los filtros de búsqueda o estatus.'
                      : 'Este vendedor no tiene reservaciones registradas aún.'}
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingBottom: '20px' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 'bold', color: 'var(--text-muted)', paddingLeft: '5px' }}>
                    Mostrando {eventosDelVendedor.length} {eventosDelVendedor.length === 1 ? 'evento vendido' : 'eventos vendidos'} por {selectedVendedor}{getFiltroFechaLabel() ? ` (reservados en ${getFiltroFechaLabel()})` : ''}:
                  </div>
                  {eventosDelVendedor.map(ev => {
                    const totalEvento = calcularTotalVenta(ev, paquetesFirestore);
                    const totalAbonado = ev.abonos ? ev.abonos.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0) : 0;
                    const saldoRestante = Math.max(0, totalEvento - totalAbonado);
                    const isLiquidado = saldoRestante <= 0;
                    const hasAnticipo = totalAbonado > 0 && saldoRestante > 0;

                    const evDate = parseDateString(ev.fecha);
                    const isUpcoming = evDate && evDate >= today;

                    return (
                      <div 
                        key={ev.id}
                        className="neu-box"
                        style={{
                          padding: '18px 22px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '12px',
                          background: 'var(--bg-color)',
                          boxShadow: 'var(--shadow-inset)',
                          borderLeft: isLiquidado 
                            ? '5px solid var(--accent-success)' 
                            : hasAnticipo 
                              ? '5px solid var(--accent-warning)' 
                              : '5px solid var(--accent-danger)'
                        }}
                      >
                        {/* Cabecera de la Tarjeta */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                              <h4 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-main)' }}>
                                {ev.cliente}
                              </h4>
                              {ev.festejado && (
                                <span style={{ fontSize: '0.8rem', color: 'var(--accent-blue)', fontWeight: 'bold' }}>
                                  🎉 Festejad@: {ev.festejado}
                                </span>
                              )}
                              <span style={{
                                padding: '3px 8px',
                                borderRadius: '8px',
                                fontSize: '0.72rem',
                                fontWeight: 'bold',
                                background: isLiquidado ? 'rgba(16, 185, 129, 0.15)' : hasAnticipo ? 'rgba(245, 158, 11, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                                color: isLiquidado ? 'var(--accent-success)' : hasAnticipo ? 'var(--accent-warning)' : 'var(--accent-danger)'
                              }}>
                                {isLiquidado ? '🟢 LIQUIDADO' : hasAnticipo ? `🟡 ANTICIPO ($${totalAbonado.toLocaleString('es-MX')})` : '🔴 SIN ABONO'}
                              </span>
                              {isUpcoming ? (
                                <span style={{ padding: '2px 6px', borderRadius: '6px', fontSize: '0.7rem', background: 'rgba(59, 130, 246, 0.1)', color: 'var(--accent-blue)', fontWeight: 'bold' }}>
                                  Próximo
                                </span>
                              ) : (
                                <span style={{ padding: '2px 6px', borderRadius: '6px', fontSize: '0.7rem', background: 'rgba(107, 114, 128, 0.1)', color: 'var(--text-muted)' }}>
                                  Pasado
                                </span>
                              )}
                            </div>
                            <div style={{ marginTop: '4px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                              📅 <strong>{formatFecha(ev.fecha)}</strong> ({getDiaSemanaLabel(ev.fecha)}) • 
                              ⏰ {ev.horaLlegada || 'S/H'} a {ev.horaSalida || 'S/H'} • 
                              📍 Salón/Espacio: <strong>{ev.espacio && ev.espacio !== 'Sin definir' ? ev.espacio : 'Sin asignar'}</strong>
                            </div>

                            {/* Día del Primer Abono / Fecha de Reservación */}
                            {(() => {
                              const infoAbono = getPrimerAbonoInfo(ev);
                              if (!infoAbono) return null;
                              const matchesDateFilter = filtroTipoFechaAbono !== 'todos';
                              return (
                                <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                  <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '4px 10px',
                                    borderRadius: '8px',
                                    fontSize: '0.8rem',
                                    fontWeight: 'bold',
                                    background: matchesDateFilter
                                      ? 'rgba(59, 130, 246, 0.22)'
                                      : (infoAbono.esAbono ? 'rgba(59, 130, 246, 0.15)' : 'rgba(107, 114, 128, 0.12)'),
                                    color: infoAbono.esAbono ? 'var(--accent-blue)' : 'var(--text-muted)',
                                    border: matchesDateFilter
                                      ? '1.5px solid var(--accent-blue)'
                                      : (infoAbono.esAbono ? '1px solid rgba(59, 130, 246, 0.35)' : '1px dashed rgba(107, 114, 128, 0.3)'),
                                    boxShadow: matchesDateFilter ? '0 0 8px rgba(59, 130, 246, 0.25)' : 'none'
                                  }}>
                                    💳 <span>{infoAbono.esAbono ? 'Día de Primer Abono (Reserva):' : 'Fecha de Registro:'}</span>
                                    <strong style={{ color: infoAbono.esAbono ? 'var(--text-main)' : 'inherit', fontSize: '0.84rem' }}>{infoAbono.fecha}</strong>
                                    {infoAbono.esAbono && infoAbono.monto > 0 && (
                                      <span style={{ color: 'var(--accent-success)', marginLeft: '3px' }}>
                                        (${infoAbono.monto.toLocaleString('es-MX', { minimumFractionDigits: 2 })})
                                      </span>
                                    )}
                                    {matchesDateFilter && (
                                      <span style={{ fontSize: '0.68rem', background: 'var(--accent-blue)', color: '#fff', padding: '1px 5px', borderRadius: '4px', marginLeft: '3px' }}>
                                        ✓ Coincide
                                      </span>
                                    )}
                                  </span>
                                  {infoAbono.esAbono && ev.abonos && ev.abonos.length > 1 && (
                                    <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                      • {ev.abonos.length} abonos registrados
                                    </span>
                                  )}
                                </div>
                              );
                            })()}
                          </div>

                          {/* Resumen Financiero Rápido */}
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '1.1rem', fontWeight: 'bold', color: 'var(--text-main)' }}>
                              ${totalEvento.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: saldoRestante > 0 ? 'var(--accent-danger)' : 'var(--accent-success)', fontWeight: 'bold' }}>
                              {saldoRestante > 0 ? `Resta: $${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })}` : '100% Cubierto'}
                            </div>
                          </div>
                        </div>

                        {/* Detalles de Paquete y Contacto */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', fontSize: '0.82rem', background: 'rgba(0,0,0,0.02)', padding: '10px 14px', borderRadius: '10px' }}>
                          <div>
                            <strong>📦 Paquete:</strong> {ev.paquete || 'Sin definir'}<br />
                            <strong>👥 Saltadores:</strong> {ev.saltadores || 0} niños • <strong>Adultos:</strong> {ev.adultos || 0}<br />
                            {(() => {
                              const infoAbono = getPrimerAbonoInfo(ev);
                              return (
                                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                  🗓️ <strong>Primer Abono:</strong>{' '}
                                  {infoAbono && infoAbono.esAbono ? (
                                    <span style={{ color: 'var(--accent-blue)', fontWeight: 'bold' }}>{infoAbono.fecha}</span>
                                  ) : (
                                    <span style={{ color: 'var(--accent-danger)' }}>Sin abono aún</span>
                                  )}
                                </span>
                              );
                            })()}
                          </div>
                          <div>
                            <strong>📞 Teléfono:</strong> {ev.telefono ? (
                              <a href={`tel:${ev.telefono}`} style={{ color: 'var(--accent-blue)', textDecoration: 'none', fontWeight: 'bold' }}>
                                {ev.telefono}
                              </a>
                            ) : 'No registrado'}<br />
                            <strong>✉️ Email:</strong> {ev.email || 'No registrado'}
                          </div>
                          <div>
                            <strong>🍕 Catering:</strong> {Array.isArray(ev.alimentos) && ev.alimentos.length > 0 ? ev.alimentos.join(', ') : 'Pendiente'}<br />
                            <strong>🎂 Pastel:</strong> {ev.pastel && ev.pastel !== 'Sin definir' ? ev.pastel : 'Sin pastel'}
                          </div>
                        </div>

                        {/* Botones de Acción */}
                        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap', borderTop: '1px dashed var(--bg-color)', paddingTop: '10px' }}>
                          <button
                            type="button"
                            className="neu-button"
                            onClick={() => setSelectedEventDetail(ev)}
                            style={{ padding: '6px 14px', fontSize: '0.78rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px' }}
                          >
                            👁️ Ver Ficha
                          </button>
                          <button
                            type="button"
                            className="neu-button"
                            onClick={() => {
                              onEditEvent(ev);
                            }}
                            style={{ padding: '6px 14px', fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--accent-blue)', display: 'flex', alignItems: 'center', gap: '5px' }}
                          >
                            ✏️ Editar
                          </button>
                          <button
                            type="button"
                            className="neu-button"
                            onClick={() => {
                              onAbonarEvent(ev);
                            }}
                            style={{ padding: '6px 14px', fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--accent-success)', display: 'flex', alignItems: 'center', gap: '5px' }}
                          >
                            💰 Abonar / Liquidar
                          </button>
                          <button
                            type="button"
                            className="neu-button"
                            onClick={() => onPrintEvent(ev)}
                            style={{ padding: '6px 14px', fontSize: '0.78rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px' }}
                          >
                            🖨️ Imprimir Ficha
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal de Detalle Encimado si el usuario hace clic en "Ver Ficha" */}
        {selectedEventDetail && (
          <EventDetailModal
            event={selectedEventDetail}
            onClose={() => setSelectedEventDetail(null)}
            onEdit={(ev) => {
              setSelectedEventDetail(null);
              onEditEvent(ev);
            }}
            onAbonar={(ev) => {
              setSelectedEventDetail(null);
              onAbonarEvent(ev);
            }}
            onPrint={(ev) => onPrintEvent(ev)}
          />
        )}
      </div>
    </div>
  );
};

// Auxiliares para clasificación y visualización por Tipo de Evento / Paquete
const getTipoEventoFamilia = (paquete) => {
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

const getTipoIcon = (tipo) => {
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

// Componente Modal de Búsqueda y Gestión de Eventos por Tipo de Paquete
const TipoEventsModal = ({
  eventosReservados = [],
  paquetesFirestore = [],
  onClose,
  onEditEvent,
  onAbonarEvent,
  onPrintEvent
}) => {
  const [groupMode, setGroupMode] = useState('familia'); // 'familia' (agrupado por tipo) | 'exacto' (por paquete exacto)
  const [selectedTipo, setSelectedTipo] = useState('');
  const [filterStatus, setFilterStatus] = useState('todos'); // 'todos', 'liquidado', 'anticipo', 'pendiente'
  const [filterPeriodo, setFilterPeriodo] = useState('todos'); // 'todos', 'proximos', 'pasados'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEventDetail, setSelectedEventDetail] = useState(null);

  // Estados para filtrar eventos por fecha de reservación (fecha de primer abono)
  const [filtroTipoFechaAbono, setFiltroTipoFechaAbono] = useState('todos'); // 'todos', 'mes', 'rango'
  const [filtroMesAbono, setFiltroMesAbono] = useState(() => String(new Date().getMonth())); // 0 a 11
  const [filtroAnoAbono, setFiltroAnoAbono] = useState(() => String(new Date().getFullYear()));
  const [fechaInicioAbono, setFechaInicioAbono] = useState('');
  const [fechaFinAbono, setFechaFinAbono] = useState('');

  // Función para evaluar si un evento coincide con el filtro de fecha de reservación (primer abono)
  const coincideFiltroFechaAbono = useCallback((ev) => {
    if (filtroTipoFechaAbono === 'todos') return true;

    const abonoDate = getPrimerAbonoDateObj(ev);
    if (!abonoDate) return false;

    if (filtroTipoFechaAbono === 'mes') {
      if (filtroMesAbono !== 'todos') {
        if (abonoDate.getMonth() !== parseInt(filtroMesAbono, 10)) return false;
      }
      if (filtroAnoAbono !== 'todos') {
        if (abonoDate.getFullYear() !== parseInt(filtroAnoAbono, 10)) return false;
      }
      return true;
    }

    if (filtroTipoFechaAbono === 'rango') {
      if (fechaInicioAbono) {
        const startParts = fechaInicioAbono.split('-').map(Number);
        if (startParts.length === 3) {
          const startDate = new Date(startParts[0], startParts[1] - 1, startParts[2], 0, 0, 0);
          if (abonoDate < startDate) return false;
        }
      }
      if (fechaFinAbono) {
        const endParts = fechaFinAbono.split('-').map(Number);
        if (endParts.length === 3) {
          const endDate = new Date(endParts[0], endParts[1] - 1, endParts[2], 23, 59, 59, 999);
          if (abonoDate > endDate) return false;
        }
      }
      return true;
    }

    return true;
  }, [filtroTipoFechaAbono, filtroMesAbono, filtroAnoAbono, fechaInicioAbono, fechaFinAbono]);

  // Etiqueta legible del filtro de fecha actual
  const getFiltroFechaLabel = useCallback(() => {
    if (filtroTipoFechaAbono === 'todos') return null;
    if (filtroTipoFechaAbono === 'mes') {
      const mesNombre = filtroMesAbono !== 'todos' ? mesesNombres[parseInt(filtroMesAbono, 10)]?.nombre : 'Todos los meses';
      const anoTexto = filtroAnoAbono !== 'todos' ? filtroAnoAbono : 'todos los años';
      return `${mesNombre} ${anoTexto}`;
    }
    if (filtroTipoFechaAbono === 'rango') {
      if (fechaInicioAbono && fechaFinAbono) {
        return `del ${formatFecha(fechaInicioAbono)} al ${formatFecha(fechaFinAbono)}`;
      } else if (fechaInicioAbono) {
        return `desde ${formatFecha(fechaInicioAbono)}`;
      } else if (fechaFinAbono) {
        return `hasta ${formatFecha(fechaFinAbono)}`;
      }
      return 'Rango de fechas';
    }
    return null;
  }, [filtroTipoFechaAbono, filtroMesAbono, filtroAnoAbono, fechaInicioAbono, fechaFinAbono]);

  // Extraer lista de tipos y estadísticas
  const { tiposList, tipoStatsMap, statsGlobal } = useMemo(() => {
    const map = {};
    let gEventos = 0;
    let gVenta = 0;
    let gAbonado = 0;
    let gSaltadores = 0;

    eventosReservados.forEach(ev => {
      if (!coincideFiltroFechaAbono(ev)) return;

      const tKey = groupMode === 'familia'
        ? getTipoEventoFamilia(ev.paquete)
        : ((ev.paquete && ev.paquete.trim()) ? ev.paquete.trim() : 'Sin definir');

      if (!map[tKey]) {
        map[tKey] = {
          count: 0,
          totalVenta: 0,
          totalAbonado: 0,
          totalSaltadores: 0,
          liquidados: 0,
          conAnticipo: 0,
          sinAbono: 0,
          subPaquetes: new Set()
        };
      }

      map[tKey].count += 1;
      const venta = calcularTotalVenta(ev, paquetesFirestore);
      const abonado = ev.abonos ? ev.abonos.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0) : 0;
      map[tKey].totalVenta += venta;
      map[tKey].totalAbonado += abonado;
      map[tKey].totalSaltadores += (parseInt(ev.saltadores) || 0);
      if (ev.paquete && ev.paquete.trim()) {
        map[tKey].subPaquetes.add(ev.paquete.trim());
      }

      const saldo = Math.max(0, venta - abonado);
      if (saldo <= 0) map[tKey].liquidados += 1;
      else if (abonado > 0) map[tKey].conAnticipo += 1;
      else map[tKey].sinAbono += 1;

      gEventos += 1;
      gVenta += venta;
      gAbonado += abonado;
      gSaltadores += (parseInt(ev.saltadores) || 0);
    });

    const list = Object.keys(map).sort((a, b) => {
      if (map[b].count !== map[a].count) return map[b].count - map[a].count;
      return a.localeCompare(b);
    });

    return {
      tiposList: list,
      tipoStatsMap: map,
      statsGlobal: {
        totalEventos: gEventos,
        totalVenta: gVenta,
        totalCobrado: gAbonado,
        saldoPendiente: Math.max(0, gVenta - gAbonado),
        totalSaltadores: gSaltadores
      }
    };
  }, [eventosReservados, paquetesFirestore, coincideFiltroFechaAbono, groupMode]);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Filtrar eventos del tipo seleccionado
  const eventosDelTipo = useMemo(() => {
    if (!selectedTipo) return [];

    return eventosReservados.filter(ev => {
      const tKey = groupMode === 'familia'
        ? getTipoEventoFamilia(ev.paquete)
        : ((ev.paquete && ev.paquete.trim()) ? ev.paquete.trim() : 'Sin definir');

      if (tKey !== selectedTipo) return false;

      if (!coincideFiltroFechaAbono(ev)) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesCliente = ev.cliente && ev.cliente.toLowerCase().includes(q);
        const matchesTel = ev.telefono && ev.telefono.includes(q);
        const matchesFestejado = ev.festejado && ev.festejado.toLowerCase().includes(q);
        const matchesVendedor = ev.vendedor && ev.vendedor.toLowerCase().includes(q);
        const matchesPaquete = ev.paquete && ev.paquete.toLowerCase().includes(q);
        const infoAbono = getPrimerAbonoInfo(ev);
        const matchesFechaAbono = infoAbono && infoAbono.fecha.includes(q);
        if (!matchesCliente && !matchesTel && !matchesFestejado && !matchesVendedor && !matchesPaquete && !matchesFechaAbono) return false;
      }

      const totalEvento = calcularTotalVenta(ev, paquetesFirestore);
      const totalAbonado = ev.abonos ? ev.abonos.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0) : 0;
      const saldoRestante = Math.max(0, totalEvento - totalAbonado);

      if (filterStatus === 'liquidado' && saldoRestante > 0) return false;
      if (filterStatus === 'anticipo' && (totalAbonado === 0 || saldoRestante <= 0)) return false;
      if (filterStatus === 'pendiente' && totalAbonado > 0) return false;

      if (filterPeriodo !== 'todos') {
        const evDate = parseDateString(ev.fecha);
        if (evDate) {
          if (filterPeriodo === 'proximos' && evDate < today) return false;
          if (filterPeriodo === 'pasados' && evDate >= today) return false;
        }
      }

      return true;
    }).sort((a, b) => {
      const dateA = getPrimerAbonoDateObj(a) || parseDateString(a.fecha);
      const dateB = getPrimerAbonoDateObj(b) || parseDateString(b.fecha);
      const timeA = dateA ? dateA.getTime() : 0;
      const timeB = dateB ? dateB.getTime() : 0;
      return timeB - timeA;
    });
  }, [selectedTipo, eventosReservados, searchQuery, filterStatus, filterPeriodo, coincideFiltroFechaAbono, groupMode, paquetesFirestore]);

  // Métricas del tipo seleccionado
  const statsTipoActual = useMemo(() => {
    if (!selectedTipo) return null;
    return tipoStatsMap[selectedTipo] || {
      count: 0,
      totalVenta: 0,
      totalAbonado: 0,
      totalSaltadores: 0,
      liquidados: 0,
      conAnticipo: 0,
      sinAbono: 0,
      subPaquetes: new Set()
    };
  }, [selectedTipo, tipoStatsMap]);

  return (
    <div 
      className="modal-overlay" 
      style={{ 
        display: 'flex', 
        position: 'fixed', 
        zIndex: 1000, 
        left: 0, 
        top: 0, 
        width: '100%', 
        height: '100%', 
        backgroundColor: 'rgba(0,0,0,0.75)', 
        backdropFilter: 'blur(8px)', 
        justifyContent: 'center', 
        alignItems: 'center', 
        padding: '20px' 
      }}
    >
      <div 
        className="neu-box animate-fade-in" 
        style={{ 
          padding: '25px', 
          width: '95vw', 
          maxWidth: '1200px', 
          height: '92vh', 
          background: 'var(--bg-color)', 
          borderRadius: '20px', 
          display: 'flex', 
          flexDirection: 'column', 
          overflow: 'hidden' 
        }}
      >
        {/* Cabecera del Modal */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid var(--bg-color)', paddingBottom: '15px', marginBottom: '15px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '1.8rem' }}>🏷️</span>
              <h2 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.6rem' }}>
                Búsqueda y Ventas de Eventos por Tipo de Paquete
              </h2>
            </div>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Analiza reservaciones, ingresos, número de saltadores y recaudación por tipo (VIP, Platinum, $8,390, Grupos, etc.).
            </p>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="neu-button"
            style={{ padding: '8px 18px', fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--accent-danger)' }}
          >
            Cerrar [X]
          </button>
        </div>

        {/* Barra de Selección de Tipo y Modo de Agrupación */}
        <div className="neu-box" style={{ padding: '15px', marginBottom: '15px', background: 'var(--bg-color)' }}>
          {/* Selector de Modo: Por Familia / Tipo o Paquete Exacto */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px', borderBottom: '1px solid rgba(0,0,0,0.05)', paddingBottom: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>MODO DE AGRUPACIÓN:</span>
              <div style={{ display: 'flex', gap: '4px', background: 'rgba(0,0,0,0.04)', padding: '3px', borderRadius: '8px' }}>
                <button
                  type="button"
                  className={groupMode === 'familia' ? 'neu-button' : 'neu-box'}
                  onClick={() => { setGroupMode('familia'); setSelectedTipo(''); }}
                  style={{
                    padding: '5px 12px',
                    fontSize: '0.76rem',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                    borderRadius: '6px',
                    color: groupMode === 'familia' ? 'var(--accent-blue)' : 'var(--text-muted)',
                    border: groupMode === 'familia' ? '1.5px solid var(--accent-blue)' : 'none'
                  }}
                  title="Agrupa paquetes en familias lógicas (VIP, Platinum, 8390, Grupos, etc.)"
                >
                  🏷️ Agrupado por Tipo (VIP, Platinum, 8390...)
                </button>
                <button
                  type="button"
                  className={groupMode === 'exacto' ? 'neu-button' : 'neu-box'}
                  onClick={() => { setGroupMode('exacto'); setSelectedTipo(''); }}
                  style={{
                    padding: '5px 12px',
                    fontSize: '0.76rem',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                    borderRadius: '6px',
                    color: groupMode === 'exacto' ? 'var(--accent-blue)' : 'var(--text-muted)',
                    border: groupMode === 'exacto' ? '1.5px solid var(--accent-blue)' : 'none'
                  }}
                  title="Muestra el desglose por el nombre exacto de cada paquete tal como fue registrado"
                >
                  📦 Por Paquete Exacto
                </button>
              </div>
            </div>
            {selectedTipo && (
              <button
                type="button"
                className="neu-button"
                onClick={() => setSelectedTipo('')}
                style={{ padding: '4px 10px', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--accent-blue)' }}
              >
                ← Volver al Resumen General
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '15px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ flex: '1', minWidth: '240px' }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                SELECCIONAR TIPO DE EVENTO:
              </label>
              <select
                className="neu-input"
                value={selectedTipo}
                onChange={(e) => {
                  setSelectedTipo(e.target.value);
                  setSearchQuery('');
                  setFilterStatus('todos');
                  setFilterPeriodo('todos');
                }}
                style={{ width: '100%', padding: '10px 14px', fontSize: '0.95rem', fontWeight: 'bold' }}
              >
                <option value="">— Ver Resumen General (Todos los Tipos) —</option>
                {tiposList.map(t => {
                  const s = tipoStatsMap[t] || { count: 0 };
                  const icon = getTipoIcon(t);
                  return (
                    <option key={t} value={t}>
                      {icon} {t} ({s.count} {s.count === 1 ? 'evento' : 'eventos'})
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Acceso Rápido en Botones / Pills para tipos de evento activos */}
            <div style={{ flex: '2', minWidth: '300px' }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                ACCESO RÁPIDO A TIPOS CON EVENTOS:
              </label>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', maxHeight: '70px', overflowY: 'auto' }}>
                <button
                  type="button"
                  className={selectedTipo === '' ? 'neu-button' : 'neu-box'}
                  onClick={() => setSelectedTipo('')}
                  style={{
                    padding: '6px 12px',
                    fontSize: '0.78rem',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                    color: selectedTipo === '' ? 'var(--accent-blue)' : 'var(--text-muted)',
                    border: selectedTipo === '' ? '1.5px solid var(--accent-blue)' : 'none'
                  }}
                >
                  🌐 Todos ({statsGlobal.totalEventos})
                </button>
                {tiposList.filter(t => tipoStatsMap[t]?.count > 0).map(t => {
                  const isSel = selectedTipo === t;
                  const icon = getTipoIcon(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      className={isSel ? 'neu-button' : 'neu-box'}
                      onClick={() => setSelectedTipo(t)}
                      style={{
                        padding: '6px 12px',
                        fontSize: '0.78rem',
                        fontWeight: 'bold',
                        cursor: 'pointer',
                        color: isSel ? 'var(--accent-blue)' : 'var(--text-main)',
                        border: isSel ? '1.5px solid var(--accent-blue)' : 'none'
                      }}
                    >
                      {icon} {t} <span style={{ opacity: 0.7, fontSize: '0.72rem' }}>({tipoStatsMap[t].count})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Barra de Filtro por Fecha de Reservación (Primer Abono) */}
        <div 
          className="neu-box animate-fade-in" 
          style={{ 
            padding: '12px 18px', 
            marginBottom: '15px', 
            background: 'var(--bg-color)', 
            borderRadius: '16px',
            border: filtroTipoFechaAbono !== 'todos' ? '1.5px solid var(--accent-blue)' : '1px solid rgba(255,255,255,0.06)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '1.2rem' }}>💳</span>
              <span style={{ fontSize: '0.82rem', fontWeight: 'bold', color: 'var(--accent-blue)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Filtrar por Fecha de Reservación (Primer Abono):
              </span>
              {filtroTipoFechaAbono !== 'todos' && (
                <span style={{ 
                  padding: '2px 8px', 
                  borderRadius: '6px', 
                  fontSize: '0.72rem', 
                  fontWeight: 'bold', 
                  background: 'rgba(59, 130, 246, 0.15)', 
                  color: 'var(--accent-blue)' 
                }}>
                  Filtro activo: {getFiltroFechaLabel()}
                </span>
              )}
            </div>

            {filtroTipoFechaAbono !== 'todos' && (
              <button
                type="button"
                onClick={() => {
                  setFiltroTipoFechaAbono('todos');
                  setFechaInicioAbono('');
                  setFechaFinAbono('');
                }}
                className="neu-button"
                style={{ padding: '4px 10px', fontSize: '0.75rem', color: 'var(--accent-danger)', fontWeight: 'bold', cursor: 'pointer' }}
              >
                ✕ Ver Todos los Tiempos
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginTop: '10px' }}>
            {/* Botones de Modalidad */}
            <div style={{ display: 'flex', gap: '4px', background: 'rgba(0,0,0,0.04)', padding: '3px', borderRadius: '8px' }}>
              <button
                type="button"
                className={filtroTipoFechaAbono === 'todos' ? 'neu-button' : 'neu-box'}
                onClick={() => setFiltroTipoFechaAbono('todos')}
                style={{
                  padding: '6px 12px',
                  fontSize: '0.76rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  borderRadius: '6px',
                  color: filtroTipoFechaAbono === 'todos' ? 'var(--accent-blue)' : 'var(--text-muted)',
                  border: filtroTipoFechaAbono === 'todos' ? '1.5px solid var(--accent-blue)' : 'none'
                }}
              >
                🌐 Todos
              </button>
              <button
                type="button"
                className={filtroTipoFechaAbono === 'mes' ? 'neu-button' : 'neu-box'}
                onClick={() => {
                  setFiltroTipoFechaAbono('mes');
                  if (filtroMesAbono === 'todos') setFiltroMesAbono(String(new Date().getMonth()));
                }}
                style={{
                  padding: '6px 12px',
                  fontSize: '0.76rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  borderRadius: '6px',
                  color: filtroTipoFechaAbono === 'mes' ? 'var(--accent-blue)' : 'var(--text-muted)',
                  border: filtroTipoFechaAbono === 'mes' ? '1.5px solid var(--accent-blue)' : 'none'
                }}
              >
                📅 Por Mes
              </button>
              <button
                type="button"
                className={filtroTipoFechaAbono === 'rango' ? 'neu-button' : 'neu-box'}
                onClick={() => setFiltroTipoFechaAbono('rango')}
                style={{
                  padding: '6px 12px',
                  fontSize: '0.76rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  borderRadius: '6px',
                  color: filtroTipoFechaAbono === 'rango' ? 'var(--accent-blue)' : 'var(--text-muted)',
                  border: filtroTipoFechaAbono === 'rango' ? '1.5px solid var(--accent-blue)' : 'none'
                }}
              >
                🗓️ Rango de Fechas
              </button>
            </div>

            {/* Accesos rápidos de meses */}
            <div style={{ display: 'flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={(filtroTipoFechaAbono === 'mes' && filtroMesAbono === '8') ? 'neu-button' : 'neu-box'}
                onClick={() => {
                  setFiltroTipoFechaAbono('mes');
                  setFiltroMesAbono('8');
                  setFiltroAnoAbono(String(new Date().getFullYear()));
                }}
                title="Filtrar eventos reservados en Septiembre"
                style={{
                  padding: '5px 11px',
                  fontSize: '0.75rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  borderRadius: '6px',
                  color: (filtroTipoFechaAbono === 'mes' && filtroMesAbono === '8') ? 'var(--accent-blue)' : 'var(--text-main)',
                  border: (filtroTipoFechaAbono === 'mes' && filtroMesAbono === '8') ? '1.5px solid var(--accent-blue)' : 'none'
                }}
              >
                🍂 Septiembre
              </button>

              <button
                type="button"
                className={(filtroTipoFechaAbono === 'mes' && filtroMesAbono === '9') ? 'neu-button' : 'neu-box'}
                onClick={() => {
                  setFiltroTipoFechaAbono('mes');
                  setFiltroMesAbono('9');
                  setFiltroAnoAbono(String(new Date().getFullYear()));
                }}
                title="Filtrar eventos reservados en Octubre"
                style={{
                  padding: '5px 11px',
                  fontSize: '0.75rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  borderRadius: '6px',
                  color: (filtroTipoFechaAbono === 'mes' && filtroMesAbono === '9') ? 'var(--accent-blue)' : 'var(--text-main)',
                  border: (filtroTipoFechaAbono === 'mes' && filtroMesAbono === '9') ? '1.5px solid var(--accent-blue)' : 'none'
                }}
              >
                🎃 Octubre
              </button>

              <button
                type="button"
                className={(filtroTipoFechaAbono === 'mes' && filtroMesAbono === '10') ? 'neu-button' : 'neu-box'}
                onClick={() => {
                  setFiltroTipoFechaAbono('mes');
                  setFiltroMesAbono('10');
                  setFiltroAnoAbono(String(new Date().getFullYear()));
                }}
                title="Filtrar eventos reservados en Noviembre"
                style={{
                  padding: '5px 11px',
                  fontSize: '0.75rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  borderRadius: '6px',
                  color: (filtroTipoFechaAbono === 'mes' && filtroMesAbono === '10') ? 'var(--accent-blue)' : 'var(--text-main)',
                  border: (filtroTipoFechaAbono === 'mes' && filtroMesAbono === '10') ? '1.5px solid var(--accent-blue)' : 'none'
                }}
              >
                🍁 Noviembre
              </button>

              <button
                type="button"
                className={(filtroTipoFechaAbono === 'mes' && filtroMesAbono === '11') ? 'neu-button' : 'neu-box'}
                onClick={() => {
                  setFiltroTipoFechaAbono('mes');
                  setFiltroMesAbono('11');
                  setFiltroAnoAbono(String(new Date().getFullYear()));
                }}
                title="Filtrar eventos reservados en Diciembre"
                style={{
                  padding: '5px 11px',
                  fontSize: '0.75rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  borderRadius: '6px',
                  color: (filtroTipoFechaAbono === 'mes' && filtroMesAbono === '11') ? 'var(--accent-blue)' : 'var(--text-main)',
                  border: (filtroTipoFechaAbono === 'mes' && filtroMesAbono === '11') ? '1.5px solid var(--accent-blue)' : 'none'
                }}
              >
                🎄 Diciembre
              </button>
            </div>
          </div>

          {/* Selectores de Mes y Año si se elige "Por Mes" */}
          {filtroTipoFechaAbono === 'mes' && (
            <div className="animate-fade-in" style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', marginTop: '10px', background: 'rgba(0,0,0,0.02)', padding: '8px 12px', borderRadius: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>MES:</label>
                <select
                  className="neu-input"
                  value={filtroMesAbono}
                  onChange={(e) => setFiltroMesAbono(e.target.value)}
                  style={{ padding: '6px 12px', fontSize: '0.82rem', fontWeight: 'bold' }}
                >
                  <option value="todos">Todos los meses</option>
                  {mesesNombres.map((m, idx) => (
                    <option key={idx} value={String(idx)}>{m.nombre}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>AÑO:</label>
                <select
                  className="neu-input"
                  value={filtroAnoAbono}
                  onChange={(e) => setFiltroAnoAbono(e.target.value)}
                  style={{ padding: '6px 12px', fontSize: '0.82rem', fontWeight: 'bold' }}
                >
                  <option value="todos">Todos los años</option>
                  <option value="2024">2024</option>
                  <option value="2025">2025</option>
                  <option value="2026">2026</option>
                  <option value="2027">2027</option>
                </select>
              </div>

              {getFiltroFechaLabel() && (
                <span style={{ fontSize: '0.78rem', color: 'var(--accent-blue)', fontWeight: 'bold', marginLeft: 'auto' }}>
                  📅 Eventos con primer abono en <u>{getFiltroFechaLabel()}</u>
                </span>
              )}
            </div>
          )}

          {/* Selector de Rango Personalizado de Fechas */}
          {filtroTipoFechaAbono === 'rango' && (
            <div className="animate-fade-in" style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', marginTop: '10px', background: 'rgba(0,0,0,0.02)', padding: '8px 12px', borderRadius: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>FECHA INICIO:</label>
                <input
                  type="date"
                  className="neu-input"
                  value={fechaInicioAbono}
                  onChange={(e) => setFechaInicioAbono(e.target.value)}
                  style={{ padding: '6px 10px', fontSize: '0.82rem' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>FECHA FIN:</label>
                <input
                  type="date"
                  className="neu-input"
                  value={fechaFinAbono}
                  onChange={(e) => setFechaFinAbono(e.target.value)}
                  style={{ padding: '6px 10px', fontSize: '0.82rem' }}
                />
              </div>

              {(fechaInicioAbono || fechaFinAbono) && (
                <button
                  type="button"
                  onClick={() => {
                    setFechaInicioAbono('');
                    setFechaFinAbono('');
                  }}
                  className="neu-button"
                  style={{ padding: '5px 10px', fontSize: '0.74rem', color: 'var(--accent-danger)' }}
                >
                  Limpiar fechas
                </button>
              )}

              {getFiltroFechaLabel() && (
                <span style={{ fontSize: '0.78rem', color: 'var(--accent-blue)', fontWeight: 'bold', marginLeft: 'auto' }}>
                  🗓️ Rango: <u>{getFiltroFechaLabel()}</u>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Contenido Principal */}
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '15px' }}>
          
          {/* CASO A: RESUMEN GENERAL (No hay tipo individual seleccionado) */}
          {selectedTipo === '' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              {/* Tarjetas de Métricas Globales */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '15px' }}>
                <div className="neu-box" style={{ padding: '16px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 5px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>TOTAL EVENTOS</p>
                  <h3 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.8rem' }}>{statsGlobal.totalEventos}</h3>
                </div>
                <div className="neu-box" style={{ padding: '16px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 5px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>SALTADORES TOTALES</p>
                  <h3 style={{ margin: 0, fontSize: '1.8rem', color: 'var(--accent-orange)' }}>{statsGlobal.totalSaltadores}</h3>
                </div>
                <div className="neu-box" style={{ padding: '16px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 5px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>VENTA PROYECTADA</p>
                  <h3 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.8rem' }}>
                    ${statsGlobal.totalVenta.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
                <div className="neu-box" style={{ padding: '16px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 5px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>TOTAL COBRADO</p>
                  <h3 style={{ margin: 0, fontSize: '1.8rem', color: 'var(--accent-success)' }}>
                    ${statsGlobal.totalCobrado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
                <div className="neu-box" style={{ padding: '16px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 5px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>SALDO POR COBRAR</p>
                  <h3 style={{ margin: 0, fontSize: '1.8rem', color: 'var(--accent-danger)' }}>
                    ${statsGlobal.saldoPendiente.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
              </div>

              {/* Tabla Comparativa de Tipos de Paquete */}
              <div className="neu-box" style={{ padding: '20px' }}>
                <h3 className="text-gradient-blue" style={{ margin: '0 0 12px 0', fontSize: '1.2rem' }}>
                  📊 Rendimiento por Tipo de Evento / Paquete
                </h3>
                <p style={{ margin: '0 0 15px 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Haz clic en "Ver Eventos" para inspeccionar todas las reservaciones pertenecientes a cada tipo.
                </p>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid var(--bg-color)', color: 'var(--text-muted)', fontSize: '0.78rem', textTransform: 'uppercase' }}>
                        <th style={{ padding: '10px 12px' }}>#</th>
                        <th style={{ padding: '10px 12px' }}>Tipo de Evento / Paquete</th>
                        <th style={{ padding: '10px 12px', textAlign: 'center' }}>Eventos</th>
                        <th style={{ padding: '10px 12px', textAlign: 'center' }}>Saltadores</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Venta Total</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Cobrado</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Saldo Restante</th>
                        <th style={{ padding: '10px 12px', textAlign: 'center' }}>Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tiposList.map((t, idx) => {
                        const s = tipoStatsMap[t] || { count: 0, totalVenta: 0, totalAbonado: 0, totalSaltadores: 0, subPaquetes: new Set() };
                        const saldo = Math.max(0, s.totalVenta - s.totalAbonado);
                        const icon = getTipoIcon(t);
                        const subPaquetesArr = Array.from(s.subPaquetes || []);

                        return (
                          <tr 
                            key={t} 
                            style={{ 
                              borderBottom: '1px solid rgba(0,0,0,0.05)', 
                              backgroundColor: idx % 2 === 0 ? 'transparent' : 'rgba(0,0,0,0.02)',
                              cursor: 'pointer'
                            }}
                            onClick={() => setSelectedTipo(t)}
                          >
                            <td style={{ padding: '12px', fontWeight: 'bold', color: 'var(--text-muted)' }}>{idx + 1}</td>
                            <td style={{ padding: '12px', fontWeight: 'bold', color: 'var(--text-main)' }}>
                              <div>
                                <span>{icon} {t}</span>
                                {groupMode === 'familia' && subPaquetesArr.length > 1 && (
                                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 'normal', marginTop: '2px' }}>
                                    Incluye: {subPaquetesArr.slice(0, 3).join(', ')}{subPaquetesArr.length > 3 ? ` +${subPaquetesArr.length - 3} más` : ''}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td style={{ padding: '12px', textAlign: 'center', fontWeight: 'bold' }}>
                              <span style={{ 
                                padding: '3px 8px', 
                                borderRadius: '12px', 
                                background: s.count > 0 ? 'rgba(59, 130, 246, 0.15)' : 'rgba(0,0,0,0.05)',
                                color: s.count > 0 ? 'var(--accent-blue)' : 'var(--text-muted)'
                              }}>
                                {s.count}
                              </span>
                            </td>
                            <td style={{ padding: '12px', textAlign: 'center', color: 'var(--accent-orange)', fontWeight: 'bold' }}>
                              {s.totalSaltadores}
                            </td>
                            <td style={{ padding: '12px', textAlign: 'right', fontWeight: 'bold' }}>
                              ${s.totalVenta.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '12px', textAlign: 'right', color: 'var(--accent-success)', fontWeight: 'bold' }}>
                              ${s.totalAbonado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '12px', textAlign: 'right', color: saldo > 0 ? 'var(--accent-danger)' : 'var(--accent-success)', fontWeight: 'bold' }}>
                              ${saldo.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '12px', textAlign: 'center' }}>
                              <button
                                type="button"
                                className="neu-button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedTipo(t);
                                }}
                                style={{ padding: '6px 12px', fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--accent-blue)' }}
                              >
                                Ver Eventos →
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* CASO B: TIPO INDIVIDUAL SELECCIONADO */}
          {selectedTipo !== '' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              
              {/* Tarjetas de Métricas del Tipo */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                <div className="neu-box" style={{ padding: '14px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 4px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>EVENTOS REGISTRADOS</p>
                  <h3 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.7rem' }}>{statsTipoActual.count}</h3>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    🟢 {statsTipoActual.liquidados} liq. • 🟡 {statsTipoActual.conAnticipo} ant. • 🔴 {statsTipoActual.sinAbono} pend.
                  </div>
                </div>
                <div className="neu-box" style={{ padding: '14px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 4px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>SALTADORES (NIÑOS)</p>
                  <h3 style={{ margin: 0, fontSize: '1.7rem', color: 'var(--accent-orange)' }}>{statsTipoActual.totalSaltadores}</h3>
                </div>
                <div className="neu-box" style={{ padding: '14px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 4px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>TOTAL VENTA</p>
                  <h3 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.7rem' }}>
                    ${statsTipoActual.totalVenta.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
                <div className="neu-box" style={{ padding: '14px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 4px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>COBRADO / ABONADO</p>
                  <h3 style={{ margin: 0, fontSize: '1.7rem', color: 'var(--accent-success)' }}>
                    ${statsTipoActual.totalAbonado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
                <div className="neu-box" style={{ padding: '14px', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 4px 0', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>SALDO POR COBRAR</p>
                  <h3 style={{ margin: 0, fontSize: '1.7rem', color: (statsTipoActual.totalVenta - statsTipoActual.totalAbonado) > 0 ? 'var(--accent-danger)' : 'var(--accent-success)' }}>
                    ${Math.max(0, statsTipoActual.totalVenta - statsTipoActual.totalAbonado).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
              </div>

              {/* Filtros Internos del Tipo */}
              <div className="neu-box" style={{ padding: '14px 18px', display: 'flex', gap: '15px', alignItems: 'center', flexWrap: 'wrap', background: 'var(--bg-color)' }}>
                <div style={{ flex: '2', minWidth: '220px' }}>
                  <input
                    type="text"
                    className="neu-input"
                    placeholder="Buscar cliente, teléfono, vendedor o fecha de abono..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '0.85rem' }}
                  />
                </div>

                {/* Filtro de Estatus */}
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>ESTADO:</span>
                  {[
                    { key: 'todos', label: 'Todos' },
                    { key: 'liquidado', label: '🟢 Liquidados' },
                    { key: 'anticipo', label: '🟡 Con Anticipo' },
                    { key: 'pendiente', label: '🔴 Sin Abono' }
                  ].map(tab => (
                    <button
                      key={tab.key}
                      type="button"
                      className={filterStatus === tab.key ? 'neu-button' : 'neu-box'}
                      onClick={() => setFilterStatus(tab.key)}
                      style={{
                        padding: '6px 10px',
                        fontSize: '0.75rem',
                        fontWeight: 'bold',
                        cursor: 'pointer',
                        color: filterStatus === tab.key ? 'var(--accent-blue)' : 'var(--text-muted)',
                        border: filterStatus === tab.key ? '1.5px solid var(--accent-blue)' : 'none'
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Filtro de Período */}
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>FECHA:</span>
                  {[
                    { key: 'todos', label: 'Todos' },
                    { key: 'proximos', label: '📅 Próximos' },
                    { key: 'pasados', label: '⏳ Pasados' }
                  ].map(tab => (
                    <button
                      key={tab.key}
                      type="button"
                      className={filterPeriodo === tab.key ? 'neu-button' : 'neu-box'}
                      onClick={() => setFilterPeriodo(tab.key)}
                      style={{
                        padding: '6px 10px',
                        fontSize: '0.75rem',
                        fontWeight: 'bold',
                        cursor: 'pointer',
                        color: filterPeriodo === tab.key ? 'var(--accent-blue)' : 'var(--text-muted)',
                        border: filterPeriodo === tab.key ? '1.5px solid var(--accent-blue)' : 'none'
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Listado de Eventos */}
              {eventosDelTipo.length === 0 ? (
                <div className="neu-box" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <p style={{ fontSize: '1.1rem', margin: '0 0 8px 0' }}>No se encontraron eventos para {selectedTipo}</p>
                  <p style={{ fontSize: '0.85rem', margin: 0 }}>
                    {searchQuery || filterStatus !== 'todos' || filterPeriodo !== 'todos'
                      ? 'Prueba modificando los filtros de búsqueda o estatus.'
                      : 'No hay reservaciones registradas para este tipo de evento aún.'}
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingBottom: '20px' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 'bold', color: 'var(--text-muted)', paddingLeft: '5px' }}>
                    Mostrando {eventosDelTipo.length} {eventosDelTipo.length === 1 ? 'evento de tipo' : 'eventos de tipo'} <strong>{selectedTipo}</strong>{getFiltroFechaLabel() ? ` (reservados en ${getFiltroFechaLabel()})` : ''}:
                  </div>
                  {eventosDelTipo.map(ev => {
                    const totalEvento = calcularTotalVenta(ev, paquetesFirestore);
                    const totalAbonado = ev.abonos ? ev.abonos.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0) : 0;
                    const saldoRestante = Math.max(0, totalEvento - totalAbonado);
                    const isLiquidado = saldoRestante <= 0;
                    const hasAnticipo = totalAbonado > 0 && saldoRestante > 0;

                    const evDate = parseDateString(ev.fecha);
                    const isUpcoming = evDate && evDate >= today;

                    return (
                      <div 
                        key={ev.id}
                        className="neu-box"
                        style={{
                          padding: '18px 22px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '12px',
                          background: 'var(--bg-color)',
                          boxShadow: 'var(--shadow-inset)',
                          borderLeft: isLiquidado 
                            ? '5px solid var(--accent-success)' 
                            : hasAnticipo 
                              ? '5px solid var(--accent-warning)' 
                              : '5px solid var(--accent-danger)'
                        }}
                      >
                        {/* Cabecera de la Tarjeta */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                              <h4 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-main)' }}>
                                {ev.cliente}
                              </h4>
                              {ev.festejado && (
                                <span style={{ fontSize: '0.8rem', color: 'var(--accent-blue)', fontWeight: 'bold' }}>
                                  🎉 Festejad@: {ev.festejado}
                                </span>
                              )}
                              <span style={{
                                padding: '3px 8px',
                                borderRadius: '8px',
                                fontSize: '0.72rem',
                                fontWeight: 'bold',
                                background: isLiquidado ? 'rgba(16, 185, 129, 0.15)' : hasAnticipo ? 'rgba(245, 158, 11, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                                color: isLiquidado ? 'var(--accent-success)' : hasAnticipo ? 'var(--accent-warning)' : 'var(--accent-danger)'
                              }}>
                                {isLiquidado ? '🟢 LIQUIDADO' : hasAnticipo ? `🟡 ANTICIPO ($${totalAbonado.toLocaleString('es-MX')})` : '🔴 SIN ABONO'}
                              </span>
                              {isUpcoming ? (
                                <span style={{ padding: '2px 6px', borderRadius: '6px', fontSize: '0.7rem', background: 'rgba(59, 130, 246, 0.1)', color: 'var(--accent-blue)', fontWeight: 'bold' }}>
                                  Próximo
                                </span>
                              ) : (
                                <span style={{ padding: '2px 6px', borderRadius: '6px', fontSize: '0.7rem', background: 'rgba(107, 114, 128, 0.1)', color: 'var(--text-muted)' }}>
                                  Pasado
                                </span>
                              )}
                            </div>
                            <div style={{ marginTop: '4px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                              📅 <strong>{formatFecha(ev.fecha)}</strong> ({getDiaSemanaLabel(ev.fecha)}) • 
                              ⏰ {ev.horaLlegada || 'S/H'} a {ev.horaSalida || 'S/H'} • 
                              📍 Salón/Espacio: <strong>{ev.espacio && ev.espacio !== 'Sin definir' ? ev.espacio : 'Sin asignar'}</strong>
                            </div>

                            {/* Día del Primer Abono / Fecha de Reservación */}
                            {(() => {
                              const infoAbono = getPrimerAbonoInfo(ev);
                              if (!infoAbono) return null;
                              const matchesDateFilter = filtroTipoFechaAbono !== 'todos';
                              return (
                                <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                  <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '4px 10px',
                                    borderRadius: '8px',
                                    fontSize: '0.8rem',
                                    fontWeight: 'bold',
                                    background: matchesDateFilter
                                      ? 'rgba(59, 130, 246, 0.22)'
                                      : (infoAbono.esAbono ? 'rgba(59, 130, 246, 0.15)' : 'rgba(107, 114, 128, 0.12)'),
                                    color: infoAbono.esAbono ? 'var(--accent-blue)' : 'var(--text-muted)',
                                    border: matchesDateFilter
                                      ? '1.5px solid var(--accent-blue)'
                                      : (infoAbono.esAbono ? '1px solid rgba(59, 130, 246, 0.35)' : '1px dashed rgba(107, 114, 128, 0.3)'),
                                    boxShadow: matchesDateFilter ? '0 0 8px rgba(59, 130, 246, 0.25)' : 'none'
                                  }}>
                                    💳 <span>{infoAbono.esAbono ? 'Día de Primer Abono (Reserva):' : 'Fecha de Registro:'}</span>
                                    <strong style={{ color: infoAbono.esAbono ? 'var(--text-main)' : 'inherit', fontSize: '0.84rem' }}>{infoAbono.fecha}</strong>
                                    {infoAbono.esAbono && infoAbono.monto > 0 && (
                                      <span style={{ color: 'var(--accent-success)', marginLeft: '3px' }}>
                                        (${infoAbono.monto.toLocaleString('es-MX', { minimumFractionDigits: 2 })})
                                      </span>
                                    )}
                                    {matchesDateFilter && (
                                      <span style={{ fontSize: '0.68rem', background: 'var(--accent-blue)', color: '#fff', padding: '1px 5px', borderRadius: '4px', marginLeft: '3px' }}>
                                        ✓ Coincide
                                      </span>
                                    )}
                                  </span>
                                  {infoAbono.esAbono && ev.abonos && ev.abonos.length > 1 && (
                                    <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                      • {ev.abonos.length} abonos registrados
                                    </span>
                                  )}
                                </div>
                              );
                            })()}
                          </div>

                          {/* Resumen Financiero Rápido */}
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '1.1rem', fontWeight: 'bold', color: 'var(--text-main)' }}>
                              ${totalEvento.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: saldoRestante > 0 ? 'var(--accent-danger)' : 'var(--accent-success)', fontWeight: 'bold' }}>
                              {saldoRestante > 0 ? `Resta: $${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })}` : '100% Cubierto'}
                            </div>
                          </div>
                        </div>

                        {/* Detalles de Paquete y Contacto */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', fontSize: '0.82rem', background: 'rgba(0,0,0,0.02)', padding: '10px 14px', borderRadius: '10px' }}>
                          <div>
                            <strong>📦 Paquete:</strong> {ev.paquete || 'Sin definir'}<br />
                            <strong>👥 Saltadores:</strong> {ev.saltadores || 0} niños • <strong>Adultos:</strong> {ev.adultos || 0}<br />
                            <strong>👤 Vendedor:</strong> <span style={{ color: 'var(--accent-orange)', fontWeight: 'bold' }}>{ev.vendedor && ev.vendedor !== 'Sin definir' ? ev.vendedor : 'Sin asignar'}</span>
                          </div>
                          <div>
                            <strong>📞 Teléfono:</strong> {ev.telefono ? (
                              <a href={`tel:${ev.telefono}`} style={{ color: 'var(--accent-blue)', textDecoration: 'none', fontWeight: 'bold' }}>
                                {ev.telefono}
                              </a>
                            ) : 'No registrado'}<br />
                            <strong>✉️ Email:</strong> {ev.email || 'No registrado'}<br />
                            {(() => {
                              const infoAbono = getPrimerAbonoInfo(ev);
                              return (
                                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                  🗓️ <strong>Primer Abono:</strong>{' '}
                                  {infoAbono && infoAbono.esAbono ? (
                                    <span style={{ color: 'var(--accent-blue)', fontWeight: 'bold' }}>{infoAbono.fecha}</span>
                                  ) : (
                                    <span style={{ color: 'var(--accent-danger)' }}>Sin abono aún</span>
                                  )}
                                </span>
                              );
                            })()}
                          </div>
                          <div>
                            <strong>🍕 Catering:</strong> {Array.isArray(ev.alimentos) && ev.alimentos.length > 0 ? ev.alimentos.join(', ') : 'Pendiente'}<br />
                            <strong>🎂 Pastel:</strong> {ev.pastel && ev.pastel !== 'Sin definir' ? ev.pastel : 'Sin pastel'}
                          </div>
                        </div>

                        {/* Botones de Acción */}
                        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap', borderTop: '1px dashed var(--bg-color)', paddingTop: '10px' }}>
                          <button
                            type="button"
                            className="neu-button"
                            onClick={() => setSelectedEventDetail(ev)}
                            style={{ padding: '6px 14px', fontSize: '0.78rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px' }}
                          >
                            👁️ Ver Ficha
                          </button>
                          <button
                            type="button"
                            className="neu-button"
                            onClick={() => {
                              onEditEvent(ev);
                            }}
                            style={{ padding: '6px 14px', fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--accent-blue)', display: 'flex', alignItems: 'center', gap: '5px' }}
                          >
                            ✏️ Editar
                          </button>
                          <button
                            type="button"
                            className="neu-button"
                            onClick={() => {
                              onAbonarEvent(ev);
                            }}
                            style={{ padding: '6px 14px', fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--accent-success)', display: 'flex', alignItems: 'center', gap: '5px' }}
                          >
                            💰 Abonar / Liquidar
                          </button>
                          <button
                            type="button"
                            className="neu-button"
                            onClick={() => onPrintEvent(ev)}
                            style={{ padding: '6px 14px', fontSize: '0.78rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px' }}
                          >
                            🖨️ Imprimir Ficha
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal de Detalle Encimado si el usuario hace clic en "Ver Ficha" */}
        {selectedEventDetail && (
          <EventDetailModal
            event={selectedEventDetail}
            onClose={() => setSelectedEventDetail(null)}
            onEdit={(ev) => {
              setSelectedEventDetail(null);
              onEditEvent(ev);
            }}
            onAbonar={(ev) => {
              setSelectedEventDetail(null);
              onAbonarEvent(ev);
            }}
            onPrint={(ev) => onPrintEvent(ev)}
          />
        )}
      </div>
    </div>
  );
};

// Componente de Impresión A4 de Reservación (PDF)
const PDFReservacionPrint = ({ event }) => {
  if (!event) return null;

  const totalBase = (event.precioBaseManual !== undefined && event.precioBaseManual !== null && event.precioBaseManual !== '')
    ? (parseFloat(event.precioBaseManual) || 0)
    : calcularCostoBasePaquete(event.paquete, event.saltadores, event.fecha, event.saltadoresExtra, event.precioSaltadorExtra);

  const totalAbonado = event.abonos ? event.abonos.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0) : 0;
  const totalEvento = calcularTotalVenta(event);
  const saldoRestante = Math.max(0, totalEvento - totalAbonado);
  const diaSemana = getDiaSemanaLabel(event.fecha);

  const formatTimestamp = (ts) => {
    if (!ts) return 'Sin registrar';
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  };

  const getEspacioLabel = (esp) => {
    if (!esp || esp === 'Sin definir') return 'Sin definir';
    if (esp === 'salon 1') return 'Salón 1';
    if (esp === 'salon 2') return 'Salón 2';
    if (esp === 'salon 3') return 'Salón 3';
    return esp;
  };

  const subtotal = totalEvento / 1.16;
  const impuestos = totalEvento - subtotal;

  return createPortal(
    <div id="reservationSheetPrint" style={{
      width: '210mm',
      height: '297mm',
      padding: '15mm',
      boxSizing: 'border-box',
      background: 'white',
      color: 'black',
      fontFamily: 'Arial, sans-serif',
      fontSize: '11px',
      lineHeight: '1.4',
      position: 'relative'
    }}>
      {/* Encabezado */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '15px' }}>
        <div>
          <img src="/img/logo2 en png.png" alt="Sky Zone" style={{ height: '75px', objectFit: 'contain' }} />
          <div style={{ fontSize: '9px', fontWeight: 'bold', letterSpacing: '1px', marginTop: '2px', textAlign: 'center', width: '130px' }}>
            INDOOR TRAMPOLINE PARK
          </div>
        </div>
        <div style={{ textAlign: 'right', fontSize: '9px', lineHeight: '1.2' }}>
          <strong>Skyzone Santa Fe</strong><br />
          Avenida Prolongacion Paseo de la Reforma<br />
          Alvaro Obregon,, Mexico<br />
          P: 5255 5292 4921<br />
          F: 
        </div>
      </div>

      {/* Control Numbers */}
      <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px dashed black', paddingBottom: '4px', marginBottom: '10px', fontSize: '11px' }}>
        <div>
          Nº de reservacion del evento: <strong style={{ fontFamily: 'monospace' }}>{event.id ? event.id.substring(0, 10).toUpperCase() : 'N/A'}</strong>
        </div>
        <div>
          Fecha del evento: <strong>{formatFecha(event.fecha)}</strong>
        </div>
      </div>

      {/* Box 1: Datos del Cliente */}
      <div style={{ border: '1.5px dashed black', padding: '10px', marginBottom: '10px', borderRadius: '2px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px' }}>
          <tbody>
            <tr>
              <td style={{ width: '15%', fontWeight: 'bold', padding: '2px 0' }}>Organización:</td>
              <td style={{ width: '35%', padding: '2px 0' }}>B-Fitness, Skyzone Santa Fe</td>
              <td style={{ width: '15%', fontWeight: 'bold', padding: '2px 0' }}>Teléfono Parque:</td>
              <td style={{ width: '35%', padding: '2px 0' }}>55 5476 5425</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 'bold', padding: '2px 0' }}>A nombre de:</td>
              <td style={{ padding: '2px 0' }}>{event.cliente}</td>
              <td style={{ fontWeight: 'bold', padding: '2px 0' }}>Tipo de evento:</td>
              <td style={{ padding: '2px 0' }}>{event.paquete}</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 'bold', padding: '2px 0' }}>Contacto:</td>
              <td style={{ padding: '2px 0' }}>{event.telefono || 'N/A'}</td>
              <td style={{ fontWeight: 'bold', padding: '2px 0' }}>Programado por:</td>
              <td style={{ padding: '2px 0' }}>{event.vendedor || 'N/A'}</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 'bold', padding: '2px 0' }}>Correo electrónico:</td>
              <td style={{ padding: '2px 0' }}>{event.email || 'N/A'}</td>
              <td style={{ fontWeight: 'bold', padding: '2px 0' }}>Fecha de reservación:</td>
              <td style={{ padding: '2px 0' }}>
                {(() => {
                  const infoAbono = getPrimerAbonoInfo(event);
                  if (infoAbono) {
                    return `${infoAbono.fecha}${infoAbono.esAbono ? ' (1er abono)' : ''}`;
                  }
                  return formatTimestamp(event.timestamp);
                })()}
              </td>
            </tr>
            <tr>
              <td style={{ fontWeight: 'bold', padding: '2px 0' }}>Dirección:</td>
              <td style={{ padding: '2px 0' }}>{event.codigoPostal || 'N/A'}</td>
              <td></td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Box 2: Horario y Asistentes */}
      <div style={{ border: '1.5px dashed black', padding: '8px 10px', marginBottom: '10px', display: 'flex', justifyContent: 'space-between', borderRadius: '2px', textAlign: 'center', fontSize: '10px' }}>
        <div style={{ flex: 1, borderRight: '1.5px dashed black' }}>
          <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Fecha del evento</div>
          <div>{formatFecha(event.fecha)}</div>
        </div>
        <div style={{ flex: 1, borderRight: '1.5px dashed black' }}>
          <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Dia</div>
          <div>{diaSemana || 'N/A'}</div>
        </div>
        <div style={{ flex: 1, borderRight: '1.5px dashed black' }}>
          <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Hora del evento</div>
          <div>{event.horaLlegada || 'S/H'}</div>
        </div>
        <div style={{ flex: 1, borderRight: '1.5px dashed black' }}>
          <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Saltadores</div>
          <div>{event.saltadores || 0} saltadores</div>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Adultos</div>
          <div>{event.adultos || 0}</div>
        </div>
      </div>

      {/* Box 3: Notes & Cronograma */}
      <div style={{ border: '1.5px dashed black', padding: '10px', marginBottom: '10px', borderRadius: '2px', display: 'flex', fontSize: '10px' }}>
        <div style={{ flex: 1.2, borderRight: '1.5px dashed black', paddingRight: '10px' }}>
          <strong style={{ textDecoration: 'underline' }}>Notas:</strong>
          <table style={{ width: '100%', marginTop: '6px', borderCollapse: 'collapse' }}>
            <tbody>
              {event.horaLlegada && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>ENTRADA:</td>
                  <td style={{ padding: '1px 0' }}>{event.horaLlegada}</td>
                </tr>
              )}
              {event.horaAlimentos && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>COMIDA:</td>
                  <td style={{ padding: '1px 0' }}>{event.horaAlimentos}</td>
                </tr>
              )}
              {(() => {
                const parts = [];
                if (event.adultosPaquete1 > 0) {
                  parts.push(`${event.adultosPaquete1} x Paq. 1`);
                }
                if (event.adultosPaquete21 > 0) {
                  parts.push(`${event.adultosPaquete21} x Paq. 2.1 (Hamburguesa)`);
                }
                if (event.adultosPaquete22 > 0) {
                  parts.push(`${event.adultosPaquete22} x Paq. 2.2 (Boneless)`);
                }
                if (event.adultosPaquete3 && event.adultosPaquete3 !== 'Sin definir') {
                  const qty = event.adultosPaquete3Qty || 1;
                  parts.push(`${qty} x Paq. 3 (${event.adultosPaquete3})`);
                }
                return parts.length > 0 ? (
                  <tr>
                    <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>COMIDA ADULTOS:</td>
                    <td style={{ padding: '1px 0' }}>{parts.join(', ')}</td>
                  </tr>
                ) : null;
              })()}
              {(() => {
                const alimArr = Array.isArray(event.alimentos) ? event.alimentos : (event.alimentos && event.alimentos !== 'Sin definir' ? [event.alimentos] : []);
                return alimArr.length > 0 ? (
                  <tr>
                    <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>ALIMENTOS:</td>
                    <td style={{ padding: '1px 0' }}>{alimArr.join(', ')}</td>
                  </tr>
                ) : null;
              })()}
              {(() => {
                const arr = Array.isArray(event.pizza) ? event.pizza : (event.pizza && event.pizza !== 'Sin definir' ? [event.pizza] : []);
                return arr.length > 0 ? (
                  <tr>
                    <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>PIZZA:</td>
                    <td style={{ padding: '1px 0' }}>{arr.join(', ')}</td>
                  </tr>
                ) : null;
              })()}
              {(() => {
                const arr = Array.isArray(event.agua) ? event.agua : (event.agua && event.agua !== 'Sin definir' ? [event.agua] : []);
                return arr.length > 0 ? (
                  <tr>
                    <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>AGUA:</td>
                    <td style={{ padding: '1px 0' }}>{arr.join(', ')}</td>
                  </tr>
                ) : null;
              })()}
              {event.horaPinata && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>PIÑATA:</td>
                  <td style={{ padding: '1px 0' }}>{event.horaPinata}</td>
                </tr>
              )}
              {event.pastel && event.pastel !== 'Sin definir' && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>PASTEL:</td>
                  <td style={{ padding: '1px 0' }}>{event.pastel}{event.tamañoPastel ? ` (${event.tamañoPastel})` : ''}</td>
                </tr>
              )}
              {event.horaPastel && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>HORA PASTEL:</td>
                  <td style={{ padding: '1px 0' }}>{event.horaPastel}</td>
                </tr>
              )}
              {event.horaGlow && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>HORA GLOW:</td>
                  <td style={{ padding: '1px 0' }}>{event.horaGlow}</td>
                </tr>
              )}
              {event.cronogramaExtra && event.cronogramaExtra.map((item, idx) => (
                item.concepto && item.hora && (
                  <tr key={idx}>
                    <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>{item.concepto.toUpperCase()}:</td>
                    <td style={{ padding: '1px 0' }}>{item.hora}</td>
                  </tr>
                )
              ))}
              {event.horaSalida && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>SALIDA:</td>
                  <td style={{ padding: '1px 0' }}>{event.horaSalida}</td>
                </tr>
              )}
              {event.decoracionTipo && event.decoracionTipo !== 'No incluye' && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>DECORACION:</td>
                  <td style={{ padding: '1px 0' }}>
                    {event.decoracionTipo === 'Personalizada' 
                      ? `${event.decoracionConcepto || 'Personalizada'} ($${(parseFloat(event.decoracionMonto) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })})`
                      : (event.decoracionTipo === 'Neon' ? 'Neon' : '')}
                  </td>
                </tr>
              )}
              {event.notasExtra && event.notasExtra.map((nota, idx) => (
                <tr key={idx}>
                  <td colSpan={2} style={{ padding: '1px 0' }}>{nota}</td>
                </tr>
              ))}

            </tbody>
          </table>
        </div>
        <div style={{ flex: 0.8, paddingLeft: '15px', display: 'flex', flexDirection: 'column', gap: '8px', justifyContent: 'flex-start' }}>
          <div>
            <strong>CUMPLEAÑERO:</strong> {event.festejado || 'N/A'}
          </div>
          <div>
            <strong>SALON:</strong> {getEspacioLabel(event.espacio)}
          </div>
        </div>
      </div>

      {/* Box 4: Articulos Comprados */}
      <div style={{ display: 'flex', justifycontent: 'flex-end', marginBottom: '15px' }}>
        <div style={{ marginLeft: 'auto', border: '1.5px dashed black', padding: '10px', width: '50%', borderRadius: '2px' }}>
          <div style={{ fontWeight: 'bold', textAlign: 'center', borderBottom: '1px dashed black', paddingBottom: '4px', marginBottom: '6px', fontSize: '10px' }}>
            Articulos Comprados
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9px' }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px dashed black' }}>
                <th style={{ padding: '2px 0' }}>Cantidad</th>
                <th style={{ padding: '2px 0' }}>Descripcion</th>
                <th style={{ padding: '2px 0', textAlign: 'right' }}>Monto</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ padding: '3px 0' }}>{event.saltadores || 0}</td>
                <td style={{ padding: '3px 0' }}>Paquete {event.paquete}</td>
                <td style={{ padding: '3px 0', textAlign: 'right' }}>
                  ${totalBase.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </td>
              </tr>
              {event.adultosPaquete1 > 0 && (
                <tr>
                  <td style={{ padding: '3px 0' }}>{event.adultosPaquete1}</td>
                  <td style={{ padding: '3px 0' }}>Paquete 1 Comida Adultos (2 Rebanadas Pizza, Agua, Pastel)</td>
                  <td style={{ padding: '3px 0', textAlign: 'right' }}>
                    ${(event.adultosPaquete1 * 180).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              {event.adultosPaquete21 > 0 && (
                <tr>
                  <td style={{ padding: '3px 0' }}>{event.adultosPaquete21}</td>
                  <td style={{ padding: '3px 0' }}>Paquete 2.1 Comida Adultos (Hamburguesa, Agua, Pastel)</td>
                  <td style={{ padding: '3px 0', textAlign: 'right' }}>
                    ${(event.adultosPaquete21 * 220).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              {event.adultosPaquete22 > 0 && (
                <tr>
                  <td style={{ padding: '3px 0' }}>{event.adultosPaquete22}</td>
                  <td style={{ padding: '3px 0' }}>Paquete 2.2 Comida Adultos (Boneless, Agua, Pastel)</td>
                  <td style={{ padding: '3px 0', textAlign: 'right' }}>
                    ${(event.adultosPaquete22 * 220).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              {event.adultosPaquete3 && event.adultosPaquete3 !== 'Sin definir' && (
                <tr>
                  <td style={{ padding: '3px 0' }}>{event.adultosPaquete3Qty || 1}</td>
                  <td style={{ padding: '3px 0' }}>Paquete 3 Adultos ({event.adultosPaquete3 === '100 Tacos' ? '100 Tacos de Canasta + 4 Refrescos 2L' : event.adultosPaquete3 === '200 Tacos' ? '200 Tacos de Canasta + 6 Refrescos 2L' : '300 Tacos de Canasta + 6 Refrescos 2L'})</td>
                  <td style={{ padding: '3px 0', textAlign: 'right' }}>
                    ${((event.adultosPaquete3Qty || 1) * (event.adultosPaquete3 === '100 Tacos' ? 1950 : event.adultosPaquete3 === '200 Tacos' ? 2650 : 3350)).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              {event.decoracionTipo === 'Personalizada' && parseFloat(event.decoracionMonto) > 0 && (
                <tr>
                  <td style={{ padding: '3px 0' }}>1</td>
                  <td style={{ padding: '3px 0' }}>Decoración: {event.decoracionConcepto || 'Personalizada'}</td>
                  <td style={{ padding: '3px 0', textAlign: 'right' }}>
                    ${(parseFloat(event.decoracionMonto) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              {event.pastel && event.pastel !== 'Sin definir' && (() => {
                const paqueteDb = (window.PRODUCTOS_GLOBALES || []).find(p => p.nombre === event.paquete);
                const precioPastel = calcularPrecioPastel(event.pastel, event.tamañoPastel, event.paquete, paqueteDb);
                const esGratis = esPastelIncluido(event.paquete, paqueteDb);

                return (
                  <tr>
                    <td style={{ padding: '3px 0' }}>1</td>
                    <td style={{ padding: '3px 0' }}>Pastel: {event.pastel} ({event.tamañoPastel || 'Sin tamaño'}) {esGratis ? '(Incluido)' : ''}</td>
                    <td style={{ padding: '3px 0', textAlign: 'right' }}>
                      {esGratis ? '$0.00' : `$${precioPastel.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`}
                    </td>
                  </tr>
                );
              })()}
              {event.extras && event.extras.map((ext, idx) => (
                <tr key={idx}>
                  <td style={{ padding: '3px 0' }}>1</td>
                  <td style={{ padding: '3px 0' }}>Extra: {ext.concepto}</td>
                  <td style={{ padding: '3px 0', textAlign: 'right' }}>
                    ${parseFloat(ext.monto).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Box 5: Depositos y Pagos / Total Evento */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '30px' }}>
        {/* Depositos y pagos */}
        <div style={{ border: '1.5px dashed black', padding: '10px', width: '48%', borderRadius: '2px' }}>
          <div style={{ fontWeight: 'bold', textAlign: 'center', borderBottom: '1px dashed black', paddingBottom: '4px', marginBottom: '6px', fontSize: '10px' }}>
            Depositos y pagos
          </div>
          {event.abonos && event.abonos.length > 0 ? (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9px' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px dashed black' }}>
                  <th style={{ padding: '2px 0' }}>Recibo Nº</th>
                  <th style={{ padding: '2px 0' }}>Fecha del pago</th>
                  <th style={{ padding: '2px 0', textAlign: 'right' }}>Monto</th>
                </tr>
              </thead>
              <tbody>
                {event.abonos.map((ab, idx) => (
                  <tr key={idx}>
                    <td style={{ padding: '3px 0', fontFamily: 'monospace' }}>{ab.folio || `R-${idx}`}</td>
                    <td style={{ padding: '3px 0' }}>{ab.fecha}</td>
                    <td style={{ padding: '3px 0', textAlign: 'right', fontWeight: 'bold' }}>
                      ${parseFloat(ab.monto).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div style={{ fontSize: '9px', fontStyle: 'italic', textAlign: 'center', padding: '10px 0', color: '#666' }}>
              No se han registrado pagos
            </div>
          )}
        </div>

        {/* Total del evento */}
        <div style={{ border: '1.5px dashed black', padding: '10px', width: '48%', borderRadius: '2px', fontSize: '10px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              <tr>
                <td style={{ padding: '2px 0', color: '#333' }}>Subtotal:</td>
                <td style={{ padding: '2px 0', textAlign: 'right', fontWeight: 'bold' }}>
                  ${subtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </td>
              </tr>
              <tr>
                <td style={{ padding: '2px 0', color: '#333', borderBottom: '1px dashed black' }}>Impuestos:</td>
                <td style={{ padding: '2px 0', textAlign: 'right', fontWeight: 'bold', borderBottom: '1px dashed black' }}>
                  ${impuestos.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </td>
              </tr>
              <tr>
                <td style={{ padding: '4px 0', fontWeight: 'bold' }}>Total del evento:</td>
                <td style={{ padding: '4px 0', textAlign: 'right', fontWeight: 'bold' }}>
                  ${totalEvento.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </td>
              </tr>
              <tr>
                <td style={{ padding: '4px 0', color: '#333' }}>Pagos:</td>
                <td style={{ padding: '4px 0', textAlign: 'right', fontWeight: 'bold' }}>
                  ${totalAbonado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer and conformity signature */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 'auto', fontSize: '10px' }}>
        <div style={{ width: '45%', borderTop: '1px dotted black', paddingTop: '6px', textAlign: 'center', fontSize: '9px' }}>
          Firma del cliente / Conformidad
        </div>
        <div style={{ border: '1.5px dashed black', padding: '8px 15px', width: '45%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderRadius: '2px', color: '#ef4444' }}>
          <strong style={{ fontSize: '11px' }}>Total a pagar</strong>
          <strong style={{ fontSize: '12px' }}>
            ${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
          </strong>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default Eventos;
