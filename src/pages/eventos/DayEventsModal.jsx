import {
  getPrimerAbonoInfo,
  calcularTotalVenta
} from './calculos';
import { useCatalogoEventos } from './useCatalogoEventos';

// Componente para desplegar la lista de eventos de un día
const DayEventsModal = ({ dateLabel, events, onClose, onSelectEvent, getBadgeStyles }) => {
  const { catalogoEventos, preciosEventos } = useCatalogoEventos();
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
            const totalEvento = calcularTotalVenta(ev, catalogoEventos, preciosEventos);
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

export default DayEventsModal;
