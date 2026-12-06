import { useState, useMemo, useCallback } from 'react';
import {
  parseDateString,
  formatFecha,
  getDiaSemanaLabel,
  mesesNombres,
  getPrimerAbonoInfo,
  getPrimerAbonoDateObj,
  calcularTotalVenta,
  getTipoEventoFamilia,
  getTipoIcon
} from './calculos';
import EventDetailModal from './EventDetailModal';
import { useCatalogoEventos } from './useCatalogoEventos';

// Componente Modal de Búsqueda y Gestión de Eventos por Tipo de Paquete
const TipoEventsModal = ({
  eventosReservados = [],
  paquetesFirestore = [],
  onClose,
  onEditEvent,
  onAbonarEvent,
  onPrintEvent,
  onContratoEvent
}) => {
  const { catalogoEventos, preciosEventos } = useCatalogoEventos();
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
      const venta = calcularTotalVenta(ev, catalogoEventos, preciosEventos);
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

      const totalEvento = calcularTotalVenta(ev, catalogoEventos, preciosEventos);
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
                    const totalEvento = calcularTotalVenta(ev, catalogoEventos, preciosEventos);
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
            onContrato={onContratoEvent}
          />
        )}
      </div>
    </div>
  );
};

export default TipoEventsModal;
