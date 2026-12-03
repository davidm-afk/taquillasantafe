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
    "Agua Ciel 600 ml", "Agua Ciel 350 ml", "Topo chico"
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
  "Agua Ciel 600 ml", "Agua Ciel 350 ml", "Topo chico", "salsa valentina", "salsa maggi", "salsa chamoy",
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
export const CAMPOS_INVENTARIO = ['inicial', 'entrada', 'merma', 'cortesia', 'venta'];

export const calcularFinal = (fila) =>
  (parseInt(fila.inicial) || 0) + (parseInt(fila.entrada) || 0) -
  (parseInt(fila.merma) || 0) - (parseInt(fila.cortesia) || 0) - (parseInt(fila.venta) || 0);

// Fila de un día nuevo: el inicial es el final del día anterior.
export const filaInicial = (filaAnterior) => {
  const prevFinal = filaAnterior && filaAnterior.final !== undefined ? parseInt(filaAnterior.final) || 0 : 0;
  return { inicial: prevFinal, entrada: 0, merma: 0, cortesia: 0, venta: 0, final: prevFinal };
};

// Nombres a mostrar/guardar: la lista oficial + cualquier otro que ya exista en la base,
// para que guardar nunca borre filas que la lista no conozca.
export const nombresInsumos = (productosGuardados = {}) => [
  ...INSUMOS,
  ...Object.keys(productosGuardados).filter(n => !INSUMOS.includes(n)).sort(),
];
