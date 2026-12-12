// Kiosco de waiver (responsiva digital). Lo usa el usuario "Waiver" en las máquinas táctiles
// de taquilla. Pasos: inicio → datos del adulto → menores → leer responsiva → firma → listo.
// Al terminar, el adulto aparece en la columna de clientes de Taquilla.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { esperarEscritura } from '../utils/conexion';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import TecladoPantalla from '../components/TecladoPantalla';
import FirmaPad from '../components/FirmaPad';
import { RESPONSIVA, RESPONSIVA_VERSION, lineaCierre } from '../data/responsiva';
import { aplicarTecla, validarAdulto, validarMenor, diaLocal, GENEROS, indiceBusqueda, mesesCumple } from '../data/waiver';
import { confirmar } from '../utils/avisos';

const CAMPOS_ADULTO = [
  { id: 'nombre', etiqueta: 'Nombre(s)', modo: 'texto' },
  { id: 'apellido1', etiqueta: 'Primer apellido', modo: 'texto' },
  { id: 'apellido2', etiqueta: 'Segundo apellido (opcional)', modo: 'texto' },
  { id: 'nacimiento', etiqueta: 'Fecha de nacimiento (DD/MM/AAAA)', modo: 'numero', fecha: true },
  { id: 'correo', etiqueta: 'Correo electrónico', modo: 'correo' },
  { id: 'celular', etiqueta: 'Celular (10 dígitos)', modo: 'numero', max: 10 },
];
const CAMPOS_MENOR = [
  { id: 'nombre', etiqueta: 'Nombre(s)', modo: 'texto' },
  { id: 'apellido1', etiqueta: 'Apellido paterno', modo: 'texto' },
  { id: 'apellido2', etiqueta: 'Apellido materno', modo: 'texto' },
  { id: 'nacimiento', etiqueta: 'Fecha de nacimiento (DD/MM/AAAA)', modo: 'numero', fecha: true },
];
const ADULTO_VACIO = { nombre: '', apellido1: '', apellido2: '', nacimiento: '', genero: '', correo: '', celular: '' };
const MENOR_VACIO = { nombre: '', apellido1: '', apellido2: '', nacimiento: '' };
const INACTIVIDAD_MS = 3 * 60 * 1000; // si nadie toca la pantalla en 3 min, se borra lo capturado
const AVANCE_LISTO_MS = 10 * 1000;

const btnGrande = { padding: '18px 28px', fontSize: '1.3rem', fontWeight: 'bold', borderRadius: 14, cursor: 'pointer' };
// Botón para avanzar al siguiente paso: verde y grande, para que se vea sin buscarlo.
const btnBajar = { ...btnGrande, background: '#0284c7', color: '#fff', padding: '18px 48px', fontSize: '1.4rem', boxShadow: '0 4px 12px rgba(2,132,199,.35)' };
const btnContinuar = { ...btnGrande, background: '#16a34a', color: '#fff', padding: '18px 40px', fontSize: '1.4rem', boxShadow: '0 4px 12px rgba(22,163,74,.35)' };

// Campo de captura: muestra el valor y al tocarlo se vuelve el campo activo del teclado.
const Campo = ({ etiqueta, valor, activo, error, onActivar }) => (
  <div data-campo-activo={activo ? '1' : undefined} onPointerDown={(e) => { e.preventDefault(); onActivar(); }} style={{ cursor: 'pointer' }}>
    <div style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-muted)', marginBottom: 4 }}>{etiqueta}</div>
    <div className="neu-input" style={{
      minHeight: 52, fontSize: '1.35rem', display: 'flex', alignItems: 'center', padding: '8px 14px',
      outline: activo ? '3px solid var(--accent-blue)' : 'none', boxShadow: activo ? 'none' : undefined,
    }}>
      {valor || <span style={{ color: 'var(--text-muted)', fontSize: '1rem' }}>Toca para escribir</span>}
      {activo && <span style={{ marginLeft: 2, animation: 'pulse 1s infinite', fontWeight: 'normal' }}>|</span>}
    </div>
    {error && <div style={{ color: 'var(--accent-danger)', fontSize: '0.9rem', fontWeight: 'bold', marginTop: 4 }}>{error}</div>}
  </div>
);

