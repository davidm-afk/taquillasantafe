// Abonos de eventos y su venta en el corte de caja: siempre se guardan y se borran JUNTOS.
// Antes eran dos escrituras separadas: si fallaba la segunda quedaba un abono sin venta (y al
// reintentar, duplicado); borrar un abono no lo quitaba del corte; y dos personas abonando al
// mismo evento a la vez perdían uno (se reescribía la lista completa de abonos).
import {
  collection, doc, getDoc, getDocs, query, where, writeBatch, arrayUnion, arrayRemove,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { guardarVentaConFolio } from './ventas';
import { invalidarResumen } from './metricas';
import { descripcionCobro } from '../data/cobrosEventos';

const descripcionLegacy = (folio) => `Anticipo/Abono - Folio ${folio}`;

// Guarda el abono en la reservación y su venta en una sola transacción. El folio del abono es el
// folio consecutivo de su venta (E-000123). Devuelve el abono guardado.
export const registrarAbonoConVenta = async ({ reservacion, abono, venta, tipo = 'Abono' }) => {
  let abonoGuardado = null;
  await guardarVentaConFolio('Eventos', (folio) => ({
    ...venta,
    // "Anticipo · Laura Méndez · Evento 12/12/26" (ya no lleva el folio; el folio va en abonoFolio).
    productos: descripcionCobro(tipo, reservacion.cliente, reservacion.fecha),
    tipoCobro: tipo,
    evento: { cliente: reservacion.cliente || '', fecha: reservacion.fecha || '', vendedor: reservacion.vendedor || '' },
    reservacionId: reservacion.id,
    abonoFolio: folio,
    cliente: reservacion.cliente || '',
  }), (tx, ventaRef, folio) => {
    abonoGuardado = { ...abono, folio, ventaId: ventaRef.id, tipo };
    // arrayUnion agrega sin reescribir la lista: no se pierden abonos de otra caja.
    tx.update(doc(db, 'reservaciones', reservacion.id), { abonos: arrayUnion(abonoGuardado) });
  });
  return abonoGuardado;
};

// Ids de las ventas de un abono: la ligada (abonos nuevos) o, en abonos viejos, la venta cuya
// descripción es exactamente "Anticipo/Abono - Folio X".
const ventasDeAbono = async (abono) => {
  if (abono.ventaId) return [abono.ventaId];
  const q = query(collection(db, 'ventas'), where('productos', '==', descripcionLegacy(abono.folio)));
  return (await getDocs(q)).docs.map(d => d.id);
};

// Borra un abono de la reservación y su venta del corte, en un solo paso.
// Devuelve cuántas ventas se borraron (0 si era un abono viejo sin venta encontrada).
export const eliminarAbonoYVenta = async ({ reservacionId, abono }) => {
  const ventaIds = await ventasDeAbono(abono);
  // Fechas de esas ventas, para que las métricas de esos días se vuelvan a calcular.
  const fechas = (await Promise.all(ventaIds.map(id => getDoc(doc(db, 'ventas', id)).catch(() => null))))
    .map(s => (s && s.exists() ? s.data().timestamp : null));
  const lote = writeBatch(db);
  lote.update(doc(db, 'reservaciones', reservacionId), { abonos: arrayRemove(abono) });
  ventaIds.forEach(id => lote.delete(doc(db, 'ventas', id)));
  await lote.commit();
  fechas.forEach(ts => invalidarResumen(ts));
  return ventaIds.length;
};

// Folio del abono al que corresponde una venta de Eventos (o null si no es un abono).
export const folioDeVenta = (venta) => {
  if (venta.abonoFolio) return venta.abonoFolio;
  const m = /^Anticipo\/Abono - Folio (\S+)/.exec(venta.productos || '');
  return m ? m[1] : null;
};

// Los folios viejos traen la fecha del evento: "01122026-20122026-720" → evento 2026-12-20.
export const fechaEventoDeFolio = (folio) => {
  const m = /^\d{8}-(\d{2})(\d{2})(\d{4})-/.exec(folio || '');
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

// Datos de la reservación de un cobro de Eventos (para mostrar tipo, cliente y fecha del evento).
// Ventas viejas sin reservacionId: se busca solo entre las reservaciones de la fecha del folio.
export const reservacionDeVenta = async (venta) => {
  if (venta.reservacionId) {
    const snap = await getDoc(doc(db, 'reservaciones', venta.reservacionId));
    return snap.exists() ? snap.data() : null;
  }
  const folio = folioDeVenta(venta);
  const fecha = fechaEventoDeFolio(folio);
  if (!fecha) return null;
  const snap = await getDocs(query(collection(db, 'reservaciones'), where('fecha', '==', fecha)));
  const r = snap.docs.find(d => (d.data().abonos || []).some(a => a.folio === folio));
  return r ? r.data() : null;
};

// Busca la reservación y el abono que corresponden a una venta de abono.
export const buscarAbonoDeVenta = async (venta) => {
  const folio = folioDeVenta(venta);
  if (!folio) return null;
  if (venta.reservacionId) {
    const snap = await getDoc(doc(db, 'reservaciones', venta.reservacionId));
    const abono = snap.exists() ? (snap.data().abonos || []).find(a => a.folio === folio) : null;
    return abono ? { reservacionId: snap.id, cliente: snap.data().cliente, abono } : null;
  }
  // Ventas viejas sin reservacionId: se busca el folio entre las reservaciones.
  const todas = await getDocs(collection(db, 'reservaciones'));
  for (const r of todas.docs) {
    const abono = (r.data().abonos || []).find(a => a.folio === folio);
    if (abono) return { reservacionId: r.id, cliente: r.data().cliente, abono };
  }
  return null;
};

// Borra una venta de abono desde el panel de Admin quitando también el abono de su reservación.
export const eliminarVentaDeAbono = async (venta, encontrado) => {
  const lote = writeBatch(db);
  lote.delete(doc(db, 'ventas', venta.id));
  if (encontrado) {
    lote.update(doc(db, 'reservaciones', encontrado.reservacionId), { abonos: arrayRemove(encontrado.abono) });
  }
  await lote.commit();
  invalidarResumen(venta.timestamp);
};
