// Pruebas de los usuarios por área (src/data/usuarios.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { USUARIOS, ROLES, normalizarUsuario, validarContrasena, correoDeCuenta, rutaDeRol, esPersonal, mensajeErrorAuth, generarLlaveKiosco, enlaceKiosco, LARGO_LLAVE_KIOSCO } from '../src/data/usuarios.js';

test('usuarios: los mismos 5 de siempre, uno por área, sin contraseñas en el código', () => {
  assert.deepEqual(USUARIOS.map(u => u.nombre), ['Taquilla', 'Cafeteria', 'Eventos', 'Admin', 'Waiver']);
  assert.deepEqual(ROLES, ['Taquilla', 'Cafeteria', 'Eventos', 'Admin', 'Waiver']);
  USUARIOS.forEach(u => {
    assert.equal(Object.keys(u).sort().join(','), 'nombre,rol,usuario');
    assert.ok(rutaDeRol(u.rol) !== '/');
  });
  assert.equal(normalizarUsuario(' Taquilla '), 'taquilla');
});

test('contraseñas y cuentas', () => {
  assert.ok(validarContrasena('segura123', 'segura124').includes('no coinciden'));
  assert.ok(validarContrasena('corta'));
  assert.equal(validarContrasena('segura123', 'segura123'), '');
  assert.notEqual(correoDeCuenta('taquilla', 1), correoDeCuenta('taquilla', 2));
  assert.ok(esPersonal({ rol: 'Eventos' }));
  assert.ok(!esPersonal({ rol: 'Waiver' }));
  assert.ok(!esPersonal(null));
  assert.equal(mensajeErrorAuth('auth/invalid-credential'), 'Contraseña incorrecta.');
});

test('enlace del kiosco: llave larga sin caracteres confusos y enlace a #/kiosco', () => {
  const llave = generarLlaveKiosco();
  assert.equal(llave.length, LARGO_LLAVE_KIOSCO);
  assert.match(llave, /^[A-HJ-NP-Za-km-z2-9]+$/);
  assert.notEqual(generarLlaveKiosco(), llave);
  assert.equal(validarContrasena(llave), '', 'sirve como contraseña');
  assert.equal(enlaceKiosco('https://szsantafe.vercel.app/#/admin/contrasenas', 'Abc23'), 'https://szsantafe.vercel.app/#/kiosco?llave=Abc23');
});
