// Escrituras del inventario diario (documento inventario/{fecha}).
import { doc, collection, query, where, orderBy, limit, getDocs, runTransaction } from 'firebase/firestore';
import { db } from '../config/firebase';
import { nombresInsumos, filaInicial, aplicarSurtido } from '../data/insumos';

// Aplica cambios a varias filas del día dentro de una transacción. Si el día aún no existe,
// se crea a partir del final del día anterior (igual que al vender).
export const actualizarDia = async (fecha, cambios, movimiento) => {
  const ref = doc(db, 'inventario', fecha);
  const prevSnap = await getDocs(query(collection(db, 'inventario'), where('fecha', '<', fecha), orderBy('fecha', 'desc'), limit(1)));
  const previos = prevSnap.empty ? {} : (prevSnap.docs[0].data().productos || {});
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists() ? snap.data() : { fecha, productos: {} };
    const productos = { ...(data.productos || {}) };
    if (!snap.exists()) nombresInsumos(previos).forEach(n => { productos[n] = filaInicial(previos[n]); });
    Object.entries(cambios).forEach(([nombre, fn]) => { productos[nombre] = fn(productos[nombre] || filaInicial(null)); });
    const movimientos = [...(data.movimientos || []), { ...movimiento, fecha: Date.now() }];
    tx.set(ref, { ...data, fecha, productos, movimientos });
  });
};


// Suma mercancía recibida al inventario del día. items: [{ insumo, cantidad }].
export const registrarSurtido = (fecha, items, por, nota = '') => {
  const validos = items.filter(i => i.insumo && (parseInt(i.cantidad) || 0) > 0);
  const cambios = {};
  validos.forEach(i => {
    const anterior = cambios[i.insumo];
    cambios[i.insumo] = (fila) => aplicarSurtido(anterior ? anterior(fila) : fila, i.cantidad);
  });
  return actualizarDia(fecha, cambios, {
    tipo: 'surtido', por: por || 'Desconocido', nota: String(nota || '').trim(),
    detalle: validos.map(i => ({ insumo: i.insumo, cantidad: parseInt(i.cantidad) })),
  });
};

// Existencias (final) del día más reciente hasta `fecha`. { insumo: final }
export const existenciasAl = async (fecha) => {
  const snap = await getDocs(query(collection(db, 'inventario'), where('fecha', '<=', fecha), orderBy('fecha', 'desc'), limit(1)));
  if (snap.empty) return {};
  const productos = snap.docs[0].data().productos || {};
  return Object.fromEntries(Object.entries(productos).map(([n, fila]) => [n, parseInt(fila?.final) || 0]));
};
