import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { useCaja } from '../context/CajaContext';
import { LogOut } from 'lucide-react';
import { db } from '../config/firebase';
import { collection, query, where, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import GuestList from '../components/GuestList';
import CerrarCajaModal from '../components/CerrarCajaModal';
import { VERSION_LABEL } from '../config/version';
import { buscarAbonoDeVenta, eliminarVentaDeAbono, folioDeVenta } from '../utils/abonos';
import { invalidarResumen } from '../utils/metricas';

const AdminDashboard = () => {
  const { logout } = useAuth();
  const { cajasData, abrirCaja } = useCaja();
  const navigate = useNavigate();

  const [closingCaja, setClosingCaja] = useState(null);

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

  // Procesamiento de métricas
  let totalEfectivo = 0;
  let totalTarjeta = 0;
  let totalTransferencia = 0;
  let totalAmex = 0;
  let totalVisa = 0;
  let totalMastercard = 0;
  let totalClip = 0;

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
      const ventaTotal = parseFloat(venta.total || venta.Total || 0);
      const metodo = venta.metodoPago || venta['Método de Pago'] || '';

      if (venta.pagoEfectivo !== undefined) {
        totalEfectivo += parseFloat(venta.pagoEfectivo || 0);
        totalAmex += parseFloat(venta.pagoAmex || 0);
        totalVisa += parseFloat(venta.pagoVisa || 0);
        totalMastercard += parseFloat(venta.pagoMastercard || 0);
        const tarjetaLegacy = parseFloat(venta.pagoTarjeta || 0) + parseFloat(venta.pagoDebito || 0) + parseFloat(venta.pagoCredito || 0);
        const tarjetaDesglosada = parseFloat(venta.pagoAmex || 0) + parseFloat(venta.pagoVisa || 0) + parseFloat(venta.pagoMastercard || 0);
        if (tarjetaDesglosada === 0 && tarjetaLegacy > 0) {
          totalTarjeta += tarjetaLegacy;
        }
        totalTransferencia += parseFloat(venta.pagoTransferencia || 0);
        totalClip += parseFloat(venta.pagoClip || 0);
      } else if (metodo.toLowerCase() === 'efectivo') {
        totalEfectivo += ventaTotal;
      } else if (metodo.toLowerCase() === 'transferencia') {
        totalTransferencia += ventaTotal;
      } else if (metodo.toLowerCase().includes('clip') || metodo.toLowerCase().includes('link')) {
        totalClip += ventaTotal;
      } else {
        totalTarjeta += ventaTotal;
      }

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
    if (window.confirm(aviso)) {
      try {
        if (esAbono) await eliminarVentaDeAbono(venta, encontrado);
        else await deleteDoc(doc(db, 'ventas', venta.id));
        invalidarResumen(venta.timestamp);
        alert("Venta eliminada exitosamente.");
      } catch (err) {
        console.error("Error al eliminar venta:", err);
        alert("Error al intentar eliminar la venta de Firebase.");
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

      {/* Cajas Abiertas / Cerradas */}
      <div style={{ display: 'flex', gap: '20px', marginBottom: '20px', flexWrap: 'wrap' }}>
        {['Taquilla', 'Cafeteria', 'Eventos'].map(areaName => {
          const cajaInfo = cajasData[areaName];
          const isCerrada = cajaInfo && cajaInfo.abierta === false;
          const isAbierta = !isCerrada;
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
          const totalesObj = { ef, deb: tarjeta + amex + visa + mastercard, cred: 0, trans, clip, amex, visa, mastercard, tarjetaSinTipo: tarjeta, totalGeneral: total };

          return (
            <div key={areaName} className="neu-box" style={{ padding: '20px', flex: '1', minWidth: '250px', position: 'relative' }}>
              <h3 style={{ margin: '0 0 15px 0', color: isAbierta ? 'var(--accent-blue)' : 'var(--text-muted)', borderBottom: '2px solid var(--bg-color)', paddingBottom: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Caja {areaName}</span>
                <span style={{ 
                  fontSize: '0.8rem', 
                  backgroundColor: isAbierta ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)', 
                  color: isAbierta ? 'var(--accent-success)' : 'var(--accent-danger)', 
                  padding: '2px 8px', 
                  borderRadius: '12px',
                  fontWeight: 'bold'
                }}>
                  {isAbierta ? 'Abierta' : 'Cerrada'}
                </span>
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '0.9rem', opacity: isAbierta ? 1 : 0.6 }}>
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
                <div style={{ fontSize: '1rem', color: isAbierta ? 'var(--accent-blue)' : 'inherit' }}><strong>Total:</strong></div>
                <div style={{ textAlign: 'right', fontSize: '1rem', fontWeight: 'bold' }}>${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</div>
              </div>
              
              {date !== todayStr ? (
                // El estado de las cajas siempre es el de HOY; los montos son de la fecha elegida.
                // Cerrar con otra fecha elegida cerraba la caja de hoy con montos de otro día.
                <button
                  className="neu-button"
                  style={{ width: '100%', marginTop: '15px', color: 'var(--text-muted)', fontSize: '0.85rem' }}
                  onClick={() => setDate(todayStr)}
                  title="El cierre de caja solo se hace con la fecha de hoy"
                >
                  Montos del {date.split('-').reverse().join('/')} · Ir a hoy para cerrar
                </button>
              ) : isAbierta ? (
                <button
                  className="neu-button"
                  style={{ width: '100%', marginTop: '15px', color: 'var(--accent-danger)' }}
                  onClick={() => setClosingCaja({ area: areaName, totales: totalesObj, ventas: ventasArea })}
                >
                  Cerrar Caja
                </button>
              ) : (
                <button 
                  className="neu-button" 
                  style={{ width: '100%', marginTop: '15px', color: 'var(--accent-success)' }}
                  onClick={async () => {
                    if (window.confirm(`¿Deseas volver a abrir la caja de ${areaName}?`)) {
                      await abrirCaja(areaName);
                    }
                  }}
                >
                  Reabrir Caja
                </button>
              )}
            </div>
          );
        })}
      </div>

      {closingCaja && (
        <CerrarCajaModal 
          area={closingCaja.area} 
          totalesSistema={closingCaja.totales}
          ventasData={closingCaja.ventas}
          onClose={() => setClosingCaja(null)}
          onSuccess={() => {}}
        />
      )}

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
                        <td style={{ padding: '12px 8px', maxWidth: '300px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {venta.entradas || venta.productos || 'Ninguno'}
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
        total: parseFloat(totalVal) || 0,
        metodoPago,
      };

      const cardAmount = metodoPago === 'Mixto' ? (parseFloat(pagoTarjeta) || 0) : (metodoPago === 'Tarjeta' ? updateData.total : 0);

      if (metodoPago === 'Mixto') {
        updateData.pagoEfectivo = parseFloat(pagoEfectivo) || 0;
        updateData.pagoTarjeta = cardAmount;
        updateData.pagoTransferencia = 0;
        updateData.pagoClip = 0;
        updateData.total = updateData.pagoEfectivo + cardAmount;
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

      if (venta.area === 'Taquilla') {
        updateData.entradas = detalle;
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
      } else {
        updateData.productos = detalle;
      }

      await updateDoc(doc(db, 'ventas', venta.id), updateData);
      invalidarResumen(venta.timestamp);
      alert("Venta actualizada con éxito.");
      onClose();
    } catch (err) {
      console.error("Error al actualizar venta:", err);
      alert("Hubo un error al guardar los cambios en Firebase.");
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

          <div>
            <label style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>DETALLE (BOLETOS / PRODUCTOS)</label>
            <input
              type="text"
              className="neu-input"
              value={detalle}
              onChange={(e) => setDetalle(e.target.value)}
              required
              style={{ marginTop: '5px' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '15px' }}>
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
                  value={pagoTarjeta}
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
