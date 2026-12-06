// Conceptos de cada venta y tabla de "Ventas por concepto" (sin React ni Firebase; probado en
// tests/conceptos.test.mjs).
//
// Se usa la lista real de productos de la venta (cart). Las ventas antiguas que no la tienen se
// leen del texto de resumen ("2x MEDIUM ($259) | 1x Locker ($80)").

const num = (v) => parseFloat(v) || 0;
const redondear = (n) => Math.round(n * 100) / 100;

// Subtotal e IVA de un total con IVA incluido (16%).
export const subtotalDe = (total) => redondear(total / 1.16);
export const ivaDe = (total) => redondear(total - subtotalDe(total));

// "  Locker " / "LOCKER" / "locker" -> misma clave. También sin acentos.
export const claveConcepto = (nombre) => String(nombre || '')
  .trim().replace(/\s+/g, ' ').toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '');

// En la tabla, las SkySocks de todas las tallas van en un solo renglón ("SkySocks (S)" -> "SkySocks").
export const conceptoDeTabla = (nombre) => (/^\s*sky\s*socks?\b/i.test(String(nombre || '')) ? 'SkySocks' : nombre);

const desdeTexto = (texto) => {
  if (!texto || /^Ningun[ao]$/i.test(texto.trim())) return [];
  return texto.split(' | ').map(item => {
    const qty = parseInt((item.match(/^(\d+)x/) || [])[1], 10);
    const precio = num((item.match(/\(\$([\d.,]+)\)/) || [])[1]?.replace(/,/g, ''));
    const nombre = item.replace(/^\d+x\s+/, '').replace(/\(\$[^)]*\)/g, '').replace(/\(\+\d+\s+calcetas\)/gi, '').trim();
    return nombre ? { nombre, qty: qty || 1, precio, total: (qty || 1) * precio } : null;
  }).filter(Boolean);
};

// Conceptos de UNA venta: [{ nombre, qty, precio, total }]
export const conceptosDeVenta = (venta = {}) => {
  if (Array.isArray(venta.cart) && venta.cart.length) {
    return venta.cart.map(i => {
      const qty = parseInt(i.qty, 10) || 1;
      const precio = num(i.precio);
      // Combos: se agrupan por el combo (la bebida elegida va entre paréntesis en el nombre).
      const nombre = String((i.drinkOption && i.originalName) || i.nombre || 'Sin nombre').trim();
      return { nombre, qty, precio, total: qty * precio };
    });
  }
  return [...desdeTexto(venta.entradas), ...desdeTexto(venta.adicionales), ...desdeTexto(venta.productos)];
};

// Texto corto para la columna "Detalle": "2x MEDIUM · 1x Locker ($80)".
export const detalleDeVenta = (venta) => conceptosDeVenta(venta)
  .map(c => `${c.qty}x ${c.nombre}`).join(' · ');

// Tabla de conceptos de varias ventas.
// filas: [{ concepto, cantidad, precioIndividual (null si el precio varió), total, subtotal, iva, ventas: [id] }]
// ajustes: diferencia entre lo cobrado y la suma de conceptos (ventas editadas a mano), con sus ventas.
export const tablaConceptos = (ventas = []) => {
  const grupos = new Map();
  let totalConceptos = 0;
  let totalCobrado = 0;
  const ajustes = { total: 0, ventas: [] };
  ventas.forEach(v => {
    const conceptos = conceptosDeVenta(v);
    const suma = conceptos.reduce((s, c) => s + c.total, 0);
    const cobrado = num(v.total ?? v.Total);
    totalConceptos += suma;
    totalCobrado += cobrado;
    if (Math.abs(cobrado - suma) > 0.009) {
      ajustes.total += cobrado - suma;
      ajustes.ventas.push(v.id);
    }
    conceptos.forEach(c => {
      const nombre = conceptoDeTabla(c.nombre);
      const k = claveConcepto(nombre);
      const g = grupos.get(k) || { concepto: nombre, cantidad: 0, total: 0, precios: new Set(), ventas: new Set() };
      g.cantidad += c.qty;
      g.total += c.total;
      g.precios.add(redondear(c.precio));
      if (v.id) g.ventas.add(v.id);
      grupos.set(k, g);
    });
  });
  const filas = [...grupos.values()].map(g => ({
    concepto: g.concepto,
    cantidad: g.cantidad,
    precioIndividual: g.precios.size === 1 ? [...g.precios][0] : null,
    total: redondear(g.total),
    subtotal: subtotalDe(g.total),
    iva: ivaDe(g.total),
    ventas: [...g.ventas],
  })).sort((a, b) => b.total - a.total || a.concepto.localeCompare(b.concepto));
  ajustes.total = redondear(ajustes.total);
  const total = redondear(totalConceptos + ajustes.total);
  return {
    filas,
    ajustes,
    total,
    subtotal: subtotalDe(total),
    iva: ivaDe(total),
    totalCobrado: redondear(totalCobrado),
    cuadra: Math.abs(total - totalCobrado) < 0.01,
  };
};
