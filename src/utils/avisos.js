// Avisos con el estilo del sistema, en lugar de las ventanas del navegador (alert, confirm, prompt).
//   avisar(mensaje)          -> aviso pequeño que se quita solo (no hay que presionar "Aceptar")
//   confirmar(mensaje)       -> ventana con Cancelar / Aceptar; devuelve una promesa true/false
//   pedir({ ... })           -> ventana para escribir un dato o elegir una opción; promesa con el valor o null
// El componente <Avisos /> (en App) es quien los muestra; si todavía no está montado, se usan
// las ventanas del navegador como respaldo.

let api = null;
export const registrarAvisos = (nuevaApi) => { api = nuevaApi; };

// Tipo según el texto: errores en rojo, advertencias en naranja, lo demás en verde.
export const tipoDeAviso = (mensaje) => {
  const t = String(mensaje || '').toLowerCase();
  if (/error|no se pudo|hubo un|falló|fallo/.test(t)) return 'error';
  if (/por favor|ingrese|ingresa|selecciona|escribe|debe|no puede|no es v|no válid|inválid|ya existe|ya está|advertencia|ocupado|bloque|no tiene|elige|formato|supera|obligatorio/.test(t)) return 'advertencia';
  return 'exito';
};

export const avisar = (mensaje, tipo) => {
  if (api) api.avisar(String(mensaje ?? ''), tipo || tipoDeAviso(mensaje));
  else window.alert(mensaje);
};

export const confirmar = (mensaje, opciones = {}) =>
  (api ? api.confirmar(String(mensaje ?? ''), opciones) : Promise.resolve(window.confirm(mensaje)));

export const pedir = (opciones = {}) =>
  (api ? api.pedir(opciones) : Promise.resolve(window.prompt(opciones.mensaje || '', opciones.valor || '')));
