// Admin › Compras: costo de cada insumo, margen de cada producto del catálogo, proveedores y
// pedidos (sugeridos con lo que está por agotarse, enviados por WhatsApp y recibidos al inventario).
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { ArrowLeft, Plus, Save, Trash2 } from 'lucide-react';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { useProductos } from '../context/ProductosContext';
import { CATEGORIAS_INSUMOS, getCategoriaInsumo, nombresInsumos } from '../data/insumos';
import { costoDeProducto, margen, fechaLocal } from '../data/metricas';
import { ESTADOS_PEDIDO, sugerirPedido, totalPedido, mensajePedido, telefonoWhatsApp } from '../data/compras';
import { guardarCostos, guardarProveedor, borrarProveedor, guardarPedido, marcarPedido, recibirPedido } from '../utils/compras';
import { existenciasAl } from '../utils/inventario';
import { avisar, confirmar } from '../utils/avisos';

const PESTANAS = [['costos', '💲 Costos de insumos'], ['margen', '📈 Margen por producto'], ['proveedores', '🚚 Proveedores'], ['pedidos', '🧾 Pedidos']];
const pesos = (n, dec = 0) => `$${(Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: dec, maximumFractionDigits: 2 })}`;
const pct = (x) => (x === null || x === undefined ? '—' : `${(x * 100).toFixed(1)}%`);
const celda = { padding: '8px 10px', borderBottom: '1px solid var(--bg-color)' };
const modal = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 };
const panel = { width: '100%', maxWidth: 720, maxHeight: '90vh', overflowY: 'auto', padding: 24, background: 'var(--bg-color)' };

