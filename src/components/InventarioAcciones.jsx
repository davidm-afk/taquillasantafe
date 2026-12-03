// Acciones del inventario diario: registrar surtidos, conteo físico y mínimos para alertas.
// Todas escriben con transacción sobre el documento del día, así no pisan las ventas que se
// estén registrando al mismo tiempo desde Cafetería.
import { useMemo, useState } from 'react';
import { doc, collection, query, where, orderBy, limit, getDocs, runTransaction, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { X, Save } from 'lucide-react';
import {
  CATEGORIAS_INSUMOS, getCategoriaInsumo, nombresInsumos, filaInicial, filaNormalizada,
  aplicarSurtido, aplicarConteo,
} from '../data/insumos';

const caja = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 };
const panel = { width: '100%', maxWidth: 640, maxHeight: '90vh', overflowY: 'auto', padding: 26, background: 'var(--bg-color)' };

// Aplica cambios a varias filas del día dentro de una transacción. Si el día aún no existe,
// se crea a partir del final del día anterior (igual que al vender).
const actualizarDia = async (fecha, cambios, movimiento) => {
  const ref = doc(db, 'inventario', fecha);
  const prevSnap = await getDocs(query(collection(db, 'inventario'), where('fecha', '<', fecha), orderBy('fecha', 'desc'), limit(1)));
  const previos = prevSnap.empty ? {} : (prevSnap.docs[0].data().productos || {});
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists() ? snap.data() : { fecha, productos: {} };
    const productos = { ...(data.productos || {}) };
    if (!snap.exists()) nombresInsumos(previos).forEach(n => { productos[n] = filaInicial(previos[n]); });
    Object.entries(cambios).forEach(([nombre, fn]) => { productos[nombre] = fn(productos[nombre] || filaInicial(null)); });
    const movimientos = [...(data.movimientos || []), { ...movimiento, fecha: Date.now() }];
    tx.set(ref, { ...data, fecha, productos, movimientos });
  });
};

// ─── Registrar surtido ────────────────────────────────────────────────────────
export const SurtidoModal = ({ fecha, usuario, onClose, onDone }) => {
  const [filas, setFilas] = useState([{ insumo: '', cantidad: '' }]);
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const insumos = nombresInsumos({});

  const cambiar = (i, campo, valor) => setFilas(prev => prev.map((f, j) => (j === i ? { ...f, [campo]: valor } : f)));

  const guardar = async () => {
    const validas = filas.filter(f => f.insumo && (parseInt(f.cantidad) || 0) > 0);
    if (validas.length === 0) { setError('Elige al menos un insumo con cantidad mayor a 0.'); return; }
    setGuardando(true);
    setError('');
    try {
      const cambios = {};
      validas.forEach(f => {
        const anterior = cambios[f.insumo];
        cambios[f.insumo] = (fila) => aplicarSurtido(anterior ? anterior(fila) : fila, f.cantidad);
      });
      await actualizarDia(fecha, cambios, {
        tipo: 'surtido', por: usuario || 'Desconocido', nota: nota.trim(),
        detalle: validas.map(f => ({ insumo: f.insumo, cantidad: parseInt(f.cantidad) })),
      });
      onDone(`Surtido registrado: ${validas.map(f => `${f.cantidad} ${f.insumo}`).join(', ')}.`);
    } catch (err) {
      console.error(err);
      setError('No se pudo guardar el surtido (revisa la conexión). No se guardó nada.');
      setGuardando(false);
    }
  };

  return (
    <div style={caja}>
      <div className="neu-box" style={panel}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, color: 'var(--accent-blue)' }}>📥 Registrar surtido · {fecha}</h3>
          <button className="neu-button" onClick={onClose} style={{ padding: '6px 10px' }}><X size={16} /></button>
        </div>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Mercancía que llegó hoy. Se suma a la columna "Entrada" del inventario.</p>
        {filas.map((f, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <select className="neu-input" value={f.insumo} onChange={e => cambiar(i, 'insumo', e.target.value)} style={{ flex: 1 }}>
              <option value="">Elige un insumo…</option>
              {insumos.map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            <input className="neu-input" type="number" min="1" placeholder="Cantidad" value={f.cantidad} onChange={e => cambiar(i, 'cantidad', e.target.value)} style={{ width: 110 }} />
            <button className="neu-button" title="Quitar" onClick={() => setFilas(prev => prev.length > 1 ? prev.filter((_, j) => j !== i) : prev)} style={{ padding: '6px 10px', color: 'var(--accent-danger)' }}><X size={14} /></button>
          </div>
        ))}
        <button className="neu-button" onClick={() => setFilas(prev => [...prev, { insumo: '', cantidad: '' }])} style={{ padding: '6px 12px', fontSize: '0.85rem', color: 'var(--accent-blue)', marginBottom: 12 }}>+ Otro insumo</button>
        <input className="neu-input" placeholder="Nota (opcional): proveedor, factura…" value={nota} onChange={e => setNota(e.target.value)} style={{ width: '100%', marginBottom: 12 }} />
        {error && <p style={{ color: 'var(--accent-danger)', fontSize: '0.85rem' }}>{error}</p>}
        <button className="neu-button" onClick={guardar} disabled={guardando} style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--accent-success)', fontWeight: 'bold', padding: '10px 18px' }}>
          <Save size={16} />{guardando ? 'Guardando...' : 'Registrar surtido'}
        </button>
      </div>
    </div>
  );
};

