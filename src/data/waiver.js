// Validaciones y formato de los datos del waiver (sin React, probado en tests/waiver.test.mjs).

const dos = (n) => String(n).padStart(2, '0');

// 'DD/MM/AAAA' -> Date (o null si no es una fecha real). Ej. 31/02/2000 -> null.
export const parsearFecha = (texto) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(texto || '').trim());
  if (!m) return null;
  const [d, mes, a] = [+m[1], +m[2], +m[3]];
  const f = new Date(a, mes - 1, d);
  if (f.getFullYear() !== a || f.getMonth() !== mes - 1 || f.getDate() !== d) return null;
  return f;
};

// Agrega las diagonales mientras se escribe: '01012000' -> '01/01/2000'.
export const formatearFechaEscrita = (texto) => {
  const d = String(texto || '').replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
};

// Edad cumplida en años a la fecha 'hoy'.
export const edad = (nacimiento, hoy = new Date()) => {
  let e = hoy.getFullYear() - nacimiento.getFullYear();
  const aunNoCumple = hoy.getMonth() < nacimiento.getMonth() ||
    (hoy.getMonth() === nacimiento.getMonth() && hoy.getDate() < nacimiento.getDate());
  if (aunNoCumple) e -= 1;
  return e;
};

export const fechaISO = (f) => `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`;

const limpiarNombre = (s) => String(s || '').trim().replace(/\s+/g, ' ');

export const GENEROS = ['Femenino', 'Masculino', 'Prefiero no decir'];
const correoValido = (c) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(c || '').trim());

// Devuelve { errores: {campo: mensaje}, datos } para el adulto que firma.
export const validarAdulto = (a, hoy = new Date()) => {
  const errores = {};
  const nombre = limpiarNombre(a.nombre);
  const apellido1 = limpiarNombre(a.apellido1);
  const apellido2 = limpiarNombre(a.apellido2);
  if (nombre.length < 2) errores.nombre = 'Escribe tu nombre.';
  if (apellido1.length < 2) errores.apellido1 = 'Escribe tu primer apellido.';
  const nac = parsearFecha(a.nacimiento);
  if (!nac) errores.nacimiento = 'Escribe tu fecha de nacimiento como DD/MM/AAAA.';
  else if (nac > hoy || edad(nac, hoy) > 110) errores.nacimiento = 'Revisa la fecha de nacimiento.';
  else if (edad(nac, hoy) < 18) errores.nacimiento = 'Debes ser mayor de edad para firmar. Pide a un adulto que haga el registro.';
  if (!GENEROS.includes(a.genero)) errores.genero = 'Elige una opción.';
  if (!correoValido(a.correo)) errores.correo = 'Escribe un correo válido (ejemplo@correo.com).';
  const cp = String(a.cp || '').replace(/\D/g, '');
  if (cp.length !== 5) errores.cp = 'El código postal tiene 5 números.';
  const cel = String(a.celular || '').replace(/\D/g, '');
  if (cel.length !== 10) errores.celular = 'El celular tiene 10 números.';
  return {
    errores,
    datos: {
      nombre, apellido1, apellido2,
      nombreCompleto: [nombre, apellido1, apellido2].filter(Boolean).join(' '),
      nacimiento: nac ? fechaISO(nac) : '',
      edad: nac ? edad(nac, hoy) : null,
      genero: GENEROS.includes(a.genero) ? a.genero : '',
      correo: String(a.correo || '').trim().toLowerCase(),
      cp, celular: cel,
    },
  };
};

// Igual para cada menor: nombre, apellido paterno, apellido materno y fecha (debe ser menor de 18).
export const validarMenor = (m, hoy = new Date()) => {
  const errores = {};
  const nombre = limpiarNombre(m.nombre);
  const apellido1 = limpiarNombre(m.apellido1);
  const apellido2 = limpiarNombre(m.apellido2);
  if (nombre.length < 2) errores.nombre = 'Escribe el nombre.';
  if (apellido1.length < 2) errores.apellido1 = 'Escribe el apellido paterno.';
  const nac = parsearFecha(m.nacimiento);
  if (!nac) errores.nacimiento = 'Fecha como DD/MM/AAAA.';
  else if (nac > hoy) errores.nacimiento = 'Revisa la fecha.';
  else if (edad(nac, hoy) >= 18) errores.nacimiento = 'Es mayor de edad: debe firmar su propio registro.';
  return {
    errores,
    datos: {
      nombre, apellido1, apellido2,
      nombreCompleto: [nombre, apellido1, apellido2].filter(Boolean).join(' '),
      nacimiento: nac ? fechaISO(nac) : '',
      edad: nac ? edad(nac, hoy) : null,
    },
  };
};

