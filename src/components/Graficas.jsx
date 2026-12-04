// Gráficas sencillas en SVG/HTML para Admin › Métricas.
// Barras delgadas con punta redondeada, rejilla tenue, una sola escala, valor al pasar el
// mouse y opción de ver los datos como tabla.
import { useState } from 'react';
import { pesos } from './graficasEstilo';

// Tarjeta con título, subtítulo y botón para ver la tabla de datos.
export const TarjetaGrafica = ({ titulo, subtitulo, tabla, children, accion }) => {
  const [verTabla, setVerTabla] = useState(false);
  return (
    <div className="viz-root" style={{ background: 'var(--viz-superficie)', color: 'var(--viz-texto)', borderRadius: 12, padding: '16px 18px', border: '1px solid var(--viz-reja)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: '1rem' }}>{titulo}</div>
          {subtitulo && <div style={{ fontSize: '0.78rem', color: 'var(--viz-texto-2)' }}>{subtitulo}</div>}
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {accion}
          {tabla && (
            <button type="button" onClick={() => setVerTabla(v => !v)}
              style={{ fontSize: '0.75rem', padding: '4px 10px', borderRadius: 6, border: '1px solid var(--viz-reja)', background: 'transparent', color: 'var(--viz-texto-2)', cursor: 'pointer' }}>
              {verTabla ? 'Ver gráfica' : 'Ver tabla'}
            </button>
          )}
        </div>
      </div>
      {verTabla && tabla ? <TablaDatos {...tabla} /> : children}
    </div>
  );
};

const TablaDatos = ({ columnas, filas }) => (
  <div style={{ maxHeight: 320, overflowY: 'auto' }}>
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
      <thead><tr>{columnas.map(c => <th key={c} style={{ textAlign: 'left', padding: '4px 6px', color: 'var(--viz-texto-2)', borderBottom: '1px solid var(--viz-reja)', fontWeight: 600 }}>{c}</th>)}</tr></thead>
      <tbody>{filas.map((f, i) => <tr key={i}>{f.map((v, j) => <td key={j} style={{ padding: '4px 6px', borderBottom: '1px solid var(--viz-reja)' }}>{v}</td>)}</tr>)}</tbody>
    </table>
  </div>
);

// Escala "bonita" para el eje: 0 .. máximo redondeado, con 4 divisiones.
const escala = (max) => {
  if (max <= 0) return { tope: 1, pasos: [0] };
  const bruto = max / 4;
  const mag = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map(k => k * mag).find(p => p >= bruto);
  return { tope: paso * 4, pasos: [0, 1, 2, 3, 4].map(i => i * paso) };
};
const corto = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(Math.round(n)));

// Barras verticales. datos: [{ etiqueta, valor, detalle }]
export const BarrasVerticales = ({ datos, formato = pesos, alto = 220, color = 'var(--serie-1)', vacio = 'Sin ventas en este periodo' }) => {
  const [activo, setActivo] = useState(null);
  const max = Math.max(0, ...datos.map(d => d.valor));
  if (!datos.length || max <= 0) return <div style={{ height: alto, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--viz-texto-2)' }}>{vacio}</div>;
  const W = 720, H = alto, izq = 46, abajo = 26, arriba = 18;
  const { tope, pasos } = escala(max);
  const banda = (W - izq) / datos.length;
  const ancho = Math.max(2, Math.min(42, banda - 2));
  const y = (v) => arriba + (H - arriba - abajo) * (1 - v / tope);
  const cada = Math.ceil(datos.length / 16);
  const iMax = datos.findIndex(d => d.valor === max);
  const barra = (x, v) => {
    const top = y(v), base = y(0), r = Math.min(4, ancho / 2, base - top);
    if (base - top < 0.5) return '';
    return `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + ancho - r} Q${x + ancho},${top} ${x + ancho},${top + r} V${base} Z`;
  };
  const a = activo !== null ? datos[activo] : null;
  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Gráfica de barras" style={{ display: 'block' }}>
        {pasos.map(p => (
          <g key={p}>
            <line x1={izq} x2={W} y1={y(p)} y2={y(p)} stroke="var(--viz-reja)" strokeWidth="1" />
            <text x={izq - 6} y={y(p) + 4} textAnchor="end" fontSize="11" fill="var(--viz-texto-2)">{corto(p)}</text>
          </g>
        ))}
        {datos.map((d, i) => {
          const x = izq + i * banda + (banda - ancho) / 2;
          return (
            <g key={i} onPointerEnter={() => setActivo(i)} onPointerLeave={() => setActivo(null)}>
              <rect x={izq + i * banda} y={arriba} width={banda} height={H - arriba - abajo} fill="transparent" />
              <path d={barra(x, d.valor)} fill={color} opacity={activo === null || activo === i ? 1 : 0.55} />
              {i % cada === 0 && <text x={izq + i * banda + banda / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--viz-texto-2)">{d.etiqueta}</text>}
              {i === iMax && activo === null && <text x={x + ancho / 2} y={y(d.valor) - 5} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--viz-texto)">{formato(d.valor)}</text>}
            </g>
          );
        })}
      </svg>
      {a && (
        <div style={{ position: 'absolute', top: 0, left: `${Math.min(80, Math.max(0, ((izq + activo * banda) / W) * 100 - 5))}%`, pointerEvents: 'none',
          background: 'var(--viz-superficie)', border: '1px solid var(--viz-reja)', borderRadius: 8, padding: '6px 10px', boxShadow: '0 4px 12px rgba(0,0,0,.15)', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
          <div style={{ fontWeight: 700 }}>{formato(a.valor)}</div>
          <div style={{ color: 'var(--viz-texto-2)' }}>{a.detalle || a.etiqueta}</div>
        </div>
      )}
    </div>
  );
};

// Barras horizontales con el nombre a la izquierda y el valor a la derecha.
// datos: [{ etiqueta, valor, color, nota }]
export const BarrasHorizontales = ({ datos, formato = pesos, vacio = 'Sin ventas en este periodo' }) => {
  const [activo, setActivo] = useState(null);
  const max = Math.max(0, ...datos.map(d => d.valor));
  if (!datos.length || max <= 0) return <div style={{ padding: 30, textAlign: 'center', color: 'var(--viz-texto-2)' }}>{vacio}</div>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {datos.map((d, i) => (
        <div key={i} onPointerEnter={() => setActivo(i)} onPointerLeave={() => setActivo(null)}
          style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, 38%) 1fr auto', alignItems: 'center', gap: 10, padding: '2px 4px', borderRadius: 6, background: activo === i ? 'var(--viz-reja)' : 'transparent' }}>
          <span style={{ fontSize: '0.82rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d.etiqueta}>
            {d.etiqueta}{d.nota && <span style={{ color: 'var(--viz-texto-2)' }}> · {d.nota}</span>}
          </span>
          <div style={{ height: 14 }}>
            <div style={{ width: `${Math.max(1, (d.valor / max) * 100)}%`, height: '100%', background: d.color || 'var(--serie-1)', borderRadius: '0 4px 4px 0' }} />
          </div>
          <span style={{ fontSize: '0.82rem', fontWeight: 700, minWidth: 70, textAlign: 'right' }}>{formato(d.valor)}</span>
        </div>
      ))}
    </div>
  );
};

// Número principal con comparación contra el periodo anterior.
export const Indicador = ({ titulo, valor, cambio, nota }) => (
  <div className="viz-root" style={{ background: 'var(--viz-superficie)', color: 'var(--viz-texto)', borderRadius: 12, padding: '14px 16px', border: '1px solid var(--viz-reja)', minWidth: 150, flex: 1 }}>
    <div style={{ fontSize: '0.75rem', color: 'var(--viz-texto-2)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{titulo}</div>
    <div style={{ fontSize: '1.6rem', fontWeight: 800, margin: '2px 0' }}>{valor}</div>
    {cambio !== undefined && cambio !== null && (
      <div style={{ fontSize: '0.78rem', color: 'var(--viz-texto-2)' }}>
        <span style={{ fontWeight: 700 }}>{cambio >= 0 ? '▲' : '▼'} {Math.abs(cambio * 100).toFixed(1)}%</span> vs. periodo anterior
      </div>
    )}
    {nota && <div style={{ fontSize: '0.75rem', color: 'var(--viz-texto-2)' }}>{nota}</div>}
  </div>
);
