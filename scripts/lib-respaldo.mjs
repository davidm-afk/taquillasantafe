// Utilidades compartidas por los scripts de respaldo y copia.
import { initializeApp } from 'firebase/app';
import { getFirestore, Timestamp, GeoPoint, DocumentReference, Bytes, doc } from 'firebase/firestore';
import { produccion, pruebas } from '../src/config/firebaseConfigs.js';

// Colecciones que usa la app (el SDK web no puede listarlas solo).
export const COLECCIONES = ['productos', 'ventas', 'reservaciones', 'cajas', 'inventario'];

export const CONFIGS = { produccion, pruebas };

export const conectar = (ambiente) => {
  const config = CONFIGS[ambiente];
  if (!config) {
    throw new Error(`No hay configuración para el ambiente "${ambiente}" en src/config/firebaseConfigs.js`);
  }
  const app = initializeApp(config, `script-${ambiente}`);
  return { db: getFirestore(app), projectId: config.projectId };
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
