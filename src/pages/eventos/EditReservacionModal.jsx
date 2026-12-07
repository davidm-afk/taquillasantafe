import { useState } from 'react';
import { doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';
import OrdenarPaquetesModal from '../../components/OrdenarPaquetesModal';
import {
  formatDatePickerInput,
  normalizeToArray,
  paquetesEstandar,
  esPastelIncluido,
  calcularDesglose,
  calcularTotalVenta,
  preciosParaGuardar
} from './calculos';
import { useCatalogoEventos } from './useCatalogoEventos';
import { esperarEscritura } from '../../utils/conexion';
import { avisar, confirmar } from '../../utils/avisos';

// Componente Modal de Edición de Reservación
const EditReservacionModal = ({ reservacion, eventosReservados, paquetesFirestore, onClose }) => {
  const { catalogoEventos, preciosEventos, precios: preciosVista, vendedores } = useCatalogoEventos();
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

  const [precioSaltadorManual, setPrecioSaltadorManual] = useState(
    initialPaquete === 'Otro (Elegir manualmente)' && reservacion.precioSaltadorManual !== undefined && reservacion.precioSaltadorManual !== null
      ? String(reservacion.precioSaltadorManual) : ''
  );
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
      avisar("Por favor ingresa un precio manual válido mayor o igual a 0.");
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
      avisar("El nombre del cliente no puede estar vacío.");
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
      const parts = fecha.trim().split('/');
      fechaDb = `${parts[2]}-${parts[1]}-${parts[0]}`;
    }

    // Validación Anti-Empalme para espacios designados (excepto Cafetería y Sin definir) en el mismo día
    if (fechaDb && espacio && espacio !== 'Sin definir' && espacio !== 'Cafeteria') {
      const espacioOcupado = eventosReservados.some(ev => ev.id !== reservacion.id && ev.fecha === fechaDb && ev.espacio === espacio);
      if (espacioOcupado) {
        avisar(`⚠️ ADVERTENCIA: El espacio "${espacio}" ya se encuentra ocupado/reservado para el día ${fecha} por otro evento. Por favor selecciona otro espacio o cambia la fecha.`);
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
        precioSaltadorManual: paquete === 'Otro (Elegir manualmente)' && precioSaltadorManual !== '' ? (parseFloat(precioSaltadorManual) || 0) : null,
        saltadoresExtra: parseInt(saltadoresExtra) || 0,
        precioSaltadorExtra: parseFloat(precioSaltadorExtra) || 0,
      };
      const reservacionActualizada = { ...reservacion, ...updateData };
      updateData.preciosCongelados = preciosParaGuardar(reservacionActualizada, reservacion, catalogoEventos, preciosEventos);
      updateData.costoTotal = calcularTotalVenta({ ...reservacionActualizada, preciosCongelados: updateData.preciosCongelados }, catalogoEventos, preciosEventos);
      await esperarEscritura(updateDoc(doc(db, 'reservaciones', reservacion.id), updateData));
      avisar("¡Reservación actualizada correctamente en la base de datos!");
      onClose();
    } catch (err) {
      console.error("Error updating document:", err);
      avisar("Error al intentar guardar los cambios.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    // Una reservación con abonos no se borra: su dinero ya está en los cortes de caja y quedaría
    // sin a quién pertenecer. Primero se eliminan los abonos (eso también los quita del corte).
    const abonosActuales = reservacion.abonos || [];
    if (abonosActuales.length > 0) {
      const suma = abonosActuales.reduce((acc, a) => acc + (parseFloat(a.monto) || 0), 0);
      avisar(`Esta reservación tiene ${abonosActuales.length} abono(s) por $${suma.toLocaleString('es-MX', { minimumFractionDigits: 2 })}.\n\nPara eliminarla, primero elimina sus abonos desde "Abonar".`);
      return;
    }
    if (await confirmar("¿Estás seguro de que deseas eliminar permanentemente esta reservación?")) {
      try {
        await deleteDoc(doc(db, 'reservaciones', reservacion.id));
        avisar("Reservación eliminada exitosamente.");
        onClose();
      } catch (err) {
        console.error("Error deleting document:", err);
        avisar("Error al eliminar la reservación.");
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

  // Costo mostrado: mismo cálculo que se guarda (calcularDesglose), con el precio congelado de la
  // reservación si sigue con el mismo paquete.
  const paqueteFinalModal = paquete === 'Otro (Elegir manualmente)' ? customPaquete.trim() : paquete;
  const borradorModal = {
    paquete: paqueteFinalModal, fecha: getFechaCalculoModal(), saltadores, saltadoresExtra, precioSaltadorExtra,
    precioBaseManual: (manualPrecioBase !== '' && manualPrecioBase !== null && manualPrecioBase !== undefined) ? manualPrecioBase : null,
    precioSaltadorManual: paquete === 'Otro (Elegir manualmente)' && precioSaltadorManual !== '' ? precioSaltadorManual : null,
    extras, decoracionTipo, decoracionMonto, pastel, tamañoPastel,
    adultosPaquete1, adultosPaquete21, adultosPaquete22, adultosPaquete3, adultosPaquete3Qty,
    preciosCongelados: reservacion.preciosCongelados,
  };
  const desgloseModal = calcularDesglose(borradorModal, catalogoEventos, preciosEventos);
  const infoPaqueteModal = { precio: desgloseModal.precioUnitario, tipoCobro: desgloseModal.tipoCobro, paqueteDb: desgloseModal.paqueteDb };
  // Costo base calculado sin el precio manual (para mostrarlo y como punto de partida al editarlo)
  const precioCalculadoModal = calcularDesglose({ ...borradorModal, precioBaseManual: null }, catalogoEventos, preciosEventos).base;
  const totalExtrasModal = desgloseModal.extras;
  const totalPastelModal = desgloseModal.pastel;
  const totalEventoModal = desgloseModal.total;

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
                  {vendedores.map((name) => (
                    <option key={name} value={name}>{name === 'Sin definir' ? 'Seleccionar vendedor' : name}</option>
                  ))}
                  {vendedor && !vendedores.includes(vendedor) && (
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
                const paqueteDb = catalogoEventos.find(p => p.nombre === paquete);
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
                    const pDb = catalogoEventos.find(p => p.nombre === paquete);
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
                    <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Paquete 1 Qty (${preciosVista.adultos.paquete1.toLocaleString('es-MX')})</label>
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
                    <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Paq 2.1 Hamburguesa (${preciosVista.adultos.paquete21.toLocaleString('es-MX')})</label>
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
                    <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Paq 2.2 Boneless (${preciosVista.adultos.paquete22.toLocaleString('es-MX')})</label>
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
                      <option value="100 Tacos">{`100 Tacos + 4 Refrescos (2L) - $${preciosVista.tacos['100 Tacos'].toLocaleString('es-MX')}`}</option>
                      <option value="200 Tacos">{`200 Tacos + 6 Refrescos (2L) - $${preciosVista.tacos['200 Tacos'].toLocaleString('es-MX')}`}</option>
                      <option value="300 Tacos">{`300 Tacos + 6 Refrescos (2L) - $${preciosVista.tacos['300 Tacos'].toLocaleString('es-MX')}`}</option>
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
                    avisar("Por favor escribe un concepto para el extra.");
                    return;
                  }
                  if (!nuevoExtraMonto || parseFloat(nuevoExtraMonto) <= 0) {
                    avisar("Por favor ingresa un monto válido mayor a 0.");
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

export default EditReservacionModal;
