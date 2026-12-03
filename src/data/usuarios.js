// Usuarios del sistema (sin React ni Firebase; probado en tests/usuarios.test.mjs).
// Cada persona entra con su propio usuario y contraseña. Las contraseñas las guarda Firebase
// Authentication (nunca este código ni la base de datos).

export const ROLES = ['Admin', 'Taquilla', 'Cafeteria', 'Eventos', 'Waiver'];

export const NOMBRE_ROL = {
  Admin: 'Administración',
  Taquilla: 'Taquilla',
  Cafeteria: 'Cafetería',
  Eventos: 'Eventos',
  Waiver: 'Kiosco de responsiva',
};

// Roles del personal que cobra o administra (el kiosco de waiver no entra a las cajas).
export const ROLES_PERSONAL = ['Admin', 'Taquilla', 'Cafeteria', 'Eventos'];
export const esPersonal = (user) => !!user && ROLES_PERSONAL.includes(user.rol);

export const RUTA_DE_ROL = {
  Admin: '/admin',
  Taquilla: '/taquilla',
  Cafeteria: '/cafeteria',
  Eventos: '/eventos',
  Waiver: '/waiver',
};
export const rutaDeRol = (rol) => RUTA_DE_ROL[rol] || '/';

// Dominio interno de las cuentas: Firebase pide un correo, pero el personal solo escribe su
// usuario. Estos correos no existen y nunca se les envía nada.
export const DOMINIO_CUENTAS = 'usuarios.szsantafe.app';

export const LARGO_MINIMO_CONTRASENA = 8;

// 'Juan.Perez ' -> 'juan.perez'. Sin acentos ni espacios.
export const normalizarUsuario = (texto) => String(texto || '')
  .trim()
  .toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\s+/g, '.');

export const usuarioValido = (usuario) => /^[a-z0-9][a-z0-9._-]{2,23}$/.test(usuario);

// Cada cuenta tiene un correo interno único (al cambiar la contraseña de otra persona se crea
// una cuenta nueva para el mismo usuario; ver src/utils/usuarios.js).
export const correoDeCuenta = (usuario, sello = Date.now()) =>
  `${usuario}.${Number(sello).toString(36)}@${DOMINIO_CUENTAS}`;

export const validarContrasena = (contrasena, confirmacion) => {
  if (String(contrasena || '').length < LARGO_MINIMO_CONTRASENA) {
    return `La contraseña debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`;
  }
  if (confirmacion !== undefined && contrasena !== confirmacion) return 'Las contraseñas no coinciden.';
  return '';
};

// Datos para dar de alta a una persona. Devuelve { errores, datos }.
export const validarNuevoUsuario = ({ nombre, usuario, rol, contrasena, confirmacion }) => {
  const errores = {};
  const nombreLimpio = String(nombre || '').trim().replace(/\s+/g, ' ');
  const usuarioLimpio = normalizarUsuario(usuario);
  if (nombreLimpio.length < 3) errores.nombre = 'Escribe el nombre de la persona.';
  if (!usuarioValido(usuarioLimpio)) {
    errores.usuario = 'De 3 a 24 caracteres: letras, números, punto, guion o guion bajo.';
  }
  if (!ROLES.includes(rol)) errores.rol = 'Elige el área.';
  const errorContrasena = validarContrasena(contrasena, confirmacion);
  if (errorContrasena) errores.contrasena = errorContrasena;
  return { errores, datos: { nombre: nombreLimpio, usuario: usuarioLimpio, rol } };
};

// Mensaje para el personal a partir del código de error de Firebase Authentication.
export const mensajeErrorAuth = (codigo) => {
  switch (codigo) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
    case 'usuario/no-existe':
      return 'Usuario o contraseña incorrectos.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos. Espera unos minutos e intenta de nuevo.';
    case 'auth/network-request-failed':
    case 'unavailable':
      return 'Sin internet no se puede iniciar sesión. Revisa la conexión.';
    case 'auth/user-disabled':
    case 'usuario/inactivo':
      return 'Este usuario está desactivado. Pide ayuda a Administración.';
    case 'auth/weak-password':
      return `La contraseña debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`;
    case 'auth/requires-recent-login':
      return 'Por seguridad, cierra sesión, vuelve a entrar e intenta de nuevo.';
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return 'El inicio de sesión no está activado en Firebase (Authentication › Correo/contraseña).';
    case 'usuario/no-admin':
      return 'Ese usuario no es de Administración.';
    case 'permission-denied':
      return 'No tienes permiso para hacer esto.';
    default:
      return 'No se pudo completar. Intenta de nuevo.';
  }
};
