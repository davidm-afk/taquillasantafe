# Guía del Administrador · SkyZone POS Santa Fe

Cómo funciona el sistema completo y qué hace el usuario **Admin**: revisar ventas y el aforo, administrar productos y precios, consultar las responsivas (waivers) y cambiar contraseñas.

> Las capturas son de la versión de pruebas, con datos de ejemplo. En el sistema real verás tus propios datos.

---

## 1. El sistema en una página

El punto de venta tiene **cinco usuarios**, uno por área. Cada caja entra con el usuario de su área:

| Usuario | Para qué sirve | Pantalla |
|---|---|---|
| **Taquilla** | Vender entradas y adicionales; cobrar a los clientes que firmaron la responsiva | Taquilla |
| **Cafetería** | Vender alimentos y bebidas; cuentas abiertas por mesa | Cafetería |
| **Eventos** | Reservaciones de fiestas, abonos y cobranza | Eventos & Fiestas |
| **Waiver** | Kiosco táctil donde el cliente se registra y firma la responsiva | Registro y responsiva |
| **Admin** | Todo lo anterior se revisa aquí: ventas, productos, waivers y contraseñas | Resumen de ventas |

Cómo se conecta todo:

1. El cliente se registra y firma en el **kiosco** (usuario Waiver).
2. Aparece en la columna **Clientes registrados** de Taquilla. Taquilla le cobra y el ticket sale a su nombre, con la **hora de salida** en grande.
3. Cada venta (Taquilla, Cafetería y abonos de Eventos) recibe un **folio consecutivo**: `T-000123`, `C-000045`, `E-000012`.
4. Las ventas de Cafetería **descuentan inventario** solas, según la receta de cada producto.
5. Admin ve todo en tiempo real: lo cobrado por caja y la **tabla de ventas por concepto** de cada día. Ya no hay que cerrar las cajas.

**Versión:** abajo a la izquierda de cada caja aparece la versión del sistema (por ejemplo `v1.3.0`). Después de una actualización, todas las cajas deben mostrar la misma; si alguna no, recárgala con **Ctrl + F5**.

---

## 2. Entrar y salir

![Pantalla de inicio de sesión](img/01-login.png)

1. En **Usuario** elige **Admin (Admin)**.
2. Escribe la contraseña y presiona **Entrar al sistema**.
3. Para salir, usa **Salir** (arriba a la derecha del panel).

- La sesión queda abierta en esa computadora aunque se cierre el navegador. **Cierra sesión** si dejas la computadora.
- Para entrar se necesita internet.
- Si la contraseña es incorrecta varias veces seguidas, el sistema pide esperar unos minutos.

---

## 3. Panel de Admin (Resumen de ventas)

![Panel de Admin](img/admin-panel.png)

Arriba están los botones de las otras secciones de Admin:

- **📦 Inventario de Artículos:** productos y precios (sección 5).
- **📊 Métricas:** gráficas de ventas, productos más vendidos y utilidad (sección 8).
- **🛒 Compras:** costos de insumos, margen, proveedores y pedidos (sección 9).
- **📝 Waiver:** registros de la responsiva (sección 7).
- **🎫 Pases anuales:** pases registrados y sus visitas (sección 10).
- **🔑 Contraseñas:** contraseñas de cada usuario (sección 11).

### Aforo en este momento

Cuántas personas hay dentro del parque, de un máximo de **250**: saltadores, no saltadores (**NO SALTADOR** y **APOYO**) y personas de las **fiestas en curso**. También dice cuántos salen en los próximos 30 minutos.

- **Verde:** normal. **Amarillo:** 90 % o más (225 personas). **Rojo:** lleno.
- Es solo un aviso de colores: **nunca impide vender**.
- Taquilla ve el mismo número en el botón **👥 Aforo**.

### Cajas del día

Cada área tiene su tarjeta (**Caja Taquilla**, **Caja Cafetería**, **Caja Eventos**) con lo cobrado ese día por forma de pago: efectivo, AMEX, VISA, MASTERCARD, transferencia y link de pago/CLIP.

