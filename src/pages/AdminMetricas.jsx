// Admin › Métricas: ventas de las 3 cajas con gráficas, productos más vendidos, días y horas
// de mayor venta, formas de pago, y costo, utilidad y margen por producto.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { ArrowLeft, Download, RefreshCw } from 'lucide-react';
import { db } from '../config/firebase';
import { useProductos } from '../context/ProductosContext';
import {
  AREAS, DIAS_SEMANA, METODOS, PRESETS, rangoDePreset, periodoAnterior, combinarResumenes,
  margenDeVendidos, totalesDeMargen, cambioPorcentual, fechaLocal, diasEntre,
} from '../data/metricas';
import { obtenerResumenes } from '../utils/metricas';
import { TarjetaGrafica, BarrasVerticales, BarrasHorizontales, Indicador } from '../components/Graficas';
import { COLOR_AREA, pesos } from '../components/graficasEstilo';

const NOMBRE_AREA = { Taquilla: 'Taquilla', Cafeteria: 'Cafetería', Eventos: 'Eventos' };
const ORDEN_SEMANA = [1, 2, 3, 4, 5, 6, 0]; // lunes a domingo
const pct = (x) => (x === null || x === undefined ? '—' : `${(x * 100).toFixed(1)}%`);
const fechaCorta = (iso) => { const [, m, d] = iso.split('-'); return `${d}/${m}`; };
const csv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

const botonFiltro = (activo) => ({
  padding: '8px 12px', fontSize: '0.82rem', fontWeight: activo ? 700 : 500,
  color: activo ? 'var(--accent-blue)' : 'var(--text-main)',
  border: activo ? '2px solid var(--accent-blue)' : '2px solid transparent',
});

