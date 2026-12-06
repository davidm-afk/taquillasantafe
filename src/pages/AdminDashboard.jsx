import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { db } from '../config/firebase';
import { collection, query, where, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { descripcionCobro, tipoDeAbonoGuardado, clienteDeTextoViejo } from '../data/cobrosEventos';
import GuestList from '../components/GuestList';
import TablaConceptos from '../components/TablaConceptos';
import { AforoTarjeta } from '../components/IndicadorAforo';
import { detalleDeVenta, conceptosDeVenta } from '../data/conceptos';
import { esEntrada } from '../data/entradas';
import { VERSION_LABEL } from '../config/version';
import { buscarAbonoDeVenta, eliminarVentaDeAbono, folioDeVenta, reservacionDeVenta } from '../utils/abonos';
import { invalidarResumen } from '../utils/metricas';
import { avisar, confirmar } from '../utils/avisos';

// Clave para guardar la reservación de un cobro: su id o, en ventas viejas, el folio del abono.
const claveCobro = (v) => v.reservacionId || (folioDeVenta(v) ? `folio:${folioDeVenta(v)}` : null);

const AdminDashboard = () => {
  const { logout } = useAuth();
  const navigate = useNavigate();


  // Format today's date as YYYY-MM-DD for the date input default
  const tzOffset = (new Date()).getTimezoneOffset() * 60000;
  const todayStr = (new Date(Date.now() - tzOffset)).toISOString().split('T')[0];

  const [date, setDate] = useState(todayStr);
  const [area, setArea] = useState('Taquilla');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [allData, setAllData] = useState([]);
  const [error, setError] = useState('');
  const [editingVenta, setEditingVenta] = useState(null);
  // Reservaciones de los cobros de Eventos guardados antes de llevar cliente y fecha del evento.
  const [reservasCobros, setReservasCobros] = useState({});

  useEffect(() => {
    setLoading(true);

    // Create local timezone bounds in milliseconds
    const [yyyy, mm, dd] = date.split('-');
    const localStart = new Date(yyyy, parseInt(mm) - 1, dd, 0, 0, 0, 0).getTime();
    const localEnd = new Date(yyyy, parseInt(mm) - 1, dd, 23, 59, 59, 999).getTime();

    // Query using the numeric timestamp to completely avoid string timezone mismatches
    const q = query(
      collection(db, 'ventas'),
      where('timestamp', '>=', localStart),
      where('timestamp', '<=', localEnd)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setAllData(docs);
      setData(docs.filter(d => d.area === area));
      setLoading(false);
    }, (err) => {
      console.error("Firestore Error:", err);
      setError('Error al conectar con Firebase. Revisa la consola.');
      setLoading(false);
    });

    return () => unsubscribe();
  }, [date, area]);

  useEffect(() => {
    const faltan = new Map();
    (data || []).forEach(v => {
      if (v.area !== 'Eventos' || v.evento) return;
      const clave = claveCobro(v);
      if (clave && !(clave in reservasCobros)) faltan.set(clave, v);
    });
    if (!faltan.size) return;
    Promise.all([...faltan].map(([clave, v]) => reservacionDeVenta(v).then(r => [clave, r]).catch(() => [clave, null])))
      .then(pares => setReservasCobros(prev => ({ ...prev, ...Object.fromEntries(pares) })));
  }, [data, reservasCobros]);

  // "Anticipo · Laura Méndez · Evento 12/12/26" también para cobros viejos.
  const detalleCobroEvento = (v) => {
    if (v.evento) return v.productos;
    const clave = claveCobro(v);
    const r = clave ? reservasCobros[clave] : null;
    const cliente = r?.cliente || v.cliente || clienteDeTextoViejo(v.productos);
    if (!r) return cliente ? `Abono · ${cliente}` : (v.productos || '—');
    return descripcionCobro(tipoDeAbonoGuardado(r, folioDeVenta(v)) || 'Abono', cliente, r.fecha);
  };

  // Procesamiento de métricas

  // Global Totals
  let granTotalGanancia = 0;
  let granTotalEfectivo = 0;
  let granTotalTarjeta = 0;
  let granTotalTransferencia = 0;
  let granTotalAmex = 0;
  let granTotalVisa = 0;
  let granTotalMastercard = 0;
  let granTotalClip = 0;

  if (allData) {
    allData.forEach(venta => {
      const ventaTotal = parseFloat(venta.total || venta.Total || 0);
      const metodo = venta.metodoPago || venta['Método de Pago'] || '';

      granTotalGanancia += ventaTotal;

      if (venta.pagoEfectivo !== undefined) {
        granTotalEfectivo += parseFloat(venta.pagoEfectivo || 0);
        granTotalAmex += parseFloat(venta.pagoAmex || 0);
        granTotalVisa += parseFloat(venta.pagoVisa || 0);
        granTotalMastercard += parseFloat(venta.pagoMastercard || 0);
        // Legacy tarjeta (sin tipo de tarjeta definido)
        const tarjetaLegacy = parseFloat(venta.pagoTarjeta || 0) + parseFloat(venta.pagoDebito || 0) + parseFloat(venta.pagoCredito || 0);
        const tarjetaDesglosada = parseFloat(venta.pagoAmex || 0) + parseFloat(venta.pagoVisa || 0) + parseFloat(venta.pagoMastercard || 0);
        if (tarjetaDesglosada === 0 && tarjetaLegacy > 0) {
          granTotalTarjeta += tarjetaLegacy;
        }
        granTotalTransferencia += parseFloat(venta.pagoTransferencia || 0);
        granTotalClip += parseFloat(venta.pagoClip || 0);
      } else if (metodo.toLowerCase() === 'efectivo') {
        granTotalEfectivo += ventaTotal;
      } else if (metodo.toLowerCase() === 'transferencia') {
        granTotalTransferencia += ventaTotal;
      } else if (metodo.toLowerCase().includes('clip') || metodo.toLowerCase().includes('link')) {
        granTotalClip += ventaTotal;
      } else {
        granTotalTarjeta += ventaTotal;
      }
    });
  }

  // Taquilla stats
  let totalSaltadores = 0;
  let totalCalcetas = 0;
  let desgloseEntradas = {};
  let desgloseAdicionales = {};
  let desgloseTallasCalcetas = {
    "XS": 0,
    "S": 0,
    "M": 0,
    "L": 0,
    "XL": 0,
    "XXL": 0,
    "XXXL": 0,
    "Sin especificar": 0
  };

  // Cafe stats
  let totalArticulosCafe = 0;
  let desgloseCafe = {};

  if (data) {
    data.forEach(venta => {
      if (area === 'Taquilla') {
        const entradasStr = venta.entradas || venta.resumenEntradas || '';
        if (entradasStr && entradasStr !== 'Ninguna') {
          entradasStr.split(' | ').forEach(item => {
            const matchQty = item.match(/^(\d+)x/);
            const qty = matchQty ? parseInt(matchQty[1]) : 0;
            let nombre = item.replace(/^\d+x\s+/, '').replace(/\(\$.*\)/, '').replace(/\(\+\d+\s+calcetas\)/gi, '').trim();

            if (qty > 0) {
              const lowerNombre = nombre.toLowerCase();
              if (lowerNombre.includes('skysocks') || lowerNombre.includes('calceta')) {
                totalCalcetas += qty;

                // Extraer talla
                const matchTalla = nombre.match(/\((XS|S|M|L|XL|XXL|XXXL)\)/i);
                if (matchTalla) {
                  const talla = matchTalla[1].toUpperCase();
                  desgloseTallasCalcetas[talla] = (desgloseTallasCalcetas[talla] || 0) + qty;
                } else {
                  desgloseTallasCalcetas["Sin especificar"] = (desgloseTallasCalcetas["Sin especificar"] || 0) + qty;
                }
              } else {
                totalSaltadores += qty;
                desgloseEntradas[nombre] = (desgloseEntradas[nombre] || 0) + qty;
              }

              const matchCalc = item.match(/\(\+(\d+)\s+calcetas/);
              if (matchCalc) {
                const incSocks = parseInt(matchCalc[1]) * qty;
                totalCalcetas += incSocks;
                desgloseTallasCalcetas["Sin especificar"] = (desgloseTallasCalcetas["Sin especificar"] || 0) + incSocks;
              }
            }
          });
        }

        const adicStr = venta.adicionales || venta.resumenAdicionales || '';
        if (adicStr && adicStr !== 'Ninguno') {
          adicStr.split(' | ').forEach(item => {
            const matchQty = item.match(/^(\d+)x/);
            const qty = matchQty ? parseInt(matchQty[1]) : 0;
            let nombre = item.replace(/^\d+x\s+/, '').replace(/\(\$.*\)/, '').trim();
            if (qty > 0) {
              const lowerNombre = nombre.toLowerCase();
              if (lowerNombre.includes('skysocks') || lowerNombre.includes('calceta')) {
                totalCalcetas += qty;

                // Extraer talla
                const matchTalla = nombre.match(/\((XS|S|M|L|XL|XXL|XXXL)\)/i);
                if (matchTalla) {
                  const talla = matchTalla[1].toUpperCase();
                  desgloseTallasCalcetas[talla] = (desgloseTallasCalcetas[talla] || 0) + qty;
                } else {
                  desgloseTallasCalcetas["Sin especificar"] = (desgloseTallasCalcetas["Sin especificar"] || 0) + qty;
                }
              } else {
                desgloseAdicionales[nombre] = (desgloseAdicionales[nombre] || 0) + qty;
              }
            }
          });
        }
      } else {
        const prodStr = venta.productos || venta.resumenProductos || '';
        if (prodStr && prodStr !== 'Ninguno') {
          prodStr.split(' | ').forEach(item => {
            const matchQty = item.match(/^(\d+)x/);
            const qty = matchQty ? parseInt(matchQty[1]) : 0;
            let nombre = item.replace(/^\d+x\s+/, '').replace(/\(\$.*\)/, '').trim();
            if (qty > 0) {
              totalArticulosCafe += qty;
              desgloseCafe[nombre] = (desgloseCafe[nombre] || 0) + qty;
            }
          });
        }
      }
    });
  }

  const handleDelete = async (venta) => {
    // Si la venta es un abono de evento, también se quita de su reservación (antes el abono
    // seguía contando en el saldo del evento aunque el dinero ya no estuviera en el corte).
    const esAbono = venta.area === 'Eventos' && folioDeVenta(venta);
    let encontrado = null;
    if (esAbono) {
      try { encontrado = await buscarAbonoDeVenta(venta); } catch (err) { console.error('Error al buscar el abono:', err); }
    }
    const aviso = esAbono
      ? (encontrado
        ? `Esta venta es el abono ${folioDeVenta(venta)} de "${encontrado.cliente}". Se eliminará del corte Y de la reservación.\n\n¿Continuar?`
        : `Esta venta es un abono (${folioDeVenta(venta)}) pero no se encontró su reservación. Solo se eliminará del corte.\n\n¿Continuar?`)
      : "¿Estás seguro de que deseas eliminar permanentemente esta venta de los registros de Firebase?";
    if (await confirmar(aviso)) {
      try {
        if (esAbono) await eliminarVentaDeAbono(venta, encontrado);
        else await deleteDoc(doc(db, 'ventas', venta.id));
        invalidarResumen(venta.timestamp);
        avisar("Venta eliminada exitosamente.");
      } catch (err) {
        console.error("Error al eliminar venta:", err);
        avisar("Error al intentar eliminar la venta de Firebase.");
      }
    }
  };

  return (
    <div style={{ padding: '20px 40px', display: 'flex', flexDirection: 'column', height: '100vh', overflowY: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h1 className="text-gradient-blue" style={{ margin: 0, fontSize: '2rem' }}>Resumen de ventas</h1>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>Panel Administrativo <span className="version-label">· {VERSION_LABEL}</span></p>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <button
            className="neu-button"
            onClick={() => navigate('/admin/inventario')}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-blue)' }}
          >
            📦 Inventario de Artículos
          </button>
          <button
            className="neu-button"
            onClick={() => navigate('/admin/metricas')}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-blue)' }}
          >
            📊 Métricas
          </button>
          <button
            className="neu-button"
            onClick={() => navigate('/admin/compras')}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-orange)' }}
          >
            🛒 Compras
          </button>
          <button
            className="neu-button"
            onClick={() => navigate('/admin/waivers')}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-success)' }}
          >
            📝 Waiver
          </button>
          <button
            className="neu-button"
            onClick={() => navigate('/admin/pases')}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-orange)' }}
          >
            🎫 Pases anuales
          </button>
          <button
            className="neu-button"
            onClick={() => navigate('/admin/contrasenas')}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-orange)' }}
          >
            🔑 Contraseñas
          </button>
          <button
            className="neu-button"
            onClick={logout}
            style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--accent-danger)' }}
          >
            <LogOut size={20} /> Salir
          </button>
        </div>
      </div>

      <AforoTarjeta />

      {/* Cajas del día */}
      <div style={{ display: 'flex', gap: '20px', marginBottom: '20px', flexWrap: 'wrap' }}>
        {['Taquilla', 'Cafeteria', 'Eventos'].map(areaName => {
          let ef = 0, tarjeta = 0, trans = 0, clip = 0;
          let amex = 0, visa = 0, mastercard = 0;
          
          const ventasArea = (allData || []).filter(d => d.area === areaName);
          ventasArea.forEach(v => {
            if (v.pagoEfectivo !== undefined) {
              ef += parseFloat(v.pagoEfectivo || 0);
              // Desglosar por tipo de tarjeta si existen campos específicos
              amex += parseFloat(v.pagoAmex || 0);
              visa += parseFloat(v.pagoVisa || 0);
              mastercard += parseFloat(v.pagoMastercard || 0);
              // Si no tiene campos individuales, acumular en tarjeta legacy
              const tarjetaLegacy = parseFloat(v.pagoTarjeta || 0) + parseFloat(v.pagoDebito || 0) + parseFloat(v.pagoCredito || 0);
              const tarjetaDesglosada = parseFloat(v.pagoAmex || 0) + parseFloat(v.pagoVisa || 0) + parseFloat(v.pagoMastercard || 0);
              if (tarjetaDesglosada === 0 && tarjetaLegacy > 0) {
                tarjeta += tarjetaLegacy;
              }
              trans += parseFloat(v.pagoTransferencia || 0);
              clip += parseFloat(v.pagoClip || 0);
            } else {
              const ventaTotal = parseFloat(v.total || v.Total || 0);
              const metodo = v.metodoPago || v['Método de Pago'] || '';
              if (metodo.toLowerCase() === 'efectivo') ef += ventaTotal;
              else if (metodo.toLowerCase() === 'transferencia') trans += ventaTotal;
              else if (metodo.toLowerCase().includes('clip') || metodo.toLowerCase().includes('link')) clip += ventaTotal;
              else tarjeta += ventaTotal;
            }
          });
          const total = ef + amex + visa + mastercard + tarjeta + trans + clip;

          return (
            <div key={areaName} className="neu-box" style={{ padding: '20px', flex: '1', minWidth: '250px', position: 'relative' }}>
              <h3 style={{ margin: '0 0 15px 0', color: 'var(--accent-blue)', borderBottom: '2px solid var(--bg-color)', paddingBottom: '10px' }}>
                Caja {areaName === 'Cafeteria' ? 'Cafetería' : areaName}
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '0.9rem' }}>
                <div><strong>💵 Efectivo:</strong></div><div style={{ textAlign: 'right' }}>${ef.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</div>
                <div><strong>🟦 AMEX:</strong></div><div style={{ textAlign: 'right', color: amex > 0 ? 'var(--accent-blue)' : 'var(--text-muted)' }}>${amex.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</div>
                <div><strong>🔵 VISA:</strong></div><div style={{ textAlign: 'right', color: visa > 0 ? 'var(--accent-blue)' : 'var(--text-muted)' }}>${visa.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</div>
                <div><strong>🔴 MASTERCARD:</strong></div><div style={{ textAlign: 'right', color: mastercard > 0 ? 'var(--accent-blue)' : 'var(--text-muted)' }}>${mastercard.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</div>
                {tarjeta > 0 && (
                  <>
                    <div><strong>💳 Tarjeta (sin tipo):</strong></div><div style={{ textAlign: 'right', color: 'var(--text-muted)' }}>${tarjeta.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</div>
                  </>
                )}
                <div><strong>🏦 Transferencia:</strong></div><div style={{ textAlign: 'right' }}>${trans.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</div>
                {(clip > 0 || areaName === 'Eventos') && (
                  <>
                    <div><strong>🔗 Link de pago/CLIP:</strong></div>
                    <div style={{ textAlign: 'right', color: clip > 0 ? '#ea580c' : 'var(--text-muted)', fontWeight: clip > 0 ? 'bold' : 'normal' }}>
                      ${clip.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                    </div>
                  </>
                )}
                <div style={{ gridColumn: '1 / -1', borderTop: '1px solid var(--bg-color)', margin: '5px 0' }}></div>
                <div style={{ fontSize: '1rem', color: 'var(--accent-blue)' }}><strong>Total:</strong></div>
                <div style={{ textAlign: 'right', fontSize: '1rem', fontWeight: 'bold' }}>${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</div>
              </div>
              
            </div>
          );
        })}
      </div>

      {/* Totales Globales del Día (Todas las Áreas) */}
      {!loading && !error && allData && (
        <div style={{ marginBottom: '30px' }}>
          <h2 className="text-gradient-blue" style={{ marginBottom: '15px', fontSize: '1.5rem' }}>💰 Ganancias Globales del Día (3 Áreas)</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '15px' }}>
            <div className="neu-box" style={{ padding: '15px', textAlign: 'center', borderBottom: '4px solid var(--accent-success)' }}>
              <p style={{ margin: '0 0 8px 0', color: 'var(--text-muted)', fontWeight: 'bold', fontSize: '0.8rem' }}>💵 TOTAL EFECTIVO</p>
              <h2 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-main)' }}>
                ${granTotalEfectivo.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
              </h2>
            </div>
            <div className="neu-box" style={{ padding: '15px', textAlign: 'center', borderBottom: '4px solid #1c4ed8' }}>
              <p style={{ margin: '0 0 8px 0', color: 'var(--text-muted)', fontWeight: 'bold', fontSize: '0.8rem' }}>🟦 TOTAL AMEX</p>
              <h2 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-main)' }}>
                ${granTotalAmex.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
              </h2>
            </div>
            <div className="neu-box" style={{ padding: '15px', textAlign: 'center', borderBottom: '4px solid #3b82f6' }}>
              <p style={{ margin: '0 0 8px 0', color: 'var(--text-muted)', fontWeight: 'bold', fontSize: '0.8rem' }}>🔵 TOTAL VISA</p>
              <h2 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-main)' }}>
                ${granTotalVisa.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
              </h2>
            </div>
            <div className="neu-box" style={{ padding: '15px', textAlign: 'center', borderBottom: '4px solid #ef4444' }}>
              <p style={{ margin: '0 0 8px 0', color: 'var(--text-muted)', fontWeight: 'bold', fontSize: '0.8rem' }}>🔴 TOTAL MASTERCARD</p>
              <h2 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-main)' }}>
                ${granTotalMastercard.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
              </h2>
            </div>
            {granTotalTarjeta > 0 && (
              <div className="neu-box" style={{ padding: '15px', textAlign: 'center', borderBottom: '4px solid var(--accent-warning)' }}>
                <p style={{ margin: '0 0 8px 0', color: 'var(--text-muted)', fontWeight: 'bold', fontSize: '0.8rem' }}>💳 TARJETA (SIN TIPO)</p>
                <h2 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-main)' }}>
                  ${granTotalTarjeta.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </h2>
              </div>
            )}
            <div className="neu-box" style={{ padding: '15px', textAlign: 'center', borderBottom: '4px solid #a855f7' }}>
              <p style={{ margin: '0 0 8px 0', color: 'var(--text-muted)', fontWeight: 'bold', fontSize: '0.8rem' }}>🏦 TOTAL TRANSFERENCIA</p>
              <h2 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-main)' }}>
                ${granTotalTransferencia.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
              </h2>
            </div>
            {granTotalClip > 0 && (
              <div className="neu-box" style={{ padding: '15px', textAlign: 'center', borderBottom: '4px solid #ea580c' }}>
                <p style={{ margin: '0 0 8px 0', color: 'var(--text-muted)', fontWeight: 'bold', fontSize: '0.8rem' }}>🔗 TOTAL LINK/CLIP</p>
                <h2 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-main)' }}>
                  ${granTotalClip.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </h2>
              </div>
            )}
            <div className="neu-box" style={{ padding: '15px', textAlign: 'center', borderBottom: '4px solid var(--accent-blue)', background: 'rgba(59, 130, 246, 0.05)' }}>
              <p style={{ margin: '0 0 8px 0', color: 'var(--text-muted)', fontWeight: 'bold', fontSize: '0.8rem' }}>GRAN TOTAL DEL DÍA</p>
              <h2 className="text-gradient-blue" style={{ margin: 0, fontSize: '2rem' }}>
                ${granTotalGanancia.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
              </h2>
            </div>
          </div>
        </div>
      )}

      {/* Filtros */}
      <div className="neu-box" style={{ padding: '20px', marginBottom: '30px', display: 'flex', gap: '20px', alignItems: 'center' }}>
        <div>
          <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.85rem', fontWeight: 'bold' }}>FECHA</label>
          <input
            type="date"
            className="neu-input"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            style={{ width: '200px' }}
          />
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.85rem', fontWeight: 'bold' }}>ÁREA</label>
          <select
            className="neu-input"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            style={{ width: '200px' }}
          >
            <option value="Taquilla">Taquilla</option>
            <option value="Cafeteria">Cafetería</option>
            <option value="Eventos">Eventos</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '50px', color: 'var(--text-muted)' }}>
          <h3>Cargando reporte...</h3>
        </div>
      ) : error ? (
        <div style={{ textAlign: 'center', padding: '50px', color: 'var(--accent-danger)' }}>
          <h3>{error}</h3>
        </div>
      ) : data ? (
        <>
          {/* Solo mostrar calcetas si es Taquilla */}
          {area === 'Taquilla' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '30px' }}>
              <div className="neu-box" style={{ padding: '20px', textAlign: 'center' }}>
                <p style={{ margin: '0 0 10px 0', color: 'var(--text-muted)', fontWeight: 'bold' }}>CALCETAS VENDIDAS</p>
                <h2 style={{ margin: 0, fontSize: '2rem', color: 'var(--accent-blue)' }}>
                  {totalCalcetas}
                </h2>
              </div>
            </div>
          )}

          {/* Desglose Específico */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
            {area === 'Taquilla' ? (
              <>
                <div className="neu-box" style={{ padding: '20px' }}>
                  <h3 style={{ margin: '0 0 15px 0', borderBottom: '2px solid var(--bg-color)', paddingBottom: '10px' }}>
                    Entradas (Total: {totalSaltadores})
                  </h3>
                  {Object.keys(desgloseEntradas).length === 0 ? <p>No hay ventas</p> : null}
                  {Object.keys(desgloseEntradas).map(k => (
                    <div key={k} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span>{k}</span>
                      <strong>{desgloseEntradas[k]}</strong>
                    </div>
                  ))}
                </div>
                <div className="neu-box" style={{ padding: '20px' }}>
                  <h3 style={{ margin: '0 0 15px 0', borderBottom: '2px solid var(--bg-color)', paddingBottom: '10px' }}>
                    Adicionales
                  </h3>
                  {Object.keys(desgloseAdicionales).length === 0 ? <p>No hay adicionales</p> : null}
                  {Object.keys(desgloseAdicionales).map(k => (
                    <div key={k} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span>{k}</span>
                      <strong>{desgloseAdicionales[k]}</strong>
                    </div>
                  ))}
                </div>
                <div className="neu-box" style={{ padding: '20px' }}>
                  <h3 style={{ margin: '0 0 15px 0', borderBottom: '2px solid var(--bg-color)', paddingBottom: '10px' }}>
                    🧦 Calcetas por Talla (Total: {totalCalcetas})
                  </h3>
                  {Object.keys(desgloseTallasCalcetas).map(talla => {
                    const count = desgloseTallasCalcetas[talla];
                    if (count === 0 && talla === "Sin especificar") return null;
                    return (
                      <div key={talla} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <span>{talla === "Sin especificar" ? "Sin especificar" : `Talla ${talla}`}</span>
                        <strong>{count}</strong>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="neu-box" style={{ padding: '20px', gridColumn: '1 / -1' }}>
                <h3 style={{ margin: '0 0 15px 0', borderBottom: '2px solid var(--bg-color)', paddingBottom: '10px' }}>
                  Productos de Cafetería (Total Vendidos: {totalArticulosCafe})
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                  {Object.keys(desgloseCafe).length === 0 ? <p>No hay ventas</p> : null}
                  {Object.keys(desgloseCafe).map(k => (
                    <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px', background: 'var(--bg-color)', borderRadius: '8px', boxShadow: 'var(--shadow-inset)' }}>
                      <span>{k}</span>
                      <strong>{desgloseCafe[k]}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          {area === 'Taquilla' && <GuestList />}

          {(area === 'Taquilla' || area === 'Cafeteria') && (
            <div style={{ marginTop: 30 }}><TablaConceptos ventas={data} area={area} fecha={date} /></div>
          )}

          {/* Tabla de Registro de Ventas del Día */}
          <div className="neu-box" style={{ padding: '25px', marginTop: '30px', textAlign: 'left' }}>
            <h2 className="text-gradient-blue" style={{ marginTop: 0, fontSize: '1.6rem', marginBottom: '20px', borderBottom: '2px solid var(--bg-color)', paddingBottom: '12px' }}>
              📊 Registro de Ventas del Día
            </h2>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', color: 'var(--text-main)', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--bg-color)' }}>
                    <th style={{ padding: '12px 8px', color: 'var(--text-muted)' }}>Cajero</th>
                    <th style={{ padding: '12px 8px', color: 'var(--text-muted)' }}>Detalle</th>
                    <th style={{ padding: '12px 8px', color: 'var(--text-muted)' }}>Método</th>
                    <th style={{ padding: '12px 8px', color: 'var(--text-muted)' }}>Total</th>
                    <th style={{ padding: '12px 8px', color: 'var(--text-muted)', textAlign: 'center' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {data.length === 0 ? (
                    <tr>
                      <td colSpan="5" style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                        No hay registros de ventas para este día.
                      </td>
                    </tr>
                  ) : (
                    data.map((venta) => (
                      <tr key={venta.id} style={{ borderBottom: '1px solid var(--bg-color)' }}>
                        <td style={{ padding: '12px 8px' }}>
                          {venta.cajero}
                          {venta.folio && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{venta.folio}</div>}
                          {venta.cliente?.nombre && <div style={{ fontSize: '0.75rem', color: 'var(--accent-orange)' }}>{venta.cliente.nombre}</div>}
                        </td>
                        <td style={{ padding: '12px 8px', maxWidth: '420px', whiteSpace: 'normal', lineHeight: 1.4 }}>
                          {venta.area === 'Eventos' ? detalleCobroEvento(venta) : (detalleDeVenta(venta) || '—')}
                        </td>
                        <td style={{ padding: '12px 8px' }}>{venta.metodoPago}</td>
                        <td style={{ padding: '12px 8px', fontWeight: 'bold' }}>
                          ${parseFloat(venta.total).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                          <button
                            onClick={() => setEditingVenta(venta)}
                            className="neu-button"
                            style={{ padding: '6px 12px', marginRight: '10px', fontSize: '0.85rem', color: 'var(--accent-blue)', cursor: 'pointer' }}
                          >
                            ✏️ Editar
                          </button>
                          <button
                            onClick={() => handleDelete(venta)}
                            className="neu-button"
                            style={{ padding: '6px 12px', fontSize: '0.85rem', color: 'var(--accent-danger)', cursor: 'pointer' }}
                          >
                            🗑️ Borrar
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}

      {editingVenta && (
        <EditVentaModal
          venta={editingVenta}
          onClose={() => setEditingVenta(null)}
        />
      )}
    </div>
  );
};

// Componente Modal de Edición de Ventas
// Las ventas guardan el método como "Tarjeta (VISA)", "Mixto", "Link de pago/CLIP" o, en
// ventas viejas, "Debito"/"Credito". El selector solo tiene opciones genéricas, así que se
// normaliza; antes "Tarjeta (VISA)" no coincidía con ninguna opción, el selector mostraba
// "Efectivo" y al guardar el pago con tarjeta quedaba en $0.
const normalizarMetodo = (metodo = '') => {
  const m = metodo.toLowerCase();
  if (m.startsWith('tarjeta') || m === 'debito' || m === 'credito') return 'Tarjeta';
  if (m === 'mixto') return 'Mixto';
  if (m.includes('clip') || m.includes('link')) return 'Link de pago/CLIP';
  if (m === 'transferencia') return 'Transferencia';
  return 'Efectivo';
};
const marcaDeVenta = (venta) =>
  venta.tipoTarjeta || ((venta.metodoPago || '').match(/\((AMEX|VISA|MASTERCARD)\)/i)?.[1] || '').toUpperCase();

const EditVentaModal = ({ venta, onClose }) => {
  const metodoInicial = normalizarMetodo(venta.metodoPago);
  const [cajero, setCajero] = useState(venta.cajero || '');
  const [totalVal, setTotalVal] = useState(venta.total || '');
  const [metodoPago, setMetodoPago] = useState(metodoInicial);
  const [tipoTarjeta, setTipoTarjeta] = useState(marcaDeVenta(venta));
  const [pagoEfectivo, setPagoEfectivo] = useState(venta.pagoEfectivo !== undefined ? venta.pagoEfectivo : (metodoInicial === 'Efectivo' ? venta.total : 0));
  const [pagoTarjeta, setPagoTarjeta] = useState(venta.pagoTarjeta !== undefined ? venta.pagoTarjeta : (metodoInicial === 'Tarjeta' ? venta.total : 0));
  const [detalle, setDetalle] = useState(venta.entradas || venta.productos || '');
  // Taquilla y Cafetería se editan por renglones (concepto, cantidad, precio) y el total se
  // calcula solo; así el detalle y el total nunca dejan de coincidir. Eventos (abonos) se
  // edita como antes.
  const porRenglones = venta.area !== 'Eventos';
  const [renglones, setRenglones] = useState(() => conceptosDeVenta(venta).map((c, i) => ({
    ...(Array.isArray(venta.cart) && venta.cart[i] ? venta.cart[i] : {}),
    nombre: c.nombre, qty: String(c.qty), precio: String(c.precio),
  })));
  const totalRenglones = Math.round(renglones.reduce((s, r) => s + (parseInt(r.qty, 10) || 0) * (parseFloat(r.precio) || 0), 0) * 100) / 100;
  const cambiarRenglon = (i, campo, valor) => setRenglones(prev => prev.map((r, j) => (j === i ? { ...r, [campo]: valor } : r)));
  const [exitHour, setExitHour] = useState(venta.exitHour !== null && venta.exitHour !== undefined ? venta.exitHour : '');
  const [exitMinute, setExitMinute] = useState(venta.exitMinute !== null && venta.exitMinute !== undefined ? venta.exitMinute : '');
  const [submitting, setSubmitting] = useState(false);
  const isCardMethod = metodoPago === 'Tarjeta' || metodoPago === 'Mixto';

  const handleSave = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const updateData = {
        cajero,
        total: porRenglones ? totalRenglones : (parseFloat(totalVal) || 0),
        metodoPago,
      };

      const cardAmount = metodoPago === 'Mixto'
        ? (porRenglones ? Math.max(0, updateData.total - (parseFloat(pagoEfectivo) || 0)) : (parseFloat(pagoTarjeta) || 0))
        : (metodoPago === 'Tarjeta' ? updateData.total : 0);

      if (metodoPago === 'Mixto') {
        updateData.pagoEfectivo = parseFloat(pagoEfectivo) || 0;
        updateData.pagoTarjeta = cardAmount;
        updateData.pagoTransferencia = 0;
        updateData.pagoClip = 0;
        if (!porRenglones) updateData.total = updateData.pagoEfectivo + cardAmount;
      } else if (metodoPago === 'Efectivo') {
        updateData.pagoEfectivo = updateData.total;
        updateData.pagoTarjeta = 0;
        updateData.pagoTransferencia = 0;
        updateData.tipoTarjeta = null;
        updateData.pagoAmex = 0;
        updateData.pagoVisa = 0;
        updateData.pagoMastercard = 0;
      } else if (metodoPago === 'Transferencia') {
        updateData.pagoEfectivo = 0;
        updateData.pagoTarjeta = 0;
        updateData.pagoTransferencia = updateData.total;
        updateData.pagoClip = 0;
        updateData.tipoTarjeta = null;
        updateData.pagoAmex = 0;
        updateData.pagoVisa = 0;
        updateData.pagoMastercard = 0;
      } else if (metodoPago === 'Link de pago/CLIP') {
        updateData.pagoEfectivo = 0;
        updateData.pagoTarjeta = 0;
        updateData.pagoTransferencia = 0;
        updateData.pagoClip = updateData.total;
        updateData.tipoTarjeta = null;
        updateData.pagoAmex = 0;
        updateData.pagoVisa = 0;
        updateData.pagoMastercard = 0;
      } else {
        // Tarjeta
        updateData.pagoEfectivo = 0;
        updateData.pagoTarjeta = cardAmount;
        updateData.pagoTransferencia = 0;
        updateData.pagoClip = 0;
      }

      // Guardar tipo de tarjeta y montos por marca si aplica
      if (metodoPago === 'Tarjeta' || metodoPago === 'Mixto') {
        updateData.tipoTarjeta = tipoTarjeta || null;
        updateData.pagoAmex = tipoTarjeta === 'AMEX' ? cardAmount : 0;
        updateData.pagoVisa = tipoTarjeta === 'VISA' ? cardAmount : 0;
        updateData.pagoMastercard = tipoTarjeta === 'MASTERCARD' ? cardAmount : 0;
        // Un pago mixto se queda como "Mixto" (antes se renombraba a "Tarjeta (X)").
        if (metodoPago === 'Tarjeta' && tipoTarjeta) {
          updateData.metodoPago = `Tarjeta (${tipoTarjeta})`;
        }
      }

      if (porRenglones) {
        const cart = renglones
          .filter(r => r.nombre.trim() && (parseInt(r.qty, 10) || 0) > 0)
          .map(r => ({ ...r, nombre: r.nombre.trim(), qty: parseInt(r.qty, 10) || 1, precio: parseFloat(r.precio) || 0 }));
        const texto = (lista) => lista.map(r => `${r.qty}x ${r.nombre} ($${r.precio})`).join(' | ');
        updateData.cart = cart;
        if (venta.area === 'Taquilla') {
          updateData.entradas = texto(cart.filter(esEntrada)) || 'Ninguna';
          updateData.adicionales = texto(cart.filter(r => !esEntrada(r))) || 'Ninguno';
        } else {
          updateData.productos = texto(cart) || 'Ninguno';
        }
      }

      if (venta.area === 'Taquilla') {
        if (!porRenglones) updateData.entradas = detalle;
        if (exitHour !== '' && exitMinute !== '') {
          // La hora de salida es del día de la venta, no de hoy (editar una venta de ayer
          // la volvía "invitado activo" hoy).
          const exitDate = venta.timestamp ? new Date(venta.timestamp) : new Date();
          exitDate.setHours(parseInt(exitHour, 10), parseInt(exitMinute, 10), 0, 0);
          updateData.exitHour = parseInt(exitHour, 10);
          updateData.exitMinute = parseInt(exitMinute, 10);
          updateData.exitTimestamp = exitDate.getTime();
        } else {
          updateData.exitHour = null;
          updateData.exitMinute = null;
          updateData.exitTimestamp = null;
        }
      } else if (!porRenglones) {
        updateData.productos = detalle;
      }

      await updateDoc(doc(db, 'ventas', venta.id), updateData);
      invalidarResumen(venta.timestamp);
      avisar("Venta actualizada con éxito.");
      onClose();
    } catch (err) {
      console.error("Error al actualizar venta:", err);
      avisar("Hubo un error al guardar los cambios en Firebase.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" style={{ display: 'flex', position: 'fixed', zIndex: 1000, left: 0, top: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' }}>
      <div className="neu-box" style={{ padding: '30px', width: '90%', maxWidth: '500px', background: 'var(--bg-color)', borderRadius: '16px' }}>
        <h2 className="text-gradient-blue" style={{ marginTop: 0, marginBottom: '20px' }}>✏️ Editar Registro de Venta</h2>
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '15px', textAlign: 'left' }}>
          <div>
            <label style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>CAJERO</label>
            <input
              type="text"
              className="neu-input"
              value={cajero}
              onChange={(e) => setCajero(e.target.value)}
              required
              style={{ marginTop: '5px' }}
            />
          </div>

          {porRenglones ? (
            <div>
              <label style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>CONCEPTOS</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 70px 90px 30px', gap: 6, marginTop: 5, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                <span>Concepto</span><span>Cantidad</span><span>Precio c/u</span><span />
              </div>
              {renglones.map((r, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 70px 90px 30px', gap: 6, marginTop: 6 }}>
                  <input className="neu-input" value={r.nombre} onChange={(e) => cambiarRenglon(i, 'nombre', e.target.value)} style={{ padding: '8px 10px' }} />
                  <input className="neu-input" type="number" min="1" value={r.qty} onChange={(e) => cambiarRenglon(i, 'qty', e.target.value)} style={{ padding: '8px 6px' }} />
                  <input className="neu-input" type="number" step="0.01" value={r.precio} onChange={(e) => cambiarRenglon(i, 'precio', e.target.value)} style={{ padding: '8px 6px' }} />
                  <button type="button" className="neu-button" onClick={() => setRenglones(prev => prev.filter((_, j) => j !== i))} title="Quitar renglón" style={{ padding: 0, color: 'var(--accent-danger)' }}>✕</button>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                <button type="button" className="neu-button" onClick={() => setRenglones(prev => [...prev, { nombre: '', qty: '1', precio: '' }])} style={{ padding: '6px 12px', fontSize: '0.85rem' }}>+ Renglón</button>
                <strong>Total: ${totalRenglones.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>Para un descuento agrega un renglón "Descuento" con precio negativo (ej. -50).</div>
            </div>
          ) : (
            <div>
              <label style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>DETALLE</label>
              <input
                type="text"
                className="neu-input"
                value={detalle}
                onChange={(e) => setDetalle(e.target.value)}
                required
                style={{ marginTop: '5px' }}
              />
            </div>
          )}

          <div style={{ display: 'flex', gap: '15px' }}>
            {!porRenglones && (
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>TOTAL ($)</label>
                <input
                  type="number"
                  step="0.01"
                  className="neu-input"
                  value={totalVal}
                  onChange={(e) => setTotalVal(e.target.value)}
                  required
                  style={{ marginTop: '5px' }}
                />
              </div>
            )}
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>MÉTODO DE PAGO</label>
              <select
                className="neu-input"
                value={metodoPago}
                onChange={(e) => { setMetodoPago(e.target.value); setTipoTarjeta(''); }}
                style={{ marginTop: '5px' }}
              >
                <option value="Efectivo">Efectivo</option>
                <option value="Tarjeta">Tarjeta</option>
                <option value="Transferencia">Transferencia</option>
                <option value="Mixto">Mixto (Efectivo + Tarjeta)</option>
                {venta.area === 'Eventos' && (
                  <option value="Link de pago/CLIP">Link de pago/CLIP</option>
                )}
              </select>
            </div>
          </div>

          {metodoPago === 'Mixto' && (
            <div style={{ display: 'flex', gap: '15px' }}>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>PAGO EFECTIVO ($)</label>
                <input
                  type="number"
                  step="0.01"
                  className="neu-input"
                  value={pagoEfectivo}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value) || 0;
                    setPagoEfectivo(e.target.value);
                    const currentCard = parseFloat(pagoTarjeta) || 0;
                    setTotalVal((val + currentCard).toString());
                  }}
                  required
                  style={{ marginTop: '5px' }}
                />
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>PAGO TARJETA ($)</label>
                <input
                  type="number"
                  step="0.01"
                  className="neu-input"
                  readOnly={porRenglones}
                  value={porRenglones ? Math.max(0, totalRenglones - (parseFloat(pagoEfectivo) || 0)) : pagoTarjeta}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value) || 0;
                    setPagoTarjeta(e.target.value);
                    const currentCash = parseFloat(pagoEfectivo) || 0;
                    setTotalVal((currentCash + val).toString());
                  }}
                  required
                  style={{ marginTop: '5px' }}
                />
              </div>
            </div>
          )}

          {isCardMethod && (
            <div>
              <label style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>TIPO DE TARJETA</label>
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                {['AMEX', 'VISA', 'MASTERCARD'].map(brand => (
                  <button
                    key={brand}
                    type="button"
                    onClick={() => setTipoTarjeta(tipoTarjeta === brand ? '' : brand)}
                    className="neu-button"
                    style={{
                      flex: 1,
                      padding: '8px',
                      fontWeight: 'bold',
                      fontSize: '0.8rem',
                      color: tipoTarjeta === brand ? '#fff' : 'var(--text-muted)',
                      backgroundColor: tipoTarjeta === brand
                        ? (brand === 'AMEX' ? '#1a56db' : brand === 'VISA' ? '#1c64f2' : '#e3342f')
                        : 'transparent',
                      border: `2px solid ${tipoTarjeta === brand ? 'transparent' : 'var(--border-color)'}`,
                    }}
                  >
                    {brand}
                  </button>
                ))}
              </div>
            </div>
          )}

          {venta.area === 'Taquilla' && (
            <div>
              <label style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>HORA DE SALIDA MANUAL (HH:MM)</label>
              <div style={{ display: 'flex', gap: '10px', marginTop: '5px', alignItems: 'center' }}>
                <input
                  type="number"
                  placeholder="HH"
                  min="0"
                  max="23"
                  className="neu-input"
                  value={exitHour}
                  onChange={(e) => setExitHour(e.target.value)}
                  style={{ width: '70px', textAlign: 'center' }}
                />
                <span>:</span>
                <input
                  type="number"
                  placeholder="MM"
                  min="0"
                  max="59"
                  className="neu-input"
                  value={exitMinute}
                  onChange={(e) => setExitMinute(e.target.value)}
                  style={{ width: '70px', textAlign: 'center' }}
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>(dejar vacío si es SKY PASS o APOYO)</span>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: '15px', marginTop: '20px' }}>
            <button
              type="submit"
              className="neu-button"
              disabled={submitting}
              style={{ flex: 1, color: 'var(--accent-success)' }}
            >
              {submitting ? 'GUARDANDO...' : 'GUARDAR CAMBIOS'}
            </button>
            <button
              type="button"
              className="neu-button"
              onClick={onClose}
              disabled={submitting}
              style={{ flex: 1, color: 'var(--accent-danger)' }}
            >
              CANCELAR
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AdminDashboard;