### Ganancias globales del día

Suma de las tres áreas por forma de pago y el **gran total del día**.

### Fecha y área

Debajo eliges la **fecha** y el **área** que quieres revisar. Se muestran:

- **Taquilla:** entradas vendidas, adicionales, calcetas por talla e **Invitados activos** (quién sigue dentro del parque y a qué hora sale).
- **Cafetería:** artículos vendidos.
- **Ventas por concepto** (Taquilla y Cafetería): ver la sección 4.
- **Registro de ventas del día:** cada venta con su folio, cajero, detalle completo (todo lo que se vendió, por ejemplo `2x MEDIUM · 1x Locker`), forma de pago y total.
- En **Eventos**, el detalle dice qué fue el cobro, de quién y para qué fiesta: `Anticipo · Laura Méndez · Evento 12/12/26`.

![Registro de ventas](img/admin-ventas.png)

### Editar o borrar una venta

- **✏️ Editar** (Taquilla y Cafetería) muestra la venta **por renglones**: concepto, cantidad y precio. El total se calcula solo. Para un descuento agrega un renglón con precio negativo. También se corrige el cajero, la forma de pago (efectivo, tarjeta con su marca o pago mixto) y la hora de salida.
- En pago **mixto** escribes el efectivo y la tarjeta se calcula sola (total − efectivo).
- **🗑️ Borrar** elimina la venta. Si era un abono de Eventos, también se quita de la reservación.

![Editar una venta](img/admin-editar-venta.png)

> Borrar no se puede deshacer. Úsalo solo para ventas registradas por error.

---

## 4. Ventas por concepto

En **Taquilla** y **Cafetería**, debajo de las cajas, la tabla **Ventas por concepto** junta lo vendido en el día:

![Ventas por concepto](img/admin-conceptos.png)

| Columna | Qué es |
|---|---|
| **Concepto** | El producto o entrada. Se juntan aunque estén escritos distinto (`Locker` y `LOCKER` son uno). Las **SkySocks** de todas las tallas van en un solo renglón. |
| **Cantidad** | Piezas vendidas. |
| **Precio individual** | Precio de una pieza. Queda vacío si se vendió a precios distintos (por ejemplo, un locker a $50 y otro a $80). |
| **Total** | Lo cobrado por ese concepto. |
| **Subtotal** e **IVA** | El total sin IVA (total ÷ 1.16) y el IVA (total − subtotal). |

- **Descuentos y ajustes:** renglón con la diferencia de ventas cuyo total se cambió a mano. Gracias a él la tabla **siempre suma lo mismo que lo cobrado**; abajo aparece ✓ cuando cuadra.
- Toca un concepto para ver **sus ventas** (folio, hora, cajero y total).
- **Exportar a Excel** descarga la tabla.

---

## 5. Productos y precios (Inventario de Artículos)

![Inventario de Artículos](img/admin-articulos.png)

Pestañas **Taquilla**, **Cafetería**, **Eventos** y **⚙️ Configuración**.

- **➕ Agregar Artículo** crea un producto nuevo en el área elegida.
- En cada producto: el lápiz lo **edita**; el ojo lo **oculta** o lo vuelve a **activar** (oculto no aparece en la caja, pero no se borra); el bote lo **elimina**.
- En la pestaña Eventos, **Ordenar Paquetes** cambia el orden en que aparecen al crear una reservación.

Al editar un producto:

![Editar un artículo](img/admin-articulo-editar.png)

- **Nombre, descripción, categoría y precio.** No se permiten dos productos con el mismo nombre en un área.
- **Precio abierto:** la caja escribe el precio en cada venta (por ejemplo, un pastel especial).
- **Entradas de Taquilla:** **duración** (minutos de salto, para calcular la hora de salida) y **calcetas incluidas**. Sin duración, la entrada se considera sin límite (como SKY PASS).
- **Costo por unidad (opcional):** lo que te cuesta el producto, para los que no tienen receta (por ejemplo, entradas o calcetas). Se usa en Métricas para calcular la utilidad.
- **Imagen** del producto.
- **Receta (Cafetería):** qué insumos descuenta del inventario cada venta. Por ejemplo, Hamburguesa = pan + carne + queso. Un producto sin receta no descuenta nada.

