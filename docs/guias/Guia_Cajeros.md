# Guía de Cajeros · SkyZone POS Santa Fe

Cómo usar el sistema en cada área: **Taquilla**, **kiosco de responsiva (Waiver)**, **Cafetería** y **Eventos**, más el **inventario**.

> Las capturas son de la versión de pruebas, con datos de ejemplo.

---

## 1. Antes de empezar

> **Avisos del sistema:** los mensajes, confirmaciones ("¿Seguro que…?") y preguntas aparecen en una ventana con el estilo del sistema, en medio de la pantalla. Lee el mensaje y toca el botón que corresponda.

### Entrar

![Inicio de sesión](img/01-login.png)

1. En **Usuario** elige tu área: **Taquilla**, **Cafeteria**, **Eventos** o **Waiver** (kiosco).
2. Escribe la contraseña del área y presiona **Entrar al sistema**.
3. Se abre la pantalla de tu área.

- Las contraseñas las da y las cambia **Administración**. No las anotes en la caja ni las compartas.
- Si te dice "Contraseña incorrecta", revisa que elegiste tu área y las mayúsculas.
- Para entrar se necesita internet.

### Salir

Botón rojo de la flecha, abajo a la izquierda. Si la computadora se queda sola, **cierra sesión**.

### La barra de la izquierda

- 🏠 **Inicio:** regresa a la pantalla de tu área.
- 📦 **Inventario:** existencias del día (Taquilla y Cafetería).
- 🌙 **Modo oscuro** o claro.
- Abajo: la **versión** del sistema, tu área y el botón para salir.

### Si se va el internet

- Aparece una franja roja **SIN CONEXIÓN**. **Puedes seguir cobrando** normalmente.
- El ticket sale con folio provisional (`T-SC-…`).
- Cuando vuelve el internet aparece la franja azul **"Subiendo ventas…"**. **No cierres el navegador** hasta que desaparezca.

---

## 2. Taquilla

![Pantalla de Taquilla](img/02-taquilla.png)

La pantalla tiene tres partes:

- **Izquierda:** entradas y adicionales. Arriba, el buscador, **👥 Aforo**, **Reimprimir Ticket**, **Arqueo de Caja** y la hora.
- **Centro:** el **carrito** con lo que vas a cobrar.
- **Derecha:** **Clientes registrados**, quienes firmaron la responsiva en el kiosco y están esperando pagar, en orden de llegada.

### Vender a un cliente registrado

1. Toca al cliente que tienes enfrente en la columna **Clientes registrados**. Queda marcado: **✔ Seleccionado para la venta**.
2. Agrega las entradas y adicionales con **Agregar** (y **+ / −** para la cantidad).
3. Presiona **COMPLETAR ORDEN**.

Cada tarjeta de cliente muestra sus menores y la hora en que se registró. La **✕** lo quita de la lista (por ejemplo, si se fue sin pagar).

### El cliente ya vino otro día

**No tiene que volver a firmar.**

1. Toca **🔍 Buscar cliente**.
2. Escribe su nombre, apellidos, el nombre de uno de sus niños o su celular. Basta con el inicio de cada palabra: "mari tor" encuentra a "Mariana Torres".
3. Toca **Venderle**.

![Buscar cliente](img/03-taquilla-buscar.png)

> Si trae a un menor que no registró la primera vez, debe hacer un registro nuevo en el kiosco.

### Vender sin cliente registrado

Si presionas **COMPLETAR ORDEN** sin elegir cliente, el sistema pregunta:

![Sin cliente seleccionado](img/04-taquilla-sin-cliente.png)

- **Elegir cliente:** regresa para tocar uno de la columna.
- **🔍 Buscar:** busca a alguien que se registró otro día.
- **Vender sin cliente registrado:** cobra sin responsiva (solo cuando así lo indique tu encargado).

### Cobrar

![Ventana de cobro](img/05-taquilla-cobro.png)

1. Revisa el nombre del cliente y el total.
2. **Hora de salida:** el sistema la sugiere según la entrada. Cámbiala si hace falta. Déjala vacía si la entrada no tiene límite (SKY PASS). Se imprime **en grande** en el ticket.
3. Elige la forma de pago:
   - **Efectivo:** escribe cuánto te dio el cliente y el sistema calcula el cambio. Si el efectivo no alcanza, el resto se cobra con tarjeta (pago mixto) y te pide la marca de la tarjeta.
   - **Tarjeta:** elige la marca (AMEX, VISA o MASTERCARD).
   - **Transferencia.**
