// Admin › Usuarios: un usuario por persona. Alta, cambio de nombre o área, desactivar y
// asignar contraseña nueva. Lo que cada quien hace (ventas, abonos, cierres) queda a su nombre.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import { ArrowLeft, Plus, KeyRound } from 'lucide-react';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { ROLES, NOMBRE_ROL, validarNuevoUsuario, validarContrasena, mensajeErrorAuth } from '../data/usuarios';
import { crearUsuario, actualizarUsuario, cambiarContrasenaDe } from '../utils/usuarios';
import CambiarContrasenaModal from '../components/CambiarContrasenaModal';

const mensajeError = (err) => (err?.code === 'usuario/existe' ? 'Ese usuario ya existe. Elige otro.' : mensajeErrorAuth(err?.code));

const NuevoUsuarioModal = ({ quien, onClose }) => {
  const [form, setForm] = useState({ nombre: '', usuario: '', rol: 'Taquilla', contrasena: '', confirmacion: '' });
  const [errores, setErrores] = useState({});
  const [guardando, setGuardando] = useState(false);
  const cambiar = (campo) => (e) => setForm(f => ({ ...f, [campo]: e.target.value }));

  const guardar = async (e) => {
    e.preventDefault();
    const { errores: err, datos } = validarNuevoUsuario(form);
    setErrores(err);
    if (Object.keys(err).length) return;
    setGuardando(true);
    try {
      await crearUsuario(datos, form.contrasena, quien);
      onClose(datos.usuario);
    } catch (e2) {
      console.error(e2);
      setErrores({ general: mensajeError(e2) });
      setGuardando(false);
    }
  };

  const error = (campo) => errores[campo] && <div style={{ color: 'var(--accent-danger)', fontSize: '0.8rem', marginTop: 4 }}>{errores[campo]}</div>;

  return (
    <div className="modal-overlay" style={{ zIndex: 3000 }}>
      <form onSubmit={guardar} className="neu-box animate-fade-in" style={{ padding: 28, maxWidth: 440, width: '90%', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 className="text-gradient-blue" style={{ margin: 0 }}>Nuevo usuario</h3>
        <div>
          <input className="neu-input" placeholder="Nombre de la persona (ej. Ana López)" value={form.nombre} onChange={cambiar('nombre')} autoFocus />
          {error('nombre')}
        </div>
        <div>
          <input className="neu-input" placeholder="Usuario para entrar (ej. ana.lopez)" value={form.usuario} onChange={cambiar('usuario')} autoCapitalize="none" spellCheck={false} />
          {error('usuario')}
        </div>
        <div>
          <select className="neu-input" value={form.rol} onChange={cambiar('rol')}>
            {ROLES.map(r => <option key={r} value={r}>{NOMBRE_ROL[r]}</option>)}
          </select>
          {error('rol')}
        </div>
        <div>
          <input type="password" className="neu-input" placeholder="Contraseña (mínimo 8)" value={form.contrasena} onChange={cambiar('contrasena')} autoComplete="new-password" />
          <input type="password" className="neu-input" placeholder="Repite la contraseña" value={form.confirmacion} onChange={cambiar('confirmacion')} autoComplete="new-password" style={{ marginTop: 8 }} />
          {error('contrasena')}
        </div>
        {errores.general && <div style={{ color: 'var(--accent-danger)', fontSize: '0.85rem' }}>{errores.general}</div>}
        <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          Entrégale su usuario y contraseña en persona. Puede cambiar la contraseña después con el botón de la llave.
        </p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="neu-button" onClick={() => onClose(null)} disabled={guardando} style={{ flex: 1, padding: 12 }}>Cancelar</button>
          <button type="submit" className="neu-button" disabled={guardando} style={{ flex: 1, padding: 12, color: 'var(--accent-blue)', fontWeight: 'bold' }}>
            {guardando ? 'Creando...' : 'Crear usuario'}
          </button>
        </div>
      </form>
    </div>
  );
};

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
      setError(mensajeError(e2));
      setGuardando(false);
    }
  };

  return (
    <div className="modal-overlay" style={{ zIndex: 3000 }}>
      <form onSubmit={guardar} className="neu-box animate-fade-in" style={{ padding: 28, maxWidth: 420, width: '90%', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 className="text-gradient-blue" style={{ margin: 0 }}>Contraseña nueva para {perfil.nombre}</h3>
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Su usuario sigue siendo <strong>{perfil.usuario}</strong>. Si tiene la sesión abierta en alguna caja, se cerrará y tendrá que entrar con la contraseña nueva.
        </p>
        <input type="password" className="neu-input" placeholder="Contraseña nueva (mínimo 8)" value={contrasena} onChange={(e) => setContrasena(e.target.value)} autoComplete="new-password" autoFocus />
        <input type="password" className="neu-input" placeholder="Repite la contraseña" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} autoComplete="new-password" />
        {error && <div style={{ color: 'var(--accent-danger)', fontSize: '0.85rem' }}>{error}</div>}
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="neu-button" onClick={() => onClose(false)} disabled={guardando} style={{ flex: 1, padding: 12 }}>Cancelar</button>
          <button type="submit" className="neu-button" disabled={guardando} style={{ flex: 1, padding: 12, color: 'var(--accent-blue)', fontWeight: 'bold' }}>
            {guardando ? 'Guardando...' : 'Asignar contraseña'}
          </button>
        </div>
      </form>
    </div>
  );
};

