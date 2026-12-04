// Métricas de ventas, costos y márgenes (sin React ni Firebase; probado en tests/metricas.test.mjs).
//
// Para no leer miles de ventas cada vez que se abre una gráfica, cada día cerrado se guarda
// resumido (colección resumenesDiarios): un día = una lectura. Aquí están las funciones que
// arman ese resumen y las que suman varios días.
import { recetaDeProducto } from './insumos.js';

export const VERSION_RESUMEN = 2;
export const AREAS = ['Taquilla', 'Cafeteria', 'Eventos'];
export const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const METODOS = ['Efectivo', 'Tarjeta', 'Transferencia', 'Link de pago/CLIP'];

const dos = (n) => String(n).padStart(2, '0');
export const fechaLocal = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`; };
const aFecha = (iso) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
export const sumarDias = (iso, n) => { const d = aFecha(iso); d.setDate(d.getDate() + n); return fechaLocal(d.getTime()); };
export const diasEntre = (desde, hasta) => {
  const lista = [];
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) lista.push(f);
  return lista;
};
export const diaSemana = (iso) => aFecha(iso).getDay();

const num = (v) => parseFloat(v) || 0;

// Cuánto de una venta entró por cada forma de pago (misma lógica que el panel de Admin).
export const montosPorMetodo = (venta) => {
  const total = num(venta.total ?? venta.Total);
  const m = { Efectivo: 0, Tarjeta: 0, Transferencia: 0, 'Link de pago/CLIP': 0 };
  if (venta.pagoEfectivo !== undefined) {
    m.Efectivo = num(venta.pagoEfectivo);
    const marcas = num(venta.pagoAmex) + num(venta.pagoVisa) + num(venta.pagoMastercard);
    const viejas = num(venta.pagoTarjeta) + num(venta.pagoDebito) + num(venta.pagoCredito);
    m.Tarjeta = marcas > 0 ? marcas : viejas;
    m.Transferencia = num(venta.pagoTransferencia);
    m['Link de pago/CLIP'] = num(venta.pagoClip);
    return m;
  }
  const metodo = String(venta.metodoPago || venta['Método de Pago'] || '').toLowerCase();
  if (metodo === 'efectivo') m.Efectivo = total;
  else if (metodo === 'transferencia') m.Transferencia = total;
  else if (metodo.includes('clip') || metodo.includes('link')) m['Link de pago/CLIP'] = total;
  else m.Tarjeta = total;
  return m;
};

// Renglones de producto de una venta: { area, nombre, qty, total, bebidas }.
export const renglonesDeVenta = (venta) => {
  const area = venta.area || 'Otra';
  if (!Array.isArray(venta.cart) || venta.cart.length === 0) {
    return [{ area, nombre: area === 'Eventos' ? 'Abonos de eventos' : 'Ventas antiguas sin detalle', qty: 1, total: num(venta.total), bebidas: {}, sinDetalle: true }];
  }
  return venta.cart.map(item => {
    const qty = parseInt(item.qty) || 1;
    return {
      area,
      nombre: item.originalName || item.nombre || 'Sin nombre',
      qty,
      total: num(item.precio) * qty,
      bebidas: item.drinkOption ? { [item.drinkOption]: qty } : {},
    };
  });
};

const vacio = () => ({
  total: 0, tickets: 0,
  porArea: Object.fromEntries(AREAS.map(a => [a, { total: 0, tickets: 0, porHora: Array(24).fill(0), porMetodo: Object.fromEntries(METODOS.map(m => [m, 0])) }])),
  porHora: Array(24).fill(0),
  porMetodo: Object.fromEntries(METODOS.map(m => [m, 0])),
  productos: [],
});

const sumarProducto = (mapa, r) => {
  const clave = `${r.area}|${r.nombre}`;
  const p = mapa.get(clave) || { area: r.area, nombre: r.nombre, qty: 0, total: 0, bebidas: {}, ...(r.sinDetalle ? { sinDetalle: true } : {}) };
  p.qty += r.qty;
  p.total += r.total;
  Object.entries(r.bebidas || {}).forEach(([b, n]) => { p.bebidas[b] = (p.bebidas[b] || 0) + n; });
  mapa.set(clave, p);
};

// Resumen de las ventas de UN día (las ventas ya filtradas a ese día).
export const resumirVentas = (ventas, fecha) => {
  const r = { ...vacio(), fecha, version: VERSION_RESUMEN };
  const productos = new Map();
  ventas.forEach(v => {
    const total = num(v.total ?? v.Total);
    r.total += total;
    r.tickets += 1;
    const pa = r.porArea[v.area];
    if (pa) { pa.total += total; pa.tickets += 1; }
    if (typeof v.timestamp === 'number') {
      const h = new Date(v.timestamp).getHours();
      r.porHora[h] += total;
      if (pa) pa.porHora[h] += total;
    }
    Object.entries(montosPorMetodo(v)).forEach(([m, x]) => { r.porMetodo[m] += x; if (pa) pa.porMetodo[m] += x; });
    renglonesDeVenta(v).forEach(p => sumarProducto(productos, p));
  });
  r.productos = [...productos.values()];
  return r;
};

// Suma varios resúmenes diarios. `area` (opcional) limita todo a una caja.
export const combinarResumenes = (resumenes, area = null) => {
  const c = { ...vacio(), dias: [], porDiaSemana: Array(7).fill(0), diasPorSemana: Array(7).fill(0) };
  const productos = new Map();
  resumenes.forEach(r => {
    const delArea = area ? (r.porArea?.[area] || { total: 0, tickets: 0 }) : { total: r.total, tickets: r.tickets };
    c.total += delArea.total;
    c.tickets += delArea.tickets;
    c.dias.push({ fecha: r.fecha, total: delArea.total, tickets: delArea.tickets });
    const ds = diaSemana(r.fecha);
    c.porDiaSemana[ds] += delArea.total;
    c.diasPorSemana[ds] += 1;
    AREAS.forEach(a => { c.porArea[a].total += r.porArea?.[a]?.total || 0; c.porArea[a].tickets += r.porArea?.[a]?.tickets || 0; });
    const fuente = area ? (r.porArea?.[area] || {}) : r;
    // Horas: los abonos de Eventos se guardan a las 12:00 del día que se escribe (no tienen
    // hora real), así que con las 3 cajas las horas se calculan con Taquilla y Cafetería.
    const horas = area ? [fuente.porHora] : ['Taquilla', 'Cafeteria'].map(a => r.porArea?.[a]?.porHora);
    horas.forEach(lista => (lista || []).forEach((x, h) => { c.porHora[h] += x; }));
    Object.entries(fuente.porMetodo || {}).forEach(([m, x]) => { c.porMetodo[m] = (c.porMetodo[m] || 0) + x; });
    (r.productos || []).filter(p => !area || p.area === area).forEach(p => sumarProducto(productos, p));
  });
  c.productos = [...productos.values()].sort((a, b) => b.total - a.total);
  // Promedio por día de la semana (no suma: un rango puede tener más lunes que domingos).
  c.promedioDiaSemana = c.porDiaSemana.map((t, i) => (c.diasPorSemana[i] ? t / c.diasPorSemana[i] : 0));
  c.ticketPromedio = c.tickets ? c.total / c.tickets : 0;
  return c;
};

// ── Costos ──
// Costo de una receta con los costos unitarios de los insumos. null si falta algún costo.
export const costoDeReceta = (receta, costosInsumos = {}) => {
  if (!receta || receta.length === 0) return null;
  let total = 0;
  for (const { insumo, qty } of receta) {
    const c = costosInsumos[insumo];
    if (c === undefined || c === null || c === '' || Number.isNaN(Number(c))) return null;
    total += Number(c) * (parseFloat(qty) || 0);
  }
  return total;
};

// Costo unitario de un producto del catálogo: por receta (Cafetería) o costo capturado a mano.
// Devuelve { costo, fuente: 'receta' | 'manual' | null }.
export const costoDeProducto = (producto, costosInsumos = {}) => {
  if (!producto) return { costo: null, fuente: null };
  const porReceta = costoDeReceta(recetaDeProducto(producto), costosInsumos);
  if (porReceta !== null) return { costo: porReceta, fuente: 'receta' };
  const manual = producto.costo;
  if (manual !== undefined && manual !== null && manual !== '' && !Number.isNaN(Number(manual))) return { costo: Number(manual), fuente: 'manual' };
  return { costo: null, fuente: null };
};

export const margen = (precio, costo) => (precio > 0 && costo !== null ? (precio - costo) / precio : null);

// Productos vendidos con su costo y utilidad. catalogo: productos del sistema.
export const margenDeVendidos = (vendidos, catalogo = [], costosInsumos = {}) => vendidos.map(p => {
  const prod = catalogo.find(x => x.area === p.area && (x.nombre === p.nombre || x.originalName === p.nombre));
  const { costo: unitario, fuente } = costoDeProducto(prod, costosInsumos);
  let costo = unitario === null ? null : unitario * p.qty;
  // Combos: la bebida elegida se costea con su propia receta.
  Object.entries(p.bebidas || {}).forEach(([bebida, n]) => {
    if (costo === null) return;
    const pb = catalogo.find(x => x.nombre === bebida) || { nombre: bebida };
    const cb = costoDeProducto(pb, costosInsumos).costo;
    costo = cb === null ? null : costo + cb * n;
  });
  return { ...p, fuente, costo, utilidad: costo === null ? null : p.total - costo, margen: costo === null ? null : margen(p.total, costo) };
});

// Totales de costo y utilidad; solo cuentan las ventas de productos con costo conocido.
export const totalesDeMargen = (filas) => {
  const conCosto = filas.filter(f => f.costo !== null);
  const ventasConCosto = conCosto.reduce((s, f) => s + f.total, 0);
  const costo = conCosto.reduce((s, f) => s + f.costo, 0);
  const total = filas.reduce((s, f) => s + f.total, 0);
  return {
    ventasConCosto, costo, utilidad: ventasConCosto - costo,
    margen: ventasConCosto > 0 ? (ventasConCosto - costo) / ventasConCosto : null,
    cobertura: total > 0 ? ventasConCosto / total : 0,
  };
};

// ── Rangos de fechas ──
export const PRESETS = [
  { id: 'hoy', nombre: 'Hoy' },
  { id: '7', nombre: 'Últimos 7 días' },
  { id: 'mes', nombre: 'Este mes' },
  { id: 'mesPasado', nombre: 'Mes pasado' },
  { id: '90', nombre: 'Últimos 3 meses' },
  { id: 'anio', nombre: 'Este año' },
];

export const rangoDePreset = (id, hoy) => {
  const [a, m] = hoy.split('-').map(Number);
  switch (id) {
    case 'hoy': return { desde: hoy, hasta: hoy };
    case '7': return { desde: sumarDias(hoy, -6), hasta: hoy };
    case 'mes': return { desde: `${a}-${dos(m)}-01`, hasta: hoy };
    case 'mesPasado': {
      const ini = m === 1 ? `${a - 1}-12-01` : `${a}-${dos(m - 1)}-01`;
      return { desde: ini, hasta: sumarDias(`${a}-${dos(m)}-01`, -1) };
    }
    case '90': return { desde: sumarDias(hoy, -89), hasta: hoy };
    case 'anio': return { desde: `${a}-01-01`, hasta: hoy };
    default: return { desde: hoy, hasta: hoy };
  }
};

// El periodo anterior de la misma duración (para comparar).
export const periodoAnterior = ({ desde, hasta }) => {
  const n = diasEntre(desde, hasta).length;
  return { desde: sumarDias(desde, -n), hasta: sumarDias(desde, -1) };
};

export const cambioPorcentual = (actual, anterior) => (anterior > 0 ? (actual - anterior) / anterior : null);
