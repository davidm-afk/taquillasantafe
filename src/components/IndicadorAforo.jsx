// Aforo en tiempo real: personas dentro del parque contra el máximo (250). Solo informa con
// colores (verde, amarillo desde el 90%, rojo al llegar al máximo); no bloquea ventas.
import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../config/firebase';
import { calcularAforo } from '../data/aforo';
import { fechaLocal } from '../data/metricas';

const COLORES = {
  verde: { fondo: 'rgba(16,185,129,0.15)', texto: 'var(--accent-success)', etiqueta: 'Normal' },
  amarillo: { fondo: 'rgba(245,158,11,0.18)', texto: '#b45309', etiqueta: 'Casi lleno' },
  rojo: { fondo: 'rgba(239,68,68,0.15)', texto: 'var(--accent-danger)', etiqueta: 'Lleno' },
};

const inicioDelDia = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

const useAforo = () => {
  const [ahora, setAhora] = useState(() => Date.now());
  const [ventas, setVentas] = useState([]);
  const [fiestas, setFiestas] = useState([]);
  const dia = fechaLocal(ahora);

  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const desde = inicioDelDia(Date.now());
    const dejarVentas = onSnapshot(query(collection(db, 'ventas'), where('timestamp', '>=', desde)),
      (s) => setVentas(s.docs.map(d => d.data()).filter(v => v.area === 'Taquilla')),
      (err) => console.error('Aforo (ventas):', err));
    const dejarFiestas = onSnapshot(query(collection(db, 'reservaciones'), where('fecha', '==', dia)),
      (s) => setFiestas(s.docs.map(d => d.data())),
      (err) => console.error('Aforo (fiestas):', err));
    return () => { dejarVentas(); dejarFiestas(); };
  }, [dia]);

  return useMemo(() => calcularAforo(ventas, fiestas, ahora), [ventas, fiestas, ahora]);
};

// Píldora compacta (Taquilla).
export const AforoPildora = () => {
  const a = useAforo();
  const c = COLORES[a.nivel];
  return (
    <div title={`Saltadores: ${a.saltadores} · No saltadores: ${a.noSaltadores} · En fiestas: ${a.enFiestas}`}
      style={{ height: 50, padding: '0 16px', borderRadius: 14, background: c.fondo, color: c.texto, display: 'flex', alignItems: 'center', gap: 8, fontWeight: 'bold', whiteSpace: 'nowrap' }}>
      <span style={{ fontSize: '1.2rem' }}>👥</span>
      <span>Aforo {a.total} / {a.maximo}</span>
    </div>
  );
};

// Tarjeta con desglose (Admin).
export const AforoTarjeta = () => {
  const a = useAforo();
  const c = COLORES[a.nivel];
  return (
    <div className="neu-box" style={{ padding: 20, display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap', marginBottom: 20 }}>
      <div>
        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>👥 AFORO EN ESTE MOMENTO</div>
        <div style={{ fontSize: '2.2rem', fontWeight: 800, color: c.texto }}>{a.total} <span style={{ fontSize: '1.1rem', color: 'var(--text-muted)' }}>/ {a.maximo}</span></div>
      </div>
      <div style={{ flex: 1, minWidth: 220 }}>
        <div style={{ height: 14, borderRadius: 7, background: 'var(--bg-color)', boxShadow: 'var(--shadow-inset)', overflow: 'hidden' }}>
          <div style={{ width: `${Math.min(100, a.porcentaje * 100)}%`, height: '100%', background: c.texto, borderRadius: 7 }} />
        </div>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 8, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          <span>Saltadores: <strong style={{ color: 'var(--text-main)' }}>{a.saltadores}</strong></span>
          <span>No saltadores: <strong style={{ color: 'var(--text-main)' }}>{a.noSaltadores}</strong></span>
          <span>En fiestas: <strong style={{ color: 'var(--text-main)' }}>{a.enFiestas}</strong>{a.fiestasEnCurso ? ` (${a.fiestasEnCurso} fiesta${a.fiestasEnCurso > 1 ? 's' : ''})` : ''}</span>
          <span>Salen en 30 min: <strong style={{ color: 'var(--text-main)' }}>{a.salenPronto}</strong></span>
        </div>
      </div>
      <div style={{ padding: '6px 12px', borderRadius: 12, background: c.fondo, color: c.texto, fontWeight: 'bold' }}>{c.etiqueta}</div>
    </div>
  );
};
