import React, { useState, useEffect } from 'react';
import { useProductos } from '../context/ProductosContext';
import { ArrowUp, ArrowDown, ArrowUpToLine, ArrowDownToLine, Save, X, Sparkles, Check, GripVertical } from 'lucide-react';
import { avisar } from '../utils/avisos';

const OrdenarPaquetesModal = ({ isOpen, onClose }) => {
  const { productos, reordenarProductos } = useProductos();
  const [lista, setLista] = useState([]);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [draggedIdx, setDraggedIdx] = useState(null);

  // Cargar paquetes de Eventos activos ordenados según su propiedad 'orden'
  useEffect(() => {
    if (isOpen) {
      const paquetesEventos = productos
        .filter(p => p.area === 'Eventos' && p.activo !== false)
        .sort((a, b) => {
          const ordA = a.orden !== undefined && a.orden !== null ? a.orden : 9999;
          const ordB = b.orden !== undefined && b.orden !== null ? b.orden : 9999;
          if (ordA !== ordB) return ordA - ordB;
          return (a.nombre || '').localeCompare(b.nombre || '');
        });
      setLista(paquetesEventos);
      setSavedSuccess(false);
    }
  }, [isOpen, productos]);

  if (!isOpen) return null;

  // Acciones de movimiento individual
  const moverArriba = (idx) => {
    if (idx <= 0) return;
    const nueva = [...lista];
    const temp = nueva[idx - 1];
    nueva[idx - 1] = nueva[idx];
    nueva[idx] = temp;
    setLista(nueva);
    setSavedSuccess(false);
  };

  const moverAbajo = (idx) => {
    if (idx >= lista.length - 1) return;
    const nueva = [...lista];
    const temp = nueva[idx + 1];
    nueva[idx + 1] = nueva[idx];
    nueva[idx] = temp;
    setLista(nueva);
    setSavedSuccess(false);
  };

  const moverAlInicio = (idx) => {
    if (idx <= 0) return;
    const nueva = [...lista];
    const [item] = nueva.splice(idx, 1);
    nueva.unshift(item);
    setLista(nueva);
    setSavedSuccess(false);
  };

  const moverAlFinal = (idx) => {
    if (idx >= lista.length - 1) return;
    const nueva = [...lista];
    const [item] = nueva.splice(idx, 1);
    nueva.push(item);
    setLista(nueva);
    setSavedSuccess(false);
  };

  // Drag and Drop
  const handleDragStart = (e, index) => {
    setDraggedIdx(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e, targetIdx) => {
    e.preventDefault();
    if (draggedIdx === null || draggedIdx === targetIdx) return;
    const nueva = [...lista];
    const [draggedItem] = nueva.splice(draggedIdx, 1);
    nueva.splice(targetIdx, 0, draggedItem);
    setLista(nueva);
    setDraggedIdx(null);
    setSavedSuccess(false);
  };

  // Presets inteligentes
  const presetVipPlatinum = () => {
    const nueva = [...lista].sort((a, b) => {
      const getPriority = (name) => {
        const u = (name || '').toUpperCase();
        if (u.includes('VIP L-J')) return 1;
        if (u.includes('VIP V-D')) return 2;
        if (u.includes('VIP')) return 3;
        if (u.includes('PLATINUM L-J')) return 4;
        if (u.includes('PLATINUM V-D')) return 5;
        if (u.includes('PLATINUM')) return 6;
        if (u.includes('8390') || u.includes('8,390')) return 7;
        if (u.includes('7590') || u.includes('7,590')) return 8;
        if (u.includes('6550') || u.includes('6,550')) return 9;
        if (u.includes('6299')) return 10;
        if (u.includes('6100')) return 11;
        if (u.includes('4690')) return 12;
        if (u.includes('PRIVADO')) return 20;
        if (u.includes('GRUPO')) return 25;
        return 15;
      };
      return getPriority(a.nombre) - getPriority(b.nombre);
    });
    setLista(nueva);
    setSavedSuccess(false);
  };

  const presetAlfabetico = () => {
    const nueva = [...lista].sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));
    setLista(nueva);
    setSavedSuccess(false);
  };

  const presetPrecioMayor = () => {
    const nueva = [...lista].sort((a, b) => (Number(b.precio) || 0) - (Number(a.precio) || 0));
    setLista(nueva);
    setSavedSuccess(false);
  };

  const presetPrecioMenor = () => {
    const nueva = [...lista].sort((a, b) => {
      const pA = Number(a.precio) || 0;
      const pB = Number(b.precio) || 0;
      // Colocar los de precio 0 (como Grupos/Privado) al final
      if (pA === 0 && pB > 0) return 1;
      if (pB === 0 && pA > 0) return -1;
      return pA - pB;
    });
    setLista(nueva);
    setSavedSuccess(false);
  };

  const handleGuardar = async () => {
    setSaving(true);
    try {
      await reordenarProductos(lista);
      setSavedSuccess(true);
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err) {
      console.error("Error al guardar el orden de paquetes:", err);
      avisar("Hubo un error al guardar el orden. Por favor intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div 
      className="modal-overlay" 
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0,0,0,0.75)',
        backdropFilter: 'blur(6px)',
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}
    >
      <div 
        className="neu-box animate-fade-in"
        style={{
          width: '95vw',
          maxWidth: '750px',
          maxHeight: '92vh',
          background: 'var(--bg-color)',
          borderRadius: '20px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          padding: '24px'
        }}
      >
        {/* Cabecera */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid var(--bg-color)', paddingBottom: '14px', marginBottom: '14px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '1.6rem' }}>↕️</span>
              <h2 className="text-gradient-blue" style={{ margin: 0, fontSize: '1.4rem' }}>
                Ordenar Paquetes de Eventos
              </h2>
            </div>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Define el orden exacto en el que aparecerán los paquetes en los menús desplegables de creación y modificación de eventos.
            </p>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="neu-button"
            style={{ padding: '6px 14px', fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--accent-danger)' }}
          >
            Cerrar [X]
          </button>
        </div>

        {/* Barra de Accesos Rápidos / Presets */}
        <div className="neu-box" style={{ padding: '10px 14px', marginBottom: '14px', background: 'var(--bg-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>
              ⚡ ORDENAR RÁPIDAMENTE:
            </span>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="neu-button"
                onClick={presetVipPlatinum}
                style={{ padding: '5px 10px', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--accent-blue)', display: 'flex', alignItems: 'center', gap: '4px' }}
                title="Pone los paquetes VIP y Platinum al inicio"
              >
                👑 VIP & Platinum primero
              </button>
              <button
                type="button"
                className="neu-button"
                onClick={presetPrecioMayor}
                style={{ padding: '5px 10px', fontSize: '0.75rem', fontWeight: 'bold' }}
                title="De mayor a menor precio"
              >
                💲 Mayor precio
              </button>
              <button
                type="button"
                className="neu-button"
                onClick={presetPrecioMenor}
                style={{ padding: '5px 10px', fontSize: '0.75rem', fontWeight: 'bold' }}
                title="De menor a mayor precio"
              >
                💲 Menor precio
              </button>
              <button
                type="button"
                className="neu-button"
                onClick={presetAlfabetico}
                style={{ padding: '5px 10px', fontSize: '0.75rem', fontWeight: 'bold' }}
                title="Orden alfabético A-Z"
              >
                🔤 A - Z
              </button>
            </div>
          </div>
        </div>

        {/* Lista de Paquetes Ordenable */}
        <div style={{ flex: 1, overflowY: 'auto', paddingRight: '6px', marginBottom: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {lista.map((paquete, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === lista.length - 1;
            const isDragging = draggedIdx === idx;

            return (
              <div
                key={paquete.id}
                draggable
                onDragStart={(e) => handleDragStart(e, idx)}
                onDragOver={(e) => handleDragOver(e, idx)}
                onDrop={(e) => handleDrop(e, idx)}
                className="neu-box"
                style={{
                  padding: '10px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  background: isDragging ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-color)',
                  border: isDragging ? '1.5px dashed var(--accent-blue)' : '1px solid rgba(0,0,0,0.05)',
                  borderRadius: '12px',
                  cursor: 'grab',
                  transition: 'background 0.15s ease'
                }}
              >
                {/* Agarrador para arrastrar */}
                <div style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', cursor: 'grab' }} title="Arrastra para reordenar">
                  <GripVertical size={18} />
                </div>

                {/* Número de posición */}
                <div 
                  style={{ 
                    minWidth: '28px', 
                    height: '28px', 
                    borderRadius: '14px', 
                    background: idx < 4 ? 'rgba(59, 130, 246, 0.15)' : 'rgba(0,0,0,0.06)',
                    color: idx < 4 ? 'var(--accent-blue)' : 'var(--text-muted)',
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    fontWeight: 'bold',
                    fontSize: '0.82rem'
                  }}
                  title={`Posición #${idx + 1}`}
                >
                  {idx + 1}
                </div>

                {/* Emoji y datos del paquete */}
                <span style={{ fontSize: '1.25rem' }}>{paquete.emoji || '🎁'}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 'bold', fontSize: '0.92rem', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {paquete.nombre}
                  </div>
                  {paquete.subtitle && (
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      {paquete.subtitle}
                    </div>
                  )}
                </div>

                {/* Precio o tipo de cobro */}
                <div style={{ textAlign: 'right', minWidth: '95px' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--accent-blue)' }}>
                    {paquete.tipoCobro === 'por_saltador' && Number(paquete.precio) > 0 ? (
                      `$${Number(paquete.precio).toLocaleString('es-MX')} /sal.`
                    ) : Number(paquete.precio) > 0 ? (
                      `$${Number(paquete.precio).toLocaleString('es-MX')}`
                    ) : (
                      'Personalizado'
                    )}
                  </span>
                </div>

                {/* Botones de movimiento fino */}
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    className="neu-button"
                    onClick={() => moverArriba(idx)}
                    disabled={isFirst}
                    title="Mover arriba una posición"
                    style={{
                      padding: '5px 8px',
                      opacity: isFirst ? 0.3 : 1,
                      cursor: isFirst ? 'not-allowed' : 'pointer'
                    }}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    className="neu-button"
                    onClick={() => moverAbajo(idx)}
                    disabled={isLast}
                    title="Mover abajo una posición"
                    style={{
                      padding: '5px 8px',
                      opacity: isLast ? 0.3 : 1,
                      cursor: isLast ? 'not-allowed' : 'pointer'
                    }}
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    className="neu-button"
                    onClick={() => moverAlInicio(idx)}
                    disabled={isFirst}
                    title="Llevar al primer lugar (arriba de todo)"
                    style={{
                      padding: '5px 8px',
                      opacity: isFirst ? 0.3 : 1,
                      cursor: isFirst ? 'not-allowed' : 'pointer',
                      color: 'var(--accent-blue)'
                    }}
                  >
                    <ArrowUpToLine size={14} />
                  </button>
                  <button
                    type="button"
                    className="neu-button"
                    onClick={() => moverAlFinal(idx)}
                    disabled={isLast}
                    title="Llevar al último lugar"
                    style={{
                      padding: '5px 8px',
                      opacity: isLast ? 0.3 : 1,
                      cursor: isLast ? 'not-allowed' : 'pointer'
                    }}
                  >
                    <ArrowDownToLine size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Vista Previa del Selector en vivo */}
        <div style={{ marginBottom: '14px', padding: '10px 14px', background: 'rgba(0,0,0,0.03)', borderRadius: '12px' }}>
          <label style={{ fontSize: '0.74rem', fontWeight: 'bold', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
            👀 VISTA PREVIA DEL MENÚ DESPLEGABLE:
          </label>
          <select className="neu-input" style={{ width: '100%', fontSize: '0.85rem', padding: '6px 10px' }} defaultValue={lista[0]?.nombre || ''}>
            <option value="Sin definir">Sin definir</option>
            {lista.map(p => (
              <option key={p.id} value={p.nombre}>
                {p.nombre}{p.subtitle ? ` — ${p.subtitle}` : ''}
              </option>
            ))}
            <option value="Grupos">Grupos</option>
            <option value="Otro (Elegir manualmente)">Nombre a elegir manualmente</option>
          </select>
        </div>

        {/* Footer y botón de Guardar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '2px solid var(--bg-color)', paddingTop: '14px' }}>
          <div>
            {savedSuccess && (
              <span style={{ fontSize: '0.82rem', fontWeight: 'bold', color: 'var(--accent-success)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Check size={16} /> ¡Orden guardado exitosamente!
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="neu-button"
              onClick={onClose}
              disabled={saving}
              style={{ padding: '8px 18px', fontSize: '0.85rem' }}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="neu-button"
              onClick={handleGuardar}
              disabled={saving}
              style={{
                padding: '8px 22px',
                fontSize: '0.85rem',
                fontWeight: 'bold',
                color: 'var(--accent-blue)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer'
              }}
            >
              <Save size={16} /> {saving ? 'Guardando...' : '💾 Guardar Orden'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrdenarPaquetesModal;

