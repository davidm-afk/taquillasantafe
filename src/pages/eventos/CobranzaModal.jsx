import { useMemo, useState } from 'react';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { calcularTotalVenta, formatFecha, getDiaSemanaLabel, parseDateString, telefonoWhatsApp } from './calculos';
import { useCatalogoEventos } from './useCatalogoEventos';
import { PLANTILLAS_DEFECTO, llenarPlantilla } from '../../data/plantillas';
import { usePlantillas, guardarPlantilla as guardarPlantillaCompartida } from '../../utils/plantillas';
import { avisar } from '../../utils/avisos';

const PLANTILLA_DEFECTO = PLANTILLAS_DEFECTO.cobranza;

const dinero = (n) => `$${(Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}`;

const RANGOS = [
  { id: '7', etiqueta: 'Próximos 7 días' },
  { id: '15', etiqueta: 'Próximos 15 días' },
  { id: '30', etiqueta: 'Próximos 30 días' },
  { id: 'futuros', etiqueta: 'Todos los próximos' },
  { id: 'vencidos', etiqueta: 'Ya pasaron y deben' },
];

// Eventos con saldo pendiente y botón para mandar el recordatorio por WhatsApp.
const CobranzaModal = ({ eventosReservados = [], onClose, onAbonar }) => {
  const { catalogoEventos, preciosEventos } = useCatalogoEventos();
  const [rango, setRango] = useState('15');
  // Plantilla compartida por todas las computadoras (antes se guardaba solo en esta).
  const plantillas = usePlantillas();
  const [borrador, setBorrador] = useState(null);
  const editandoPlantilla = borrador !== null;
  const plantilla = editandoPlantilla ? borrador : plantillas.cobranza;
  const setPlantilla = setBorrador;
  const setEditandoPlantilla = (v) => setBorrador(v ? plantillas.cobranza : null);

  // Momento en que se abrió la lista (para "hoy" y "recordado hace X días").
  const [ahora] = useState(() => Date.now());
  const hoy = new Date(ahora);
  hoy.setHours(0, 0, 0, 0);
  const hoyMs = hoy.getTime();

  const lista = useMemo(() => {
    const limite = ['7', '15', '30'].includes(rango) ? hoyMs + parseInt(rango, 10) * 86400000 : null;
    return eventosReservados
      .map(ev => {
        const total = calcularTotalVenta(ev, catalogoEventos, preciosEventos);
        const abonado = (ev.abonos || []).reduce((acc, a) => acc + (parseFloat(a.monto) || 0), 0);
        const fechaObj = parseDateString(ev.fecha);
        return { ev, total, abonado, saldo: Math.max(0, total - abonado), fechaMs: fechaObj ? fechaObj.getTime() : null };
      })
      .filter(x => x.saldo > 0 && x.fechaMs !== null)
      .filter(x => {
        if (rango === 'vencidos') return x.fechaMs < hoyMs;
        if (x.fechaMs < hoyMs) return false;
        return limite === null || x.fechaMs <= limite;
      })
      .sort((a, b) => (rango === 'vencidos' ? b.fechaMs - a.fechaMs : a.fechaMs - b.fechaMs));
  }, [eventosReservados, catalogoEventos, preciosEventos, rango, hoyMs]);

  const saldoTotal = lista.reduce((acc, x) => acc + x.saldo, 0);

  const mensajePara = (x) => llenarPlantilla(plantillas.cobranza, {
    cliente: x.ev.cliente || '',
    dia: getDiaSemanaLabel(x.ev.fecha).toLowerCase(),
    fecha: formatFecha(x.ev.fecha),
    paquete: x.ev.paquete || '',
    saldo: dinero(x.saldo),
    total: dinero(x.total),
  });

  const enviar = async (x) => {
    const tel = telefonoWhatsApp(x.ev.telefono);
    if (!tel) return;
    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(mensajePara(x))}`, '_blank');
    try {
      await updateDoc(doc(db, 'reservaciones', x.ev.id), { ultimoRecordatorio: serverTimestamp() });
    } catch (err) {
      console.error('No se pudo anotar el recordatorio:', err);
    }
  };

  const guardarPlantilla = async () => {
    try {
      await guardarPlantillaCompartida('cobranza', plantilla);
      setBorrador(null);
    } catch (err) {
      console.error(err);
      avisar('No se pudo guardar el mensaje.');
    }
  };

  const haceCuanto = (ts) => {
    if (!ts) return null;
    const ms = typeof ts.toMillis === 'function' ? ts.toMillis() : Number(ts);
    const dias = Math.max(0, Math.floor((ahora - ms) / 86400000));
    return dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`;
  };

  return (
    <div className="modal-overlay" style={{ display: 'flex', position: 'fixed', zIndex: 1000, left: 0, top: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: '20px' }}>
      <div className="neu-box animate-fade-in" style={{ padding: '25px', width: '100%', maxWidth: '980px', maxHeight: '92vh', overflowY: 'auto', background: 'var(--bg-color)', borderRadius: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', gap: '10px', flexWrap: 'wrap' }}>
          <div>
            <h2 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.6rem' }}>💬 Cobranza de eventos</h2>
            <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              Eventos con saldo pendiente. "WhatsApp" abre el chat del cliente con el recordatorio listo para enviar.
            </p>
          </div>
          <button type="button" className="neu-button" onClick={onClose} style={{ padding: '8px 15px', fontWeight: 'bold' }}>Cerrar [X]</button>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '15px' }}>
          {RANGOS.map(r => (
            <button key={r.id} type="button" className={rango === r.id ? 'neu-button' : 'neu-box'} onClick={() => setRango(r.id)}
              style={{ padding: '8px 14px', borderRadius: '20px', fontWeight: 'bold', fontSize: '0.85rem', cursor: 'pointer', color: rango === r.id ? 'var(--accent-blue)' : 'var(--text-main)', border: rango === r.id ? '1px solid var(--accent-blue)' : '1px solid transparent' }}>
              {r.etiqueta}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '15px', marginBottom: '15px', flexWrap: 'wrap' }}>
          <div className="neu-box" style={{ padding: '12px 18px', boxShadow: 'var(--shadow-inset)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>EVENTOS CON SALDO</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 'bold' }}>{lista.length}</div>
          </div>
          <div className="neu-box" style={{ padding: '12px 18px', boxShadow: 'var(--shadow-inset)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>SALDO POR COBRAR</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--accent-danger)' }}>{dinero(saldoTotal)}</div>
          </div>
          <div style={{ flex: 1, minWidth: '260px' }}>
            {editandoPlantilla ? (
              <div>
                <textarea className="neu-input" value={plantilla} onChange={e => setPlantilla(e.target.value)} rows={7} style={{ width: '100%', fontSize: '0.85rem' }} />
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Se reemplazan: {'{cliente} {dia} {fecha} {paquete} {saldo} {total}'}. El mensaje es el mismo en todas las computadoras.</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '4px 0' }}>Puedes usar: {'{cliente} {dia} {fecha} {paquete} {saldo} {total}'}</div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="button" className="neu-button" onClick={guardarPlantilla} style={{ padding: '6px 12px', color: 'var(--accent-blue)', fontWeight: 'bold' }}>Guardar mensaje</button>
                  <button type="button" className="neu-button" onClick={() => setPlantilla(PLANTILLA_DEFECTO)} style={{ padding: '6px 12px' }}>Restaurar original</button>
                </div>
              </div>
            ) : (
              <button type="button" className="neu-button" onClick={() => setEditandoPlantilla(true)} style={{ padding: '10px 14px', fontSize: '0.85rem' }}>✏️ Editar mensaje del recordatorio</button>
            )}
          </div>
        </div>

        {lista.length === 0 ? (
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '30px' }}>No hay eventos con saldo pendiente en este rango.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {lista.map(x => {
              const tel = telefonoWhatsApp(x.ev.telefono);
              const recordado = haceCuanto(x.ev.ultimoRecordatorio);
              return (
                <div key={x.ev.id} className="neu-box" style={{ padding: '12px 16px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ minWidth: '120px' }}>
                    <div style={{ fontWeight: 'bold' }}>{formatFecha(x.ev.fecha)}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{getDiaSemanaLabel(x.ev.fecha)}</div>
                  </div>
                  <div style={{ flex: 1, minWidth: '200px' }}>
                    <div style={{ fontWeight: 'bold' }}>{x.ev.cliente}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {x.ev.paquete} · Vendedor: {x.ev.vendedor || 'Sin definir'} · 📞 {x.ev.telefono || 'Sin teléfono'}
                      {recordado && <span style={{ color: 'var(--accent-blue)' }}> · Recordado {recordado}</span>}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', minWidth: '150px' }}>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Total {dinero(x.total)} · Abonado {dinero(x.abonado)}</div>
                    <div style={{ fontWeight: 'bold', color: 'var(--accent-danger)' }}>Debe {dinero(x.saldo)}</div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" className="neu-button" disabled={!tel} onClick={() => enviar(x)}
                      title={tel ? 'Abrir WhatsApp con el recordatorio' : 'La reservación no tiene un teléfono válido'}
                      style={{ padding: '8px 12px', fontWeight: 'bold', color: tel ? 'var(--accent-success)' : 'var(--text-muted)', cursor: tel ? 'pointer' : 'not-allowed' }}>
                      💬 WhatsApp
                    </button>
                    {onAbonar && (
                      <button type="button" className="neu-button" onClick={() => onAbonar(x.ev)} style={{ padding: '8px 12px', fontWeight: 'bold', color: 'var(--accent-blue)' }}>
                        💰 Abonar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default CobranzaModal;
