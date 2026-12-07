// Lista ÚNICA de insumos del inventario diario de cafetería.
// La usan la pantalla de Inventario y el descuento automático por ventas (PaymentModal).
// Antes había dos listas separadas y se desincronizaron: "Agua Ciel 350 ml" estaba en una
// y no en la otra, y cada vez que se guardaba el inventario esa fila se borraba.

const CATEGORIAS = {
  'Alimentos': [
    "Nuggets", "Chiken tenders", "Boneless", "Dedos de queso", "Carne para hamburguesa",
    "Pan para hamburguesa", "Queso amarillo", "Pizza Congelada", "Queso", "Pepperoni",
    "Papas a la francesa", "Salchichas", "Pan hot dogs", "Maíz Palomero Schettino", "Papas Ojuela", "Aceite"
  ],
  'Frozen': [
    "Frozen Fresas Con Crema", "Frozen Fruta Del Dragón", "Frozen Fruit Circle",
    "Frozen Cookies And Cream", "Frozen Ositos", "Frozen Algodón De Azúcar"
  ],
  'Bebidas': [
    "Coca Cola Original", "Coca Cola Zero", "Coca Cola Light", "Sprite", "Mundet", "Fresca",
    "Fanta", "Delaware Punch", "Fuze Tea", "Powerade sabores", "Jugo del Valle", "Garrafon 19 lt",
    "Agua Ciel 600 ml", "Agua Ciel 350 ml", "Agua Ciel 1 lt", "Topo chico"
  ],
  'Dulces y Salsas': [
    "Gomita Mango Enchilada", "Gomita pandita", "Gomita frituta", "Gomita lombriz",
    "Gomita lombriz azucarada", "Gomita lombriz enchilada", "Cacahuate enchilado",
    "Cacahuate salado", "Cacahuate japones", "Miguelito", "salsa valentina", "salsa maggi", "salsa chamoy"
  ],
  'Desechables': [
    "Plato para Pizza", "Plato Pastelero", "Cuchara desechables", "Tenedores desechables",
    "Paquete Servilletas", "Vaso coleccionable SZ", "Charola de carton", "Vaso desechable 1Lt",
    "Vaso desechable 0.5Lt", "Vaso desechable 6OZ", "Vaso condimentero", "Vaso Frozen"
  ],
  'Insumos y Limpieza': [
    "Toallas Sanitas", "Toalla de Papel Marli", "Papel Higiénico Marli", "Papel encerado", "Cloro",
    "Jabón para Manos", "Salvo Líquido Trastes", "Fabuloso Lavanda", "Aromatizante Glade",
    "Servibolsa Extra Jumbo", "Servibolsa Grande", "Fibra de trastes"
  ],
};

// Orden en que aparecen en la tabla de Inventario (el mismo que tenía antes).
export const INSUMOS = [
  "Nuggets", "Chiken tenders", "Boneless", "Dedos de queso", "Carne para hamburguesa",
  "Pan para hamburguesa", "Queso amarillo", "Pizza Congelada", "Queso", "Pepperoni",
  "Papas a la francesa", "Salchichas", "Pan hot dogs", "Maíz Palomero Schettino", "Papas Ojuela",
  "Frozen Fresas Con Crema", "Frozen Fruta Del Dragón", "Frozen Fruit Circle",
  "Frozen Cookies And Cream", "Frozen Ositos", "Frozen Algodón De Azúcar",
  "Coca Cola Original", "Coca Cola Zero", "Coca Cola Light", "Sprite", "Mundet", "Fresca",
  "Fanta", "Delaware Punch", "Fuze Tea", "Powerade sabores", "Jugo del Valle", "Garrafon 19 lt",
  "Agua Ciel 600 ml", "Agua Ciel 350 ml", "Agua Ciel 1 lt", "Topo chico", "salsa valentina", "salsa maggi", "salsa chamoy",
  "Aceite", "Gomita Mango Enchilada", "Gomita pandita", "Gomita frituta", "Gomita lombriz",
  "Gomita lombriz azucarada", "Gomita lombriz enchilada", "Cacahuate enchilado",
  "Cacahuate salado", "Cacahuate japones", "Miguelito", "Plato para Pizza", "Plato Pastelero",
  "Cuchara desechables", "Tenedores desechables", "Paquete Servilletas", "Toallas Sanitas",
  "Toalla de Papel Marli", "Papel Higiénico Marli", "Papel encerado", "Cloro",
  "Jabón para Manos", "Salvo Líquido Trastes", "Fabuloso Lavanda", "Aromatizante Glade",
  "Servibolsa Extra Jumbo", "Servibolsa Grande", "Fibra de trastes", "Vaso coleccionable SZ",
  "Charola de carton", "Vaso desechable 1Lt", "Vaso desechable 0.5Lt", "Vaso desechable 6OZ",
  "Vaso condimentero", "Vaso Frozen"
];

export const CATEGORIAS_INSUMOS = ['Todos', ...Object.keys(CATEGORIAS)];

