import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { FALTA_CONFIG_PRUEBAS } from './config/firebase'

// Sobrescribir diálogos nativos para corregir el bug de pérdida de foco del cursor en Windows/Electron
if (window.electronAPI && typeof window.electronAPI.refocus === 'function') {
  const originalAlert = window.alert;
  window.alert = (message) => {
    originalAlert(message);
    window.electronAPI.refocus();
  };

  const originalConfirm = window.confirm;
  window.confirm = (message) => {
    const result = originalConfirm(message);
    window.electronAPI.refocus();
    return result;
  };

  const originalPrompt = window.prompt;
  window.prompt = (message, defaultValue) => {
    const result = originalPrompt(message, defaultValue);
    window.electronAPI.refocus();
    return result;
  };

  // Escuchador global de respaldo: re-enfocar la ventana si el usuario hace clic en un input
  document.addEventListener('click', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
      window.electronAPI.refocus();
    }
  });
}

const root = ReactDOM.createRoot(document.getElementById('root'))

if (FALTA_CONFIG_PRUEBAS) {
  // Ambiente de pruebas sin configurar: no se conecta a ninguna base (ni a producción).
  root.render(
    <div style={{ padding: '40px', fontFamily: 'sans-serif', maxWidth: '640px', margin: '0 auto' }}>
      <h2>Ambiente de PRUEBAS sin configurar</h2>
      <p>
        Pega el <code>firebaseConfig</code> del proyecto de pruebas en <code>src/config/firebaseConfigs.js</code> (constante <code>pruebas</code>).
      </p>
      <p>Por seguridad, este ambiente nunca usa la base de producción.</p>
    </div>
  )
} else {
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
}

