// Pone contraseñas nuevas a los usuarios del sistema cuando nadie recuerda la de Admin.
// (Si Admin sí la recuerda, lo normal es Admin › Contraseñas.)
//
// Necesita la "llave de cuenta de servicio" del proyecto de Firebase:
//   Consola de Firebase › ⚙ Configuración del proyecto › Cuentas de servicio ›
//   Generar nueva clave privada  ->  guárdala como  claves-firebase/<ambiente>.json
// Esa carpeta está fuera de git. La llave da control total del proyecto: no la compartas y
// bórrala de la computadora si no la vas a volver a usar (se puede generar otra cuando haga falta).
//
// Uso:  npm run restablecer-contrasenas                               (los 5 usuarios de pruebas)
//       npm run restablecer-contrasenas -- --usuario admin             (solo uno)
//       npm run restablecer-contrasenas -- --ambiente produccion --confirmo-produccion
//
// La contraseña de cada usuario se escribe en pantalla (no se muestra). Anótalas en un lugar seguro.
import { readFileSync, existsSync } from 'node:fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { CONFIGS, leerArg, preguntar } from './lib-respaldo.mjs';
import { USUARIOS, validarContrasena } from '../src/data/usuarios.js';

const ambiente = leerArg('ambiente', 'pruebas');
if (!CONFIGS[ambiente]) { console.error(`Ambiente desconocido: ${ambiente}`); process.exit(1); }
if (ambiente === 'produccion' && !process.argv.includes('--confirmo-produccion')) {
  console.error('Para producción agrega --confirmo-produccion.');
  process.exit(1);
}
const rutaLlave = leerArg('llave', `claves-firebase/${ambiente}.json`);
if (!existsSync(rutaLlave)) {
  console.error(`No encontré la llave en ${rutaLlave}. Descárgala de la consola de Firebase (ver instrucciones al inicio de este archivo).`);
  process.exit(1);
}
const llave = JSON.parse(readFileSync(rutaLlave, 'utf8'));
if (llave.project_id !== CONFIGS[ambiente].projectId) {
  console.error(`La llave es del proyecto ${llave.project_id}, pero el ambiente ${ambiente} es ${CONFIGS[ambiente].projectId}. No se cambió nada.`);
  process.exit(1);
}

const app = initializeApp({ credential: cert(llave), projectId: llave.project_id });
const auth = getAuth(app);
const db = getFirestore(app);

const elegido = leerArg('usuario');
const lista = elegido ? USUARIOS.filter(u => u.usuario === elegido.toLowerCase()) : USUARIOS;
if (!lista.length) { console.error(`Usuario desconocido: ${elegido}. Opciones: ${USUARIOS.map(u => u.usuario).join(', ')}`); process.exit(1); }

console.log(`${llave.project_id} (${ambiente}): contraseñas nuevas para ${lista.map(u => u.nombre).join(', ')}.`);
for (const u of lista) {
  const alias = await db.doc(`alias/${u.usuario}`).get();
  if (!alias.exists) { console.log(`  - ${u.nombre}: no existe en esta base (usa npm run crear-usuarios). Se omite.`); continue; }
  const { uid } = alias.data();
  let contrasena = process.env[`CONTRASENA_${u.rol.toUpperCase()}`];
  let error = contrasena ? validarContrasena(contrasena) : 'falta';
  while (error) {
    if (error !== 'falta') console.error(`  ${error}`);
    contrasena = await preguntar(`Contraseña nueva para ${u.nombre} (mínimo 8): `, true);
    const otra = await preguntar('Repítela: ', true);
    error = validarContrasena(contrasena, otra);
  }
  await auth.updateUser(uid, { password: contrasena, disabled: false });
  // Cierra las sesiones abiertas con la contraseña anterior y deja el perfil activo.
  await auth.revokeRefreshTokens(uid);
  await db.doc(`usuarios/${uid}`).set({ activo: true, contrasenaCambiada: Date.now(), contrasenaCambiadaPor: 'restablecer-contrasenas' }, { merge: true });
  console.log(`  ✓ ${u.nombre}`);
}
console.log('Listo. Entra con las contraseñas nuevas (las cajas abiertas pedirán entrar de nuevo).');
process.exit(0);
