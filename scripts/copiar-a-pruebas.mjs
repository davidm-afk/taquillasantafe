// Copia un respaldo de producción a la base de PRUEBAS, anonimizando datos de clientes.
// Nunca escribe en producción: se niega si la base destino es la de producción.
//
// Uso:  npm run copiar-a-pruebas                                  (usa el respaldo más reciente)
//       npm run copiar-a-pruebas -- --respaldo respaldos/produccion_2026-12-03_2300
//       npm run copiar-a-pruebas -- --dias-ventas 90               (solo ventas de los últimos 90 días)
//       npm run copiar-a-pruebas -- --sin-limpiar                  (no borra lo que ya haya en pruebas)
//
// Por defecto, antes de copiar BORRA el contenido de la base de pruebas, para que quede
// como espejo de producción (sin productos sembrados ni ventas de prueba viejas).
// No toca los usuarios de pruebas ni copia responsivas (waivers) de clientes reales.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { collection, doc, getDocs, writeBatch, terminate } from 'firebase/firestore';
import { COLECCIONES_COPIA as COLECCIONES, CONFIGS, conectar, revivir, leerArg, iniciarSesionScript } from './lib-respaldo.mjs';

if (!CONFIGS.pruebas) {
  console.error('Falta la configuración de pruebas en src/config/firebaseConfigs.js. No se copió nada.');
  process.exit(1);
}
if (CONFIGS.pruebas.projectId === CONFIGS.produccion.projectId) {
  console.error('La configuración de pruebas apunta al proyecto de PRODUCCIÓN. No se copió nada.');
  process.exit(1);
}

const ultimoRespaldo = () => {
  if (!existsSync('respaldos')) return null;
  const carpetas = readdirSync('respaldos').filter(n => n.startsWith('produccion_')).sort();
  return carpetas.length ? join('respaldos', carpetas[carpetas.length - 1]) : null;
};

const carpeta = leerArg('respaldo') || ultimoRespaldo();
if (!carpeta || !existsSync(join(carpeta, 'manifiesto.json'))) {
  console.error('No encontré un respaldo de producción. Corre primero: npm run respaldo');
  process.exit(1);
}
const diasVentas = leerArg('dias-ventas') ? parseInt(leerArg('dias-ventas'), 10) : null;

// Datos personales de clientes: se reemplazan por valores ficticios en la base de pruebas.
const anonimizarReservacion = (data, n) => ({
  ...data,
  cliente: data.cliente ? `Cliente ${n}` : data.cliente,
  festejado: data.festejado ? `Festejado ${n}` : data.festejado,
  telefono: data.telefono ? `55${String(n).padStart(8, '0')}` : data.telefono,
  email: data.email ? `cliente${n}@ejemplo.com` : data.email,
  codigoPostal: data.codigoPostal ? '00000' : data.codigoPostal,
});

const conexion = conectar('pruebas');
const { db, projectId } = conexion;
if (projectId === CONFIGS.produccion.projectId) {
  console.error('La conexión de pruebas apunta a producción. No se copió nada.');
  process.exit(1);
}

await iniciarSesionScript(conexion);

if (!process.argv.includes('--sin-limpiar')) {
  console.log(`Limpiando ${projectId} (pruebas) antes de copiar...`);
  for (const nombre of COLECCIONES) {
    const snap = await getDocs(collection(db, nombre));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const lote = writeBatch(db);
      snap.docs.slice(i, i + 400).forEach(d => lote.delete(d.ref));
      await lote.commit();
    }
    if (snap.size) console.log(`  ${nombre}: ${snap.size} documentos borrados`);
  }
}

console.log(`Copiando ${carpeta} -> ${projectId} (pruebas)`);

for (const nombre of COLECCIONES) {
  const archivo = join(carpeta, `${nombre}.json`);
  if (!existsSync(archivo)) continue;
  let docs = JSON.parse(readFileSync(archivo, 'utf8'));

  if (nombre === 'ventas' && diasVentas) {
    const limite = Date.now() - diasVentas * 24 * 60 * 60 * 1000;
    docs = docs.filter(d => typeof d.data.timestamp !== 'number' || d.data.timestamp >= limite);
  }

  let escritos = 0;
  for (let i = 0; i < docs.length; i += 400) {
    const lote = writeBatch(db);
    docs.slice(i, i + 400).forEach((d, j) => {
      let data = revivir(d.data, db);
      if (nombre === 'reservaciones') data = anonimizarReservacion(data, i + j + 1);
      if (nombre === 'ventas' && data.cliente) data = { ...data, cliente: { ...data.cliente, nombre: `Cliente ${i + j + 1}`, menores: [] } };
      lote.set(doc(db, nombre, d.id), data);
    });
    await lote.commit();
    escritos += Math.min(400, docs.length - i);
  }
  console.log(`  ${nombre}: ${escritos} documentos`);
}

console.log('Listo. Nombres, teléfonos y correos de clientes quedaron anonimizados.');
await terminate(db);
process.exit(0);
