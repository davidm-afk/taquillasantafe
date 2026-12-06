// Operaciones de usuarios con Firebase (los 5 usuarios de área: Taquilla, Cafetería, Eventos,
// Admin y Waiver).
//
// Cómo se guarda cada usuario:
//   alias/{usuario}     -> { uid, email }  (lo único que se lee antes de iniciar sesión)
//   usuarios/{uid}      -> { usuario, nombre, rol, activo }  (perfil)
//   Firebase Authentication guarda la contraseña.
//
// Firebase solo deja cambiar la contraseña de otra cuenta desde un servidor (de pago). Para no
// depender de eso, cuando Admin cambia la contraseña de un área se crea una cuenta nueva para
// ese mismo usuario, el alias apunta a ella y la anterior queda desactivada (reemplazadoPor):
// las cajas que tenían la sesión abierta con la contraseña vieja tienen que volver a entrar.
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
  EmailAuthProvider, reauthenticateWithCredential, updatePassword,
} from 'firebase/auth';
import { doc, getDoc, setDoc, writeBatch } from 'firebase/firestore';
import { auth, db, obtenerAuthAltas, obtenerDbAltas } from '../config/firebase';
import { correoDeCuenta, normalizarUsuario, generarLlaveKiosco } from '../data/usuarios';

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

// Admin cambia la contraseña de un área (ver nota al inicio del archivo).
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

// Admin autoriza algo en otra caja (el arqueo) con su contraseña, sin cerrar la sesión de esa
// caja. Devuelve { uid, nombre } si la contraseña de Admin es correcta.
export const verificarAdmin = async (contrasena, usuario = 'admin') => {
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

// Cambiar la contraseña de la sesión actual (pide la actual). La usa Admin para la suya.
export const cambiarMiContrasena = async (actual, nueva) => {
  const u = auth.currentUser;
  if (!u) throw errorCon('auth/requires-recent-login');
  await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, actual));
  await updatePassword(u, nueva);
};

// Enlace del kiosco: llave nueva = contraseña nueva del usuario Waiver. Se guarda en
// secretos/kiosco (solo Admin lo lee) para poder copiar el enlace otra vez.
export const leerLlaveKiosco = async () => {
  const snap = await getDoc(doc(db, 'secretos', 'kiosco'));
  return snap.exists() ? snap.data() : null;
};

export const generarEnlaceKiosco = async (perfilWaiver, quien) => {
  const llave = generarLlaveKiosco();
  await cambiarContrasenaDe(perfilWaiver, llave, quien);
  await setDoc(doc(db, 'secretos', 'kiosco'), { llave, creado: Date.now(), creadoPor: quien?.nombre || '' });
  return llave;
};
