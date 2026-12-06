// Plantillas de mensajes de WhatsApp (sin React ni Firebase; probado en tests/plantillas.test.mjs).
// Se guardan en configuracion/plantillas para que todas las computadoras usen las mismas.
// Las palabras entre llaves se reemplazan con los datos de cada cliente.

export const PLANTILLAS_DEFECTO = {
  cobranza:
    '¡Hola, {cliente}! 😊 Esperamos que estés muy bien 🙌\n' +
    'Te escribimos de Sky Zone Santa Fe para recordarte, con mucho gusto, el saldo de tu fiesta del {dia} {fecha} 🎉 ({paquete}).\n' +
    '💳 Saldo pendiente: {saldo}\n' +
    'Puedes liquidarlo en el parque, por transferencia o con link de pago. Cualquier duda, aquí estamos para ayudarte 🤗\n' +
    '¡Gracias por celebrar con nosotros! 🎈',
  recordatorio:
    '¡Hola, {cliente}! 👋😊\n' +
    'Te escribimos de Sky Zone Santa Fe 🎉 Te recordamos que {cuando} es la fiesta de {festejado} 🎂\n' +
    '⏰ Llegada: {hora}\n' +
    '🏠 Espacio: {salon}\n' +
    '🎈 Paquete: {paquete}\n' +
    '{lineaSaldo}\n' +
    '¡Te esperamos para que sea un día increíble! 🙌✨',
  cumpleanos:
    '¡Hola, {adulto}! 👋😊\n' +
    'En Sky Zone Santa Fe vimos que {nino} cumple años el {dia} 🎂🎉\n' +
    '¡Nos encantaría celebrarlo con ustedes! Tenemos paquetes de fiesta con salto, comida y pastel 🎈🍕\n' +
    '¿Te mandamos la información? 🤗',
};

export const VARIABLES = {
  cobranza: ['{cliente}', '{dia}', '{fecha}', '{paquete}', '{saldo}', '{total}'],
  recordatorio: ['{cliente}', '{cuando}', '{festejado}', '{hora}', '{salon}', '{paquete}', '{lineaSaldo}', '{saldo}', '{fecha}'],
  cumpleanos: ['{adulto}', '{nino}', '{dia}', '{edad}'],
};

export const llenarPlantilla = (texto, datos = {}) =>
  Object.entries(datos).reduce((t, [k, v]) => t.replaceAll(`{${k}}`, v ?? ''), String(texto || ''));

export const dinero = (n) => `$${(Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// "💳 Saldo pendiente: $4,990.00" o "✅ Tu evento ya está liquidado" si no debe nada.
export const lineaSaldo = (saldo) => (saldo > 0.009 ? `💳 Saldo pendiente: ${dinero(saldo)}` : '✅ Tu evento ya está liquidado, ¡gracias!');

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
// 'AAAA-MM-DD' -> '15 de diciembre'
export const diaYMes = (iso) => {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${parseInt(m[2], 10)} de ${MESES[parseInt(m[1], 10) - 1]}` : '';
};

// "02:00" (sin a.m./p.m., horario del parque) -> "2:00 pm"
export const horaAmigable = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ''));
  if (!m) return 'por confirmar';
  let h = parseInt(m[1], 10);
  if (h < 10) h += 12;
  const sufijo = h >= 12 ? 'pm' : 'am';
  return `${h > 12 ? h - 12 : h}:${m[2]} ${sufijo}`;
};

export const nombreEspacio = (espacio) => ({
  'salon 1': 'Salón 1', 'salon 2': 'Salón 2', 'salon 3': 'Salón 3', Cafeteria: 'Cafetería', Tapanco: 'Tapanco',
}[espacio] || (espacio && espacio !== 'Sin definir' ? espacio : 'por asignar'));
