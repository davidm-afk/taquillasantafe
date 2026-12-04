// Taquilla › Pase anual: buscar el pase (QR, folio o nombre), registrarlo por primera vez si
// nunca ha venido, y registrar la visita (venta de $0 con ticket y hora de salida).
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import LectorQR from './LectorQR';
import TicketImpresion from './TicketImpresion';
import {
  leerQR, normalizarFolio, folioValido, estadoPase, MENSAJE_ESTADO, yaVisitoHoy, validarPase,
  diferenciasConQR, diasParaVencer, DURACION_VISITA_MIN,
} from '../data/pases';
import { terminosBusqueda, coincideBusqueda } from '../data/waiver';
import { fechaLocal } from '../data/metricas';
import { timestampDeHora, horaParaTicket } from '../data/entradas';
import { buscarPasePorFolio, buscarPasesPorNombre, registrarPase, registrarVisita, NOMBRE_VISITA } from '../utils/pases';
import { verificarAdmin } from '../utils/usuarios';
import { mensajeErrorAuth } from '../data/usuarios';

const fechaTexto = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');
const dos = (n) => String(n).padStart(2, '0');
const ahoraMs = () => Date.now();
const horaSugerida = () => { const d = new Date(ahoraMs() + DURACION_VISITA_MIN * 60000); return `${dos(d.getHours())}:${dos(d.getMinutes())}`; };
const COLOR_ESTADO = { vigente: 'var(--accent-success)', vencido: 'var(--accent-danger)', cancelado: 'var(--accent-danger)', 'por-iniciar': 'var(--accent-orange)' };
const etiqueta = { display: 'block', fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--text-muted)', marginBottom: 4 };

// Responsivas del kiosco que coinciden con un nombre (para ligarlas al pase).
const BuscarResponsiva = ({ nombre, elegida, onElegir }) => {
  const [lista, setLista] = useState(null);
  useEffect(() => {
    const terminos = terminosBusqueda(nombre);
    if (!terminos.length) return undefined;
    let vigente = true;
    const t = setTimeout(async () => {
      const principal = [...terminos].sort((a, b) => b.length - a.length)[0];
      const snap = await getDocs(query(collection(db, 'waivers'), where('busqueda', 'array-contains', principal), limit(20))).catch(() => null);
      if (vigente && snap) setLista(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(w => coincideBusqueda(w, terminos)));
    }, 400);
    return () => { vigente = false; clearTimeout(t); };
  }, [nombre]);
  if (!terminosBusqueda(nombre).length) return null;
  if (lista === null) return <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Buscando responsivas...</p>;
  if (!lista.length) return <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No hay responsiva con ese nombre. Pídele que la firme en el kiosco (se puede ligar después).</p>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {lista.map(w => (
        <label key={w.id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.85rem', cursor: 'pointer' }}>
          <input type="radio" checked={elegida === w.id} onChange={() => onElegir(w.id)} />
          {w.adulto?.nombreCompleto}{w.menores?.length ? ` (con ${w.menores.map(m => m.nombre).join(', ')})` : ''} · firmó {fechaTexto(w.fecha)}
        </label>
      ))}
      {elegida && <button type="button" className="neu-button" onClick={() => onElegir(null)} style={{ alignSelf: 'flex-start', padding: '4px 10px', fontSize: '0.8rem' }}>Quitar responsiva</button>}
    </div>
  );
};

