// Admin › Contraseñas: cambiar la contraseña de cada área (Taquilla, Cafetería, Eventos,
// Waiver y la propia de Admin). Las contraseñas ya no están en el código.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import { ArrowLeft } from 'lucide-react';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { USUARIOS, validarContrasena, mensajeErrorAuth, enlaceKiosco } from '../data/usuarios';
import { cambiarContrasenaDe, leerLlaveKiosco, generarEnlaceKiosco } from '../utils/usuarios';
import CambiarContrasenaModal from '../components/CambiarContrasenaModal';
import { confirmar } from '../utils/avisos';

const NuevaContrasenaModal = ({ perfil, quien, onClose }) => {
  const [contrasena, setContrasena] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const guardar = async (e) => {
    e.preventDefault();
    const err = validarContrasena(contrasena, confirmacion);
    if (err) { setError(err); return; }
    setGuardando(true);
    try {
      await cambiarContrasenaDe(perfil, contrasena, quien);
      onClose(true);
    } catch (e2) {
      console.error(e2);
      setError(mensajeErrorAuth(e2.code));
      setGuardando(false);
    }
  };

  return (
    <div className="modal-overlay" style={{ zIndex: 3000 }}>
      <form onSubmit={guardar} className="neu-box animate-fade-in" style={{ padding: 28, maxWidth: 420, width: '90%', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 className="text-gradient-blue" style={{ margin: 0 }}>Contraseña nueva de {perfil.nombre}</h3>
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Las cajas que tengan la sesión abierta como {perfil.nombre} se cerrarán y tendrán que entrar con la contraseña nueva.
        </p>
        <input type="password" className="neu-input" placeholder="Contraseña nueva (mínimo 8)" value={contrasena} onChange={(e) => setContrasena(e.target.value)} autoComplete="new-password" autoFocus />
        <input type="password" className="neu-input" placeholder="Repite la contraseña" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} autoComplete="new-password" />
        {error && <div style={{ color: 'var(--accent-danger)', fontSize: '0.85rem' }}>{error}</div>}
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="neu-button" onClick={() => onClose(false)} disabled={guardando} style={{ flex: 1, padding: 12 }}>Cancelar</button>
          <button type="submit" className="neu-button" disabled={guardando} style={{ flex: 1, padding: 12, color: 'var(--accent-blue)', fontWeight: 'bold' }}>
            {guardando ? 'Guardando...' : 'Cambiar contraseña'}
          </button>
        </div>
      </form>
    </div>
  );
};

// El kiosco entra solo con este enlace (lleva la contraseña de Waiver). Admin lo ve, lo copia
// y lo cambia; al cambiarlo, el anterior deja de funcionar.
const EnlaceKioscoModal = ({ perfil, quien, onClose }) => {
  const [guardado, setGuardado] = useState(undefined);
  const [error, setError] = useState('');
  const [copiado, setCopiado] = useState(false);
  const [generando, setGenerando] = useState(false);
  useEffect(() => { leerLlaveKiosco().then(setGuardado).catch(err => { console.error(err); setGuardado(null); }); }, []);
  const enlace = guardado?.llave ? enlaceKiosco(window.location.href, guardado.llave) : '';

  const generar = async () => {
    if (guardado && !await confirmar('Se creará un enlace nuevo y el anterior dejará de funcionar: tendrás que ponerlo otra vez en las máquinas del kiosco. ¿Continuar?')) return;
    setGenerando(true); setError('');
    try {
      const llave = await generarEnlaceKiosco(perfil, quien);
      setGuardado({ llave, creado: Date.now(), creadoPor: quien?.nombre || '' });
    } catch (e) { console.error(e); setError(mensajeErrorAuth(e.code)); }
    setGenerando(false);
  };
  const copiar = async () => {
    try { await navigator.clipboard.writeText(enlace); setCopiado(true); } catch { setCopiado(false); }
  };

  return (
    <div className="modal-overlay" style={{ zIndex: 3000 }}>
      <div className="neu-box animate-fade-in" style={{ padding: 28, maxWidth: 640, width: '92%', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 className="text-gradient-blue" style={{ margin: 0 }}>🔗 Enlace del kiosco</h3>
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
          Las máquinas del kiosco abren este enlace al encender y entran solas como Waiver, sin escribir contraseña.
          Ponlo en el arranque de cada máquina (ver la Guía del administrador). Solo sirve para registrar responsivas.
        </p>
        {guardado === undefined && <p>Cargando...</p>}
        {guardado === null && <p style={{ fontWeight: 'bold' }}>Todavía no hay enlace. Genera uno.</p>}
        {enlace && (
          <>
            <textarea readOnly className="neu-input" value={enlace} onFocus={(e) => e.target.select()} style={{ width: '100%', minHeight: 70, fontFamily: 'monospace', fontSize: '0.85rem' }} />
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Creado el {new Date(guardado.creado).toLocaleString('es-MX')}{guardado.creadoPor ? ` por ${guardado.creadoPor}` : ''}.</div>
          </>
        )}
        {error && <p style={{ color: 'var(--accent-danger)', margin: 0 }}>{error}</p>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button className="neu-button" onClick={onClose} style={{ padding: '10px 16px' }}>Cerrar</button>
          <button className="neu-button" onClick={generar} disabled={generando || guardado === undefined} style={{ padding: '10px 16px', color: 'var(--accent-orange)' }}>
            {generando ? 'Generando...' : guardado ? 'Generar enlace nuevo' : 'Generar enlace'}
          </button>
          {enlace && <button className="neu-button" onClick={copiar} style={{ padding: '10px 16px', color: 'var(--accent-success)', fontWeight: 'bold' }}>{copiado ? '✓ Copiado' : 'Copiar enlace'}</button>}
        </div>
      </div>
    </div>
  );
};

const AdminContrasenas = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [perfiles, setPerfiles] = useState([]);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [cambiarDe, setCambiarDe] = useState(null);
  const [cambiarMia, setCambiarMia] = useState(false);
  const [enlaceDe, setEnlaceDe] = useState(null);

  useEffect(() => onSnapshot(collection(db, 'usuarios'),
    (snap) => setPerfiles(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    (err) => { console.error(err); setError(mensajeErrorAuth(err.code)); }), []);

  // La cuenta vigente de cada área (las reemplazadas por un cambio de contraseña no cuentan).
  const perfilDe = (usuario) => perfiles.find(p => p.usuario === usuario && p.activo === true && !p.reemplazadoPor);
  const quien = user ? { uid: user.uid, nombre: user.nombre } : null;
  const celda = { padding: '12px 10px', borderBottom: '1px solid var(--bg-color)' };

  return (
    <div style={{ padding: '24px 32px', minHeight: '100vh', maxWidth: 760, margin: '0 auto' }}>
      <button className="neu-button" onClick={() => navigate('/admin')} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <ArrowLeft size={16} /> Volver al Dashboard
      </button>
      <h1 className="text-gradient-blue" style={{ margin: 0, fontSize: '2rem' }}>Contraseñas</h1>
      <p style={{ margin: '0 0 20px 0', color: 'var(--text-muted)' }}>Contraseña de cada usuario del sistema. Mínimo 8 caracteres.</p>

      {error && <p style={{ color: 'var(--accent-danger)' }}>{error}</p>}
      {aviso && <p style={{ color: 'var(--accent-success)', fontWeight: 'bold' }}>{aviso}</p>}

      <div className="neu-box" style={{ padding: 20 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <tbody>
            {USUARIOS.map(u => {
              const perfil = perfilDe(u.usuario);
              const esYo = perfil && perfil.id === user?.uid;
              return (
                <tr key={u.usuario}>
                  <td style={celda}><strong>{u.nombre}</strong></td>
                  <td style={{ ...celda, color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    {perfil
                      ? (perfil.contrasenaCambiada ? `Cambiada el ${new Date(perfil.contrasenaCambiada).toLocaleDateString('es-MX')}` : 'Activo')
                      : 'Sin crear (ver README: npm run crear-usuarios)'}
                  </td>
                  <td style={{ ...celda, textAlign: 'right' }}>
                    {perfil && u.rol === 'Waiver' && (
                      <button className="neu-button" onClick={() => setEnlaceDe(perfil)}
                        style={{ padding: '8px 14px', color: 'var(--accent-orange)' }}>
                        🔗 Enlace del kiosco
                      </button>
                    )}
                    {perfil && u.rol !== 'Waiver' && (
                      <button className="neu-button" onClick={() => (esYo ? setCambiarMia(true) : setCambiarDe(perfil))}
                        style={{ padding: '8px 14px', color: 'var(--accent-blue)' }}>
                        Cambiar contraseña
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {cambiarDe && (
        <NuevaContrasenaModal perfil={cambiarDe} quien={quien}
          onClose={(ok) => { if (ok) setAviso(`Contraseña de ${cambiarDe.nombre} cambiada.`); setCambiarDe(null); }} />
      )}
      {cambiarMia && <CambiarContrasenaModal onClose={() => setCambiarMia(false)} />}
      {enlaceDe && <EnlaceKioscoModal perfil={enlaceDe} quien={quien} onClose={() => setEnlaceDe(null)} />}
    </div>
  );
};

export default AdminContrasenas;
