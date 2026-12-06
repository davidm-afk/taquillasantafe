// Muestra los avisos, confirmaciones y preguntas del sistema (ver src/utils/avisos.js).
import { useEffect, useRef, useState } from 'react';
import { registrarAvisos } from '../utils/avisos';

const ESTILO = {
  exito: { borde: 'var(--accent-success)', icono: '✅' },
  advertencia: { borde: '#f59e0b', icono: '⚠️' },
  error: { borde: 'var(--accent-danger)', icono: '⛔' },
};
const PELIGRO = /eliminar|borrar|quitar|cancelar|desactivar|salir/i;

const Avisos = () => {
  const [toasts, setToasts] = useState([]);
  const [dialogo, setDialogo] = useState(null);
  const [valor, setValor] = useState('');
  const [error, setError] = useState('');
  const siguiente = useRef(0);
  const entrada = useRef(null);

  useEffect(() => {
    registrarAvisos({
      avisar: (mensaje, tipo) => {
        const id = ++siguiente.current;
        setToasts(prev => [...prev.slice(-3), { id, mensaje, tipo }]);
        setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), tipo === 'error' ? 7000 : tipo === 'advertencia' ? 5000 : 3000);
      },
      confirmar: (mensaje, opciones) => new Promise(resolver => setDialogo({ tipo: 'confirmar', mensaje, opciones, resolver })),
      pedir: (opciones) => new Promise(resolver => {
        setValor(opciones.valor ?? '');
        setError('');
        setDialogo({ tipo: 'pedir', opciones, resolver });
      }),
    });
    return () => registrarAvisos(null);
  }, []);

  useEffect(() => { if (dialogo?.tipo === 'pedir' && entrada.current) entrada.current.focus(); }, [dialogo]);

  const cerrar = (resultado) => { dialogo?.resolver(resultado); setDialogo(null); };

  const aceptarPedir = (e) => {
    e?.preventDefault();
    const o = dialogo.opciones;
    if (o.tipo === 'numero') {
      const n = parseFloat(valor);
      if (valor === '' || Number.isNaN(n) || (o.minimo !== undefined && n < o.minimo)) { setError(o.errorNumero || 'Escribe una cantidad válida.'); return; }
    } else if (!String(valor).trim()) { setError('Escribe un valor.'); return; }
    cerrar(String(valor).trim());
  };

  // Teclas: Enter acepta y Esc cancela en las confirmaciones.
  useEffect(() => {
    if (dialogo?.tipo !== 'confirmar') return undefined;
    const tecla = (e) => {
      if (e.key === 'Escape') cerrar(false);
      if (e.key === 'Enter') cerrar(true);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  return (
    <>
      <div style={{ position: 'fixed', top: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 20000, display: 'flex', flexDirection: 'column', gap: 8, width: 'min(520px, 92vw)', pointerEvents: 'none' }}>
        {toasts.map(t => (
          <div key={t.id} role="status" onClick={() => setToasts(prev => prev.filter(x => x.id !== t.id))}
            className="neu-box animate-fade-in"
            style={{ pointerEvents: 'auto', cursor: 'pointer', padding: '12px 16px', borderLeft: `6px solid ${ESTILO[t.tipo].borde}`, borderRadius: 12, background: 'var(--bg-color)', display: 'flex', gap: 10, alignItems: 'flex-start', whiteSpace: 'pre-line', fontWeight: 600 }}>
            <span>{ESTILO[t.tipo].icono}</span><span style={{ flex: 1 }}>{t.mensaje}</span>
          </div>
        ))}
      </div>

      {dialogo && (
        <div className="modal-overlay" style={{ zIndex: 19000 }}>
          <div className="neu-box animate-fade-in" role="dialog" aria-modal="true" style={{ padding: 26, maxWidth: 460, width: '92%', background: 'var(--bg-color)', borderRadius: 18 }}>
            {dialogo.tipo === 'confirmar' && (
              <>
                <p style={{ margin: '0 0 20px 0', fontSize: '1.05rem', whiteSpace: 'pre-line', lineHeight: 1.5 }}>{dialogo.mensaje}</p>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" className="neu-button" onClick={() => cerrar(false)} style={{ flex: 1, padding: 14, fontSize: '1rem' }}>{dialogo.opciones?.cancelar || 'Cancelar'}</button>
                  <button type="button" className="neu-button" onClick={() => cerrar(true)} autoFocus
                    style={{ flex: 1, padding: 14, fontSize: '1rem', fontWeight: 'bold', color: (dialogo.opciones?.peligro ?? PELIGRO.test(dialogo.mensaje)) ? 'var(--accent-danger)' : 'var(--accent-blue)' }}>
                    {dialogo.opciones?.aceptar || 'Aceptar'}
                  </button>
                </div>
              </>
            )}
            {dialogo.tipo === 'pedir' && (
              <form onSubmit={aceptarPedir}>
                <h3 style={{ margin: '0 0 6px 0', color: 'var(--accent-blue)' }}>{dialogo.opciones.titulo || 'Escribe el dato'}</h3>
                {dialogo.opciones.mensaje && <p style={{ margin: '0 0 14px 0', color: 'var(--text-muted)' }}>{dialogo.opciones.mensaje}</p>}
                {dialogo.opciones.opciones ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8, maxHeight: '50vh', overflowY: 'auto', padding: 2 }}>
                    {dialogo.opciones.opciones.map(op => (
                      <button key={op} type="button" className="neu-button" onClick={() => cerrar(op)} style={{ padding: '14px 10px', fontWeight: 'bold' }}>{op}</button>
                    ))}
                  </div>
                ) : (
                  <>
                    <input ref={entrada} className="neu-input" type={dialogo.opciones.tipo === 'numero' ? 'number' : 'text'} step="0.01" inputMode={dialogo.opciones.tipo === 'numero' ? 'decimal' : undefined}
                      value={valor} onChange={(e) => { setValor(e.target.value); setError(''); }} placeholder={dialogo.opciones.placeholder || ''} style={{ width: '100%', fontSize: '1.2rem' }} />
                    {error && <div style={{ color: 'var(--accent-danger)', fontSize: '0.9rem', marginTop: 6 }}>{error}</div>}
                  </>
                )}
                <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                  <button type="button" className="neu-button" onClick={() => cerrar(null)} style={{ flex: 1, padding: 12 }}>Cancelar</button>
                  {!dialogo.opciones.opciones && <button type="submit" className="neu-button" style={{ flex: 1, padding: 12, fontWeight: 'bold', color: 'var(--accent-blue)' }}>Aceptar</button>}
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default Avisos;
