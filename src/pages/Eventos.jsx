import { useState, useEffect } from 'react';
import { collection, addDoc, onSnapshot, query } from 'firebase/firestore';
import { db } from '../config/firebase';
import Sidebar from '../components/Sidebar';
import ArqueoModal from '../components/ArqueoModal';
import OrdenarPaquetesModal from '../components/OrdenarPaquetesModal';
import { useProductos } from '../context/ProductosContext';
import { useAuth } from '../context/AuthContext';
import {
  parseDateString,
  formatFecha,
  getDiaSemanaLabel,
  formatDatePickerInput,
  getPrimerAbonoInfo,
  esPastelIncluido,
  calcularTotalVenta,
  calcularDesglose,
  congelarPrecios
} from './eventos/calculos';
import { useCatalogoEventos } from './eventos/useCatalogoEventos';
import { esperarEscritura } from '../utils/conexion';
import EditReservacionModal from './eventos/EditReservacionModal';
import AbonarLiquidarModal from './eventos/AbonarLiquidarModal';
import GoogleCalendarModal from './eventos/GoogleCalendarModal';
import VendedorEventsModal from './eventos/VendedorEventsModal';
import TipoEventsModal from './eventos/TipoEventsModal';
import CobranzaModal from './eventos/CobranzaModal';
import RecordatoriosModal from './eventos/RecordatoriosModal';
import { abrirContrato } from '../utils/contrato';
import PDFReservacionPrint from './eventos/PDFReservacionPrint';
import { avisar } from '../utils/avisos';

