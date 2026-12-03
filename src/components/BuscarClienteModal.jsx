// Taquilla: buscar a un cliente que ya firmó la responsiva otro día, para venderle sin que
// vuelva a registrarse. Busca por nombre o apellidos (del adulto o de sus menores) o celular.
import { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../config/firebase';
import { terminosBusqueda, coincideBusqueda, fechaCorta } from '../data/waiver';

const MAX_RESULTADOS = 50;

const fechaRegistro = (w) => (w.timestamp ? new Date(w.timestamp).toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' }) : fechaCorta(w.fecha));

const BuscarClienteModal = ({ onElegir, onClose }) => {
  const [texto, setTexto] = useState('');
  const [resultados, setResultados] = useState(null);
  const [hayMas, setHayMas] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState('');

  // Busca solo mientras se escribe (medio segundo después de la última tecla).
  useEffect(() => {
    const terminos = terminosBusqueda(texto);
    if (!terminos.length) return undefined;
    let vigente = true;
    const t = setTimeout(async () => {
      setBuscando(true);
      setError('');
      try {
        // El término más largo es el que menos resultados trae; los demás se revisan aquí.
        const principal = [...terminos].sort((a, b) => b.length - a.length)[0];
        const snap = await getDocs(query(collection(db, 'waivers'), where('busqueda', 'array-contains', principal), limit(MAX_RESULTADOS)));
        if (!vigente) return;
        const lista = snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter(w => coincideBusqueda(w, terminos))
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setResultados(lista);
        setHayMas(snap.size >= MAX_RESULTADOS);
      } catch (err) {
        console.error('Error al buscar clientes:', err);
        if (vigente) setError('No se pudo buscar. Revisa la conexión.');
      } finally {
        if (vigente) setBuscando(false);
      }
    }, 450);
    return () => { vigente = false; clearTimeout(t); };
  }, [texto]);

  const sinTerminos = terminosBusqueda(texto).length === 0;

  return (
    <div className="modal-overlay" style={{ zIndex: 2500 }}>
      <div className="neu-box animate-fade-in" style={{ padding: 24, maxWidth: 560, width: '92%', maxHeight: '85vh', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 className="text-gradient-orange" style={{ margin: 0 }}>Buscar cliente registrado</h3>
          <button type="button" className="neu-button" onClick={onClose} style={{ padding: '6px 12px' }}>✕</button>
        </div>
        <input className="neu-input" autoFocus value={texto} onChange={(e) => setTexto(e.target.value)}
          placeholder="Nombre, apellidos o celular (ej. miguel ramirez)" />
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, minHeight: 120 }}>
          {sinTerminos && <p style={{ color: 'var(--text-muted)', textAlign: 'center' }}>Escribe al menos 2 letras del nombre o apellido.</p>}
          {!sinTerminos && buscando && <p style={{ color: 'var(--text-muted)', textAlign: 'center' }}>Buscando...</p>}
          {error && <p style={{ color: 'var(--accent-danger)', textAlign: 'center' }}>{error}</p>}
          {!sinTerminos && !buscando && resultados && resultados.length === 0 && (
            <p style={{ color: 'var(--text-muted)', textAlign: 'center' }}>Nadie con ese nombre. Si nunca se ha registrado, debe hacerlo en el kiosco.</p>
          )}
          {!sinTerminos && resultados && resultados.map(w => {
            const menores = w.menores || [];
            return (
              <div key={w.id} className="neu-box" style={{ padding: '12px 14px', borderRadius: 12, display: 'flex', gap: 12, alignItems: 'center' }}>
                <div style={{ flex: 1 }}>
                  <strong>{w.adulto?.nombreCompleto}</strong>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {menores.length > 0 ? `Menores: ${menores.map(m => m.nombre).join(', ')}` : 'Sin menores'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Firmó el {fechaRegistro(w)}
                    {w.adulto?.celular ? ` · Cel. ···${String(w.adulto.celular).slice(-4)}` : ''}
                    {w.visitas ? ` · ${w.visitas} visita${w.visitas > 1 ? 's' : ''}` : ''}
                  </div>
                </div>
                <button type="button" className="neu-button" onClick={() => onElegir(w)}
                  style={{ padding: '10px 14px', color: 'var(--accent-orange)', fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                  Venderle
                </button>
              </div>
            );
          })}
          {!sinTerminos && hayMas && (
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>Hay más coincidencias: escribe el nombre y apellido para afinar.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default BuscarClienteModal;
