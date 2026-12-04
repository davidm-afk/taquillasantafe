// Lee un código QR con la cámara (tablet o computadora con cámara).
// Usa el lector que trae el navegador (Chrome en Android) y, si no existe (iPad, Firefox),
// la librería jsQR. Llama a onLeido(texto) una sola vez con lo que trae el código.
import { useEffect, useRef, useState } from 'react';

const LectorQR = ({ onLeido, onCancelar }) => {
  const video = useRef(null);
  const [error, setError] = useState('');
  // La cámara se abre una sola vez aunque el componente padre se vuelva a dibujar.
  const alLeer = useRef(onLeido);
  useEffect(() => { alLeer.current = onLeido; }, [onLeido]);

  useEffect(() => {
    // "activo" es de esta apertura de la cámara: al cerrar (o si React vuelve a montar el
    // componente), la lectura anterior se detiene sin afectar a la nueva.
    let activo = true;
    let flujo = null;
    let cuadro = null;
    let espera = null;
    let lienzo = null;
    let detector = null;
    let jsQR = null;

    const leer = async () => {
      if (!activo) return;
      const v = video.current;
      if (v && v.readyState >= 2) {
        try {
          let texto = null;
          if (detector) {
            const codigos = await detector.detect(v);
            texto = codigos[0]?.rawValue || null;
          } else if (jsQR) {
            lienzo = lienzo || document.createElement('canvas');
            const escala = Math.min(1, 640 / (v.videoWidth || 640));
            lienzo.width = Math.round(v.videoWidth * escala);
            lienzo.height = Math.round(v.videoHeight * escala);
            const ctx = lienzo.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(v, 0, 0, lienzo.width, lienzo.height);
            const img = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
            texto = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data || null;
          }
          if (texto && activo) {
            activo = false;
            if (navigator.vibrate) navigator.vibrate(80);
            alLeer.current(texto);
            return;
          }
        } catch (err) { console.warn('Lectura de QR:', err); }
      }
      cuadro = requestAnimationFrame(() => { espera = setTimeout(leer, 120); });
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Este navegador no permite usar la cámara. Escribe el folio o busca por nombre.');
        return;
      }
      try {
        if ('BarcodeDetector' in window) {
          const formatos = await window.BarcodeDetector.getSupportedFormats?.() || [];
          if (formatos.includes('qr_code')) detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        }
        if (!detector) jsQR = (await import('jsqr')).default;
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (!activo) { flujo.getTracks().forEach(t => t.stop()); return; }
        video.current.srcObject = flujo;
        await video.current.play().catch(() => {});
        leer();
      } catch (err) {
        if (!activo) return;
        console.error(err);
        setError(err?.name === 'NotAllowedError'
          ? 'No se dio permiso para usar la cámara. Permítelo en el navegador (ícono del candado) e intenta de nuevo.'
          : 'No se pudo abrir la cámara. Escribe el folio o busca por nombre.');
      }
    })();

    return () => {
      activo = false;
      if (cuadro) cancelAnimationFrame(cuadro);
      if (espera) clearTimeout(espera);
      if (flujo) flujo.getTracks().forEach(t => t.stop());
    };
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
      {error ? (
        <p style={{ color: 'var(--accent-danger)', textAlign: 'center', fontWeight: 'bold' }}>{error}</p>
      ) : (
        <div style={{ position: 'relative', width: '100%', maxWidth: 420, aspectRatio: '1', borderRadius: 14, overflow: 'hidden', background: '#000' }}>
          <video ref={video} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          <div style={{ position: 'absolute', inset: '15%', border: '3px solid rgba(255,255,255,0.85)', borderRadius: 12, boxShadow: '0 0 0 2000px rgba(0,0,0,0.25)' }} />
          <div style={{ position: 'absolute', bottom: 10, left: 0, right: 0, textAlign: 'center', color: '#fff', fontSize: '0.9rem', textShadow: '0 1px 3px #000' }}>
            Acerca el código QR del pase al recuadro
          </div>
        </div>
      )}
      {onCancelar && <button type="button" className="neu-button" onClick={onCancelar} style={{ padding: '8px 16px' }}>Cerrar cámara</button>}
    </div>
  );
};

export default LectorQR;