4. Presiona **CONFIRMAR E IMPRIMIR**. Sale el ticket con folio, cliente y hora de salida, y el cliente desaparece de la columna.

### Reimprimir un ticket

**Reimprimir Ticket** muestra los últimos tickets del día. Toca uno para ver la vista previa y presiona **IMPRIMIR TICKET**.

![Reimpresión](img/06-taquilla-reimpresion.png)

### Arqueo de caja

**Arqueo de Caja** compara lo que dice el sistema contra lo que hay en la caja. Necesita que **Administración escriba su contraseña**.

![Arqueo](img/07-taquilla-arqueo.png)

1. Escribe el efectivo contado y lo que marca la terminal.
2. Agrega observaciones si hay diferencia.
3. **Finalizar e Imprimir Ticket.**

### Pase anual

Los clientes con **pase anual** no pagan su entrada: se registra su visita. Botón **🎫 Pase anual** en la columna derecha.

![Escanear el pase](img/taquilla-pase-buscar.png)

1. Busca el pase de una de tres formas:
   - **📷 Escanear QR:** el cliente muestra el código de su pase frente a la cámara de la tablet.
   - **🔢 Folio:** escribe el folio del pase (por ejemplo SZ-2611-UNG7NUMP; no importan guiones ni mayúsculas).
   - **🔍 Nombre:** nombre o apellidos del titular o del adulto responsable.
2. Revisa la tarjeta: titular, vigencia y visitas. Debe decir **✅ Pase vigente**.
3. Revisa la **hora de salida** (sugerida a 2 horas; déjala vacía si no hay límite).
4. **Registrar visita e imprimir.** Sale el ticket con el nombre, el folio del pase y la hora de salida.

![Pase encontrado](img/taquilla-pase-encontrado.png)

**Registro por primera vez.** Si el pase nunca se ha usado, aparece **"Registro por primera vez"**. Si escaneaste el QR, los datos ya vienen llenos.

![Registro por primera vez](img/taquilla-pase-nuevo.png)

1. Compara los datos con el pase que te muestra el cliente (el QR por sí solo no comprueba que el pase sea auténtico).
2. Completa lo que falte: adulto responsable si el titular es menor, celular y correo.
3. Si ya firmó la responsiva en el kiosco, elígela en la lista.
4. Marca **"Revisé el pase del cliente…"** y presiona **Registrar pase**. Después registra la visita como siempre.

**Avisos:**

- **Ya registró visita hoy:** una segunda visita el mismo día necesita la contraseña de Administración.
- **Pase VENCIDO o CANCELADO:** no se puede registrar la visita; el cliente debe pagar su entrada o renovar.
- **El QR no coincide con lo registrado:** revisa con el cliente antes de dejarlo pasar.

![Visita repetida](img/taquilla-pase-repetido.png)

### Aforo

El botón **👥 Aforo** dice cuántas personas hay dentro del parque (máximo 250), contando saltadores, NO SALTADOR, APOYO y las fiestas en curso.

- **Verde:** normal. **Amarillo:** casi lleno (90 % o más). **Rojo:** lleno.
- Es solo un aviso: **puedes seguir vendiendo**. Avisa a tu encargado si está en amarillo o rojo.

### Hora de salida

- Nunca pasa de las **9:00 pm**.
- **SKY PASS** siempre sale a las **9:00 pm**.
- **APOYO** y **NO SALTADOR** salen a la misma hora que el niño que acompañan.

### Precio abierto (Locker, Maquillaje)

Al agregarlo aparece una ventana: escribe el precio y presiona **Agregar** (o Enter).

### Producto que no está en la lista

Abajo hay un formulario para agregar un producto con nombre y precio (como entrada o como adicional). Úsalo solo cuando te lo indiquen.

---

## 3. Kiosco de responsiva (usuario Waiver)

Las pantallas táctiles donde el cliente se registra **antes de pagar**. Todo se escribe con el teclado de la pantalla.

### Inicio

![Inicio del kiosco](img/13-kiosco-inicio.png)

El cliente toca **"Toca aquí para comenzar"**.

### 1. Datos del adulto responsable

![Datos del adulto](img/14-kiosco-datos.png)

