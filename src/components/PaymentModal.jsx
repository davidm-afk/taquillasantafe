import React, { useState, useRef } from 'react';
import { flushSync } from 'react-dom';
import { guardarVentaConFolio } from '../utils/ventas';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import TicketImpresion from './TicketImpresion';
import { db } from '../config/firebase';
import { collection, doc, query, where, orderBy, limit, getDocs, runTransaction, setDoc, increment } from 'firebase/firestore';
import { estaEnLinea } from '../utils/conexion';
import { nombresInsumos, filaInicial, calcularFinal, insumosDeVenta } from '../data/insumos';
import { useProductos } from '../context/ProductosContext';
import { esEntrada, calcetasDe, horaSalidaSugerida, timestampDeHora, horaParaTicket } from '../data/entradas';
import { avisar } from '../utils/avisos';

// Helper function to update daily inventory for beverage sales
const updateInventoryForSales = async (cartItems, catalogoCafeteria = []) => {
  try {
    // Get local date in YYYY-MM-DD format (CDMX time offset -6 hours)
    const today = new Date();
    const tzOffset = -6; // Central Time CDMX (approx)
    const localTime = new Date(today.getTime() + tzOffset * 3600 * 1000);
    const yyyy = localTime.getUTCFullYear();
    const mm = String(localTime.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(localTime.getUTCDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;

    // Insumos según la receta de cada producto (editable en Admin; por defecto, la de siempre).
    const salesToApply = insumosDeVenta(cartItems, catalogoCafeteria);

    if (salesToApply.length === 0) return; // No mapped items sold

    const docRef = doc(db, 'inventario', dateStr);
    // Sin conexión no hay transacción: se suman las ventas con incrementos (se aplican al volver
    // la red y no pisan lo que otras cajas hayan registrado). venta +n y final -n mantienen la fórmula.
    const descontarConIncrementos = () => {
      const productos = {};
      salesToApply.forEach(s => { productos[s.nombre] = { venta: increment(s.qty), final: increment(-s.qty) }; });
      setDoc(docRef, { fecha: dateStr, productos }, { merge: true })
        .catch(err => console.error('Error al descontar inventario sin conexión:', err));
    };
    if (!estaEnLinea()) { descontarConIncrementos(); return; }

    // Final del día anterior más reciente (solo se usa si hoy aún no existe el documento).
    // Antes no se limitaba a fechas anteriores: un día futuro guardado por error se copiaba.
    const prevQuery = query(collection(db, 'inventario'), where('fecha', '<', dateStr), orderBy('fecha', 'desc'), limit(1));
    const prevSnap = await getDocs(prevQuery);
    const previos = prevSnap.empty ? {} : (prevSnap.docs[0].data().productos || {});

    // Transacción: si dos cajas venden al mismo tiempo, ninguna sobrescribe el descuento de la otra.
    await runTransaction(db, async (tx) => {
      const docSnap = await tx.get(docRef);
      let inventoryData;
      if (docSnap.exists()) {
        inventoryData = docSnap.data();
        inventoryData.productos = inventoryData.productos || {};
      } else {
        const initialProducts = {};
        nombresInsumos(previos).forEach(prod => {
          initialProducts[prod] = filaInicial(previos[prod]);
        });
        inventoryData = { fecha: dateStr, productos: initialProducts };
      }

      salesToApply.forEach(sale => {
        const prodData = { ...(inventoryData.productos[sale.nombre] || filaInicial(null)) };
        prodData.venta = (parseInt(prodData.venta) || 0) + sale.qty;
        prodData.final = calcularFinal(prodData);
        inventoryData.productos[sale.nombre] = prodData;
      });

      tx.set(docRef, inventoryData);
    }).catch(err => {
      // Si se cayó la conexión a media venta, se descuenta igual con incrementos.
      if (err?.code === 'unavailable') descontarConIncrementos();
      else throw err;
    });
  } catch (err) {
    console.error("Error adjusting inventory during checkout:", err);
  }
};

// cliente: registro del waiver (Taquilla) al que se le vende; sinCliente: venta explícita sin
// cliente registrado. onVentaRegistrada se llama cuando la venta quedó guardada.
// Hora actual (función aparte: se usa en el manejador del botón, no al dibujar).
const ahoraMs = () => Date.now();

const PaymentModal = ({ area, onClose, cliente: clienteInicial = null, sinCliente = false, onVentaRegistrada }) => {
  // El cliente se fija al abrir el cobro: al guardar la venta sale de la lista en vivo y el
  // ticket debe seguir mostrando su nombre.
  const [cliente] = useState(clienteInicial);
  const { cart, total, clearCart } = useCart();
  const { user } = useAuth();
  const { getByArea } = useProductos();
  
  const [metodo, setMetodo] = useState('Efectivo');
  const [tipoTarjeta, setTipoTarjeta] = useState('');
  const [recibido, setRecibido] = useState('');

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [folioVenta, setFolioVenta] = useState('');

  // Hora de salida (Taquilla): la sugiere la duración de la entrada y el cajero la puede cambiar.
  // Se imprime en grande en el ticket y es la que usa el monitor de invitados.
  const hayEntradas = area === 'Taquilla' && cart.some(esEntrada);
  const [horaSalida, setHoraSalida] = useState(() => (hayEntradas ? horaSalidaSugerida(cart, Date.now()) : ''));
  const [errorHora, setErrorHora] = useState('');
  const exitTimestamp = hayEntradas ? timestampDeHora(horaSalida) : null;

  const isProcessing = useRef(false);

  const numRecibido = parseFloat(recibido) || 0;
  // Mixto: Efectivo con monto menor al total => el resto va a tarjeta
  const isMixto = metodo === 'Efectivo' && numRecibido > 0 && numRecibido < total;

  const cashPaid      = isMixto ? numRecibido : (metodo === 'Efectivo' && numRecibido >= total ? total : 0);
  const tarjetaPaid   = metodo === 'Tarjeta' ? total : (isMixto ? total - numRecibido : 0);
  const transferPaid  = metodo === 'Transferencia' ? total : 0;
  const cambio = isMixto ? 0 : (metodo === 'Efectivo' && numRecibido >= total ? numRecibido - total : 0);

  const handleConfirm = async () => {
    if (isProcessing.current) return;

    if (metodo === 'Efectivo' && numRecibido <= 0) {
      avisar("Por favor, ingresa un monto recibido en efectivo válido.");
      return;
    }
    if (!['Efectivo','Tarjeta','Transferencia'].includes(metodo)) {
      avisar("Selecciona un método de pago.");
      return;
    }
    if ((metodo === 'Tarjeta' || isMixto) && !tipoTarjeta) {
      avisar("Por favor selecciona el tipo de tarjeta (AMEX, VISA o MASTERCARD).");
      return;
    }
    if (hayEntradas && horaSalida && exitTimestamp !== null && exitTimestamp < ahoraMs() - 60 * 1000) {
      setErrorHora('Esa hora ya pasó. Revisa la hora de salida (se escribe en formato de 24 horas o con a.m./p.m.).');
      return;
    }

    isProcessing.current = true;
    setLoading(true);

    const amexPaid = (metodo === 'Tarjeta' || isMixto) && tipoTarjeta === 'AMEX' ? tarjetaPaid : 0;
    const visaPaid = (metodo === 'Tarjeta' || isMixto) && tipoTarjeta === 'VISA' ? tarjetaPaid : 0;
    const mastercardPaid = (metodo === 'Tarjeta' || isMixto) && tipoTarjeta === 'MASTERCARD' ? tarjetaPaid : 0;

    // Preparar objeto para Firebase
    let resumenEntradasList = [];
    let resumenAdicionalesList = [];
    let resumenCafeteriaList = [];

    cart.forEach(item => {
      if (area === 'Taquilla') {
        const incCalcetas = calcetasDe(item);

        if (esEntrada(item)) {
          const suffix = incCalcetas > 0 ? ` (+${incCalcetas} calcetas)` : '';
          resumenEntradasList.push(`${item.qty}x ${item.nombre}${suffix} ($${item.precio})`);
        } else {
          resumenAdicionalesList.push(`${item.qty}x ${item.nombre} ($${item.precio})`);
        }
      } else {
        resumenCafeteriaList.push(`${item.qty}x ${item.nombre} ($${item.precio})`);
      }
    });
    
    const ventaData = {
      area: area,
      cajero: user?.nombre || 'Desconocido',
      cajeroUid: user?.uid || null,
      total: total,
      metodoPago: isMixto ? 'Mixto' : (metodo === 'Tarjeta' ? `Tarjeta (${tipoTarjeta})` : metodo),
      tipoTarjeta: (metodo === 'Tarjeta' || isMixto) ? tipoTarjeta : null,
      pagoEfectivo: cashPaid,
      pagoTarjeta: tarjetaPaid,
      pagoAmex: amexPaid,
      pagoVisa: visaPaid,
      pagoMastercard: mastercardPaid,
      pagoTransferencia: transferPaid,
      cart: cart,
      fecha: new Date().toISOString(),
      timestamp: ahoraMs()
    };
    // Hora de salida: la que quedó en el campo (sugerida o escrita por el cajero).
    if (area === 'Taquilla') {
      if (exitTimestamp) {
        const exitDate = new Date(exitTimestamp);
        ventaData.exitHour = exitDate.getHours();
        ventaData.exitMinute = exitDate.getMinutes();
        ventaData.exitTimestamp = exitTimestamp;
      } else {
        // Sin límite de tiempo (SKY PASS, APOYO) o sin entradas
        ventaData.exitHour = null;
        ventaData.exitMinute = null;
        ventaData.exitTimestamp = null;
      }
    }

    if (area === 'Taquilla') {
      ventaData.entradas = resumenEntradasList.join(" | ") || "Ninguna";
      ventaData.adicionales = resumenAdicionalesList.join(" | ") || "Ninguno";
    } else {
      ventaData.productos = resumenCafeteriaList.join(" | ") || "Ninguno";
    }

    try {
      // Primero la venta (lo importante). El inventario se descuenta después y, si falla,
      // no bloquea el cobro ni provoca doble descuento al reintentar.
      if (area === 'Taquilla') {
        ventaData.cliente = cliente
          ? { waiverId: cliente.id, nombre: cliente.adulto?.nombreCompleto || '', menores: (cliente.menores || []).map(m => m.nombreCompleto) }
          : null;
        ventaData.sinWaiver = !cliente;
      }
      // Venta con folio consecutivo; si hay cliente, en la misma transacción se marca atendido
      // (sale de la columna de espera en todas las cajas).
      const { folio } = await guardarVentaConFolio(area, ventaData, cliente ? (tx, ventaRef) => {
        // También sirve para clientes de otro día (búsqueda): se cuenta su visita.
        tx.update(doc(db, 'waivers', cliente.id), {
          estado: 'atendido', ventaId: ventaRef.id, atendidoEn: ahoraMs(), atendidoPor: user?.nombre || '',
          visitas: increment(1), ultimaVisita: ahoraMs(),
        });
      } : null);
      // El folio tiene que estar en el ticket ANTES de imprimir (flushSync aplica el cambio ya).
      flushSync(() => setFolioVenta(folio));
      onVentaRegistrada?.();
      updateInventoryForSales(cart, getByArea('Cafeteria'));
      
      // Imprimir el ticket de manera sincrona después de enviar a Firebase
      document.body.classList.add('print-ticket');
      window.print();
      document.body.classList.remove('print-ticket');
      
      setSuccess(true);
      setTimeout(() => {
        clearCart();
        onClose();
      }, 2000);
    } catch (error) {
      avisar("Error de conexión al guardar la venta.");
      setLoading(false);
      isProcessing.current = false;
    }
  };

  return (
    <div className="modal-overlay">
      <div className="neu-box" style={{ padding: '2rem', width: '100%', maxWidth: '420px', textAlign: 'center' }}>
        
        {!success ? (
          <>
            <h2 className="text-gradient-blue" style={{ marginTop: 0 }}>Finalizar Cobro</h2>
            {area === 'Taquilla' && (
              <div style={{ marginTop: '-8px', marginBottom: '10px', fontWeight: 'bold', color: cliente ? 'var(--accent-orange)' : 'var(--text-muted)' }}>
                {cliente
                  ? <>Cliente: {cliente.adulto?.nombreCompleto}{cliente.menores?.length ? ` (+${cliente.menores.length} menor${cliente.menores.length > 1 ? 'es' : ''})` : ''}</>
                  : (sinCliente ? 'Venta sin cliente registrado' : null)}
              </div>
            )}
            <div style={{ fontSize: '2.5rem', fontWeight: 'bold', marginBottom: '20px', color: 'var(--text-main)' }}>
              ${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
            </div>

            {hayEntradas && (
              <div className="neu-box" style={{ padding: '14px', marginBottom: '18px', textAlign: 'left' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--accent-orange)', display: 'block', marginBottom: '6px' }}>
                  🕒 HORA DE SALIDA (se imprime en grande en el ticket)
                </label>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <input
                    type="time"
                    className="neu-input"
                    value={horaSalida}
                    onChange={(e) => { setHoraSalida(e.target.value); setErrorHora(''); }}
                    style={{ fontSize: '1.3rem', fontWeight: 'bold', flex: 1 }}
                  />
                  <strong style={{ fontSize: '1.4rem', minWidth: '110px', textAlign: 'right' }}>
                    {exitTimestamp ? horaParaTicket(exitTimestamp) : 'Sin límite'}
                  </strong>
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Sugerida por la duración de la entrada. Déjala vacía si es sin límite (SKY PASS).
                </span>
                {errorHora && <p style={{ margin: '6px 0 0 0', fontSize: '0.8rem', color: 'var(--accent-danger)', fontWeight: 'bold' }}>{errorHora}</p>}
              </div>
            )}

            {/* Métodos de pago: 3 opciones + Mixto automático */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '20px' }}>
              <button
                type="button"
                className={metodo === 'Efectivo' ? 'neu-button' : 'neu-box'}
                onClick={() => setMetodo('Efectivo')}
                style={{ padding: '14px 10px', cursor: 'pointer', border: metodo === 'Efectivo' ? '2px solid #22c55e' : 'none', borderRadius: '10px', fontWeight: 700 }}
              >
                💵 Efectivo
              </button>
              <button
                type="button"
                className={metodo === 'Tarjeta' ? 'neu-button' : 'neu-box'}
                onClick={() => setMetodo('Tarjeta')}
                style={{ padding: '14px 10px', cursor: 'pointer', border: metodo === 'Tarjeta' ? '2px solid #3b82f6' : 'none', borderRadius: '10px', fontWeight: 700 }}
              >
                💳 Tarjeta
              </button>
              <button
                type="button"
                className={metodo === 'Transferencia' ? 'neu-button' : 'neu-box'}
                onClick={() => setMetodo('Transferencia')}
                style={{ padding: '14px 10px', cursor: 'pointer', border: metodo === 'Transferencia' ? '2px solid #a855f7' : 'none', borderRadius: '10px', fontWeight: 700 }}
              >
                🏦 Transferencia
              </button>
            </div>

            {metodo === 'Tarjeta' && (
              <div className="neu-box animate-fade-in" style={{ padding: '15px', marginBottom: '20px', textAlign: 'center' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '10px' }}>
                  💳 Selecciona el tipo de tarjeta:
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                  {['AMEX', 'VISA', 'MASTERCARD'].map(brand => (
                    <button
                      key={brand}
                      type="button"
                      className={tipoTarjeta === brand ? 'neu-button' : 'neu-box'}
                      onClick={() => setTipoTarjeta(brand)}
                      style={{
                        padding: '12px 6px',
                        cursor: 'pointer',
                        borderRadius: '10px',
                        fontWeight: 'bold',
                        fontSize: '0.9rem',
                        border: tipoTarjeta === brand ? '2px solid var(--accent-blue)' : '1px solid transparent',
                        color: tipoTarjeta === brand ? 'var(--accent-blue)' : 'var(--text-main)',
                        background: tipoTarjeta === brand ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-color)',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      {brand === 'AMEX' && '🟦 '}
                      {brand === 'VISA' && '🔵 '}
                      {brand === 'MASTERCARD' && '🔴 '}
                      {brand}
                    </button>
                  ))}
                </div>
                {!tipoTarjeta && (
                  <p style={{ margin: '8px 0 0 0', fontSize: '0.75rem', color: 'var(--accent-danger)', fontWeight: 600 }}>
                    * Obligatorio seleccionar una opción
                  </p>
                )}
              </div>
            )}

            {metodo === 'Efectivo' && (
              <>
                <div className="neu-box" style={{ padding: '15px', marginBottom: '20px', textAlign: 'left' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>Monto recibido en efectivo:</label>
                  <input
                    type="number"
                    className="neu-input"
                    style={{ marginTop: '10px', fontSize: '1.2rem', textAlign: 'center' }}
                    placeholder="$0.00"
                    value={recibido}
                    onChange={(e) => setRecibido(e.target.value)}
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleConfirm();
                      }
                    }}
                  />

                  {isMixto ? (
                    <div className="neu-box animate-fade-in" style={{ marginTop: '15px', padding: '12px', borderLeft: '4px solid var(--accent-warning)', background: 'rgba(245, 158, 11, 0.05)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', marginBottom: '6px' }}>
                        <span style={{ color: 'var(--text-muted)' }}>💵 Pago en Efectivo:</span>
                        <strong style={{ color: 'var(--text-main)' }}>${cashPaid.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', marginBottom: '6px' }}>
                        <span style={{ color: 'var(--text-muted)' }}>💳 Restante con Tarjeta:</span>
                        <strong style={{ color: 'var(--accent-warning)' }}>${tarjetaPaid.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong>
                      </div>

                      {/* Selección de tarjeta para Mixto */}
                      <div style={{ marginTop: '12px', borderTop: '1px dashed var(--bg-color)', paddingTop: '10px' }}>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '8px', textAlign: 'center' }}>
                          Tipo de tarjeta para el restante:
                        </label>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                          {['AMEX', 'VISA', 'MASTERCARD'].map(brand => (
                            <button
                              key={brand}
                              type="button"
                              className={tipoTarjeta === brand ? 'neu-button' : 'neu-box'}
                              onClick={() => setTipoTarjeta(brand)}
                              style={{
                                padding: '8px 4px',
                                cursor: 'pointer',
                                borderRadius: '8px',
                                fontWeight: 'bold',
                                fontSize: '0.8rem',
                                border: tipoTarjeta === brand ? '2px solid var(--accent-blue)' : '1px solid transparent',
                                color: tipoTarjeta === brand ? 'var(--accent-blue)' : 'var(--text-main)',
                                background: tipoTarjeta === brand ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-color)'
                              }}
                            >
                              {brand}
                            </button>
                          ))}
                        </div>
                        {!tipoTarjeta && (
                          <p style={{ margin: '6px 0 0 0', fontSize: '0.72rem', color: 'var(--accent-danger)', fontWeight: 600, textAlign: 'center' }}>
                            * Selecciona tipo de tarjeta para el restante
                          </p>
                        )}
                      </div>

                      <div className="text-gradient-blue" style={{ fontSize: '0.8rem', fontWeight: 'bold', marginTop: '10px', textAlign: 'center', textTransform: 'uppercase' }}>
                        ⚡ Se cobrará con método Mixto ⚡
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '15px' }}>
                      <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Vuelto (Cambio):</span>
                      <strong style={{ fontSize: '1.2rem', color: cambio >= 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                        ${cambio > 0 ? cambio.toLocaleString('es-MX', { minimumFractionDigits: 2 }) : '0.00'}
                      </strong>
                    </div>
                  )}
                </div>
              </>
            )}

            <button 
              className="neu-button" 
              onClick={handleConfirm}
              disabled={loading}
              style={{ width: '100%', marginBottom: '10px', color: 'var(--accent-success)' }}
            >
              {loading ? "PROCESANDO..." : "CONFIRMAR E IMPRIMIR"}
            </button>

            <button 
              className="neu-button" 
              onClick={onClose}
              disabled={loading}
              style={{ width: '100%', color: 'var(--accent-danger)' }}
            >
              Cancelar
            </button>
          </>
        ) : (
          <div>
            <h2 style={{ color: 'var(--accent-success)' }}>✓ Venta Exitosa</h2>
            <p style={{ color: 'var(--text-muted)' }}>Ticket enviado a imprimir.</p>
          </div>
        )}

      </div>

      <TicketImpresion
        customFolio={folioVenta || undefined} 
        user={user} 
        cart={cart} 
        total={total} 
        method={isMixto ? 'Mixto' : metodo} 
        tipoTarjeta={tipoTarjeta}
        received={recibido} 
        change={cambio > 0 ? cambio : 0} 
        pagoEfectivo={cashPaid}
        pagoTarjeta={tarjetaPaid}
        pagoTransferencia={transferPaid}
        horaSalida={exitTimestamp ? horaParaTicket(exitTimestamp) : ''}
        cliente={cliente?.adulto?.nombreCompleto || ''}
      />
    </div>
  );
};

export default PaymentModal;
