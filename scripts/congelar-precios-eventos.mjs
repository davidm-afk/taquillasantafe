// Congela el precio de las reservaciones que todavía no lo tienen (eventos creados antes de
// la versión que congela precios). Usa el catálogo y precios ACTUALES, que son los que el
// personal ve hoy, así que ningún total cambia al aplicarlo; a partir de ahí ya no cambian
// aunque se modifique el catálogo.
//
// Uso:  npm run congelar-precios                                  (revisa pruebas, no escribe)
//       npm run congelar-precios -- --aplicar                     (escribe en pruebas)
//       npm run congelar-precios -- --ambiente produccion          (revisa producción, no escribe)
//       npm run congelar-precios -- --ambiente produccion --aplicar --confirmo-produccion
import { collection, getDocs, getDoc, doc, writeBatch, terminate } from 'firebase/firestore';
import { conectar, leerArg, iniciarSesionScript } from './lib-respaldo.mjs';
import { congelarPrecios, calcularTotalVenta } from '../src/pages/eventos/calculos.js';

const ambiente = leerArg('ambiente', 'pruebas');
const aplicar = process.argv.includes('--aplicar');
if (aplicar && ambiente === 'produccion' && !process.argv.includes('--confirmo-produccion')) {
  console.error('Para escribir en producción agrega --confirmo-produccion (y haz antes npm run respaldo).');
  process.exit(1);
}

const conexion = conectar(ambiente);
const { db, projectId } = conexion;
await iniciarSesionScript(conexion);
const productos = (await getDocs(collection(db, 'productos'))).docs.map(d => ({ id: d.id, ...d.data() }));
const catalogo = productos.filter(p => p.area === 'Eventos');
const configSnap = await getDoc(doc(db, 'configuracion', 'precios'));
const precios = configSnap.exists() ? configSnap.data() : null;
const reservas = (await getDocs(collection(db, 'reservaciones'))).docs.map(d => ({ id: d.id, ...d.data() }));

const pendientes = reservas.filter(r => !r.preciosCongelados);
let sumaAntes = 0, sumaDespues = 0;
const cambios = pendientes.map(r => {
  const preciosCongelados = congelarPrecios(r, catalogo, precios);
  const antes = calcularTotalVenta(r, catalogo, precios);
  const despues = calcularTotalVenta({ ...r, preciosCongelados }, catalogo, precios);
  sumaAntes += antes; sumaDespues += despues;
  return { id: r.id, preciosCongelados, costoTotal: despues, cambia: antes !== despues };
});

console.log(`${projectId} (${ambiente}) | reservaciones: ${reservas.length} | sin congelar: ${pendientes.length}`);
console.log(`Suma de totales antes: $${sumaAntes.toLocaleString('es-MX')} | después: $${sumaDespues.toLocaleString('es-MX')}`);
const distintos = cambios.filter(c => c.cambia);
if (distintos.length) {
  console.error(`ALTO: ${distintos.length} reservaciones cambiarían de total. No se escribió nada.`);
  process.exit(1);
}

if (!aplicar) {
  console.log('Revisión solamente (sin --aplicar no se escribe nada).');
} else {
  for (let i = 0; i < cambios.length; i += 400) {
    const lote = writeBatch(db);
    cambios.slice(i, i + 400).forEach(c => lote.update(doc(db, 'reservaciones', c.id), {
      preciosCongelados: c.preciosCongelados, costoTotal: c.costoTotal,
    }));
    await lote.commit();
  }
  console.log(`Listo: ${cambios.length} reservaciones con precio congelado.`);
}
await terminate(db);
process.exit(0);
