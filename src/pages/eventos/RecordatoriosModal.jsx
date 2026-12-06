// Eventos › Recordatorios: las fiestas de mañana (u hoy) con su mensaje de WhatsApp listo (con
// emojis) y la ficha PDF de la reservación para mandarla al cliente.
import { useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { calcularTotalVenta, formatFecha, telefonoWhatsApp } from './calculos';
import { useCatalogoEventos } from './useCatalogoEventos';
import { llenarPlantilla, lineaSaldo, horaAmigable, nombreEspacio, dinero, VARIABLES } from '../../data/plantillas';
import { usePlantillas, guardarPlantilla } from '../../utils/plantillas';
import { compartirFichaPdf } from '../../utils/fichaEventoPdf';
import { fechaLocal, sumarDias } from '../../data/metricas';

const DIAS = [['manana', 'Mañana', 1], ['hoy', 'Hoy', 0], ['pasado', 'Pasado mañana', 2]];
const fechaDe = (ms) => (ms?.toDate ? ms.toDate() : (ms ? new Date(ms) : null));

const RecordatoriosModal = ({ eventosReservados = [], onClose }) => {
  const { catalogoEventos, preciosEventos } = useCatalogoEventos();
  const plantillas = usePlantillas();
  const [cual, setCual] = useState('manana');
  const [borrador, setBorrador] = useState(null);
  const [aviso, setAviso] = useState('');
  const [hoy] = useState(() => fechaLocal(Date.now()));

  const [, etiquetaDia, desfase] = DIAS.find(d => d[0] === cual);
  const fechaBuscada = sumarDias(hoy, desfase);
  const cuando = cual === 'hoy' ? 'hoy' : cual === 'manana' ? 'mañana' : `el ${formatFecha(fechaBuscada)}`;

  const lista = useMemo(() => eventosReservados
    .filter(ev => ev.fecha === fechaBuscada)
    .map(ev => {
      const total = calcularTotalVenta(ev, catalogoEventos, preciosEventos);
      const abonado = (ev.abonos || []).reduce((s, a) => s + (parseFloat(a.monto) || 0), 0);
      return { ev, total, abonado, saldo: Math.max(0, total - abonado) };
    })
    .sort((a, b) => String(a.ev.horaLlegada).localeCompare(String(b.ev.horaLlegada))),
  [eventosReservados, fechaBuscada, catalogoEventos, preciosEventos]);

  const mensaje = (x) => llenarPlantilla(plantillas.recordatorio, {
    cliente: x.ev.cliente || '',
    cuando,
    festejado: x.ev.festejado || 'tu festejado(a)',
    hora: horaAmigable(x.ev.horaLlegada),
    salon: nombreEspacio(x.ev.espacio),
    paquete: x.ev.paquete || '',
    lineaSaldo: lineaSaldo(x.saldo),
    saldo: dinero(x.saldo),
    fecha: formatFecha(x.ev.fecha),
  });

  const anotar = (x) => updateDoc(doc(db, 'reservaciones', x.ev.id), { recordatorioEvento: serverTimestamp() })
    .catch(err => console.error('No se pudo anotar el recordatorio:', err));

  const abrirChat = (x) => {
    const tel = telefonoWhatsApp(x.ev.telefono);
    if (!tel) { setAviso(`${x.ev.cliente} no tiene teléfono registrado.`); return false; }
    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(mensaje(x))}`, '_blank');
    return true;
  };

  const whatsapp = (x) => { if (abrirChat(x)) anotar(x); };

  const pdf = async (x) => {
    setAviso('');
    const r = await compartirFichaPdf(x.ev, { total: x.total, abonado: x.abonado }, mensaje(x));
    if (r === 'descargado') {
      setAviso('Se descargó la ficha PDF. En el chat que se abre, adjúntala con el clip 📎.');
      if (abrirChat(x)) anotar(x);
    } else if (r === 'compartido') {
      anotar(x);
    }
  };

  const guardar = async () => {
    try { await guardarPlantilla('recordatorio', borrador); setBorrador(null); } catch (err) { console.error(err); setAviso('No se pudo guardar el mensaje.'); }
  };

  return (
    <div className="modal-overlay" style={{ zIndex: 2000 }}>
      <div className="neu-box animate-fade-in" style={{ padding: 26, maxWidth: 860, width: '95%', maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <h2 className="text-gradient-blue" style={{ margin: 0 }}>📲 Recordatorios de fiestas</h2>
          <button type="button" className="neu-button" onClick={onClose} style={{ padding: '8px 14px' }}>Cerrar [X]</button>
        </div>
        <p style={{ margin: '6px 0 14px 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Manda a cada cliente su recordatorio y la ficha de su reservación. Queda anotado cuándo se envió.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {DIAS.map(([k, t]) => (
            <button key={k} type="button" className="neu-button" onClick={() => setCual(k)}
              style={{ padding: '8px 14px', fontWeight: cual === k ? 'bold' : 'normal', color: cual === k ? 'var(--accent-blue)' : undefined, border: cual === k ? '2px solid var(--accent-blue)' : '2px solid transparent' }}>{t}</button>
          ))}
          <button type="button" className="neu-button" onClick={() => setBorrador(borrador === null ? plantillas.recordatorio : null)} style={{ padding: '8px 14px', marginLeft: 'auto' }}>✏️ Editar mensaje</button>
        </div>

        {borrador !== null && (
          <div className="neu-box" style={{ padding: 12, marginBottom: 12 }}>
            <textarea className="neu-input" value={borrador} onChange={(e) => setBorrador(e.target.value)} rows={8} style={{ width: '100%', fontSize: '0.85rem' }} />
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '4px 0 8px 0' }}>Se reemplazan: {VARIABLES.recordatorio.join(' ')}. El mensaje es el mismo en todas las computadoras.</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="neu-button" onClick={guardar} style={{ padding: '6px 12px', color: 'var(--accent-blue)', fontWeight: 'bold' }}>Guardar mensaje</button>
              <button type="button" className="neu-button" onClick={() => setBorrador(null)} style={{ padding: '6px 12px' }}>Cancelar</button>
            </div>
          </div>
        )}

        {aviso && <p style={{ color: 'var(--accent-orange)', fontWeight: 'bold', margin: '0 0 10px 0' }}>{aviso}</p>}
        <div style={{ fontWeight: 'bold', marginBottom: 8 }}>{etiquetaDia} · {formatFecha(fechaBuscada)} · {lista.length} fiesta{lista.length === 1 ? '' : 's'}</div>
        {lista.length === 0 && <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>No hay fiestas ese día.</p>}
        {lista.map(x => {
          const recordado = fechaDe(x.ev.recordatorioEvento);
          return (
            <div key={x.ev.id} className="neu-box" style={{ padding: '12px 16px', marginBottom: 10, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 260 }}>
                <strong>{x.ev.cliente}</strong>{x.ev.festejado ? <span style={{ color: 'var(--text-muted)' }}> · fiesta de {x.ev.festejado}</span> : null}
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  ⏰ {horaAmigable(x.ev.horaLlegada)} · 🏠 {nombreEspacio(x.ev.espacio)} · 🎈 {x.ev.paquete} · 📞 {x.ev.telefono || 'sin teléfono'}
                </div>
                <div style={{ fontSize: '0.82rem', marginTop: 2 }}>
                  {x.saldo > 0 ? <span style={{ color: 'var(--accent-danger)', fontWeight: 'bold' }}>Debe {dinero(x.saldo)}</span> : <span style={{ color: 'var(--accent-success)', fontWeight: 'bold' }}>Liquidado</span>}
                  {recordado && <span style={{ color: 'var(--accent-blue)' }}> · Recordado el {recordado.toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })}</span>}
                </div>
              </div>
              <button type="button" className="neu-button" onClick={() => whatsapp(x)} disabled={!x.ev.telefono} style={{ padding: '8px 14px', color: 'var(--accent-success)', fontWeight: 'bold' }}>💬 WhatsApp</button>
              <button type="button" className="neu-button" onClick={() => pdf(x)} style={{ padding: '8px 14px', color: 'var(--accent-blue)', fontWeight: 'bold' }}>📄 Enviar ficha PDF</button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default RecordatoriosModal;
