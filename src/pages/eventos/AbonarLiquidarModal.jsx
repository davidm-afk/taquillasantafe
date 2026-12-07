import { useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { registrarAbonoConVenta, eliminarAbonoYVenta } from '../../utils/abonos';
import {
  escaparHtml,
  escaparTextos,
  formatFecha,
  calcularTotalVenta
} from './calculos';
import { useCatalogoEventos } from './useCatalogoEventos';
import { tipoDeCobro, validarFechaAbono, momentoDelAbono } from '../../data/cobrosEventos';
import { avisar, confirmar } from '../../utils/avisos';

// Componente Modal de Gestión de Anticipos (Abonar/Liquidar)
const AbonarLiquidarModal = ({ reservacion, onClose, user }) => {
  const { catalogoEventos, preciosEventos } = useCatalogoEventos();
  const [abonos, setAbonos] = useState(reservacion.abonos || []);
  // Abonos en vivo: si otra caja registra o borra un abono de este evento, se ve aquí al momento
  // (y el saldo para validar el siguiente abono es el real).
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'reservaciones', reservacion.id), (snap) => {
      if (snap.exists()) setAbonos(snap.data().abonos || []);
    }, (err) => console.error('Error al escuchar abonos:', err));
    return () => unsub();
  }, [reservacion.id]);
  const [fechaAbono, setFechaAbono] = useState(() => {
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const yyyy = today.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  });
  const [metodoPago, setMetodoPago] = useState('Efectivo');
  const [tipoTarjeta, setTipoTarjeta] = useState('');
  const [montoAbono, setMontoAbono] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const totalEvento = calcularTotalVenta(reservacion, catalogoEventos, preciosEventos);
  const totalAbonado = abonos.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0);
  const saldoRestante = Math.max(0, totalEvento - totalAbonado);

  const limpiarFechaReservacion = (fechaDb) => {
    if (!fechaDb) return '00000000';
    if (fechaDb.includes('-')) {
      const [yyyy, mm, dd] = fechaDb.split('-');
      return `${dd}${mm}${yyyy}`;
    }
    return fechaDb.replace(/[\/\-]/g, '');
  };

  const formatFechaTicket = (fechaStr) => {
    if (!fechaStr) return 'Sin fecha';
    if (fechaStr.includes('-')) {
      const [y, m, d] = fechaStr.split('-');
      return `${d}/${m}/${y}`;
    }
    return fechaStr;
  };

  const getCommonTicketStyles = () => `
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
      color: #000 !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: 'Courier New', Courier, monospace;
      background: #fff;
      display: flex;
      justify-content: center;
      padding: 10px;
    }
    .ticket {
      width: 290px;
      max-width: 100%;
      border: 2px solid #000;
      border-radius: 6px;
      padding: 14px 10px;
      font-size: 12px;
      line-height: 1.35;
      background: #fff;
    }
    .header {
      text-align: center;
      border-bottom: 2px solid #000;
      padding-bottom: 8px;
      margin-bottom: 8px;
    }
    .header h1 {
      font-size: 22px;
      font-weight: 900;
      letter-spacing: 2px;
      margin-bottom: 2px;
    }
    .header .sub {
      font-size: 13px;
      font-weight: bold;
      text-transform: uppercase;
      margin-bottom: 4px;
    }
    .header .address {
      font-size: 10.5px;
      font-weight: bold;
      line-height: 1.25;
    }
    .meta {
      font-size: 11.5px;
      font-weight: bold;
      border-bottom: 1px dashed #000;
      padding-bottom: 6px;
      margin-bottom: 8px;
    }
    .meta-row {
      display: flex;
      justify-content: space-between;
      margin: 2px 0;
    }
    .title-badge {
      text-align: center;
      font-size: 13px;
      font-weight: 900;
      letter-spacing: 0.5px;
      border: 2px solid #000;
      padding: 5px;
      margin: 8px 0;
      text-transform: uppercase;
    }
    .section-title {
      font-size: 11.5px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin: 6px 0 3px 0;
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin: 3px 0;
      font-size: 12px;
    }
    .row .lbl {
      font-weight: bold;
      color: #000;
      min-width: 90px;
    }
    .row .val {
      font-weight: bold;
      text-align: right;
      max-width: 65%;
      word-break: break-word;
    }
    .divider-dashed {
      border-top: 1px dashed #000;
      margin: 8px 0;
    }
    .divider-double {
      border-top: 2px solid #000;
      margin: 8px 0;
    }
    .table-abonos {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
      margin: 6px 0;
    }
    .table-abonos th {
      border-bottom: 2px solid #000;
      border-top: 1px solid #000;
      padding: 4px 2px;
      text-align: left;
      font-weight: 900;
      font-size: 11px;
    }
    .table-abonos td {
      padding: 5px 2px;
      border-bottom: 1px dashed #000;
      font-weight: bold;
    }
    .monto-highlight {
      border: 2px solid #000;
      padding: 8px 6px;
      margin: 8px 0;
      text-align: center;
    }
    .monto-highlight .monto-lbl {
      font-size: 12px;
      font-weight: 900;
      text-transform: uppercase;
    }
    .monto-highlight .monto-val {
      font-size: 22px;
      font-weight: 900;
      margin-top: 3px;
    }
    .status-badge {
      border: 2px solid #000;
      padding: 6px 4px;
      text-align: center;
      font-weight: 900;
      font-size: 12px;
      margin: 8px 0;
      text-transform: uppercase;
    }
    .whatsapp-box {
      border: 1px dashed #000;
      border-radius: 4px;
      padding: 6px 4px;
      text-align: center;
      font-size: 11px;
      line-height: 1.3;
      margin: 9px 0;
      font-weight: bold;
    }
    .rules-box {
      font-size: 10.5px;
      line-height: 1.25;
      margin: 8px 0;
      border-top: 1px dashed #000;
      padding-top: 6px;
    }
    .rules-box .rules-title {
      font-weight: 900;
      text-align: center;
      text-transform: uppercase;
      margin-bottom: 4px;
      font-size: 11px;
    }
    .footer-despedida {
      text-align: center;
      margin-top: 8px;
      border-top: 2px solid #000;
      padding-top: 8px;
      font-size: 12px;
      font-weight: 900;
      line-height: 1.35;
    }
    @media print {
      @page { margin: 0; size: auto; }
      body { padding: 0; margin: 0; }
      .ticket {
        border: none !important;
        padding: 0 0 10mm 0 !important;
        width: 100% !important;
        max-width: 72mm !important;
      }
    }
  `;

  const getTicketHeaderHtml = (folio, hoy) => {
    const dd = String(hoy.getDate()).padStart(2, '0');
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const yyyy = hoy.getFullYear();
    const hh = String(hoy.getHours()).padStart(2, '0');
    const min = String(hoy.getMinutes()).padStart(2, '0');
    const ss = String(hoy.getSeconds()).padStart(2, '0');

    return `
      <div class="header">
        <h1>SKY ZONE</h1>
        <div class="sub">Sucursal Santa Fe</div>
        <div class="address">
          SKY ZONE SANTA FE<br>
          Prol. Paseo de la Reforma 400, Santa Fe, Zedec Sta Fé,<br>
          Álvaro Obregón, 01210 Ciudad de México, CDMX
        </div>
      </div>

      <div class="meta">
        <div class="meta-row">
          <span>FOLIO: <strong>${escaparHtml(folio)}</strong></span>
          <span>CAJA: <strong>EVENTOS</strong></span>
        </div>
        <div class="meta-row">
          <span>FECHA: <strong>${dd}/${mm}/${yyyy}</strong></span>
          <span>HORA: <strong>${hh}:${min}:${ss}</strong></span>
        </div>
        <div class="meta-row">
          <span>Cajero: <strong>${escaparHtml((user?.nombre || 'Administración').toUpperCase())}</strong></span>
        </div>
        <div class="meta-row">
          <span>Vendedor: <strong>${escaparHtml((reservacion.vendedor && reservacion.vendedor !== 'Sin definir' ? reservacion.vendedor : 'Sin asignar').toUpperCase())}</strong></span>
        </div>
      </div>
    `;
  };

  const getTicketFooterHtml = () => `
    <div class="whatsapp-box">
      ★ RESERVACIONES Y EVENTOS ★<br>
      Para reservar tu evento privado, contáctanos<br>
      vía WhatsApp al siguiente número:<br>
      <strong>+52 55 5476 5425</strong>
    </div>

    <div class="rules-box">
      <div class="rules-title">Reglas de Seguridad del Parque</div>
      1. Uso obligatorio de SkySocks en trampolines.<br>
      2. Respete las instrucciones del Staff en todo momento.<br>
      3. Prohibido saltar bajo la influencia de alcohol y/o drogas.<br>
      4. Saltadores que incumplan las reglas tras 3 avisos serán retirados 5 minutos sin derecho a reembolso.
    </div>

    <div class="footer-despedida">
      <div>¡GRACIAS POR VOLAR CON NOSOTROS!</div>
      <div style="margin-top: 4px; font-style: italic; letter-spacing: 1px;">HAVE FUN, FLY SAFE!</div>
    </div>
  `;

  // Imprimir Ticket Individual de Abono
  const imprimirTicketAbono = (abOriginal) => {
    const ab = escaparTextos(abOriginal);
    const rv = escaparTextos(reservacion);
    const hoy = new Date();
    const fechaEvento = formatFechaTicket(reservacion.fecha);
    const iva = totalEvento - (totalEvento / 1.16);
    const subtotal = totalEvento - iva;

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Ticket Abono - ${ab.folio}</title>
  <style>${getCommonTicketStyles()}</style>
</head>
<body>
  <div class="ticket">
    ${getTicketHeaderHtml(ab.folio, hoy)}

    <div class="title-badge">COMPROBANTE DE ANTICIPO</div>

    <div class="section-title">DATOS DEL EVENTO</div>
    <div class="row">
      <span class="lbl">Cliente:</span>
      <span class="val">${rv.cliente || '---'}</span>
    </div>
    <div class="row">
      <span class="lbl">Paquete:</span>
      <span class="val">${rv.paquete || '---'}</span>
    </div>
    <div class="row">
      <span class="lbl">Fecha Evento:</span>
      <span class="val">${fechaEvento}</span>
    </div>
    ${rv.horaInicio ? `
    <div class="row">
      <span class="lbl">Horario:</span>
      <span class="val">${rv.horaInicio}${rv.horaFin ? ' - ' + rv.horaFin : ''}</span>
    </div>` : ''}
    ${rv.telefono ? `
    <div class="row">
      <span class="lbl">Teléfono:</span>
      <span class="val">${rv.telefono}</span>
    </div>` : ''}

    <div class="divider-dashed"></div>

    <div class="section-title">DETALLE DEL PAGO</div>
    <div class="row">
      <span class="lbl">Fecha de Pago:</span>
      <span class="val">${ab.fecha || '---'}</span>
    </div>
    <div class="row">
      <span class="lbl">Forma de Pago:</span>
      <span class="val" style="text-transform: uppercase;">${ab.tipoTarjeta ? `TARJETA ${ab.tipoTarjeta}` : (ab.metodoPago || '---')}</span>
    </div>

    <div class="monto-highlight">
      <div class="monto-lbl">ABONO RECIBIDO</div>
      <div class="monto-val">$${parseFloat(ab.monto).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</div>
    </div>

    <div class="divider-dashed"></div>

    <div class="section-title">ESTADO DE CUENTA DEL EVENTO</div>
    <div class="row">
      <span class="lbl">Subtotal:</span>
      <span class="val">$${subtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="row">
      <span class="lbl">IVA Incluido (16%):</span>
      <span class="val">$${iva.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="row" style="font-size: 13px; font-weight: 900; margin-top: 4px;">
      <span class="lbl">PRECIO TOTAL:</span>
      <span class="val">$${totalEvento.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="row" style="font-size: 12.5px; font-weight: 900; margin-top: 2px;">
      <span class="lbl">Total Abonado:</span>
      <span class="val">$${totalAbonado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="row" style="font-size: 13px; font-weight: 900; margin-top: 2px;">
      <span class="lbl">Saldo Restante:</span>
      <span class="val">$${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>

    ${saldoRestante === 0 ? `
    <div class="status-badge">★★★ EVENTO TOTALMENTE LIQUIDADO ★★★</div>
    ` : `
    <div class="status-badge">*** SALDO PENDIENTE POR LIQUIDAR ***</div>
    `}

    <div class="divider-double"></div>

    ${getTicketFooterHtml()}
  </div>
  <script>window.onload = () => { window.print(); };<\/script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=380,height=650');
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  };

  // Imprimir Recibo Total del Evento (Estado de Cuenta General con todos los abonos)
  const imprimirReciboTotalEvento = () => {
    const rv = escaparTextos(reservacion);
    const hoy = new Date();
    const fechaEvento = formatFechaTicket(reservacion.fecha);
    const iva = totalEvento - (totalEvento / 1.16);
    const subtotal = totalEvento - iva;
    const revFolioLimpio = limpiarFechaReservacion(reservacion.fecha);
    const folioGeneral = `REC-${revFolioLimpio}-${(reservacion.id || 'EV').substring(0, 5).toUpperCase()}`;

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Recibo Total Evento - ${rv.cliente || 'SkyZone'}</title>
  <style>${getCommonTicketStyles()}</style>
</head>
<body>
  <div class="ticket">
    ${getTicketHeaderHtml(folioGeneral, hoy)}

    <div class="title-badge">RECIBO TOTAL / ESTADO DE CUENTA</div>

    <div class="section-title">DATOS DEL EVENTO</div>
    <div class="row">
      <span class="lbl">Cliente:</span>
      <span class="val">${rv.cliente || '---'}</span>
    </div>
    ${rv.telefono ? `
    <div class="row">
      <span class="lbl">Teléfono:</span>
      <span class="val">${rv.telefono}</span>
    </div>` : ''}
    <div class="row">
      <span class="lbl">Paquete:</span>
      <span class="val">${rv.paquete || '---'}</span>
    </div>
    <div class="row">
      <span class="lbl">Fecha Evento:</span>
      <span class="val">${fechaEvento}</span>
    </div>
    ${rv.horaInicio ? `
    <div class="row">
      <span class="lbl">Horario:</span>
      <span class="val">${rv.horaInicio}${rv.horaFin ? ' - ' + rv.horaFin : ''}</span>
    </div>` : ''}
    ${rv.espacio && reservacion.espacio !== 'Sin definir' ? `
    <div class="row">
      <span class="lbl">Espacio:</span>
      <span class="val">${rv.espacio}</span>
    </div>` : ''}
    ${rv.numSaltadores || reservacion.numInvitados ? `
    <div class="row">
      <span class="lbl">Invitados:</span>
      <span class="val">${rv.numSaltadores || reservacion.numInvitados}</span>
    </div>` : ''}

    <div class="divider-dashed"></div>

    <div class="section-title">DESGLOSE FINANCIERO</div>
    <div class="row">
      <span class="lbl">Subtotal:</span>
      <span class="val">$${subtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="row">
      <span class="lbl">IVA (16%):</span>
      <span class="val">$${iva.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="row" style="font-size: 14px; font-weight: 900; margin: 4px 0;">
      <span class="lbl">TOTAL EVENTO:</span>
      <span class="val">$${totalEvento.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>

    <div class="divider-dashed"></div>

    <div class="section-title">HISTORIAL DE ABONOS REGISTRADOS (${abonos.length})</div>
    ${abonos.length === 0 ? `
      <div style="text-align: center; font-style: italic; padding: 6px 0;">No se han registrado abonos aún.</div>
    ` : `
      <table class="table-abonos">
        <thead>
          <tr>
            <th>FECHA</th>
            <th>MÉTODO</th>
            <th>FOLIO</th>
            <th style="text-align: right;">MONTO</th>
          </tr>
        </thead>
        <tbody>
          ${abonos.map(escaparTextos).map(ab => `
            <tr>
              <td>${ab.fecha}</td>
              <td style="text-transform: uppercase;">${ab.tipoTarjeta ? `TARJETA ${ab.tipoTarjeta}` : (ab.metodoPago || '---')}</td>
              <td style="font-size: 10px;">${ab.folio}</td>
              <td style="text-align: right;">$${parseFloat(ab.monto).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `}

    <div class="divider-double"></div>

    <div class="row" style="font-size: 13px; font-weight: 900;">
      <span class="lbl">TOTAL ABONADO:</span>
      <span class="val">$${totalAbonado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>
    <div class="row" style="font-size: 14px; font-weight: 900; margin-top: 3px;">
      <span class="lbl">SALDO RESTANTE:</span>
      <span class="val">$${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
    </div>

    ${saldoRestante === 0 ? `
    <div class="status-badge">★★★ EVENTO TOTALMENTE LIQUIDADO ★★★</div>
    ` : `
    <div class="status-badge">*** SALDO PENDIENTE: $${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ***</div>
    `}

    <div class="divider-double"></div>

    ${getTicketFooterHtml()}
  </div>
  <script>window.onload = () => { window.print(); };<\/script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=380,height=720');
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  };

  const registrarAbono = async (e) => {
    e.preventDefault();
    if (!fechaAbono.trim()) {
      avisar("Por favor ingresa la fecha del pago.");
      return;
    }
    const dateRegex = /^\d{2}\/\d{2}\/\d{4}$/;
    if (!dateRegex.test(fechaAbono.trim())) {
      avisar("La fecha del abono debe estar en formato DD/MM/YYYY.");
      return;
    }
    const errorFecha = validarFechaAbono(fechaAbono.trim());
    if (errorFecha) {
      avisar(errorFecha);
      return;
    }
    const monto = parseFloat(montoAbono);
    if (isNaN(monto) || monto <= 0) {
      avisar("Por favor ingresa un monto válido mayor a $0.00.");
      return;
    }
    if (totalEvento > 0 && monto > saldoRestante) {
      avisar(`El monto ingresado ($${monto.toLocaleString('es-MX', { minimumFractionDigits: 2 })}) supera al saldo restante del evento ($${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })}).`);
      return;
    }
    // Validar la tarjeta ANTES de marcar "Guardando...": antes se validaba después y el
    // botón se quedaba bloqueado en "Guardando..." hasta cerrar el modal.
    if (metodoPago === 'Tarjeta' && !tipoTarjeta) {
      avisar("Por favor selecciona el tipo de tarjeta (AMEX, VISA o MASTERCARD).");
      return;
    }
    if (submitting) return;

    setSubmitting(true);

    // Generar Folio
    const fechaPagoLimpia = fechaAbono.trim().replace(/[\/\-]/g, '');
    const fechaRevLimpia = limpiarFechaReservacion(reservacion.fecha);
    const randomNum = Math.floor(100 + Math.random() * 900);
    const folio = `${fechaPagoLimpia}-${fechaRevLimpia}-${randomNum}`;

    const nuevoAbono = {
      folio,
      fecha: fechaAbono.trim(),
      metodoPago: metodoPago === 'Tarjeta' ? `Tarjeta (${tipoTarjeta})` : metodoPago,
      tipoTarjeta: metodoPago === 'Tarjeta' ? tipoTarjeta : null,
      monto
    };

    // El cobro entra en las ventas del día escrito en "Fecha del abono". Si es hoy, con la hora real
    // (entra a lo cobrado de hoy y a la hora correcta en Métricas); si es un día anterior (abono que
    // se captura tarde), a las 12:00 de ese día.
    const momento = momentoDelAbono(fechaAbono.trim());
    const abonoIsoString = new Date(momento).toISOString();
    const abonoTimestamp = momento;
    const tipo = tipoDeCobro({ pagadoAntes: totalAbonado, numPagosAntes: abonos.length, monto, totalEvento });

    try {
      // Abono y venta se guardan juntos (si algo falla no queda ninguno de los dos).
      const abonoGuardado = await registrarAbonoConVenta({
        reservacion,
        abono: nuevoAbono,
        tipo,
        venta: {
          fechaPago: fechaAbono.trim(),
          area: 'Eventos',
          cajero: user?.nombre || 'Admin',
          cajeroUid: user?.uid || null,
          total: monto,
          metodoPago: metodoPago === 'Tarjeta' ? `Tarjeta (${tipoTarjeta})` : metodoPago,
          tipoTarjeta: metodoPago === 'Tarjeta' ? tipoTarjeta : null,
          pagoEfectivo: metodoPago === 'Efectivo' ? monto : 0,
          pagoTarjeta: metodoPago === 'Tarjeta' ? monto : 0,
          pagoAmex: (metodoPago === 'Tarjeta' && tipoTarjeta === 'AMEX') ? monto : 0,
          pagoVisa: (metodoPago === 'Tarjeta' && tipoTarjeta === 'VISA') ? monto : 0,
          pagoMastercard: (metodoPago === 'Tarjeta' && tipoTarjeta === 'MASTERCARD') ? monto : 0,
          pagoTransferencia: metodoPago === 'Transferencia' ? monto : 0,
          pagoClip: metodoPago === 'Link de pago/CLIP' ? monto : 0,
          fecha: abonoIsoString,
          timestamp: abonoTimestamp,
        },
      });

      setAbonos(prev => (prev.some(x => x.folio === abonoGuardado.folio) ? prev : [...prev, abonoGuardado]));
      setMontoAbono('');
      setTipoTarjeta('');
      avisar(`¡${tipo} registrado correctamente!\nFolio: ${abonoGuardado.folio}`);
    } catch (err) {
      console.error("Error al registrar abono:", err);
      avisar("Error al conectar con la base de datos.");
    } finally {
      setSubmitting(false);
    }
  };

  const eliminarAbono = async (idx, folio) => {
    const abono = abonos[idx];
    if (!abono) return;
    const monto = (parseFloat(abono.monto) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 });
    if (!await confirmar(`¿Eliminar el abono ${folio} por $${monto}?\n\nTambién se quitará de lo cobrado del día.`)) return;
    try {
      const ventasBorradas = await eliminarAbonoYVenta({ reservacionId: reservacion.id, abono });
      setAbonos(prev => prev.filter(x => x.folio !== abono.folio));
      avisar(ventasBorradas > 0
        ? "Abono eliminado, también del corte de caja."
        : "Abono eliminado. No se encontró su venta en el corte (abono antiguo): revísalo en Admin.");
    } catch (err) {
      console.error("Error al eliminar abono:", err);
      avisar("Hubo un error al eliminar el abono. No se borró nada.");
    }
  };

  return (
    <div className="modal-overlay" style={{ display: 'flex', position: 'fixed', zIndex: 1000, left: 0, top: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', overflowY: 'auto', padding: '20px' }}>
      <div className="neu-box" style={{ padding: '30px', width: '100%', maxWidth: '650px', background: 'var(--bg-color)', borderRadius: '16px', maxHeight: '90vh', overflowY: 'auto', textAlign: 'left' }}>
        
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '2px solid var(--bg-color)', paddingBottom: '12px' }}>
          <h2 className="text-gradient-blue" style={{ marginTop: 0, marginBottom: 0, fontSize: '1.6rem' }}>💰 Registrar / Liquidar Anticipos</h2>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button 
              type="button" 
              onClick={imprimirReciboTotalEvento}
              className="neu-button"
              style={{ padding: '8px 16px', fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--accent-blue)', display: 'flex', alignItems: 'center', gap: '6px' }}
              title="Imprimir ticket del recibo total del evento con subtotal, IVA y desglose de abonos"
            >
              🖨️ Recibo Total Evento
            </button>
            <button 
              type="button" 
              onClick={onClose}
              className="neu-button"
              style={{ padding: '8px 15px', fontSize: '0.8rem', fontWeight: 'bold' }}
            >
              Cerrar [X]
            </button>
          </div>
        </div>

        <div style={{ marginBottom: '20px' }}>
          <h4 style={{ margin: '0 0 5px 0', color: 'var(--text-main)', fontSize: '1.2rem' }}>Cliente: {reservacion.cliente}</h4>
          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            📅 Fecha Evento: <strong>{reservacion.fecha ? formatFecha(reservacion.fecha) : 'Sin fecha'}</strong> • Paquete: <strong>{reservacion.paquete}</strong>
          </p>
        </div>

        {/* Tarjetas de Saldos */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '15px', marginBottom: '25px' }}>
          <div className="neu-box" style={{ padding: '12px', textAlign: 'center', background: 'var(--bg-color)', boxShadow: 'var(--shadow-inset)' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>COSTO TOTAL</span>
            <h4 style={{ margin: '5px 0 0 0', fontSize: '1.2rem', color: 'var(--text-main)' }}>
              ${totalEvento.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
            </h4>
          </div>
          <div className="neu-box" style={{ padding: '12px', textAlign: 'center', background: 'var(--bg-color)', boxShadow: 'var(--shadow-inset)' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>TOTAL ABONADO</span>
            <h4 style={{ margin: '5px 0 0 0', fontSize: '1.2rem', color: 'var(--accent-blue)' }}>
              ${totalAbonado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
            </h4>
          </div>
          <div className="neu-box" style={{ padding: '12px', textAlign: 'center', background: 'var(--bg-color)', boxShadow: 'var(--shadow-inset)' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>SALDO RESTANTE</span>
            <h4 style={{ margin: '5px 0 0 0', fontSize: '1.2rem', color: saldoRestante === 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
              ${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
            </h4>
          </div>
        </div>

        {/* Insignia de Liquidación */}
        {totalEvento > 0 && totalAbonado > 0 && saldoRestante === 0 && (
          <div className="neu-box animate-fade-in" style={{ padding: '15px', textAlign: 'center', background: 'rgba(16, 185, 129, 0.08)', border: '2px solid var(--accent-success)', borderRadius: '12px', marginBottom: '25px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
            <h3 style={{ margin: 0, color: 'var(--accent-success)', fontSize: '1.2rem', fontWeight: 'bold' }}>🎉 EVENTO TOTALMENTE LIQUIDADO</h3>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>No se requieren abonos adicionales para esta reservación.</p>
          </div>
        )}

        {/* Advertencia si el evento tiene costo $0 */}
        {totalEvento === 0 && (
          <div className="neu-box animate-fade-in" style={{ padding: '14px', textAlign: 'center', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid var(--accent-danger)', borderRadius: '12px', marginBottom: '25px' }}>
            <h4 style={{ margin: '0 0 4px 0', color: 'var(--accent-danger)', fontSize: '0.95rem' }}>⚠️ Costo del evento no configurado ($0.00)</h4>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              El paquete asignado ({reservacion.paquete}) no tiene costo en el catálogo o la reservación no tiene precio definido. Puedes editar la reservación para asignarle un precio manual.
            </p>
          </div>
        )}

        {/* Historial de Abonos */}
        <div style={{ marginBottom: '25px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
            <h4 style={{ color: 'var(--accent-blue)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.5px', fontSize: '0.9rem' }}>
              📜 Historial de Abonos Registrados ({abonos.length})
            </h4>
            <button
              type="button"
              onClick={imprimirReciboTotalEvento}
              className="neu-button"
              style={{ padding: '6px 12px', fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--accent-blue)', display: 'flex', alignItems: 'center', gap: '6px' }}
              title="Imprimir ticket del recibo completo con todos los abonos"
            >
              🖨️ Recibo Completo
            </button>
          </div>
          
          {abonos.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.85rem', textAlign: 'center', padding: '15px', border: '1px dashed var(--bg-color)', borderRadius: '10px' }}>
              No se han registrado abonos para esta reservación.
            </p>
          ) : (
            <div style={{ maxHeight: '180px', overflowY: 'auto', border: '1px solid var(--bg-color)', borderRadius: '10px', padding: '5px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--bg-color)', textAlign: 'left' }}>
                    <th style={{ padding: '8px', color: 'var(--text-muted)' }}>Folio del Pago</th>
                    <th style={{ padding: '8px', color: 'var(--text-muted)' }}>Fecha</th>
                    <th style={{ padding: '8px', color: 'var(--text-muted)' }}>Método</th>
                    <th style={{ padding: '8px', color: 'var(--text-muted)' }}>Monto</th>
                    <th style={{ padding: '8px', color: 'var(--text-muted)', textAlign: 'center' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {abonos.map((ab, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--bg-color)' }}>
                      <td style={{ padding: '8px', fontFamily: 'monospace', fontWeight: 'bold' }}>{ab.folio}</td>
                      <td style={{ padding: '8px' }}>{ab.fecha}</td>
                      <td style={{ padding: '8px' }}>
                        <span style={{ 
                          fontSize: '0.7rem', 
                          padding: '2px 6px', 
                          borderRadius: '8px', 
                          background: ab.metodoPago === 'Efectivo' 
                            ? 'rgba(16, 185, 129, 0.1)' 
                            : ab.metodoPago === 'Debito' 
                              ? 'rgba(245, 158, 11, 0.1)' 
                              : ab.metodoPago === 'Credito'
                                ? 'rgba(236, 72, 153, 0.1)'
                                : ab.metodoPago === 'Transferencia'
                                  ? 'rgba(139, 92, 246, 0.1)'
                                  : (ab.metodoPago?.includes('CLIP') || ab.metodoPago?.includes('Link'))
                                    ? 'rgba(249, 115, 22, 0.15)'
                                    : 'rgba(59, 130, 246, 0.1)',
                          color: ab.metodoPago === 'Efectivo' 
                            ? 'var(--accent-success)' 
                            : ab.metodoPago === 'Debito' 
                              ? 'var(--accent-warning)' 
                              : ab.metodoPago === 'Credito'
                                ? '#ec4899'
                                : ab.metodoPago === 'Transferencia'
                                  ? '#8b5cf6'
                                  : (ab.metodoPago?.includes('CLIP') || ab.metodoPago?.includes('Link'))
                                    ? '#ea580c'
                                    : 'var(--accent-blue)',
                          fontWeight: 'bold'
                        }}>
                          {ab.tipoTarjeta ? `Tarjeta (${ab.tipoTarjeta})` : ab.metodoPago}
                        </span>
                      </td>
                      <td style={{ padding: '8px', fontWeight: 'bold' }}>
                        ${parseFloat(ab.monto).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ padding: '8px', textAlign: 'center' }}>
                        <div style={{ display: 'flex', gap: '4px', justifyContent: 'center', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={() => imprimirTicketAbono(ab)}
                            style={{ border: 'none', background: 'none', color: 'var(--accent-blue)', cursor: 'pointer', fontSize: '1rem' }}
                            title="Imprimir ticket de este abono"
                          >
                            🖨️
                          </button>
                          <button
                            type="button"
                            onClick={() => eliminarAbono(idx, ab.folio)}
                            style={{ border: 'none', background: 'none', color: 'var(--accent-danger)', cursor: 'pointer', fontSize: '1rem' }}
                            title="Eliminar registro"
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Formulario de Registro (Solo si el saldo es mayor a 0) */}
        {saldoRestante > 0 && (
          <div className="neu-box" style={{ padding: '20px', background: 'rgba(59, 130, 246, 0.02)', border: '1px dashed rgba(59, 130, 246, 0.3)', borderRadius: '12px' }}>
            <h4 style={{ color: 'var(--accent-blue)', margin: '0 0 15px 0', textTransform: 'uppercase', letterSpacing: '0.5px', fontSize: '0.9rem' }}>
              ✍️ Registrar Nuevo Abono
            </h4>
            <form onSubmit={registrarAbono} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div style={{ display: 'flex', gap: '15px' }}>
                <div style={{ flex: 1.5 }}>
                  <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>📅 FECHA DEL ABONO</label>
                  <input 
                    type="text" 
                    className="neu-input" 
                    value={fechaAbono}
                    onChange={(e) => setFechaAbono(e.target.value)}
                    style={{ marginTop: '5px' }}
                    required
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>💳 MÉTODO DE PAGO</label>
                  <select 
                    className="neu-input"
                    value={metodoPago}
                    onChange={(e) => {
                      setMetodoPago(e.target.value);
                      if (e.target.value !== 'Tarjeta') setTipoTarjeta('');
                    }}
                    style={{ marginTop: '5px' }}
                  >
                    <option value="Efectivo">Efectivo</option>
                    <option value="Tarjeta">Tarjeta</option>
                    <option value="Transferencia">Transferencia</option>
                    <option value="Link de pago/CLIP">Link de pago/CLIP</option>
                  </select>
                </div>
              </div>

              {metodoPago === 'Tarjeta' && (
                <div className="animate-fade-in" style={{ padding: '12px', background: 'var(--bg-color)', borderRadius: '10px', border: '1px solid var(--accent-blue)' }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--accent-blue)', fontWeight: 'bold', marginBottom: '8px' }}>
                    💳 SELECCIONA EL TIPO DE TARJETA (OBLIGATORIO):
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                    {['AMEX', 'VISA', 'MASTERCARD'].map(brand => (
                      <button
                        key={brand}
                        type="button"
                        className={tipoTarjeta === brand ? 'neu-button' : 'neu-box'}
                        onClick={() => setTipoTarjeta(brand)}
                        style={{
                          padding: '10px 4px',
                          cursor: 'pointer',
                          borderRadius: '8px',
                          fontWeight: 'bold',
                          fontSize: '0.85rem',
                          border: tipoTarjeta === brand ? '2px solid var(--accent-blue)' : '1px solid transparent',
                          color: tipoTarjeta === brand ? 'var(--accent-blue)' : 'var(--text-main)',
                          background: tipoTarjeta === brand ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-color)',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        {brand === 'AMEX' && '🟦 '}
                        {brand === 'VISA' && '🔵 '}
                        {brand === 'MASTERCARD' && '🔴 '}
                        {brand}
                      </button>
                    ))}
                  </div>
                  {!tipoTarjeta && (
                    <p style={{ margin: '6px 0 0 0', fontSize: '0.72rem', color: 'var(--accent-danger)', fontWeight: 600 }}>
                      * Obligatorio seleccionar AMEX, VISA o MASTERCARD
                    </p>
                  )}
                </div>
              )}
              
              <div style={{ display: 'flex', gap: '15px', alignItems: 'flex-end', borderTop: '1px solid var(--bg-color)', paddingTop: '12px' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>💰 MONTO A ABONAR ($)</label>
                  <input 
                    type="number" 
                    className="neu-input" 
                    placeholder={`Ingresa el monto (Monto máximo disponible: $${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })})`}
                    value={montoAbono}
                    onChange={(e) => setMontoAbono(e.target.value)}
                    style={{ marginTop: '5px', width: '100%', fontSize: '1.1rem', fontWeight: 'bold' }}
                    min="0.01"
                    step="0.01"
                    required
                  />
                </div>
                <button
                  type="submit"
                  className="neu-button"
                  disabled={submitting}
                  style={{ padding: '12px 25px', color: 'var(--accent-success)', fontWeight: 'bold', fontSize: '0.95rem', minWidth: '160px', height: '44px' }}
                >
                  {submitting ? 'Guardando...' : '💾 Registrar Abono'}
                </button>
              </div>
            </form>
            <p style={{ margin: '8px 0 0 0', fontSize: '0.7rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
              * Se generará automáticamente un número de folio concatenado al registrar.
            </p>
          </div>
        )}

      </div>
    </div>
  );
};

export default AbonarLiquidarModal;