const Waiver = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [paso, setPaso] = useState('inicio');
  const [adulto, setAdulto] = useState(ADULTO_VACIO);
  const [tieneMenores, setTieneMenores] = useState(null);
  const [menores, setMenores] = useState([]);
  const [activo, setActivo] = useState({ tipo: 'adulto', campo: 'nombre' });
  const [errores, setErrores] = useState({});
  const [llegoAlFinal, setLlegoAlFinal] = useState(false);
  const [hayFirma, setHayFirma] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState('');
  const [nombreListo, setNombreListo] = useState('');
  const firmaRef = useRef(null);
  const scrollRef = useRef(null);
  const ultimoToque = useRef(0);
  const toquesLogo = useRef([]);

  const reiniciar = useCallback(() => {
    setPaso('inicio');
    setAdulto(ADULTO_VACIO);
    setTieneMenores(null);
    setMenores([]);
    setActivo({ tipo: 'adulto', campo: 'nombre' });
    setErrores({});
    setLlegoAlFinal(false);
    setHayFirma(false);
    setGuardando(false);
    setErrorGuardar('');
  }, []);

  // Privacidad: si alguien deja el registro a medias, se borra solo.
  useEffect(() => {
    const marcar = () => { ultimoToque.current = Date.now(); };
    marcar();
    window.addEventListener('pointerdown', marcar);
    const timer = setInterval(() => {
      if (paso !== 'inicio' && paso !== 'listo' && Date.now() - ultimoToque.current > INACTIVIDAD_MS) reiniciar();
    }, 10000);
    return () => { window.removeEventListener('pointerdown', marcar); clearInterval(timer); };
  }, [paso, reiniciar]);

  // Pantalla final: vuelve sola al inicio para el siguiente cliente.
  useEffect(() => {
    if (paso !== 'listo') return undefined;
    const t = setTimeout(reiniciar, AVANCE_LISTO_MS);
    return () => clearTimeout(t);
  }, [paso, reiniciar]);

  // Salida oculta del modo kiosco: tocar el logo 5 veces seguidas.
  const tocarLogo = async () => {
    const ahora = Date.now();
    toquesLogo.current = [...toquesLogo.current.filter(t => ahora - t < 3000), ahora];
    if (toquesLogo.current.length >= 5) {
      toquesLogo.current = [];
      if (await confirmar('¿Salir del modo kiosco?')) { logout(); navigate('/'); }
    }
  };

  // ── Teclado ──
  const camposDePaso = paso === 'menores'
    ? menores.flatMap((_, i) => CAMPOS_MENOR.map(c => ({ tipo: 'menor', i, campo: c.id })))
    : CAMPOS_ADULTO.map(c => ({ tipo: 'adulto', campo: c.id }));
  const defCampo = (a) => (a.tipo === 'menor' ? CAMPOS_MENOR : CAMPOS_ADULTO).find(c => c.id === a.campo) || CAMPOS_ADULTO[0];
  const valorDe = (a) => (a.tipo === 'menor' ? menores[a.i]?.[a.campo] : adulto[a.campo]) || '';
  const claveError = (a) => (a.tipo === 'menor' ? `m${a.i}.${a.campo}` : a.campo);

  const alTeclear = (tecla) => {
    if (tecla === 'SIGUIENTE') {
      const idx = camposDePaso.findIndex(c => c.tipo === activo.tipo && c.campo === activo.campo && c.i === activo.i);
      if (idx >= 0 && idx < camposDePaso.length - 1) setActivo(camposDePaso[idx + 1]);
      return;
    }
    const nuevo = aplicarTecla(valorDe(activo), tecla, defCampo(activo));
    if (activo.tipo === 'menor') setMenores(prev => prev.map((m, j) => (j === activo.i ? { ...m, [activo.campo]: nuevo } : m)));
    else setAdulto(prev => ({ ...prev, [activo.campo]: nuevo }));
    setErrores(prev => ({ ...prev, [claveError(activo)]: undefined }));
  };

  // Teclado físico (si la máquina tiene uno): también funciona.
  useEffect(() => {
    if (paso !== 'adulto' && paso !== 'menores') return undefined;
    const onKey = (e) => {
      if (e.key === 'Backspace') { e.preventDefault(); alTeclear('BORRAR'); }
      else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); alTeclear('SIGUIENTE'); }
      else if (e.key === ' ') { e.preventDefault(); alTeclear('ESPACIO'); }
      else if (e.key.length === 1) { e.preventDefault(); alTeclear(e.key); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ── Validaciones de cada paso ──
  const continuarAdulto = () => {
    const { errores: err } = validarAdulto(adulto);
    setErrores(err);
    if (Object.keys(err).length) {
      // El género se elige con botones, no con el teclado: se activa el primer campo de texto con error.
      const primero = Object.keys(err).find(k => CAMPOS_ADULTO.some(c => c.id === k));
      if (primero) setActivo({ tipo: 'adulto', campo: primero });
      return;
    }
    setPaso('menores');
  };

  const continuarMenores = () => {
    if (tieneMenores === null) { setErrores({ tieneMenores: 'Elige Sí o No.' }); return; }
    if (tieneMenores) {
      const err = {};
      menores.forEach((m, i) => {
        const { errores: e } = validarMenor(m);
        Object.entries(e).forEach(([k, v]) => { err[`m${i}.${k}`] = v; });
      });
      if (menores.length === 0) err.tieneMenores = 'Agrega al menos un menor o elige "No".';
      setErrores(err);
      if (Object.keys(err).length) {
        const primero = Object.keys(err).find(k => k.startsWith('m'));
        if (primero) { const [, i, campo] = /^m(\d+)\.(.+)$/.exec(primero); setActivo({ tipo: 'menor', i: +i, campo }); }
        return;
      }
    }
    setLlegoAlFinal(false);
    setPaso('responsiva');
  };

  const agregarMenor = () => {
    setMenores(prev => [...prev, { ...MENOR_VACIO }]);
    setActivo({ tipo: 'menor', i: menores.length, campo: 'nombre' });
  };

  // El teclado va pegado al fondo: si el campo activo quedó detrás de él (varios menores o
  // pantalla baja), se desliza la página para que se vea arriba del teclado.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const campo = document.querySelector('[data-campo-activo]');
      const teclado = document.querySelector('[data-teclado]');
      if (!campo || !teclado) return;
      const r = campo.getBoundingClientRect();
      const limite = teclado.getBoundingClientRect().top - 12;
      if (r.bottom > limite) window.scrollBy({ top: r.bottom - limite, behavior: 'smooth' });
      else if (r.top < 12) window.scrollBy({ top: r.top - 12, behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(id);
  }, [activo, paso, menores.length]);

  // ── Responsiva: el botón aparece solo al llegar al final del texto ──
  const revisarScroll = () => {
    const el = scrollRef.current;
    if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 30) setLlegoAlFinal(true);
  };
  useEffect(() => { if (paso === 'responsiva') revisarScroll(); }, [paso]);
  // Botón grande para avanzar el texto (además de deslizarlo con el dedo).
  const bajarResponsiva = () => {
    const el = scrollRef.current;
    if (el) el.scrollBy({ top: el.clientHeight * 0.8, behavior: 'smooth' });
  };

  const adultoValido = validarAdulto(adulto).datos;
  const menoresValidos = tieneMenores ? menores.map(m => validarMenor(m).datos) : [];

  // ── Guardar ──
  const firmarYTerminar = async () => {
    if (!firmaRef.current || firmaRef.current.vacia()) { setErrorGuardar('Firma en el recuadro para terminar.'); return; }
    setGuardando(true);
    setErrorGuardar('');
    try {
      const ahora = new Date();
      const ref = doc(collection(db, 'waivers'));
      // La firma va en su propia colección: así la lista y la búsqueda de clientes no cargan
      // imágenes. Sin internet el registro queda en esta computadora y se sube solo después.
      const lote = writeBatch(db);
      lote.set(ref, {
        adulto: adultoValido,
        menores: menoresValidos,
        totalPersonas: 1 + menoresValidos.length,
        busqueda: indiceBusqueda(adultoValido, menoresValidos),
        mesesCumple: mesesCumple(adultoValido, menoresValidos),
        responsivaVersion: RESPONSIVA_VERSION,
        aceptoResponsiva: true,
        fecha: diaLocal(ahora),
        timestamp: ahora.getTime(),
        estado: 'pendiente',
        visitas: 0,
        kiosco: user?.nombre || 'Waiver',
        kioscoUid: user?.uid || null,
      });
      lote.set(doc(db, 'waiverFirmas', ref.id), {
        firmaPng: firmaRef.current.png(),
        fecha: diaLocal(ahora),
        timestamp: ahora.getTime(),
      });
      await esperarEscritura(lote.commit());
      setNombreListo(adultoValido.nombre);
      setPaso('listo');
    } catch (err) {
      console.error('Error al guardar el waiver:', err);
      setErrorGuardar('No se pudo guardar. Revisa la conexión e intenta de nuevo.');
      setGuardando(false);
    }
  };

  const modoTeclado = defCampo(activo).modo;

  return (
    <div style={{ minHeight: '100vh', padding: '18px 28px', display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 1100, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <img src="./img/logo2 en png.png" alt="Sky Zone" onPointerDown={tocarLogo} style={{ height: 56, userSelect: 'none' }} draggable={false} />
        <h1 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.8rem' }}>Registro y responsiva</h1>
        {paso !== 'inicio' && paso !== 'listo' && (
          <button type="button" className="neu-button" onClick={reiniciar} style={{ marginLeft: 'auto', padding: '10px 16px', color: 'var(--accent-danger)' }}>✕ Cancelar registro</button>
        )}
      </div>

      {paso === 'inicio' && (
        <div className="neu-box" style={{ padding: 50, textAlign: 'center', marginTop: 40 }}>
          <h2 style={{ fontSize: '2.4rem', margin: '0 0 12px 0' }}>¡Bienvenido a Sky Zone!</h2>
          <p style={{ fontSize: '1.3rem', color: 'var(--text-muted)', margin: '0 0 30px 0' }}>
            Antes de saltar, registra tus datos y firma la responsiva. Si vienes con menores, regístralos también.
          </p>
          <button type="button" className="neu-button" onClick={() => setPaso('adulto')} style={{ ...btnGrande, fontSize: '1.6rem', padding: '24px 48px', color: 'var(--accent-blue)' }}>
            Toca aquí para comenzar
          </button>
        </div>
      )}

      {paso === 'adulto' && (
        <>
          <h2 style={{ margin: 0 }}>1. Tus datos (adulto responsable)</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
            {CAMPOS_ADULTO.map(c => (
              <Campo key={c.id} etiqueta={c.etiqueta} valor={adulto[c.id]} error={errores[c.id]}
                activo={activo.tipo === 'adulto' && activo.campo === c.id}
                onActivar={() => setActivo({ tipo: 'adulto', campo: c.id })} />
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-muted)', marginBottom: 4 }}>Género</div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {GENEROS.map(g => (
                <button key={g} type="button" className={adulto.genero === g ? 'neu-button' : 'neu-box'}
                  onClick={() => { setAdulto(prev => ({ ...prev, genero: g })); setErrores(prev => ({ ...prev, genero: undefined })); }}
                  style={{ padding: '12px 22px', fontSize: '1.1rem', fontWeight: 'bold', borderRadius: 12, cursor: 'pointer',
                    border: adulto.genero === g ? '3px solid var(--accent-blue)' : '3px solid transparent',
                    color: adulto.genero === g ? 'var(--accent-blue)' : 'inherit' }}>
                  {g}
                </button>
              ))}
            </div>
            {errores.genero && <div style={{ color: 'var(--accent-danger)', fontSize: '0.9rem', fontWeight: 'bold', marginTop: 4 }}>{errores.genero}</div>}
          </div>
            <button type="button" className="neu-button" onClick={continuarAdulto} style={btnContinuar}>Continuar →</button>
          </div>
          <TecladoPantalla modo={modoTeclado} onTecla={alTeclear} />
        </>
      )}

      {paso === 'menores' && (
        <>
          <h2 style={{ margin: 0 }}>2. ¿Vienes con menores de edad?</h2>
          <div style={{ display: 'flex', gap: 14 }}>
            {[['Sí', true], ['No', false]].map(([t, v]) => (
              <button key={t} type="button" className={tieneMenores === v ? 'neu-button' : 'neu-box'}
                onClick={() => { setTieneMenores(v); setErrores({}); if (v && menores.length === 0) agregarMenor(); }}
                style={{ ...btnGrande, flex: 1, border: tieneMenores === v ? '3px solid var(--accent-blue)' : '3px solid transparent', color: tieneMenores === v ? 'var(--accent-blue)' : 'inherit' }}>
                {t}
              </button>
            ))}
          </div>
          {errores.tieneMenores && <div style={{ color: 'var(--accent-danger)', fontWeight: 'bold' }}>{errores.tieneMenores}</div>}
          {tieneMenores && (
            <>
              {menores.map((m, i) => (
                <div key={i} className="neu-box" style={{ padding: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <strong style={{ fontSize: '1.1rem' }}>Menor {i + 1}</strong>
                    <button type="button" className="neu-button" onClick={() => { setMenores(prev => prev.filter((_, j) => j !== i)); setActivo({ tipo: 'menor', i: 0, campo: 'nombre' }); setErrores({}); }} style={{ padding: '8px 14px', color: 'var(--accent-danger)' }}>Quitar</button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>
                    {CAMPOS_MENOR.map(c => (
                      <Campo key={c.id} etiqueta={c.etiqueta} valor={m[c.id]} error={errores[`m${i}.${c.id}`]}
                        activo={activo.tipo === 'menor' && activo.i === i && activo.campo === c.id}
                        onActivar={() => setActivo({ tipo: 'menor', i, campo: c.id })} />
                    ))}
                  </div>
                </div>
              ))}
              <button type="button" className="neu-button" onClick={agregarMenor} style={{ ...btnGrande, color: 'var(--accent-blue)', alignSelf: 'flex-start' }}>+ Agregar otro menor</button>
            </>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <button type="button" className="neu-button" onClick={() => setPaso('adulto')} style={btnGrande}>← Atrás</button>
            <button type="button" className="neu-button" onClick={continuarMenores} style={btnContinuar}>Continuar →</button>
          </div>
          {tieneMenores && menores.length > 0 && activo.tipo === 'menor' && <TecladoPantalla modo={modoTeclado} onTecla={alTeclear} />}
        </>
      )}

      {paso === 'responsiva' && (
        <>
          <h2 style={{ margin: 0 }}>3. Lee la responsiva hasta el final</h2>
          <div ref={scrollRef} onScroll={revisarScroll} className="neu-box responsiva-scroll"
            style={{ padding: '22px 28px', height: '62vh', overflowY: 'auto', fontSize: '1.08rem', lineHeight: 1.6, textAlign: 'justify', background: '#fff', color: '#111' }}>
            {RESPONSIVA.map((parrafo, i) => (
              <p key={i} style={{ margin: '0 0 14px 0' }}>
                {parrafo.map((s, j) => {
                  const texto = s.t.replace('{NOMBRE}', adultoValido.nombreCompleto.toUpperCase());
                  return s.b ? <strong key={j}>{texto}</strong> : <span key={j}>{texto}</span>;
                })}
              </p>
            ))}
            <table style={{ width: '100%', borderCollapse: 'collapse', margin: '10px 0 16px 0', fontSize: '1rem' }}>
              <thead><tr>{['Nombre del menor de edad', 'Edad', 'Fecha de nacimiento'].map(h => <th key={h} style={{ border: '1px solid #333', padding: 6, textAlign: 'left' }}>{h}</th>)}</tr></thead>
              <tbody>
                {menoresValidos.length === 0
                  ? <tr><td colSpan={3} style={{ border: '1px solid #333', padding: 6, fontStyle: 'italic' }}>Sin menores registrados</td></tr>
                  : menoresValidos.map((m, i) => (
                    <tr key={i}>
                      <td style={{ border: '1px solid #333', padding: 6 }}>{m.nombreCompleto}</td>
                      <td style={{ border: '1px solid #333', padding: 6 }}>{m.edad}</td>
                      <td style={{ border: '1px solid #333', padding: 6 }}>{m.nacimiento.split('-').reverse().join('/')}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <p style={{ margin: '0 0 14px 0' }}>{lineaCierre(new Date())}</p>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '1rem' }}>
              <thead><tr>{['Nombre del usuario mayor de edad y/o responsable de los menores de edad', 'Fecha de nacimiento', 'Correo electrónico', 'Teléfono celular'].map(h => <th key={h} style={{ border: '1px solid #333', padding: 6, textAlign: 'left' }}>{h}</th>)}</tr></thead>
              <tbody><tr>
                <td style={{ border: '1px solid #333', padding: 6 }}>{adultoValido.nombreCompleto}</td>
                <td style={{ border: '1px solid #333', padding: 6 }}>{adultoValido.nacimiento.split('-').reverse().join('/')}</td>
                <td style={{ border: '1px solid #333', padding: 6 }}>{adultoValido.correo}</td>
                <td style={{ border: '1px solid #333', padding: 6 }}>{adultoValido.celular}</td>
              </tr></tbody>
            </table>
            <p style={{ textAlign: 'center', color: '#555', margin: '18px 0 0 0' }}>— Fin de la responsiva —</p>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button type="button" className="neu-button" onClick={() => setPaso('menores')} style={btnGrande}>← Atrás</button>
            {llegoAlFinal ? (
              <button type="button" className="neu-button" onClick={() => { setHayFirma(false); setPaso('firma'); }} style={{ ...btnGrande, color: 'var(--accent-success)' }}>Finalizar registro →</button>
            ) : (
              <button type="button" className="neu-button" onClick={bajarResponsiva} style={btnBajar}>Bajar ↓</button>
            )}
          </div>
        </>
      )}

      {paso === 'firma' && (
        <>
          <h2 style={{ margin: 0 }}>4. Firma</h2>
          <p style={{ margin: 0, fontSize: '1.1rem' }}>
            Firmo como <strong>{adultoValido.nombreCompleto}</strong>
            {menoresValidos.length > 0 && <> y como responsable de <strong>{menoresValidos.map(m => m.nombre).join(', ')}</strong></>}.
            {' '}Al firmar acepto la responsiva que acabo de leer.
          </p>
          <FirmaPad ref={firmaRef} alto={280} onTrazo={(n) => { setHayFirma(n > 0); setErrorGuardar(''); }} />
          {errorGuardar && <div style={{ color: 'var(--accent-danger)', fontWeight: 'bold' }}>{errorGuardar}</div>}
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <button type="button" className="neu-button" onClick={() => setPaso('responsiva')} disabled={guardando} style={btnGrande}>← Volver a leer</button>
            <button type="button" className="neu-button" onClick={() => firmaRef.current?.limpiar()} disabled={guardando} style={{ ...btnGrande, color: 'var(--accent-danger)' }}>Borrar firma</button>
            <button type="button" className="neu-button" onClick={firmarYTerminar} disabled={guardando || !hayFirma} style={{ ...btnGrande, color: hayFirma ? 'var(--accent-success)' : 'var(--text-muted)' }}>
              {guardando ? 'Guardando...' : 'Firmar y terminar ✓'}
            </button>
          </div>
        </>
      )}

      {paso === 'listo' && (
        <div className="neu-box" onClick={reiniciar} style={{ padding: 50, textAlign: 'center', marginTop: 40, cursor: 'pointer' }}>
          <div style={{ fontSize: '4rem' }}>✅</div>
          <h2 style={{ fontSize: '2.2rem', margin: '10px 0' }}>¡Listo, {nombreListo}!</h2>
          <p style={{ fontSize: '1.4rem', color: 'var(--text-muted)', margin: 0 }}>Tu registro quedó guardado. Pasa a taquilla para pagar tu entrada.</p>
        </div>
      )}
    </div>
  );
};

export default Waiver;
