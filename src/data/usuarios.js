// Usuarios del sistema: uno por área, como siempre (sin React ni Firebase; probado en
// tests/usuarios.test.mjs). Las contraseñas ya NO están en el código: las guarda Firebase
// Authentication, y la base de datos rechaza a quien no haya entrado con uno de estos usuarios.

// `nombre` es el que se guarda como cajero en las ventas (igual que antes).
export const USUARIOS = [
  { usuario: 'taquilla', nombre: 'Taquilla', rol: 'Taquilla' },
  { usuario: 'cafeteria', nombre: 'Cafeteria', rol: 'Cafeteria' },
  { usuario: 'eventos', nombre: 'Eventos', rol: 'Eventos' },
  { usuario: 'admin', nombre: 'Admin', rol: 'Admin' },
  { usuario: 'waiver', nombre: 'Waiver', rol: 'Waiver' },
];

export const ROLES = USUARIOS.map(u => u.rol);

// Roles que cobran o administran (el kiosco de waiver no entra a las cajas).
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

// Dominio interno de las cuentas: Firebase pide un correo, pero en el login solo se elige el
// área. Estos correos no existen y nunca se les envía nada.
export const DOMINIO_CUENTAS = 'usuarios.szsantafe.app';

export const LARGO_MINIMO_CONTRASENA = 8;

export const normalizarUsuario = (texto) => String(texto || '').trim().toLowerCase();

// Cada cuenta tiene un correo interno único (al cambiar la contraseña de un área se crea una
// cuenta nueva para el mismo usuario; ver src/utils/usuarios.js).
export const correoDeCuenta = (usuario, sello = Date.now()) =>
  `${usuario}.${Number(sello).toString(36)}@${DOMINIO_CUENTAS}`;

export const validarContrasena = (contrasena, confirmacion) => {
  if (String(contrasena || '').length < LARGO_MINIMO_CONTRASENA) {
    return `La contraseña debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`;
  }
  if (confirmacion !== undefined && contrasena !== confirmacion) return 'Las contraseñas no coinciden.';
  return '';
};

// Mensaje para el personal a partir del código de error de Firebase Authentication.
export const mensajeErrorAuth = (codigo) => {
  switch (codigo) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
    case 'usuario/no-existe':
      return 'Contraseña incorrecta.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos. Espera unos minutos e intenta de nuevo.';
    case 'auth/network-request-failed':
    case 'unavailable':
      return 'Sin internet no se puede iniciar sesión. Revisa la conexión.';
    case 'auth/user-disabled':
    case 'usuario/inactivo':
      return 'Este usuario está desactivado. Pide ayuda a Administración.';
    case 'usuario/no-admin':
      return 'Esa no es la contraseña de Admin.';
    case 'auth/weak-password':
      return `La contraseña debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`;
    case 'auth/requires-recent-login':
      return 'Por seguridad, cierra sesión, vuelve a entrar e intenta de nuevo.';
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return 'El inicio de sesión no está activado en Firebase (Authentication › Correo/contraseña).';
    case 'permission-denied':
      return 'No tienes permiso para hacer esto.';
    default:
      return 'No se pudo completar. Intenta de nuevo.';
  }
};

// ── Enlace del kiosco de responsiva ──
// Las máquinas del kiosco entran solas con un enlace que lleva la contraseña del usuario Waiver
// (una llave larga que genera Admin). Así nadie escribe contraseñas en el kiosco y, si el enlace
// se filtra, solo permite registrar responsivas; Admin lo cambia y el anterior deja de servir.
export const LARGO_LLAVE_KIOSCO = 24;
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export const generarLlaveKiosco = (aleatorio = (n) => crypto.getRandomValues(new Uint32Array(n))) =>
  Array.from(aleatorio(LARGO_LLAVE_KIOSCO), (x) => ALFABETO[x % ALFABETO.length]).join('');

export const enlaceKiosco = (base, llave) => `${String(base).split('#')[0]}#/kiosco?llave=${encodeURIComponent(llave)}`;