const AdminUsuarios = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [perfiles, setPerfiles] = useState([]);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [nuevo, setNuevo] = useState(false);
  const [contrasenaDe, setContrasenaDe] = useState(null);
  const [miContrasena, setMiContrasena] = useState(false);
  const [editando, setEditando] = useState(null); // { id, nombre, rol }

  useEffect(() => onSnapshot(collection(db, 'usuarios'),
    (snap) => setPerfiles(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    (err) => { console.error(err); setError(mensajeErrorAuth(err.code)); }), []);

  // Las cuentas reemplazadas (por un cambio de contraseña) no se muestran: son la misma persona.
  const lista = useMemo(() => perfiles
    .filter(p => !p.reemplazadoPor)
    .sort((a, b) => (b.activo === true) - (a.activo === true) || ROLES.indexOf(a.rol) - ROLES.indexOf(b.rol) || (a.nombre || '').localeCompare(b.nombre || '')),
  [perfiles]);

  const quien = user ? { uid: user.uid, nombre: user.nombre } : null;

  const alternarActivo = async (p) => {
    if (p.id === user?.uid) { alert('No puedes desactivar tu propio usuario.'); return; }
    const accion = p.activo ? 'desactivar' : 'activar';
    if (!window.confirm(`¿${accion[0].toUpperCase() + accion.slice(1)} a ${p.nombre}?${p.activo ? ' Ya no podrá entrar y, si tiene la sesión abierta, se cerrará.' : ''}`)) return;
    try {
      await actualizarUsuario(p.id, { activo: !p.activo }, quien);
    } catch (err) { console.error(err); alert(mensajeError(err)); }
  };

  const guardarEdicion = async () => {
    const nombre = editando.nombre.trim().replace(/\s+/g, ' ');
    if (nombre.length < 3) { alert('Escribe el nombre.'); return; }
    if (editando.id === user?.uid && editando.rol !== 'Admin') { alert('No puedes quitarte el acceso de Administración a ti mismo.'); return; }
    try {
      await actualizarUsuario(editando.id, { nombre, rol: editando.rol }, quien);
      setEditando(null);
    } catch (err) { console.error(err); alert(mensajeError(err)); }
  };

  const celda = { padding: '10px 8px', borderBottom: '1px solid var(--bg-color)', verticalAlign: 'middle' };

  return (
    <div style={{ padding: '24px 32px', minHeight: '100vh', maxWidth: 1000, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 24, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <button className="neu-button" onClick={() => navigate('/admin')} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <ArrowLeft size={16} /> Volver al Dashboard
          </button>
          <h1 className="text-gradient-blue" style={{ margin: 0, fontSize: '2rem' }}>Usuarios</h1>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>Cada persona entra con su propio usuario. Las ventas, abonos y cierres quedan a su nombre.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="neu-button" onClick={() => setMiContrasena(true)} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <KeyRound size={16} /> Mi contraseña
          </button>
          <button className="neu-button" onClick={() => setNuevo(true)} style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-blue)', fontWeight: 'bold' }}>
            <Plus size={16} /> Nuevo usuario
          </button>
        </div>
      </div>

      {error && <p style={{ color: 'var(--accent-danger)' }}>{error}</p>}
      {aviso && <p style={{ color: 'var(--accent-success)', fontWeight: 'bold' }}>{aviso}</p>}

      <div className="neu-box" style={{ padding: 20, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              <th style={celda}>Nombre</th>
              <th style={celda}>Usuario</th>
              <th style={celda}>Área</th>
              <th style={celda}>Estado</th>
              <th style={{ ...celda, textAlign: 'right' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {lista.length === 0 && (
              <tr><td colSpan={5} style={{ ...celda, textAlign: 'center', color: 'var(--text-muted)' }}>Sin usuarios</td></tr>
            )}
            {lista.map(p => {
              const enEdicion = editando?.id === p.id;
              return (
                <tr key={p.id} style={{ opacity: p.activo ? 1 : 0.55 }}>
                  <td style={celda}>
                    {enEdicion
                      ? <input className="neu-input" value={editando.nombre} onChange={(e) => setEditando(x => ({ ...x, nombre: e.target.value }))} />
                      : <strong>{p.nombre}</strong>}
                    {p.id === user?.uid && <span style={{ marginLeft: 6, fontSize: '0.75rem', color: 'var(--accent-blue)' }}>(tú)</span>}
                  </td>
                  <td style={{ ...celda, fontFamily: 'monospace' }}>{p.usuario}</td>
                  <td style={celda}>
                    {enEdicion
                      ? (
                        <select className="neu-input" value={editando.rol} onChange={(e) => setEditando(x => ({ ...x, rol: e.target.value }))}>
                          {ROLES.map(r => <option key={r} value={r}>{NOMBRE_ROL[r]}</option>)}
                        </select>
                      )
                      : NOMBRE_ROL[p.rol] || p.rol}
                  </td>
                  <td style={celda}>
                    <span style={{ fontWeight: 'bold', color: p.activo ? 'var(--accent-success)' : 'var(--accent-danger)' }}>{p.activo ? 'Activo' : 'Desactivado'}</span>
                  </td>
                  <td style={{ ...celda, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {enEdicion ? (
                      <>
                        <button className="neu-button" onClick={guardarEdicion} style={{ padding: '6px 12px', color: 'var(--accent-success)', marginRight: 6 }}>Guardar</button>
                        <button className="neu-button" onClick={() => setEditando(null)} style={{ padding: '6px 12px' }}>Cancelar</button>
                      </>
                    ) : (
                      <>
                        <button className="neu-button" onClick={() => setEditando({ id: p.id, nombre: p.nombre || '', rol: p.rol })} style={{ padding: '6px 12px', marginRight: 6 }}>Editar</button>
                        <button className="neu-button" onClick={() => (p.id === user?.uid ? setMiContrasena(true) : setContrasenaDe(p))} style={{ padding: '6px 12px', marginRight: 6 }}>Contraseña</button>
                        <button className="neu-button" onClick={() => alternarActivo(p)} disabled={p.id === user?.uid}
                          style={{ padding: '6px 12px', color: p.activo ? 'var(--accent-danger)' : 'var(--accent-success)' }}>
                          {p.activo ? 'Desactivar' : 'Activar'}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {nuevo && <NuevoUsuarioModal quien={quien} onClose={(creado) => { setNuevo(false); if (creado) setAviso(`Usuario "${creado}" creado.`); }} />}
      {contrasenaDe && <NuevaContrasenaModal perfil={contrasenaDe} quien={quien} onClose={(ok) => { if (ok) setAviso(`Contraseña nueva asignada a ${contrasenaDe.nombre}.`); setContrasenaDe(null); }} />}
      {miContrasena && <CambiarContrasenaModal onClose={() => setMiContrasena(false)} />}
    </div>
  );
};

export default AdminUsuarios;
