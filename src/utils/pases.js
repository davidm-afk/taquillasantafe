// Pases anuales con Firebase.
//   pases/{folio}        -> datos del titular, contratación, vigencia, estado, visitas
//   visitasPase/{id}     -> cada visita (mismo id que su venta de $0)
// Cada visita se guarda como venta de $0 de Taquilla: lleva folio T-…, imprime ticket con la
// hora de salida, aparece en Invitados activos y en Reimprimir, y no cambia el dinero del corte.
import { collection, doc, getDoc, getDocs, increment, limit, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from '../config/firebase';
import { guardarVentaConFolio } from './ventas';
import { esperarEscritura } from './conexion';
import { coincideBusqueda, terminosBusqueda } from '../data/waiver';
import { fechaLocal } from '../data/metricas';

export const NOMBRE_VISITA = 'Pase anual - visita';

export const buscarPasePorFolio = async (folio) => {
  const snap = await getDoc(doc(db, 'pases', folio));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

export const buscarPasesPorNombre = async (texto) => {
  const terminos = terminosBusqueda(texto);
  if (!terminos.length) return [];
  const principal = [...terminos].sort((a, b) => b.length - a.length)[0];
  const snap = await getDocs(query(collection(db, 'pases'), where('busqueda', 'array-contains', principal), limit(30)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => coincideBusqueda(p, terminos))
    .sort((a, b) => a.titular.localeCompare(b.titular));
};

// Registro por primera vez. `datos` viene de validarPase.
export const registrarPase = async (datos, quien) => {
  const ref = doc(db, 'pases', datos.folio);
  const existe = await getDoc(ref).catch(() => null);
  if (existe?.exists()) throw Object.assign(new Error('pase/existe'), { code: 'pase/existe' });
  const pase = {
    ...datos, estado: 'activo', visitas: 0, ultimaVisita: null, ultimaVisitaDia: null,
    creado: Date.now(), creadoPor: quien?.nombre || '',
  };
  await esperarEscritura(setDoc(ref, pase));
  return { id: datos.folio, ...pase };
};

export const actualizarPase = (folio, cambios, quien) =>
  updateDoc(doc(db, 'pases', folio), { ...cambios, modificado: Date.now(), modificadoPor: quien?.nombre || '' });

// Registra la visita. exitTimestamp: hora de salida (o null). autorizo: Admin que permitió una
// segunda visita en el día. Devuelve { folio } de la venta.
export const registrarVisita = async (pase, { exitTimestamp, user, autorizo = null }) => {
  const ahora = Date.now();
  const hoy = fechaLocal(ahora);
  const item = { nombre: NOMBRE_VISITA, precio: 0, qty: 1, categoria: 'Entradas', isEntrada: true, incCalcetas: 0, duration: 0, area: 'Taquilla' };
  const exit = exitTimestamp ? new Date(exitTimestamp) : null;
  const venta = {
    area: 'Taquilla',
    cajero: user?.nombre || 'Taquilla',
    cajeroUid: user?.uid || null,
    total: 0,
    metodoPago: 'Pase anual',
    tipoTarjeta: null,
    pagoEfectivo: 0, pagoTarjeta: 0, pagoAmex: 0, pagoVisa: 0, pagoMastercard: 0, pagoTransferencia: 0,
    cart: [item],
    entradas: `1x ${NOMBRE_VISITA} ($0)`,
    adicionales: 'Ninguno',
    cliente: { nombre: pase.titular, paseFolio: pase.folio, waiverId: pase.waiverId || null, menores: [] },
    sinWaiver: !pase.waiverId,
    pase: { folio: pase.folio, titular: pase.titular },
    exitHour: exit ? exit.getHours() : null,
    exitMinute: exit ? exit.getMinutes() : null,
    exitTimestamp: exitTimestamp || null,
    fecha: new Date(ahora).toISOString(),
    timestamp: ahora,
    ...(autorizo ? { segundaVisitaAutorizadaPor: autorizo } : {}),
  };
  return guardarVentaConFolio('Taquilla', venta, (op, ventaRef, folio) => {
    op.update(doc(db, 'pases', pase.folio), { visitas: increment(1), ultimaVisita: ahora, ultimaVisitaDia: hoy });
    op.set(doc(db, 'visitasPase', ventaRef.id), {
      folioPase: pase.folio, titular: pase.titular, fecha: hoy, timestamp: ahora,
      ventaId: ventaRef.id, folioVenta: folio, exitTimestamp: exitTimestamp || null,
      cajero: user?.nombre || '', ...(autorizo ? { autorizo } : {}),
    });
  });
};

export const visitasDePase = async (folio) => {
  const snap = await getDocs(query(collection(db, 'visitasPase'), where('folioPase', '==', folio)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.timestamp - a.timestamp);
};