// ── Costos de insumos ──
const Costos = ({ costos, existencias, quien }) => {
  const [categoria, setCategoria] = useState('Todos');
  const [editados, setEditados] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState('');
  const lista = nombresInsumos(existencias).filter(n => categoria === 'Todos' || getCategoriaInsumo(n) === categoria);
  const valor = (n) => (editados[n] !== undefined ? editados[n] : (costos[n] ?? ''));
  const cambios = Object.keys(editados).length;

  const guardar = async () => {
    setGuardando(true);
    const nuevos = { ...costos };
    Object.entries(editados).forEach(([n, v]) => { if (v === '' || v === null) delete nuevos[n]; else nuevos[n] = Math.max(0, parseFloat(v) || 0); });
    try {
      await guardarCostos(nuevos, quien);
      setEditados({});
      setAviso(`Costos guardados (${cambios}).`);
    } catch (err) { console.error(err); setAviso('No se pudieron guardar los costos.'); }
    setGuardando(false);
  };

  return (
    <div className="neu-box" style={{ padding: 18 }}>
      <p style={{ marginTop: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
        Lo que te cuesta <strong>una unidad</strong> de cada insumo (la misma unidad del inventario). Se usa para calcular el costo de cada producto con su receta.
        Al recibir un pedido con precio, el costo se actualiza solo.
      </p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
        {CATEGORIAS_INSUMOS.map(c => <button key={c} className="neu-button" onClick={() => setCategoria(c)} style={{ padding: '6px 12px', fontSize: '0.8rem', color: categoria === c ? 'var(--accent-blue)' : undefined, fontWeight: categoria === c ? 700 : 500 }}>{c}</button>)}
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
        <thead><tr style={{ color: 'var(--text-muted)' }}><th style={{ ...celda, textAlign: 'left' }}>Insumo</th><th style={{ ...celda, textAlign: 'right' }}>Existencia</th><th style={{ ...celda, textAlign: 'right' }}>Costo por unidad</th></tr></thead>
        <tbody>
          {lista.map(n => (
            <tr key={n}>
              <td style={celda}>{n}<div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{getCategoriaInsumo(n)}</div></td>
              <td style={{ ...celda, textAlign: 'right', color: (existencias[n] ?? 0) < 0 ? 'var(--accent-danger)' : undefined }}>{existencias[n] ?? '—'}</td>
              <td style={{ ...celda, textAlign: 'right' }}>
                <input className="neu-input" type="number" min="0" step="0.01" value={valor(n)} placeholder="Sin costo"
                  onChange={(e) => setEditados(x => ({ ...x, [n]: e.target.value }))} style={{ width: 120, padding: '6px 10px', textAlign: 'right' }} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12, marginTop: 14, position: 'sticky', bottom: 0, background: 'var(--bg-color)', padding: '10px 0' }}>
        {aviso && <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{aviso}</span>}
        <button className="neu-button" onClick={guardar} disabled={!cambios || guardando} style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-success)', fontWeight: 'bold' }}>
          <Save size={16} /> {guardando ? 'Guardando...' : `Guardar costos${cambios ? ` (${cambios})` : ''}`}
        </button>
      </div>
    </div>
  );
};

// ── Margen del catálogo ──
const MargenCatalogo = ({ productos, costos }) => {
  const [area, setArea] = useState('Cafeteria');
  const filas = productos.filter(p => p.area === area && p.activo !== false && !p.precioAbierto).map(p => {
    const { costo, fuente } = costoDeProducto(p, costos);
    return { ...p, costo, fuente, utilidad: costo === null ? null : p.precio - costo, margen: margen(p.precio, costo) };
  }).sort((a, b) => (a.margen ?? 2) - (b.margen ?? 2));
  return (
    <div className="neu-box" style={{ padding: 18 }}>
      <p style={{ marginTop: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
        Ganancia de cada producto con el precio de venta actual. El costo sale de la <strong>receta</strong> (con los costos de insumos) o del
        <strong> costo por unidad</strong> capturado en Inventario de Artículos. Ordenados del margen más bajo al más alto.
      </p>
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        {['Cafeteria', 'Taquilla'].map(a => <button key={a} className="neu-button" onClick={() => setArea(a)} style={{ padding: '6px 14px', color: area === a ? 'var(--accent-blue)' : undefined, fontWeight: area === a ? 700 : 500 }}>{a === 'Cafeteria' ? 'Cafetería' : a}</button>)}
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
        <thead><tr style={{ color: 'var(--text-muted)', textAlign: 'right' }}>
          <th style={{ ...celda, textAlign: 'left' }}>Producto</th><th style={celda}>Precio</th><th style={celda}>Costo</th><th style={celda}>Utilidad</th><th style={celda}>Margen</th><th style={{ ...celda, textAlign: 'left' }}>Costo de</th>
        </tr></thead>
        <tbody>
          {filas.map(f => (
            <tr key={f.id} style={{ textAlign: 'right' }}>
              <td style={{ ...celda, textAlign: 'left' }}>{f.nombre}</td>
              <td style={celda}>{pesos(f.precio)}</td>
              <td style={{ ...celda, color: f.costo === null ? 'var(--text-muted)' : undefined }}>{f.costo === null ? 'sin costo' : pesos(f.costo, 2)}</td>
              <td style={celda}>{f.utilidad === null ? '—' : pesos(f.utilidad, 2)}</td>
              <td style={{ ...celda, fontWeight: 700 }}>{f.margen !== null && f.margen < 0.3 ? '⚠️ ' : ''}{pct(f.margen)}</td>
              <td style={{ ...celda, textAlign: 'left', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{f.fuente === 'receta' ? 'receta' : f.fuente === 'manual' ? 'capturado' : 'falta'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>⚠️ = margen menor a 30%.</p>
    </div>
  );
};

// ── Proveedores ──
const ProveedorModal = ({ proveedor, onClose }) => {
  const [p, setP] = useState(() => ({ nombre: '', contacto: '', telefono: '', correo: '', notas: '', insumos: [], ...proveedor }));
  const [buscar, setBuscar] = useState('');
  const [error, setError] = useState('');
  const todos = nombresInsumos({});
  const alternar = (n) => setP(x => ({ ...x, insumos: x.insumos.includes(n) ? x.insumos.filter(i => i !== n) : [...x.insumos, n] }));
  const guardar = async () => {
    if (!p.nombre.trim()) { setError('Escribe el nombre del proveedor.'); return; }
    try { await guardarProveedor(p); onClose(); } catch (err) { console.error(err); setError('No se pudo guardar.'); }
  };
  const campo = (k, ph, tipo = 'text') => <input className="neu-input" type={tipo} placeholder={ph} value={p[k] || ''} onChange={(e) => setP(x => ({ ...x, [k]: e.target.value }))} style={{ width: '100%' }} />;
  return (
    <div style={modal}>
      <div className="neu-box" style={panel}>
        <h3 style={{ marginTop: 0, color: 'var(--accent-blue)' }}>{p.id ? 'Editar proveedor' : 'Nuevo proveedor'}</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
          {campo('nombre', 'Nombre o empresa')}{campo('contacto', 'Persona de contacto')}
          {campo('telefono', 'Celular / WhatsApp', 'tel')}{campo('correo', 'Correo', 'email')}
        </div>
        <textarea className="neu-input" placeholder="Notas (días de entrega, pedido mínimo...)" value={p.notas || ''} onChange={(e) => setP(x => ({ ...x, notas: e.target.value }))} style={{ width: '100%', minHeight: 60, marginBottom: 10 }} />
        <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 6 }}>Insumos que surte ({p.insumos.length})</div>
        <input className="neu-input" placeholder="Buscar insumo..." value={buscar} onChange={(e) => setBuscar(e.target.value)} style={{ width: '100%', marginBottom: 8 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 4, maxHeight: 220, overflowY: 'auto', marginBottom: 12 }}>
          {todos.filter(n => n.toLowerCase().includes(buscar.toLowerCase())).map(n => (
            <label key={n} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: '0.85rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={p.insumos.includes(n)} onChange={() => alternar(n)} />{n}
            </label>
          ))}
        </div>
        {error && <p style={{ color: 'var(--accent-danger)' }}>{error}</p>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button className="neu-button" onClick={onClose} style={{ padding: '10px 18px' }}>Cancelar</button>
          <button className="neu-button" onClick={guardar} style={{ padding: '10px 18px', color: 'var(--accent-success)', fontWeight: 'bold' }}>Guardar</button>
        </div>
      </div>
    </div>
  );
};

const Proveedores = ({ proveedores }) => {
  const [editando, setEditando] = useState(null);
  const borrar = async (p) => {
    if (!await confirmar(`¿Borrar al proveedor ${p.nombre}? Sus pedidos anteriores se conservan.`)) return;
    try { await borrarProveedor(p.id); } catch (err) { console.error(err); avisar('No se pudo borrar.'); }
  };
  return (
    <div className="neu-box" style={{ padding: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <button className="neu-button" onClick={() => setEditando({})} style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--accent-blue)', fontWeight: 'bold' }}><Plus size={16} /> Nuevo proveedor</button>
      </div>
      {proveedores.length === 0 && <p style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Aún no hay proveedores.</p>}
      {proveedores.map(p => (
        <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '12px 4px', borderBottom: '1px solid var(--bg-color)' }}>
          <div>
            <strong>{p.nombre}</strong>{p.contacto && <span style={{ color: 'var(--text-muted)' }}> · {p.contacto}</span>}
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{[p.telefono, p.correo].filter(Boolean).join(' · ') || 'Sin datos de contacto'}</div>
            <div style={{ fontSize: '0.8rem', marginTop: 2 }}>{p.insumos?.length ? p.insumos.join(', ') : 'Sin insumos asignados'}</div>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
            <button className="neu-button" onClick={() => setEditando(p)} style={{ padding: '6px 12px' }}>Editar</button>
            <button className="neu-button" onClick={() => borrar(p)} title="Borrar" style={{ padding: '6px 10px', color: 'var(--accent-danger)' }}><Trash2 size={14} /></button>
          </div>
        </div>
      ))}
      {editando && <ProveedorModal proveedor={editando} onClose={() => setEditando(null)} />}
    </div>
  );
};

// ── Pedidos ──
const PedidoModal = ({ pedido, proveedores, costos, existencias, minimos, quien, onClose }) => {
  const [proveedorId, setProveedorId] = useState(pedido.proveedorId || '');
  const [items, setItems] = useState(() => (pedido.items?.length ? pedido.items.map(i => ({ ...i })) : []));
  const [nota, setNota] = useState(pedido.nota || '');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const proveedor = proveedores.find(p => p.id === proveedorId);
  const opciones = proveedor?.insumos?.length ? proveedor.insumos : nombresInsumos({});

  const sugerir = () => {
    const s = sugerirPedido(opciones, existencias, minimos, costos);
    if (!s.length) { setError('Ningún insumo de este proveedor está en su mínimo. Revisa los mínimos en Inventario.'); return; }
    setError('');
    setItems(prev => [...prev.filter(i => !s.some(x => x.insumo === i.insumo)), ...s]);
  };
  const cambiar = (i, k, v) => setItems(prev => prev.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const agregar = () => setItems(prev => [...prev, { insumo: '', cantidad: '', costoUnitario: '' }]);

  const guardar = async (enviar) => {
    if (!proveedor) { setError('Elige el proveedor.'); return; }
    const validos = items.filter(i => i.insumo && (parseFloat(i.cantidad) || 0) > 0);
    if (!validos.length) { setError('Agrega al menos un insumo con cantidad.'); return; }
    setGuardando(true);
    try {
      const datos = { id: pedido.id, proveedorId, proveedorNombre: proveedor.nombre, items: validos, nota: nota.trim() };
      const ref = await guardarPedido(datos, quien);
      const id = pedido.id || ref?.id;
      if (enviar) {
        const tel = telefonoWhatsApp(proveedor.telefono);
        if (tel) window.open(`https://wa.me/${tel}?text=${encodeURIComponent(mensajePedido(proveedor, validos))}`, '_blank');
        await marcarPedido(id, 'enviado');
      }
      onClose();
    } catch (err) { console.error(err); setError('No se pudo guardar el pedido.'); setGuardando(false); }
  };

  return (
    <div style={modal}>
      <div className="neu-box" style={panel}>
        <h3 style={{ marginTop: 0, color: 'var(--accent-blue)' }}>{pedido.id ? 'Editar pedido' : 'Nuevo pedido'}</h3>
        <div style={{ display: 'flex', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
          <select className="neu-input" value={proveedorId} onChange={(e) => setProveedorId(e.target.value)} style={{ flex: 1, minWidth: 220 }}>
            <option value="">Elige el proveedor</option>
            {proveedores.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
          <button className="neu-button" onClick={sugerir} disabled={!proveedor} style={{ padding: '10px 14px' }} title="Agrega los insumos de este proveedor que están en su mínimo o debajo">✨ Sugerir lo que falta</button>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
          <thead><tr style={{ color: 'var(--text-muted)' }}><th style={{ ...celda, textAlign: 'left' }}>Insumo</th><th style={celda}>Hay</th><th style={celda}>Cantidad</th><th style={celda}>Costo unidad</th><th style={celda}>Subtotal</th><th /></tr></thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i}>
                <td style={celda}>
                  <select className="neu-input" value={it.insumo} onChange={(e) => { cambiar(i, 'insumo', e.target.value); if (!it.costoUnitario) cambiar(i, 'costoUnitario', costos[e.target.value] ?? ''); }} style={{ width: '100%', padding: '6px 8px' }}>
                    <option value="">Insumo</option>
                    {opciones.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </td>
                <td style={{ ...celda, textAlign: 'center' }}>{existencias[it.insumo] ?? '—'}</td>
                <td style={celda}><input className="neu-input" type="number" min="0" value={it.cantidad} onChange={(e) => cambiar(i, 'cantidad', e.target.value)} style={{ width: 80, padding: '6px 8px' }} /></td>
                <td style={celda}><input className="neu-input" type="number" min="0" step="0.01" value={it.costoUnitario} onChange={(e) => cambiar(i, 'costoUnitario', e.target.value)} style={{ width: 90, padding: '6px 8px' }} /></td>
                <td style={{ ...celda, textAlign: 'right' }}>{pesos((parseFloat(it.cantidad) || 0) * (parseFloat(it.costoUnitario) || 0), 2)}</td>
                <td style={celda}><button className="neu-button" onClick={() => setItems(prev => prev.filter((_, j) => j !== i))} style={{ padding: '4px 8px', color: 'var(--accent-danger)' }}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <button className="neu-button" onClick={agregar} style={{ margin: '10px 0', padding: '8px 12px' }}>+ Agregar insumo</button>
        <div style={{ textAlign: 'right', fontWeight: 700, fontSize: '1.1rem' }}>Total estimado: {pesos(totalPedido(items), 2)}</div>
        <textarea className="neu-input" placeholder="Nota (opcional)" value={nota} onChange={(e) => setNota(e.target.value)} style={{ width: '100%', minHeight: 50, margin: '10px 0' }} />
        {error && <p style={{ color: 'var(--accent-danger)' }}>{error}</p>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button className="neu-button" onClick={onClose} disabled={guardando} style={{ padding: '10px 16px' }}>Cancelar</button>
          <button className="neu-button" onClick={() => guardar(false)} disabled={guardando} style={{ padding: '10px 16px' }}>Guardar borrador</button>
          <button className="neu-button" onClick={() => guardar(true)} disabled={guardando} style={{ padding: '10px 16px', color: 'var(--accent-success)', fontWeight: 'bold' }}>
            {proveedor?.telefono ? '💬 Guardar y enviar por WhatsApp' : 'Guardar y marcar enviado'}
          </button>
        </div>
      </div>
    </div>
  );
};

const RecibirModal = ({ pedido, costos, quien, onClose }) => {
  const [items, setItems] = useState(() => pedido.items.map(i => ({ ...i, recibido: i.cantidad })));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const cambiar = (i, k, v) => setItems(prev => prev.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const recibir = async () => {
    setGuardando(true);
    try { await recibirPedido(pedido, items, costos, quien); onClose(); } catch (err) { console.error(err); setError('No se pudo registrar la recepción.'); setGuardando(false); }
  };
  return (
    <div style={modal}>
      <div className="neu-box" style={panel}>
        <h3 style={{ marginTop: 0, color: 'var(--accent-blue)' }}>Recibir pedido · {pedido.proveedorNombre}</h3>
        <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>Corrige lo que realmente llegó y su precio. Al confirmar se suma al inventario de hoy y se actualiza el costo de cada insumo.</p>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
          <thead><tr style={{ color: 'var(--text-muted)' }}><th style={{ ...celda, textAlign: 'left' }}>Insumo</th><th style={celda}>Pedido</th><th style={celda}>Llegó</th><th style={celda}>Costo unidad</th></tr></thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={it.insumo}>
                <td style={celda}>{it.insumo}</td>
                <td style={{ ...celda, textAlign: 'center' }}>{it.cantidad}</td>
                <td style={celda}><input className="neu-input" type="number" min="0" value={it.recibido} onChange={(e) => cambiar(i, 'recibido', e.target.value)} style={{ width: 80, padding: '6px 8px' }} /></td>
                <td style={celda}><input className="neu-input" type="number" min="0" step="0.01" value={it.costoUnitario} onChange={(e) => cambiar(i, 'costoUnitario', e.target.value)} style={{ width: 90, padding: '6px 8px' }} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {error && <p style={{ color: 'var(--accent-danger)' }}>{error}</p>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 14 }}>
          <button className="neu-button" onClick={onClose} disabled={guardando} style={{ padding: '10px 16px' }}>Cancelar</button>
          <button className="neu-button" onClick={recibir} disabled={guardando} style={{ padding: '10px 16px', color: 'var(--accent-success)', fontWeight: 'bold' }}>{guardando ? 'Guardando...' : '📥 Confirmar recepción'}</button>
        </div>
      </div>
    </div>
  );
};

const Pedidos = ({ pedidos, proveedores, costos, existencias, minimos, quien }) => {
  const [editando, setEditando] = useState(null);
  const [recibiendo, setRecibiendo] = useState(null);
  const [filtro, setFiltro] = useState('abiertos');
  const lista = pedidos.filter(p => (filtro === 'abiertos' ? ['borrador', 'enviado'].includes(p.estado) : true));
  const cancelar = async (p) => { if (await confirmar('¿Cancelar este pedido?')) await marcarPedido(p.id, 'cancelado').catch(err => { console.error(err); avisar('No se pudo cancelar.'); }); };
  const reenviar = (p) => {
    const prov = proveedores.find(x => x.id === p.proveedorId);
    const tel = telefonoWhatsApp(prov?.telefono);
    if (!tel) { avisar('El proveedor no tiene celular registrado.'); return; }
    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(mensajePedido(prov, p.items))}`, '_blank');
  };
  return (
    <div className="neu-box" style={{ padding: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 6 }}>
          {[['abiertos', 'Por recibir'], ['todos', 'Todos']].map(([k, t]) => <button key={k} className="neu-button" onClick={() => setFiltro(k)} style={{ padding: '6px 14px', color: filtro === k ? 'var(--accent-blue)' : undefined, fontWeight: filtro === k ? 700 : 500 }}>{t}</button>)}
        </div>
        <button className="neu-button" onClick={() => setEditando({})} disabled={!proveedores.length} title={proveedores.length ? '' : 'Primero da de alta un proveedor'}
          style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--accent-blue)', fontWeight: 'bold' }}><Plus size={16} /> Nuevo pedido</button>
      </div>
      {!proveedores.length && <p style={{ color: 'var(--text-muted)' }}>Para hacer pedidos, primero da de alta a tus proveedores en la pestaña Proveedores.</p>}
      {lista.length === 0 && proveedores.length > 0 && <p style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No hay pedidos {filtro === 'abiertos' ? 'por recibir' : ''}.</p>}
      {lista.map(p => (
        <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '12px 4px', borderBottom: '1px solid var(--bg-color)', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            <strong>{p.proveedorNombre}</strong>
            <span style={{ marginLeft: 8, fontSize: '0.75rem', fontWeight: 700, padding: '2px 8px', borderRadius: 10, border: '1px solid var(--text-muted)' }}>{ESTADOS_PEDIDO[p.estado] || p.estado}</span>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {new Date(p.creado).toLocaleDateString('es-MX')} · {p.items?.length || 0} insumos · {pesos(p.estado === 'recibido' ? p.totalRecibido : p.total, 2)}
            </div>
            <div style={{ fontSize: '0.8rem' }}>{(p.items || []).map(i => `${p.estado === 'recibido' ? i.recibido : i.cantidad} ${i.insumo}`).join(', ')}</div>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            {p.estado === 'borrador' && <button className="neu-button" onClick={() => setEditando(p)} style={{ padding: '6px 12px' }}>Editar</button>}
            {p.estado === 'enviado' && <button className="neu-button" onClick={() => reenviar(p)} style={{ padding: '6px 12px' }}>💬 Reenviar</button>}
            {['borrador', 'enviado'].includes(p.estado) && <button className="neu-button" onClick={() => setRecibiendo(p)} style={{ padding: '6px 12px', color: 'var(--accent-success)', fontWeight: 'bold' }}>📥 Recibir</button>}
            {['borrador', 'enviado'].includes(p.estado) && <button className="neu-button" onClick={() => cancelar(p)} style={{ padding: '6px 12px', color: 'var(--accent-danger)' }}>Cancelar</button>}
          </div>
        </div>
      ))}
      {editando && <PedidoModal pedido={editando} proveedores={proveedores} costos={costos} existencias={existencias} minimos={minimos} quien={quien} onClose={() => setEditando(null)} />}
      {recibiendo && <RecibirModal pedido={recibiendo} costos={costos} quien={quien} onClose={() => setRecibiendo(null)} />}
    </div>
  );
};

const AdminCompras = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { productos } = useProductos();
  const [pestana, setPestana] = useState('costos');
  const [costos, setCostos] = useState({});
  const [minimos, setMinimos] = useState({});
  const [existencias, setExistencias] = useState({});
  const [proveedores, setProveedores] = useState([]);
  const [pedidos, setPedidos] = useState([]);
  const quien = user?.nombre || 'Admin';

  useEffect(() => {
    const dejar = [
      onSnapshot(doc(db, 'configuracion', 'costos'), s => setCostos(s.exists() ? (s.data().insumos || {}) : {}), console.error),
      onSnapshot(doc(db, 'configuracion', 'inventario'), s => setMinimos(s.exists() ? (s.data().minimos || {}) : {}), console.error),
      onSnapshot(collection(db, 'proveedores'), s => setProveedores(s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.nombre.localeCompare(b.nombre))), console.error),
      onSnapshot(collection(db, 'pedidos'), s => setPedidos(s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.creado || 0) - (a.creado || 0))), console.error),
    ];
    return () => dejar.forEach(f => f());
  }, []);

  // Existencias del inventario más reciente (se vuelven a leer al recibir un pedido).
  const recibidos = useMemo(() => pedidos.filter(p => p.estado === 'recibido').length, [pedidos]);
  useEffect(() => {
    existenciasAl(fechaLocal(Date.now())).then(setExistencias).catch(err => console.error(err));
  }, [recibidos]);

  return (
    <div style={{ padding: '24px 32px', minHeight: '100vh', maxWidth: 1100, margin: '0 auto' }}>
      <button className="neu-button" onClick={() => navigate('/admin')} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <ArrowLeft size={16} /> Volver al Dashboard
      </button>
      <h1 className="text-gradient-blue" style={{ margin: 0, fontSize: '2rem' }}>Compras y costos</h1>
      <p style={{ margin: '0 0 16px 0', color: 'var(--text-muted)' }}>Costo de insumos, margen de cada producto, proveedores y pedidos.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        {PESTANAS.map(([k, t]) => (
          <button key={k} className="neu-button" onClick={() => setPestana(k)}
            style={{ padding: '10px 18px', fontWeight: pestana === k ? 'bold' : 'normal', color: pestana === k ? 'var(--accent-blue)' : 'inherit', borderBottom: pestana === k ? '2px solid var(--accent-blue)' : '2px solid transparent' }}>
            {t}
          </button>
        ))}
      </div>
      {pestana === 'costos' && <Costos costos={costos} existencias={existencias} quien={quien} />}
      {pestana === 'margen' && <MargenCatalogo productos={productos} costos={costos} />}
      {pestana === 'proveedores' && <Proveedores proveedores={proveedores} />}
      {pestana === 'pedidos' && <Pedidos pedidos={pedidos} proveedores={proveedores} costos={costos} existencias={existencias} minimos={minimos} quien={quien} />}
    </div>
  );
};

export default AdminCompras;
