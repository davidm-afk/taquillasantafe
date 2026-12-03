import { useEffect, useState } from 'react';
import { iniciarMonitorConexion, suscribirConexion } from '../utils/conexion';

// Franja visible cuando no hay conexión con la base, y mientras se suben las ventas pendientes.
const ConexionBanner = () => {
  const [estado, setEstado] = useState({ enLinea: true, subiendo: false });

  useEffect(() => {
    iniciarMonitorConexion();
    return suscribirConexion(setEstado);
  }, []);

  if (estado.enLinea && !estado.subiendo) return null;
  const sinConexion = !estado.enLinea;
  return (
    <div className="conexion-banner" role="status" style={{
      position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 99998, padding: '8px 16px', textAlign: 'center',
      fontWeight: 'bold', fontSize: '0.95rem', color: '#fff', background: sinConexion ? '#dc2626' : '#2563eb',
    }}>
      {sinConexion
        ? '⚠️ SIN CONEXIÓN · Puedes seguir cobrando: las ventas se guardan en esta computadora y se subirán solas al volver el internet. No cierres el navegador.'
        : '🔄 Conexión recuperada · Subiendo las ventas guardadas sin conexión…'}
    </div>
  );
};

export default ConexionBanner;
