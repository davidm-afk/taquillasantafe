import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Sun, Moon } from 'lucide-react';

// Pantallas que NO tienen barra lateral (la barra lateral ya trae su propio botón de tema).
const RUTAS_SIN_BARRA = ['/', '/admin', '/admin/inventario'];

const ThemeToggle = () => {
  // La app usa rutas con # (HashRouter): window.location.pathname siempre era "/", por eso
  // el botón flotante aparecía en todas las pantallas, encima de la barra lateral.
  const { pathname } = useLocation();

  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('theme') || 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  // Se toma el tema actual de la página (la barra lateral pudo haberlo cambiado).
  const toggleTheme = () => {
    setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  };

  if (!RUTAS_SIN_BARRA.includes(pathname)) {
    return null;
  }

  return (
    <button 
      onClick={toggleTheme}
      className="neu-button"
      style={{
        position: 'fixed',
        bottom: '25px',
        left: '25px',
        zIndex: 9999,
        padding: '10px',
        borderRadius: '50%',
        width: '45px',
        height: '45px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        border: 'none',
        transition: 'all 0.3s ease',
        boxShadow: 'var(--shadow-light)'
      }}
      title={theme === 'light' ? 'Activar Modo Oscuro' : 'Activar Modo Claro'}
    >
      {theme === 'light' ? (
        <Moon size={20} style={{ color: 'var(--text-main)' }} />
      ) : (
        <Sun size={20} style={{ color: 'var(--accent-warning)' }} />
      )}
    </button>
  );
};

export default ThemeToggle;