export const getCategoriaInsumo = (nombre) => {
  for (const [categoria, lista] of Object.entries(CATEGORIAS)) {
    if (lista.includes(nombre)) return categoria;
  }
  return 'Otros';
};

// Campos que captura el usuario; "final" siempre se calcula.
// "ajuste" (±) es la corrección de un conteo físico: lleva el final al número contado sin
// tocar el inicial. Registros viejos sin ajuste cuentan como 0.
export const CAMPOS_INVENTARIO = ['inicial', 'entrada', 'merma', 'cortesia', 'venta', 'ajuste'];

export const calcularFinal = (fila) =>
  (parseInt(fila.inicial) || 0) + (parseInt(fila.entrada) || 0) -
  (parseInt(fila.merma) || 0) - (parseInt(fila.cortesia) || 0) - (parseInt(fila.venta) || 0) +
  (parseInt(fila.ajuste) || 0);

// Fila de un día nuevo: el inicial es el final del día anterior.
export const filaInicial = (filaAnterior) => {
  const prevFinal = filaAnterior && filaAnterior.final !== undefined ? parseInt(filaAnterior.final) || 0 : 0;
  return { inicial: prevFinal, entrada: 0, merma: 0, cortesia: 0, venta: 0, ajuste: 0, final: prevFinal };
};

// Fila normalizada (todos los campos numéricos) a partir de lo guardado.
export const filaNormalizada = (fila = {}) => {
  const f = {};
  CAMPOS_INVENTARIO.forEach(c => { f[c] = parseInt(fila[c]) || 0; });
  f.final = calcularFinal(f);
  return f;
};

// Surtido: suma una entrada de mercancía a la fila.
export const aplicarSurtido = (fila, cantidad) => {
  const f = filaNormalizada(fila);
  f.entrada += parseInt(cantidad) || 0;
  f.final = calcularFinal(f);
  return f;
};

// Conteo físico: ajusta la fila para que el final sea lo contado.
export const aplicarConteo = (fila, contado) => {
  const f = filaNormalizada(fila);
  const sinAjuste = f.final - f.ajuste;
  f.ajuste = (parseInt(contado) || 0) - sinAjuste;
  f.final = calcularFinal(f);
  return f;
};

// Insumos por agotarse: final menor o igual a su mínimo configurado.
export const insumosPorAgotarse = (productos = {}, minimos = {}) =>
  Object.entries(minimos)
    .filter(([nombre, minimo]) => (parseInt(minimo) || 0) > 0 && productos[nombre] && (parseInt(productos[nombre].final) || 0) <= parseInt(minimo))
    .map(([nombre, minimo]) => ({ nombre, final: parseInt(productos[nombre].final) || 0, minimo: parseInt(minimo) }))
    .sort((a, b) => (a.final - a.minimo) - (b.final - b.minimo));

// Nombres a mostrar/guardar: la lista oficial + cualquier otro que ya exista en la base,
// para que guardar nunca borre filas que la lista no conozca.
export const nombresInsumos = (productosGuardados = {}) => [
  ...INSUMOS,
  ...Object.keys(productosGuardados).filter(n => !INSUMOS.includes(n)).sort(),
];

