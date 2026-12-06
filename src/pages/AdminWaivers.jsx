// Admin › Waiver: concentrado de registros de la responsiva (como la hoja de Excel que se
// llevaba a mano). Una fila por menor; los datos del responsable abarcan todas sus filas.
// En verde: quien cumple años en el mes actual.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, doc, getDoc, onSnapshot, query, where, updateDoc, arrayUnion } from 'firebase/firestore';
import { llenarPlantilla, diaYMes, VARIABLES } from '../data/plantillas';
import { usePlantillas, guardarPlantilla } from '../utils/plantillas';
import { telefonoWhatsApp } from '../data/compras';
import { ArrowLeft, Download } from 'lucide-react';
import { db } from '../config/firebase';
import { diaLocal, cumpleEnMes, edadDesdeISO, fechaCorta, normalizarTexto } from '../data/waiver';
import { avisar } from '../utils/avisos';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const fechaHora = (ts) => (ts ? new Date(ts).toLocaleString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '');

// Estilo de hoja de cálculo (siempre claro, también en modo oscuro).
const VERDE = { background: '#c6efce', color: '#006100' };
const th = { background: '#808080', color: '#fff', fontWeight: 'normal', padding: '6px 8px', border: '1px solid #bfbfbf', textTransform: 'uppercase', fontSize: '0.8rem', whiteSpace: 'nowrap' };
const td = { padding: '4px 8px', border: '1px solid #d9d9d9', fontSize: '0.85rem', verticalAlign: 'middle', color: '#000', background: '#fff' };

