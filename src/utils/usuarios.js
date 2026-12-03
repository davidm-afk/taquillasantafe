// Operaciones de usuarios con Firebase.
//
// Cómo se guarda cada persona:
//   alias/{usuario}     -> { uid, email }  (lo único que se lee antes de iniciar sesión)
//   usuarios/{uid}      -> { usuario, nombre, rol, activo, ... }  (perfil; lo cambia Admin)
//   Firebase Authentication guarda la contraseña.
//
// Firebase solo deja cambiar la contraseña de otra persona desde un servidor (de pago).
// Para no depender de eso, cuando Admin cambia la contraseña de alguien se crea una cuenta
// nueva para el mismo usuario, el alias apunta a ella y la anterior queda desactivada
// (reemplazadoPor). Para el personal es transparente: mismo usuario, contraseña nueva.
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
  EmailAuthProvider, reauthenticateWithCredential, updatePassword,
} from 'firebase/auth';
import { doc, getDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { auth, db, obtenerAuthAltas, obtenerDbAltas } from '../config/firebase';
import { correoDeCuenta, normalizarUsuario } from '../data/usuarios';

const errorCon = (code) => Object.assign(new Error(code), { code });

export const iniciarSesion = async (usuarioEscrito, contrasena) => {
  const usuario = normalizarUsuario(usuarioEscrito);
  if (!usuario || !contrasena) throw errorCon('auth/invalid-credential');
  const alias = await getDoc(doc(db, 'alias', usuario));
  if (!alias.exists()) throw errorCon('usuario/no-existe');
  return signInWithEmailAndPassword(auth, alias.data().email, contrasena);
};

export const cerrarSesion = () => signOut(auth);

// Crea la cuenta en Firebase Authentication sin cerrar la sesión de quien la crea.
const crearCuenta = async (usuario, contrasena) => {
  const authAltas = obtenerAuthAltas();
  const email = correoDeCuenta(usuario);
  const cred = await createUserWithEmailAndPassword(authAltas, email, contrasena);
  await signOut(authAltas);
  return { uid: cred.user.uid, email };
};

// Alta de una persona. `datos` viene de validarNuevoUsuario; `quien` es el Admin.
export const crearUsuario = async ({ nombre, usuario, rol }, contrasena, quien) => {
  const existente = await getDoc(doc(db, 'alias', usuario));
  if (existente.exists()) throw errorCon('usuario/existe');
  const { uid, email } = await crearCuenta(usuario, contrasena);
  const lote = writeBatch(db);
  lote.set(doc(db, 'usuarios', uid), {
    usuario, nombre, rol, activo: true, email,
    creado: Date.now(), creadoPor: quien?.nombre || '',
  });
  lote.set(doc(db, 'alias', usuario), { uid, email });
  await lote.commit();
  return uid;
};

export const actualizarUsuario = (uid, cambios, quien) =>
  updateDoc(doc(db, 'usuarios', uid), { ...cambios, modificado: Date.now(), modificadoPor: quien?.nombre || '' });

// Admin cambia la contraseña de otra persona (ver nota al inicio del archivo).
export const cambiarContrasenaDe = async (perfil, contrasena, quien) => {
  const { uid: uidNuevo, email } = await crearCuenta(perfil.usuario, contrasena);
  const { id: uidAnterior, ...resto } = perfil;
  const ahora = Date.now();
  const lote = writeBatch(db);
  lote.set(doc(db, 'usuarios', uidNuevo), {
    ...resto, email, activo: perfil.activo !== false,
    contrasenaCambiada: ahora, contrasenaCambiadaPor: quien?.nombre || '',
    cuentaAnterior: uidAnterior,
  });
  lote.update(doc(db, 'usuarios', uidAnterior), { activo: false, reemplazadoPor: uidNuevo, modificado: ahora });
  lote.set(doc(db, 'alias', perfil.usuario), { uid: uidNuevo, email });
  await lote.commit();
  return uidNuevo;
};

// Un Admin autoriza algo en la caja de otra persona (por ejemplo, el arqueo) con su usuario y
// contraseña, sin cerrar la sesión de esa caja. Devuelve { uid, nombre } del Admin.
export const verificarAdmin = async (usuarioEscrito, contrasena) => {
  const usuario = normalizarUsuario(usuarioEscrito);
  const alias = await getDoc(doc(db, 'alias', usuario));
  if (!alias.exists()) throw errorCon('usuario/no-existe');
  const authAltas = obtenerAuthAltas();
  const cred = await signInWithEmailAndPassword(authAltas, alias.data().email, contrasena);
  try {
    const perfil = await getDoc(doc(obtenerDbAltas(), 'usuarios', cred.user.uid));
    const p = perfil.exists() ? perfil.data() : null;
    if (!p || p.activo !== true) throw errorCon('usuario/inactivo');
    if (p.rol !== 'Admin') throw errorCon('usuario/no-admin');
    return { uid: cred.user.uid, nombre: p.nombre };
  } finally {
    await signOut(authAltas);
  }
};

// Cada quien cambia su propia contraseña (pide la actual).
export const cambiarMiContrasena = async (actual, nueva) => {
  const u = auth.currentUser;
  if (!u) throw errorCon('auth/requires-recent-login');
  await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, actual));
  await updatePassword(u, nueva);
};
