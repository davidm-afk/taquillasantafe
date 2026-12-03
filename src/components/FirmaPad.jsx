import { useEffect, useImperativeHandle, useRef } from 'react';

// Cuadro para firmar con el dedo (o mouse). Expone por ref: limpiar(), vacia(), png().
// png() devuelve la firma reducida (PNG en base64) para guardarla con el registro.
const FirmaPad = ({ ref, alto = 260, onTrazo }) => {
  const canvasRef = useRef(null);
  const dibujando = useRef(false);
  const trazos = useRef(0);

  // Tamaño real del lienzo = tamaño en pantalla × densidad de pixeles (líneas nítidas).
  useEffect(() => {
    const c = canvasRef.current;
    const ajustar = () => {
      const r = c.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      const ctx = c.getContext('2d');
      ctx.scale(dpr, dpr);
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#111';
      trazos.current = 0;
    };
    ajustar();
    window.addEventListener('resize', ajustar);
    return () => window.removeEventListener('resize', ajustar);
  }, []);

  const punto = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const inicio = (e) => {
    e.preventDefault();
    canvasRef.current.setPointerCapture?.(e.pointerId);
    dibujando.current = true;
    const ctx = canvasRef.current.getContext('2d');
    const p = punto(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + 0.1, p.y + 0.1);
    ctx.stroke();
  };
  const mover = (e) => {
    if (!dibujando.current) return;
    e.preventDefault();
    const ctx = canvasRef.current.getContext('2d');
    const p = punto(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };
  const fin = () => {
    if (!dibujando.current) return;
    dibujando.current = false;
    trazos.current += 1;
    onTrazo?.(trazos.current);
  };

  useImperativeHandle(ref, () => ({
    limpiar: () => {
      const c = canvasRef.current;
      c.getContext('2d').clearRect(0, 0, c.width, c.height);
      trazos.current = 0;
      onTrazo?.(0);
    },
    vacia: () => trazos.current === 0,
    png: () => {
      // Copia reducida a 600 px de ancho con fondo blanco: pesa poco y se imprime bien.
      const c = canvasRef.current;
      const escala = Math.min(1, 600 / c.width);
      const out = document.createElement('canvas');
      out.width = Math.round(c.width * escala);
      out.height = Math.round(c.height * escala);
      const ctx = out.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(c, 0, 0, out.width, out.height);
      return out.toDataURL('image/png');
    },
  }), [onTrazo]);

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={inicio}
      onPointerMove={mover}
      onPointerUp={fin}
      onPointerLeave={fin}
      onPointerCancel={fin}
      style={{ width: '100%', height: alto, background: '#fff', borderRadius: 12, border: '2px dashed #94a3b8', touchAction: 'none', cursor: 'crosshair', display: 'block' }}
    />
  );
};

export default FirmaPad;
