// Contrato PROFECO de eventos sociales (registro 6431-2024) en HTML para imprimir o guardar
// como PDF. El texto es el del contrato registrado; solo se llenan los espacios. Quedan en
// blanco, para llenarse en persona: persona moral / física, domicilio del consumidor,
// casillas de publicidad y firmas.
import { escaparHtml as e } from '../pages/eventos/calculos';

const B = (n = 14) => `<span class="blanco">${'_'.repeat(n)}</span>`;
const V = (valor, n = 10) => (valor === '' || valor === null || valor === undefined ? B(n) : `<span class="dato">${e(String(valor))}</span>`);
const $ = (n) => `$${(Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const htmlContrato = (d, logo) => `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Contrato ${e(d.numero)} · ${e(d.consumidor)}</title>
<style>
  @page { size: Letter; margin: 18mm 18mm 18mm 18mm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10.5pt; line-height: 1.42; color: #111; margin: 0; }
  .barra { position: sticky; top: 0; background: #0e2a3a; color: #fff; padding: 10px 16px; display: flex; gap: 12px; align-items: center; font-family: Arial; }
  .barra button { font-size: 15px; padding: 9px 16px; border: 0; border-radius: 8px; cursor: pointer; font-weight: bold; }
  .hoja { max-width: 180mm; margin: 0 auto; padding: 8mm 0; }
  .logo { display: block; width: 240px; height: 64px; object-fit: cover; margin: 0 auto 6px auto; }
  h1 { text-align: center; font-size: 11pt; margin: 6px 0 10px 0; }
  h2 { text-align: center; font-size: 10.5pt; letter-spacing: 3px; margin: 14px 0 8px 0; }
  p { text-align: justify; margin: 0 0 7px 0; }
  .dato { font-weight: bold; text-decoration: underline; }
  .blanco { letter-spacing: -0.5px; }
  .firmas { display: flex; justify-content: space-around; margin: 34px 0 10px 0; text-align: center; }
  .firmas div { width: 42%; }
  .linea { border-top: 1px solid #111; padding-top: 4px; font-weight: bold; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0; }
  td, th { border: 1px solid #333; padding: 5px 7px; vertical-align: top; font-size: 10pt; }
  th { background: #eee; }
  .der { text-align: right; white-space: nowrap; }
  .salto { page-break-before: always; }
  .pie { font-size: 9pt; margin-top: 10px; }
  @media print { .barra { display: none; } .hoja { padding: 0; } }
</style></head>
<body>
<div class="barra">
  <button onclick="window.print()" style="background:#22c55e;color:#fff">🖨️ Imprimir / Guardar como PDF</button>
  <span>En la ventana de impresión elige la impresora, o "Guardar como PDF" para descargarlo.</span>
</div>
<div class="hoja">
${logo ? `<img class="logo" src="${logo}" alt="Sky Zone">` : ''}
<p style="text-align:right"><strong>CONTRATO No. ${V(d.numero, 6)}</strong></p>
<h1>CONTRATO DE PRESTACIÓN DE SERVICIOS DE EVENTOS SOCIALES, QUE CELEBRAN POR UNA PARTE LA SOCIEDAD DENOMINADA B-FITNESS, S.A. DE C.V. REPRESENTADA POR EMMANUEL ROBERTO OSORIO SÁNCHEZ A QUIEN EN LO SUCESIVO SE LE DENOMINARÁ “EL PRESTADOR DEL SERVICIO”, Y POR LA OTRA ${V(d.consumidor, 23)} A QUIEN EN LO SUCESIVO SE LE DENOMINARÁ “EL CONSUMIDOR”, A QUIENES DE MANERA CONJUNTA SE LES DENOMINARÁ COMO “LAS PARTES”. AL TENOR DE LAS SIGUIENTES DECLARACIONES Y CLÁUSULAS:</h1>

<h2>D E C L A R A C I O N E S</h2>
<p><strong>I.- Declara “EL PRESTADOR DEL SERVICIO”, por conducto de su apoderado legal:</strong></p>
<p>Ser una persona moral legalmente constituida conforme a las leyes mexicanas, lo que se acredita con el testimonio de la escritura pública número 139,906 de fecha 21 de septiembre de 2015 otorgada ante la fe del Notario 68 del Distrito Federal hoy Ciudad de México, Lic. Ricardo Gutiérrez Pérez, e inscrita en el Registro Público de Comercio de la Ciudad de México bajo el número 545472-1 de fecha 29 de octubre de 2015, y que la persona que firma el presente contrato está facultada para representarla por ser su apoderado tal como consta en la escritura antes descrita, y por lo mismo desde ahora reconoce que mediante esa representación queda obligada en términos del presente contrato y que las facultades de quien firma no le han sido revocadas, modificadas o limitadas a la fecha de firma de este Contrato.</p>
<p>Dentro de las actividades que constituyen su objeto social, se encuentra prevista la de proporcionar toda clase de servicios comerciales, dentro de los que se encuentran los de eventos sociales; asimismo manifiesta contar con los recursos humanos, materiales y financieros adecuados y experiencia suficiente para obligarse a lo estipulado en el presente Contrato.</p>
<p>Se encuentra inscrita en el Registro Federal de Contribuyentes con la clave BFI150921DG9 y señala como su domicilio convencional para todos los efectos legales del presente contrato el ubicado en calle Curie número 11, colonia Anzures, Alcaldía Miguel Hidalgo, C.P. 11590, Ciudad de México.</p>
<p>Cuenta con la infraestructura, los elementos propios, los recursos técnicos y humanos suficientes para cumplir con sus obligaciones conforme a lo establecido en el presente Contrato.</p>
<p>Cumple con las licencias, permisos, avisos, certificados y autorizaciones previstas en las disposiciones legales y normas vigentes que corresponden.</p>
<p>Para la atención de dudas, aclaraciones y reclamaciones, señala el teléfono: 55 4918 2685 y los correos electrónicos: fernanda.rebollo@skyzone.com, betzi.castillo@skyzone.com o betzi.castillo@intheair.com.mx con un horario de atención de lunes a viernes, de 13:00 horas a 20:00 horas.</p>
<p>g. Indicó a “El consumidor” el costo del servicio de evento social (en adelante denominado como el Servicio), así como las restricciones estipuladas en el presente Contrato.</p>
<p><strong>II.- DECLARA “EL CONSUMIDOR”:</strong></p>
<p>a. En caso de Persona Moral: Ser una persona moral legalmente constituida conforme a las leyes mexicanas, lo que se acredita con el testimonio de la escritura pública número ${B(9)}, de fecha ${B(8)}, otorgada ante la fe del (la) Lic. ${B(29)} notario público número ${B(7)}, en ${B(12)}, e inscrita en el Registro Público de Comercio de ${B(9)} bajo el número ${B(7)} de fecha ${B(9)}, y que el ${B(19)} en su carácter de representante legal, en este acto interviene con las facultades que se le confieren en el testimonio de la escritura pública número ${B(10)}, de fecha ${B(9)}, otorgada ante la fe del (la) Lic.${B(13)}, notario público número ${B(7)} de ${B(12)}, misma que se encuentra inscrita en el Registro Público de Comercio, bajo el número ${B(6)}, y que dichas facultades no le han sido revocadas, modificadas o limitadas a la fecha de firma de este Contrato.</p>
<p>En caso de Persona Física: Es una persona física de nacionalidad ${B(8)} y con suficiente capacidad para obligarse en los términos del presente Contrato.</p>
<p>Su domicilio se encuentra ubicado en la calle ${B(11)}, número ${B(5)}, Colonia ${B(7)}, Alcaldía o Municipio ${B(16)}, Código Postal ${B(8)}, en ${B(14)}, ${B(11)}, el cual señala como domicilio convencional para todos los efectos legales del presente Contrato.</p>
<p>Recibió de “El prestador del servicio”” toda la información relativa al Servicio objeto del presente Contrato.</p>
<p>En virtud de las Declaraciones anteriores, “Las partes” convienen en obligarse conforme a las siguientes:</p>

<h2>C L Á U S U L A S</h2>
<p><strong>PRIMERA. CONSENTIMIENTO.-</strong> “Las Partes” manifiestan su voluntad para celebrar el presente Contrato de prestación de Servicios de eventos sociales; por lo que “El prestador del servicio” se obliga a prestar el Servicio a “El consumidor”; y éste, en consecuencia, se obliga a pagar como contraprestación un precio cierto y determinado.</p>
<p><strong>SEGUNDA. OBJETO DEL CONTRATO.-</strong> El objeto del presente Contrato es la prestación de Servicios de eventos sociales, el cual contempla la organización de un evento social para el número de ${V(d.personas, 2)} personas, el cual se llevará a cabo el día ${V(d.dia, 2)} del mes de ${V(d.mes, 8)} del año ${V(d.anio, 4)}, con una duración de ${V(d.horas, 1)} horas, iniciando el evento a las ${V(d.inicio, 4)} horas y terminará a las ${V(d.termino, 5)} horas, en el salón SkyZone Santa Fe ubicado en Prol. P.º de la Reforma 400, Santa Fe, Zedec Sta Fé, Álvaro Obregón, 01210 Ciudad de México, CDMX. La prestación de Servicios incluye lo estipulado en el Anexo del presente Contrato, por lo que “El prestador del servicio” no podrá incluir o hacer el cobro por algún otro concepto que no sea materia del presente Contrato, por lo que cualquier otro costo no previsto en el presente Contrato, deberá ser autorizado de manera escrita por “El consumidor”.</p>
<p><strong>TERCERA. PAGO DEL SERVICIO.-</strong> “El consumidor” deberá pagar a “El prestador del servicio” como contraprestación del “Servicio de eventos sociales”, el estipulado en el Anexo que forma parte del presente Contrato, no importando si el número de asistentes al evento es inferior al previamente establecido. Dicho precio será pagado en el establecimiento de “El prestador del servicio” señalado en el presente Contrato, o en su caso, en la forma de pago que “Las Partes” acuerden, en Moneda Nacional sin menoscabo de poderlo hacer en moneda extranjera al tipo de cambio publicado en el Diario Oficial de la Federación al día en que el pago se efectúe.</p>
<p>“El Consumidor” podrá realizar el pago de la siguiente manera:</p>
<p>a) La cantidad de ${V(d.anticipo.cifra)} (${V(d.anticipo.letra)}) a la firma del presente Contrato por concepto de anticipo que corresponde al ${V(d.porcentajeAnticipo, 5)}% del precio total de Servicio.</p>
<p>b) La cantidad restante de ${V(d.resta.cifra)} (${V(d.resta.letra)}) que corresponde al ${V(d.porcentajeResta, 4)}% del precio total del Servicio, la cual se cubrirá a más tardar al inicio del día de la celebración del evento.</p>
<p>Por el pago del anticipo, “El prestador del servicio” deberá expedir el comprobante respectivo, el que contendrá por lo menos la siguiente información: nombre, razón social o denominación social, fecha e importe del anticipo, nombre y firma de la persona debidamente autorizada que recibe el anticipo y el sello o membrete del establecimiento, el nombre de “El consumidor”, la fecha, hora y tipo de evento.</p>
<p>Además del comprobante anterior, “El prestador del servicio” deberá entregar a “El consumidor” la factura o comprobante que ampare el pago de los Servicios contratados, en la que se hará constar detalladamente el nombre y precio de cada uno de los servicios proporcionados, esto con la finalidad de que “El consumidor” pueda verificarlos en detalle, documento que deberá cumplir con los requisitos que señalen las leyes mexicanas vigentes en materia fiscal.</p>
<p>La adquisición o contratación de cualquier otro bien, producto o servicio que no se encuentre contemplado en el presente Contrato, se deberá liquidar de manera adicional por “El consumidor”.</p>
<p><strong>CUARTA. APLICACIÓN DE DESCUENTOS O PROMOCIONES.-</strong> En caso de que “El prestador del servicio” ofrezca algún descuento y/o promoción en la contratación de Servicios de eventos sociales, este será exclusivo para el número de personas contempladas en la cláusula segunda del presente contrato, por lo que la asistencia de personas adicionales generará un costo adicional que deberá ser cubierto de manera adicional por “El consumidor” sin que se aplique dicho descuento y/o promoción.</p>
<p>Asimismo, cualquier descuento o promoción que se ofrezca por parte de “El prestador del servicio” en el precio de contratación del paquete o servicio, será exclusivo para éste, por lo que el citado descuento no aplicara para otros paquetes o servicios adicionales, tales como el consumo en cafetería.</p>
<p><strong>QUINTA.- PROLONGACIÓN DEL EVENTO.-</strong> “El consumidor” podrá solicitar a “EL prestador del servicio” prolongar la duración del evento, independientemente de que se trate de tiempo de salto o de uso del salón de eventos, así como aumentar el número de asistentes al evento, pero dicha solicitud estará sujeta a la disponibilidad que exista en el establecimiento, así como a la capacidad de aforo del mismo.</p>
<p><strong>SEXTA. COBRO POR EXCESO DE INVITADOS O PROLONGACIÓN DEL EVENTO.-</strong> “El prestador del servicio” podrá cobrar a “El consumidor” al final del evento social, la cantidad que corresponda indicada en el Anexo de este Contrato, en caso de que el evento prolongue su duración y/o el número de invitados exceda al estipulado.</p>
<p><strong>SÉPTIMA. PROCEDIMIENTO DE CONTROL DEL SERVICIO.-</strong> A efecto de tener seguridad en cuanto al número de asistentes al evento social, “El prestador del servicio” establece como procedimiento de control y verificación, el siguiente:</p>
<p>a) “Las partes” designarán, cada uno, a una persona a efecto de que sólo ingresen al lugar personas autorizadas por “El consumidor” para lo cual, podrán pactar el uso de un boleto o contraseña.</p>
<p>b) “El consumidor” tendrá derecho a ingresar como máximo tres personas adicionales a las contempladas con anterioridad, sin que las condiciones de los servicios contratados cambien. No obstante, a partir de la cuarta persona adicional “El consumidor” tendrá la obligación de cubrir el costo adicional al precio estipulado por cada invitado extra, de conformidad con el costo establecido en el Anexo Presupuesto.</p>
<p>En caso de que ingresen más de tres personas extras a las contempladas en el presente Contrato, el ingreso y los servicios de estas personas quedará sujeto a disponibilidad.</p>
<p>c) “El consumidor” se responsabiliza del excedente de personas que con su autorización expresa hayan ingresado al evento. “El prestador del servicio” se obliga a contar con un margen de cuando menos un 10% (diez por ciento) sobre el total del Servicio contratado para estar en posibilidades de atender la sobre demanda de asistentes al evento autorizados por “El consumidor”.</p>
<p><strong>OCTAVA. ACCESO DE ASISTENTES O INVITADOS A LAS INSTALACIONES.-</strong> A efecto de tener seguridad y control en cuanto al uso de las instalaciones donde se llevará a cabo el evento social objeto del presente Contrato, “El prestador del servicio” establece lo siguiente:</p>
<p>Todas las personas menores de edad que hayan ingresado al evento con autorización de “El consumidor”, deberán entregar al personal de “El prestador del servicio” un deslinde de responsabilidad firmado por el padre, tutor o adulto responsable de cada invitado.</p>
<p>El personal de “El prestador del servicio” tendrá facultades para separar a las personas que ingresen a las instalaciones por tamaños y edades, ello con el fin de proteger la seguridad de las mismas.</p>
<p>El personal de “El prestador del servicio” tendrá facultades para restringir el acceso a personas que no se encuentren en condiciones para hacer uso de las instalaciones, aún cuando “El consumidor” autorice el acceso de ellas.</p>
<p>Los asistentes deberán seguir las indicaciones del personal de “El prestador de servicio”, durante la celebración del evento, de lo contrario, podrán perder su derecho de usar las instalaciones.</p>
<p><strong>NOVENA. MODIFICACIÓN DEL SERVICIO.-</strong> Antes de los 3 (tres) días hábiles previos a la realización del evento, sin contar el día de celebración del mismo, “El consumidor” podrá solicitar a “El prestador del servicio” cambios o modificaciones respecto a los bienes, productos o servicios contemplados en el presente Contrato, en cuyo caso “El prestador del servicio” se obliga a realizar los ajustes correspondientes.</p>
<p>Fuera del tiempo establecido en la cláusula anterior, “El consumidor” no podrá realizar ningún tipo de cambios o modificaciones en los bienes, productos o servicios, por lo que deberá atenerse a los contemplados en el presente contrato.</p>
<p>En caso de que los cambios o modificaciones solicitadas por “El consumidor” impliquen incrementos en los precios estipulados en el Anexo que forma parte del presente Contrato, “El consumidor” se obliga a cubrir la diferencia a más tardar al inicio del día de la celebración del evento.</p>
<p>En caso de que los cambios o modificaciones solicitadas por “El consumidor” impliquen disminución en los precios estipulados en el Anexo que forma parte del presente Contrato, y en consecuencia exista un excedente en las cantidades que haya pagado hasta ese momento a “El prestador del servicio”, éste se obliga a reintegrar la diferencia a “El consumidor” en un lapso no mayor a 5 (cinco) días hábiles posteriores a la fecha de la solicitud de modificación.</p>
<p><strong>DÉCIMA.- CANCELACIÓN DEL SERVICIO.-</strong> Antes de los 5 (cinco) días hábiles previos a la realización del evento, sin contar el día de celebración del mismo, “El consumidor” podrá cancelar, sin penalización ni cobro alguno, en cuyo caso, “El prestador del servicio” se obliga a reintegrar todas las cantidades que “El consumidor” le haya entregado en un lapso no mayor a 5 (cinco) días hábiles posteriores a la fecha de la solicitud de cancelación.</p>
<p>Fuera del tiempo señalado en el párrafo anterior, “El consumidor” deberá sujetarse a lo siguiente:</p>
<p>Si el evento es cancelado por “El consumidor” antes de los 3 (tres) días previos a la fecha de celebración del evento objeto del presente contrato, se aplicará una penalización del 50% (cincuenta por ciento) sobre el anticipo.</p>
<p>Si el evento es cancelado por “El consumidor” dentro de los 3 (tres) días previos a la fecha de celebración del evento objeto del presente Contrato, el anticipo pagado por “El consumidor” no será reembolsable.</p>
<p>En caso de que la cancelación haya sido solicitada por “El consumidor” en los términos estipulados en esta Cláusula, “El prestador del servicio” deberá de reintegrar a “El consumidor” la cantidad restante que resulte después de haber hecho el cobro de la pena correspondiente. La cancelación deberá hacerse de manera escrita en el domicilio de “El prestador del servicio”, o bien, por correo electrónico a alguno de los señalados en este contrato, tomando como fecha de cancelación la de la confirmación de “El prestador del servicio” de la recepción del correo electrónico con la solicitud de cancelación.</p>
<p><strong>DÉCIMA PRIMERA. DESIGNACIÓN DE PERSONAL.-</strong> “El consumidor” se obliga a designar a una persona de su confianza, quien durante el evento será quien trate los asuntos relacionados con la prestación del servicio, asimismo se obliga a abstenerse de dar instrucciones al personal de “El prestador del servicio” que no tenga relación con el objeto del presente y a procurar que sus invitados observen la misma conducta. Por su parte “El prestador del servicio” se obliga a designar, de entre su personal, a una persona que será quien durante la celebración del evento trate con el representante de “El consumidor” o con el mismo, los asuntos relacionados con la prestación del servicio, y se obliga a que su personal atienda con esmero y cortesía a los asistentes al evento.</p>
<p><strong>DÉCIMA SEGUNDA. REGLAMENTO DE “EL PRESTADOR DEL SERVICIO”.-</strong> “El consumidor” se obliga a cumplir con las disposiciones reglamentarias que rijan el establecimiento donde se desarrollará el evento y a procurar que los asistentes al evento observen la misma conducta. Para tal efecto “El prestador del servicio” entregará a la firma del presente Contrato a “El consumidor” una copia del reglamento respectivo en donde se fijen las disposiciones reglamentarias.</p>
<p><strong>DÉCIMA TERCERA. OBLIGACIONES DE LAS PARTES.-</strong></p>
<p>“EL PRESTADOR DEL SERVICIO”.- En caso de que “El prestador del servicio” incurra en incumplimiento del presente Contrato por causas imputables a él, se obliga a elección de “El consumidor”:</p>
<p>A contratar por su cuenta a otra empresa que esté en posibilidades de realizar la prestación del servicio en las condiciones estipuladas por “El consumidor”. El costo adicional que en su caso se genere será absorbido por “El prestador del servicio”, o bien</p>
<p>A reintegrar las cantidades que se le hubieren entregado y a pagar la pena convencional del 15% (quince por ciento) del precio total del servicio estipulado en el presente Contrato por deficiencias en la prestación del Servicio.</p>
<p>“EL CONSUMIDOR”</p>
<p>a) Cumplir con lo establecido en el presente Contrato.<br>b) Hacer los pagos conforme a lo pactado en el presente Contrato.<br>c) No rebasar el número de invitados señalado en el presente Contrato.</p>
<p><strong>DÉCIMA CUARTA. SUBCONTRATACIÓN.-</strong> “El prestador del servicio” es responsable ante “El consumidor” por el incumplimiento de los Servicios contratados, aun cuando subcontrate con terceros dicha prestación.</p>
<p><strong>DÉCIMA QUINTA . GUARDARROPA.-</strong> El “Servicio de eventos sociales” objeto del presente Contrato, no incluye el resguardo de prendas de vestir, por lo que “El consumidor” y sus invitados serán los únicos responsables de las prendas de vestir y objetos personales que introduzcan al evento.</p>
<p><strong>DÉCIMA SEXTA. GASTOS DE REPARACIÓN.-</strong> Si los bienes destinados a la prestación del servicio sufren un menoscabo por culpa o negligencia debidamente comprobada de “El consumidor” o de sus invitados, éste se obliga a cubrir los gastos de reparación de los mismos, o en su caso, indemnizar a “El prestador del servicio” hasta con un 50% (cincuenta por ciento) del valor de los bienes dañados.</p>
<p><strong>DÉCIMA SÉPTIMA. OTROS SERVICIOS ESPECÍFICOS.-</strong> Las partes podrán acordar que “El consumidor”, contrate libremente servicios específicos relacionados con el evento social con otros prestadores de servicios por así convenir a sus intereses, en caso de actualizarse dicho supuesto “El consumidor” exime de toda responsabilidad a “El prestador del servicio” en lo que respecta a dichos servicios en específico, por lo que “El consumidor” deberá de tener el consentimiento por escrito de “El prestador del servicio”.</p>
<p><strong>DÉCIMA OCTAVA.-AVISO DE PRIVACIDAD:</strong> Previo a la firma del presente Contrato y en cumplimiento a lo dispuesto en la Ley Federal de Protección de Datos Personales en Posesión de los Particulares, “El prestador del servicio” hizo del conocimiento a “El consumidor” del aviso de privacidad, así como del procedimiento para ejercer los derechos de acceso, rectificación, cancelación y oposición al tratamiento de sus datos personales en adelante, derechos ARCO.</p>
<p><strong>DÉCIMA NOVENA. CASO FORTUITO Y FUERZA MAYOR.-</strong> En caso de que “El prestador del servicio” se encuentre imposibilitado para prestar el servicio por caso fortuito o fuerza mayor, como incendio, temblor u otros acontecimientos de la naturaleza o hechos del hombre ajenos a la voluntad de “El prestador del servicio”, no se incurrirá en incumplimiento, únicamente “El prestador del servicio” reintegrará a “El consumidor”, el anticipo que le hubiera entregado.</p>
<p><strong>VIGÉSIMA.- JURISDICCIÓN.-</strong> La “Procuraduría Federal del Consumidor” es competente en la vía administrativa para resolver cualquier controversia que se suscite sobre la interpretación o cumplimiento del presente Contrato. Sin perjuicio de lo anterior, las partes se someten a la jurisdicción de los Tribunales competentes en la Ciudad de firma del contrato, renunciando expresamente a cualquier otra jurisdicción que pudiera corresponderles, por razón de sus domicilios presentes o futuros o por cualquier otra razón.</p>
<p>Leído que fue por Las partes el contenido del presente Contrato y sabedoras de su alcance legal, lo firman por duplicado en Ciudad de Mexico a los ${V(d.fechaFirma.dia, 3)} días del mes de ${V(d.fechaFirma.mes, 8)} del año ${V(d.fechaFirma.anio, 4)}.</p>
<div class="firmas"><div><div class="linea">“EL PRESTADOR DEL SERVICIO”</div></div><div><div class="linea">“EL CONSUMIDOR”</div></div></div>
<p><strong>Autorización para la utilización de información con fines mercadotécnicos o publicitarios</strong></p>
<p>“EL CONSUMIDOR” si ( ) no ( ) acepta que “EL PRESTADOR DEL SERVICIO” ceda o transmita a terceros, con fines mercadotécnicos o publicitarios, la información proporcionada por él con motivo del presente contrato y si ( ) no ( ) acepta que “EL PRESTADOR DEL SERVICIO” le envíe publicidad sobre bienes y servicios.</p>
<div class="firmas"><div style="width:60%"><div class="linea">Firma o rúbrica de autorización de “EL CONSUMIDOR”</div></div></div>
<p class="pie">Este Contrato fue aprobado y registrado por la Procuraduría Federal del Consumidor bajo el número 6431-2024 de fecha 14 de octubre de 2024. Cualquier variación del presente Contrato en perjuicio de “EL CONSUMIDOR”, frente al Contrato de adhesión registrado, se tendrá por no puesta.</p>
<p class="pie"><strong>B-FITNESS, S.A. DE C.V.</strong><br>RFC: BFI150921DG9<br>Curie 11 colonia Anzures, alcaldía Miguel Hidalgo,<br>C.P. 11590, Ciudad de México.<br>Teléfono: 55 4918 2685<br>Correos electrónicos:<br>fernanda.rebollo@skyzone.com<br>y betzi.castillo@skyzone.com o betzi.castillo@intheair.com.mx</p>

