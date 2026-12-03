// Guardar ventas con folio consecutivo por área (T-000123, C-000045, E-000012).
// El contador vive en contadores/folio_{Area} y se incrementa en la MISMA transacción que
// guarda la venta: aunque dos cajas cobren al mismo tiempo, ningún folio se repite.
import { collection, doc, runTransaction } from 'firebase/firestore';
import { db } from '../config/firebase';

export const PREFIJOS_FOLIO = { Taquilla: 'T', Cafeteria: 'C', Eventos: 'E' };

export const formatearFolio = (area, numero) => `${PREFIJOS_FOLIO[area] || 'V'}-${String(numero).padStart(6, '0')}`;

// Guarda la venta con su folio. `extra(tx, ventaRef, folio)` permite agregar más escrituras a la
// misma transacción (marcar el waiver como atendido, agregar el abono a la reservación...).
// Devuelve { ventaId, folio }.
export const guardarVentaConFolio = async (area, ventaData, extra) => {
  const ventaRef = doc(collection(db, 'ventas'));
  const contadorRef = doc(db, 'contadores', `folio_${area}`);
  const folio = await runTransaction(db, async (tx) => {
    const snap = await tx.get(contadorRef);
    const numero = (snap.exists() ? (parseInt(snap.data().ultimo) || 0) : 0) + 1;
    const f = formatearFolio(area, numero);
    tx.set(contadorRef, { area, ultimo: numero, actualizado: Date.now() });
    const datos = typeof ventaData === 'function' ? ventaData(f) : ventaData;
    tx.set(ventaRef, { ...datos, folio: f, folioNumero: numero });
    if (extra) extra(tx, ventaRef, f);
    return f;
  });
  return { ventaId: ventaRef.id, folio };
};
