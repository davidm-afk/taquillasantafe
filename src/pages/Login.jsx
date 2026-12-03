import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { rutaDeRol } from '../data/usuarios';
import { Eye, EyeOff } from 'lucide-react';
import { VERSION_LABEL } from '../config/version';

const Login = () => {
  const [usuario, setUsuario] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [verContrasena, setVerContrasena] = useState(false);
  const [error, setError] = useState('');
  const [entrando, setEntrando] = useState(false);
  const { user, cargando, aviso, login } = useAuth();
  const navigate = useNavigate();

  // Con sesión abierta (o al terminar de entrar) se va directo a la pantalla de su área.
  useEffect(() => {
    if (user) navigate(rutaDeRol(user.rol), { replace: true });
  }, [user, navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!usuario.trim() || !contrasena) {
      setError('Escribe tu usuario y tu contraseña.');
      return;
    }
    setEntrando(true);
    setError('');
    const mensaje = await login(usuario, contrasena);
    if (mensaje) {
      setError(mensaje);
      setEntrando(false);
    }
  };

  const mensaje = error || aviso;

  return (
    <div style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      <div className="neu-box" style={{ padding: '3rem', maxWidth: '420px', width: '100%', textAlign: 'center' }}>
        <img 
          src="./img/logo en png.png" 
          alt="Sky Zone Logo" 
          style={{ width: '180px', marginBottom: '20px' }} 
        />
        <h2 className="text-gradient-blue" style={{ margin: '0 0 5px 0', fontSize: '2rem' }}>SISTEMA POS</h2>
        <p style={{ color: 'var(--text-muted)', marginBottom: '2rem', letterSpacing: '2px', fontSize: '0.8rem', textTransform: 'uppercase' }}>Sucursal Santa Fe</p>
        
        <form onSubmit={handleLogin}>
          <div style={{ textAlign: 'left', marginBottom: '1.5rem' }}>
            <label htmlFor="login-usuario" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, fontSize: '0.85rem' }}>USUARIO</label>
            <input
              id="login-usuario"
              className="neu-input"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              placeholder="Tu usuario"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
            />
          </div>

          <div style={{ textAlign: 'left', marginBottom: '1.5rem' }}>
            <label htmlFor="login-contrasena" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, fontSize: '0.85rem' }}>CONTRASEÑA</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input 
                id="login-contrasena"
                type={verContrasena ? 'text' : 'password'}
                className="neu-input"
                placeholder="••••••••"
                value={contrasena}
                onChange={(e) => setContrasena(e.target.value)}
                autoComplete="current-password"
                maxLength={64}
                style={{ paddingRight: '50px' }}
              />
              <button
                type="button"
                aria-label="Mostrar contraseña"
                onMouseDown={() => setVerContrasena(true)}
                onMouseUp={() => setVerContrasena(false)}
                onMouseLeave={() => setVerContrasena(false)}
                onTouchStart={(e) => { e.preventDefault(); setVerContrasena(true); }}
                onTouchEnd={() => setVerContrasena(false)}
                style={{
                  position: 'absolute',
                  right: '15px',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                  userSelect: 'none',
                  outline: 'none'
                }}
              >
                {verContrasena ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          {mensaje && <p style={{ color: 'var(--accent-danger)', fontSize: '0.85rem', marginBottom: '1rem' }}>{mensaje}</p>}

          <button type="submit" disabled={entrando || cargando} className="neu-button" style={{ width: '100%', marginTop: '1rem', color: 'var(--accent-blue)', fontSize: '1.1rem' }}>
            {entrando || (cargando && !mensaje) ? 'ENTRANDO...' : 'ENTRAR AL SISTEMA'}
          </button>
        </form>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '1rem', marginBottom: 0 }}>
          ¿Olvidaste tu contraseña? Pide a Administración que te asigne una nueva.
        </p>
        <p className="version-label" style={{ marginTop: '0.5rem', marginBottom: 0 }}>{VERSION_LABEL}</p>
      </div>
    </div>
  );
};

export default Login;
