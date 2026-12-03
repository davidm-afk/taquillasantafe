import { initializeApp } from "firebase/app";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getFirestore } from "firebase/firestore";
import { getAuth, initializeAuth, inMemoryPersistence } from "firebase/auth";
import { produccion, pruebas } from "./firebaseConfigs";

// Elección de ambiente:
// 1. VITE_APP_ENV ('produccion' | 'pruebas') manda si está definida.
// 2. `npm run dev` y las vistas previas de Vercel usan pruebas.
// 3. Cualquier otro build (el deploy de producción en Vercel) usa producción, igual que antes.
const ambienteForzado = import.meta.env.VITE_APP_ENV;
export const AMBIENTE = ambienteForzado === 'produccion' || ambienteForzado === 'pruebas'
  ? ambienteForzado
  : (import.meta.env.DEV || import.meta.env.VITE_VERCEL_ENV === 'preview') ? 'pruebas' : 'produccion';

export const ES_PRUEBAS = AMBIENTE === 'pruebas';

// Si el ambiente es pruebas pero falta su configuración, NO se conecta a nada
// (main.jsx muestra un aviso). Nunca se usa producción como respaldo.
export const FALTA_CONFIG_PRUEBAS = ES_PRUEBAS && !pruebas;

const config = ES_PRUEBAS ? pruebas : produccion;
const app = FALTA_CONFIG_PRUEBAS ? null : initializeApp(config);
// Caché persistente (IndexedDB) compartida entre pestañas: sin internet la app sigue leyendo
// catálogo, cuentas y clientes de la última vez, y las ventas se guardan en esta computadora
// y se suben solas al volver la conexión (también si se recarga la página mientras tanto).
export const db = app
  ? initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
  : null;

// Inicio de sesión (Firebase Authentication). La sesión queda guardada en esta computadora.
export const auth = app ? getAuth(app) : null;

// Segunda conexión, aparte de la sesión de esta caja: para que Admin cree cuentas (crear una
// cuenta en Firebase inicia sesión con ella) y para verificar la contraseña de un Admin que
// autoriza algo (arqueo) sin cerrar la sesión del cajero.
let appAltas = null;
let authAltas = null;
export const obtenerAuthAltas = () => {
  if (!authAltas && app) {
    appAltas = initializeApp(config, 'altas-de-usuarios');
    authAltas = initializeAuth(appAltas, { persistence: inMemoryPersistence });
  }
  return authAltas;
};
export const obtenerDbAltas = () => {
  obtenerAuthAltas();
  return appAltas ? getFirestore(appAltas) : null;
};