- Nombre, primer apellido, segundo apellido (opcional) y fecha de nacimiento (DD/MM/AAAA). **Debe ser mayor de edad.**
- Correo, código postal (5 números) y celular (10 números).
- **Género:** Femenino, Masculino o Prefiero no decir.
- Se toca cada campo para escribir en él. **Siguiente →** pasa al siguiente campo; **Borrar** quita la última letra.
- Si falta algo, el campo se marca en rojo con lo que hay que corregir.

### 2. Menores

![Menores](img/15-kiosco-menores.png)

- **Sí** o **No**. Si viene con menores: nombre, apellido paterno, apellido materno y fecha de nacimiento de cada uno.
- **+ Agregar otro menor** para registrar a varios; **Quitar** para borrar uno.

### 3. Leer la responsiva

![Responsiva](img/16-kiosco-responsiva.png)

El cliente desliza el texto hacia abajo hasta el final. Solo entonces aparece **Finalizar registro →**.

![Final de la responsiva](img/17-kiosco-responsiva-final.png)

### 4. Firma

![Firma](img/18-kiosco-firma.png)

- Firma con el dedo en el recuadro blanco. **Borrar firma** para repetirla.
- **Firmar y terminar ✓** guarda el registro.

### Listo

![Registro terminado](img/19-kiosco-listo.png)

El cliente pasa a Taquilla, donde ya aparece en la columna **Clientes registrados**. La pantalla regresa sola al inicio.

**Para el personal:**

- **✕ Cancelar registro** (arriba a la derecha) borra lo capturado.
- Si alguien deja el registro a medias, se borra solo a los 3 minutos.
- Para salir del modo kiosco: toca el **logo 5 veces seguidas** y confirma.
- Al encender, las máquinas del kiosco entran solas, sin contraseña. Si muestran "El enlace del kiosco ya no es válido", avisa a Administración.

---

## 4. Cafetería

![Pantalla de Cafetería](img/cafeteria.png)

- **Izquierda:** productos por categoría, con buscador. El número en rojo o verde de cada producto es la **existencia** en inventario.
- **Derecha:** la cuenta abierta y su total.

### Cuentas (mesas o clientes)

- **Principal** es la cuenta rápida de tu caja.
- **➕ NUEVA CUENTA** abre una cuenta con nombre (por ejemplo, "Mesa 4" o "Cuenta Juan").

![Nueva cuenta](img/cafeteria-nueva-cuenta.png)

- Las cuentas con nombre **se ven en todas las cajas de Cafetería** y no se pierden si se recarga la página.
- **IMPRIMIR RESUMEN** imprime la cuenta para que el cliente la revise antes de pagar.
- **Minimizar** regresa a la lista de cuentas.

### Cobrar

1. Abre la cuenta y revisa los productos y el total.
2. **COMPLETAR ORDEN**, elige la forma de pago (igual que en Taquilla) y **CONFIRMAR E IMPRIMIR**.
3. La cuenta se cierra sola al cobrarla.

### Casos especiales

- **Combos:** al agregarlos aparece una ventana con las bebidas: **toca** la que eligió el cliente.
- **Precio abierto:** al agregarlo aparece una ventana para escribir el precio.
- **Producto que no está en la lista:** formulario de abajo con nombre y precio.

---

## 5. Eventos

![Pantalla de Eventos](img/eventos.png)

- **Arriba:** **💬 Cobranza**, **📲 Recordatorios**, **Eventos por Vendedor**, **Eventos por Tipo**, **Ordenar Paquetes**, **Arqueo de Caja** y **📅 Calendario**.
- **Mostrar resumen por:** día, semana, mes actual, mes próximo o todo. Muestra reservas, saltadores, adultos y recaudación.
- **Izquierda:** **Crear Reservación**.
- **Derecha:** **Reservaciones de la Semana**, con buscador por cliente, teléfono o vendedor.

### Crear una reservación

1. Llena las pestañas en orden: **👤 Cliente**, **🎉 Evento**, **🍕 Comida**, **⏰ Horas** y **➕ Extras**.
2. Revisa el total y presiona **💾 GUARDAR RESERVACIÓN**.

> El precio queda **fijo** al guardar: si después cambia el catálogo, la reservación conserva su precio. Para cambiarlo, edita la reservación.

### Cada reservación

