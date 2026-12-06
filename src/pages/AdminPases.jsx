// Admin › Pases anuales: todos los pases registrados, su estado y sus visitas. Editar datos,
// cancelar o reactivar un pase y exportar a Excel.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, onSnapshot, query, where, getDocs } from 'firebase/firestore';
import { ArrowLeft, Download } from 'lucide-react';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { estadoPase, MENSAJE_ESTADO, diasParaVencer, validarPase } from '../data/pases';
import { normalizarTexto } from '../data/waiver';
import { fechaLocal } from '../data/metricas';
import { actualizarPase, visitasDePase } from '../utils/pases';
import { avisar, confirmar } from '../utils/avisos';

const fechaTexto = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');
const fechaHora = (ms) => (ms ? new Date(ms).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const csv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const COLOR = { vigente: 'var(--accent-success)', vencido: 'var(--accent-danger)', cancelado: 'var(--accent-danger)', 'por-iniciar': 'var(--accent-orange)' };
const FILTROS = [['todos', 'Todos'], ['vigente', 'Vigentes'], ['porVencer', 'Vencen en 30 días'], ['vencido', 'Vencidos'], ['cancelado', 'Cancelados']];
const celda = { padding: '8px 10px', borderBottom: '1px solid var(--bg-color)', textAlign: 'left' };

const DetallePase = ({ pase, hoy, quien, onClose }) => {
  const [form, setForm] = useState({ ...pase });
  const [visitas, setVisitas] = useState(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { visitasDePase(pase.folio).then(setVisitas).catch(() => setVisitas([])); }, [pase.folio]);

  const guardar = async () => {
    const { errores, datos } = validarPase(form, hoy);
    delete errores.aviso;
    if (Object.keys(errores).length) { setError(Object.values(errores)[0]); return; }
    setGuardando(true);
    try {
      const { folio, sucursal, ...cambios } = datos;
      await actualizarPase(folio, { ...cambios, sucursal }, quien);
      onClose();
    } catch (e) { console.error(e); setError('No se pudo guardar.'); setGuardando(false); }
  };
  const cambiarEstado = async () => {
    const cancelar = pase.estado !== 'cancelado';
    if (cancelar && !await confirmar(`¿Cancelar el pase de ${pase.titular}? Ya no podrá registrar visitas.`)) return;
    await actualizarPase(pase.folio, { estado: cancelar ? 'cancelado' : 'activo' }, quien).catch(e => { console.error(e); avisar('No se pudo cambiar.'); });
    onClose();
  };
  const campo = (k, t, tipo = 'text') => (
    <div>
      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--text-muted)', marginBottom: 3 }}>{t}</label>
      <input className="neu-input" type={tipo} value={form[k] || ''} onChange={(e) => setForm(f => ({ ...f, [k]: e.target.value }))} style={{ width: '100%' }} />
    </div>
  );

  return (
    <div className="modal-overlay" style={{ zIndex: 3000 }}>
      <div className="neu-box animate-fade-in" style={{ padding: 24, maxWidth: 680, width: '94%', maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, color: 'var(--accent-blue)' }}>{pase.titular}</h3>
          <button className="neu-button" onClick={onClose} style={{ padding: '6px 12px' }}>✕</button>
        </div>
        <p style={{ margin: '4px 0 12px 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          Folio {pase.folio} · registrado el {fechaHora(pase.creado)} por {pase.creadoPor || '—'} · {pase.waiverId ? 'responsiva ligada' : 'sin responsiva ligada'}
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {campo('titular', 'Titular')}{campo('responsable', 'Adulto responsable')}
          {campo('contratado', 'Contratado', 'date')}{campo('vigencia', 'Vigencia hasta', 'date')}
          {campo('nacimiento', 'Fecha de nacimiento', 'date')}{campo('celular', 'Celular', 'tel')}
          {campo('correo', 'Correo', 'email')}
        </div>
        {error && <p style={{ color: 'var(--accent-danger)' }}>{error}</p>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between', margin: '14px 0' }}>
          <button className="neu-button" onClick={cambiarEstado} style={{ padding: '10px 14px', color: pase.estado === 'cancelado' ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
            {pase.estado === 'cancelado' ? 'Reactivar pase' : 'Cancelar pase'}
          </button>
          <button className="neu-button" onClick={guardar} disabled={guardando} style={{ padding: '10px 18px', color: 'var(--accent-blue)', fontWeight: 'bold' }}>{guardando ? 'Guardando...' : 'Guardar cambios'}</button>
        </div>
        <h4 style={{ margin: '6px 0' }}>Visitas ({visitas ? visitas.length : '…'})</h4>
        {visitas && visitas.length === 0 && <p style={{ color: 'var(--text-muted)' }}>Aún no hay visitas.</p>}
        {visitas && visitas.length > 0 && (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead><tr style={{ color: 'var(--text-muted)' }}><th style={celda}>Fecha y hora</th><th style={celda}>Ticket</th><th style={celda}>Salida</th><th style={celda}>Cajero</th></tr></thead>
            <tbody>
              {visitas.map(v => (
                <tr key={v.id}>
                  <td style={celda}>{fechaHora(v.timestamp)}{v.autorizo ? ` (2.ª del día, autorizó ${v.autorizo})` : ''}</td>
                  <td style={celda}>{v.folioVenta}</td>
                  <td style={celda}>{v.exitTimestamp ? new Date(v.exitTimestamp).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : 'Sin límite'}</td>
                  <td style={celda}>{v.cajero}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

const AdminPases = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [hoy] = useState(() => fechaLocal(Date.now()));
  const [pases, setPases] = useState([]);
  const [filtro, setFiltro] = useState('todos');
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(null);
  const [visitasMes, setVisitasMes] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => onSnapshot(collection(db, 'pases'),
    (s) => setPases(s.docs.map(d => ({ id: d.id, ...d.data() }))),
    (err) => { console.error(err); setError('No se pudieron leer los pases.'); }), []);
  useEffect(() => {
    getDocs(query(collection(db, 'visitasPase'), where('fecha', '>=', `${hoy.slice(0, 7)}-01`)))
      .then(s => setVisitasMes(s.size)).catch(() => setVisitasMes(null));
  }, [hoy, pases]);

  const conEstado = useMemo(() => pases.map(p => ({ ...p, est: estadoPase(p, hoy), vence: diasParaVencer(p, hoy) })), [pases, hoy]);
  const visibles = useMemo(() => {
    const t = normalizarTexto(texto);
    return conEstado
      .filter(p => filtro === 'todos' || (filtro === 'porVencer' ? p.est === 'vigente' && p.vence !== null && p.vence <= 30 : p.est === filtro))
      .filter(p => !t || normalizarTexto(`${p.titular} ${p.responsable || ''} ${p.folio} ${p.celular || ''}`).includes(t))
      .sort((a, b) => a.titular.localeCompare(b.titular));
  }, [conEstado, filtro, texto]);
  const cuenta = (k) => conEstado.filter(p => p.est === k).length;

  const exportar = () => {
    const filas = [['Titular', 'Folio', 'Responsable', 'Celular', 'Correo', 'Contratado', 'Vigencia', 'Estado', 'Visitas', 'Última visita']];
    visibles.forEach(p => filas.push([p.titular, p.folio, p.responsable, p.celular, p.correo, fechaTexto(p.contratado), fechaTexto(p.vigencia), MENSAJE_ESTADO[p.est], p.visitas || 0, fechaHora(p.ultimaVisita)]));
    const url = URL.createObjectURL(new Blob(['﻿' + filas.map(f => f.map(csv).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `pases_anuales_${hoy}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ padding: '24px 32px', minHeight: '100vh', maxWidth: 1150, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <div>
          <button className="neu-button" onClick={() => navigate('/admin')} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <ArrowLeft size={16} /> Volver al Dashboard
          </button>
          <h1 className="text-gradient-blue" style={{ margin: 0, fontSize: '2rem' }}>Pases anuales</h1>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>Se registran en Taquilla la primera vez que el titular viene a saltar.</p>
        </div>
        <button className="neu-button" onClick={exportar} disabled={!visibles.length} style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-success)', fontWeight: 'bold' }}>
          <Download size={16} /> Exportar a Excel
        </button>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        {[['Pases registrados', pases.length], ['Vigentes', cuenta('vigente')], ['Vencen en 30 días', conEstado.filter(p => p.est === 'vigente' && p.vence !== null && p.vence <= 30).length],
          ['Vencidos', cuenta('vencido')], ['Visitas este mes', visitasMes ?? '…']].map(([t, v]) => (
          <div key={t} className="neu-box" style={{ padding: '12px 16px', flex: 1, minWidth: 140 }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{t}</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800 }}>{v}</div>
          </div>
        ))}
      </div>

      <div className="neu-box" style={{ padding: 14, marginBottom: 16, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {FILTROS.map(([k, t]) => (
          <button key={k} className="neu-button" onClick={() => setFiltro(k)}
            style={{ padding: '8px 12px', fontSize: '0.85rem', fontWeight: filtro === k ? 700 : 500, color: filtro === k ? 'var(--accent-blue)' : undefined, border: filtro === k ? '2px solid var(--accent-blue)' : '2px solid transparent' }}>{t}</button>
        ))}
        <input className="neu-input" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar por nombre, folio o celular" style={{ flex: 1, minWidth: 220 }} />
      </div>

      {error && <p style={{ color: 'var(--accent-danger)' }}>{error}</p>}
      <div className="neu-box" style={{ padding: 14, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
          <thead><tr style={{ color: 'var(--text-muted)' }}>
            <th style={celda}>Titular</th><th style={celda}>Folio</th><th style={celda}>Vigencia</th><th style={celda}>Estado</th>
            <th style={{ ...celda, textAlign: 'right' }}>Visitas</th><th style={celda}>Última visita</th><th style={celda} />
          </tr></thead>
          <tbody>
            {visibles.length === 0 && <tr><td colSpan={7} style={{ ...celda, textAlign: 'center', color: 'var(--text-muted)' }}>Sin pases</td></tr>}
            {visibles.map(p => (
              <tr key={p.id}>
                <td style={celda}><strong>{p.titular}</strong>{p.responsable && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Responsable: {p.responsable}</div>}</td>
                <td style={{ ...celda, fontFamily: 'monospace' }}>{p.folio}</td>
                <td style={celda}>{fechaTexto(p.vigencia)}{p.est === 'vigente' && p.vence <= 30 && <div style={{ fontSize: '0.75rem', color: 'var(--accent-orange)' }}>vence en {p.vence} día(s)</div>}</td>
                <td style={{ ...celda, color: COLOR[p.est], fontWeight: 'bold' }}>{MENSAJE_ESTADO[p.est]}</td>
                <td style={{ ...celda, textAlign: 'right' }}>{p.visitas || 0}</td>
                <td style={celda}>{fechaHora(p.ultimaVisita)}</td>
                <td style={celda}><button className="neu-button" onClick={() => setAbierto(p)} style={{ padding: '6px 12px' }}>Ver</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {abierto && <DetallePase pase={abierto} hoy={hoy} quien={user} onClose={() => setAbierto(null)} />}
    </div>
  );
};

export default AdminPases;
