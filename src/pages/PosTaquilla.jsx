import React from 'react';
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
import ColaWaivers from '../components/ColaWaivers';
import BuscarClienteModal from '../components/BuscarClienteModal';
import PaseAnualModal from '../components/PaseAnualModal';
import { AforoPildora } from '../components/IndicadorAforo';
import { useWaiversPendientes } from '../components/useWaiversPendientes';
import { avisar, pedir } from '../utils/avisos';

const PosTaquilla = () => {
  const [showPayment, setShowPayment] = React.useState(false);
  const { addItem } = useCart();
  const { getActivos } = useProductos();

  const { user } = useAuth();
  const [customName, setCustomName] = React.useState('');
  const [customPrice, setCustomPrice] = React.useState('');
  const [customType, setCustomType] = React.useState('entrada'); // 'entrada' o 'adicional'
  const [customSocks, setCustomSocks] = React.useState('0');
  const [showReimpresion, setShowReimpresion] = React.useState(false);
  const [showArqueo, setShowArqueo] = React.useState(false);

  // Clientes que firmaron la responsiva en el kiosco. La venta se hace a nombre de uno de ellos,
  // o explícitamente "sin cliente registrado".
  const clientesEnEspera = useWaiversPendientes();
  const [clienteSelId, setClienteSelId] = React.useState(null);
  // Cliente encontrado con "Buscar cliente" (se registró otro día y no vuelve a firmar).
  const [clienteBuscado, setClienteBuscado] = React.useState(null);
  const [buscandoCliente, setBuscandoCliente] = React.useState(false);
  const [paseAnual, setPaseAnual] = React.useState(false);
  const clienteSel = clienteBuscado
    || clientesEnEspera.find(c => c.id === clienteSelId) || null; // si otra caja lo atendió, se deselecciona solo
  const seleccionarCliente = (c) => {
    setClienteBuscado(null);
    setClienteSelId(c ? c.id : null);
  };
  const [ventaSinCliente, setVentaSinCliente] = React.useState(false);
  const [preguntarSinCliente, setPreguntarSinCliente] = React.useState(false);

  // Reloj digital (Hora y Fecha actual)
  const [time, setTime] = React.useState(new Date());

  React.useEffect(() => {
    const timer = setInterval(() => {
      setTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedTime = time.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

  const formattedDate = time.toLocaleDateString('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  });

  // Productos en tiempo real desde Firestore
  const entradas = getActivos('Taquilla').filter(p => p.categoria === 'Entradas');
  const adicionales = getActivos('Taquilla').filter(p => p.categoria === 'Adicionales');
  const allTaquillaProducts = [...entradas, ...adicionales];

  const handleSelectProduct = async (product) => {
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
    if (!clienteSel) {
      setPreguntarSinCliente(true);
      return;
    }
    setVentaSinCliente(false);
    setShowPayment(true);
  };

  const cerrarCobro = () => {
    setShowPayment(false);
    setVentaSinCliente(false);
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
    const socksQty = parseInt(customSocks) || 0;

    addItem({
      nombre: customName.trim(),
      precio: price,
      isEntrada: customType === 'entrada',
      incCalcetas: socksQty
    });

    // Reset fields
    setCustomName('');
    setCustomPrice('');
    setCustomType('entrada');
    setCustomSocks('0');
    avisar(`"${customName.trim()}" agregado al carrito.`);
  };

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar area="Taquilla" />
      
      <div style={{ flex: 1, padding: '20px 20px 20px 0', display: 'flex', flexDirection: 'column' }}>
        <h1 className="text-gradient-orange" style={{ margin: '0 0 15px 0', fontSize: '2rem' }}>Taquilla</h1>
        
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '20px' }}>
          <div style={{ flex: 1, maxWidth: '500px' }}>
            <SearchBar 
              products={allTaquillaProducts} 
              onSelect={handleSelectProduct} 
              placeholder="Buscar entrada o adicional..." 
              accentColorClass="text-gradient-orange"
            />
          </div>
          
          <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
            <AforoPildora />
            <button
              type="button"
              className="neu-button"
              onClick={() => setShowReimpresion(true)}
              style={{
                height: '50px',
                padding: '0 20px',
                fontWeight: 'bold',
                color: 'var(--accent-orange)',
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
                height: '50px',
                padding: '0 20px',
                fontWeight: 'bold',
                color: 'var(--accent-orange)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer'
              }}
            >
              ⚖️ Arqueo de Caja
            </button>
            <div className="neu-box" style={{ 
              padding: '10px 20px',
            borderRadius: '12px',
            display: 'flex', 
            flexDirection: 'row',
            alignItems: 'center', 
            justifyContent: 'center',
            height: '50px',
            minWidth: '220px',
            boxShadow: 'var(--shadow-light)',
            marginBottom: '25px',
            gap: '12px'
          }}>
            <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
              📅 {formattedDate}
            </span>
            <span style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--accent-orange)', fontFamily: 'monospace' }}>
              ⏱️ {formattedTime}
            </span>
          </div>
          </div>
        </div>
        
        <div style={{ flex: 1, overflowY: 'auto', paddingRight: '10px' }}>
          <h3 style={{ color: 'var(--text-muted)', marginBottom: '15px' }}>Entradas</h3>
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', 
            gap: '20px',
            marginBottom: '30px'
          }}>
            {entradas.map((product, idx) => (
              <ProductCard key={`ent-${idx}`} product={product} colorClass="text-gradient-orange" />
            ))}
          </div>

          <h3 style={{ color: 'var(--text-muted)', marginBottom: '15px' }}>Adicionales</h3>
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', 
            gap: '20px',
            marginBottom: '35px'
          }}>
            {adicionales.map((product, idx) => (
              <ProductCard key={`adi-${idx}`} product={product} colorClass="text-gradient-orange" />
            ))}
          </div>

          <h3 style={{ color: 'var(--text-muted)', marginBottom: '15px' }}>Otros Productos</h3>
          <div className="neu-box" style={{ padding: '20px', maxWidth: '600px', marginBottom: '20px' }}>
            <h4 style={{ margin: '0 0 15px 0', color: 'var(--text-main)' }}>Agregar Producto Personalizado / Abierto</h4>
            <form onSubmit={handleCustomAdd} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
                <div style={{ flex: '2 1 200px' }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>NOMBRE DEL PRODUCTO</label>
                  <input 
                    type="text" 
                    placeholder="Ej. Entrada Especial" 
                    className="neu-input" 
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    style={{ marginTop: '5px' }}
                    required
                  />
                </div>
                <div style={{ flex: '1 1 100px' }}>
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
              <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 150px' }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>TIPO DE PRODUCTO</label>
                  <select 
                    className="neu-input" 
                    value={customType}
                    onChange={(e) => setCustomType(e.target.value)}
                    style={{ marginTop: '5px' }}
                  >
                    <option value="entrada">Entrada / Boleto</option>
                    <option value="adicional">Adicional / Servicio</option>
                  </select>
                </div>
                <div style={{ flex: '1 1 150px' }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>CALCETAS INCLUIDAS</label>
                  <input 
                    type="number" 
                    min="0"
                    placeholder="0" 
                    className="neu-input" 
                    value={customSocks}
                    onChange={(e) => setCustomSocks(e.target.value)}
                    style={{ marginTop: '5px' }}
                  />
                </div>
              </div>
              <button 
                type="submit" 
                className="neu-button" 
                style={{ padding: '12px', color: 'var(--accent-orange)', fontWeight: 'bold', marginTop: '5px' }}
              >
                ➕ AGREGAR AL CARRITO
              </button>
            </form>
          </div>
        </div>
      </div>

      <CartSidebar onCheckout={handleCheckout} titleColorClass="text-gradient-orange" />

      <ColaWaivers
        clientes={clientesEnEspera}
        seleccionado={clienteSel}
        onSeleccionar={seleccionarCliente}
        onBuscar={() => setBuscandoCliente(true)}
        onPaseAnual={() => setPaseAnual(true)}
        usuario={user?.nombre}
      />

      {paseAnual && <PaseAnualModal onClose={() => setPaseAnual(false)} />}

      {buscandoCliente && (
        <BuscarClienteModal
          onClose={() => setBuscandoCliente(false)}
          onElegir={(w) => {
            // Si está en la columna de hoy, se elige ahí; si es de otro día, queda aparte.
            if (clientesEnEspera.some(c => c.id === w.id)) seleccionarCliente(w);
            else { setClienteSelId(null); setClienteBuscado(w); }
            setBuscandoCliente(false);
          }}
        />
      )}

      {preguntarSinCliente && (
        <div className="modal-overlay" style={{ zIndex: 2000 }}>
          <div className="neu-box animate-fade-in" style={{ padding: '28px', maxWidth: '440px', width: '90%', textAlign: 'center' }}>
            <h3 className="text-gradient-orange" style={{ marginTop: 0 }}>No hay cliente seleccionado</h3>
            <p style={{ color: 'var(--text-muted)' }}>
              {clientesEnEspera.length > 0
                ? 'Elige en la columna de la derecha al cliente que firmó la responsiva, búscalo si se registró otro día, o vende sin cliente registrado.'
                : 'No hay clientes registrados en espera. Búscalo si se registró otro día, o vende sin cliente registrado.'}
            </p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button className="neu-button" onClick={() => setPreguntarSinCliente(false)} style={{ flex: 1, padding: '12px' }}>Elegir cliente</button>
              <button className="neu-button" onClick={() => { setPreguntarSinCliente(false); setBuscandoCliente(true); }} style={{ flex: 1, padding: '12px' }}>🔍 Buscar</button>
              <button className="neu-button" onClick={() => { setPreguntarSinCliente(false); setVentaSinCliente(true); setShowPayment(true); }}
                style={{ flex: 1, padding: '12px', color: 'var(--accent-orange)', fontWeight: 'bold' }}>
                Vender sin cliente registrado
              </button>
            </div>
          </div>
        </div>
      )}
      
      {showPayment && (
        <PaymentModal area="Taquilla" cliente={ventaSinCliente ? null : clienteSel} sinCliente={ventaSinCliente}
          onVentaRegistrada={() => seleccionarCliente(null)} onClose={cerrarCobro} />
      )}

      {showReimpresion && (
        <ReimpresionModal area="Taquilla" user={user} onClose={() => setShowReimpresion(false)} />
      )}

      {showArqueo && (
        <ArqueoModal area="Taquilla" cajeroNombre={user?.nombre || 'Taquilla'} onClose={() => setShowArqueo(false)} />
      )}
    </div>
  );
};

export default PosTaquilla;
