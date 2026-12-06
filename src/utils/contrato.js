// Contrato PROFECO de una reservación: número consecutivo (C-0001…) que se asigna la primera
// vez y no cambia, y la ventana para imprimirlo o guardarlo como PDF.
import { doc, runTransaction } from 'firebase/firestore';
import { db } from '../config/firebase';
import { calcularDesglose } from '../pages/eventos/calculos';
import { datosContrato } from '../data/contrato';
import { htmlContrato } from './contratoHtml';

export const asignarNumeroContrato = async (reservacion) => {
  if (reservacion.numeroContrato) return reservacion.numeroContrato;
  return runTransaction(db, async (tx) => {
    const refRes = doc(db, 'reservaciones', reservacion.id);
    const actual = await tx.get(refRes);
    if (actual.exists() && actual.data().numeroContrato) return actual.data().numeroContrato;
    const refCont = doc(db, 'contadores', 'contrato_eventos');
    const cont = await tx.get(refCont);
    const numero = (cont.exists() ? (parseInt(cont.data().ultimo, 10) || 0) : 0) + 1;
    tx.set(refCont, { ultimo: numero, actualizado: Date.now() });
    tx.update(refRes, { numeroContrato: numero });
    return numero;
  });
};

// Abre la ventana del contrato. La ventana se abre antes de esperar a la base para que el
// navegador no la bloquee.
export const abrirContrato = async (reservacion, catalogoEventos, preciosEventos) => {
  const ventana = window.open('', '_blank');
  if (!ventana) throw new Error('ventana-bloqueada');
  ventana.document.write('<p style="font-family:Arial;padding:30px">Preparando el contrato...</p>');
  try {
    const numero = await asignarNumeroContrato(reservacion);
    const desglose = calcularDesglose(reservacion, catalogoEventos, preciosEventos);
    const abonado = (reservacion.abonos || []).reduce((s, a) => s + (parseFloat(a.monto) || 0), 0);
    const logo = new URL('img/contrato-logo.png', window.location.href.split('#')[0]).href;
    const html = htmlContrato(datosContrato(reservacion, desglose, abonado, numero), logo);
    ventana.document.open();
    ventana.document.write(html);
    ventana.document.close();
  } catch (err) {
    ventana.document.body.innerHTML = '<p style="font-family:Arial;padding:30px;color:#b91c1c">No se pudo preparar el contrato. Revisa la conexión e intenta de nuevo.</p>';
    throw err;
  }
};
