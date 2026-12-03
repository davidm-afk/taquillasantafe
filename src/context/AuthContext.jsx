// Sesión del sistema con Firebase Authentication: cada persona entra con su usuario y
// contraseña. El rol y el nombre salen de su perfil (usuarios/{uid}), que Admin administra;
// si Admin desactiva a alguien o le cambia la contraseña, su sesión se cierra sola.
import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { iniciarSesion, cerrarSesion } from '../utils/usuarios';
import { mensajeErrorAuth } from '../data/usuarios';

const AuthContext = createContext();

const mismoUsuario = (a, b) => a && b && a.uid === b.uid && a.nombre === b.nombre && a.rol === b.rol && a.usuario === b.usuario;

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    let dejarPerfil = null;
    const dejarAuth = onAuthStateChanged(auth, (fbUser) => {
      dejarPerfil?.();
      dejarPerfil = null;
      if (!fbUser) {
        setUser(null);
        setCargando(false);
        return;
      }
      setCargando(true);
      dejarPerfil = onSnapshot(doc(db, 'usuarios', fbUser.uid), (snap) => {
        if (!snap.exists()) {
          if (snap.metadata.fromCache) return; // sin internet y sin copia local: se espera
          setAviso('Tu usuario no está dado de alta en el sistema.');
          cerrarSesion();
          return;
        }
        const p = snap.data();
        if (p.activo !== true) {
          setAviso(p.reemplazadoPor ? 'Tu contraseña cambió. Entra con la nueva.' : mensajeErrorAuth('usuario/inactivo'));
          cerrarSesion();
          return;
        }
        const nuevo = { uid: fbUser.uid, usuario: p.usuario, nombre: p.nombre, rol: p.rol };
        setUser(prev => (mismoUsuario(prev, nuevo) ? prev : nuevo));
        setCargando(false);
      }, (err) => {
        console.error('No se pudo leer el perfil:', err);
        setAviso(mensajeErrorAuth(err.code));
        cerrarSesion();
      });
    });
    return () => { dejarPerfil?.(); dejarAuth(); };
  }, []);

  // Devuelve '' si entró, o el mensaje de error para mostrar.
  const login = useCallback(async (usuario, contrasena) => {
    setAviso('');
    try {
      await iniciarSesion(usuario, contrasena);
      return '';
    } catch (err) {
      if (!['auth/invalid-credential', 'usuario/no-existe', 'auth/wrong-password'].includes(err.code)) console.error(err);
      return mensajeErrorAuth(err.code);
    }
  }, []);

  const logout = useCallback(() => cerrarSesion(), []);

  return (
    <AuthContext.Provider value={{ user, cargando, aviso, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
