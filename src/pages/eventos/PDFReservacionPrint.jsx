import { createPortal } from 'react-dom';
import {
  formatFecha,
  getDiaSemanaLabel,
  getPrimerAbonoInfo,
  esPastelIncluido,
  calcularPrecioPastel,
  calcularCostoBasePaquete,
  calcularTotalVenta
} from './calculos';

// Componente de Impresión A4 de Reservación (PDF)
const PDFReservacionPrint = ({ event }) => {
  if (!event) return null;

  const totalBase = (event.precioBaseManual !== undefined && event.precioBaseManual !== null && event.precioBaseManual !== '')
    ? (parseFloat(event.precioBaseManual) || 0)
    : calcularCostoBasePaquete(event.paquete, event.saltadores, event.fecha, event.saltadoresExtra, event.precioSaltadorExtra);

  const totalAbonado = event.abonos ? event.abonos.reduce((acc, curr) => acc + (parseFloat(curr.monto) || 0), 0) : 0;
  const totalEvento = calcularTotalVenta(event);
  const saldoRestante = Math.max(0, totalEvento - totalAbonado);
  const diaSemana = getDiaSemanaLabel(event.fecha);

  const formatTimestamp = (ts) => {
    if (!ts) return 'Sin registrar';
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  };

  const getEspacioLabel = (esp) => {
    if (!esp || esp === 'Sin definir') return 'Sin definir';
    if (esp === 'salon 1') return 'Salón 1';
    if (esp === 'salon 2') return 'Salón 2';
    if (esp === 'salon 3') return 'Salón 3';
    return esp;
  };

  const subtotal = totalEvento / 1.16;
  const impuestos = totalEvento - subtotal;

  return createPortal(
    <div id="reservationSheetPrint" style={{
      width: '210mm',
      height: '297mm',
      padding: '15mm',
      boxSizing: 'border-box',
      background: 'white',
      color: 'black',
      fontFamily: 'Arial, sans-serif',
      fontSize: '11px',
      lineHeight: '1.4',
      position: 'relative'
    }}>
      {/* Encabezado */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '15px' }}>
        <div>
          <img src="/img/logo2 en png.png" alt="Sky Zone" style={{ height: '75px', objectFit: 'contain' }} />
          <div style={{ fontSize: '9px', fontWeight: 'bold', letterSpacing: '1px', marginTop: '2px', textAlign: 'center', width: '130px' }}>
            INDOOR TRAMPOLINE PARK
          </div>
        </div>
        <div style={{ textAlign: 'right', fontSize: '9px', lineHeight: '1.2' }}>
          <strong>Skyzone Santa Fe</strong><br />
          Avenida Prolongacion Paseo de la Reforma<br />
          Alvaro Obregon,, Mexico<br />
          P: 5255 5292 4921<br />
          F: 
        </div>
      </div>

      {/* Control Numbers */}
      <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px dashed black', paddingBottom: '4px', marginBottom: '10px', fontSize: '11px' }}>
        <div>
          Nº de reservacion del evento: <strong style={{ fontFamily: 'monospace' }}>{event.id ? event.id.substring(0, 10).toUpperCase() : 'N/A'}</strong>
        </div>
        <div>
          Fecha del evento: <strong>{formatFecha(event.fecha)}</strong>
        </div>
      </div>

      {/* Box 1: Datos del Cliente */}
      <div style={{ border: '1.5px dashed black', padding: '10px', marginBottom: '10px', borderRadius: '2px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px' }}>
          <tbody>
            <tr>
              <td style={{ width: '15%', fontWeight: 'bold', padding: '2px 0' }}>Organización:</td>
              <td style={{ width: '35%', padding: '2px 0' }}>B-Fitness, Skyzone Santa Fe</td>
              <td style={{ width: '15%', fontWeight: 'bold', padding: '2px 0' }}>Teléfono Parque:</td>
              <td style={{ width: '35%', padding: '2px 0' }}>55 5476 5425</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 'bold', padding: '2px 0' }}>A nombre de:</td>
              <td style={{ padding: '2px 0' }}>{event.cliente}</td>
              <td style={{ fontWeight: 'bold', padding: '2px 0' }}>Tipo de evento:</td>
              <td style={{ padding: '2px 0' }}>{event.paquete}</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 'bold', padding: '2px 0' }}>Contacto:</td>
              <td style={{ padding: '2px 0' }}>{event.telefono || 'N/A'}</td>
              <td style={{ fontWeight: 'bold', padding: '2px 0' }}>Programado por:</td>
              <td style={{ padding: '2px 0' }}>{event.vendedor || 'N/A'}</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 'bold', padding: '2px 0' }}>Correo electrónico:</td>
              <td style={{ padding: '2px 0' }}>{event.email || 'N/A'}</td>
              <td style={{ fontWeight: 'bold', padding: '2px 0' }}>Fecha de reservación:</td>
              <td style={{ padding: '2px 0' }}>
                {(() => {
                  const infoAbono = getPrimerAbonoInfo(event);
                  if (infoAbono) {
                    return `${infoAbono.fecha}${infoAbono.esAbono ? ' (1er abono)' : ''}`;
                  }
                  return formatTimestamp(event.timestamp);
                })()}
              </td>
            </tr>
            <tr>
              <td style={{ fontWeight: 'bold', padding: '2px 0' }}>Dirección:</td>
              <td style={{ padding: '2px 0' }}>{event.codigoPostal || 'N/A'}</td>
              <td></td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Box 2: Horario y Asistentes */}
      <div style={{ border: '1.5px dashed black', padding: '8px 10px', marginBottom: '10px', display: 'flex', justifyContent: 'space-between', borderRadius: '2px', textAlign: 'center', fontSize: '10px' }}>
        <div style={{ flex: 1, borderRight: '1.5px dashed black' }}>
          <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Fecha del evento</div>
          <div>{formatFecha(event.fecha)}</div>
        </div>
        <div style={{ flex: 1, borderRight: '1.5px dashed black' }}>
          <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Dia</div>
          <div>{diaSemana || 'N/A'}</div>
        </div>
        <div style={{ flex: 1, borderRight: '1.5px dashed black' }}>
          <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Hora del evento</div>
          <div>{event.horaLlegada || 'S/H'}</div>
        </div>
        <div style={{ flex: 1, borderRight: '1.5px dashed black' }}>
          <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Saltadores</div>
          <div>{event.saltadores || 0} saltadores</div>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Adultos</div>
          <div>{event.adultos || 0}</div>
        </div>
      </div>

      {/* Box 3: Notes & Cronograma */}
      <div style={{ border: '1.5px dashed black', padding: '10px', marginBottom: '10px', borderRadius: '2px', display: 'flex', fontSize: '10px' }}>
        <div style={{ flex: 1.2, borderRight: '1.5px dashed black', paddingRight: '10px' }}>
          <strong style={{ textDecoration: 'underline' }}>Notas:</strong>
          <table style={{ width: '100%', marginTop: '6px', borderCollapse: 'collapse' }}>
            <tbody>
              {event.horaLlegada && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>ENTRADA:</td>
                  <td style={{ padding: '1px 0' }}>{event.horaLlegada}</td>
                </tr>
              )}
              {event.horaAlimentos && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>COMIDA:</td>
                  <td style={{ padding: '1px 0' }}>{event.horaAlimentos}</td>
                </tr>
              )}
              {(() => {
                const parts = [];
                if (event.adultosPaquete1 > 0) {
                  parts.push(`${event.adultosPaquete1} x Paq. 1`);
                }
                if (event.adultosPaquete21 > 0) {
                  parts.push(`${event.adultosPaquete21} x Paq. 2.1 (Hamburguesa)`);
                }
                if (event.adultosPaquete22 > 0) {
                  parts.push(`${event.adultosPaquete22} x Paq. 2.2 (Boneless)`);
                }
                if (event.adultosPaquete3 && event.adultosPaquete3 !== 'Sin definir') {
                  const qty = event.adultosPaquete3Qty || 1;
                  parts.push(`${qty} x Paq. 3 (${event.adultosPaquete3})`);
                }
                return parts.length > 0 ? (
                  <tr>
                    <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>COMIDA ADULTOS:</td>
                    <td style={{ padding: '1px 0' }}>{parts.join(', ')}</td>
                  </tr>
                ) : null;
              })()}
              {(() => {
                const alimArr = Array.isArray(event.alimentos) ? event.alimentos : (event.alimentos && event.alimentos !== 'Sin definir' ? [event.alimentos] : []);
                return alimArr.length > 0 ? (
                  <tr>
                    <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>ALIMENTOS:</td>
                    <td style={{ padding: '1px 0' }}>{alimArr.join(', ')}</td>
                  </tr>
                ) : null;
              })()}
              {(() => {
                const arr = Array.isArray(event.pizza) ? event.pizza : (event.pizza && event.pizza !== 'Sin definir' ? [event.pizza] : []);
                return arr.length > 0 ? (
                  <tr>
                    <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>PIZZA:</td>
                    <td style={{ padding: '1px 0' }}>{arr.join(', ')}</td>
                  </tr>
                ) : null;
              })()}
              {(() => {
                const arr = Array.isArray(event.agua) ? event.agua : (event.agua && event.agua !== 'Sin definir' ? [event.agua] : []);
                return arr.length > 0 ? (
                  <tr>
                    <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>AGUA:</td>
                    <td style={{ padding: '1px 0' }}>{arr.join(', ')}</td>
                  </tr>
                ) : null;
              })()}
              {event.horaPinata && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>PIÑATA:</td>
                  <td style={{ padding: '1px 0' }}>{event.horaPinata}</td>
                </tr>
              )}
              {event.pastel && event.pastel !== 'Sin definir' && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>PASTEL:</td>
                  <td style={{ padding: '1px 0' }}>{event.pastel}{event.tamañoPastel ? ` (${event.tamañoPastel})` : ''}</td>
                </tr>
              )}
              {event.horaPastel && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>HORA PASTEL:</td>
                  <td style={{ padding: '1px 0' }}>{event.horaPastel}</td>
                </tr>
              )}
              {event.horaGlow && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>HORA GLOW:</td>
                  <td style={{ padding: '1px 0' }}>{event.horaGlow}</td>
                </tr>
              )}
              {event.cronogramaExtra && event.cronogramaExtra.map((item, idx) => (
                item.concepto && item.hora && (
                  <tr key={idx}>
                    <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>{item.concepto.toUpperCase()}:</td>
                    <td style={{ padding: '1px 0' }}>{item.hora}</td>
                  </tr>
                )
              ))}
              {event.horaSalida && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>SALIDA:</td>
                  <td style={{ padding: '1px 0' }}>{event.horaSalida}</td>
                </tr>
              )}
              {event.decoracionTipo && event.decoracionTipo !== 'No incluye' && (
                <tr>
                  <td style={{ width: '40%', fontWeight: 'bold', padding: '1px 0' }}>DECORACION:</td>
                  <td style={{ padding: '1px 0' }}>
                    {event.decoracionTipo === 'Personalizada' 
                      ? `${event.decoracionConcepto || 'Personalizada'} ($${(parseFloat(event.decoracionMonto) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })})`
                      : (event.decoracionTipo === 'Neon' ? 'Neon' : '')}
                  </td>
                </tr>
              )}
              {event.notasExtra && event.notasExtra.map((nota, idx) => (
                <tr key={idx}>
                  <td colSpan={2} style={{ padding: '1px 0' }}>{nota}</td>
                </tr>
              ))}

            </tbody>
          </table>
        </div>
        <div style={{ flex: 0.8, paddingLeft: '15px', display: 'flex', flexDirection: 'column', gap: '8px', justifyContent: 'flex-start' }}>
          <div>
            <strong>CUMPLEAÑERO:</strong> {event.festejado || 'N/A'}
          </div>
          <div>
            <strong>SALON:</strong> {getEspacioLabel(event.espacio)}
          </div>
        </div>
      </div>

      {/* Box 4: Articulos Comprados */}
      <div style={{ display: 'flex', justifycontent: 'flex-end', marginBottom: '15px' }}>
        <div style={{ marginLeft: 'auto', border: '1.5px dashed black', padding: '10px', width: '50%', borderRadius: '2px' }}>
          <div style={{ fontWeight: 'bold', textAlign: 'center', borderBottom: '1px dashed black', paddingBottom: '4px', marginBottom: '6px', fontSize: '10px' }}>
            Articulos Comprados
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9px' }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px dashed black' }}>
                <th style={{ padding: '2px 0' }}>Cantidad</th>
                <th style={{ padding: '2px 0' }}>Descripcion</th>
                <th style={{ padding: '2px 0', textAlign: 'right' }}>Monto</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ padding: '3px 0' }}>{event.saltadores || 0}</td>
                <td style={{ padding: '3px 0' }}>Paquete {event.paquete}</td>
                <td style={{ padding: '3px 0', textAlign: 'right' }}>
                  ${totalBase.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </td>
              </tr>
              {event.adultosPaquete1 > 0 && (
                <tr>
                  <td style={{ padding: '3px 0' }}>{event.adultosPaquete1}</td>
                  <td style={{ padding: '3px 0' }}>Paquete 1 Comida Adultos (2 Rebanadas Pizza, Agua, Pastel)</td>
                  <td style={{ padding: '3px 0', textAlign: 'right' }}>
                    ${(event.adultosPaquete1 * 180).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              {event.adultosPaquete21 > 0 && (
                <tr>
                  <td style={{ padding: '3px 0' }}>{event.adultosPaquete21}</td>
                  <td style={{ padding: '3px 0' }}>Paquete 2.1 Comida Adultos (Hamburguesa, Agua, Pastel)</td>
                  <td style={{ padding: '3px 0', textAlign: 'right' }}>
                    ${(event.adultosPaquete21 * 220).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              {event.adultosPaquete22 > 0 && (
                <tr>
                  <td style={{ padding: '3px 0' }}>{event.adultosPaquete22}</td>
                  <td style={{ padding: '3px 0' }}>Paquete 2.2 Comida Adultos (Boneless, Agua, Pastel)</td>
                  <td style={{ padding: '3px 0', textAlign: 'right' }}>
                    ${(event.adultosPaquete22 * 220).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              {event.adultosPaquete3 && event.adultosPaquete3 !== 'Sin definir' && (
                <tr>
                  <td style={{ padding: '3px 0' }}>{event.adultosPaquete3Qty || 1}</td>
                  <td style={{ padding: '3px 0' }}>Paquete 3 Adultos ({event.adultosPaquete3 === '100 Tacos' ? '100 Tacos de Canasta + 4 Refrescos 2L' : event.adultosPaquete3 === '200 Tacos' ? '200 Tacos de Canasta + 6 Refrescos 2L' : '300 Tacos de Canasta + 6 Refrescos 2L'})</td>
                  <td style={{ padding: '3px 0', textAlign: 'right' }}>
                    ${((event.adultosPaquete3Qty || 1) * (event.adultosPaquete3 === '100 Tacos' ? 1950 : event.adultosPaquete3 === '200 Tacos' ? 2650 : 3350)).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              {event.decoracionTipo === 'Personalizada' && parseFloat(event.decoracionMonto) > 0 && (
                <tr>
                  <td style={{ padding: '3px 0' }}>1</td>
                  <td style={{ padding: '3px 0' }}>Decoración: {event.decoracionConcepto || 'Personalizada'}</td>
                  <td style={{ padding: '3px 0', textAlign: 'right' }}>
                    ${(parseFloat(event.decoracionMonto) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              {event.pastel && event.pastel !== 'Sin definir' && (() => {
                const paqueteDb = (window.PRODUCTOS_GLOBALES || []).find(p => p.nombre === event.paquete);
                const precioPastel = calcularPrecioPastel(event.pastel, event.tamañoPastel, event.paquete, paqueteDb);
                const esGratis = esPastelIncluido(event.paquete, paqueteDb);

                return (
                  <tr>
                    <td style={{ padding: '3px 0' }}>1</td>
                    <td style={{ padding: '3px 0' }}>Pastel: {event.pastel} ({event.tamañoPastel || 'Sin tamaño'}) {esGratis ? '(Incluido)' : ''}</td>
                    <td style={{ padding: '3px 0', textAlign: 'right' }}>
                      {esGratis ? '$0.00' : `$${precioPastel.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`}
                    </td>
                  </tr>
                );
              })()}
              {event.extras && event.extras.map((ext, idx) => (
                <tr key={idx}>
                  <td style={{ padding: '3px 0' }}>1</td>
                  <td style={{ padding: '3px 0' }}>Extra: {ext.concepto}</td>
                  <td style={{ padding: '3px 0', textAlign: 'right' }}>
                    ${parseFloat(ext.monto).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Box 5: Depositos y Pagos / Total Evento */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '30px' }}>
        {/* Depositos y pagos */}
        <div style={{ border: '1.5px dashed black', padding: '10px', width: '48%', borderRadius: '2px' }}>
          <div style={{ fontWeight: 'bold', textAlign: 'center', borderBottom: '1px dashed black', paddingBottom: '4px', marginBottom: '6px', fontSize: '10px' }}>
            Depositos y pagos
          </div>
          {event.abonos && event.abonos.length > 0 ? (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9px' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px dashed black' }}>
                  <th style={{ padding: '2px 0' }}>Recibo Nº</th>
                  <th style={{ padding: '2px 0' }}>Fecha del pago</th>
                  <th style={{ padding: '2px 0', textAlign: 'right' }}>Monto</th>
                </tr>
              </thead>
              <tbody>
                {event.abonos.map((ab, idx) => (
                  <tr key={idx}>
                    <td style={{ padding: '3px 0', fontFamily: 'monospace' }}>{ab.folio || `R-${idx}`}</td>
                    <td style={{ padding: '3px 0' }}>{ab.fecha}</td>
                    <td style={{ padding: '3px 0', textAlign: 'right', fontWeight: 'bold' }}>
                      ${parseFloat(ab.monto).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div style={{ fontSize: '9px', fontStyle: 'italic', textAlign: 'center', padding: '10px 0', color: '#666' }}>
              No se han registrado pagos
            </div>
          )}
        </div>

        {/* Total del evento */}
        <div style={{ border: '1.5px dashed black', padding: '10px', width: '48%', borderRadius: '2px', fontSize: '10px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              <tr>
                <td style={{ padding: '2px 0', color: '#333' }}>Subtotal:</td>
                <td style={{ padding: '2px 0', textAlign: 'right', fontWeight: 'bold' }}>
                  ${subtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </td>
              </tr>
              <tr>
                <td style={{ padding: '2px 0', color: '#333', borderBottom: '1px dashed black' }}>Impuestos:</td>
                <td style={{ padding: '2px 0', textAlign: 'right', fontWeight: 'bold', borderBottom: '1px dashed black' }}>
                  ${impuestos.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </td>
              </tr>
              <tr>
                <td style={{ padding: '4px 0', fontWeight: 'bold' }}>Total del evento:</td>
                <td style={{ padding: '4px 0', textAlign: 'right', fontWeight: 'bold' }}>
                  ${totalEvento.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </td>
              </tr>
              <tr>
                <td style={{ padding: '4px 0', color: '#333' }}>Pagos:</td>
                <td style={{ padding: '4px 0', textAlign: 'right', fontWeight: 'bold' }}>
                  ${totalAbonado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer and conformity signature */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 'auto', fontSize: '10px' }}>
        <div style={{ width: '45%', borderTop: '1px dotted black', paddingTop: '6px', textAlign: 'center', fontSize: '9px' }}>
          Firma del cliente / Conformidad
        </div>
        <div style={{ border: '1.5px dashed black', padding: '8px 15px', width: '45%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderRadius: '2px', color: '#ef4444' }}>
          <strong style={{ fontSize: '11px' }}>Total a pagar</strong>
          <strong style={{ fontSize: '12px' }}>
            ${saldoRestante.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
          </strong>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default PDFReservacionPrint;
