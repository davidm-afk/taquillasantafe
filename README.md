# SkyZone POS · Sucursal Santa Fe

Punto de venta del parque: Taquilla, Cafetería, Eventos, kiosco de responsiva (waiver) y panel de Admin.
React 19 + Vite, con Firestore como base de datos. Se publica en Vercel.

## Ambientes

| | Producción (el negocio) | Pruebas |
|---|---|---|
| URL | https://szsantafe.vercel.app | https://szsantafe-git-develop-davidm-afks-projects.vercel.app |
| Rama | `main` | `develop` |
| Base de datos | Firebase `sky-zone-pos` | Firebase `sky-zone-pos-pruebas` |

- Cada `push` a `main` se publica **en producción** de inmediato. Nunca se sube nada directo a `main`.
- Los cambios se hacen en `develop` (o en una rama a partir de ella) y se prueban en la URL de pruebas.
- `npm run dev` y las vistas previas de Vercel usan la base de **pruebas** y muestran una franja naranja
  "AMBIENTE DE PRUEBAS". La versión y el commit aparecen en el login, la barra lateral y Admin.
- La configuración de cada ambiente está en `src/config/firebaseConfigs.js`.

## Comandos

```bash
npm install            # dependencias
npm run dev            # servidor local (base de pruebas)
npm test               # pruebas automáticas (cálculos de eventos, inventario, waiver)
npm run lint
npm run build

npm run respaldo                       # respalda producción a /respaldos (solo lee; fuera de git)
npm run copiar-a-pruebas               # copia el último respaldo a pruebas (anonimiza clientes)
npm run congelar-precios               # revisa qué eventos no tienen precio congelado (no escribe)
```

`respaldo` lee toda la base (cuenta en la cuota de Firestore): correrlo con el parque cerrado.
Los respaldos tienen datos personales: guardarlos en un lugar seguro.

## Estructura

```
src/
  config/        firebase.js (ambiente + caché sin conexión), firebaseConfigs.js, version.js
  context/       Auth, Caja, Productos (+ configuración de precios/listas), Cart, CuentasCompartidas
  data/          catálogos y lógica sin React: insumos (recetas, inventario), entradas, waiver, responsiva
  utils/         ventas (folios), abonos, conexion (modo sin internet), reporte de cierre en PDF
  components/    cobro, tickets, carrito, arqueo, cierre, inventario, teclado en pantalla, firma, columna de waivers
  pages/         Login, Taquilla, Cafetería, Eventos (+ eventos/: modales y calculos.js), Inventario, Admin, Waiver
scripts/         respaldo, copia a pruebas, congelar precios
tests/           pruebas con node:test (npm test)
```

## Datos en Firestore

| Colección | Qué guarda |
|---|---|
| `ventas` | Cada cobro. `folio` consecutivo por área (`T-`, `C-`, `E-`); `folioProvisional: true` si se cobró sin internet. En Taquilla: `cliente` o `sinWaiver`, hora de salida (`exitTimestamp`). Abonos de eventos: `reservacionId`, `abonoFolio`. |
| `contadores` | Último folio de cada área (`folio_Taquilla`, `folio_Cafeteria`, `folio_Eventos`). |
| `productos` | Catálogo (área, categoría, precio, duración/calcetas de entradas, imagen, receta de insumos). |
| `configuracion` | `precios` (pastel, comida de adultos, respaldo de paquetes), `listas` (vendedores), `inventario` (mínimos). |
| `reservaciones` | Eventos. `preciosCongelados` fija el precio al venderlo; `abonos` con `ventaId`. |
| `waivers` | Responsivas firmadas en el kiosco: adulto, menores, firma (PNG), versión. `estado`: pendiente → atendido / descartado. |
| `cuentasAbiertas` | Cuentas con nombre de Cafetería, compartidas entre cajas. |
| `inventario` | Un documento por día: inicial, entrada, merma, cortesía, venta, ajuste y final por insumo; `movimientos` (surtidos y conteos). |
| `cajas` | Apertura/cierre por área y día, con historial de `cierres` y `reaperturas`. |

El dinero de un evento se calcula en un solo lugar: `calcularDesglose` en `src/pages/eventos/calculos.js`.

## Lanzar a producción

Con el parque cerrado:

1. `npm run respaldo`
2. Unir `develop` a `main` y subir `main` (Vercel publica solo).
3. Si el lanzamiento incluye el precio congelado de eventos y todavía no se ha hecho:
   `npm run congelar-precios -- --ambiente produccion --aplicar --confirmo-produccion`
   (antes, sin `--aplicar`, confirma que ningún total cambia).
4. Recargar todas las cajas con Ctrl+F5 y verificar el número de versión.
5. Hacer una venta de prueba.

Para regresar a la versión anterior: en Vercel, *Instant Rollback* del despliegue previo.

## Pendientes conocidos

- **Seguridad:** no hay inicio de sesión real con Firebase y la base acepta lecturas y escrituras de
  cualquiera; las contraseñas están en `src/data/users.js` y el repositorio es público. Antes de usar el
  waiver con datos reales de clientes y menores se recomienda hacer la fase de seguridad (usuarios por
  persona, Firebase Auth, reglas por rol, repositorio privado) y agregar el aviso de privacidad.
- El kiosco de waiver necesita un navegador moderno; en Windows XP se recomienda Supermium.