<div class="salto"></div>
${logo ? `<img class="logo" src="${logo}" alt="Sky Zone">` : ''}
<h2>ANEXO PRESUPUESTO</h2>
<p style="text-align:right">Ciudad de México a ${V(d.fechaFirma.dia, 3)} de ${V(d.fechaFirma.mes, 6)} de ${V(d.fechaFirma.anio, 4)}</p>
<p style="text-align:right">Vigencia del Presupuesto: ${V(d.vigencia, 10)}</p>
<table>
  <tr><th style="width:62%">Servicios</th><th>Importe</th></tr>
  <tr><td>Paquete: ${V(d.paquete, 14)}</td><td class="der">${V($(d.precioPorPersona))} M.N. por persona.</td></tr>
  <tr><td>Número de personas que asistirán al evento.<br><small>En el subtotal ya se considera el costo por persona multiplicado por el número de personas que asistirán.</small></td><td class="der">${V(d.personasAnexo, 3)} personas</td></tr>
  <tr><td>Otros:</td><td class="der">${V($(d.otros))} M.N.</td></tr>
  <tr><td>Subtotal</td><td class="der">${V($(d.subtotal))} M.N.</td></tr>
  <tr><td>I.V.A.</td><td class="der">${V($(d.iva))} M.N.</td></tr>
  <tr><td><strong>Precio total</strong></td><td class="der">${V($(d.total))} M.N.</td></tr>
  <tr><td>Anticipo</td><td class="der">${V($(d.pagado))} M.N.</td></tr>
  <tr><td>Resta</td><td class="der">${V($(d.restaMonto))} M.N.</td></tr>