- **✏️ Editar:** cambia datos, paquete, comida, horas o extras.
- **💰 Abonar:** registra un pago.
- **📄 PDF:** ficha de la reservación para imprimir o enviar.
- **📜 Contrato:** contrato PROFECO ya lleno con los datos de la reservación. Se abre en otra ventana con el botón **🖨️ Imprimir / Guardar como PDF**. El número de contrato (`C-0001`…) se asigna la primera vez y no cambia. Los datos de persona física o moral, domicilio, casillas sí/no y firmas se llenan a mano.

### Registrar un abono

![Registrar abono](img/eventos-abonar.png)

1. Revisa **Costo total**, **Total abonado** y **Saldo restante**.
2. En **Registrar nuevo abono**: fecha, método de pago y monto.
3. **💾 Registrar Abono.** Recibe un folio `E-…`, se guarda con la hora real y entra a lo cobrado de la caja de Eventos.

El sistema le pone el tipo solo: **Anticipo** (primer pago), **Abono** (los siguientes) o **Liquidado** (el pago que deja el saldo en $0). El recibo incluye al **vendedor** del evento.

- **Recibo Total Evento** y **Recibo Completo** imprimen los recibos.
- El bote de basura elimina un abono registrado por error (también lo quita de lo cobrado del día).
- Cuando el saldo llega a $0, aparece **Evento totalmente liquidado**.

### Cobranza

![Cobranza](img/eventos-cobranza.png)

Lista de eventos con **saldo pendiente**: próximos 7, 15 o 30 días, todos los próximos, o los que ya pasaron y deben.

- **WhatsApp** abre el chat del cliente con el recordatorio listo (fecha, saldo y datos del evento). Revisa el mensaje y envíalo.
- **Abonar** registra el pago desde ahí mismo.
- **Editar mensaje del recordatorio** cambia el texto que se envía (para todas las cajas).

### Recordatorios

**📲 Recordatorios** muestra las fiestas de **mañana**, **hoy** o **pasado mañana**. En cada una:

- **WhatsApp** abre el chat con el recordatorio de la fiesta listo para enviar.
- **📄 Enviar ficha PDF** comparte la ficha de la reservación (en tableta se elige WhatsApp; en computadora se descarga para adjuntarla).
- Queda anotado cuándo se envió el recordatorio.

### Calendario

![Calendario](img/eventos-calendario.png)

Mes completo con los eventos de cada día. Toca un evento para ver su detalle; **< >** cambia de mes y **Hoy** regresa al mes actual.

---

## 6. Inventario (Taquilla y Cafetería)

Botón 📦 de la barra izquierda.

![Inventario diario](img/inventario.png)

- Tabla del día por insumo: inicial, entrada, merma, cortesía, venta, ajuste y final.
- Las ventas de Cafetería **se descuentan solas**.
- Flechas de fecha para ver otros días. Si cambias algo en la tabla, presiona **Guardar Inventario**.
- Arriba aparece **⚠️ Por agotarse** con los insumos que llegaron a su mínimo.

### Cuando llega mercancía: Registrar surtido

![Registrar surtido](img/inventario-surtido.png)

1. **📥 Registrar surtido.**
2. Elige el insumo y escribe la cantidad; **+** para agregar más renglones.
3. Nota opcional (proveedor o factura) y guarda. Se suma en "Entrada".

### Conteo físico

**📋 Conteo físico:** escribe lo que hay realmente en el almacén. El sistema ajusta la existencia a ese número.

### Mínimos

**⚙️ Mínimos:** a partir de qué cantidad un insumo aparece en "Por agotarse".

---

## 7. Problemas frecuentes

| Qué pasa | Qué hacer |
|---|---|
| "Contraseña incorrecta" | Revisa el área elegida y las mayúsculas. Si no la sabes, pregunta a Administración. |
| Franja roja SIN CONEXIÓN | Sigue cobrando. No cierres el navegador hasta que se suban las ventas. |
| El cliente dice que ya firmó y no aparece | Pregúntale si terminó (pantalla "¡Listo!"). Si se registró otro día, usa **🔍 Buscar cliente**. |
| Me equivoqué al cobrar | Avisa a Administración: corrige o borra la venta desde Admin. |
| No imprime el ticket | Revisa la impresora y usa **Reimprimir Ticket**. |
| La pantalla dice "Cargando..." | Revisa el internet y recarga la página. |
| El kiosco se quedó a la mitad | **✕ Cancelar registro**, o espera 3 minutos y se reinicia solo. |