### ⚙️ Configuración

![Configuración de precios](img/admin-configuracion.png)

- **Precios de eventos** que no son paquetes del catálogo: pastel (chico, grande, rectangular), comida de adultos por persona, paquetes de tacos y precios de respaldo de VIP y Platinum.
- **Vendedores de eventos:** la lista que aparece al crear una reservación.

> Los cambios de precio solo aplican a **reservaciones nuevas**. Las ya vendidas conservan el precio con el que se vendieron.

---

## 6. Cómo trabaja cada área (resumen)

El detalle para el personal está en la **Guía de cajeros**. Lo que Admin debe saber:

### Taquilla

- **Clientes registrados:** columna derecha con quienes firmaron la responsiva hoy y aún no pagan, en orden de llegada.
- **🔍 Buscar cliente:** si el cliente ya vino otro día, se busca por nombre, apellidos, nombre de un niño o celular, y se le vende **sin que vuelva a firmar**. Cada venta cuenta como una visita.
- Si no hay cliente elegido, el sistema pregunta y permite **Vender sin cliente registrado**.
- **Hora de salida:** se sugiere según la duración de la entrada, el cajero la puede cambiar, y se imprime en grande en el ticket. Nunca pasa de las **9:00 pm** (cierre). **SKY PASS** siempre sale a las 9:00 pm; **APOYO** y **NO SALTADOR** salen a la misma hora que el niño que acompañan.
- **Producto con precio abierto** (Locker, Maquillaje): aparece una ventana para escribir el precio.

### Cafetería

- **Cuentas abiertas** (mesas o clientes) guardadas en el sistema: se ven en todas las cajas de cafetería y no se pierden si se recarga la página.
- El número rojo o verde en cada producto es la **existencia en inventario**.

### Eventos

- **Crear reservación** en pestañas: cliente, evento, comida, horas y extras.
- **Abonar:** cada pago recibe folio `E-…`, se guarda con la **hora real** en que se registró y entra a lo cobrado de la caja de Eventos. El sistema le pone el tipo solo: **Anticipo** (el primer pago), **Abono** (los siguientes) o **Liquidado** (el pago que deja el saldo en $0, cualquier día).
- El ticket del abono incluye el **vendedor** del evento.
- **💬 Cobranza:** eventos con saldo y botón de **WhatsApp** con el recordatorio listo para enviar.
- **📲 Recordatorios:** fiestas de mañana, hoy o pasado mañana. Por cada una: **WhatsApp** con el recordatorio y **📄 Enviar ficha PDF** con los datos de la reservación. Queda anotado cuándo se envió.
- Los mensajes de Cobranza, Recordatorios y Cumpleaños se editan con **✏️ Editar mensaje** y se guardan para todas las cajas.
- **📜 Contrato:** contrato PROFECO lleno con los datos de la reservación, listo para imprimir o guardar en PDF (ver abajo).

### Contrato PROFECO

- Cada reservación recibe un **número de contrato** (`C-0001`, `C-0002`…) la primera vez que se abre. Ese número no cambia.
- Se llenan solos: cliente, fecha y horario del evento, personas (saltadores + adultos en la cláusula; solo saltadores en el anexo), paquete y precio por persona, anticipo (todo lo pagado hasta hoy), resta (saldo), menú contratado, bienes (uso de inmueble y pares de Skysocks) y servicio (**Fiesta infantil** o **Grupo de salto**).
- Precios fijos del anexo: invitado extra **$380** (VIP y Platinum: su precio por persona) y hora adicional **$1,000**.
- Quedan **en blanco** para llenarse a mano: datos de persona física o moral, nacionalidad, domicilio con C.P., casillas sí/no y firmas.
- Si el navegador bloquea la ventana nueva, permite las ventanas emergentes para el sistema y vuelve a tocar **📜 Contrato**.

### Inventario