const FirmaModal = ({ waiver, onClose }) => {
  const [firma, setFirma] = useState(waiver.firmaPng || null);
  const [cargando, setCargando] = useState(!waiver.firmaPng);
  useEffect(() => {
    if (waiver.firmaPng) return undefined;
    let vigente = true;
    getDoc(doc(db, 'waiverFirmas', waiver.id))
      .then(s => { if (vigente) setFirma(s.exists() ? s.data().firmaPng : null); })
      .catch(err => console.error(err))
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [waiver]);

  return (
    <div className="modal-overlay" style={{ zIndex: 3000 }} onClick={onClose}>
      <div className="neu-box animate-fade-in" style={{ padding: 24, maxWidth: 560, width: '92%' }} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ marginTop: 0 }}>{waiver.adulto?.nombreCompleto}</h3>
        <p style={{ margin: '0 0 6px 0', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
          Firmó el {fechaHora(waiver.timestamp)} · {waiver.responsivaVersion || 'Responsiva'} · Kiosco: {waiver.kiosco || '—'}
        </p>
        <p style={{ margin: '0 0 12px 0', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
          Visitas pagadas: {waiver.visitas || 0}{waiver.ultimaVisita ? ` · Última: ${fechaHora(waiver.ultimaVisita)}` : ''}
        </p>
        <div style={{ background: '#fff', borderRadius: 8, padding: 8, minHeight: 120, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {cargando ? <span style={{ color: '#555' }}>Cargando firma...</span>
            : firma ? <img src={firma} alt="Firma" style={{ maxWidth: '100%', maxHeight: 220 }} />
              : <span style={{ color: '#555' }}>Sin firma guardada</span>}
        </div>
        <button type="button" className="neu-button" onClick={onClose} style={{ width: '100%', padding: 12, marginTop: 14 }}>Cerrar</button>
      </div>
    </div>
  );
};

const csv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

const ahoraMs = () => Date.now();

const AdminWaivers = () => {
  const navigate = useNavigate();
  const hoy = diaLocal();
  const mesActual = new Date().getMonth() + 1;
  const [desde, setDesde] = useState(hoy);
  const [hasta, setHasta] = useState(hoy);
  const [soloCumple, setSoloCumple] = useState(false);
  const [filtro, setFiltro] = useState('');
  const [waivers, setWaivers] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [verFirma, setVerFirma] = useState(null);
  // Cumpleañeros: WhatsApp al adulto con la plantilla compartida y marca de "contactado".
  const plantillas = usePlantillas();
  const [anio] = useState(() => new Date().getFullYear());
  const [sinContactar, setSinContactar] = useState(false);
  const [borradorCumple, setBorradorCumple] = useState(null);
  const contacto = (w, m) => (w.cumpleContactos || []).find(c => c.nombre === m.nombreCompleto && c.anio === anio);
  const escribirCumple = async (w, m) => {
    const tel = telefonoWhatsApp(w.adulto?.celular);
    if (!tel) { avisar('Este registro no tiene celular.'); return; }
    const texto = llenarPlantilla(plantillas.cumpleanos, {
      adulto: w.adulto?.nombre || w.adulto?.nombreCompleto || '',
      nino: m.nombre || m.nombreCompleto,
      dia: diaYMes(m.nacimiento),
      edad: String((edadDesdeISO(m.nacimiento) ?? 0) + 1),
    });
    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(texto)}`, '_blank');
    try {
      await updateDoc(doc(db, 'waivers', w.id), { cumpleContactos: arrayUnion({ nombre: m.nombreCompleto, anio, fecha: ahoraMs() }) });
    } catch (err) { console.error('No se pudo marcar como contactado:', err); }
  };

  useEffect(() => {
    const q = soloCumple
      ? query(collection(db, 'waivers'), where('mesesCumple', 'array-contains', mesActual))
      : query(collection(db, 'waivers'), where('fecha', '>=', desde <= hasta ? desde : hasta), where('fecha', '<=', desde <= hasta ? hasta : desde));
    return onSnapshot(q, (snap) => {
      setWaivers(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0)));
      setCargando(false);
      setError('');
    }, (err) => {
      console.error('Error al leer waivers:', err);
      setError('No se pudieron leer los registros.');
      setCargando(false);
    });
  }, [desde, hasta, soloCumple, mesActual]);

  const visibles = useMemo(() => {
    const t = normalizarTexto(filtro);
    const base = soloCumple && sinContactar
      ? waivers.filter(w => (w.menores || []).some(m => cumpleEnMes(m.nacimiento, mesActual) && !(w.cumpleContactos || []).some(c => c.nombre === m.nombreCompleto && c.anio === anio)))
      : waivers;
    if (!t) return base;
    return base.filter(w => normalizarTexto([
      w.adulto?.nombreCompleto, w.adulto?.correo, w.adulto?.celular, ...(w.menores || []).map(m => m.nombreCompleto),
    ].join(' ')).includes(t));
  }, [waivers, filtro, soloCumple, sinContactar, mesActual, anio]);

  const totalMenores = visibles.reduce((s, w) => s + (w.menores?.length || 0), 0);
  const cumpleaneros = visibles.reduce((s, w) => s
    + (cumpleEnMes(w.adulto?.nacimiento, mesActual) ? 1 : 0)
    + (w.menores || []).filter(m => cumpleEnMes(m.nacimiento, mesActual)).length, 0);

  const exportar = () => {
    const encabezado = ['Responsable', 'Fecha nacimiento', 'Edad', 'Género', 'Correo', 'Teléfono', 'C.P.', 'Fecha registro', 'Menor', 'Fecha nacimiento menor', 'Edad menor', 'Visitas'];
    const filas = [encabezado];
    visibles.forEach(w => {
      const a = w.adulto || {};
      const base = [a.nombreCompleto, fechaCorta(a.nacimiento), edadDesdeISO(a.nacimiento), a.genero, a.correo, a.celular, a.cp, fechaHora(w.timestamp)];
      const menores = w.menores?.length ? w.menores : [null];
      menores.forEach(m => filas.push([...base, m?.nombreCompleto || '', m ? fechaCorta(m.nacimiento) : '', m ? edadDesdeISO(m.nacimiento) : '', w.visitas || 0]));
    });
    const contenido = '﻿' + filas.map(f => f.map(csv).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = soloCumple ? `waivers_cumpleanos_${MESES[mesActual - 1]}.csv` : `waivers_${desde}_a_${hasta}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ padding: '24px 32px', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <button className="neu-button" onClick={() => navigate('/admin')} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <ArrowLeft size={16} /> Volver al Dashboard
          </button>
          <h1 className="text-gradient-blue" style={{ margin: 0, fontSize: '2rem' }}>Registros Waiver</h1>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
            Responsivas firmadas en el kiosco. <span style={{ ...VERDE, padding: '0 6px', borderRadius: 4 }}>En verde</span>: cumple años en {MESES[mesActual - 1]}.
          </p>
        </div>
        <button className="neu-button" onClick={exportar} disabled={!visibles.length} style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-success)', fontWeight: 'bold' }}>
          <Download size={16} /> Exportar a Excel
        </button>
      </div>

      <div className="neu-box" style={{ padding: 16, marginBottom: 16, display: 'flex', gap: 14, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <label style={{ fontSize: '0.8rem', fontWeight: 'bold', opacity: soloCumple ? 0.4 : 1 }}>
          Desde
          <input type="date" className="neu-input" value={desde} max={hoy} onChange={(e) => setDesde(e.target.value)} disabled={soloCumple} style={{ display: 'block', marginTop: 4 }} />
        </label>
        <label style={{ fontSize: '0.8rem', fontWeight: 'bold', opacity: soloCumple ? 0.4 : 1 }}>
          Hasta
          <input type="date" className="neu-input" value={hasta} max={hoy} onChange={(e) => setHasta(e.target.value)} disabled={soloCumple} style={{ display: 'block', marginTop: 4 }} />
        </label>
        <button type="button" className="neu-button" onClick={() => setSoloCumple(v => !v)}
          style={{ padding: '10px 14px', fontWeight: 'bold', ...(soloCumple ? { ...VERDE, boxShadow: 'var(--shadow-inset)' } : {}) }}>
          🎂 Cumpleaños de {MESES[mesActual - 1]} {soloCumple ? '✓' : ''}
        </button>
        {soloCumple && (
          <>
            <button type="button" className="neu-button" onClick={() => setSinContactar(v => !v)}
              style={{ padding: '10px 14px', fontWeight: sinContactar ? 'bold' : 'normal', color: sinContactar ? 'var(--accent-blue)' : undefined }}>
              {sinContactar ? '✓ ' : ''}Sin contactar
            </button>
            <button type="button" className="neu-button" onClick={() => setBorradorCumple(borradorCumple === null ? plantillas.cumpleanos : null)} style={{ padding: '10px 14px' }}>✏️ Mensaje</button>
          </>
        )}
        <label style={{ fontSize: '0.8rem', fontWeight: 'bold', flex: 1, minWidth: 220 }}>
          Buscar en la tabla
          <input className="neu-input" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Nombre, correo o teléfono" style={{ display: 'block', marginTop: 4, width: '100%' }} />
        </label>
        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
          <strong style={{ color: 'var(--text-main)' }}>{visibles.length}</strong> registros ·{' '}
          <strong style={{ color: 'var(--text-main)' }}>{visibles.length + totalMenores}</strong> personas ·{' '}
          <strong style={{ color: '#006100' }}>{cumpleaneros}</strong> cumpleañeros
        </div>
      </div>

      {borradorCumple !== null && (
        <div className="neu-box" style={{ padding: 14, marginBottom: 16 }}>
          <textarea className="neu-input" value={borradorCumple} onChange={(e) => setBorradorCumple(e.target.value)} rows={6} style={{ width: '100%' }} />
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '4px 0 8px 0' }}>Se reemplazan: {VARIABLES.cumpleanos.join(' ')} ({'{edad}'} = los años que va a cumplir).</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="neu-button" onClick={async () => { try { await guardarPlantilla('cumpleanos', borradorCumple); setBorradorCumple(null); } catch (err) { console.error(err); avisar('No se pudo guardar el mensaje.'); } }} style={{ padding: '6px 12px', color: 'var(--accent-blue)', fontWeight: 'bold' }}>Guardar mensaje</button>
            <button type="button" className="neu-button" onClick={() => setBorradorCumple(null)} style={{ padding: '6px 12px' }}>Cancelar</button>
          </div>
        </div>
      )}

      {error && <p style={{ color: 'var(--accent-danger)' }}>{error}</p>}

      <div style={{ overflowX: 'auto', background: '#fff', borderRadius: 8, border: '1px solid #bfbfbf' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 1250 }}>
          <thead>
            <tr>
              <th colSpan={12} style={{ ...td, textAlign: 'left', fontSize: '1.1rem', fontWeight: 'normal', borderBottom: '2px solid #217346' }}>
                CONCENTRADO DE REGISTROS WAIVER
                <span style={{ fontSize: '0.8rem', color: '#555', marginLeft: 12 }}>
                  {soloCumple ? `Cumpleaños de ${MESES[mesActual - 1]}` : desde === hasta ? fechaCorta(desde) : `${fechaCorta(desde)} al ${fechaCorta(hasta)}`}
                </span>
              </th>
            </tr>
            <tr>
              <th colSpan={8} style={{ ...th, background: '#7f7f7f' }}>👤 Responsable</th>
              <th colSpan={4} style={{ ...th, background: '#7f7f7f' }}>Menores</th>
            </tr>
            <tr>
              {['Responsable', 'Fecha nacimiento', 'Edad', 'Género', 'Correo', 'Teléfono', 'C.P.', 'Fecha registro', 'Menor', 'Fecha nacimiento', 'Edad', 'Firma'].map((h, i) => (
                <th key={i} style={th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cargando && <tr><td colSpan={12} style={{ ...td, textAlign: 'center', padding: 20 }}>Cargando...</td></tr>}
            {!cargando && visibles.length === 0 && (
              <tr><td colSpan={12} style={{ ...td, textAlign: 'center', padding: 20, color: '#555' }}>Sin registros en estas fechas</td></tr>
            )}
            {visibles.flatMap(w => {
              const a = w.adulto || {};
              const menores = w.menores?.length ? w.menores : [null];
              const span = menores.length;
              const adultoCumple = cumpleEnMes(a.nacimiento, mesActual);
              return menores.map((m, i) => {
                const menorCumple = m && cumpleEnMes(m.nacimiento, mesActual);
                return (
                  <tr key={`${w.id}-${i}`}>
                    {i === 0 && (
                      <>
                        <td rowSpan={span} style={{ ...td, ...(adultoCumple ? VERDE : {}), textTransform: 'uppercase' }}>{a.nombreCompleto}</td>
                        <td rowSpan={span} style={{ ...td, ...(adultoCumple ? VERDE : {}) }}>{fechaCorta(a.nacimiento)}</td>
                        <td rowSpan={span} style={td}>{edadDesdeISO(a.nacimiento) ?? ''}</td>
                        <td rowSpan={span} style={td}>{a.genero || '—'}</td>
                        <td rowSpan={span} style={td}>{a.correo}</td>
                        <td rowSpan={span} style={td}>{a.celular}</td>
                        <td rowSpan={span} style={td}>{a.cp}</td>
                        <td rowSpan={span} style={{ ...td, whiteSpace: 'nowrap' }}>{fechaHora(w.timestamp)}</td>
                      </>
                    )}
                    <td style={{ ...td, ...(menorCumple ? VERDE : {}), textTransform: 'uppercase' }}>
                      {m?.nombreCompleto || ''}
                      {soloCumple && menorCumple && (
                        <div style={{ textTransform: 'none', marginTop: 4 }}>
                          <button type="button" onClick={() => escribirCumple(w, m)} title="Abrir WhatsApp con el adulto responsable"
                            style={{ border: '1px solid #1f8a4c', background: '#fff', color: '#1f8a4c', borderRadius: 6, padding: '2px 8px', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600 }}>
                            💬 WhatsApp
                          </button>
                          {contacto(w, m) && <span style={{ fontSize: '0.72rem', color: '#555', marginLeft: 6 }}>Contactado el {new Date(contacto(w, m).fecha).toLocaleDateString('es-MX')}</span>}
                        </div>
                      )}
                    </td>
                    <td style={{ ...td, ...(menorCumple ? VERDE : {}) }}>{m ? fechaCorta(m.nacimiento) : ''}</td>
                    <td style={td}>{m ? edadDesdeISO(m.nacimiento) : ''}</td>
                    {i === 0 && (
                      <td rowSpan={span} style={{ ...td, textAlign: 'center' }}>
                        <button type="button" onClick={() => setVerFirma(w)} style={{ border: '1px solid #bfbfbf', background: '#f2f2f2', borderRadius: 4, padding: '2px 8px', cursor: 'pointer', color: '#000' }}>Ver</button>
                      </td>
                    )}
                  </tr>
                );
              });
            })}
          </tbody>
        </table>
      </div>

      {verFirma && <FirmaModal waiver={verFirma} onClose={() => setVerFirma(null)} />}
    </div>
  );
};

export default AdminWaivers;
