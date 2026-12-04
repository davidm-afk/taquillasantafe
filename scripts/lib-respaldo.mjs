// Utilidades compartidas por los scripts de respaldo y copia.
import { initializeApp } from 'firebase/app';
import { getFirestore, Timestamp, GeoPoint, DocumentReference, Bytes, doc, getDoc } from 'firebase/firestore';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import readline from 'node:readline';
import { produccion, pruebas } from '../src/config/firebaseConfigs.js';

// Colecciones que usa la app (el SDK web no puede listarlas solo). El respaldo las guarda todas.
export const COLECCIONES = [
  'productos', 'ventas', 'reservaciones', 'cajas', 'inventario', 'configuracion', 'contadores',
  'cuentasAbiertas', 'waivers', 'waiverFirmas', 'usuarios', 'alias', 'proveedores', 'pedidos', 'pases', 'visitasPase',
];
// Las que se copian de producción a pruebas. Usuarios y cuentas NO (cada base tiene los suyos)
// ni las responsivas (datos personales y firmas de clientes y menores).
export const COLECCIONES_COPIA = ['productos', 'ventas', 'reservaciones', 'cajas', 'inventario', 'configuracion', 'contadores'];

export const CONFIGS = { produccion, pruebas };

export const conectar = (ambiente) => {
  const config = CONFIGS[ambiente];
  if (!config) {
    throw new Error(`No hay configuración para el ambiente "${ambiente}" en src/config/firebaseConfigs.js`);
  }
  const app = initializeApp(config, `script-${ambiente}`);
  return { app, db: getFirestore(app), projectId: config.projectId };
};

// Pregunta en la terminal; con oculto=true no muestra lo que se escribe (contraseñas).
export const preguntar = (texto, oculto = false) => new Promise((resolver) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (oculto) {
    rl._writeToOutput = (s) => { if (s.includes(texto)) rl.output.write(texto); };
  }
  rl.question(texto, (respuesta) => {
    rl.close();
    if (oculto) process.stdout.write('\n');
    resolver(respuesta);
  });
});

// Con las reglas de seguridad publicadas, los scripts necesitan la sesión de un Admin.
// Toma SKYZONE_USUARIO y SKYZONE_CONTRASENA del ambiente o los pregunta en la terminal.
// Enter sin usuario = seguir sin sesión (solo funciona si esa base aún no tiene reglas).
export const iniciarSesionScript = async ({ app, db }) => {
  let usuario = process.env.SKYZONE_USUARIO || '';
  let contrasena = process.env.SKYZONE_CONTRASENA || '';
  if (!usuario && process.stdin.isTTY) {
    usuario = (await preguntar('Usuario Admin (Enter para seguir sin sesión): ')).trim().toLowerCase();
  }
  if (!usuario) return null;
  if (!contrasena) contrasena = await preguntar('Contraseña: ', true);
  const alias = await getDoc(doc(db, 'alias', usuario));
  if (!alias.exists()) throw new Error(`El usuario "${usuario}" no existe en esta base.`);
  const cred = await signInWithEmailAndPassword(getAuth(app), alias.data().email, contrasena);
  console.log(`Sesión iniciada como ${usuario}.`);
  return cred.user;
};

// Convierte tipos especiales de Firestore a JSON plano (y de regreso), para no perder datos.
export const serializar = (valor) => {
  if (valor instanceof Timestamp) return { __tipo: 'timestamp', seconds: valor.seconds, nanoseconds: valor.nanoseconds };
  if (valor instanceof GeoPoint) return { __tipo: 'geopoint', latitude: valor.latitude, longitude: valor.longitude };
  if (valor instanceof DocumentReference) return { __tipo: 'ref', path: valor.path };
  if (valor instanceof Bytes) return { __tipo: 'bytes', base64: valor.toBase64() };
  if (Array.isArray(valor)) return valor.map(serializar);
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, serializar(v)]));
  }
  return valor;
};

export const revivir = (valor, db) => {
  if (Array.isArray(valor)) return valor.map(v => revivir(v, db));
  if (valor && typeof valor === 'object') {
    switch (valor.__tipo) {
      case 'timestamp': return new Timestamp(valor.seconds, valor.nanoseconds);
      case 'geopoint': return new GeoPoint(valor.latitude, valor.longitude);
      case 'ref': return doc(db, valor.path);
      case 'bytes': return Bytes.fromBase64String(valor.base64);
      default:
        return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, revivir(v, db)]));
    }
  }
  return valor;
};

export const leerArg = (nombre, porDefecto = null) => {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : porDefecto;
};
