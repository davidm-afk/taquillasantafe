import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { db } from '../config/firebase';
import {
  collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc
} from 'firebase/firestore';

const ProductosContext = createContext();

export const ProductosProvider = ({ children }) => {
  const [productos, setProductos] = useState([]);
  const [loadingProductos, setLoadingProductos] = useState(true);

  // Escucha en tiempo real la colección 'productos'
  useEffect(() => {
    const ref = collection(db, 'productos');
    const unsub = onSnapshot(ref, (snap) => {
      // Ya no se "siembra" el catálogo automáticamente: sin internet Firestore entrega una
      // lista vacía desde caché, y eso duplicaba todo el catálogo al volver la conexión.
      // Una lista vacía desde caché (sin conexión) se ignora y se espera la del servidor.
      if (snap.empty && snap.metadata.fromCache) return;

      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      // Ordenar productos si tienen campo 'orden'
      docs.sort((a, b) => {
        const ordA = a.orden !== undefined && a.orden !== null ? a.orden : 9999;
        const ordB = b.orden !== undefined && b.orden !== null ? b.orden : 9999;
        if (ordA !== ordB) return ordA - ordB;
        return (a.nombre || '').localeCompare(b.nombre || '');
      });
      window.PRODUCTOS_GLOBALES = docs;
      setProductos(docs);
      setLoadingProductos(false);
    }, (err) => {
      console.error('Error al escuchar productos:', err);
      setLoadingProductos(false);
    });
    return () => unsub();
  }, []);

  const agregarProducto = useCallback(async (productoData) => {
    await addDoc(collection(db, 'productos'), { ...productoData, activo: true });
  }, []);

  const editarProducto = useCallback(async (id, cambios) => {
    await updateDoc(doc(db, 'productos', id), cambios);
  }, []);

  const toggleActivo = useCallback(async (id, estadoActual) => {
    await updateDoc(doc(db, 'productos', id), { activo: !estadoActual });
  }, []);

  const eliminarProducto = useCallback(async (id) => {
    await deleteDoc(doc(db, 'productos', id));
  }, []);

  const reordenarProductos = useCallback(async (productosOrdenados) => {
    const promises = productosOrdenados.map((p, index) => 
      updateDoc(doc(db, 'productos', p.id), { orden: index })
    );
    await Promise.all(promises);
  }, []);

  // Helpers para obtener productos por área y categoría
  const getByArea = useCallback((area) => productos.filter(p => p.area === area), [productos]);
  const getActivos = useCallback((area) => productos.filter(p => p.area === area && p.activo !== false), [productos]);

  return (
    <ProductosContext.Provider value={{
      productos, loadingProductos,
      agregarProducto, editarProducto, toggleActivo, eliminarProducto,
      reordenarProductos,
      getByArea, getActivos
    }}>
      {children}
    </ProductosContext.Provider>
  );
};

export const useProductos = () => useContext(ProductosContext);
