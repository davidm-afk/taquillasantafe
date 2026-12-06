// Entrada automática del kiosco de responsiva: las máquinas abren al arrancar
//   https://…/#/kiosco?llave=XXXX
// y entran solas como Waiver, sin que nadie escriba contraseñas. Si al encender todavía no hay
// internet, reintenta cada 10 segundos hasta lograrlo.
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const REINTENTO_MS = 10000;

const Kiosco = () => {
  const { user, cargando, login, logout } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const llave = params.get('llave') || '';
  const [estado, setEstado] = useState('Entrando al kiosco...');
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    if (cargando) return undefined;
    // Ya hay sesión de Waiver en esta máquina: directo al kiosco.
    if (user?.rol === 'Waiver') { navigate('/waiver', { replace: true }); return undefined; }
    // Quedó abierta otra área (por ejemplo, alguien entró como Taquilla): se cierra primero.
    if (user) { logout(); return undefined; }
    if (!llave) return undefined;
    let vigente = true;
    let espera = null;
    (async () => {
      const error = await login('waiver', llave);
      if (!vigente || !error) return; // sin error: el cambio de sesión lleva a /waiver
      if (/internet|conexión/i.test(error)) {
        setEstado('Esperando conexión a internet...');
        espera = setTimeout(() => setIntento(n => n + 1), REINTENTO_MS);
      } else {
        setEstado('El enlace del kiosco ya no es válido. Pide a Administración el enlace nuevo (Admin › Contraseñas › Waiver).');
      }
    })();
    return () => { vigente = false; if (espera) clearTimeout(espera); };
  }, [user, cargando, llave, login, logout, navigate, intento]);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20, minHeight: '100vh', padding: 30, textAlign: 'center' }}>
      <img src="./img/logo en png.png" alt="Sky Zone" style={{ width: 200 }} />
      <h2 style={{ margin: 0, fontSize: '1.8rem' }}>Registro y responsiva</h2>
      <p style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-muted)', maxWidth: 520 }}>{llave ? estado : 'Falta la llave del kiosco en el enlace. Pide a Administración el enlace del kiosco (Admin › Contraseñas › Waiver).'}</p>
    </div>
  );
};

export default Kiosco;