</table>
<table>
  <tr><th colspan="2">COSTOS POR SERVICIOS EXTRA A REQUERIMIENTO DEL CLIENTE</th></tr>
  <tr><td style="width:62%">Costo por persona (invitado) que asista al evento que exceda la cantidad prevista en el contrato.</td><td class="der">${V($(d.costoInvitadoExtra))} M.N.</td></tr>
  <tr><td>Costo de ampliación de duración del evento, por cada hora.</td><td class="der">${V($(d.costoHoraAdicional))} M.N.</td></tr>
</table>
<table>
  <tr><th colspan="2">Características del menú y de los bienes y servicios contratados que se indican en el presupuesto</th></tr>
  <tr><td style="width:22%">Menú incluye:</td><td>${V(d.menu, 30)}</td></tr>
  <tr><td>Bienes:</td><td>${V(d.bienes, 30)}</td></tr>
  <tr><td>Servicios:</td><td>${V(d.servicios, 20)}</td></tr>
</table>
<p>Este presupuesto es vigente durante los ${V(d.diasVigencia, 3)} días hábiles siguientes a los de su realización y es aplicable solo para el lugar señalado por “EL PRESTADOR DEL SERVICIO” en el que se emitió, que es el ubicado en en Prol. P.º de la Reforma 400, Santa Fe, Zedec Sta Fé, Álvaro Obregón, 01210 Ciudad de México, CDMX.</p>
<p>Las cantidades establecidas en el presente Anexo deberán ser cubiertas en Moneda Nacional, sin menoscabo de que las mismas puedan efectuarse en moneda extranjera al tipo de cambio para solventar obligaciones denominadas en moneda extranjera pagaderas en la República Mexicana que publique el Banco de México en el Diario Oficial de la Federación el día que se realice el pago.</p>
<p>Leído que fue por Las partes el contenido del presente Presupuesto y sabedoras de su alcance legal, lo firman por duplicado en Ciudad de Mexico a los ${V(d.fechaFirma.dia, 3)} días de mes de ${V(d.fechaFirma.mes, 6)} del año ${V(d.fechaFirma.anio, 4)}.</p>
<div class="firmas"><div><div class="linea">“EL PRESTADOR DEL SERVICIO”</div></div><div><div class="linea">“EL CONSUMIDOR”</div></div></div>
</div>
</body></html>`;