- **Registrar surtido** cuando llega mercancía, **Conteo físico** para ajustar a lo que realmente hay y **Mínimos** para el aviso "Por agotarse".

### Kiosco de responsiva (usuario Waiver)

- El cliente captura sus datos con teclado en pantalla, registra a sus menores, lee la responsiva completa y firma con el dedo.
- Si alguien lo deja a medias, se borra solo a los 3 minutos.
- Para salir del modo kiosco: tocar el logo **5 veces seguidas**.

---

## 7. Registros Waiver

![Registros Waiver](img/admin-waiver.png)

Es el **concentrado de responsivas** firmadas en el kiosco: una fila por menor, con los datos del responsable.

- **Desde / Hasta:** fechas de registro a consultar (por defecto, hoy).
- **Buscar en la tabla:** filtra por nombre, correo o teléfono.
- **En verde:** quien cumple años **en el mes actual** (niños y adultos).
- Arriba a la derecha: número de registros, personas y cumpleañeros.
- **Ver:** muestra la **firma**, la fecha y hora en que firmó, y cuántas visitas ha pagado.
- **Exportar a Excel:** descarga la tabla tal como la estás viendo.

### Cumpleaños del mes

**🎂 Cumpleaños de [mes]** muestra **todos** los registros (de cualquier fecha) que tienen a alguien que cumple años este mes. Sirve para ofrecer fiestas de cumpleaños.

- Junto a cada niño que cumple años hay un botón de **WhatsApp** con un mensaje de felicitación e invitación listo para enviar.
- Al enviarlo queda marcado como **Contactado** (con la fecha), para no escribirle dos veces.
- El filtro **Sin contactar** deja solo a quienes falta escribirles.
- **✏️ Mensaje** cambia el texto para todos.

![Cumpleaños del mes](img/admin-waiver-cumpleanos.png)

![Firma de una responsiva](img/admin-waiver-firma.png)

> Estos registros tienen datos personales de clientes y de menores. No los compartas fuera del negocio y guarda con cuidado los archivos exportados.

---

## 8. Métricas

![Métricas](img/admin-metricas.png)

Gráficas de las ventas de **las 3 cajas** (o de una sola).

- **Periodo:** Hoy, Últimos 7 días, Este mes, Mes pasado, Últimos 3 meses, Este año, o fechas a elegir.
- **Caja:** Las 3 cajas, Taquilla, Cafetería o Eventos.
- **Indicadores:** ventas, tickets, ticket promedio (con el cambio contra el periodo anterior de la misma duración), utilidad estimada y margen.
- **Resumen en palabras:** mejor día, día de la semana que más vende, hora pico y producto con más ingresos.
- **Ventas por día**, **Días de mayor venta** (promedio por día de la semana), **Horas pico**, **Ventas por caja**, **Top 10 productos** (por ingresos o por unidades) y **Formas de pago**. Pasa el mouse sobre una barra para ver el valor; **Ver tabla** muestra los números.
- **Utilidad por producto:** vendidos, ingresos, costo, utilidad y margen de cada producto.
- **Exportar a Excel** descarga la utilidad por producto y las ventas por día.

![Gráficas de métricas](img/admin-metricas-graficas.png)

Cómo se calcula:

- El **costo** sale de la receta de cada producto con los costos de los insumos (sección 9), o del costo por unidad capturado en el producto. Los productos **sin costo** no cuentan en la utilidad; el indicador de Margen dice qué parte de las ventas tiene costo.
- **Eventos** cuenta los abonos cobrados en el periodo.
- Para no gastar lecturas de Firebase, cada día cerrado se guarda resumido. Si corriges ventas de días anteriores, el sistema lo vuelve a calcular solo; **Recalcular** lo fuerza.

---

## 9. Compras y costos

### Costos de insumos

![Costos de insumos](img/admin-compras-costos.png)

Escribe lo que te cuesta **una unidad** de cada insumo (la misma unidad del inventario) y presiona **Guardar costos**. Con eso el sistema calcula el costo de cada producto según su receta.

### Margen por producto

![Margen por producto](img/admin-compras-margen.png)

