import {
  formatFecha,
  getDiaSemanaLabel,
  getPrimerAbonoInfo,
  calcularDesglose
} from './calculos';
import { useCatalogoEventos } from './useCatalogoEventos';

// Componente Interno para Detalle de Evento Ficha Técnica
const EventDetailModal = ({ event, onClose, onEdit, onAbonar, onPrint, onContrato }) => {
  const { catalogoEventos, preciosEventos } = useCatalogoEventos();
  const desglose = calcularDesglose(event, catalogoEventos, preciosEventos);
  const totalEvento = desglose.total;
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
              {event.adultosPaquete1 > 0 && <div><strong>Paq. 1 Adultos:</strong> {event.adultosPaquete1} pzas (${desglose.adultos1.toLocaleString('es-MX')})</div>}
              {event.adultosPaquete21 > 0 && <div><strong>Paq. 2.1 Adultos (Hamburguesa):</strong> {event.adultosPaquete21} pzas (${desglose.adultos21.toLocaleString('es-MX')})</div>}
              {event.adultosPaquete22 > 0 && <div><strong>Paq. 2.2 Adultos (Boneless):</strong> {event.adultosPaquete22} pzas (${desglose.adultos22.toLocaleString('es-MX')})</div>}
              {event.adultosPaquete3 && event.adultosPaquete3 !== 'Sin definir' && (
                <div>
                  <strong>Paq. 3 Adultos ({event.adultosPaquete3}):</strong> {event.adultosPaquete3Qty || 1} paq. (${desglose.tacos.toLocaleString('es-MX')})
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
            onClick={() => onEdit(event)}
            className="neu-button"
            style={{ flex: 1, padding: '12px', color: 'var(--accent-blue)', fontWeight: 'bold', fontSize: '0.9rem', cursor: 'pointer' }}
          >
            ✏️ Editar Fiesta
          </button>
          <button
            type="button"
            onClick={() => onAbonar(event)}
            className="neu-button"
            style={{ flex: 1, padding: '12px', color: 'var(--accent-success)', fontWeight: 'bold', fontSize: '0.9rem', cursor: 'pointer' }}
          >
            💰 Abonar / Liquidar
          </button>
          <button
            type="button"
            onClick={() => onPrint(event)}
            className="neu-button"
            style={{ flex: 1, padding: '12px', color: 'var(--text-main)', fontWeight: 'bold', fontSize: '0.9rem', cursor: 'pointer' }}
          >
            📄 Generar PDF
          </button>
          {onContrato && (
            <button
              type="button"
              onClick={() => onContrato(event)}
              className="neu-button"
              style={{ flex: 1, padding: '12px', color: 'var(--accent-blue)', fontWeight: 'bold', fontSize: '0.9rem', cursor: 'pointer' }}
            >
              📜 Contrato
            </button>
          )}
        </div>

      </div>
    </div>
  );
};

export default EventDetailModal;