const Eventos = () => {
  const { user } = useAuth();
  const [showArqueo, setShowArqueo] = useState(false);
  
  // Paquetes de Firestore (inventario administrable)
  const { getActivos } = useProductos();
  const paquetesFirestore = getActivos('Eventos') || [];
  // Para calcular precios se usa el catálogo completo (incluye paquetes ocultos) y la configuración de precios.
  const { catalogoEventos, preciosEventos, precios: preciosVista, vendedores } = useCatalogoEventos();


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
  const [precioSaltadorManual, setPrecioSaltadorManual] = useState(''); // Precio por saltador del paquete manual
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
  // Modal de cobranza (eventos con saldo pendiente + recordatorio por WhatsApp)
  const [showCobranza, setShowCobranza] = useState(false);
  const [showRecordatorios, setShowRecordatorios] = useState(false);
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

  // Contrato PROFECO lleno con los datos de la reservación (para imprimir o guardar en PDF).
  const handleContrato = (ev) => {
    abrirContrato(ev, catalogoEventos, preciosEventos).catch(err => {
      console.error('Contrato:', err);
      if (err.message === 'ventana-bloqueada') avisar('El navegador bloqueó la ventana del contrato. Permite las ventanas emergentes para este sitio.');
    });
  };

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
      avisar("Por favor ingresa al menos el nombre del cliente para identificar la reservación.");
      return;
    }

    let fechaDb = '';
    if (fecha.trim()) {
      // Validación del Formato dd/mm/yyyy
      const dateRegex = /^\d{2}\/\d{2}\/\d{4}$/;
      if (!dateRegex.test(fecha.trim())) {
        avisar("Por favor ingresa la fecha en formato DD/MM/YYYY (ejemplo: 30/05/2026).");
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
        avisar(`⚠️ ADVERTENCIA: El espacio "${espacio}" ya se encuentra ocupado/reservado para el día ${fecha}. Por favor selecciona otro espacio o cambia la fecha.`);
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
      precioSaltadorManual: paquete === 'Otro (Elegir manualmente)' && precioSaltadorManual !== '' ? (parseFloat(precioSaltadorManual) || 0) : null,
      saltadoresExtra: parseInt(saltadoresExtra) || 0,
      precioSaltadorExtra: parseFloat(precioSaltadorExtra) || 0,
      timestamp: Date.now()
    };

    // Asignar costo total calculado a la reservación
    // Precio congelado: un cambio posterior en el catálogo ya no altera esta reservación.
    reservacionData.preciosCongelados = congelarPrecios(reservacionData, catalogoEventos, preciosEventos);
    reservacionData.costoTotal = calcularTotalVenta(reservacionData, catalogoEventos, preciosEventos);

    try {
      // Sin internet queda guardada en esta computadora y se sube sola al volver la conexión.
      await esperarEscritura(addDoc(collection(db, 'reservaciones'), reservacionData));
      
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
      setPrecioSaltadorManual('');
      setTempPrecioBase('');
      setSaltadoresExtra('');
      setPrecioSaltadorExtra('');
      setExtrasForm([]); // Limpiar extras
      setNuevoExtraConceptoForm('');
      setNuevoExtraMontoForm('');
      
      setFormTab('cliente'); // Regresar a la primera pestaña
      avisar("¡Reservación agregada con éxito!");
    } catch (err) {
      console.error("Error creating reservation:", err);
      avisar("Error al conectar con la base de datos.");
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
  // Costo del formulario: mismo cálculo que se guarda (calcularDesglose). Antes se calculaba
  // aparte aquí y, con "Otro (Elegir manualmente)", lo mostrado no coincidía con lo guardado.
  const paqueteFinalForm = paquete === 'Otro (Elegir manualmente)' ? customPaquete.trim() : paquete;
  const desgloseForm = calcularDesglose({
    paquete: paqueteFinalForm, fecha: getFechaCalculo(), saltadores, saltadoresExtra, precioSaltadorExtra,
    precioBaseManual: manualPrecioBase !== '' ? manualPrecioBase : null,
    precioSaltadorManual: paquete === 'Otro (Elegir manualmente)' && precioSaltadorManual !== '' ? precioSaltadorManual : null,
    extras: extrasForm, decoracionTipo, decoracionMonto, pastel, tamañoPastel,
    adultosPaquete1, adultosPaquete21, adultosPaquete22, adultosPaquete3, adultosPaquete3Qty,
  }, catalogoEventos, preciosEventos);
  const infoPaqueteForm = { precio: desgloseForm.precioUnitario, tipoCobro: desgloseForm.tipoCobro, paqueteDb: desgloseForm.paqueteDb };
  const precioFormularioBase = desgloseForm.base;
  const totalExtrasForm = desgloseForm.extras;
  const totalPastelForm = desgloseForm.pastel;
  const precioFormulario = desgloseForm.total;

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
              style={{ padding: '12px 20px', fontSize: '1rem', fontWeight: 'bold', color: 'var(--accent-success)', height: '46px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', cursor: 'pointer' }}
              onClick={() => setShowCobranza(true)}
              title="Eventos con saldo pendiente y recordatorio por WhatsApp"
            >
              💬 Cobranza
            </button>
            <button
              type="button"
              className="neu-button"
              style={{ padding: '12px 20px', fontSize: '1rem', fontWeight: 'bold', color: 'var(--accent-blue)', height: '46px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', cursor: 'pointer' }}
              onClick={() => setShowRecordatorios(true)}
              title="Recordatorio y ficha PDF por WhatsApp de las fiestas de mañana"
            >
              📲 Recordatorios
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
              ${metricEvents.reduce((acc, curr) => acc + calcularTotalVenta(curr, catalogoEventos, preciosEventos), 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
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
                      {vendedores.map((name) => (
                        <option key={name} value={name}>{name === 'Sin definir' ? 'Seleccionar vendedor' : name}</option>
                      ))}
                      {vendedor && !vendedores.includes(vendedor) && (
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
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold', display: 'block', marginTop: '10px' }}>💲 PRECIO POR SALTADOR</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Ej. 350"
                        className="neu-input"
                        value={precioSaltadorManual}
                        onChange={(e) => setPrecioSaltadorManual(e.target.value)}
                        style={{ marginTop: '5px' }}
                        required
                      />
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '5px 0 0 0' }}>
                        El costo del paquete será este precio por el número de saltadores.
                      </p>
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
                          <strong>Paquete 1:</strong> 2 Rebanadas de Pizza, Agua y Rebanada de pastel (${preciosVista.adultos.paquete1.toLocaleString('es-MX')} c/u)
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
                          <strong>Paquete 2.1:</strong> Hamburguesa, Agua y Rebanada de pastel (${preciosVista.adultos.paquete21.toLocaleString('es-MX')} c/u)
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
                          <strong>Paquete 2.2:</strong> Boneless, Agua y Rebanada de pastel (${preciosVista.adultos.paquete22.toLocaleString('es-MX')} c/u)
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
                            <option value="100 Tacos">{`100 Tacos + 4 Refrescos (2L) - $${preciosVista.tacos['100 Tacos'].toLocaleString('es-MX')}`}</option>
                            <option value="200 Tacos">{`200 Tacos + 6 Refrescos (2L) - $${preciosVista.tacos['200 Tacos'].toLocaleString('es-MX')}`}</option>
                            <option value="300 Tacos">{`300 Tacos + 6 Refrescos (2L) - $${preciosVista.tacos['300 Tacos'].toLocaleString('es-MX')}`}</option>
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
                              avisar("Por favor escribe un concepto para el extra.");
                              return;
                            }
                            if (!nuevoExtraMontoForm || parseFloat(nuevoExtraMontoForm) <= 0) {
                              avisar("Por favor ingresa un monto válido mayor a 0.");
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
                                avisar("Por favor ingresa un precio manual válido mayor o igual a 0.");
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
                            const totalEvento = calcularTotalVenta(ev, catalogoEventos, preciosEventos);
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
                                      <button
                                        type="button"
                                        onClick={() => handleContrato(ev)}
                                        className="neu-button"
                                        style={{ padding: '6px 12px', fontSize: '0.8rem', color: 'var(--accent-blue)', fontWeight: 'bold' }}
                                        title="Contrato PROFECO lleno, para imprimir o guardar en PDF"
                                      >
                                        📜 Contrato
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
          onContratoEvent={handleContrato}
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
          onContratoEvent={handleContrato}
        />
      )}

      {/* Modal de Búsqueda y Gestión de Eventos por Tipo de Paquete */}
      {showRecordatorios && (
        <RecordatoriosModal eventosReservados={eventosReservados} onClose={() => setShowRecordatorios(false)} />
      )}

      {showCobranza && (
        <CobranzaModal
          eventosReservados={eventosReservados}
          onClose={() => setShowCobranza(false)}
          // Se cierra la cobranza para que la ventana del abono quede al frente.
          onAbonar={(ev) => { setShowCobranza(false); setAbonosReservacion(ev); }}
        />
      )}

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
          onContratoEvent={handleContrato}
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

export default Eventos;
