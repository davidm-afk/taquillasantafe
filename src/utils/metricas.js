// Lectura de métricas con resúmenes diarios (colección resumenesDiarios/{fecha}).
//
// Un día cerrado (de antier hacia atrás) se resume una sola vez y se guarda: después cuesta una
// lectura en lugar de todas sus ventas. Hoy y ayer siempre se calculan con las ventas en vivo
// (ayer todavía puede recibir ventas cobradas sin internet). Si se edita o borra una venta de un
// día ya resumido, ese resumen se borra (invalidarResumen) y se vuelve a calcular la próxima vez.
import { collection, doc, getDocs, query, where, writeBatch, deleteDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { VERSION_RESUMEN, resumirVentas, diasEntre, fechaLocal, sumarDias } from '../data/metricas';

const inicioDia = (iso) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d, 0, 0, 0, 0).getTime(); };
const finDia = (iso) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d, 23, 59, 59, 999).getTime(); };

// Bloques de días consecutivos (para leer ventas con pocas consultas).
const bloques = (fechas) => {
  const lista = [];
  fechas.forEach(f => {
    const ultimo = lista[lista.length - 1];
    if (ultimo && sumarDias(ultimo.hasta, 1) === f) ultimo.hasta = f;
    else lista.push({ desde: f, hasta: f });
  });
  return lista;
};

// Devuelve los resúmenes de cada día del rango, en orden. `forzar` recalcula aunque existan.
export const obtenerResumenes = async (desde, hasta, { forzar = false } = {}) => {
  const hoy = fechaLocal(Date.now());
  const ultimoCerrado = sumarDias(hoy, -2);
  const dias = diasEntre(desde, hasta > hoy ? hoy : hasta);
  if (dias.length === 0) return [];

  const guardados = new Map();
  if (!forzar) {
    const snap = await getDocs(query(collection(db, 'resumenesDiarios'), where('fecha', '>=', dias[0]), where('fecha', '<=', dias[dias.length - 1])));
    snap.docs.forEach(d => { const r = d.data(); if (r.version === VERSION_RESUMEN && r.fecha <= ultimoCerrado) guardados.set(r.fecha, r); });
  }

  const faltan = dias.filter(f => !guardados.has(f));
  const calculados = new Map();
  for (const b of bloques(faltan)) {
    const snap = await getDocs(query(collection(db, 'ventas'), where('timestamp', '>=', inicioDia(b.desde)), where('timestamp', '<=', finDia(b.hasta))));
    const porDia = new Map();
    snap.docs.forEach(d => {
      const v = d.data();
      if (typeof v.timestamp !== 'number') return;
      const f = fechaLocal(v.timestamp);
      if (!porDia.has(f)) porDia.set(f, []);
      porDia.get(f).push(v);
    });
    diasEntre(b.desde, b.hasta).forEach(f => calculados.set(f, resumirVentas(porDia.get(f) || [], f)));
  }

  // Se guardan solo los días cerrados; si no se puede (sin internet), no pasa nada.
  const paraGuardar = [...calculados.values()].filter(r => r.fecha <= ultimoCerrado);
  for (let i = 0; i < paraGuardar.length; i += 400) {
    const lote = writeBatch(db);
    paraGuardar.slice(i, i + 400).forEach(r => lote.set(doc(db, 'resumenesDiarios', r.fecha), { ...r, creado: Date.now() }));
    await lote.commit().catch(err => console.warn('No se guardaron los resúmenes diarios:', err));
  }

  return dias.map(f => guardados.get(f) || calculados.get(f));
};

// Una venta de ese día cambió: su resumen se vuelve a calcular la próxima vez.
export const invalidarResumen = (timestampOFecha) => {
  if (!timestampOFecha) return Promise.resolve();
  const fecha = typeof timestampOFecha === 'number' ? fechaLocal(timestampOFecha) : String(timestampOFecha).slice(0, 10);
  return deleteDoc(doc(db, 'resumenesDiarios', fecha)).catch(() => {});
};
