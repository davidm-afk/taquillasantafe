// Pone al día las responsivas guardadas antes de la búsqueda de clientes: agrega el índice de
// búsqueda y los meses de cumpleaños, y mueve la firma a su propia colección (waiverFirmas).
// No cambia los datos del cliente. Se puede correr varias veces.
//
// Uso:  npm run actualizar-waivers                       (revisa pruebas, no escribe)
//       npm run actualizar-waivers -- --aplicar          (escribe en pruebas)
import { collection, doc, getDocs, writeBatch, deleteField, terminate } from 'firebase/firestore';
import { conectar, leerArg, iniciarSesionScript } from './lib-respaldo.mjs';
import { indiceBusqueda, mesesCumple } from '../src/data/waiver.js';

const ambiente = leerArg('ambiente', 'pruebas');
const aplicar = process.argv.includes('--aplicar');
if (aplicar && ambiente === 'produccion' && !process.argv.includes('--confirmo-produccion')) {
  console.error('Para escribir en producción agrega --confirmo-produccion (y haz antes npm run respaldo).');
  process.exit(1);
}
const conexion = conectar(ambiente);
const { db, projectId } = conexion;
await iniciarSesionScript(conexion);

const snap = await getDocs(collection(db, 'waivers'));
const pendientes = snap.docs.filter(d => {
  const w = d.data();
  return !Array.isArray(w.busqueda) || !Array.isArray(w.mesesCumple) || w.firmaPng !== undefined || w.visitas === undefined;
});
console.log(`${projectId} (${ambiente}) | responsivas: ${snap.size} | por actualizar: ${pendientes.length}`);

if (aplicar) {
  for (let i = 0; i < pendientes.length; i += 200) {
    const lote = writeBatch(db);
    pendientes.slice(i, i + 200).forEach(d => {
      const w = d.data();
      const cambios = {
        busqueda: indiceBusqueda(w.adulto, w.menores || []),
        mesesCumple: mesesCumple(w.adulto, w.menores || []),
      };
      if (w.visitas === undefined) cambios.visitas = w.estado === 'atendido' ? 1 : 0;
      if (w.firmaPng !== undefined) {
        lote.set(doc(db, 'waiverFirmas', d.id), { firmaPng: w.firmaPng, fecha: w.fecha || '', timestamp: w.timestamp || null });
        cambios.firmaPng = deleteField();
      }
      lote.update(d.ref, cambios);
    });
    await lote.commit();
  }
  console.log('Listo.');
} else if (pendientes.length) {
  console.log('Sin cambios (agrega --aplicar para escribir).');
}
await terminate(db);
process.exit(0);
