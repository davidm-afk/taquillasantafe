import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProductos } from '../context/ProductosContext';
import { ArrowLeft, Plus, Pencil, Trash2, Eye, EyeOff, Save, X, ArrowUpDown } from 'lucide-react';
import OrdenarPaquetesModal from '../components/OrdenarPaquetesModal';
import { INSUMOS, recetaDeProducto } from '../data/insumos';
import { duracionDe, calcetasDe } from '../data/entradas';
import { combinarPrecios, staffVendedores } from './eventos/calculos';
import { avisar, confirmar } from '../utils/avisos';

const AREAS = ['Taquilla', 'Cafeteria', 'Eventos', 'Configuracion'];
const ETIQUETA_AREA = { Taquilla: 'Taquilla', Cafeteria: 'Cafetería', Eventos: 'Eventos', Configuracion: '⚙️ Configuración' };
const CATEGORIAS = {
  Taquilla: ['Entradas', 'Adicionales'],
  Cafeteria: ['Bebidas', 'Comida', 'Combos'],
  Eventos: ['Paquetes'],
};
const EMOJIS_DEFAULT = {
  Entradas: '🎟️', Adicionales: '➕', Bebidas: '🥤', Comida: '🍔', Combos: '🍱', Paquetes: '🎉'
};

// Imágenes disponibles en public/img/products (se muestran en la tarjeta del producto).
const IMAGENES = [
  'agua', 'agua-sabor', 'boneless', 'charola-verdura', 'charola-verdura-especial', 'chicken-tenders',
  'coca-cola', 'combo-hamburguesa', 'combo-skyfriends', 'crazy-papas', 'dedos-queso', 'delaware-punch',
  'fanta', 'fresca', 'fuze-tea', 'garrafon', 'hamburguesa-especial', 'hamburguesa-sencilla', 'hotdog',
  'hotdog-pizza', 'jugo-valle', 'mundet', 'nuggets', 'palomitas', 'papas', 'pizza', 'pizza-individual',
  'powerade', 'sprite', 'topochico', 'vaso-hielo', 'vaso-loco',
].map(n => ({ valor: `./img/products/${n}.svg`, etiqueta: n.replace(/-/g, ' ') }));

const etiqueta = { fontSize: '0.8rem', fontWeight: 'bold', display: 'block', marginBottom: 4 };