const PaseAnualModal = ({ onClose }) => {
  const { user } = useAuth();
  const [hoy] = useState(() => fechaLocal(ahoraMs()));
  const [modo, setModo] = useState('escanear');
  const [vista, setVista] = useState('buscar'); // buscar | pase | nuevo | listo
  const [folioEscrito, setFolioEscrito] = useState('');
  const [nombre, setNombre] = useState('');
  const [resultados, setResultados] = useState(null);
  const [pase, setPase] = useState(null);
  const [qr, setQr] = useState(null);
  const [form, setForm] = useState(null);
  const [errores, setErrores] = useState({});
  const [confirmo, setConfirmo] = useState(false);
  const [horaSalida, setHoraSalida] = useState(horaSugerida);
  const [autorizo, setAutorizo] = useState(null);
  const [pidiendoAdmin, setPidiendoAdmin] = useState(false);
  const [claveAdmin, setClaveAdmin] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [folioVenta, setFolioVenta] = useState('');
  const [exitTicket, setExitTicket] = useState(null);

  const abrirPase = (p, datosQR = null) => {
    setPase(p); setQr(datosQR); setAutorizo(null); setPidiendoAdmin(false); setMensaje('');
    setHoraSalida(horaSugerida());
    setVista('pase');
  };
  const nuevoRegistro = (datosQR) => {
    setForm({
      folio: datosQR?.folio || '', titular: datosQR?.titular || '', nacimiento: '', responsable: '', celular: '', correo: '',
      contratado: datosQR?.contratado || '', vigencia: datosQR?.vigencia || '', sucursal: datosQR?.sucursal || '', waiverId: null,
    });
    setQr(datosQR); setErrores({}); setConfirmo(false); setMensaje('');
    setVista('nuevo');
  };

  const buscarFolio = async (folio, datosQR = null) => {
    setMensaje(''); setOcupado(true);
    try {
      const p = await buscarPasePorFolio(folio);
      if (p) abrirPase(p, datosQR);
      else nuevoRegistro(datosQR || { folio });
    } catch (err) {
      console.error(err);
      setMensaje('No se pudo buscar el pase. Revisa la conexión.');
    } finally { setOcupado(false); }
  };

  const alLeerQR = (texto) => {
    const datos = leerQR(texto);
    if (!datos) { setMensaje('Ese código no es de un pase anual de Sky Zone.'); setModo('folio'); return; }
    buscarFolio(datos.folio, datos);
  };

  const buscarPorFolio = (e) => {
    e.preventDefault();
    const folio = normalizarFolio(folioEscrito);
    if (!folioValido(folio)) { setMensaje('El folio tiene la forma SZ-2611-XXXXXXXX.'); return; }
    buscarFolio(folio);
  };

  useEffect(() => {
    if (modo !== 'nombre' || !terminosBusqueda(nombre).length) return undefined;
    let vigente = true;
    const t = setTimeout(() => {
      buscarPasesPorNombre(nombre).then(r => { if (vigente) setResultados(r); }).catch(err => { console.error(err); if (vigente) setResultados([]); });
    }, 400);
    return () => { vigente = false; clearTimeout(t); };
  }, [nombre, modo]);

  const guardarNuevo = async () => {
    const { errores: err, datos } = validarPase(form, hoy);
    const { aviso, ...bloqueantes } = err;
    if (!confirmo) bloqueantes.confirmo = 'Confirma que revisaste el pase del cliente.';
    setErrores({ ...bloqueantes, aviso });
    if (Object.keys(bloqueantes).length) return;
    setOcupado(true);
    try {
      const p = await registrarPase(datos, user);
      abrirPase(p, qr);
      setMensaje('Pase registrado. Ya puedes registrar la visita.');
    } catch (e) {
      console.error(e);
      setErrores({ general: e.code === 'pase/existe' ? 'Ese folio ya está registrado.' : 'No se pudo guardar. Revisa la conexión.' });
    } finally { setOcupado(false); }
  };

  const autorizarSegunda = async (e) => {
    e.preventDefault();
    setOcupado(true);
    try {
      const admin = await verificarAdmin(claveAdmin);
      setAutorizo(admin.nombre || 'Admin'); setPidiendoAdmin(false); setClaveAdmin(''); setMensaje('');
    } catch (err) {
      setMensaje(err.code === 'auth/invalid-credential' ? 'Contraseña de Admin incorrecta.' : mensajeErrorAuth(err.code));
    } finally { setOcupado(false); }
  };

  const registrar = async () => {
    setOcupado(true); setMensaje('');
    try {
      const exit = horaSalida ? timestampDeHora(horaSalida) : null;
      const { folio } = await registrarVisita(pase, { exitTimestamp: exit, user, autorizo });
      flushSync(() => { setFolioVenta(folio); setExitTicket(exit); });
      document.body.classList.add('print-ticket');
      window.print();
      document.body.classList.remove('print-ticket');
      setVista('listo');
      setTimeout(onClose, 2500);
    } catch (err) {
      console.error(err);
      setMensaje('No se pudo registrar la visita. Intenta de nuevo.');
    } finally { setOcupado(false); }
  };

  const estado = pase ? estadoPase(pase, hoy) : null;
  const repetida = pase && yaVisitoHoy(pase, hoy);
  const puedeRegistrar = estado === 'vigente' && (!repetida || autorizo);
  const diferencias = diferenciasConQR(pase, qr);
  const vence = pase ? diasParaVencer(pase, hoy) : null;
  const campo = (k, titulo, tipo = 'text', extra = {}) => (
    <div>
      <label style={etiqueta}>{titulo}</label>
      <input className="neu-input" type={tipo} value={form[k] || ''} onChange={(e) => setForm(f => ({ ...f, [k]: e.target.value }))} style={{ width: '100%' }} {...extra} />
      {errores[k] && <div style={{ color: 'var(--accent-danger)', fontSize: '0.8rem', marginTop: 3 }}>{errores[k]}</div>}
    </div>
  );

  return (
    <div className="modal-overlay" style={{ zIndex: 2500 }}>
      <div className="neu-box animate-fade-in" style={{ padding: 24, maxWidth: 620, width: '94%', maxHeight: '92vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 className="text-gradient-orange" style={{ margin: 0 }}>🎫 Pase anual</h3>
          <button type="button" className="neu-button" onClick={onClose} style={{ padding: '6px 12px' }}>✕</button>
        </div>

        {vista === 'buscar' && (
          <>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              {[['escanear', '📷 Escanear QR'], ['folio', '🔢 Folio'], ['nombre', '🔍 Nombre']].map(([k, t]) => (
                <button key={k} type="button" className="neu-button" onClick={() => { setModo(k); setMensaje(''); }}
                  style={{ flex: 1, padding: '10px', fontWeight: modo === k ? 'bold' : 'normal', color: modo === k ? 'var(--accent-orange)' : undefined, border: modo === k ? '2px solid var(--accent-orange)' : '2px solid transparent' }}>
                  {t}
                </button>
              ))}
            </div>
            {modo === 'escanear' && !ocupado && <LectorQR onLeido={alLeerQR} />}
            {modo === 'folio' && (
              <form onSubmit={buscarPorFolio} style={{ display: 'flex', gap: 8 }}>
                <input className="neu-input" autoFocus value={folioEscrito} onChange={(e) => setFolioEscrito(e.target.value)} placeholder="SZ-2611-XXXXXXXX" style={{ flex: 1, textTransform: 'uppercase' }} />
                <button type="submit" className="neu-button" disabled={ocupado} style={{ padding: '10px 18px', color: 'var(--accent-orange)', fontWeight: 'bold' }}>Buscar</button>
              </form>
            )}
            {modo === 'nombre' && (
              <>
                <input className="neu-input" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre o apellidos del titular" style={{ width: '100%' }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
                  {terminosBusqueda(nombre).length > 0 && resultados?.length === 0 && (
                    <p style={{ color: 'var(--text-muted)', textAlign: 'center' }}>No hay pases con ese nombre. Si nunca ha venido, escanea su QR o escribe su folio para registrarlo.</p>
                  )}
                  {terminosBusqueda(nombre).length > 0 && (resultados || []).map(p => (
                    <button key={p.id} type="button" className="neu-box" onClick={() => abrirPase(p)}
                      style={{ padding: '10px 14px', borderRadius: 12, textAlign: 'left', cursor: 'pointer', border: 'none', color: 'inherit' }}>
                      <strong>{p.titular}</strong>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{p.folio} · vigente hasta {fechaTexto(p.vigencia)} · {p.visitas || 0} visitas</div>
                    </button>
                  ))}
                </div>
              </>
            )}
            {ocupado && <p style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Buscando...</p>}
          </>
        )}

        {vista === 'pase' && pase && (
          <>
            <div style={{ background: 'linear-gradient(135deg, #f97316, #ea580c)', color: '#fff', borderRadius: 16, padding: '16px 20px', marginBottom: 12 }}>
              <div style={{ fontSize: '0.75rem', letterSpacing: 2, opacity: 0.85 }}>PASE ANUAL · TITULAR</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 800 }}>{pase.titular}</div>
              <div style={{ fontSize: '0.85rem', marginTop: 4 }}>Folio {pase.folio}</div>
              <div style={{ display: 'flex', gap: 24, marginTop: 8, fontSize: '0.85rem' }}>
                <span>Contratado<br /><strong>{fechaTexto(pase.contratado)}</strong></span>
                <span>Vigencia hasta<br /><strong>{fechaTexto(pase.vigencia)}</strong></span>
                <span>Visitas<br /><strong>{pase.visitas || 0}</strong></span>
              </div>
            </div>
            <div style={{ fontWeight: 'bold', fontSize: '1.1rem', color: COLOR_ESTADO[estado] || 'inherit', marginBottom: 6 }}>
              {estado === 'vigente' ? '✅' : '⛔'} {MENSAJE_ESTADO[estado]}
              {estado === 'vigente' && vence !== null && vence <= 30 && <span style={{ color: 'var(--accent-orange)', fontSize: '0.9rem' }}> · vence en {vence} día(s)</span>}
            </div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 8 }}>
              Última visita: {pase.ultimaVisita ? new Date(pase.ultimaVisita).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : 'ninguna'}
              {pase.responsable ? ` · Responsable: ${pase.responsable}` : ''}
              {pase.waiverId ? ' · Responsiva ligada ✔' : ' · ⚠️ Sin responsiva ligada'}
            </div>
            {diferencias.length > 0 && (
              <div style={{ background: '#fff7ed', color: '#9a3412', border: '1px solid #fdba74', borderRadius: 10, padding: '8px 12px', marginBottom: 10, fontSize: '0.85rem' }}>
                ⚠️ El QR no coincide con lo registrado: {diferencias.join(' · ')}. Revisa antes de dejarlo pasar.
              </div>
            )}
            {repetida && !autorizo && (
              <div style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fca5a5', borderRadius: 10, padding: '8px 12px', marginBottom: 10, fontSize: '0.9rem' }}>
                Este pase <strong>ya registró visita hoy</strong>. Una segunda visita necesita autorización de Admin.
                {!pidiendoAdmin && <button type="button" className="neu-button" onClick={() => setPidiendoAdmin(true)} style={{ marginLeft: 8, padding: '4px 10px' }}>Autorizar</button>}
                {pidiendoAdmin && (
                  <form onSubmit={autorizarSegunda} style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <input type="password" className="neu-input" autoFocus placeholder="Contraseña de Admin" value={claveAdmin} onChange={(e) => setClaveAdmin(e.target.value)} style={{ flex: 1 }} />
                    <button type="submit" className="neu-button" disabled={ocupado} style={{ padding: '8px 14px' }}>Verificar</button>
                  </form>
                )}
              </div>
            )}
            {autorizo && <p style={{ color: 'var(--accent-success)', fontSize: '0.85rem' }}>Segunda visita autorizada por {autorizo}.</p>}
            {estado === 'vigente' && (
              <div className="neu-box" style={{ padding: '10px 14px', marginBottom: 12 }}>
                <label style={etiqueta}>🕒 HORA DE SALIDA (se imprime en el ticket; vacía = sin límite)</label>
                <input type="time" className="neu-input" value={horaSalida} onChange={(e) => setHoraSalida(e.target.value)} style={{ width: 180 }} />
              </div>
            )}
            {mensaje && <p style={{ color: mensaje.startsWith('Pase registrado') ? 'var(--accent-success)' : 'var(--accent-danger)', fontWeight: 'bold' }}>{mensaje}</p>}
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="neu-button" onClick={() => { setVista('buscar'); setPase(null); setMensaje(''); }} style={{ flex: 1, padding: 12 }}>← Buscar otro</button>
              <button type="button" className="neu-button" onClick={registrar} disabled={!puedeRegistrar || ocupado}
                style={{ flex: 2, padding: 12, fontWeight: 'bold', color: puedeRegistrar ? 'var(--accent-success)' : 'var(--text-muted)' }}>
                {ocupado ? 'Registrando...' : '✅ Registrar visita e imprimir'}
              </button>
            </div>
          </>
        )}

        {vista === 'nuevo' && form && (
          <>
            <h3 style={{ margin: '0 0 4px 0', color: 'var(--accent-blue)' }}>Registro por primera vez</h3>
            <p style={{ margin: '0 0 12px 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Este pase nunca se ha registrado. {qr?.titular ? 'Los datos se tomaron del QR: revísalos contra el pase del cliente.' : 'Captura los datos del pase.'}
            </p>
            {qr?.sucursal && qr.sucursal.toLowerCase() !== 'santa fe' && (
              <p style={{ color: 'var(--accent-orange)', fontWeight: 'bold' }}>⚠️ El pase es de la sucursal {qr.sucursal}.</p>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {campo('folio', 'Folio', 'text', { readOnly: !!qr?.titular, style: { width: '100%', textTransform: 'uppercase' } })}
              {campo('titular', 'Titular (nombre completo)')}
              {campo('contratado', 'Contratado', 'date')}
              {campo('vigencia', 'Vigencia hasta', 'date')}
              {campo('nacimiento', 'Fecha de nacimiento del titular (opcional)', 'date')}
              {campo('responsable', 'Adulto responsable (si es menor)')}
              {campo('celular', 'Celular (opcional)', 'tel')}
              {campo('correo', 'Correo (opcional)', 'email')}
            </div>
            <div style={{ marginTop: 12 }}>
              <label style={etiqueta}>RESPONSIVA FIRMADA EN EL KIOSCO</label>
              <BuscarResponsiva nombre={form.responsable || form.titular} elegida={form.waiverId} onElegir={(id) => setForm(f => ({ ...f, waiverId: id }))} />
            </div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12, fontSize: '0.9rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} />
              Revisé el pase del cliente y los datos coinciden (el QR por sí solo no comprueba que sea auténtico).
            </label>
            {errores.confirmo && <div style={{ color: 'var(--accent-danger)', fontSize: '0.8rem' }}>{errores.confirmo}</div>}
            {errores.aviso && <div style={{ color: 'var(--accent-orange)', fontSize: '0.85rem', marginTop: 6 }}>{errores.aviso}</div>}
            {errores.general && <div style={{ color: 'var(--accent-danger)', fontWeight: 'bold', marginTop: 6 }}>{errores.general}</div>}
            <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
              <button type="button" className="neu-button" onClick={() => setVista('buscar')} disabled={ocupado} style={{ flex: 1, padding: 12 }}>Cancelar</button>
              <button type="button" className="neu-button" onClick={guardarNuevo} disabled={ocupado} style={{ flex: 2, padding: 12, fontWeight: 'bold', color: 'var(--accent-blue)' }}>
                {ocupado ? 'Guardando...' : 'Registrar pase'}
              </button>
            </div>
          </>
        )}

        {vista === 'listo' && (
          <div style={{ textAlign: 'center', padding: 20 }}>
            <div style={{ fontSize: '3rem' }}>✅</div>
            <h3 style={{ margin: '6px 0' }}>Visita registrada</h3>
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>{pase?.titular} · Ticket {folioVenta}{exitTicket ? ` · Sale a las ${horaParaTicket(exitTicket)}` : ''}</p>
          </div>
        )}
      </div>

      {pase && (
        <TicketImpresion
          customFolio={folioVenta || undefined}
          user={user}
          cart={[{ nombre: NOMBRE_VISITA, precio: 0, qty: 1 }]}
          total={0}
          method="Pase anual"
          received={0}
          change={0}
          horaSalida={exitTicket ? horaParaTicket(exitTicket) : ''}
          cliente={`${pase.titular} · ${pase.folio}`}
        />
      )}
    </div>
  );
};

export default PaseAnualModal;
