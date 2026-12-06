// Admin › Ventas por concepto (Taquilla y Cafetería): cantidad, precio individual, total,
// subtotal e IVA de cada concepto. La suma siempre es igual a lo cobrado: las ventas editadas
// a mano (por ejemplo, con descuento) van en "Descuentos y ajustes".
import { useMemo, useState } from 'react';
import { tablaConceptos, detalleDeVenta } from '../data/conceptos';

const pesos = (n) => `$${(Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const hora = (ts) => (ts ? new Date(ts).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : '');
const csv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const th = { padding: '10px 8px', color: 'var(--text-muted)', fontSize: '0.8rem', textAlign: 'right', whiteSpace: 'nowrap' };
const td = { padding: '9px 8px', textAlign: 'right', borderTop: '1px solid var(--bg-color)' };

const ListaVentas = ({ ids, ventas }) => {
  const lista = ventas.filter(v => ids.includes(v.id)).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
  return (
    <div style={{ padding: '6px 10px 10px 24px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
      {lista.map(v => (
        <div key={v.id} style={{ display: 'flex', gap: 12, padding: '3px 0' }}>
          <span style={{ minWidth: 80 }}>{v.folio || v.id.slice(0, 6)}</span>
          <span style={{ minWidth: 70 }}>{hora(v.timestamp)}</span>
          <span style={{ minWidth: 90 }}>{v.cajero}</span>
          <span style={{ flex: 1 }}>{detalleDeVenta(v)}</span>
          <strong style={{ color: 'var(--text-main)' }}>{pesos(v.total)}</strong>
        </div>
      ))}
    </div>
  );
};

const TablaConceptos = ({ ventas = [], area, fecha }) => {
  const [abierto, setAbierto] = useState(null);
  const t = useMemo(() => tablaConceptos(ventas), [ventas]);

  const exportar = () => {
    const filas = [['Concepto', 'Cantidad', 'Precio individual', 'Total', 'Subtotal', 'IVA']];
    t.filas.forEach(f => filas.push([f.concepto, f.cantidad, f.precioIndividual ?? '', f.total.toFixed(2), f.subtotal.toFixed(2), f.iva.toFixed(2)]));
    if (t.ajustes.ventas.length) filas.push(['Descuentos y ajustes', '', '', t.ajustes.total.toFixed(2), '', '']);
    filas.push(['TOTAL', t.filas.reduce((s, f) => s + f.cantidad, 0), '', t.total.toFixed(2), t.subtotal.toFixed(2), t.iva.toFixed(2)]);
    const url = URL.createObjectURL(new Blob(['﻿' + filas.map(f => f.map(csv).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `conceptos_${area}_${fecha}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="neu-box" style={{ padding: 20, marginBottom: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
        <div>
          <h3 className="text-gradient-blue" style={{ margin: 0 }}>🧾 Ventas por concepto · {area === 'Cafeteria' ? 'Cafetería' : area}</h3>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Toca un concepto para ver sus ventas. Subtotal = total ÷ 1.16 · IVA = total − subtotal.</div>
        </div>
        <button className="neu-button" onClick={exportar} disabled={!t.filas.length} style={{ padding: '8px 14px', color: 'var(--accent-success)', fontWeight: 'bold' }}>Exportar a Excel</button>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.92rem' }}>
          <thead>
            <tr>
              <th style={{ ...th, textAlign: 'left' }}>Concepto</th><th style={th}>Cantidad</th><th style={th}>Precio individual</th>
              <th style={th}>Total</th><th style={th}>Subtotal</th><th style={th}>IVA</th>
            </tr>
          </thead>
          <tbody>
            {t.filas.length === 0 && <tr><td colSpan={6} style={{ ...td, textAlign: 'center', color: 'var(--text-muted)' }}>No hay ventas</td></tr>}
            {t.filas.map(f => (
              <FilaConcepto key={f.concepto} f={f} abierto={abierto === f.concepto} onAlternar={() => setAbierto(a => (a === f.concepto ? null : f.concepto))} ventas={ventas} />
            ))}
            {t.ajustes.ventas.length > 0 && (
              <>
                <tr onClick={() => setAbierto(a => (a === '__ajustes' ? null : '__ajustes'))} style={{ cursor: 'pointer' }}>
                  <td style={{ ...td, textAlign: 'left', color: 'var(--accent-orange)' }}>{abierto === '__ajustes' ? '▾' : '▸'} Descuentos y ajustes <span style={{ fontSize: '0.75rem' }}>({t.ajustes.ventas.length} venta{t.ajustes.ventas.length > 1 ? 's' : ''} editada{t.ajustes.ventas.length > 1 ? 's' : ''})</span></td>
                  <td style={td} /><td style={td} />
                  <td style={{ ...td, color: 'var(--accent-orange)' }}>{pesos(t.ajustes.total)}</td><td style={td} /><td style={td} />
                </tr>
                {abierto === '__ajustes' && <tr><td colSpan={6}><ListaVentas ids={t.ajustes.ventas} ventas={ventas} /></td></tr>}
              </>
            )}
          </tbody>
          {t.filas.length > 0 && (
            <tfoot>
              <tr style={{ fontWeight: 'bold' }}>
                <td style={{ ...td, textAlign: 'left', borderTop: '2px solid var(--text-muted)' }}>Total</td>
                <td style={{ ...td, borderTop: '2px solid var(--text-muted)' }}>{t.filas.reduce((s, f) => s + f.cantidad, 0)}</td>
                <td style={{ ...td, borderTop: '2px solid var(--text-muted)' }} />
                <td style={{ ...td, borderTop: '2px solid var(--text-muted)' }}>{pesos(t.total)}</td>
                <td style={{ ...td, borderTop: '2px solid var(--text-muted)' }}>{pesos(t.subtotal)}</td>
                <td style={{ ...td, borderTop: '2px solid var(--text-muted)' }}>{pesos(t.iva)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {t.filas.length > 0 && (
        <div style={{ marginTop: 8, fontSize: '0.82rem', color: t.cuadra ? 'var(--accent-success)' : 'var(--accent-danger)', fontWeight: 'bold' }}>
          {t.cuadra ? `✓ Cuadra con lo cobrado en ${area === 'Cafeteria' ? 'Cafetería' : area} (${pesos(t.totalCobrado)})` : `⚠ No cuadra: cobrado ${pesos(t.totalCobrado)}`}
        </div>
      )}
    </div>
  );
};

const FilaConcepto = ({ f, abierto, onAlternar, ventas }) => (
  <>
    <tr onClick={onAlternar} style={{ cursor: 'pointer' }}>
      <td style={{ ...td, textAlign: 'left' }}>{abierto ? '▾' : '▸'} {f.concepto}</td>
      <td style={td}>{f.cantidad}</td>
      <td style={{ ...td, color: f.precioIndividual === null ? 'var(--text-muted)' : undefined }}>{f.precioIndividual === null ? '' : pesos(f.precioIndividual)}</td>
      <td style={{ ...td, fontWeight: 'bold' }}>{pesos(f.total)}</td>
      <td style={td}>{pesos(f.subtotal)}</td>
      <td style={td}>{pesos(f.iva)}</td>
    </tr>
    {abierto && <tr><td colSpan={6}><ListaVentas ids={f.ventas} ventas={ventas} /></td></tr>}
  </>
);

export default TablaConceptos;
