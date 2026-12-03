// Cuentas abiertas de Cafetería compartidas entre cajas.
// Da el mismo "carrito" que CartContext (las pantallas no cambian), pero:
// - Las cuentas con nombre (mesas/clientes) se guardan en Firestore (colección cuentasAbiertas):
//   no se pierden al recargar y se ven al momento en todas las cajas de Cafetería.
// - "Principal" es la cuenta rápida de ESTA caja; se guarda en esta computadora (localStorage).
// - Al cobrar una cuenta con nombre (clearCart), la cuenta se cierra (se borra de abiertas).
import { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, where, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { CartContext, claveLinea } from './CartContext';
import { useAuth } from './AuthContext';

const CLAVE_LOCAL = 'skyzone_cuenta_principal';
const leerPrincipal = () => {
  try { return JSON.parse(localStorage.getItem(CLAVE_LOCAL)) || []; } catch { return []; }
};
// Firestore no acepta valores undefined: se limpian antes de guardar.
const limpiar = (items) => JSON.parse(JSON.stringify(items));

export const CuentasCompartidasProvider = ({ area = 'Cafeteria', children }) => {
  const { user } = useAuth();
  const [principal, setPrincipal] = useState(leerPrincipal);
  const [compartidas, setCompartidas] = useState({});
  const [activeCartId, setActiveCartId] = useState('default');

  useEffect(() => { localStorage.setItem(CLAVE_LOCAL, JSON.stringify(principal)); }, [principal]);

  useEffect(() => onSnapshot(query(collection(db, 'cuentasAbiertas'), where('area', '==', area)), (snap) => {
    const m = {};
    snap.docs.forEach(d => {
      const x = d.data();
      m[d.id] = { name: x.nombre, items: x.items || [], creada: x.creada || 0, creadaPor: x.creadaPor || '' };
    });
    setCompartidas(m);
  }, (err) => console.error('Error al escuchar cuentas abiertas:', err)), [area]);

  const carts = useMemo(() => {
    const ordenadas = Object.entries(compartidas).sort((a, b) => a[1].creada - b[1].creada);
    return { default: { name: 'Principal', items: principal }, ...Object.fromEntries(ordenadas) };
  }, [principal, compartidas]);

  // Si la cuenta activa se cobró o se borró en otra caja, se regresa a Principal.
  const activo = carts[activeCartId] ? activeCartId : 'default';
  const cart = carts[activo].items;

  const escribir = (id, items) => {
    if (id === 'default') { setPrincipal(items); return; }
    const datos = limpiar(items);
    setCompartidas(prev => (prev[id] ? { ...prev, [id]: { ...prev[id], items: datos } } : prev));
    updateDoc(doc(db, 'cuentasAbiertas', id), { items: datos, actualizada: Date.now(), actualizadaPor: user?.nombre || '' })
      .catch(err => console.error('Error al guardar la cuenta:', err));
  };

  const addItem = (item) => {
    const clave = claveLinea(item);
    const actuales = carts[activo].items;
    const existe = actuales.some(i => claveLinea(i) === clave);
    escribir(activo, existe
      ? actuales.map(i => (claveLinea(i) === clave ? { ...i, qty: i.qty + 1 } : i))
      : [...actuales, { ...item, qty: 1 }]);
  };

  const removeItem = (clave) => escribir(activo, carts[activo].items.filter(i => claveLinea(i) !== clave));

  const updateQty = (clave, delta) => escribir(activo, carts[activo].items
    .map(i => (claveLinea(i) === clave ? { ...i, qty: Math.max(0, i.qty + delta) } : i))
    .filter(i => i.qty > 0));

  // Después de cobrar: Principal se vacía; una cuenta con nombre se cierra.
  const clearCart = () => {
    if (activo === 'default') { setPrincipal([]); return; }
    deleteCart(activo);
  };

  const createCart = (name) => {
    const ref = doc(collection(db, 'cuentasAbiertas'));
    const nueva = { area, nombre: name.trim(), items: [], creada: Date.now(), creadaPor: user?.nombre || '' };
    setCompartidas(prev => ({ ...prev, [ref.id]: { name: nueva.nombre, items: [], creada: nueva.creada, creadaPor: nueva.creadaPor } }));
    setDoc(ref, nueva).catch(err => console.error('Error al crear la cuenta:', err));
    setActiveCartId(ref.id);
    return ref.id;
  };

  const switchCart = (id) => { if (carts[id]) setActiveCartId(id); };

  const deleteCart = (id) => {
    if (id === 'default') {
      setPrincipal([]);
    } else {
      setCompartidas(prev => { const c = { ...prev }; delete c[id]; return c; });
      deleteDoc(doc(db, 'cuentasAbiertas', id)).catch(err => console.error('Error al cerrar la cuenta:', err));
    }
    if (activo === id) setActiveCartId('default');
  };

  const total = cart.reduce((acc, item) => acc + item.precio * item.qty, 0);

  return (
    <CartContext.Provider value={{
      cart, addItem, removeItem, updateQty, clearCart, total,
      carts, activeCartId: activo, createCart, switchCart, deleteCart,
    }}>
      {children}
    </CartContext.Provider>
  );
};

export default CuentasCompartidasProvider;
