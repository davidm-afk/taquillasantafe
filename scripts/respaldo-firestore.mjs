// Respaldo de Firestore a archivos JSON. SOLO LEE: no modifica la base.
//
// Uso:  npm run respaldo                      (respalda producción)
//       npm run respaldo -- --origen pruebas  (respalda la base de pruebas)
//
// Ojo: lee TODOS los documentos, y cada uno cuenta como lectura en la cuota de Firebase.
// Córrelo con el parque cerrado. El resultado queda en /respaldos (fuera de git):
// contiene datos personales de clientes, guárdalo en un lugar seguro.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { collection, getDocs, terminate } from 'firebase/firestore';
import { COLECCIONES, conectar, serializar, leerArg, iniciarSesionScript } from './lib-respaldo.mjs';

const origen = leerArg('origen', 'produccion');
const conexion = conectar(origen);
const { db, projectId } = conexion;
await iniciarSesionScript(conexion);

const pad = (n) => String(n).padStart(2, '0');
const ahora = new Date();
const sello = `${ahora.getFullYear()}-${pad(ahora.getMonth() + 1)}-${pad(ahora.getDate())}_${pad(ahora.getHours())}${pad(ahora.getMinutes())}`;
const carpeta = join('respaldos', `${origen}_${sello}`);
mkdirSync(carpeta, { recursive: true });

console.log(`Respaldando ${projectId} (${origen}) en ${carpeta}`);
const manifiesto = { origen, projectId, fecha: ahora.toISOString(), colecciones: {} };

for (const nombre of COLECCIONES) {
  const snap = await getDocs(collection(db, nombre));
  const docs = snap.docs.map(d => ({ id: d.id, data: serializar(d.data()) }));
  writeFileSync(join(carpeta, `${nombre}.json`), JSON.stringify(docs, null, 2));
  manifiesto.colecciones[nombre] = docs.length;
  console.log(`  ${nombre}: ${docs.length} documentos`);
}

writeFileSync(join(carpeta, 'manifiesto.json'), JSON.stringify(manifiesto, null, 2));
const total = Object.values(manifiesto.colecciones).reduce((a, b) => a + b, 0);
console.log(`Listo: ${total} documentos (${total} lecturas).`);

await terminate(db);
process.exit(0);
