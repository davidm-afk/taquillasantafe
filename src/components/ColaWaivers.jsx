// Columna de Taquilla con los clientes que firmaron la responsiva en el kiosco y aún no pagan.
// Tocar un cliente lo selecciona para la venta; al cobrar, desaparece de la columna.
// "Buscar cliente" encuentra a quien ya se registró otro día (no tiene que volver a firmar).
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { avisar, confirmar } from '../utils/avisos';

const hora = (ts) => (ts ? new Date(ts).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : '');

const ColaWaivers = ({ clientes = [], seleccionado, onSeleccionar, onBuscar, onPaseAnual, usuario }) => {
  const seleccionadoDeOtroDia = seleccionado && !clientes.some(c => c.id === seleccionado.id) ? seleccionado : null;
  const descartar = async (c) => {
    if (!await confirmar(`¿Quitar a ${c.adulto?.nombreCompleto} de la lista? (por ejemplo, si se fue sin pagar)`)) return;
    try {
      await updateDoc(doc(db, 'waivers', c.id), { estado: 'descartado', descartadoEn: Date.now(), descartadoPor: usuario || '' });
      if (seleccionado?.id === c.id) onSeleccionar(null);
    } catch (err) {
      console.error(err);
      avisar('No se pudo quitar de la lista.');
    }
  };

  return (
    <div className="neu-box" style={{ width: 260, margin: '20px 20px 20px 0', padding: 16, display: 'flex', flexDirection: 'column', height: 'calc(100vh - 40px)' }}>
      <h3 className="text-gradient-orange" style={{ margin: '0 0 4px 0', fontSize: '1.2rem' }}>Clientes registrados</h3>
      <p style={{ margin: '0 0 10px 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
        Firmaron la responsiva y esperan pagar. Toca uno para venderle.
      </p>
      <button type="button" className="neu-button" onClick={onBuscar}
        style={{ padding: '10px', marginBottom: 12, color: 'var(--accent-orange)', fontWeight: 'bold' }}>
        🔍 Buscar cliente
      </button>
      {onPaseAnual && (
        <button type="button" className="neu-button" onClick={onPaseAnual}
          style={{ padding: '10px', marginBottom: 12, color: 'var(--accent-blue)', fontWeight: 'bold' }}>
          🎫 Pase anual
        </button>
      )}
      {seleccionadoDeOtroDia && (
        <div className="neu-box" style={{ padding: '10px 12px', borderRadius: 12, marginBottom: 12, border: '2px solid var(--accent-orange)', boxShadow: 'var(--shadow-inset)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
            <strong style={{ fontSize: '0.95rem' }}>{seleccionadoDeOtroDia.adulto?.nombreCompleto}</strong>
            <span onClick={() => onSeleccionar(null)} title="Quitar selección" style={{ color: 'var(--accent-danger)', fontWeight: 'bold', cursor: 'pointer' }}>✕</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
            {seleccionadoDeOtroDia.menores?.length ? `+ ${seleccionadoDeOtroDia.menores.map(m => m.nombre).join(', ')}` : 'Sin menores'}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--accent-orange)', fontWeight: 'bold', marginTop: 4 }}>✔ Seleccionado (registrado otro día)</div>
        </div>
      )}
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {clientes.length === 0 && (
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: 30 }}>Nadie en espera</p>
        )}
        {clientes.map(c => {
          const activo = seleccionado?.id === c.id;
          const menores = c.menores?.length || 0;
          return (
            <div key={c.id} className="neu-box" onClick={() => onSeleccionar(activo ? null : c)}
              style={{ padding: '10px 12px', borderRadius: 12, cursor: 'pointer', border: activo ? '2px solid var(--accent-orange)' : '2px solid transparent', boxShadow: activo ? 'var(--shadow-inset)' : undefined }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                <strong style={{ fontSize: '0.95rem' }}>{c.adulto?.nombreCompleto}</strong>
                <span onClick={(e) => { e.stopPropagation(); descartar(c); }} title="Quitar de la lista" style={{ color: 'var(--accent-danger)', fontWeight: 'bold', cursor: 'pointer' }}>✕</span>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                {menores > 0 ? `+ ${menores} menor${menores > 1 ? 'es' : ''}: ${c.menores.map(m => m.nombre).join(', ')}` : 'Sin menores'}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Registrado {hora(c.timestamp)}</div>
              {activo && <div style={{ fontSize: '0.75rem', color: 'var(--accent-orange)', fontWeight: 'bold', marginTop: 4 }}>✔ Seleccionado para la venta</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ColaWaivers;
