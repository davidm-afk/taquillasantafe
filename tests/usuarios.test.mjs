// Pruebas de los usuarios por persona (src/data/usuarios.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizarUsuario, usuarioValido, validarNuevoUsuario, validarContrasena, correoDeCuenta, rutaDeRol, esPersonal, mensajeErrorAuth } from '../src/data/usuarios.js';

test('usuario: se normaliza y se valida', () => {
  assert.equal(normalizarUsuario('  Ana López '), 'ana.lopez');
  assert.equal(normalizarUsuario('JUAN_P'), 'juan_p');
  assert.ok(usuarioValido('ana.lopez'));
  assert.ok(!usuarioValido('ab'));
  assert.ok(!usuarioValido('ana@lopez'));
  assert.ok(!usuarioValido('.ana'));
});

test('alta: valida nombre, usuario, área y contraseña', () => {
  const ok = validarNuevoUsuario({ nombre: ' Ana  López ', usuario: 'Ana.Lopez', rol: 'Taquilla', contrasena: 'segura123', confirmacion: 'segura123' });
  assert.deepEqual(ok.errores, {});
  assert.deepEqual(ok.datos, { nombre: 'Ana López', usuario: 'ana.lopez', rol: 'Taquilla' });
  const mal = validarNuevoUsuario({ nombre: 'A', usuario: 'a', rol: 'Jefe', contrasena: '123', confirmacion: '123' });
  assert.deepEqual(Object.keys(mal.errores).sort(), ['contrasena', 'nombre', 'rol', 'usuario']);
  assert.ok(validarContrasena('segura123', 'segura124').includes('no coinciden'));
  assert.equal(validarContrasena('segura123'), '');
});

test('cuentas: correo interno único por cuenta y ruta por área', () => {
  assert.notEqual(correoDeCuenta('ana', 1), correoDeCuenta('ana', 2));
  assert.ok(correoDeCuenta('ana', 1).startsWith('ana.'));
  assert.equal(rutaDeRol('Cafeteria'), '/cafeteria');
  assert.equal(rutaDeRol('Waiver'), '/waiver');
  assert.equal(rutaDeRol('Otro'), '/');
  assert.ok(esPersonal({ rol: 'Eventos' }));
  assert.ok(!esPersonal({ rol: 'Waiver' }));
  assert.ok(!esPersonal(null));
  assert.equal(mensajeErrorAuth('auth/invalid-credential'), 'Usuario o contraseña incorrectos.');
});
