import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { FALTA_CONFIG_PRUEBAS } from './config/firebase'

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

