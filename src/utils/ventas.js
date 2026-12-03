// Guardar ventas con folio consecutivo por área (T-000123, C-000045, E-000012).
// El contador vive en contadores/folio_{Area} y se incrementa en la MISMA transacción que
// guarda la venta: aunque dos cajas cobren al mismo tiempo, ningún folio se repite.
//
// Sin internet no se puede pedir el siguiente consecutivo: la venta se guarda en esta
// computadora con un folio provisional (T-SC-XXXXXX, "sin conexión") y se sube sola al volver
// la red. folioProvisional: true permite identificarlas después.
import { collection, doc, runTransaction, writeBatch } from 'firebase/firestore';
import { db } from '../config/firebase';
import { estaEnLinea } from './conexion';

export const PREFIJOS_FOLIO = { Taquilla: 'T', Cafeteria: 'C', Eventos: 'E' };

export const formatearFolio = (area, numero) => `${PREFIJOS_FOLIO[area] || 'V'}-${String(numero).padStart(6, '0')}`;

export const folioProvisional = (area, ahora = Date.now()) =>
  `${PREFIJOS_FOLIO[area] || 'V'}-SC-${ahora.toString(36).toUpperCase().slice(-6)}`;

const TIEMPO_MAXIMO_MS = 10000;

const conTiempoMaximo = (promesa, ms) => Promise.race([
  promesa,
  new Promise((_, rechazar) => setTimeout(() => rechazar(Object.assign(new Error('Tiempo agotado'), { code: 'unavailable' })), ms)),
]);

// Guarda la venta con su folio. `extra(op, ventaRef, folio)` agrega más escrituras a la misma
// operación (marcar el waiver como atendido, agregar el abono a la reservación...); `op` tiene
// set/update tanto en línea (transacción) como sin conexión (lote).
// Devuelve { ventaId, folio, provisional }.
export const guardarVentaConFolio = async (area, ventaData, extra) => {
  const ventaRef = doc(collection(db, 'ventas'));
  const datosCon = (f, numero, provisional) => ({
    ...(typeof ventaData === 'function' ? ventaData(f) : ventaData),
    folio: f, folioNumero: numero, folioProvisional: provisional,
  });

  if (estaEnLinea()) {
    try {
      const contadorRef = doc(db, 'contadores', `folio_${area}`);
      const folio = await conTiempoMaximo(runTransaction(db, async (tx) => {
        const snap = await tx.get(contadorRef);
        const numero = (snap.exists() ? (parseInt(snap.data().ultimo) || 0) : 0) + 1;
        const f = formatearFolio(area, numero);
        tx.set(contadorRef, { area, ultimo: numero, actualizado: Date.now() });
        tx.set(ventaRef, datosCon(f, numero, false));
        if (extra) extra(tx, ventaRef, f);
        return f;
      }), TIEMPO_MAXIMO_MS);
      return { ventaId: ventaRef.id, folio, provisional: false };
    } catch (err) {
      // Solo si es falta de conexión se sigue sin conexión; cualquier otro error se reporta.
      if (err?.code !== 'unavailable' && err?.code !== 'failed-precondition') throw err;
      console.warn('Sin conexión al guardar la venta; se guarda con folio provisional.', err);
    }
  }

  // Sin conexión: se guarda en esta computadora (misma referencia de venta, así nunca hay dos).
  const f = folioProvisional(area);
  const lote = writeBatch(db);
  lote.set(ventaRef, datosCon(f, null, true));
  if (extra) extra(lote, ventaRef, f);
  lote.commit().catch(err => console.error('Error al subir la venta guardada sin conexión:', err));
  return { ventaId: ventaRef.id, folio: f, provisional: true };
};
