// Pedidos a proveedores (sin React ni Firebase; probado en tests/metricas.test.mjs).

export const ESTADOS_PEDIDO = {
  borrador: 'Borrador',
  enviado: 'Enviado',
  recibido: 'Recibido',
  cancelado: 'Cancelado',
};

// Sugerencia de pedido: los insumos del proveedor que están en su mínimo o debajo, con la
// cantidad para llegar al doble del mínimo. existencias: { insumo: final }, minimos: { insumo: n }.
export const sugerirPedido = (insumosProveedor = [], existencias = {}, minimos = {}, costos = {}) =>
  insumosProveedor
    .map(insumo => {
      const minimo = parseInt(minimos[insumo]) || 0;
      const hay = parseInt(existencias[insumo]) || 0;
      return { insumo, minimo, hay };
    })
    .filter(x => x.minimo > 0 && x.hay <= x.minimo)
    .map(x => ({ insumo: x.insumo, cantidad: Math.max(1, x.minimo * 2 - Math.max(0, x.hay)), costoUnitario: Number(costos[x.insumo]) || 0 }));

export const totalPedido = (items = []) =>
  items.reduce((s, i) => s + (parseFloat(i.cantidad) || 0) * (parseFloat(i.costoUnitario) || 0), 0);

// Solo dígitos, con lada de México si viene a 10 dígitos (para wa.me).
export const telefonoWhatsApp = (tel) => {
  const d = String(tel || '').replace(/\D/g, '');
  if (d.length === 10) return `52${d}`;
  return d;
};

export const mensajePedido = (proveedor, items, sucursal = 'Sky Zone Santa Fe') => {
  const lineas = items
    .filter(i => (parseFloat(i.cantidad) || 0) > 0)
    .map(i => `• ${i.cantidad} ${i.insumo}`);
  return [
    `Hola${proveedor?.contacto ? ` ${proveedor.contacto}` : ''}, le escribimos de ${sucursal}.`,
    'Quisiéramos hacer el siguiente pedido:',
    ...lineas,
    '¿Nos confirma disponibilidad, precio y fecha de entrega? Gracias.',
  ].join('\n');
};

// Al recibir: costo unitario nuevo de cada insumo (solo los que traen costo > 0).
export const costosDeRecepcion = (items = []) => Object.fromEntries(
  items.filter(i => (parseFloat(i.costoUnitario) || 0) > 0 && (parseFloat(i.recibido ?? i.cantidad) || 0) > 0)
    .map(i => [i.insumo, parseFloat(i.costoUnitario)]),
);
