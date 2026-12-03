import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const fmt = (n) => (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Denominaciones del conteo de efectivo (mismas claves que CerrarCajaModal).
const DENOMINACIONES = [
  ['b1000', '$1,000', 1000], ['b500', '$500', 500], ['b200', '$200', 200], ['b100', '$100', 100],
  ['b50', '$50', 50], ['b20', '$20', 20],
  ['m10', '$10 (moneda)', 10], ['m5', '$5 (moneda)', 5], ['m2', '$2 (moneda)', 2],
  ['m1', '$1 (moneda)', 1], ['m050', '$0.50 (moneda)', 0.5],
];

/**
 * Genera un reporte PDF detallado para el cierre de caja.
 * @param {string} areaName - Nombre del área (Taquilla, Cafeteria, Eventos).
 * @param {Array} ventas - Lista de todas las ventas del día para el área.
 * @param {Object} totales - Totales del sistema: ef, amex, visa, mastercard, tarjetaSinTipo, deb, trans, clip, totalGeneral.
 * @param {Object} resumenCierre - Conteo físico: saldoReal, diferencia, desgloseBilletes.
 */
export const generarReporteCierre = (areaName, ventas, totales, resumenCierre) => {
  const doc = new jsPDF();
  const dateStr = new Date().toLocaleDateString('es-MX', { year: 'numeric', month: 'long', day: 'numeric' });
  const timeStr = new Date().toLocaleTimeString('es-MX');
  const blueColor = [0, 82, 204];

  // ================= ENCABEZADO =================
  doc.setFontSize(22);
  doc.setTextColor(blueColor[0], blueColor[1], blueColor[2]);
  doc.text(`Corte de Caja - ${areaName}`, 14, 20);
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`Generado el: ${dateStr} a las ${timeStr}`, 14, 28);
  doc.setLineWidth(0.5);
  doc.setDrawColor(200);
  doc.line(14, 32, 196, 32);

  // ================= 1. RESUMEN DE VENTAS (SISTEMA) =================
  // Antes solo mostraba Efectivo, Tarjeta y Transferencia: faltaban Link de pago/CLIP
  // y el desglose por marca de tarjeta.
  doc.setFontSize(12);
  doc.setTextColor(0);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Resumen de Ventas (Según Sistema)', 14, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);

  const tarjetaTotal = totales.deb ?? ((totales.amex || 0) + (totales.visa || 0) + (totales.mastercard || 0) + (totales.tarjetaSinTipo || 0));
  const lineasSistema = [
    ['Efectivo', totales.ef],
    ['Tarjeta (total)', tarjetaTotal],
    ['   AMEX', totales.amex],
    ['   VISA', totales.visa],
    ['   MASTERCARD', totales.mastercard],
    ...(totales.tarjetaSinTipo > 0 ? [['   Sin marca registrada', totales.tarjetaSinTipo]] : []),
    ['Transferencia', totales.trans],
    ['Link de pago / CLIP', totales.clip],
  ];
  let y = 50;
  lineasSistema.forEach(([etiqueta, monto]) => {
    doc.text(`${etiqueta}:`, 20, y);
    doc.text(`$${fmt(monto)}`, 95, y, { align: 'right' });
    y += 6;
  });
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL DEL DÍA:', 20, y + 2);
  doc.text(`$${fmt(totales.totalGeneral)}`, 95, y + 2, { align: 'right' });
  const finSeccion1 = y + 2;

  // ================= 2. CONTEO FÍSICO (EFECTIVO) =================
  doc.setFontSize(12);
  doc.text('2. Conteo Físico (Efectivo)', 110, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Contado (real):', 115, 50);
  doc.text(`$${fmt(resumenCierre.saldoReal)}`, 196, 50, { align: 'right' });
  doc.text('Esperado (sistema):', 115, 56);
  doc.text(`$${fmt(totales.ef)}`, 196, 56, { align: 'right' });

  const dif = Number(resumenCierre.diferencia) || 0;
  if (Math.abs(dif) < 0.005) doc.setTextColor(0, 128, 0);
  else if (dif < 0) doc.setTextColor(200, 0, 0);
  else doc.setTextColor(0, 0, 200);
  doc.setFont('helvetica', 'bold');
  const difText = Math.abs(dif) < 0.005 ? 'Sin diferencia' : (dif > 0 ? `Sobrante +$${fmt(Math.abs(dif))}` : `Faltante -$${fmt(Math.abs(dif))}`);
  doc.text(`Diferencia: ${difText}`, 115, 63);
  doc.setTextColor(0);

  // Desglose completo de billetes y monedas (antes omitía $5, $2, $1 y $0.50).
  doc.setFontSize(9);
  doc.text('Desglose contado:', 115, 71);
  doc.setFont('helvetica', 'normal');
  const b = resumenCierre.desgloseBilletes || {};
  let yb = 77;
  DENOMINACIONES.forEach(([clave, etiqueta, valor]) => {
    const cantidad = parseInt(b[clave] || 0, 10) || 0;
    if (!cantidad) return;
    doc.text(`${etiqueta} x ${cantidad}`, 118, yb);
    doc.text(`$${fmt(cantidad * valor)}`, 196, yb, { align: 'right' });
    yb += 5;
  });
  if (yb === 77) { doc.text('(sin efectivo contado)', 118, yb); yb += 5; }

  // ================= 3. TABLA DE VENTAS =================
  const inicioTabla = Math.max(finSeccion1, yb) + 12;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('3. Desglose de Ventas Individuales', 14, inicioTabla);

  const tableData = ventas.map((v, i) => {
    const time = new Date(v.timestamp).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    const metodos = [];
    if (v.pagoEfectivo) metodos.push(`Ef($${fmt(v.pagoEfectivo)})`);
    if (v.pagoAmex) metodos.push(`AMEX($${fmt(v.pagoAmex)})`);
    if (v.pagoVisa) metodos.push(`VISA($${fmt(v.pagoVisa)})`);
    if (v.pagoMastercard) metodos.push(`MC($${fmt(v.pagoMastercard)})`);
    const tarjetaLegacy = (parseFloat(v.pagoTarjeta || 0) + parseFloat(v.pagoDebito || 0) + parseFloat(v.pagoCredito || 0));
    const tarjetaDesglosada = parseFloat(v.pagoAmex || 0) + parseFloat(v.pagoVisa || 0) + parseFloat(v.pagoMastercard || 0);
    if (tarjetaDesglosada === 0 && tarjetaLegacy > 0) metodos.push(`Tarjeta($${fmt(tarjetaLegacy)})`);
    if (v.pagoTransferencia) metodos.push(`Trans($${fmt(v.pagoTransferencia)})`);
    if (v.pagoClip) metodos.push(`CLIP($${fmt(v.pagoClip)})`);
    if (metodos.length === 0) metodos.push(v.metodoPago || 'No especificado');

    return [
      v.folio || i + 1,
      time,
      v.cajero || 'N/A',
      metodos.join(', '),
      `$${fmt(v.total || v.Total || 0)}`
    ];
  });

  autoTable(doc, {
    startY: inicioTabla + 5,
    head: [['Folio', 'Hora', 'Cajero', 'Métodos de Pago', 'Total']],
    body: tableData,
    theme: 'grid',
    headStyles: { fillColor: blueColor },
    styles: { fontSize: 9 },
  });

  const safeDate = new Date().toISOString().split('T')[0];
  doc.save(`Corte_Caja_${areaName}_${safeDate}.pdf`);
};