Para cada producto de Cafetería y Taquilla: precio, costo, utilidad y margen, del más bajo al más alto. ⚠️ marca los que dejan menos de 30%. "Falta" significa que el producto no tiene receta con costo ni costo capturado.

### Proveedores

Da de alta a cada proveedor: nombre, contacto, celular (para WhatsApp), correo, notas y **qué insumos surte**.

### Pedidos

![Nuevo pedido](img/admin-compras-pedido.png)

1. **Nuevo pedido** y elige el proveedor.
2. **✨ Sugerir lo que falta** agrega los insumos de ese proveedor que están en su mínimo o debajo, con la cantidad para llegar al doble del mínimo. También puedes agregar insumos a mano.
3. Revisa cantidades y costos y presiona **Guardar y enviar por WhatsApp**: se abre el chat del proveedor con el pedido escrito. También puedes **Guardar borrador**.
4. Cuando llegue la mercancía: **📥 Recibir**, corrige lo que realmente llegó y su precio, y **Confirmar recepción**. Se suma al inventario de hoy y se actualiza el costo de cada insumo.

> Para que la sugerencia funcione, define los **mínimos** en Inventario › ⚙️ Mínimos.

---

## 10. Pases anuales

Los pases se registran en Taquilla **la primera vez que el titular viene a saltar** (escaneando su QR, con su folio o capturando sus datos). Cada visita queda como venta de $0 con ticket y hora de salida, así que aparece en Invitados activos y en el registro de ventas sin cambiar el dinero cobrado.

![Pases anuales](img/admin-pases.png)

- **Indicadores:** pases registrados, vigentes, que vencen en 30 días, vencidos y visitas del mes.
- **Filtros:** Todos, Vigentes, Vencen en 30 días, Vencidos, Cancelados, y buscador por nombre, folio o celular.
- **Ver:** datos del pase y su **historial de visitas** (fecha, ticket, hora de salida y cajero). Aquí puedes corregir datos, **cancelar** el pase (ya no deja registrar visitas) o **reactivarlo**.
- **Exportar a Excel** la lista que estás viendo.

![Detalle de un pase](img/admin-pase-detalle.png)

Reglas que aplica Taquilla:

- Una visita por día. La segunda la autoriza Admin con su contraseña (queda registrado quién autorizó).
- No deja registrar visitas de pases vencidos, cancelados o que todavía no inician.
- Avisa si los datos del QR no coinciden con lo registrado o si el pase es de otra sucursal.

---

## 11. Contraseñas

![Contraseñas](img/admin-contrasenas.png)

Las contraseñas **ya no están escritas en el sistema**: solo las conoce quien las usa, y solo Admin las cambia.

- **Cambiar contraseña** de Taquilla, Cafetería o Eventos: escribe la nueva dos veces (mínimo 8 caracteres). Las cajas que tenían la sesión abierta con ese usuario **piden la contraseña nueva**.
- **Tu propia contraseña (Admin):** pide la actual y la nueva.
- **Waiver** no usa una contraseña que alguien escriba: usa el **🔗 Enlace del kiosco** (abajo).

> **Guarda las contraseñas en un lugar seguro.** Si se pierde la de Admin, solo se recupera desde la computadora del sistema con la llave del proyecto de Firebase (`npm run restablecer-contrasenas`, ver README).

### Enlace del kiosco (máquinas de responsiva)

Las máquinas del kiosco entran solas, sin contraseña, con un enlace especial:

1. Admin › 🔑 Contraseñas › Waiver › **🔗 Enlace del kiosco** › **Generar enlace** › **Copiar enlace**.
2. En cada máquina del kiosco, crea un acceso directo que abra el navegador en modo kiosco (pantalla completa, sin barras) con ese enlace:
   - Clic derecho en el escritorio › **Nuevo › Acceso directo**.
   - En la ubicación escribe la ruta del navegador, `--kiosk` y el enlace entre comillas. Por ejemplo:
     `"C:Program FilesGoogleChromeApplicationchrome.exe" --kiosk "https://szsantafe.vercel.app/#/kiosco?llave=…"`
     (la ruta del navegador se ve con clic derecho en su ícono › Propiedades › Destino; en Windows XP usa la de Supermium).
   - Nómbralo "Kiosco Sky Zone".