// ─── Recetas: qué insumos descuenta cada producto vendido ─────────────────────
// Antes estaban fijas en el código del cobro. Ahora cada producto puede tener su propia receta
// (campo "receta" en el catálogo, editable en Admin); si no la tiene, se usa esta por defecto,
// que es exactamente la que se usaba antes.
export const RECETAS_DEFECTO = {
  // Bebidas
  'Coca cola': [{ insumo: 'Coca Cola Original', qty: 1 }],
  'Coca Light': [{ insumo: 'Coca Cola Light', qty: 1 }],
  'Coca Zero': [{ insumo: 'Coca Cola Zero', qty: 1 }],
  'Sprite': [{ insumo: 'Sprite', qty: 1 }],
  'Fanta': [{ insumo: 'Fanta', qty: 1 }],
  'Mundet': [{ insumo: 'Mundet', qty: 1 }],
  'Fresca': [{ insumo: 'Fresca', qty: 1 }],
  'Delaware Punch': [{ insumo: 'Delaware Punch', qty: 1 }],
  'Jugo Valle': [{ insumo: 'Jugo del Valle', qty: 1 }],
  'Fuze Tea': [{ insumo: 'Fuze Tea', qty: 1 }],
  'Topochico': [{ insumo: 'Topo chico', qty: 1 }],
  'Powerade': [{ insumo: 'Powerade sabores', qty: 1 }],
  'Agua': [{ insumo: 'Agua Ciel 600 ml', qty: 1 }],
  'Agua chica': [{ insumo: 'Agua Ciel 350 ml', qty: 1 }],
  'Agua 1 litro': [{ insumo: 'Agua Ciel 1 lt', qty: 1 }],
  'Agua de sabor': [{ insumo: 'Vaso desechable 1Lt', qty: 1 }],
  'Garrafon Agua Simple': [{ insumo: 'Garrafon 19 lt', qty: 1 }],
  'Garrafon Agua Sabor': [{ insumo: 'Garrafon 19 lt', qty: 1 }],
  'Vaso con hielo': [{ insumo: 'Vaso desechable 0.5Lt', qty: 1 }],
  // Comida
  'Palomitas': [{ insumo: 'Maíz Palomero Schettino', qty: 1 }],
  'Bowl grande de palomitas': [{ insumo: 'Maíz Palomero Schettino', qty: 2 }],
  'Pizza': [{ insumo: 'Pizza Congelada', qty: 1 }],
  'Pizza individual': [{ insumo: 'Pizza Congelada', qty: 1 }],
  'Nuggets': [{ insumo: 'Nuggets', qty: 1 }, { insumo: 'Papas a la francesa', qty: 1 }],
  'Hamburguesa sencilla': [{ insumo: 'Pan para hamburguesa', qty: 1 }, { insumo: 'Carne para hamburguesa', qty: 1 }, { insumo: 'Queso amarillo', qty: 1 }],
  'Hamburguesa especial': [{ insumo: 'Pan para hamburguesa', qty: 1 }, { insumo: 'Carne para hamburguesa', qty: 1 }, { insumo: 'Queso amarillo', qty: 1 }],
  'Hotdog (2)': [{ insumo: 'Pan hot dogs', qty: 2 }, { insumo: 'Salchichas', qty: 2 }, { insumo: 'Papas a la francesa', qty: 1 }],
  'Hotdog pizza (2)': [{ insumo: 'Pan hot dogs', qty: 2 }, { insumo: 'Salchichas', qty: 2 }, { insumo: 'Papas a la francesa', qty: 1 }],
  'Chicken Tenders': [{ insumo: 'Chiken tenders', qty: 1 }, { insumo: 'Papas a la francesa', qty: 1 }],
  'Papas Francesa': [{ insumo: 'Papas a la francesa', qty: 1 }],
  'Bowl grande de papas': [{ insumo: 'Papas a la francesa', qty: 2 }],
  'Dedos Queso': [{ insumo: 'Dedos de queso', qty: 1 }, { insumo: 'Vaso condimentero', qty: 1 }],
  'Boneless': [{ insumo: 'Boneless', qty: 1 }, { insumo: 'Papas a la francesa', qty: 1 }, { insumo: 'Vaso condimentero', qty: 1 }],
  'Crazy Papas': [{ insumo: 'Charola de carton', qty: 1 }],
  'Vaso Loco': [{ insumo: 'Vaso desechable 6OZ', qty: 1 }],
  'Helado Frozen': [{ insumo: 'Vaso Frozen', qty: 1 }],
  'Charola de verdura': [{ insumo: 'Vaso condimentero', qty: 1 }],
  'Charola de verdura especial': [{ insumo: 'Vaso condimentero', qty: 1 }],
  // Combos (la bebida del Combo Hamburguesa se agrega según la que elija el cliente)
  'Combo Hamburguesa': [{ insumo: 'Pan para hamburguesa', qty: 1 }, { insumo: 'Carne para hamburguesa', qty: 1 }, { insumo: 'Queso amarillo', qty: 1 }, { insumo: 'Papas a la francesa', qty: 1 }],
  'Combo SkyFriends': [{ insumo: 'Boneless', qty: 1 }, { insumo: 'Nuggets', qty: 1 }, { insumo: 'Dedos de queso', qty: 1 }, { insumo: 'Papas a la francesa', qty: 2 }, { insumo: 'Vaso condimentero', qty: 1 }],
};

// Receta de un producto: la suya del catálogo si la tiene; si no, la de defecto por nombre.
export const recetaDeProducto = (producto) => {
  if (!producto) return [];
  if (Array.isArray(producto.receta)) return producto.receta;
  return RECETAS_DEFECTO[producto.originalName || producto.nombre] || [];
};

// Insumos a descontar por un carrito vendido (sumados por insumo).
// catalogo: productos de Cafetería, para tomar la receta actual de la bebida elegida en un combo.
export const insumosDeVenta = (carrito = [], catalogo = []) => {
  const porInsumo = {};
  const sumar = (receta, veces) => receta.forEach(({ insumo, qty }) => {
    if (!insumo) return;
    porInsumo[insumo] = (porInsumo[insumo] || 0) + (parseInt(qty) || 0) * veces;
  });
  carrito.forEach(item => {
    const veces = parseInt(item.qty) || 1;
    sumar(recetaDeProducto(item), veces);
    if (item.drinkOption) {
      const bebida = catalogo.find(p => p.nombre === item.drinkOption) || { nombre: item.drinkOption };
      sumar(recetaDeProducto(bebida), veces);
    }
  });
  return Object.entries(porInsumo).filter(([, qty]) => qty > 0).map(([nombre, qty]) => ({ nombre, qty }));
};
