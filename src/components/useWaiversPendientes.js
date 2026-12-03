import { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { diaLocal } from '../data/waiver';

// Clientes que firmaron la responsiva HOY y todavía no han pagado (estado 'pendiente'),
// del más antiguo al más reciente. Se actualiza en vivo y cambia de día solo.
export const useWaiversPendientes = () => {
  const [dia, setDia] = useState(() => diaLocal());
  const [lista, setLista] = useState([]);

  useEffect(() => {
    const t = setInterval(() => setDia(diaLocal()), 60 * 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'waivers'), where('fecha', '==', dia), where('estado', '==', 'pendiente'));
    return onSnapshot(q, (snap) => {
      setLista(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0)));
    }, (err) => console.error('Error al escuchar waivers:', err));
  }, [dia]);

  return lista;
};
