import React, { useState, useEffect } from 'react';
import Sidebar from '../components/Sidebar';
import CartSidebar from '../components/CartSidebar';
import ProductCard from '../components/ProductCard';
import PaymentModal from '../components/PaymentModal';
import SearchBar from '../components/SearchBar';
import ReimpresionModal from '../components/ReimpresionModal';
import ArqueoModal from '../components/ArqueoModal';
import { useAuth } from '../context/AuthContext';
import { useProductos } from '../context/ProductosContext';
import { useCart } from '../context/CartContext';
import { db } from '../config/firebase';
import { doc, onSnapshot, collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore';
import { recetaDeProducto } from '../data/insumos';
import { avisar, pedir } from '../utils/avisos';

const BEBIDA_TO_INVENTARIO = {
  "Coca cola": "Coca Cola Original",
  "Coca Light": "Coca Cola Light",
  "Coca Zero": "Coca Cola Zero",
  "Sprite": "Sprite",
  "Fanta": "Fanta",
  "Mundet": "Mundet",
  "Fresca": "Fresca",
  "Delaware Punch": "Delaware Punch",
  "Jugo Valle": "Jugo del Valle",
  "Fuze Tea": "Fuze Tea",
  "Topochico": "Topo chico",
  "Powerade": "Powerade sabores",
  "Agua": "Agua Ciel 600 ml",
  "Agua chica": "Agua Ciel 350 ml",
  "AGUA CIEL 1LT": "Agua Ciel 600 ml",
  "Agua Ciel 1Lt": "Agua Ciel 600 ml",
  "Agua de sabor": "Vaso desechable 1Lt",
  "Jarra agua sabor": "Vaso desechable 1Lt",
  "Jarra agua natural": "Garrafon 19 lt",
  "Garrafon Agua Simple": "Garrafon 19 lt",
  "Garrafon Agua Sabor": "Garrafon 19 lt",
  "Vaso con hielo": "Vaso desechable 0.5Lt"
};

const getLocalTodayStr = () => {
  const today = new Date();
  const tzOffset = -6; // Central Time CDMX
  const localTime = new Date(today.getTime() + tzOffset * 3600 * 1000);
  const yyyy = localTime.getUTCFullYear();
  const mm = String(localTime.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(localTime.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const getStockBebida = (producto, inventarioData) => {
  if (!inventarioData || Object.keys(inventarioData).length === 0) return null;
  const nombreBebida = producto.nombre;

  // 1. Insumo principal de su receta (la configurada en Admin o la de defecto); si no tiene
  //    receta, el mapeo de nombres de siempre.
  const mapped = recetaDeProducto(producto)[0]?.insumo || BEBIDA_TO_INVENTARIO[nombreBebida];
  if (mapped && inventarioData[mapped] !== undefined) {
    const item = inventarioData[mapped];
    return typeof item === 'object' && item !== null ? (item.final ?? item.inicial ?? 0) : Number(item) || 0;
  }

  // 2. Coincidencia exacta directa
  if (inventarioData[nombreBebida] !== undefined) {
    const item = inventarioData[nombreBebida];
    return typeof item === 'object' && item !== null ? (item.final ?? item.inicial ?? 0) : Number(item) || 0;
  }

  // 3. Coincidencia case-insensitive
  const targetLower = (nombreBebida || '').trim().toLowerCase();
  const matchedKey = Object.keys(inventarioData).find(k => k.toLowerCase() === targetLower);
  if (matchedKey) {
    const item = inventarioData[matchedKey];
    return typeof item === 'object' && item !== null ? (item.final ?? item.inicial ?? 0) : Number(item) || 0;
  }

  return null;
};

const PosCafeteria = () => {
  const [showPayment, setShowPayment] = useState(false);
  const { addItem } = useCart();
  const { getActivos } = useProductos();

  const { user } = useAuth();
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [showReimpresion, setShowReimpresion] = useState(false);
  const [showArqueo, setShowArqueo] = useState(false);
  const [inventarioProductos, setInventarioProductos] = useState({});

  // Cargar inventario en tiempo real para reflejar stock actual
  useEffect(() => {
    const dateStr = getLocalTodayStr();
    const docRef = doc(db, 'inventario', dateStr);

    const unsub = onSnapshot(docRef, async (docSnap) => {
      if (docSnap.exists()) {
        setInventarioProductos(docSnap.data().productos || {});
      } else {
        try {
          const prevQuery = query(
            collection(db, 'inventario'),
            where('fecha', '<=', dateStr),
            orderBy('fecha', 'desc'),
            limit(1)
          );
          const prevSnap = await getDocs(prevQuery);
          if (!prevSnap.empty) {
            setInventarioProductos(prevSnap.docs[0].data().productos || {});
          }
        } catch (err) {
          console.error("Error al obtener inventario previo:", err);
        }
      }
    }, (err) => {
      console.error("Error al suscribir inventario:", err);
    });

    return () => unsub();
  }, []);

  // Productos en tiempo real desde Firestore
  const allCafeteriaProducts = getActivos('Cafeteria');
  const bebidas = allCafeteriaProducts.filter(p => p.categoria === 'Bebidas');
  const comida = allCafeteriaProducts.filter(p => p.categoria === 'Comida');
  const combos = allCafeteriaProducts.filter(p => p.categoria === 'Combos');

  const handleSelectProduct = async (product) => {
    if (product.nombre === "Combo Hamburguesa") {
      const bebidasFirestore = getActivos('Cafeteria').filter(p => p.categoria === 'Bebidas');
      const drinks = bebidasFirestore.filter(b => !b.nombre.includes("Garrafon") && !b.nombre.includes("hielo") && !b.nombre.includes("sabor"));
      // Se elige tocando la bebida (antes había que escribir el nombre exacto).
      const selectedDrink = await pedir({ titulo: 'Bebida del combo', mensaje: 'Toca la bebida que eligió el cliente.', opciones: drinks.map(d => d.nombre) });
      if (selectedDrink === null) return; // Cancelado
      
      const foundDrink = drinks.find(d => d.nombre.toLowerCase() === selectedDrink.trim().toLowerCase());
      if (foundDrink) {
        addItem({ ...product, nombre: `${product.nombre} (${foundDrink.nombre})`, originalName: product.nombre, drinkOption: foundDrink.nombre });
      } else {
        avisar("Bebida no válida. Inténtelo de nuevo.");
      }
      return;
    }

    if (product.precioAbierto) {
      const inputVal = await pedir({ titulo: `Precio de ${product.nombre}`, tipo: 'numero', minimo: 0, placeholder: '0.00', errorNumero: 'Escribe un precio válido.' });
      if (inputVal === null) return; // Cancelado
      const price = parseFloat(inputVal);
      if (isNaN(price) || price < 0) {
        avisar("Por favor ingrese un precio válido.");
        return;
      }
      addItem({ ...product, precio: price });
    } else {
      addItem(product);
    }
  };

  const handleCheckout = () => {
    setShowPayment(true);
  };

  const handleCustomAdd = (e) => {
    e.preventDefault();
    if (!customName.trim()) {
      avisar("Por favor ingrese el nombre del producto.");
      return;
    }
    const price = parseFloat(customPrice);
    if (isNaN(price) || price < 0) {
      avisar("Por favor ingrese un precio válido.");
      return;
    }

    addItem({
      nombre: customName.trim(),
      precio: price
    });

    // Reset fields
    setCustomName('');
    setCustomPrice('');
    avisar(`"${customName.trim()}" agregado al carrito por $${price}.`);
  };

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar area="Cafeteria" />
      
      <div style={{ flex: 1, padding: '20px 20px 20px 0', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
          <h1 className="text-gradient-blue" style={{ margin: 0, fontSize: '2rem' }}>Cafetería</h1>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              type="button"
              className="neu-button"
              onClick={() => setShowReimpresion(true)}
              style={{
                padding: '10px 20px',
                fontWeight: 'bold',
                color: 'var(--accent-blue)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer'
              }}
            >
              🔄 Reimprimir Ticket
            </button>
            <button
              type="button"
              className="neu-button"
              onClick={() => setShowArqueo(true)}
              style={{
                padding: '10px 20px',
                fontWeight: 'bold',
                color: 'var(--accent-blue)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer'
              }}
            >
              ⚖️ Arqueo de Caja
            </button>
          </div>
        </div>
        
        <SearchBar 
          products={allCafeteriaProducts} 
          onSelect={handleSelectProduct} 
          placeholder="Buscar bebida, comida o combo..." 
          accentColorClass="text-gradient-blue"
        />
        
        <div style={{ flex: 1, overflowY: 'auto', paddingRight: '10px' }}>
          <h3 style={{ color: 'var(--text-muted)', marginBottom: '15px' }}>Bebidas</h3>
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', 
            gap: '20px',
            marginBottom: '30px'
          }}>
            {bebidas.map((product, idx) => {
              const stock = (product.stock !== undefined && product.stock !== null)
                ? product.stock
                : getStockBebida(product, inventarioProductos);
              return (
                <ProductCard 
                  key={`beb-${idx}`} 
                  product={product} 
                  colorClass="text-gradient-blue" 
                  stock={stock}
                />
              );
            })}
          </div>
 
          <h3 style={{ color: 'var(--text-muted)', marginBottom: '15px' }}>Snacks y Comida</h3>
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', 
            gap: '20px',
            marginBottom: '30px'
          }}>
            {comida.map((product, idx) => (
              <ProductCard key={`com-${idx}`} product={product} colorClass="text-gradient-blue" />
            ))}
          </div>
 
          <h3 style={{ color: 'var(--text-muted)', marginBottom: '15px' }}>Combos</h3>
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', 
            gap: '20px',
            marginBottom: '30px'
          }}>
            {combos.map((product, idx) => (
              <ProductCard key={`combo-${idx}`} product={product} colorClass="text-gradient-blue" />
            ))}
          </div>

          <h3 style={{ color: 'var(--text-muted)', marginBottom: '15px' }}>Otros Productos</h3>
          <div className="neu-box" style={{ padding: '20px', maxWidth: '450px', marginBottom: '20px' }}>
            <h4 style={{ margin: '0 0 15px 0', color: 'var(--text-main)' }}>Agregar Producto Personalizado / Abierto</h4>
            <form onSubmit={handleCustomAdd} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '15px' }}>
                <div style={{ flex: 2 }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>NOMBRE DEL PRODUCTO</label>
                  <input 
                    type="text" 
                    placeholder="Ej. Gelatina" 
                    className="neu-input" 
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    style={{ marginTop: '5px' }}
                    required
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>PRECIO ($)</label>
                  <input 
                    type="number" 
                    step="0.01"
                    placeholder="0.00" 
                    className="neu-input" 
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    style={{ marginTop: '5px' }}
                    required
                  />
                </div>
              </div>
              <button 
                type="submit" 
                className="neu-button" 
                style={{ padding: '12px', color: 'var(--accent-blue)', fontWeight: 'bold', marginTop: '5px' }}
              >
                ➕ AGREGAR AL CARRITO
              </button>
            </form>
          </div>
        </div>
      </div>
 
      <CartSidebar onCheckout={handleCheckout} titleColorClass="text-gradient-blue" enableMultiCart={true} />
 
      {showPayment && (
        <PaymentModal area="Cafeteria" onClose={() => setShowPayment(false)} />
      )}

      {showReimpresion && (
        <ReimpresionModal area="Cafeteria" user={user} onClose={() => setShowReimpresion(false)} />
      )}

      {showArqueo && (
        <ArqueoModal area="Cafeteria" cajeroNombre={user?.nombre || 'Cafetería'} onClose={() => setShowArqueo(false)} />
      )}
    </div>
  );
};
 
export default PosCafeteria;