// ─── Conteo físico ────────────────────────────────────────────────────────────
export const ConteoModal = ({ fecha, usuario, productos, onClose, onDone }) => {
  const [categoria, setCategoria] = useState('Bebidas');
  const [contados, setContados] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const lista = useMemo(() => nombresInsumos(productos)
    .filter(n => categoria === 'Todos' || getCategoriaInsumo(n) === categoria), [productos, categoria]);
  const capturados = Object.entries(contados).filter(([, v]) => v !== '' && v !== undefined);

  const guardar = async () => {
    if (capturados.length === 0) { setError('Captura al menos un conteo.'); return; }
    setGuardando(true);
    setError('');
    try {
      const cambios = {};
      capturados.forEach(([nombre, contado]) => { cambios[nombre] = (fila) => aplicarConteo(fila, contado); });
      await actualizarDia(fecha, cambios, {
        tipo: 'conteo', por: usuario || 'Desconocido',
        detalle: capturados.map(([insumo, contado]) => ({ insumo, contado: parseInt(contado) || 0, sistema: filaNormalizada(productos[insumo]).final })),
      });
      onDone(`Conteo guardado para ${capturados.length} insumo(s). Su existencia ahora es la contada.`);
    } catch (err) {
      console.error(err);
      setError('No se pudo guardar el conteo (revisa la conexión). No se guardó nada.');
      setGuardando(false);
    }
  };

  return (
    <div style={caja}>
      <div className="neu-box" style={panel}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, color: 'var(--accent-blue)' }}>📋 Conteo físico · {fecha}</h3>
          <button className="neu-button" onClick={onClose} style={{ padding: '6px 10px' }}><X size={16} /></button>
        </div>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Escribe lo que hay físicamente. El sistema ajusta la existencia a ese número (columna "Ajuste") sin cambiar el inicial ni las ventas. Deja vacío lo que no contaste.
        </p>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {CATEGORIAS_INSUMOS.map(c => (
            <button key={c} className={categoria === c ? 'neu-button' : 'neu-box'} onClick={() => setCategoria(c)} style={{ padding: '6px 12px', borderRadius: 16, fontSize: '0.8rem', cursor: 'pointer', color: categoria === c ? 'var(--accent-blue)' : 'inherit' }}>{c}</button>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px 110px', gap: '6px 10px', alignItems: 'center', fontSize: '0.9rem' }}>
          <strong style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>INSUMO</strong>
          <strong style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'right' }}>SISTEMA</strong>
          <strong style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>CONTADO</strong>
          {lista.map(n => (
            <div key={n} style={{ display: 'contents' }}>
              <span>{n}</span>
              <span style={{ textAlign: 'right', color: filaNormalizada(productos[n]).final < 0 ? 'var(--accent-danger)' : 'inherit' }}>{filaNormalizada(productos[n]).final}</span>
              <input className="neu-input" type="number" min="0" value={contados[n] ?? ''} onChange={e => setContados(prev => ({ ...prev, [n]: e.target.value }))} style={{ padding: '6px 8px' }} />
            </div>
          ))}
        </div>
        {error && <p style={{ color: 'var(--accent-danger)', fontSize: '0.85rem' }}>{error}</p>}
        <button className="neu-button" onClick={guardar} disabled={guardando} style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--accent-success)', fontWeight: 'bold', padding: '10px 18px', marginTop: 14 }}>
          <Save size={16} />{guardando ? 'Guardando...' : `Guardar conteo (${capturados.length})`}
        </button>
      </div>
    </div>
  );
};

// ─── Mínimos para alertas ─────────────────────────────────────────────────────
export const MinimosModal = ({ minimos = {}, onClose, onDone }) => {
  const [valores, setValores] = useState(() => ({ ...minimos }));
  const [categoria, setCategoria] = useState('Bebidas');
  const [guardando, setGuardando] = useState(false);
  const lista = nombresInsumos({}).filter(n => categoria === 'Todos' || getCategoriaInsumo(n) === categoria);

  const guardar = async () => {
    setGuardando(true);
    const limpio = Object.fromEntries(Object.entries(valores).map(([k, v]) => [k, Math.max(0, parseInt(v) || 0)]).filter(([, v]) => v > 0));
    try {
      await setDoc(doc(db, 'configuracion', 'inventario'), { minimos: limpio, actualizado: Date.now() }, { merge: true });
      onDone('Mínimos guardados.');
    } catch (err) {
      console.error(err);
      setGuardando(false);
    }
  };

  return (
    <div style={caja}>
      <div className="neu-box" style={panel}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, color: 'var(--accent-blue)' }}>⚙️ Mínimos de existencia</h3>
          <button className="neu-button" onClick={onClose} style={{ padding: '6px 10px' }}><X size={16} /></button>
        </div>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Cuando la existencia llegue a este número o menos, el insumo aparece en "Por agotarse". 0 o vacío = sin alerta.</p>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {CATEGORIAS_INSUMOS.map(c => (
            <button key={c} className={categoria === c ? 'neu-button' : 'neu-box'} onClick={() => setCategoria(c)} style={{ padding: '6px 12px', borderRadius: 16, fontSize: '0.8rem', cursor: 'pointer', color: categoria === c ? 'var(--accent-blue)' : 'inherit' }}>{c}</button>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: '6px 10px', alignItems: 'center', fontSize: '0.9rem' }}>
          {lista.map(n => (
            <div key={n} style={{ display: 'contents' }}>
              <span>{n}</span>
              <input className="neu-input" type="number" min="0" value={valores[n] ?? ''} onChange={e => setValores(prev => ({ ...prev, [n]: e.target.value }))} style={{ padding: '6px 8px' }} />
            </div>
          ))}
        </div>
        <button className="neu-button" onClick={guardar} disabled={guardando} style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--accent-blue)', fontWeight: 'bold', padding: '10px 18px', marginTop: 14 }}>
          <Save size={16} />{guardando ? 'Guardando...' : 'Guardar mínimos'}
        </button>
      </div>
    </div>
  );
};