// ---- Modal de Agregar / Editar ----
const ProductoModal = ({ area, onClose, productoEdit = null, onSave }) => {
  const cats = CATEGORIAS[area] || ['General'];
  const [nombre, setNombre] = useState(productoEdit?.nombre || '');
  const [precio, setPrecio] = useState(productoEdit?.precio ?? '');
  const [categoria, setCategoria] = useState(productoEdit?.categoria || cats[0]);
  const [emoji, setEmoji] = useState(productoEdit?.emoji || EMOJIS_DEFAULT[cats[0]] || '📦');
  const [subtitle, setSubtitle] = useState(productoEdit?.subtitle || '');
  const [precioAbierto, setPrecioAbierto] = useState(productoEdit?.precioAbierto || false);
  const [tipoCobro, setTipoCobro] = useState(productoEdit?.tipoCobro || 'total');
  const [incluyePastel, setIncluyePastel] = useState(productoEdit?.incluyePastel || false);
  const [incluyeDecoracion, setIncluyeDecoracion] = useState(productoEdit?.incluyeDecoracion || false);
  // Entradas: duración (min) y calcetas incluidas. Se precargan con lo que el sistema usa hoy.
  const [duracion, setDuracion] = useState(productoEdit ? String(duracionDe(productoEdit)) : '0');
  const [calcetas, setCalcetas] = useState(productoEdit ? String(calcetasDe(productoEdit)) : '0');
  const [imagen, setImagen] = useState(productoEdit?.imagen || '');
  // Costo por unidad capturado a mano (para productos sin receta: entradas, calcetas...).
  const [costo, setCosto] = useState(productoEdit?.costo !== undefined && productoEdit?.costo !== null ? String(productoEdit.costo) : '');
  // Cafetería: receta de insumos (la del producto o la que se usaba por defecto).
  const [receta, setReceta] = useState(() => recetaDeProducto(productoEdit || { nombre: '' }).map(r => ({ ...r })));
  const [saving, setSaving] = useState(false);

  const esEntrada = area === 'Taquilla' && categoria === 'Entradas';

  const cambiarReceta = (i, campo, valor) => setReceta(prev => prev.map((r, j) => (j === i ? { ...r, [campo]: valor } : r)));

  const handleSave = async () => {
    if (!nombre.trim()) { avisar('El nombre es obligatorio.'); return; }
    const datos = {
      area, nombre: nombre.trim(), precio: parseFloat(precio) || 0,
      categoria, emoji, subtitle, precioAbierto,
      tipoCobro, incluyePastel, incluyeDecoracion,
      costo: costo.trim() === '' ? null : Math.max(0, parseFloat(costo) || 0),
    };
    if (area === 'Taquilla' || area === 'Cafeteria') datos.imagen = imagen;
    if (esEntrada) {
      datos.duration = Math.max(0, parseInt(duracion) || 0);
      datos.incCalcetas = Math.max(0, parseInt(calcetas) || 0);
    }
    if (area === 'Cafeteria') {
      datos.receta = receta
        .filter(r => r.insumo && (parseInt(r.qty) || 0) > 0)
        .map(r => ({ insumo: r.insumo, qty: parseInt(r.qty) || 0 }));
    }
    setSaving(true);
    const guardado = await onSave(datos);
    if (guardado === false) {
      // No se guardó (por ejemplo, nombre repetido): el modal sigue abierto para corregir.
      setSaving(false);
      return;
    }
    onClose();
  };

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', backdropFilter:'blur(4px)', zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center', padding: 20 }}>
      <div className="neu-box" style={{ width:480, maxHeight:'92vh', overflowY:'auto', padding:'28px', background:'var(--bg-color)' }}>
        <h3 style={{ marginTop:0, color:'var(--accent-blue)' }}>{productoEdit ? 'Editar Artículo' : 'Nuevo Artículo'} — {ETIQUETA_AREA[area]}</h3>

        <label style={etiqueta}>CATEGORÍA</label>
        <select className="neu-input" value={categoria} onChange={e => { setCategoria(e.target.value); setEmoji(EMOJIS_DEFAULT[e.target.value] || '📦'); }} style={{ width:'100%', marginBottom:14 }}>
          {cats.map(c => <option key={c}>{c}</option>)}
        </select>

        <label style={etiqueta}>NOMBRE DEL ARTÍCULO *</label>
        <input className="neu-input" value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Ej: VIP L-J" style={{ width:'100%', marginBottom:14 }} />

        <label style={etiqueta}>SUBTÍTULO (opcional)</label>
        <input className="neu-input" value={subtitle} onChange={e => setSubtitle(e.target.value)} placeholder="Ej: Lunes a Jueves" style={{ width:'100%', marginBottom:14 }} />

        <div style={{ display:'flex', gap:14, marginBottom:14 }}>
          <div style={{ flex:1 }}>
            <label style={etiqueta}>PRECIO ($)</label>
            <input className="neu-input" type="number" value={precio} onChange={e => setPrecio(e.target.value)} placeholder="0.00" disabled={precioAbierto} style={{ width:'100%' }} />
          </div>
          <div style={{ flex:1 }}>
            <label style={etiqueta}>COSTO POR UNIDAD ($, opcional)</label>
            <input className="neu-input" type="number" min="0" value={costo} onChange={e => setCosto(e.target.value)} placeholder={area === 'Cafeteria' ? 'Se calcula con la receta' : '0.00'} style={{ width:'100%' }} />
          </div>
          <div style={{ flex:1 }}>
            <label style={etiqueta}>EMOJI</label>
            <input className="neu-input" value={emoji} onChange={e => setEmoji(e.target.value)} style={{ width:'100%' }} />
          </div>
        </div>
        <p style={{ fontSize:'0.75rem', color:'var(--text-muted)', margin:'-8px 0 14px 0' }}>
          El costo se usa para calcular la utilidad en Métricas. Si el producto tiene receta y sus insumos tienen costo (Admin › Compras), se calcula solo.
        </p>

        {(area === 'Taquilla') && (
          <label style={{ display:'flex', alignItems:'center', gap:8, marginBottom:14, cursor:'pointer', fontSize:'0.9rem' }}>
            <input type="checkbox" checked={precioAbierto} onChange={e => setPrecioAbierto(e.target.checked)} />
            Precio abierto (el cajero ingresa el monto manualmente)
          </label>
        )}

        {esEntrada && (
          <div className="neu-box" style={{ padding:'15px', marginBottom:14, background:'var(--bg-color)' }}>
            <label style={{ ...etiqueta, marginBottom:8, color:'var(--accent-blue)' }}>🎟️ DATOS DE LA ENTRADA</label>
            <div style={{ display:'flex', gap:14 }}>
              <div style={{ flex:1 }}>
                <label style={etiqueta}>DURACIÓN (MINUTOS)</label>
                <input className="neu-input" type="number" min="0" value={duracion} onChange={e => setDuracion(e.target.value)} style={{ width:'100%' }} />
                <span style={{ fontSize:'0.72rem', color:'var(--text-muted)' }}>0 = sin límite (como SKY PASS)</span>
              </div>
              <div style={{ flex:1 }}>
                <label style={etiqueta}>CALCETAS INCLUIDAS</label>
                <input className="neu-input" type="number" min="0" value={calcetas} onChange={e => setCalcetas(e.target.value)} style={{ width:'100%' }} />
              </div>
            </div>
          </div>
        )}

        {(area === 'Taquilla' || area === 'Cafeteria') && (
          <div style={{ marginBottom:14 }}>
            <label style={etiqueta}>IMAGEN (opcional)</label>
            <div style={{ display:'flex', gap:10, alignItems:'center' }}>
              <select className="neu-input" value={imagen} onChange={e => setImagen(e.target.value)} style={{ flex:1 }}>
                <option value="">Sin imagen (se muestra el emoji)</option>
                {IMAGENES.map(i => <option key={i.valor} value={i.valor}>{i.etiqueta}</option>)}
              </select>
              {imagen && <img src={imagen} alt="" style={{ width:44, height:44, objectFit:'contain' }} />}
            </div>
          </div>
        )}

        {area === 'Cafeteria' && (
          <div className="neu-box" style={{ padding:'15px', marginBottom:14, background:'var(--bg-color)' }}>
            <label style={{ ...etiqueta, marginBottom:4, color:'var(--accent-blue)' }}>🧾 RECETA (insumos que descuenta del inventario)</label>
            <p style={{ fontSize:'0.75rem', color:'var(--text-muted)', margin:'0 0 8px 0' }}>
              Cada venta resta estas cantidades del inventario diario.
              {nombre.trim() === 'Combo Hamburguesa' && ' La bebida que elige el cliente se descuenta aparte, con su propia receta.'}
            </p>
            {receta.length === 0 && <p style={{ fontSize:'0.8rem', fontStyle:'italic', margin:'0 0 8px 0' }}>Sin receta: este producto no descuenta inventario.</p>}
            {receta.map((r, i) => (
              <div key={i} style={{ display:'flex', gap:8, marginBottom:6 }}>
                <select className="neu-input" value={r.insumo} onChange={e => cambiarReceta(i, 'insumo', e.target.value)} style={{ flex:1 }}>
                  <option value="">Elige un insumo…</option>
                  {[...new Set([...INSUMOS, r.insumo].filter(Boolean))].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
                <input className="neu-input" type="number" min="1" value={r.qty} onChange={e => cambiarReceta(i, 'qty', e.target.value)} style={{ width:70 }} />
                <button type="button" className="neu-button" title="Quitar" onClick={() => setReceta(prev => prev.filter((_, j) => j !== i))} style={{ padding:'6px 10px', color:'var(--accent-danger)' }}><X size={14}/></button>
              </div>
            ))}
            <button type="button" className="neu-button" onClick={() => setReceta(prev => [...prev, { insumo: '', qty: 1 }])} style={{ padding:'6px 12px', fontSize:'0.8rem', color:'var(--accent-blue)' }}>
              + Agregar insumo
            </button>
          </div>
        )}

        {(area === 'Eventos') && (
          <div className="neu-box" style={{ padding: '15px', marginBottom: '14px', background: 'var(--bg-color)' }}>
            <label style={{ ...etiqueta, marginBottom:8, color: 'var(--accent-blue)' }}>⚙️ CONFIGURACIÓN DE EVENTO</label>
            <div style={{ marginBottom: 10 }}>
              <label style={etiqueta}>TIPO DE COBRO</label>
              <select className="neu-input" value={tipoCobro} onChange={e => setTipoCobro(e.target.value)} style={{ width:'100%' }}>
                <option value="total">Por Paquete Completo (Precio Cerrado)</option>
                <option value="por_saltador">Por Saltador (Multiplica por asistentes)</option>
              </select>
            </div>
            <label style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8, cursor:'pointer', fontSize:'0.9rem' }}>
              <input type="checkbox" checked={incluyePastel} onChange={e => setIncluyePastel(e.target.checked)} />
              Incluye Pastel (Cortesía)
            </label>
            <label style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer', fontSize:'0.9rem' }}>
              <input type="checkbox" checked={incluyeDecoracion} onChange={e => setIncluyeDecoracion(e.target.checked)} />
              Incluye Decoración
            </label>
            <p style={{ fontSize:'0.75rem', color:'var(--text-muted)', margin:'10px 0 0 0' }}>
              Un cambio de precio solo aplica a reservaciones nuevas: las ya vendidas conservan su precio.
            </p>
          </div>
        )}

        <div style={{ display:'flex', justifyContent:'space-between', marginTop:10 }}>
          <button className="neu-button" onClick={onClose} disabled={saving} style={{ display:'flex', alignItems:'center', gap:6 }}><X size={16}/>Cancelar</button>
          <button className="neu-button" onClick={handleSave} disabled={saving} style={{ display:'flex', alignItems:'center', gap:6, color:'var(--accent-blue)' }}>
            <Save size={16}/>{saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ---- Fila de producto ----
const ProductoFila = ({ prod, onEdit, onToggle, onDelete }) => (
  <div style={{ display:'flex', alignItems:'center', gap:12, padding:'10px 14px', borderRadius:10, background:'var(--bg-color)', boxShadow:'var(--shadow-light)', marginBottom:8, opacity: prod.activo === false ? 0.5 : 1 }}>
    {prod.imagen
      ? <img src={prod.imagen} alt="" style={{ width:32, height:32, objectFit:'contain' }} />
      : <span style={{ fontSize:'1.4rem', width:32, textAlign:'center' }}>{prod.emoji || '📦'}</span>}
    <div style={{ flex:1, minWidth:0 }}>
      <div style={{ fontWeight:'bold', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{prod.nombre}</div>
      {prod.subtitle && <div style={{ fontSize:'0.78rem', color:'var(--text-muted)' }}>{prod.subtitle}</div>}
      {prod.categoria === 'Entradas' && (
        <div style={{ fontSize:'0.72rem', color:'var(--text-muted)' }}>
          {duracionDe(prod) > 0 ? `${duracionDe(prod)} min` : 'Sin límite de tiempo'}{calcetasDe(prod) > 0 ? ` · ${calcetasDe(prod)} calcetas` : ''}
        </div>
      )}
    </div>
    <div style={{ fontWeight:'bold', color:'var(--accent-blue)', minWidth:80, textAlign:'right' }}>
      {prod.precioAbierto ? 'Precio libre' : `$${prod.precio?.toLocaleString('es-MX') || '0'}`}
    </div>
    <div style={{ display:'flex', gap:6 }}>
      <button title="Editar" className="neu-button" onClick={() => onEdit(prod)} style={{ padding:'6px 10px', color:'var(--accent-blue)' }}><Pencil size={14}/></button>
      <button title={prod.activo === false ? 'Activar' : 'Ocultar'} className="neu-button" onClick={() => onToggle(prod.id, prod.activo !== false)} style={{ padding:'6px 10px', color: prod.activo === false ? 'green' : 'var(--text-muted)' }}>
        {prod.activo === false ? <Eye size={14}/> : <EyeOff size={14}/>}
      </button>
      <button title="Eliminar" className="neu-button" onClick={() => onDelete(prod.id, prod.nombre)} style={{ padding:'6px 10px', color:'var(--accent-danger)' }}><Trash2 size={14}/></button>
    </div>
  </div>
);

// ---- Configuración: precios de eventos que no son paquetes, y vendedores ----
const SECCIONES_PRECIOS = [
  { seccion: 'pastel', titulo: '🎂 Pastel (cuando no está incluido en el paquete)', campos: [['Chico', 'Chico'], ['Grande', 'Grande'], ['Rectangular', 'Rectangular']] },
  { seccion: 'adultos', titulo: '🍽️ Comida de adultos (por persona)', campos: [['paquete1', 'Paquete 1 (pizza)'], ['paquete21', 'Paquete 2.1 (hamburguesa)'], ['paquete22', 'Paquete 2.2 (boneless)']] },
  { seccion: 'tacos', titulo: '🌮 Paquetes de tacos', campos: [['100 Tacos', '100 tacos'], ['200 Tacos', '200 tacos'], ['300 Tacos', '300 tacos']] },
  { seccion: 'vip', titulo: '⭐ VIP por saltador (si el paquete no tiene precio en el catálogo)', campos: [['lj', 'Lunes a jueves'], ['vd', 'Viernes a domingo']] },
  { seccion: 'platinum', titulo: '💎 Platinum por saltador (si el paquete no tiene precio en el catálogo)', campos: [['lj', 'Lunes a jueves'], ['vd', 'Viernes a domingo']] },
  { seccion: 'grupos', titulo: '👥 Grupos por saltador (si no tienen precio en el catálogo)', campos: [['Grupos - Paquete A', 'Paquete A'], ['Grupos - Paquete B', 'Paquete B'], ['Grupos - Paquete C', 'Paquete C']] },
  { seccion: 'ntp', titulo: '🎉 NTP (si no tienen precio en el catálogo)', campos: [['NTP $6299', 'NTP $6299'], ['NTP $6100', 'NTP $6100']] },
];

const ConfiguracionPanel = () => {
  const { configPrecios, guardarConfigPrecios, configListas, guardarConfigListas } = useProductos();
  const [precios, setPrecios] = useState(() => combinarPrecios(configPrecios));
  const [vendedores, setVendedores] = useState(() => {
    const conf = (configListas?.vendedores || []).filter(Boolean);
    return conf.length ? conf : staffVendedores.filter(v => v !== 'Sin definir');
  });
  const [nuevoVendedor, setNuevoVendedor] = useState('');
  const [guardando, setGuardando] = useState('');
  const [mensaje, setMensaje] = useState('');

  const cambiarPrecio = (seccion, campo, valor) =>
    setPrecios(prev => ({ ...prev, [seccion]: { ...prev[seccion], [campo]: valor } }));

  const guardarPrecios = async () => {
    const limpio = {};
    Object.entries(precios).forEach(([sec, vals]) => {
      limpio[sec] = Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, Math.max(0, parseFloat(v) || 0)]));
    });
    setGuardando('precios');
    try {
      await guardarConfigPrecios(limpio);
      setMensaje('Precios guardados. Aplican a reservaciones nuevas (las ya vendidas conservan su precio).');
    } catch (err) {
      console.error(err);
      setMensaje('No se pudieron guardar los precios.');
    } finally {
      setGuardando('');
    }
  };

  const agregarVendedor = () => {
    const n = nuevoVendedor.trim();
    if (!n) return;
    if (vendedores.some(v => v.toLowerCase() === n.toLowerCase())) { avisar(`"${n}" ya está en la lista.`); return; }
    setVendedores(prev => [...prev, n]);
    setNuevoVendedor('');
  };

  const guardarVendedores = async () => {
    setGuardando('vendedores');
    try {
      await guardarConfigListas({ vendedores });
      setMensaje('Lista de vendedores guardada.');
    } catch (err) {
      console.error(err);
      setMensaje('No se pudo guardar la lista de vendedores.');
    } finally {
      setGuardando('');
    }
  };

  return (
    <div>
      {mensaje && (
        <div className="neu-box" style={{ padding:'12px 16px', marginBottom:16, color:'var(--accent-success)', fontWeight:'bold' }}>{mensaje}</div>
      )}

      <div className="neu-box" style={{ padding:'20px', marginBottom:20 }}>
        <h3 style={{ margin:'0 0 6px 0' }}>💰 Precios de eventos</h3>
        <p style={{ margin:'0 0 16px 0', fontSize:'0.85rem', color:'var(--text-muted)' }}>
          Precios que no son paquetes del catálogo. Al cambiarlos, solo aplican a reservaciones nuevas: las ya vendidas conservan su precio.
        </p>
        {SECCIONES_PRECIOS.map(({ seccion, titulo, campos }) => (
          <div key={seccion} style={{ marginBottom:14 }}>
            <div style={{ fontWeight:'bold', fontSize:'0.9rem', marginBottom:6 }}>{titulo}</div>
            <div style={{ display:'flex', gap:12, flexWrap:'wrap' }}>
              {campos.map(([campo, texto]) => (
                <label key={campo} style={{ display:'flex', flexDirection:'column', fontSize:'0.78rem', color:'var(--text-muted)', gap:4 }}>
                  {texto}
                  <input className="neu-input" type="number" min="0" value={precios[seccion][campo]} onChange={e => cambiarPrecio(seccion, campo, e.target.value)} style={{ width:130 }} />
                </label>
              ))}
            </div>
          </div>
        ))}
        <button className="neu-button" onClick={guardarPrecios} disabled={guardando === 'precios'} style={{ display:'flex', alignItems:'center', gap:6, color:'var(--accent-blue)', fontWeight:'bold', padding:'10px 18px' }}>
          <Save size={16}/>{guardando === 'precios' ? 'Guardando...' : 'Guardar precios'}
        </button>
      </div>

      <div className="neu-box" style={{ padding:'20px', marginBottom:20 }}>
        <h3 style={{ margin:'0 0 6px 0' }}>👤 Vendedores de eventos</h3>
        <p style={{ margin:'0 0 12px 0', fontSize:'0.85rem', color:'var(--text-muted)' }}>
          Aparecen en el campo "Vendedor" de las reservaciones. Quitar a alguien no cambia las reservaciones que ya tiene.
        </p>
        <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginBottom:12 }}>
          {vendedores.map(v => (
            <span key={v} className="neu-box" style={{ padding:'6px 10px', borderRadius:20, display:'flex', alignItems:'center', gap:6, fontSize:'0.85rem' }}>
              {v}
              <button type="button" title={`Quitar a ${v}`} onClick={() => setVendedores(prev => prev.filter(x => x !== v))} style={{ border:'none', background:'none', cursor:'pointer', color:'var(--accent-danger)', padding:0 }}><X size={14}/></button>
            </span>
          ))}
        </div>
        <div style={{ display:'flex', gap:8, marginBottom:12 }}>
          <input className="neu-input" value={nuevoVendedor} onChange={e => setNuevoVendedor(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') agregarVendedor(); }} placeholder="Nombre del vendedor" style={{ flex:1 }} />
          <button type="button" className="neu-button" onClick={agregarVendedor} style={{ padding:'8px 14px', color:'var(--accent-blue)' }}><Plus size={16}/></button>
        </div>
        <button className="neu-button" onClick={guardarVendedores} disabled={guardando === 'vendedores'} style={{ display:'flex', alignItems:'center', gap:6, color:'var(--accent-blue)', fontWeight:'bold', padding:'10px 18px' }}>
          <Save size={16}/>{guardando === 'vendedores' ? 'Guardando...' : 'Guardar vendedores'}
        </button>
      </div>
    </div>
  );
};

