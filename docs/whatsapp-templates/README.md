# Plantillas de WhatsApp de My Strategee

Plantillas para enviar por Smarter. Todas están en español (`es`), con pie "My Strategee · Strategee Group" y botones de enlace hacia la app (https://my.strategee.us).
Para usarlas hay que crearlas en Meta con **Smarter → Plantillas**, subir la imagen de cabecera de cada una y esperar la aprobación.

- `catalog.mjs`: textos, botones y datos de cada imagen. Es la fuente única.
- `build.mjs`: regenera `images/`, `templates.json` y este archivo (`node docs/whatsapp-templates/build.mjs`).
- `templates.json`: payload de Meta de cada plantilla. En `header_handle` el valor `__SUBIR__…` indica el archivo que hay que subir y reemplazar por el identificador que devuelve Meta.

**Formato usado:** negrita `*texto*`, cursiva `_texto_`, emojis, saltos de línea y variables `{{n}}` con ejemplo. Las cabeceras son imágenes de 1200×628 px (1,91:1) con la marca de Strategee. Los botones son de URL: los de ruta variable llevan `{{1}}` al final del enlace.

> Las plantillas de contraseña usan categoría UTILITY. La categoría AUTHENTICATION de Meta solo admite códigos de un solo uso, sin imagen ni enlaces.


## Cuenta y acceso

### `ms_invitacion_registro` · UTILITY

Invitación para completar el registro de empleado (enlace público `/registro/:token`). **Aún no hay evento en el código que la envíe.**

![ms_invitacion_registro](images/ms_invitacion_registro.png)

```text
Hola 👋

Strategee Group te invita a completar tu registro como colaborador en *My Strategee*.

Tendrás que diligenciar tus datos personales y aceptar los términos de uso. Toma *unos 5 minutos*.

_Si no esperabas esta invitación, ignora este mensaje._
```
_My Strategee · Strategee Group_

**Botones:** [Completar mi registro] → `https://my.strategee.us/registro/{{1}}`

### `ms_registro_recibido` · UTILITY

Confirma al aspirante que su registro fue recibido y queda en revisión. **Aún no hay evento en el código que la envíe.**

![ms_registro_recibido](images/ms_registro_recibido.png)

```text
¡Gracias, *{{1}}*! ✅

Recibimos tu registro y el equipo de Recursos Humanos lo está revisando.

Cuando sea aprobado, te escribiremos por este mismo chat con los pasos para activar tu cuenta.
```
_My Strategee · Strategee Group_

**Variables:** {{1}} = "María"

### `ms_bienvenida_contrasena` · UTILITY

Bienvenida con enlace para crear la contraseña (equivale a `sendWelcomeWithPasswordSetup`, vence en 24 h). **Aún no hay evento en el código que la envíe.**

![ms_bienvenida_contrasena](images/ms_bienvenida_contrasena.png)

```text
¡Hola, *{{1}}*! 🎉

Tu cuenta en *My Strategee* ya está lista. Desde la app gestionas tus solicitudes, vacaciones, capacitaciones y más.

Para activarla, crea tu contraseña con el botón de abajo. El enlace es personal y vence en *24 horas*.

_Si no esperabas este mensaje, ignóralo._
```
_My Strategee · Strategee Group_

**Variables:** {{1}} = "María"

**Botones:** [Crear mi contraseña] → `https://my.strategee.us/auth/set-password?token={{1}}`

### `ms_restablecer_contrasena` · UTILITY

Restablecer contraseña (equivale a `sendPasswordReset`, vence en 1 hora). **Aún no hay evento en el código que la envíe.**

![ms_restablecer_contrasena](images/ms_restablecer_contrasena.png)

```text
Hola, *{{1}}*.

Recibimos una solicitud para restablecer la contraseña de tu cuenta en *My Strategee*.

Usa el botón para elegir una nueva. El enlace vence en *1 hora* y solo funciona una vez.

🔒 Si no fuiste tú, ignora este mensaje: tu contraseña actual no cambiará. Nunca compartas este enlace.
```
_My Strategee · Strategee Group_

**Variables:** {{1}} = "María"

**Botones:** [Restablecer contraseña] → `https://my.strategee.us/auth/reset-password?token={{1}}`

### `ms_contrasena_actualizada` · UTILITY

Aviso de seguridad tras cambiar la contraseña. **Aún no hay evento en el código que la envíe.**

![ms_contrasena_actualizada](images/ms_contrasena_actualizada.png)

```text
Hola, *{{1}}*.

Te confirmamos que la contraseña de tu cuenta en *My Strategee* se cambió correctamente el *{{2}}*.

🔐 Si no fuiste tú, restablécela de inmediato y avisa a tu administrador.
```
_My Strategee · Strategee Group_

**Variables:** {{1}} = "María" · {{2}} = "12 de marzo, 3:45 p. m."

**Botones:** [Restablecer contraseña] → `https://my.strategee.us/auth/forgot-password`


## Solicitudes

### `ms_solicitud_aprobada` · UTILITY

Una solicitud pasa a APROBADA.

![ms_solicitud_aprobada](images/ms_solicitud_aprobada.png)

```text
¡Buenas noticias, *{{1}}*! 🎉

Tu solicitud de *{{2}}* fue *aprobada*.

💬 *Comentario de quien la revisó:*
_{{3}}_

En la app encuentras el detalle y el historial.
```
_My Strategee · Strategee Group_

**Variables:** {{1}} = "María" (nombre del empleado) · {{2}} = "vacaciones" (tipo de solicitud) · {{3}} = "Disfruta tu descanso" (comentario de quien revisó)

**Botones:** [Ver mis solicitudes] → `https://my.strategee.us/employee/{{1}}` · [Nueva solicitud] → `https://my.strategee.us/employee/requests/new`

**Clave en Ajustes:** `REQUEST_STATUS_CHANGE:APPROVED`

### `ms_solicitud_rechazada` · UTILITY

Una solicitud pasa a RECHAZADA.

![ms_solicitud_rechazada](images/ms_solicitud_rechazada.png)

```text
Hola, *{{1}}*.

Tu solicitud de *{{2}}* no fue aprobada en esta ocasión.

💬 *Motivo:*
_{{3}}_

Si hace falta, puedes crear una nueva solicitud con los ajustes necesarios.
```
_My Strategee · Strategee Group_

**Variables:** {{1}} = "María" (nombre del empleado) · {{2}} = "vacaciones" (tipo de solicitud) · {{3}} = "Las fechas coinciden con el cierre del proyecto" (comentario de quien revisó)

**Botones:** [Ver mis solicitudes] → `https://my.strategee.us/employee/{{1}}` · [Nueva solicitud] → `https://my.strategee.us/employee/requests/new`

**Clave en Ajustes:** `REQUEST_STATUS_CHANGE:REJECTED`

### `ms_solicitud_cancelada` · UTILITY

Una solicitud pasa a CANCELADA.

![ms_solicitud_cancelada](images/ms_solicitud_cancelada.png)

```text
Hola, *{{1}}*.

Tu solicitud de *{{2}}* fue *cancelada*.

No requiere ninguna acción de tu parte. Si fue un error, puedes registrar una nueva en cualquier momento.
```
_My Strategee · Strategee Group_

**Variables:** {{1}} = "María" (nombre del empleado) · {{2}} = "vacaciones" (tipo de solicitud)

**Botones:** [Ver mis solicitudes] → `https://my.strategee.us/employee/{{1}}` · [Nueva solicitud] → `https://my.strategee.us/employee/requests/new`

**Clave en Ajustes:** `REQUEST_STATUS_CHANGE:CANCELLED`

### `ms_solicitud_por_revisar` · UTILITY

Un empleado del área registra una solicitud: aviso al encargado del área (no aplica a documentos ni a acumulación de compensados).

![ms_solicitud_por_revisar](images/ms_solicitud_por_revisar.png)

```text
Hola, *{{1}}*.

*{{2}}* registró una solicitud de *{{3}}* y espera tu respuesta.

Entra a *Gestionar Solicitudes* para aprobarla o rechazarla.
```
_My Strategee · Strategee Group_

**Variables:** {{1}} = "Ana" (nombre del empleado) · {{2}} = "Estefanía Lara" (nombre de quien hizo la solicitud) · {{3}} = "vacaciones" (tipo de solicitud)

**Botones:** [Gestionar solicitudes] → `https://my.strategee.us/employee/{{1}}`

**Clave en Ajustes:** `REQUEST_PENDING_REVIEW`


## Capacitaciones

### `ms_capacitacion_nueva` · UTILITY

Evento `training.activated` / `training.assigned` (capacitación opcional). **Aún no hay evento en el código que la envíe.**

![ms_capacitacion_nueva](images/ms_capacitacion_nueva.png)

```text
Hola, *{{1}}*.

Tienes una nueva capacitación disponible en My Strategee:

📚 *{{2}}*

Tómala a tu ritmo desde la sección *Capacitaciones*.
```
_My Strategee · Strategee Group_

**Variables:** {{1}} = "María" · {{2}} = "Seguridad de la información"

**Botones:** [Ir a capacitaciones] → `https://my.strategee.us/employee/{{1}}`

### `ms_capacitacion_obligatoria` · UTILITY

Evento `training.activated` con `isMandatory = true`. **Aún no hay evento en el código que la envíe.**

![ms_capacitacion_obligatoria](images/ms_capacitacion_obligatoria.png)

```text
Hola, *{{1}}*.

⚠️ Tienes una capacitación *obligatoria* pendiente:

📚 *{{2}}*

Debes completarla para continuar usando la aplicación. Fecha límite: *{{3}}*.

Solo toma unos minutos.
```
_My Strategee · Strategee Group_

**Variables:** {{1}} = "María" · {{2}} = "Seguridad de la información" · {{3}} = "30 de marzo"

**Botones:** [Completar ahora] → `https://my.strategee.us/employee/{{1}}`


## Demostración

### `ms_documento_listo` · UTILITY

Solicitud DOCUMENT aprobada: envía la carta o certificado como PDF adjunto. **Aún no hay evento en el código que la envíe.**

**Cabecera:** documento PDF (se adjunta al enviar, por ejemplo `Carta_laboral.pdf`).

```text
Hola, *{{1}}*.

Tu *{{2}}* ya está lista y va adjunta a este mensaje en PDF.

También puedes consultarla cuando quieras desde *Mis solicitudes*.
```
_My Strategee · Strategee Group_

**Variables:** {{1}} = "María" · {{2}} = "carta laboral"

**Botones:** [Ver mis solicitudes] → `https://my.strategee.us/employee/{{1}}`

### `ms_feliz_cumpleanos` · MARKETING

Saludo de cumpleaños con acceso a la solicitud del día de cumpleaños (Meta lo trata como marketing). **Aún no hay evento en el código que la envíe.**

![ms_feliz_cumpleanos](images/ms_feliz_cumpleanos.png)

```text
🎂 ¡Feliz cumpleaños, *{{1}}*!

Todo el equipo de Strategee Group te desea un día lleno de alegría.

Recuerda que puedes solicitar tu *día de cumpleaños* desde la app.
```
_My Strategee · Strategee Group_

**Variables:** {{1}} = "María"

**Botones:** [Solicitar mi día] → `https://my.strategee.us/employee/requests/new`

### `ms_alerta_ido` · UTILITY

El IDO del empleado queda por debajo del límite de su cargo. **Aún no hay evento en el código que la envíe.**

![ms_alerta_ido](images/ms_alerta_ido.png)

```text
Hola, *{{1}}*.

Tu IDO actual es *{{2}}%* y el límite requerido para tu cargo es *{{3}}%*.

Te recomendamos revisar tus indicadores para volver a cumplir el requisito.
```
_My Strategee · Strategee Group_

**Variables:** {{1}} = "María" · {{2}} = "82" · {{3}} = "85"

**Botones:** [Ver mi IDO] → `https://my.strategee.us/employee/{{1}}`
