// Da de alta a una persona desde la terminal. Sirve sobre todo para el PRIMER Admin de cada
// base (después, Admin da de alta a los demás en Admin › Usuarios).
//
// Uso:  npm run crear-usuario -- --usuario ana.lopez --nombre "Ana López" --rol Admin
//       npm run crear-usuario -- --ambiente produccion --confirmo-produccion --usuario ... (producción)
//
// La contraseña se pide en pantalla (o variable NUEVA_CONTRASENA). Si esa base ya tiene las
// reglas de seguridad publicadas, antes pide el usuario y contraseña de un Admin.
import { initializeApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc, writeBatch, terminate } from 'firebase/firestore';
import { CONFIGS, conectar, leerArg, preguntar, iniciarSesionScript } from './lib-respaldo.mjs';
import { validarNuevoUsuario, correoDeCuenta, ROLES } from '../src/data/usuarios.js';

const ambiente = leerArg('ambiente', 'pruebas');
if (ambiente === 'produccion' && !process.argv.includes('--confirmo-produccion')) {
  console.error('Para crear usuarios en producción agrega --confirmo-produccion.');
  process.exit(1);
}

const conexion = conectar(ambiente);
const { db, projectId } = conexion;
const quien = await iniciarSesionScript(conexion);

const usuario = leerArg('usuario') || (await preguntar('Usuario nuevo: '));
const nombre = leerArg('nombre') || (await preguntar('Nombre de la persona: '));
const rol = leerArg('rol') || (await preguntar(`Área (${ROLES.join(', ')}): `));
const contrasena = process.env.NUEVA_CONTRASENA || (await preguntar('Contraseña (mínimo 8): ', true));
const confirmacion = process.env.NUEVA_CONTRASENA || (await preguntar('Repite la contraseña: ', true));

const { errores, datos } = validarNuevoUsuario({ nombre, usuario, rol, contrasena, confirmacion });
if (Object.keys(errores).length) {
  Object.values(errores).forEach(e => console.error(`- ${e}`));
  process.exit(1);
}

if ((await getDoc(doc(db, 'alias', datos.usuario))).exists()) {
  console.error(`El usuario "${datos.usuario}" ya existe en ${projectId}.`);
  process.exit(1);
}

// La cuenta se crea con una conexión aparte para no perder la sesión del Admin.
const authAltas = getAuth(initializeApp(CONFIGS[ambiente], 'script-altas'));
const email = correoDeCuenta(datos.usuario);
const cred = await createUserWithEmailAndPassword(authAltas, email, contrasena);
await signOut(authAltas);

const lote = writeBatch(db);
lote.set(doc(db, 'usuarios', cred.user.uid), {
  usuario: datos.usuario, nombre: datos.nombre, rol: datos.rol, activo: true, email,
  creado: Date.now(), creadoPor: quien ? 'script (Admin)' : 'script (primer Admin)',
});
lote.set(doc(db, 'alias', datos.usuario), { uid: cred.user.uid, email });
try {
  await lote.commit();
} catch (err) {
  console.error(`No se pudo guardar el perfil (${err.code}). Si la base ya tiene reglas, entra con un Admin.`);
  process.exit(1);
}
console.log(`Listo: ${datos.nombre} (${datos.usuario}, ${datos.rol}) en ${projectId} (${ambiente}).`);
await terminate(db);
process.exit(0);