3. Para que abra al encender, copia ese acceso directo a la carpeta de **Inicio** de Windows:
   - Windows 10/11: tecla Windows + R, escribe `shell:startup` y pega ahí el acceso directo.
   - Windows XP: Inicio › Todos los programas › clic derecho en **Inicio** › Abrir, y pega ahí el acceso directo.
4. Para que no pida contraseña de Windows al encender, la cuenta de Windows de esa máquina debe entrar sola (sin contraseña o con inicio de sesión automático).

Al encender, la máquina abre el kiosco y entra sola; si todavía no hay internet, espera y reintenta cada 10 segundos.

- Para salir del modo kiosco: tocar el logo 5 veces (cierra la sesión) y luego **Alt + F4** para cerrar el navegador.
- **Generar enlace nuevo** invalida el anterior: úsalo si el enlace se filtró, y vuelve a ponerlo en las máquinas.
- Si una máquina muestra "El enlace del kiosco ya no es válido", es que se generó uno nuevo: actualiza su acceso directo.

Cuándo cambiarlas:

- Cuando alguien que la conocía deja de trabajar en el parque.
- Si sospechas que alguien más la conoce.
- Como costumbre, cada pocos meses.

> El **arqueo de caja** en Taquilla, Cafetería y Eventos pide la contraseña de Admin. No la compartas con los cajeros; escríbela tú cuando haga falta.

---

## 12. Arqueo de caja

En cualquier momento del día, en Taquilla, Cafetería o Eventos:

1. El cajero presiona **Arqueo de Caja**.
2. **Admin escribe su contraseña** en la ventana de autorización.
3. Se compara lo **registrado en el sistema** contra lo **contado** (efectivo y terminal) y se imprime un ticket con la diferencia.

![Autorización de arqueo](img/07-taquilla-arqueo.png)

---

## 13. Sin internet

Si se cae el internet:

- Aparece la franja roja **SIN CONEXIÓN** y las cajas **siguen cobrando**.
- Los tickets salen con folio provisional (`T-SC-…`); en Admin se ven igual que las demás ventas.
- Al volver la conexión, aparece la franja azul **"Subiendo ventas…"** y todo se sube solo.
- **No cierres el navegador** de una caja mientras esté la franja azul.
- Sin internet **no se puede iniciar sesión** ni hacer el arqueo. Una caja que ya estaba dentro puede seguir trabajando.

---

## 14. Problemas frecuentes

| Qué pasa | Qué hacer |
|---|---|
| "Contraseña incorrecta" | Revisa mayúsculas y que elegiste el usuario correcto. Si nadie la recuerda, Admin asigna una nueva en Contraseñas. |
| "Demasiados intentos" | Espera unos minutos y vuelve a intentar. |
| Una caja muestra otra versión | Recárgala con **Ctrl + F5**. |
| Un cliente firmó y no aparece en Taquilla | Revisa que el kiosco haya mostrado "¡Listo!". Si se registró otro día, búscalo con **🔍 Buscar cliente**. |
| No puedo cerrar la caja | La fecha del panel debe ser hoy. |
| Me equivoqué de forma de pago | **✏️ Editar** en el registro de ventas. |
| Se cobró dos veces | **🗑️ Borrar** la venta repetida. |
| El inventario sale negativo | Falta registrar surtidos. Haz un **Conteo físico** para dejarlo en lo real. |
| Un producto sale "sin costo" en Métricas | Captura el costo de sus insumos en Compras, o su costo por unidad en Inventario de Artículos. |
| Corregí una venta vieja y Métricas no cambia | Presiona **Recalcular**. |
| La cámara no abre para escanear el pase | Permite la cámara en el navegador (ícono del candado junto a la dirección) o usa el folio o el nombre. |
| La pantalla dice "Cargando..." mucho tiempo | Revisa el internet y recarga la página. |
