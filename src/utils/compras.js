// Costos de insumos, proveedores y pedidos (Admin › Compras).
//   configuracion/costos  -> { insumos: { nombre: costoUnitario } }
//   proveedores/{id}      -> { nombre, contacto, telefono, correo, notas, insumos: [] }
//   pedidos/{id}          -> { proveedorId, proveedorNombre, estado, items, total, ... }
import { addDoc, collection, deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { registrarSurtido } from './inventario';
import { costosDeRecepcion, totalPedido } from '../data/compras';
import { fechaLocal } from '../data/metricas';

export const guardarCostos = (insumos, quien) =>
  setDoc(doc(db, 'configuracion', 'costos'), { insumos, actualizado: Date.now(), actualizadoPor: quien || '' }, { merge: true });

export const guardarProveedor = ({ id, ...datos }) => {
  const limpio = { ...datos, nombre: datos.nombre.trim(), actualizado: Date.now() };
  return id ? updateDoc(doc(db, 'proveedores', id), limpio) : addDoc(collection(db, 'proveedores'), { ...limpio, creado: Date.now() });
};
export const borrarProveedor = (id) => deleteDoc(doc(db, 'proveedores', id));

export const guardarPedido = ({ id, ...datos }, quien) => {
  const items = (datos.items || []).filter(i => i.insumo && (parseFloat(i.cantidad) || 0) > 0)
    .map(i => ({ insumo: i.insumo, cantidad: parseFloat(i.cantidad) || 0, costoUnitario: parseFloat(i.costoUnitario) || 0 }));
  const limpio = { ...datos, items, total: totalPedido(items), actualizado: Date.now(), actualizadoPor: quien || '' };
  return id ? updateDoc(doc(db, 'pedidos', id), limpio) : addDoc(collection(db, 'pedidos'), { ...limpio, estado: 'borrador', creado: Date.now() });
};

export const marcarPedido = (id, estado, extra = {}) =>
  updateDoc(doc(db, 'pedidos', id), { estado, [`${estado}En`]: Date.now(), ...extra });

// Recibir: suma lo recibido al inventario de hoy y actualiza el costo de cada insumo.
// recibidos: [{ insumo, cantidad, costoUnitario, recibido }]
export const recibirPedido = async (pedido, recibidos, costosActuales, quien) => {
  const hoy = fechaLocal(Date.now());
  await registrarSurtido(hoy, recibidos.map(i => ({ insumo: i.insumo, cantidad: i.recibido })), quien, `Pedido a ${pedido.proveedorNombre}`);
  const nuevos = costosDeRecepcion(recibidos);
  if (Object.keys(nuevos).length) await guardarCostos({ ...costosActuales, ...nuevos }, quien);
  await marcarPedido(pedido.id, 'recibido', {
    items: recibidos.map(i => ({ insumo: i.insumo, cantidad: parseFloat(i.cantidad) || 0, recibido: parseFloat(i.recibido) || 0, costoUnitario: parseFloat(i.costoUnitario) || 0 })),
    totalRecibido: recibidos.reduce((s, i) => s + (parseFloat(i.recibido) || 0) * (parseFloat(i.costoUnitario) || 0), 0),
    recibidoPor: quien || '',
  });
};