// ---- Página Principal ----
const AdminInventario = () => {
  const navigate = useNavigate();
  const { productos, loadingProductos, agregarProducto, editarProducto, toggleActivo, eliminarProducto } = useProductos();
  const [tabArea, setTabArea] = useState('Taquilla');
  const [showModal, setShowModal] = useState(false);
  const [showOrdenarModal, setShowOrdenarModal] = useState(false);
  const [editando, setEditando] = useState(null);

  const productosArea = productos.filter(p => p.area === tabArea);
  const categorias = CATEGORIAS[tabArea] || [];

  const handleSave = async (data) => {
    // Evitar artículos con el mismo nombre en la misma área (así se duplicaron
    // "Fresca" y "Agua de sabor" en Cafetería). Se compara sin mayúsculas ni espacios extra.
    const normalizar = (s) => (s || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const repetido = productos.find(p =>
      p.area === data.area && p.id !== editando?.id && normalizar(p.nombre) === normalizar(data.nombre)
    );
    if (repetido) {
      avisar(`Ya existe un artículo llamado "${repetido.nombre}" en ${data.area}${repetido.activo === false ? ' (está oculto: puedes volver a activarlo)' : ''}. Usa otro nombre o edita el existente.`);
      return false;
    }
    if (editando) {
      await editarProducto(editando.id, data);
    } else {
      await agregarProducto(data);
    }
    setEditando(null);
  };

  const handleDelete = async (id, nombre) => {
    if (await confirmar(`¿Eliminar "${nombre}" permanentemente?`)) {
      await eliminarProducto(id);
    }
  };

  return (
    <div style={{ padding:'24px 32px', minHeight:'100vh', maxWidth:900, margin:'0 auto' }}>
      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:28 }}>
        <div>
          <button className="neu-button" onClick={() => navigate('/admin')} style={{ display:'flex', alignItems:'center', gap:8, marginBottom:12 }}>
            <ArrowLeft size={16}/> Volver al Dashboard
          </button>
          <h1 className="text-gradient-blue" style={{ margin:0, fontSize:'2rem' }}>Inventario de Artículos</h1>
          <p style={{ margin:0, color:'var(--text-muted)' }}>Administra los artículos en venta de cada área</p>
        </div>
        <div style={{ display:'flex', gap:10 }}>
          {tabArea === 'Eventos' && (
            <button
              className="neu-button"
              onClick={() => setShowOrdenarModal(true)}
              style={{ display:'flex', alignItems:'center', gap:8, color:'var(--accent-blue)', fontWeight:'bold', padding:'12px 20px' }}
              title="Cambiar el orden en el que aparecen los paquetes en Eventos"
            >
              <ArrowUpDown size={18}/> Ordenar Paquetes
            </button>
          )}
          {tabArea !== 'Configuracion' && (
            <button className="neu-button" onClick={() => { setEditando(null); setShowModal(true); }} style={{ display:'flex', alignItems:'center', gap:8, color:'var(--accent-blue)', fontWeight:'bold', padding:'12px 20px' }}>
              <Plus size={18}/> Agregar Artículo
            </button>
          )}
        </div>
      </div>

      {/* Tabs de Área */}
      <div style={{ display:'flex', gap:8, marginBottom:24, flexWrap:'wrap' }}>
        {AREAS.map(a => (
          <button key={a} className="neu-button" onClick={() => setTabArea(a)} style={{ padding:'10px 22px', fontWeight: tabArea === a ? 'bold' : 'normal', color: tabArea === a ? 'var(--accent-blue)' : 'inherit', borderBottom: tabArea === a ? '2px solid var(--accent-blue)' : '2px solid transparent' }}>
            {ETIQUETA_AREA[a]}
          </button>
        ))}
      </div>

      {tabArea === 'Configuracion' ? (
        <ConfiguracionPanel />
      ) : loadingProductos ? (
        <div style={{ textAlign:'center', padding:60, color:'var(--text-muted)' }}>Cargando productos...</div>
      ) : (
        categorias.map(cat => {
          const items = productosArea.filter(p => p.categoria === cat);
          return (
            <div key={cat} className="neu-box" style={{ padding:'20px', marginBottom:20 }}>
              <h3 style={{ margin:'0 0 16px 0', borderBottom:'2px solid var(--bg-color)', paddingBottom:10 }}>
                {EMOJIS_DEFAULT[cat] || '📦'} {cat} <span style={{ fontSize:'0.8rem', color:'var(--text-muted)', fontWeight:'normal' }}>({items.length} artículos)</span>
              </h3>
              {items.length === 0 ? (
                <p style={{ color:'var(--text-muted)', fontStyle:'italic' }}>Sin artículos en esta categoría.</p>
              ) : (
                items.map(prod => (
                  <ProductoFila
                    key={prod.id}
                    prod={prod}
                    onEdit={p => { setEditando(p); setShowModal(true); }}
                    onToggle={toggleActivo}
                    onDelete={handleDelete}
                  />
                ))
              )}
            </div>
          );
        })
      )}

      {showModal && (
        <ProductoModal
          area={tabArea}
          productoEdit={editando}
          onClose={() => { setShowModal(false); setEditando(null); }}
          onSave={handleSave}
        />
      )}

      {showOrdenarModal && (
        <OrdenarPaquetesModal
          isOpen={showOrdenarModal}
          onClose={() => setShowOrdenarModal(false)}
        />
      )}
    </div>
  );
};

export default AdminInventario;
