// Crea en Firebase las cuentas de los 5 usuarios del sistema (Taquilla, Cafetería, Eventos,
// Admin y Waiver) que todavía no existan en esa base. Se corre una vez por base, ANTES de
// publicar las reglas de seguridad. Las que ya existen no se tocan (para cambiar una
// contraseña: Admin › Contraseñas).
//
// Uso:  npm run crear-usuarios                                        (base de pruebas)
//       npm run crear-usuarios -- --ambiente produccion --confirmo-produccion
//
// La contraseña de cada usuario se pide en pantalla (no se muestra al escribirla), o se toma
// de CONTRASENA_TAQUILLA, CONTRASENA_CAFETERIA, CONTRASENA_EVENTOS, CONTRASENA_ADMIN y
// CONTRASENA_WAIVER si están definidas.
import { initializeApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc, writeBatch, terminate } from 'firebase/firestore';
import { CONFIGS, conectar, leerArg, preguntar, iniciarSesionScript } from './lib-respaldo.mjs';
import { USUARIOS, correoDeCuenta, validarContrasena } from '../src/data/usuarios.js';

const ambiente = leerArg('ambiente', 'pruebas');
if (ambiente === 'produccion' && !process.argv.includes('--confirmo-produccion')) {
  console.error('Para crear usuarios en producción agrega --confirmo-produccion.');
  process.exit(1);
}

const conexion = conectar(ambiente);
const { db, projectId } = conexion;
const faltan = [];
for (const u of USUARIOS) {
  if (!(await getDoc(doc(db, 'alias', u.usuario))).exists()) faltan.push(u);
}
if (!faltan.length) {
  console.log(`${projectId} (${ambiente}): los 5 usuarios ya existen. Nada que hacer.`);
  process.exit(0);
}
console.log(`${projectId} (${ambiente}): faltan ${faltan.map(u => u.nombre).join(', ')}.`);

// Si Admin ya existe y la base tiene reglas publicadas, hace falta su sesión para dar de alta.
if (faltan.length < USUARIOS.length) await iniciarSesionScript(conexion);

const authAltas = getAuth(initializeApp(CONFIGS[ambiente], 'script-altas'));
for (const u of faltan) {
  const variable = `CONTRASENA_${u.rol.toUpperCase()}`;
  let contrasena = process.env[variable];
  let error = contrasena ? validarContrasena(contrasena) : 'falta';
  while (error) {
    if (!process.stdin.isTTY) {
      console.error(`Falta la contraseña de ${u.nombre} (variable ${variable}).`);
      process.exit(1);
    }
    if (error !== 'falta') console.error(`  ${error}`);
    contrasena = await preguntar(`Contraseña para ${u.nombre} (mínimo 8): `, true);
    const confirmacion = await preguntar('Repítela: ', true);
    error = validarContrasena(contrasena, confirmacion);
  }

  const email = correoDeCuenta(u.usuario);
  const cred = await createUserWithEmailAndPassword(authAltas, email, contrasena);
  await signOut(authAltas);
  const lote = writeBatch(db);
  lote.set(doc(db, 'usuarios', cred.user.uid), { ...u, activo: true, email, creado: Date.now() });
  lote.set(doc(db, 'alias', u.usuario), { uid: cred.user.uid, email });
  try {
    await lote.commit();
  } catch (err) {
    console.error(`No se pudo guardar ${u.nombre} (${err.code}). Si la base ya tiene reglas, entra con Admin.`);
    process.exit(1);
  }
  console.log(`  ✓ ${u.nombre}`);
}
console.log('Listo.');
await terminate(db);
process.exit(0);
