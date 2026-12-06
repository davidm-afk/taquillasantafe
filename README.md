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
npm run crear-usuarios                 # crea las cuentas de los 5 usuarios en una base nueva
npm run restablecer-contrasenas        # contraseñas nuevas si nadie recuerda la de Admin (necesita la llave)
npm run actualizar-waivers             # pone al día responsivas viejas (búsqueda, firma aparte)
npm run guias-pdf                      # vuelve a generar los PDF de docs/guias (necesita Chrome)
```

**Guías para el personal** (con capturas): `docs/guias/Guia_Cajeros` y `docs/guias/Guia_Administrador`,
en .md y .pdf.

Los scripts piden el usuario y la contraseña de un Admin (o toman `SKYZONE_USUARIO` y
`SKYZONE_CONTRASENA`), porque con las reglas de seguridad la base rechaza a quien no tenga sesión.
`respaldo` lee toda la base (cuenta en la cuota de Firestore): correrlo con el parque cerrado.
Los respaldos tienen datos personales: guardarlos en un lugar seguro.

## Usuarios y seguridad

- Hay un usuario por área, como siempre: **Taquilla, Cafetería, Eventos, Admin y Waiver** (kiosco de
  responsiva). La lista está en `src/data/usuarios.js`, **sin contraseñas**: las guarda Firebase
  Authentication (proveedor Correo/contraseña).
- Cada usuario tiene su perfil en `usuarios/{uid}` (nombre, rol, activo) y `alias/{usuario}` dice a
  qué cuenta corresponde. Las cuentas de una base nueva se crean con `npm run crear-usuarios`.
- Admin cambia las contraseñas en **Admin › Contraseñas**. Firebase solo deja cambiar la contraseña
  de otra cuenta desde un servidor de pago, así que la app crea una cuenta nueva para ese usuario y
  desactiva la anterior (`reemplazadoPor`); las cajas con la sesión abierta vuelven a pedir contraseña.
- El arqueo sigue pidiendo la contraseña de Admin (se verifica con Firebase, necesita internet).
- **Reglas de la base:** `firestore.rules`. Se publican a mano en la consola de Firebase
  (Firestore Database › Reglas). Sin sesión no se lee ni escribe nada; el kiosco solo puede crear
  responsivas nuevas; datos de clientes solo para Taquilla y Admin; firmas solo para Admin.

## Estructura

```
src/
  config/        firebase.js (ambiente + caché sin conexión), firebaseConfigs.js, version.js
  context/       Auth, Caja, Productos (+ configuración de precios/listas), Cart, CuentasCompartidas
  data/          catálogos y lógica sin React: insumos (recetas, inventario), entradas, waiver, responsiva, usuarios
  utils/         ventas (folios), abonos, usuarios (sesión, contraseñas), conexion (sin internet), PDF de cierre
  components/    cobro, tickets, carrito, arqueo, cierre, inventario, teclado en pantalla, firma, columna de waivers
  pages/         Login, Taquilla, Cafetería, Eventos (+ eventos/: modales y calculos.js), Inventario,
                 Admin (+ AdminContrasenas, AdminWaivers, AdminInventario), Waiver (kiosco)
scripts/         respaldo, copia a pruebas, congelar precios, crear usuario, actualizar waivers
firestore.rules  reglas de seguridad de la base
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
| `waivers` | Responsivas firmadas en el kiosco: adulto (con género), menores, versión. `estado`: pendiente → atendido / descartado. `busqueda` (inicios de nombres y celular, para buscar al cliente otro día), `mesesCumple`, `visitas`. |
| `waiverFirmas` | La firma (PNG) de cada responsiva, con el mismo id. Solo Admin la ve. |
| `usuarios` / `alias` | Perfil de cada uno de los 5 usuarios (nombre, rol, activo) y usuario → cuenta. |
| `publico` | Solo para saber si hay conexión con el servidor (se lee sin sesión). |
| `resumenesDiarios` | Resumen de cada día cerrado para Métricas (un día = una lectura). Se borra solo si se edita o elimina una venta de ese día. |
| `pases` / `visitasPase` | Pases anuales (id = folio del pase) y cada visita registrada (mismo id que su venta de $0). |
| `proveedores` / `pedidos` | Compras: proveedores con los insumos que surten y pedidos (borrador → enviado → recibido). |

`configuracion/costos` guarda el costo por unidad de cada insumo; con las recetas da el costo de cada producto.
| `cuentasAbiertas` | Cuentas con nombre de Cafetería, compartidas entre cajas. |
| `inventario` | Un documento por día: inicial, entrada, merma, cortesía, venta, ajuste y final por insumo; `movimientos` (surtidos y conteos). |
| `cajas` | Apertura/cierre por área y día, con historial de `cierres` y `reaperturas`. |

El dinero de un evento se calcula en un solo lugar: `calcularDesglose` en `src/pages/eventos/calculos.js`.

## Lanzar a producción

Con el parque cerrado:

1. `npm run respaldo`
2. En la consola de Firebase de **sky-zone-pos**: Authentication › Comenzar › Correo/contraseña › Activar.
3. `npm run crear-usuarios -- --ambiente produccion --confirmo-produccion` (pide la contraseña de
   cada uno de los 5 usuarios; antes de publicar las reglas).
4. Unir `develop` a `main` y subir `main` (Vercel publica solo).
3. Si el lanzamiento incluye el precio congelado de eventos y todavía no se ha hecho:
   `npm run congelar-precios -- --ambiente produccion --aplicar --confirmo-produccion`
   (antes, sin `--aplicar`, confirma que ningún total cambia).
5. Recargar todas las cajas con Ctrl+F5, verificar el número de versión y entrar en cada una con
   su usuario y la contraseña nueva. Hacer una venta de prueba.
6. Ya con todas las cajas en la versión nueva: publicar `firestore.rules` en la consola de Firebase
   de producción (Firestore Database › Reglas) y repetir la venta de prueba.

Para regresar a la versión anterior: en Vercel, *Instant Rollback* del despliegue previo.

## Pendientes conocidos

- Hacer **privado** el repositorio de GitHub (las contraseñas viejas siguen en su historial; ya no
  sirven, pero el código no tiene por qué ser público). Vercel sigue publicando igual.
- Falta el **aviso de privacidad** para el kiosco de waiver (lo redacta el negocio).
- El kiosco de waiver necesita un navegador moderno; en Windows XP se recomienda Supermium.
- Iniciar sesión necesita internet (una sesión ya abierta sigue funcionando sin conexión).