const AdminMetricas = () => {
  const navigate = useNavigate();
  const { productos } = useProductos();
  const [hoy] = useState(() => fechaLocal(Date.now()));
  const [preset, setPreset] = useState('mes');
  const [rango, setRango] = useState(() => rangoDePreset('mes', hoy));
  const [area, setArea] = useState(null);
  const [medidaTop, setMedidaTop] = useState('total');
  const [resumenes, setResumenes] = useState([]);
  const [anteriores, setAnteriores] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [recargar, setRecargar] = useState(0);
  const [costos, setCostos] = useState({});

  useEffect(() => onSnapshot(doc(db, 'configuracion', 'costos'),
    (s) => setCostos(s.exists() ? (s.data().insumos || {}) : {}),
    (err) => console.error(err)), []);

  useEffect(() => {
    let vigente = true;
    const forzar = recargar > 0;
    (async () => {
      setCargando(true);
      setError('');
      try {
        const [actual, previo] = await Promise.all([
          obtenerResumenes(rango.desde, rango.hasta, { forzar }),
          obtenerResumenes(periodoAnterior(rango).desde, periodoAnterior(rango).hasta, { forzar }),
        ]);
        if (!vigente) return;
        setResumenes(actual);
        setAnteriores(previo);
      } catch (err) {
        console.error('Error al calcular métricas:', err);
        if (vigente) setError('No se pudieron calcular las métricas. Revisa la conexión.');
      } finally {
        if (vigente) setCargando(false);
      }
    })();
    return () => { vigente = false; };
  }, [rango, recargar]);

  const c = useMemo(() => combinarResumenes(resumenes, area), [resumenes, area]);
  const cAnt = useMemo(() => combinarResumenes(anteriores, area), [anteriores, area]);
  const filasMargen = useMemo(() => margenDeVendidos(c.productos, productos, costos), [c.productos, productos, costos]);
  const tm = useMemo(() => totalesDeMargen(filasMargen), [filasMargen]);

  const elegirPreset = (id) => { setPreset(id); setRango(rangoDePreset(id, hoy)); };
  const cambiarFecha = (campo, valor) => {
    if (!valor) return;
    setPreset('personalizado');
    setRango(r => {
      const nuevo = { ...r, [campo]: valor > hoy ? hoy : valor };
      return nuevo.desde > nuevo.hasta ? { desde: nuevo.hasta, hasta: nuevo.desde } : nuevo;
    });
  };

  const unDia = rango.desde === rango.hasta;
  const nombreArea = area ? NOMBRE_AREA[area] : 'las 3 cajas';

  const porDia = c.dias.map(d => ({ etiqueta: fechaCorta(d.fecha), valor: d.total, detalle: `${DIAS_SEMANA[new Date(`${d.fecha}T12:00`).getDay()]} ${fechaCorta(d.fecha)} · ${d.tickets} tickets` }));
  const porSemana = ORDEN_SEMANA.map(i => ({ etiqueta: DIAS_SEMANA[i].slice(0, 3), valor: c.promedioDiaSemana[i], detalle: `${DIAS_SEMANA[i]} · promedio de ${c.diasPorSemana[i]} día(s)` }));
  const horas = c.porHora.map((v, h) => ({ h, v }));
  const maxHora = Math.max(0, ...horas.map(x => x.v));
  const conVenta = horas.filter(x => x.v > maxHora * 0.005);
  const hIni = conVenta.length ? Math.min(...conVenta.map(x => x.h)) : 9;
  const hFin = conVenta.length ? Math.max(...conVenta.map(x => x.h)) : 21;
  const porHora = horas.filter(x => x.h >= hIni && x.h <= hFin).map(x => ({ etiqueta: `${x.h}h`, valor: x.v, detalle: `${x.h}:00 a ${x.h}:59` }));
  const top = c.productos.filter(p => !p.sinDetalle).sort((a, b) => b[medidaTop] - a[medidaTop]).slice(0, 10)
    .map(p => ({ etiqueta: p.nombre, nota: area ? null : NOMBRE_AREA[p.area], valor: p[medidaTop], color: COLOR_AREA[p.area] }));
  const mejorDia = [...c.dias].sort((a, b) => b.total - a.total)[0];
  const mejorSemana = ORDEN_SEMANA.reduce((m, i) => (c.promedioDiaSemana[i] > c.promedioDiaSemana[m] ? i : m), ORDEN_SEMANA[0]);
  const mejorHora = horas.reduce((m, x) => (x.v > m.v ? x : m), { h: null, v: 0 });
  const mejorProducto = c.productos.find(p => !p.sinDetalle);

  const exportar = () => {
    const filas = [['Producto', 'Caja', 'Vendidos', 'Ingresos', 'Costo', 'Utilidad', 'Margen %']];
    filasMargen.forEach(f => filas.push([f.nombre, NOMBRE_AREA[f.area] || f.area, f.qty, f.total.toFixed(2),
      f.costo === null ? '' : f.costo.toFixed(2), f.utilidad === null ? '' : f.utilidad.toFixed(2), f.margen === null ? '' : (f.margen * 100).toFixed(1)]));
    filas.push([]);
    filas.push(['Día', 'Ventas', 'Tickets']);
    c.dias.forEach(d => filas.push([d.fecha, d.total.toFixed(2), d.tickets]));
    const url = URL.createObjectURL(new Blob(['﻿' + filas.map(f => f.map(csv).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `metricas_${area || 'todas'}_${rango.desde}_a_${rango.hasta}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ padding: '24px 32px', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <div>
          <button className="neu-button" onClick={() => navigate('/admin')} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <ArrowLeft size={16} /> Volver al Dashboard
          </button>
          <h1 className="text-gradient-blue" style={{ margin: 0, fontSize: '2rem' }}>Métricas</h1>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>Ventas, productos más vendidos y utilidad de {nombreArea}.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="neu-button" onClick={() => setRecargar(n => n + 1)} disabled={cargando} title="Vuelve a calcular con las ventas (si se corrigió algo de días anteriores)"
            style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <RefreshCw size={16} /> Recalcular
          </button>
          <button className="neu-button" onClick={exportar} disabled={cargando || !c.tickets} style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-success)', fontWeight: 'bold' }}>
            <Download size={16} /> Exportar a Excel
          </button>
        </div>
      </div>

      {/* Filtros en un solo renglón */}
      <div className="neu-box" style={{ padding: 14, marginBottom: 16, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {PRESETS.map(p => <button key={p.id} className="neu-button" onClick={() => elegirPreset(p.id)} style={botonFiltro(preset === p.id)}>{p.nombre}</button>)}
        <input type="date" className="neu-input" value={rango.desde} max={hoy} onChange={(e) => cambiarFecha('desde', e.target.value)} style={{ width: 150, padding: '8px 10px' }} />
        <span style={{ color: 'var(--text-muted)' }}>a</span>
        <input type="date" className="neu-input" value={rango.hasta} max={hoy} onChange={(e) => cambiarFecha('hasta', e.target.value)} style={{ width: 150, padding: '8px 10px' }} />
        <span style={{ width: 1, height: 28, background: 'var(--text-muted)', opacity: 0.3, margin: '0 6px' }} />
        {[null, ...AREAS].map(a => (
          <button key={a || 'todas'} className="neu-button" onClick={() => setArea(a)} style={botonFiltro(area === a)}>
            {a ? NOMBRE_AREA[a] : 'Las 3 cajas'}
          </button>
        ))}
      </div>

      {error && <p style={{ color: 'var(--accent-danger)' }}>{error}</p>}
      {cargando && <p style={{ color: 'var(--text-muted)' }}>Calculando... (la primera vez que se consulta un periodo largo puede tardar unos segundos)</p>}

      <div style={{ opacity: cargando ? 0.5 : 1, transition: 'opacity .2s' }}>
        {/* Indicadores */}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
          <Indicador titulo="Ventas" valor={pesos(c.total)} cambio={cambioPorcentual(c.total, cAnt.total)} />
          <Indicador titulo="Tickets" valor={c.tickets.toLocaleString('es-MX')} cambio={cambioPorcentual(c.tickets, cAnt.tickets)} />
          <Indicador titulo="Ticket promedio" valor={pesos(c.ticketPromedio)} cambio={cambioPorcentual(c.ticketPromedio, cAnt.ticketPromedio)} />
          <Indicador titulo="Utilidad estimada" valor={pesos(tm.utilidad)} nota={`Costo ${pesos(tm.costo)}`} />
          <Indicador titulo="Margen" valor={pct(tm.margen)} nota={`Con costo: ${pct(tm.cobertura)} de las ventas`} />
        </div>

        {/* Resumen en palabras */}
        {c.tickets > 0 && (
          <div className="neu-box" style={{ padding: '12px 16px', marginBottom: 16, fontSize: '0.9rem', lineHeight: 1.6 }}>
            {!unDia && mejorDia && <>📅 Mejor día: <strong>{DIAS_SEMANA[new Date(`${mejorDia.fecha}T12:00`).getDay()]} {fechaCorta(mejorDia.fecha)}</strong> con {pesos(mejorDia.total)}. </>}
            {!unDia && <>📈 El día de la semana que más vende: <strong>{DIAS_SEMANA[mejorSemana]}</strong> (promedio {pesos(c.promedioDiaSemana[mejorSemana])}). </>}
            {mejorHora.h !== null && <>⏰ Hora pico: <strong>{mejorHora.h}:00 a {mejorHora.h}:59</strong>. </>}
            {mejorProducto && <>🏆 Producto con más ingresos: <strong>{mejorProducto.nombre}</strong> ({pesos(mejorProducto.total)}).</>}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))', gap: 16, marginBottom: 16 }}>
          {!unDia && (
            <TarjetaGrafica titulo="Ventas por día" subtitulo={`${fechaCorta(rango.desde)} al ${fechaCorta(rango.hasta)} · ${nombreArea}`}
              tabla={{ columnas: ['Día', 'Ventas', 'Tickets'], filas: c.dias.map(d => [d.fecha, pesos(d.total), d.tickets]) }}>
              <BarrasVerticales datos={porDia} />
            </TarjetaGrafica>
          )}
          {!unDia && (
            <TarjetaGrafica titulo="Días de mayor venta" subtitulo="Venta promedio por día de la semana"
              tabla={{ columnas: ['Día', 'Promedio', 'Días en el periodo'], filas: ORDEN_SEMANA.map(i => [DIAS_SEMANA[i], pesos(c.promedioDiaSemana[i]), c.diasPorSemana[i]]) }}>
              <BarrasVerticales datos={porSemana} />
            </TarjetaGrafica>
          )}
          {area !== 'Eventos' && (
            <TarjetaGrafica titulo="Horas pico" subtitulo={`Ventas por hora del día (suma del periodo)${area ? '' : ' · Taquilla y Cafetería'}`}
              tabla={{ columnas: ['Hora', 'Ventas'], filas: porHora.map(h => [h.detalle, pesos(h.valor)]) }}>
              <BarrasVerticales datos={porHora} />
            </TarjetaGrafica>
          )}
          {!area && (
            <TarjetaGrafica titulo="Ventas por caja" subtitulo="Taquilla, Cafetería y Eventos (abonos)">
              <BarrasHorizontales datos={AREAS.map(a => ({ etiqueta: NOMBRE_AREA[a], valor: c.porArea[a].total, color: COLOR_AREA[a], nota: `${c.porArea[a].tickets} tickets` }))} />
            </TarjetaGrafica>
          )}
          <TarjetaGrafica titulo={`Top 10 productos · ${nombreArea}`} subtitulo={`${medidaTop === 'total' ? 'Por ingresos' : 'Por unidades vendidas'} · sin abonos de eventos ni ventas antiguas sin detalle`}
            accion={(
              <button type="button" onClick={() => setMedidaTop(m => (m === 'total' ? 'qty' : 'total'))}
                style={{ fontSize: '0.75rem', padding: '4px 10px', borderRadius: 6, border: '1px solid var(--viz-reja)', background: 'transparent', color: 'var(--viz-texto-2)', cursor: 'pointer' }}>
                {medidaTop === 'total' ? 'Ver unidades' : 'Ver ingresos'}
              </button>
            )}>
            <BarrasHorizontales datos={top} formato={medidaTop === 'total' ? pesos : (n) => `${n.toLocaleString('es-MX')} pzs`} />
            {!area && top.length > 0 && (
              <div style={{ display: 'flex', gap: 14, marginTop: 10, fontSize: '0.75rem', color: 'var(--viz-texto-2)' }}>
                {AREAS.map(a => <span key={a} style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: COLOR_AREA[a] }} />{NOMBRE_AREA[a]}</span>)}
              </div>
            )}
          </TarjetaGrafica>
          <TarjetaGrafica titulo="Formas de pago" subtitulo={nombreArea}>
            <BarrasHorizontales datos={METODOS.map(m => ({ etiqueta: m, valor: c.porMetodo[m] || 0 }))} />
          </TarjetaGrafica>
        </div>

        {/* Margen por producto */}
        <div className="neu-box" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Utilidad por producto · {nombreArea}</h3>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Costo con los precios actuales de los insumos. Los productos sin costo se capturan en <a href="#/admin/compras" style={{ color: 'var(--accent-blue)' }}>Compras</a> o en Inventario de Artículos.
            </span>
          </div>
          <div style={{ overflowX: 'auto', marginTop: 10 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ color: 'var(--text-muted)', textAlign: 'right' }}>
                  <th style={{ textAlign: 'left', padding: 8 }}>Producto</th>
                  {!area && <th style={{ textAlign: 'left', padding: 8 }}>Caja</th>}
                  <th style={{ padding: 8 }}>Vendidos</th><th style={{ padding: 8 }}>Ingresos</th><th style={{ padding: 8 }}>Costo</th>
                  <th style={{ padding: 8 }}>Utilidad</th><th style={{ padding: 8 }}>Margen</th>
                </tr>
              </thead>
              <tbody>
                {filasMargen.length === 0 && <tr><td colSpan={7} style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>Sin ventas en este periodo</td></tr>}
                {filasMargen.map(f => (
                  <tr key={`${f.area}|${f.nombre}`} style={{ borderTop: '1px solid var(--bg-color)', textAlign: 'right' }}>
                    <td style={{ textAlign: 'left', padding: 8 }}>{f.nombre}</td>
                    {!area && <td style={{ textAlign: 'left', padding: 8 }}>
                      <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: COLOR_AREA[f.area], marginRight: 6 }} className="viz-root" />{NOMBRE_AREA[f.area] || f.area}
                    </td>}
                    <td style={{ padding: 8 }}>{f.qty.toLocaleString('es-MX')}</td>
                    <td style={{ padding: 8 }}>{pesos(f.total)}</td>
                    <td style={{ padding: 8, color: f.costo === null ? 'var(--text-muted)' : undefined }}>{f.costo === null ? 'sin costo' : pesos(f.costo)}</td>
                    <td style={{ padding: 8 }}>{f.utilidad === null ? '—' : pesos(f.utilidad)}</td>
                    <td style={{ padding: 8, fontWeight: 700 }}>{pct(f.margen)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 10 }}>
          Periodo de {diasEntre(rango.desde, rango.hasta).length} día(s). La comparación es contra los {diasEntre(rango.desde, rango.hasta).length} días anteriores.
          Eventos cuenta los abonos cobrados en el periodo.
        </p>
      </div>
    </div>
  );
};

export default AdminMetricas;
