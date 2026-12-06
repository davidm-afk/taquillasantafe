import { useState } from 'react';
import {
  calcularTotalVenta
} from './calculos';
import EventDetailModal from './EventDetailModal';
import DayEventsModal from './DayEventsModal';
import { useCatalogoEventos } from './useCatalogoEventos';

// Componente de Simulación de Google Calendar
const GoogleCalendarModal = ({ 
  eventosReservados, 
  calendarDate, 
  setCalendarDate, 
  onClose, 
  onEditEvent, 
  onAbonarEvent,
  onPrintEvent,
  onContratoEvent
}) => {
  const { catalogoEventos, preciosEventos } = useCatalogoEventos();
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
                    const sortedCellEvents = [...cellEvents].sort((a, b) => calcularTotalVenta(b, catalogoEventos, preciosEventos) - calcularTotalVenta(a, catalogoEventos, preciosEventos));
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
                              title={`${ev.cliente} - ${ev.paquete} ($${calcularTotalVenta(ev, catalogoEventos, preciosEventos).toLocaleString('es-MX', { minimumFractionDigits: 2 })})`}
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
          onContrato={onContratoEvent}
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

export default GoogleCalendarModal;