// Fecha local 'YYYY-MM-DD' (la columna de Taquilla muestra los registros de este día).
export const diaLocal = (ahora = new Date()) => fechaISO(ahora);

// Aplica una tecla del teclado en pantalla al valor de un campo.
// campo: { modo: 'texto' | 'numero' | 'correo', fecha?: true, max?: n }
export const aplicarTecla = (valor = '', tecla, campo) => {
  const v = String(valor || '');
  if (tecla === 'BORRAR') {
    if (campo.fecha) return formatearFechaEscrita(v.replace(/\D/g, '').slice(0, -1));
    return v.slice(0, -1);
  }
  if (tecla === 'ESPACIO') {
    if (campo.modo !== 'texto' || v === '' || v.endsWith(' ')) return v;
    return v + ' ';
  }
  if (campo.modo === 'numero') {
    if (!/^\d$/.test(tecla)) return v;
    if (campo.fecha) return formatearFechaEscrita(v.replace(/\D/g, '') + tecla);
    const d = v.replace(/\D/g, '');
    return campo.max && d.length >= campo.max ? d : d + tecla;
  }
  if (campo.modo === 'correo') {
    if (tecla.startsWith('@') && tecla.length > 1 && v.includes('@')) return v;
    return (v + tecla).toLowerCase().slice(0, 80);
  }
  // texto (nombres): mayúscula al inicio de cada palabra, el resto en minúsculas
  const inicioDePalabra = v === '' || v.endsWith(' ');
  const letra = inicioDePalabra ? tecla.toLocaleUpperCase('es-MX') : tecla.toLocaleLowerCase('es-MX');
  return (v + letra).slice(0, 60);
};

// ── Búsqueda de clientes ya registrados (Taquilla) ──
// Firestore no busca texto parcial, así que cada waiver guarda en `busqueda` el inicio de cada
// palabra de los nombres (adulto y menores) y el celular: buscar "migu ram" encuentra a
// "Miguel Ramírez González".
const LARGO_MAX_TERMINO = 15;

export const normalizarTexto = (s) => String(s || '')
  .toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9ñ\s]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const prefijos = (palabra) => {
  const lista = [];
  for (let n = 2; n <= Math.min(palabra.length, LARGO_MAX_TERMINO); n++) lista.push(palabra.slice(0, n));
  return lista;
};

export const indiceBusqueda = (adulto = {}, menores = []) => {
  const nombres = [adulto.nombreCompleto, ...menores.map(m => m.nombreCompleto)];
  const terminos = new Set();
  nombres.forEach(n => normalizarTexto(n).split(' ').filter(Boolean).forEach(p => prefijos(p).forEach(x => terminos.add(x))));
  const cel = String(adulto.celular || '').replace(/\D/g, '');
  if (cel.length >= 4) { terminos.add(cel); terminos.add(cel.slice(-4)); }
  return [...terminos];
};

// Lo que escribe el cajero -> términos a buscar (cada uno debe estar en `busqueda`).
export const terminosBusqueda = (texto) => [...new Set(
  normalizarTexto(texto).split(' ').filter(t => t.length >= 2).map(t => t.slice(0, LARGO_MAX_TERMINO)),
)];

export const coincideBusqueda = (waiver, terminos) =>
  terminos.length > 0 && terminos.every(t => (waiver.busqueda || []).includes(t));

// ── Cumpleaños ──
// Mes (1-12) de una fecha 'AAAA-MM-DD'.
export const mesDe = (iso) => {
  const m = /^\d{4}-(\d{2})-\d{2}$/.exec(String(iso || ''));
  return m ? parseInt(m[1], 10) : null;
};

export const cumpleEnMes = (iso, mes) => mesDe(iso) === mes;

// Meses en que cumple años alguien del registro (para listar los cumpleaños del mes).
export const mesesCumple = (adulto = {}, menores = []) => [...new Set(
  [adulto.nacimiento, ...menores.map(m => m.nacimiento)].map(mesDe).filter(Boolean),
)].sort((a, b) => a - b);

// Edad hoy a partir de 'AAAA-MM-DD'.
export const edadDesdeISO = (iso, hoy = new Date()) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? edad(new Date(+m[1], +m[2] - 1, +m[3]), hoy) : null;
};

// 'AAAA-MM-DD' -> 'DD/MM/AAAA'
export const fechaCorta = (iso) => (iso ? String(iso).split('-').reverse().join('/') : '');
