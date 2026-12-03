// Cambiar la contraseña de la sesión actual (pide la actual). La usa Admin para la suya.
import { useState } from 'react';
import { cambiarMiContrasena } from '../utils/usuarios';
import { mensajeErrorAuth, validarContrasena } from '../data/usuarios';

const CambiarContrasenaModal = ({ onClose }) => {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [listo, setListo] = useState(false);

  const guardar = async (e) => {
    e.preventDefault();
    const err = validarContrasena(nueva, confirmar) || (nueva === actual ? 'La nueva contraseña debe ser distinta.' : '');
    if (err) { setError(err); return; }
    setGuardando(true);
    setError('');
    try {
      await cambiarMiContrasena(actual, nueva);
      setListo(true);
    } catch (e2) {
      setError(e2.code === 'auth/invalid-credential' || e2.code === 'auth/wrong-password'
        ? 'La contraseña actual no es correcta.'
        : mensajeErrorAuth(e2.code));
      setGuardando(false);
    }
  };

  return (
    <div className="modal-overlay" style={{ zIndex: 3000 }}>
      <div className="neu-box animate-fade-in" style={{ padding: 28, maxWidth: 400, width: '90%' }}>
        <h3 className="text-gradient-blue" style={{ marginTop: 0 }}>Cambiar mi contraseña</h3>
        {listo ? (
          <>
            <p>Listo. La próxima vez entra con tu contraseña nueva.</p>
            <button type="button" className="neu-button" onClick={onClose} style={{ width: '100%', padding: 12 }}>Cerrar</button>
          </>
        ) : (
          <form onSubmit={guardar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input type="password" className="neu-input" placeholder="Contraseña actual" value={actual} onChange={(e) => setActual(e.target.value)} autoComplete="current-password" autoFocus />
            <input type="password" className="neu-input" placeholder="Contraseña nueva (mínimo 8)" value={nueva} onChange={(e) => setNueva(e.target.value)} autoComplete="new-password" />
            <input type="password" className="neu-input" placeholder="Repite la contraseña nueva" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} autoComplete="new-password" />
            {error && <div style={{ color: 'var(--accent-danger)', fontSize: '0.85rem' }}>{error}</div>}
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="neu-button" onClick={onClose} disabled={guardando} style={{ flex: 1, padding: 12 }}>Cancelar</button>
              <button type="submit" className="neu-button" disabled={guardando} style={{ flex: 1, padding: 12, color: 'var(--accent-blue)', fontWeight: 'bold' }}>
                {guardando ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default CambiarContrasenaModal;
