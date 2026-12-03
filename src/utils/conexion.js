// Estado de conexión con Firestore, compartido por toda la app.
// "En línea" = el navegador tiene red Y Firestore responde (un documento pequeño deja de venir
// de caché). Si se cae solo el internet pero no la red local, navigator.onLine sigue en true,
// por eso también se observa a Firestore.
import { doc, onSnapshot, waitForPendingWrites } from 'firebase/firestore';
import { db } from '../config/firebase';

let estado = { navegador: typeof navigator === 'undefined' ? true : navigator.onLine, firestore: true, subiendo: false };
const oyentes = new Set();
const avisar = () => oyentes.forEach(fn => fn({ ...estado, enLinea: estaEnLinea() }));

export const estaEnLinea = () => estado.navegador && estado.firestore;

export const suscribirConexion = (fn) => {
  oyentes.add(fn);
  fn({ ...estado, enLinea: estaEnLinea() });
  return () => oyentes.delete(fn);
};

let iniciado = false;
export const iniciarMonitorConexion = () => {
  if (iniciado || !db) return;
  iniciado = true;
  const subirPendientes = async () => {
    estado = { ...estado, subiendo: true }; avisar();
    try { await waitForPendingWrites(db); } catch (err) { console.error(err); }
    estado = { ...estado, subiendo: false }; avisar();
  };
  window.addEventListener('online', () => { estado = { ...estado, navegador: true }; avisar(); subirPendientes(); });
  window.addEventListener('offline', () => { estado = { ...estado, navegador: false }; avisar(); });
  // Documento público (se puede leer sin sesión, también en el login y el kiosco): solo sirve
  // para saber si hay comunicación con el servidor.
  onSnapshot(doc(db, 'publico', 'conexion'), { includeMetadataChanges: true }, (snap) => {
    const antes = estado.firestore;
    estado = { ...estado, firestore: !snap.metadata.fromCache };
    avisar();
    if (!antes && estado.firestore) subirPendientes();
  }, () => {});
};

// Espera una escritura, pero no más de `ms`. Con la caché persistente, la escritura ya quedó
// guardada en esta computadora y se sube sola cuando haya conexión: si tarda, no se bloquea la caja.
// Devuelve true si el servidor ya la confirmó, false si quedó en cola.
export const esperarEscritura = (promesa, ms = 8000) => Promise.race([
  promesa.then(() => true),
  new Promise(resolve => setTimeout(() => resolve(false), ms)),
]);
