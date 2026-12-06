// Ficha PDF de una reservación para mandarla al cliente por WhatsApp.
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { menuDeReservacion } from '../data/menuEvento';
import { horaAmigable, nombreEspacio, dinero } from '../data/plantillas';
import { formatFecha, getDiaSemanaLabel } from '../pages/eventos/calculos';

const ascii = (s) => String(s ?? ''); // jsPDF con la fuente estándar acepta acentos latinos

export const generarFichaPdf = (ev, { total = 0, abonado = 0 } = {}) => {
  const pdf = new jsPDF({ unit: 'mm', format: 'letter' });
  const saldo = Math.max(0, total - abonado);
  pdf.setFillColor(249, 115, 22);
  pdf.rect(0, 0, 216, 26, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text('SKY ZONE SANTA FE', 14, 12);
  pdf.setFontSize(11);
  pdf.setFont('helvetica', 'normal');
  pdf.text('Ficha de tu reservación', 14, 19);
  pdf.setTextColor(30, 30, 30);

  autoTable(pdf, {
    startY: 32,
    theme: 'plain',
    styles: { fontSize: 11, cellPadding: 1.6 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 48 } },
    body: [
      ['Cliente', ascii(ev.cliente)],
      ['Festejado(a)', ascii(ev.festejado || '—')],
      ['Fecha', `${getDiaSemanaLabel(ev.fecha)} ${formatFecha(ev.fecha)}`],
      ['Horario', `${horaAmigable(ev.horaLlegada)} a ${horaAmigable(ev.horaSalida)}`],
      ['Espacio', nombreEspacio(ev.espacio)],
      ['Paquete', ascii(ev.paquete)],
      ['Saltadores', String((parseInt(ev.saltadores, 10) || 0) + (parseInt(ev.saltadoresExtra, 10) || 0))],
      ['Adultos', String(parseInt(ev.adultos, 10) || 0)],
    ],
  });

  const menu = menuDeReservacion(ev);
  autoTable(pdf, {
    startY: pdf.lastAutoTable.finalY + 6,
    head: [['Menú y bebidas']],
    body: (menu.length ? menu : ['Sin alimentos registrados']).map(m => [ascii(m)]),
    headStyles: { fillColor: [14, 116, 144] },
    styles: { fontSize: 10.5 },
  });

  const extras = (ev.extras || []).map(x => [ascii(x.concepto), dinero(x.monto)]);
  if (extras.length) {
    autoTable(pdf, {
      startY: pdf.lastAutoTable.finalY + 6,
      head: [['Extras', 'Importe']],
      body: extras,
      headStyles: { fillColor: [14, 116, 144] },
      styles: { fontSize: 10.5 },
      columnStyles: { 1: { halign: 'right', cellWidth: 40 } },
    });
  }

  autoTable(pdf, {
    startY: pdf.lastAutoTable.finalY + 6,
    theme: 'plain',
    styles: { fontSize: 12, cellPadding: 1.8 },
    columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'right', fontStyle: 'bold' } },
    body: [['Total', dinero(total)], ['Abonado', dinero(abonado)], [saldo > 0 ? 'Saldo pendiente' : 'Estado', saldo > 0 ? dinero(saldo) : 'Liquidado']],
    tableWidth: 90,
    margin: { left: 112 },
  });

  pdf.setFontSize(10);
  pdf.setTextColor(90, 90, 90);
  pdf.text('¡Gracias por celebrar con Sky Zone! Te esperamos.', 14, pdf.lastAutoTable.finalY + 14);
  return pdf;
};

const nombreArchivo = (ev) => `Reservacion_${String(ev.cliente || 'cliente').replace(/[^\p{L}\p{N}]+/gu, '_')}_${ev.fecha || ''}.pdf`;

// Comparte el PDF: en tablet o celular, directo a WhatsApp con el archivo; en computadora lo
// descarga (y luego se adjunta en el chat). Devuelve 'compartido' | 'descargado' | 'cancelado'.
export const compartirFichaPdf = async (ev, montos, texto) => {
  const pdf = generarFichaPdf(ev, montos);
  const archivo = new File([pdf.output('blob')], nombreArchivo(ev), { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], text: texto });
      return 'compartido';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelado';
    }
  }
  pdf.save(archivo.name);
  return 'descargado';
};
