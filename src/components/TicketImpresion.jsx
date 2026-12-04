import React from 'react';
import { createPortal } from 'react-dom';

// Este componente está siempre oculto en pantalla normal (display: none),
// pero mediante CSS (en index.css) se hará visible únicamente al imprimir.
// horaSalida: texto ya formateado ('05:30 PM'); se imprime en grande. cliente: nombre del
// cliente registrado en el waiver (si la venta se hizo para él).
const TicketImpresion = ({ user, cart, total, method, received, change, pagoEfectivo = 0, pagoTarjeta = 0, pagoTransferencia = 0, transactionDate, customFolio, tipoTarjeta, horaSalida = '', cliente = '' }) => {
  const hoy = transactionDate ? new Date(transactionDate) : new Date();

  // Generar un folio de venta único de alta fidelidad corporativa
  const yyyy = hoy.getFullYear();
  const mm = (hoy.getMonth() + 1).toString().padStart(2, '0');
  const dd = hoy.getDate().toString().padStart(2, '0');
  const randomNum = React.useMemo(() => Math.floor(1000 + Math.random() * 9000), [total]); // Persistente por render
  const folio = customFolio || `SZ-SF-${yyyy}${mm}${dd}-${randomNum}`;

  // Desglose de impuestos (IVA 16%) conforme a regulaciones mexicanas
  const iva = total - (total / 1.16);
  const subtotal = total - iva;

  return createPortal(
    <div id="ticketImpresion" style={{ display: 'none' }}>
      {/* Cabecera Principal */}
      <div className="ticket-center">
        <h1 style={{ margin: '0 0 2px 0', fontSize: '24px', fontWeight: '900', letterSpacing: '2px', fontFamily: 'monospace', color: '#000' }}>SKY ZONE</h1>
        <p style={{ margin: '0 0 5px 0', fontWeight: 'bold', fontSize: '13px', textTransform: 'uppercase', letterSpacing: '1px', color: '#000' }}>Sucursal Santa Fe</p>
        <p style={{ margin: '4px 0', fontSize: '11px', fontWeight: 'bold', lineHeight: 1.25, color: '#000', fontFamily: 'monospace' }}>
          SKY ZONE SANTA FE<br />
          Prol. Paseo de la Reforma 400, Santa Fe, Zedec Sta Fé,<br />
          Álvaro Obregón, 01210 Ciudad de México, CDMX
        </p>
      </div>

      <div className="ticket-line" style={{ borderBottom: '2px double #000', margin: '8px 0' }}></div>

      {/* Metadatos de Transacción */}
      <div style={{ fontSize: '12px', fontFamily: 'monospace', lineHeight: '1.4', color: '#000' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>FOLIO: <strong>{folio}</strong></span>
          <span>CAJA: <strong>01</strong></span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>FECHA: <strong>{hoy.toLocaleDateString('es-MX')}</strong></span>
          <span>HORA: <strong>{hoy.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</strong></span>
        </div>
        <div>Cajero: <span style={{ textTransform: 'uppercase', fontWeight: 'bold' }}>{user?.nombre || 'Desconocido'}</span></div>
        {cliente && <div>Cliente: <span style={{ textTransform: 'uppercase', fontWeight: 'bold' }}>{cliente}</span></div>}
      </div>

      {horaSalida && (
        <div style={{ border: '2px solid #000', margin: '8px 0', padding: '6px 4px', textAlign: 'center', fontFamily: 'monospace', color: '#000' }}>
          <div style={{ fontSize: '13px', fontWeight: '900', letterSpacing: '1px' }}>HORA DE SALIDA:</div>
          <div style={{ fontSize: '34px', fontWeight: '900', lineHeight: 1.1, letterSpacing: '1px' }}>{horaSalida}</div>
        </div>
      )}

      <div className="ticket-line" style={{ borderBottom: '1px dashed #000', margin: '8px 0' }}></div>

      {/* Encabezado de Tabla de Artículos */}
      <div style={{ fontSize: '11px', fontWeight: '900', display: 'flex', justifyContent: 'space-between', marginBottom: '5px', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#000' }}>
        <span>CANT / DESCRIPCIÓN</span>
        <span>IMPORTE</span>
      </div>
      <div className="ticket-line" style={{ borderBottom: '1px solid #000', margin: '2px 0 6px 0' }}></div>

      {/* Listado de Artículos */}
      <div style={{ margin: '5px 0' }}>
        {cart.map((item, idx) => (
          <div key={idx} style={{ fontSize: '12.5px', marginBottom: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontFamily: 'monospace', color: '#000' }}>
            <span style={{ flex: 1, paddingRight: '10px', wordBreak: 'break-word', fontWeight: 'bold' }}>
              {item.qty}x {item.nombre}
            </span>
            <span style={{ fontWeight: '900', minWidth: '70px', textAlign: 'right' }}>
              ${(item.precio * item.qty).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
            </span>
          </div>
        ))}
      </div>

      <div className="ticket-line" style={{ borderBottom: '1px dashed #000', margin: '8px 0' }}></div>

      {/* Totales y Desglose Financiero */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontFamily: 'monospace', color: '#000' }}>
        <div className="ticket-item" style={{ fontWeight: 'bold' }}>
          <span>Subtotal:</span>
          <span>${subtotal.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
        </div>
        <div className="ticket-item" style={{ color: '#000', fontWeight: 'bold' }}>
          <span>IVA Incluido (16%):</span>
          <span>${iva.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
        </div>

        <div className="ticket-line" style={{ borderBottom: '1px solid #000', margin: '4px 0' }}></div>

        <div className="ticket-item" style={{ fontSize: '16px', fontWeight: '900', margin: '2px 0' }}>
          <span>TOTAL:</span>
          <span>${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
        </div>

        <div className="ticket-line" style={{ borderBottom: '1px solid #000', margin: '4px 0' }}></div>

        {method === 'Mixto' ? (
          <>
            <div className="ticket-item">
              <span>Forma de Pago:</span>
              <strong style={{ textTransform: 'uppercase' }}>MIXTO (EFEC + TARJETA {tipoTarjeta ? `[${tipoTarjeta}]` : ''})</strong>
            </div>
            <div className="ticket-item">
              <span>Pago en Efectivo:</span>
              <span style={{ fontWeight: 'bold' }}>${pagoEfectivo.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="ticket-item">
              <span>Pago en Tarjeta {tipoTarjeta ? `(${tipoTarjeta})` : ''}:</span>
              <span style={{ fontWeight: 'bold' }}>${pagoTarjeta.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="ticket-item">
              <span>Cambio:</span>
              <strong style={{ fontSize: '12px' }}>$0.00</strong>
            </div>
          </>
        ) : method === 'Pase anual' ? (
          <div className="ticket-item">
            <span>Forma de Pago:</span>
            <strong style={{ textTransform: 'uppercase' }}>PASE ANUAL</strong>
          </div>
        ) : method === 'Transferencia' ? (
          <>
            <div className="ticket-item">
              <span>Forma de Pago:</span>
              <strong style={{ textTransform: 'uppercase' }}>TRANSFERENCIA</strong>
            </div>
            <div className="ticket-item">
              <span>Monto Transferido:</span>
              <span style={{ fontWeight: 'bold' }}>${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
            </div>
          </>
        ) : method === 'Efectivo' ? (
          <>
            <div className="ticket-item">
              <span>Forma de Pago:</span>
              <strong style={{ textTransform: 'uppercase' }}>EFECTIVO</strong>
            </div>
            <div className="ticket-item">
              <span>Pago Recibido:</span>
              <span style={{ fontWeight: 'bold' }}>${parseFloat(received || total).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="ticket-item">
              <span>Cambio:</span>
              <strong style={{ fontSize: '12px' }}>${change.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong>
            </div>
          </>
        ) : (
          <>
            <div className="ticket-item">
              <span>Forma de Pago:</span>
              <strong style={{ textTransform: 'uppercase' }}>
                {tipoTarjeta ? `TARJETA ${tipoTarjeta}` : (method?.toUpperCase().includes('TARJETA') ? method : `TARJETA ${method}`)}
              </strong>
            </div>
            <div className="ticket-item">
              <span>Pago Recibido:</span>
              <span style={{ fontWeight: 'bold' }}>${parseFloat(received || total).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="ticket-item">
              <span>Cambio:</span>
              <strong style={{ fontSize: '12px' }}>${change.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong>
            </div>
          </>
        )}
      </div>

      <div className="ticket-line" style={{ borderBottom: '2px double #000', margin: '10px 0' }}></div>

      {/* Bloque de Contacto y Reservaciones */}
      <div className="ticket-center" style={{ fontSize: '11.5px', lineHeight: 1.35, padding: '6px', border: '1px dashed #000', borderRadius: '4px', margin: '10px 0', color: '#000', fontWeight: 'bold' }}>
        <span style={{ fontWeight: '900', display: 'block', marginBottom: '3px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>★ Reservaciones y Eventos ★</span>
        Para reservar tu evento privado, contáctanos<br />
        vía WhatsApp al siguiente número:<br />
        <strong style={{ fontSize: '12.5px' }}>+52 55 5476 5425</strong>
      </div>

      <div className="ticket-line" style={{ borderBottom: '1px dashed #000', margin: '8px 0' }}></div>

      {/* Reglas de Seguridad */}
      <div style={{ fontSize: '10.5px', lineHeight: 1.3, color: '#000', marginTop: '6px', fontFamily: 'monospace' }}>
        <p style={{ margin: '0 0 4px 0', fontWeight: '900', textAlign: 'center', letterSpacing: '0.5px', textTransform: 'uppercase', fontSize: '11px' }}>Reglas de Seguridad del Parque</p>
        <p style={{ margin: '0 0 3px 0' }}>1. Uso obligatorio de SkySocks en trampolines.</p>
        <p style={{ margin: '0 0 3px 0' }}>2. Respete las instrucciones del Staff en todo momento.</p>
        <p style={{ margin: '0 0 3px 0' }}>3. Prohibido saltar bajo la influencia de alcohol y/o drogas.</p>
        <p style={{ margin: '0 0 3px 0' }}>4. Saltadores que incumplan las reglas tras 3 avisos serán retirados 5 minutos sin derecho a reembolso o reposición de tiempo.</p>
      </div>

      <div className="ticket-line" style={{ borderBottom: '2px double #000', margin: '10px 0' }}></div>

      {/* Mensaje de Despedida */}
      <div className="ticket-center" style={{ marginTop: '10px', fontSize: '13px', fontWeight: '900', lineHeight: '1.35', color: '#000' }}>
        <p style={{ margin: '0 0 2px 0', textTransform: 'uppercase' }}>¡Gracias por volar con nosotros!</p>
        <p style={{ margin: '6px 0 0 0', fontSize: '13px', letterSpacing: '1px', textTransform: 'uppercase', fontStyle: 'italic' }}>H A V E   F U N ,   F L Y   S A F E !</p>
      </div>
    </div>,
    document.body
  );
};

export default TicketImpresion;
