# Seguridad

`sanite` maneja datos de salud en tu propio Mac. No tiene servidor, cuenta ni telemetría: nosotros no podemos ver tus datos, y solo tú podrías enviárnoslos. No lo hagas tampoco al informar de un problema.

## Informar de una vulnerabilidad

Usa **[Report a vulnerability](https://github.com/anasmidoul/sanite/security/advisories/new)** en GitHub. Es privado. Si no ves ese botón, abre una incidencia con el formulario «Una idea», di solo que has encontrado una vulnerabilidad, sin detalles, y espera una respuesta.

Describe los pasos con datos inventados. **Nunca envíes tus datos de salud**: nada de lo que escribe `sanite`, ni capturas, informes, nombres, direcciones de páginas de tu portal o archivos del perfil temporal.

Es un proyecto pequeño y voluntario. Cuenta con una primera respuesta en una o dos semanas, no en horas. No hay recompensa.

¿Has encontrado un fallo en el propio portal de salud? No es nuestro. Díselo a quien lo gestiona, no a este proyecto.

## Qué cuenta

Todo lo que haga llegar datos de salud, el inicio de sesión o la sesión abierta a quien no debe. Por ejemplo:

- que otro usuario de macOS, una página web o un documento pueda leer la sesión o hacer que la herramienta haga algo;
- que la herramienta pida una cita sin el `yes` del terminal o sin la orden de la propia IA, dos veces, o para otra persona, día, hora o motivo que los que mostró; que anule una cita sin ese `yes` o esa orden, o una distinta de la elegida; que pulse cualquier otra cosa que cambie datos, un botón distinto del elegido o uno que dice que no pulsa nunca;
- que lea una página antes de que pulses Intro al iniciar sesión o, si la ventana la abrió una IA, antes de que hayas pasado las páginas de inicio de sesión o digas que has entrado;
- que un texto de una página llegue a un mensaje de error, un registro, un archivo o lo que escribe `sanite inspect`;
- que una IA lea el historial en una sesión que no viene de su propio `log_in` ni de un `yes` en `sanite login --ai`, o que consiga más que las herramientas que se le ofrecen;
- que una cita aparezca como pedida sin estarlo, o un hueco con otro día, hora o motivo;
- que un valor médico equivocado, incompleto o fuera de su sitio se muestre como si estuviera bien. Lo tratamos con la misma seriedad que una fuga de datos.

## Conocido y aceptado

- Los programas que funcionan con **tu propio** usuario de macOS pueden usar una sesión abierta, hasta 24 horas. macOS no los separa.
- Lo que lee una IA, puede guardarlo y enviarlo. `sanite` lo avisa antes y no puede recuperarlo.
- Una IA a la que has dado acceso puede pedir una cita. La herramienta no puede comprobar que se lo hayas pedido.
- La herramienta escribe las páginas de los portales tal como son y no puede comprobar qué significan. Una página puede contener cualquier texto, también uno que intente dar órdenes a una IA. La herramienta solo pone sus números a botones y campos de verdad, y le dice a la IA que el texto son datos.
- El texto de un informe puede contener tu nombre y tus números de identificación.
- Una IA que pueda usar tu ratón o tu terminal puede hacer allí lo mismo que tú.

Solo la versión más nueva recibe arreglos.
