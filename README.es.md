# salud

[English](README.md) | [Català](README.ca.md) | Castellano

Este texto es una traducción: si hay diferencias con el texto en inglés, vale el inglés. La herramienta y sus mensajes están en inglés.

Una herramienta de línea de comandos para macOS que te muestra **tus propios** datos de medicación, citas,
informes, diagnósticos, listas de espera para una operación, notificaciones y huecos libres para pedir cita de [La Meva Salut](https://lamevasalut.gencat.cat), el portal público de salud de Cataluña.
También abre los portales de [otras comunidades de España](#otras-comunidades-de-españa), de una forma más sencilla que nadie ha probado todavía con un paciente de verdad.

Inicias sesión tú, en una ventana normal de Chrome. Después, la herramienta lee lo que la web muestra en pantalla y lo escribe
en tu terminal. Nunca te pide la contraseña. Puede **pedir una cita de atención primaria y anular una cita**:
en el terminal, solo después de que escribas "yes", y con un programa de IA, solo si le has dado acceso.

> **No oficial.** Este proyecto no lo ha hecho, aprobado ni respaldado la Generalitat de Catalunya, el
> Departament de Salut ni el CatSalut. No da consejos médicos. Si algo de aquí y La Meva Salut no coinciden,
> la que tiene razón es La Meva Salut.

## Lee esto antes de usarla

- **Podrían suspenderte el acceso.** Las [condiciones de La Meva Salut](https://lamevasalut.gencat.cat/v2/avis-legal)
  no dicen nada sobre la automatización. Sí limitan la copia de los contenidos de la web, y permiten que el servicio suspenda
  tu acceso si no cumples las condiciones. Ese riesgo lo asumes tú, el paciente. Léelas y decide por tu cuenta.
- **No la uses dentro de un asistente de IA si no quieres compartir el resultado.** Si ejecutas `salud` desde Claude Code,
  Cursor, Codex o una herramienta parecida, todo lo que escribe se envía a ese proveedor de IA. Usa una aplicación de terminal aparte.
  Si quieres que una IA lea tus datos, consulta [Uso con un asistente de IA](#uso-con-un-asistente-de-ia).
- **Úsala solo con un historial que tengas permiso para ver**: el tuyo, o uno que La Meva Salut te deje abrir como representante.
- **Solo se ha probado brevemente con una cuenta real.** Todavía no se ha comprobado campo por campo ninguna receta, cita ni informe
  real. Consulta [Qué se ha probado](#qué-se-ha-probado).

## Instalación

Necesitas macOS, [Node.js](https://nodejs.org) 24 o posterior y Google Chrome en `/Applications`.

Escribe estas líneas en la aplicación Terminal:

```sh
git clone https://github.com/anasmidoul/salud-cli.git
cd salud-cli
npm ci
npm link
```

`npm ci` instala lo necesario para construir la herramienta y la construye. `npm link` hace que `salud` funcione en cualquier terminal. Para deshacerlo: `npm rm -g salud-cli`.

Sin `git`: en GitHub, elige Code > Download ZIP y descomprime el archivo. Escribe `cd ` con un espacio, arrastra la carpeta a la ventana de Terminal, pulsa Intro y sigue con `npm ci`.

Si te saltas `npm link`, o si termina con `EACCES` (es habitual con el instalador de nodejs.org), no uses `sudo`: escribe `node dist/main.js` donde esta página dice `salud`.
Esto solo funciona dentro de la carpeta salud-cli: en cada ventana nueva de Terminal, escribe primero `cd ` con un espacio, arrastra la carpeta a la ventana y pulsa Intro.

Para actualizarla: ejecuta `salud logout` y después `git pull` y `npm ci` en la carpeta salud-cli. `git pull` por sí solo no cambia nada. Si usaste un ZIP, descomprime el nuevo y
repite todos los pasos de la instalación en la carpeta nueva, también `npm link`. Si un programa de IA usa `salud`, reinícialo después.

## Uso

```sh
salud login
salud meds
salud reports
salud reports 1
salud slots
salud book
salud logout
```

1. `salud login` abre una ventana de Chrome. Inicia sesión allí, espera a ver la página de inicio, vuelve al terminal y pulsa Intro.
2. Después escribe los comandos de uno en uno. Cada uno muestra su respuesta en el terminal. `salud help` los muestra todos.
3. `salud logout` cuando termines.

La Meva Salut tiene que estar en **catalán o castellano**. Si muestra el aviso de cookies, respóndelo antes de pulsar Intro: Chrome
empieza vacío, así que el aviso vuelve a salir cada vez que inicias sesión.

Cuando pulsas Intro, `login` muestra el nombre de la persona cuyo historial está abierto y pregunta si es la correcta.
Si puedes abrir el historial de varias personas, elige antes a la persona en la ventana de Chrome.

| Comando | Qué hace |
|---|---|
| `salud login` | Abre una ventana nueva de Chrome, donde inicias sesión tú. Todos los demás comandos necesitan esto primero |
| `salud window` | Muestra la ventana de Chrome, que si no está oculta. El comando siguiente la vuelve a ocultar |
| `salud status` | Dice si tienes la sesión abierta y cuántos minutos quedan. No muestra datos de salud |
| `salud logout` | Pulsa "Cerrar sesión" ("Tancar sessió") en la propia La Meva Salut y acepta su pregunta, cierra Chrome y borra sus datos |
| `salud meds` | Los medicamentos que tienes recetados ahora: nombre, principio activo, dosis, vía de administración, duración, vigencia, comentarios, quién los ha recetado, última dispensación, disponibilidad |
| `salud meds --previous` | Las recetas que ya han terminado: solo el nombre y la fecha de fin. No abre ninguna |
| `salud appointments` | Tus próximas citas: fecha, hora, tipo, centro, lugar, servicio, profesional, observaciones |
| `salud appointments --past` | Las visitas que ya has tenido, tal como las muestra la lista: fecha, hora, título, tipo de visita y las líneas de debajo, como el servicio y el lugar. No abre ninguna |
| `salud reports` | La lista de tus informes y resultados de análisis de los últimos dos años: fecha, título, centro y servicio, y si cada uno tiene un PDF o una imagen. **Cada uno lleva un número delante: 1, 2, 3...** No abre ninguno |
| `salud reports 1` | Muestra el texto del informe número 1 de esa lista. Para ver otro, escribe su número en lugar del 1. Si la herramienta no tiene la certeza de cómo se lee, no muestra ningún valor, dice por qué y abre el original en la ventana de Chrome |
| `salud reports 1 --window` | Muestra el original del informe número 1 en una pestaña nueva de la ventana de Chrome |
| `salud reports --from 2020-01-31` | La misma lista, pero desde ese día: cualquier día desde 1990-01-01 hasta hoy. También puedes escribir `31/01/2020`. Los números pueden cambiar: usa los de la última lista que has visto |
| `salud diagnoses` | Los diagnósticos que La Meva Salut llama activos: solo el nombre y desde cuándo. No abre ninguno |
| `salud diagnoses --past` | Los que llama inactivos: el nombre y una fecha |
| `salud waiting-lists` | Las listas de espera para una operación en las que estás: estado, centro, fechas y tiempos de espera habituales |
| `salud notifications` | Los mensajes que te ha enviado La Meva Salut: fecha, título, texto entero, si los muestra como no leídos, y el texto de su enlace. No abre ninguno |
| `salud notifications --window` | Muestra la página de esos mensajes en la ventana de Chrome. Si tu cuenta tiene la página más antigua de La Meva Salut, no se sabe si eso los marca como leídos |
| `salud slots` | **Busca horas libres. Nunca pide una cita.** Muestra para qué puede ser una visita, y tú escribes un número. Muestra el primer hueco y las horas libres de ese día, y puedes escribir otro día. Debajo de las horas sale el comando que pide una de ellas. Más información [abajo](#huecos-libres) |
| `salud slots 4` | Sin preguntas: el primer hueco para el motivo número 4 de esa lista, y las horas libres de ese día. Con un día al final, como en `salud slots 4 2033-01-05`, muestra las horas libres de ese otro día, de lunes a viernes. Antes, ejecuta `salud slots` una vez después de cada inicio de sesión, para ver la lista. No reserva nada. Más información [abajo](#huecos-libres) |
| `salud book 4 2033-01-05 09:30` | Sin las primeras preguntas: te muestra exactamente ese hueco, y pide la cita si escribes "yes" |
| `salud book` | **Pide una cita paso a paso.** Eliges para qué es la visita, el día y la hora. Después muestra exactamente esa cita, y tú escribes "yes" (sí) o "no". Si la herramienta no pudo saber si se llegó a pedir una cita que preparaste antes, primero muestra tus próximas citas y te lo pregunta. Más información [abajo](#pedir-cita) |
| `salud cancel` | **Anula una cita.** Muestra las citas que hay en la web para pedir cita de tu centro, pregunta cuál, y escribes "yes" o "no". Mira [más abajo](#anular-una-cita) |
| `salud login --ai` | Lo mismo que `login`, y además un programa de IA puede leer tu historial y pedir una cita durante esta sesión. Más información [abajo](#uso-con-un-asistente-de-ia) |
| `salud regions` | Los portales de las [otras comunidades de España](#otras-comunidades-de-españa). `salud login` con uno de esos nombres lo abre, y `salud open` muestra sus partes |
| `salud inspect meds` | La estructura de una página sin tus datos, para [informar de un problema](#informar-de-un-problema). También para `previous-meds`, `appointments`, `past-appointments`, `reports`, `notifications` y `booking` |
| `salud inspect page` | Lo mismo para la página de La Meva Salut que tengas abierta, por ejemplo eConsulta. No pulsa nada |

Pon `--json` al final de un comando que muestra una lista, o de `salud slots 4`, para obtener un formato que otros programas pueden leer. `salud slots` solo hace sus preguntas
en un terminal: con `--json`, o dentro de un script, muestra la lista de motivos y termina.

Después de entrar, la herramienta oculta ese Chrome, no el tuyo. Mientras lee una página, le dice a Chrome que siga como si la página se viera: si no, Chrome casi la pararía. Cuando se abre la web más antigua para pedir cita, el borde de la ventana puede aparecer un momento en una esquina de la pantalla. Chrome vuelve cuando La Meva Salut te necesita, o con `salud window`. Su icono se queda en el Dock: no salgas de ese Chrome.

Mientras se ejecuta un comando, no toques la ventana de Chrome. La sesión queda abierta hasta `salud logout`, como máximo
24 horas. Termina antes si La Meva Salut la cierra o si cierras la ventana. Entonces tienes que volver a iniciar sesión. La herramienta nunca inicia sesión por ti, ni le pide nada a La Meva Salut solo para mantenerla abierta. Mientras tanto, quien pueda usar tu usuario del Mac puede leer tu historial: bloquea el Mac cuando lo dejes.

Los textos médicos se escriben exactamente como los muestra La Meva Salut, en catalán o castellano. La herramienta no los traduce ni los
interpreta. Solo quita los caracteres que podrían controlar tu terminal. La traducción de Chrome está desactivada en esa ventana. Si aun así
traduces allí una página, la herramienta se detiene (código de salida 7), porque las palabras ya no son las de La Meva Salut.

### Leer un informe

`salud reports 1` pulsa el botón "Descargar" ("Descarregar") de la propia La Meva Salut para ese informe. Normalmente, ese botón guarda un archivo. La herramienta toma
el PDF de la memoria de la página e impide que se guarde, así que no hay ningún archivo que descargar, buscar o borrar.

El texto se muestra tal como está. No se convierte, corrige ni explica nada. Cada valor se queda en la línea de su
nombre, unidad y rango, o entre las líneas de un nombre que ocupa varias. Las columnas se colocan de modo que el encabezado más
cercano a un valor en la página sea también el más cercano aquí, y pueden ser más anchas que en la página. Si falta una unidad, sigue faltando. La
herramienta **no muestra ningún valor** cuando

- el informe está escaneado o es sobre todo una imagen (código de salida 23),
- un valor no se puede asignar con certeza a una sola fila, hay textos superpuestos, o el archivo no dice qué caracteres representan sus formas (24),
- dos celdas pueden parecer una, o una puede parecer dos (24): dos textos se tocan, o están a menos de unas 0,4 veces el tamaño de la letra sin un
  espacio ni una línea de tabla entre ellos, o un texto más pequeño al lado de uno más grande puede ser un exponente o una celda aparte. Por eso se
  rechaza la mayoría de los informes con columnas que casi se tocan, y la mayoría de los que no escriben los espacios entre palabras y solo separan las palabras,
- las columnas no caben en un terminal de forma que cada valor quede más cerca de su propio encabezado (24),
- algún texto se sale del borde del papel, donde una parte queda cortada, o está fuera de él (24),
- se ha añadido algo encima del texto o hay algo que no se ve: un sello o una nota añadidos al archivo ya terminado, un tachado, un
  campo de formulario rellenado, una capa oculta o texto invisible (24),
- el archivo está dañado, incompleto, protegido con contraseña o pesa más de 20 MB (25).

Entonces se abre el original en la ventana de Chrome. Con el código de salida 24, el mensaje termina con el número de la comprobación que ha detenido la herramienta, por ejemplo `(check 12)`. No dice
nada de tu informe: escríbelo cuando informes del problema.

`salud reports 1 --window` abre el original directamente. Hazlo también antes de fiarte de un valor: los colores, los dibujos, las casillas marcadas y
las imágenes no se muestran. El texto que la página esconde detrás de una forma o de una imagen, con letra blanca o recortándolo, **sí** se muestra entero,
y también un informe con un sello que es una imagen o un texto inclinado, por ejemplo "anulado". La herramienta no puede darse cuenta.

### Huecos libres

`salud slots` muestra los motivos que aparecen en la página de La Meva Salut. No son una lista de lo que ofrece tu centro: solo se sabe si hay un hueco libre
después de consultar un motivo concreto.

- Para la mayoría de los motivos, La Meva Salut propone un día y una hora. En la lista no llevan ninguna marca.
- Los demás llevan la marca `[only in the window: ...]` (solo en la ventana), porque La Meva Salut antes te hace preguntas, solo admite una solicitud escrita o abre otra lista. La herramienta no abre ninguno de ellos. Pone
  delante la ventana de Chrome y sigues tú. Nunca responde a una pregunta ni escribe un texto por ti.

Qué debes saber antes de consultar un motivo:

- **La Meva Salut recibe el motivo**, junto con lo que ya sabe de ti, como tu edad y tu sexo. Su página también registra el nombre del motivo que pulsas.
- Cada motivo, día u hora que escribes hace una búsqueda nueva, y La Meva Salut vuelve a recibir el motivo. La herramienta nunca busca por sí sola. Después sale de la página con los botones de la propia La Meva Salut.
  Si una búsqueda falla o la detienes, la herramienta abre tu agenda, para que no quede en pantalla ningún hueco que no hayas elegido. Después del código de salida 7, la página se queda abierta, porque
  te necesita a ti: no envíes desde allí un hueco que no hayas elegido.
- **Que se muestre un hueco no significa que esté reservado.** No se ha encontrado ninguna reserva en el código público de la página de La Meva Salut. El hueco puede desaparecer un minuto después.
- Puedes consultar un día laborable, desde el primero propuesto hasta cuatro semanas después de esa semana. Para cada semana, La Meva Salut pregunta a su servidor por todos los días,
  así que la herramienta no va más allá.
- **Que no haya horas no significa que esté completo.** La Meva Salut muestra lo mismo cuando falla su propia consulta, y la herramienta lo advierte cada vez.
- Una pregunta, un aviso médico o un mensaje que la herramienta no conoce la detiene (código de salida 7, u 8 en la [web más antigua para pedir cita](#la-web-más-antigua-para-pedir-cita)).

Esto no es para urgencias. Llama al 112, o al 061 Salut Respon.

### Pedir cita

`salud book` te lleva paso a paso: para qué es la visita, después el día y la hora, y después sí o no. Si ya sabes las dos primeras cosas, por ejemplo por `salud slots`, `salud book 4 2033-01-05 09:30` va
directamente al último paso. Usa los números de la última lista de motivos.
El día se puede escribir `2033-01-05` o `5/1/2033`, y la hora `09:30` o `9:30`.

En ese último paso, la herramienta vuelve a buscar ese hueco, elige exactamente ese día y esa hora, comprueba que La Meva Salut
propone ahora lo mismo, y muestra la persona, el profesional, el servicio, el centro, el lugar y el tipo de visita. **En ese momento todavía no se ha pedido ninguna cita.** Compruébalo y escribe `yes` para pedirla.
Entonces la herramienta pulsa el último botón de La Meva Salut, "Enviar solicitud" ("Enviar sol·licitud"). También puedes pulsarlo tú en la ventana de Chrome (`salud window` la muestra, desde otro terminal), por ejemplo para añadir antes un comentario, y después pulsar Intro en el terminal.
Si escribes `no`, pulsas Ctrl-C, o pulsas Intro sin haber pulsado ese botón, la herramienta dice **NOT BOOKED** (cita no pedida; código de salida 15) y sale de esa página.

- **Esto pide la cita de verdad.** Pulsa ese botón una vez como máximo, y nunca vuelve a hacerlo por sí sola. Justo antes, comprueba que está abierto el historial de la misma
  persona y que la página sigue mostrando exactamente lo que ha escrito. Si no, no lo pulsa. Si ya lo has pulsado tú, la herramienta lo ve y no vuelve a pulsarlo.
- Mientras pide una cita, el código que pulsa botones rechaza cualquier otro control que pueda enviar, pedir cita, anular, marcar como leído o subir archivos. Una prueba automática se lo pide de todas las formas que puede. Solo escribe el motivo con tus palabras en la [web más antigua para pedir cita](#la-web-más-antigua-para-pedir-cita), y no responde a ninguna pregunta. Si La Meva Salut hace una, la herramienta se detiene.
- Después vuelve a leer tu agenda. Solo dice **BOOKED** (cita concertada) si ahora hay una cita con ese día y esa hora que antes no estaba.
- Si no, dice **UNKNOWN** (no se sabe; código de salida 34), nunca "no concertada". La Meva Salut puede conservar una copia antigua de la agenda durante unos cinco minutos, así que una cita nueva puede
  no aparecer enseguida. Vuelve a mirar más tarde o llama a tu centro. La herramienta nunca lo intenta de nuevo por sí sola.
- Solo dice NOT BOOKED si ese hueco sigue en pantalla y la página no ha anotado que nadie haya pulsado el último botón desde que la herramienta eligió el motivo. Después de NOT BOOKED, ese botón ya no hace nada en esa página. Si mientras tanto has
  ido a otra página de La Meva Salut, o la tienes abierta en una segunda pestaña, el resultado es UNKNOWN. La herramienta no se da cuenta si ya has cerrado esa segunda pestaña o si ya muestra otra web.
- Después de UNKNOWN, o si cierras el terminal antes de la respuesta, el siguiente `salud book`, también sin un hueco, muestra primero tus próximas citas y cuándo se preparó la solicitud de antes.
  Cuando sepas qué pasó con ella, escribe `settled` (aclarada). Si era para otra persona, abre primero el historial de esa persona. Para recordarlo, la herramienta
  guarda un archivo pequeño, `~/Library/Caches/salud-cli/booking`. Solo contiene cuándo se preparó la solicitud, hasta cuándo puede haberse enviado y si era en la web más antigua. Se conserva después de cerrar la sesión, hasta que la cuestión quede aclarada.
- Si pulsas tú el botón, hazlo solo cuando la herramienta haya dicho que el hueco está listo. Si el comando se detiene antes, la herramienta abre tu agenda, salvo que ya lo hayas pulsado. Después del código de salida 7, la página también se queda abierta.
- Después de pulsar el botón, deja la página abierta hasta que La Meva Salut haya respondido. La herramienta también lo espera, y pasado un minuto y medio se detiene y no toca esa página. Anota en la página que el botón se ha pulsado, tanto si lo has hecho tú como si lo ha hecho ella.
  En una página de citas que hayas abierto tú no puede anotarlo, y no se sabe qué aspecto tiene la página real mientras envía: si no mostrara ningún cambio durante más de seis segundos, la herramienta podría salir demasiado pronto.
- Un comando posterior de `salud` que abra una página quita de la pantalla un hueco que no hayas enviado, o una petición que estés escribiendo en esa ventana.
- Mientras espera tu "yes" o "no", los demás comandos se rechazan, salvo `salud status`, `salud window` y `salud logout`. Si la sesión termina mientras tanto, el
  resultado es UNKNOWN.
- Si ya tienes una cita ese día a esa hora, o el hueco ya no está, no empieza nada (33, 31).

Para anular una cita, mira [más abajo](#anular-una-cita). Ninguna web deja cambiarla: anúlala y pide otra.

### Anular una cita

`salud cancel` muestra las próximas citas que hay en la web para pedir cita de tu centro, pregunta cuál quieres, te la vuelve a mostrar y solo la anula después de que escribas `yes`. Un programa de IA puede hacer lo mismo si se lo pides y le dices que sí.

- **No se puede deshacer.** La hora pasa a otra persona.
- De momento solo funciona en la [web más antigua para pedir cita](#la-web-más-antigua-para-pedir-cita). En las páginas nuevas de La Meva Salut, abre la cita en tu agenda y usa "Anular la cita". Las citas de otros centros, como un hospital, tampoco están en esta lista.
- Solo anula una cita que se vea exactamente como en el manual público de la web: el motivo, el día, el centro, el teléfono y, debajo, su propio botón. En cualquier otra forma se niega, y lo haces tú en la web.
- La herramienta pulsa una sola vez el botón de anular de la web, y solo dice que sí a la pregunta de la web si es un simple "¿seguro que quieres anular esta cita?". Cualquier otra cosa, como un motivo o toda una serie de citas, la lees y la respondes tú en la ventana de Chrome.
- Después vuelve a abrir la lista. Dice CANCELLED (anulada) solo si esa cita ya no está y todas las demás sí. Si la lista está vacía, solo lo dice si la propia web ha escrito que la cita se ha anulado. Si no puede saberlo, lo dice (código de salida 41).
- Para cambiar una cita de hora, quizá tengas que anularla primero: la web no muestra horas para un tipo de cita que ya tienes. Entonces pierdes tu hora, aunque no haya ninguna mejor libre. Tu centro puede cambiarla por teléfono.
- El manual público muestra el botón y el mensaje de después, pero no lo que hay en medio, y nadie lo ha probado todavía en la web real. Nunca anules una cita solo para probarlo.

### La web más antigua para pedir cita

Algunos centros de salud todavía no usan la página nueva de La Meva Salut para pedir cita. En ese caso, La Meva Salut abre otra web de la Generalitat, `citasalut.gencat.cat`. Los comandos son los mismos, y la herramienta
descubre por sí sola cuál de las dos usa tu centro. Lo que cambia allí:

- **Funciona en una segunda pestaña.** La herramienta la abre con el botón "Acceder" ("Accedir") de la propia La Meva Salut, que también te inicia la sesión allí. Cuando ha terminado la cierra, salvo que tengas que hacer algo allí, y para el paso siguiente
  abre otra. Cuando se abre, Chrome puede quedarse el teclado un momento, y después el terminal lo recupera. La herramienta no lee ninguna pestaña más que esas dos.
- La lista solo tiene los motivos que la herramienta sabe que llevan a un día y una hora: una visita de medicina, enfermería, pediatría, odontología o trabajo social, el seguimiento de una enfermedad crónica, la cura de una herida y las inyecciones.
  La web ofrece más, como vacunas, llamadas, bajas laborales y el plan de medicación. La herramienta solo dice cuáles son. Envían una solicitud enseguida o antes preguntan algo: hazlo tú en la ventana de Chrome.
- Si la herramienta no encuentra la lista de citas de esa web, lo dice al mostrar los motivos y las horas libres. Entonces no pide ninguna cita allí, porque no podría comprobar el resultado (código de salida 40).
- Muestra las horas libres de un día y los demás días libres de ese mes, de lunes a viernes, hasta dos meses después del mes del primer día libre.
- **Tarda más.** Nada en esa web indica cuándo han llegado las horas de un día. Por eso la herramienta solo se fía de ellas cuando la página lleva 18 segundos sin cambiar, y vuelve a esperar con cada otro día o mes.
- **Para la mayoría de las visitas, esa web pregunta por qué la quieres.** La herramienta te lo pregunta igual, en el terminal. Escríbelo con tus palabras, en una línea de hasta 250 caracteres. Te las vuelve a mostrar antes de tu "yes", y solo después las escribe en el recuadro de la web y pulsa el botón. Nunca añade ni cambia una palabra. Si en el recuadro ya hay otras palabras, o no caben tantas, la herramienta no pulsa nada, dice NOT BOOKED YET (todavía no pedida) y te vuelve a preguntar.
- Esa web solo da el nombre del profesional después de pedir la cita, así que la herramienta no te lo puede mostrar antes de tu "yes".
- El último botón de allí es "Solicitar" ("Sol·licitar"). La herramienta lo pulsa una vez como máximo, después de tu "yes", y solo si la página sigue mostrando exactamente esa cita y el nombre de la misma persona.
  Si escribes `no`, dice NOT BOOKED siempre que esa página siga abierta y nadie haya pulsado ese botón en ella, también si has elegido otra hora allí o si mientras tanto has usado la pestaña de La Meva Salut. Con La Meva Salut abierta en una tercera pestaña, el resultado es UNKNOWN.
- Después, la herramienta mira la lista de citas de esa web, y no tu agenda, donde esa cita puede faltar. Dice BOOKED solo si la cita está ahora en esa lista. Si no, el resultado es UNKNOWN, y la lista se queda abierta para que la mires.
  El siguiente `salud book` también muestra esa lista, incluso después de volver a iniciar sesión. Si entonces la herramienta no la puede leer, lo dice.
- Esa web solo admite una cita de cada tipo con el mismo profesional. Si ya tienes una, no muestra ninguna hora, y la herramienta muestra la frase de la web que lo dice (`has_visit`).
- Un programa de IA también puede usarla, si lo permitiste al iniciar la sesión.
- Si La Meva Salut abre una web que la herramienta no conoce, la herramienta se detiene y te deja esa pestaña a ti (código de salida 39).

Esta parte se escribió a partir del manual público de esa web, y solo se ha probado en una copia inventada. En la web real, de momento ha mostrado los motivos y las horas libres. Todavía no se ha probado a pedir cita allí. Si una página de allí es distinta, la herramienta se detiene (código de salida 8) y deja la pestaña abierta, para que puedas seguir tú.
Entonces escribe lo que ha visto, para que puedas informar de ello: el número de la comprobación, sí o no (`yes` o `no`) para cada cosa que busca y, si se detuvo en esa primera página, las líneas de la página que solo tienen palabras de una lista fija que está en el código de la herramienta, y más o menos cuántas líneas más hay. Ese texto no contiene ningún nombre ni ninguna fecha. No dice qué motivo has elegido, ni si tienes alguna cita.
Hay dos cosas que allí no puede notar: una hora escrita de una forma que no conoce, al lado de otras que sí puede leer, y otra persona con el mismo nombre.

### Cuando algo va mal

"No active prescriptions" (no hay medicación vigente) y mensajes parecidos se escriben **solo** cuando lo dice la propia La Meva Salut. La única excepción es "no past appointments" (no hay citas anteriores): mira los [límites conocidos](#límites-conocidos).
Cada fallo tiene su propio mensaje en la salida de errores y su propio código de salida, y no muestra ninguna lista.

| Código de salida | Significado |
|---|---|
| 0 | Hecho |
| 3 | No hay ninguna sesión abierta |
| 4 | La Meva Salut ha cerrado la sesión |
| 5 / 6 | No está claro de quién es el historial abierto / el historial ha cambiado al de otra persona |
| 7 | Una sala de espera virtual, una comprobación, un aviso, un rechazo, otro idioma o una página traducida por Chrome. La herramienta se detiene y lo deja en tus manos |
| 8 | La página no es como la herramienta la conoce. El mensaje lleva el número de la comprobación que la detuvo |
| 9 | Tu cuenta tiene la versión más antigua de esa página, que la herramienta todavía no puede leer |
| 10 | Un fallo temporal, o la página ha tardado demasiado |
| 11 / 13 | Se está ejecutando otro comando / ya hay una sesión abierta |
| 15 | Se ha detenido antes de terminar, o has dicho que no a una cita |
| 16 / 17 | El inicio de sesión no ha terminado / hay más de una pestaña abierta |
| 18 | Se ha cerrado la ventana de Chrome, o se ha acabado el tiempo |
| 20 / 21 / 22 | No hay ningún informe con ese número / no tiene ningún documento / la lista de informes o de motivos no es la última que viste, así que el número puede referirse a otra cosa |
| 23 / 24 / 25 | El informe es una imagen / no se puede leer con certeza / está dañado, protegido o es demasiado grande. No se muestra ningún valor, y el original se abre en la ventana de Chrome |
| 26 | La herramienta no ha encontrado cómo llegar a esa página. No significa que no haya nada que ver. En el caso de `slots`, puede que tu centro no ofrezca la cita en línea |
| 27 / 28 | Solo para programas de IA: no has permitido el acceso en esta sesión / la respuesta es demasiado larga |
| 29 | Solo `inspect page`: la estructura de esta página podría revelar el motivo de tu visita |
| 30 | No hay ningún motivo con ese número |
| 31 | El hueco que has pedido no aparece (o ya no aparece) como libre, o La Meva Salut ha dado otra respuesta, que se escribe. No se ha preparado nada |
| 32 | Todavía no se sabe si salió adelante una solicitud de cita que preparaste antes |
| 33 | Ya tienes una cita ese día a esa hora |
| 34 | UNKNOWN: no se sabe si la cita está concertada. No significa que no lo esté |
| 35 | Solo para programas de IA: hay una solicitud de cita en pantalla y te espera a ti |
| 37 | Puede que La Meva Salut todavía esté enviando una solicitud de cita u otra petición. Espera, o sal tú de esa página en la ventana de Chrome, o ciérrala si está en una segunda pestaña |
| 38 | No se han podido borrar todos los datos temporales. Libera espacio en el disco y después ejecuta `salud status` |
| 39 | La Meva Salut ha abierto en una pestaña nueva una web para pedir cita que la herramienta no conoce. Puedes seguir tú allí |
| 40 | La herramienta no ha encontrado la lista de tus citas en la web más antigua para pedir cita, y por eso no pide ninguna allí |
| 41 | UNKNOWN: no se sabe si la cita se ha anulado, o la web todavía la muestra o pregunta algo |
| 42 | La herramienta no encuentra ningún botón que seguro que anule esa cita, o no hay ninguna cita con ese número |
| 43 | La herramienta no puede anular en las páginas nuevas de La Meva Salut para pedir cita |
| 44 | Otra comunidad: el portal muestra un inicio de sesión, sus condiciones o una sesión caducada. Entra allí en la ventana de Chrome y repite |
| 45 | Otra comunidad: la herramienta no conoce ningún camino a esa parte del portal |
| 46 / 47 | Otra comunidad: la herramienta no pulsa ese botón / puede cambiar algo y necesita tu sí. No se ha pulsado nada |
| 48 | Solo para programas de IA: ese botón ya se pulsó en esa misma página |
| 49 / 50 | Otra comunidad: ese botón está desactivado o tapado, o esa opción no existe / la página ha cambiado desde que la viste. No se ha pulsado nada |
| 51 / 52 | Ese comando no funciona en el portal de esta sesión / la herramienta no conoce esa comunidad |
| 53 | Otra comunidad: EL BOTÓN SE PULSÓ y después algo falló. No se sabe qué ha pasado. No lo vuelvas a pulsar |
| 1, 2, 12, 14, 19 | Fallo interno, comando incorrecto, carpeta de sesión insegura, falta Chrome, no es macOS |

`(not found on the page)` (no encontrado en la página) al lado de un campo significa que la página no lo mostraba, o que lo mostraba de una forma que la herramienta no
reconoce. `WARNING: ... PARTIAL` (atención: lista incompleta) significa que la lista tiene más páginas de las que la herramienta ha leído o, en los informes, los diagnósticos y las notificaciones, que el recuento no coincidía.

### JSON

`--json` muestra un objeto: `schemaVersion`, `source`, `kind`, `readAt`, `person`, `representedBy`
(el titular de la cuenta, cuando el historial es de otra persona), `status` (`ok` o `empty`), `allPagesRead`, `lmsNotices`,
`limits` e `items`. En los informes también hay `period`, con `from` y `to` tal como los escribe La Meva Salut. `kind` es `activePrescriptions`, `previousPrescriptions`, `upcomingAppointments`, `pastAppointments`, `reports`, `activeDiagnoses`, `inactiveDiagnoses`, `surgeryWaitingLists` o `notifications`. Una notificación tiene
`date`, `title`, `body`, `unread` (true o false), `linkText` (`null` si La Meva Salut no muestra ningún enlace) y `notFound`. Un campo que no se ha encontrado es `null`, y su nombre aparece en
el `notFound` de ese elemento.

`salud slots` tiene como `kind` `bookingReasons`, y sus `items` tienen `number`, `section`, `title` y `kind` (`null` si la herramienta no lo conoce). Con un número, `kind` es
`freeSlots`, con `reason`, `proposal` y `day`. En lugar de `status`, los dos tienen `outcome` y `meaning`, un texto breve que lo explica. `outcome` es `reasons`, `slots`, `none_online`, `professional_unavailable`,
`callback_or_request_only`, `document_request`, `too_many_pending`, `asks_questions_first`, `other_list` o `unknown_reason`, y en la web más antigua para pedir cita también `has_visit`. Todos terminan con el código de salida 0. En `day`, `shown` es `hours`, `none`,
`closed` (el día no se puede elegir, y por eso se dice que está lleno) u `outside` (la herramienta no ha mirado). En la web más antigua para pedir cita también hay `freeDays`, los días libres del último mes que ha mirado. Si el comando falla, no se escribe nada en la salida estándar, así que comprueba el código de salida.

## Otras comunidades de España

`salud` se hizo para Cataluña. También abre los portales públicos de salud de otras comunidades, de una forma más sencilla: lee la página
de ese portal tal como es, escribe su texto y pone un número a cada botón. Tú dices qué botón hay que pulsar.

> **Nadie ha probado todavía esta parte con un paciente de verdad, en ninguna comunidad.** Se ha hecho a partir de las páginas, manuales y textos
> públicos de cada portal, y se ha probado con páginas inventadas. Después de iniciar sesión, las páginas reales pueden ser distintas. Entonces la herramienta no encuentra una parte y lo dice.

```sh
salud regions
salud login andalucia
salud open meds
salud logout
```

1. `salud regions` enumera los portales que conoce. `salud login` con uno de esos nombres lo abre. Inicia sesión a mano, elige la persona si puedes abrir varias historias y pulsa Intro.
2. `salud open` enumera las partes de ese portal. `salud open meds` abre una, escribe la página y pregunta qué hay que pulsar. Escribe un número, un número y las palabras para rellenar un campo, otra parte, o solo Intro para terminar.
3. `salud meds`, `salud appointments`, `salud book` y similares también funcionan allí: abren esa parte.

| Comunidad | Comando | Portal | Partes |
|---|---|---|---|
| Toda España | `salud login nacional` | Historia Clínica Digital del Sistema Nacional de Salud | reports, labs, summary |
| Andalucía | `salud login andalucia` | ClicSalud+ | meds, appointments, past-appointments, reports, labs, summary, vaccines, waiting-lists, book, cancel |
| Aragón | `salud login aragon` | Salud Informa / Carpeta de Salud | meds, appointments, past-appointments, reports, summary, waiting-lists, book, cancel |
| Asturias | `salud login asturias` | Mi asturSalud | meds, appointments, reports, labs, summary, vaccines, book, cancel |
| Illes Balears | `salud login illes-balears` | EspaiSalut | meds, appointments, past-appointments, reports, labs, waiting-lists, book, cancel |
| Canarias | `salud login canarias` | miSCS | meds, appointments, past-appointments, reports, labs, summary, vaccines, waiting-lists, book, cancel |
| Castilla-La Mancha | `salud login castilla-la-mancha` | Mi Salud Digital | meds, appointments, past-appointments, reports, labs, vaccines, book, cancel |
| Castilla y León | `salud login castilla-y-leon` | Carpeta del Paciente | meds, appointments, reports, summary, vaccines |
| Castilla y León, cita previa | `salud login castilla-y-leon-citas` | Cita previa Sacyl | appointments, book, cancel |
| Ceuta y Melilla | `salud login ceuta-melilla` | Historia Clínica Digital, INGESA | reports, labs, summary |
| Ceuta y Melilla, cita previa | `salud login ceuta-melilla-citas` | Cita previa INGESA | appointments, book, cancel |
| Comunitat Valenciana | `salud login comunitat-valenciana` | Historia de Salud Electrónica | reports, labs, summary |
| Extremadura | `salud login extremadura` | Centro de Salud Online | meds, appointments, reports, labs, summary, vaccines, book, cancel |
| Galicia | `salud login galicia` | É-Saúde | meds, appointments, past-appointments, reports, waiting-lists |
| Comunidad de Madrid | `salud login madrid` | Mi Carpeta de Salud | meds, appointments, reports, labs, summary, vaccines |
| País Vasco | `salud login pais-vasco` | Osakidetza, Carpeta de Salud | meds, appointments, reports, labs, vaccines, waiting-lists, book, cancel |
| La Rioja | `salud login la-rioja` | Carpeta del Ciudadano | meds, appointments, reports, labs, summary, vaccines, book, cancel |
| La Rioja, cita previa | `salud login la-rioja-citas` | Cita previa Rioja Salud | appointments, book, cancel |

Un nombre que termina en `-citas` es la web para pedir cita de esa comunidad, si es otra web con su propio inicio de sesión.

**Lo que no hace allí**

- No sabe qué significa un valor o un botón. Nunca dice por su cuenta que no hay nada, o que una cita está pedida o anulada: solo cuentan las palabras de la propia web.
- No puede saber de quién es la historia abierta. Mira el nombre en la ventana de Chrome.
- Un botón que puede cambiar algo, o que no conoce, necesita tu `yes` cada vez. Algunos no los pulsa nunca, como ocultar un informe, o cambiar de médico o tus datos. Eso lo puedes hacer tú en la ventana de Chrome.
- Si una página es un inicio de sesión, las condiciones del portal u otra web, no lee nada allí y te lo deja a ti. No resuelve ninguna comprobación de si eres una persona.
- Un PDF se lee con las mismas reglas estrictas que en Cataluña. Si no está segura, no muestra valores.
- Los colores no se muestran, y puede faltar un signo junto a un valor. Algunas webs marcan solo así un valor demasiado alto o bajo: míralo en la ventana de Chrome.

**No están:** Navarra, cuyas condiciones prohíben el acceso por cualquier «medio no autorizado», y una herramienta como esta puede serlo. Cantabria y Murcia, cuyas webs rechazan o
pueden rechazar una herramienta como esta, y ella no lo esquiva. Para sus pacientes, `salud login nacional` aún puede mostrar los documentos
que esas comunidades comparten.

Lee las condiciones del portal de tu comunidad y decide tú. Las de Extremadura restringen la copia de lo que muestra el servicio, y las de Asturias prohíben extraer su código.

## Uso con un asistente de IA

`salud mcp` permite que un programa de IA de tu Mac lea tu historial mediante el [Model Context Protocol](https://modelcontextprotocol.io).
No necesitas el terminal. Pídele algo a tu programa de IA: abre una ventana de Chrome, **inicias sesión tú, a mano**, la ventana se oculta sola y la IA sigue. Cuando hayas terminado, dile que cierre la sesión.

Con ese inicio de sesión permites que cualquier programa de IA que hayas conectado a `salud mcp` lea el historial que esté abierto en ese momento, y que pida citas por ti, hasta que termine la sesión. Una sesión que has abierto tú con `salud login` queda **cerrada** para ellos. Para abrir una desde el terminal para los dos, y confirmar tú la persona:

```sh
salud login --ai
```

- **Lo que lee la IA sale de tu Mac.** Va a la empresa que gestiona la IA, según las condiciones de esa empresa. El programa de IA
  también puede guardar la conversación en tu disco. `salud` no puede recuperar nada.
- La IA puede pedir el estado de la sesión, cualquier lista que `salud` te pueda mostrar a ti, el texto de un informe y los huecos libres.
- **Puede pedir de verdad una cita de atención primaria por ti**, en dos pasos: elige el hueco y después pulsa el último botón. En la [web más antigua para pedir cita](#la-web-más-antigua-para-pedir-cita) también pone el motivo, que tiene que ser con tus palabras. También puede **anular una cita**. Antes de cada una de las dos cosas tiene que mostrarte exactamente esa cita, preguntarte si estás seguro y esperar tu sí, pero la herramienta no puede comprobar que lo haya hecho de verdad.
  Normalmente, los programas de IA te preguntan antes de un paso así: lee esa pregunta, y no elijas nunca que `send_booking` o `cancel_visit` estén siempre permitidos. Un programa de IA solo puede enviar lo que ha preparado un programa de IA, una vez, y solo si vuelve a nombrar exactamente ese motivo, ese día y esa hora. También puede dejarla sin enviar, si cambias de idea. Nunca puede enviar ni dejar una solicitud que hayas preparado tú. Mientras haya en pantalla una solicitud de cita o una
  petición que estés escribiendo, la herramienta le niega a la IA todo lo demás, hasta que se haya enviado o hayas salido de esa página con "Salir" ("Sortir") y, si usaste `salud book`, hayas pulsado Intro en el terminal. La herramienta no detecta otras
  páginas en las que sigues a mano, como las preguntas de La Meva Salut sobre un motivo: no le pidas nada a la IA hasta que hayas terminado allí. Después de UNKNOWN, la IA te enseña lo que dicen las listas y te pregunta si esa cita quedó pedida. Solo entonces puede empezar otra.
- Un programa de IA tiene como máximo unos tres minutos para cada respuesta. Con unas 20 próximas citas o más, o con menos si La Meva Salut va lenta, la lista no llega a terminar y
  la IA recibe un error. `salud appointments` en el terminal no tiene ese límite.
- Buscar un hueco libre envía a La Meva Salut el motivo de la visita. A la IA se le indica que solo lo haga con un motivo que hayas elegido tú, pero la herramienta no puede comprobarlo.
- No puede iniciar sesión por ti, ver tu contraseña ni tu código, elegir a la persona, entrar en una sesión que has abierto para ti ni mostrar un informe en la ventana, y tampoco escribir un mensaje. Si La Meva
  Salut te necesita mientras la IA lee, la ventana de Chrome pasa delante.
- Esto lo comprueba el proceso de la sesión, no el programa de IA: en una sesión que no tiene abierta, solo le dice a una IA si hay una sesión abierta, desde cuándo y cuánto tiempo le queda.
- Las listas no incluyen tu nombre ni el de la persona a la que representas. **El texto de un informe puede contener tu nombre y
  tus números de identificación**, y las observaciones, los comentarios y las notificaciones también.
- Cada respuesta lleva la fecha de hoy, los avisos, el periodo y si falta algo. Aun así, una IA puede
  omitirlos o equivocarse en un valor. Compara todo lo importante con La Meva Salut.
- Un texto de la web podría intentar dar órdenes a la IA. La herramienta lo marca como datos, y pedir y anular una cita es lo único que ofrece que cambia tu historial. Pero
  no puede controlar lo que hace la IA con sus otras herramientas. Una IA que pueda usar tu ratón podría pulsar cualquier cosa de esa ventana.
- **Una IA que pueda usar tu terminal no necesita este permiso.** Claude Code o Codex, por ejemplo, podrían ejecutar `salud meds` en cualquier
  sesión abierta, igual que tú. Lo que los frena es su propia pregunta de permiso, así que léela antes de aceptar. También podrían escribir en tu lugar el "yes" de una cita, o que una solicitud de antes está aclarada.

Añádela una vez a tu programa de IA. Si `which salud` no muestra nada, ejecuta `npm link`, o escribe `node /full/path/to/salud-cli/dist/main.js mcp` en lugar de `salud mcp`.

**Claude Code**

```sh
claude mcp add --transport stdio --scope user salud -- salud mcp
```

**Claude Desktop**: abre Settings > Developer > Edit Config, añade esto, sal de la aplicación y vuelve a abrirla. No conoce las carpetas de tu
terminal, así que escribe las rutas completas: la que muestra `which node` y la de esta carpeta.

```json
{ "mcpServers": { "salud": { "command": "/full/path/to/node", "args": ["/full/path/to/salud-cli/dist/main.js", "mcp"] } } }
```

**Codex**: añade esto a `~/.codex/config.toml`. Te pregunta antes de cada lectura y espera el tiempo suficiente.

```toml
[mcp_servers.salud]
command = "salud"
args = ["mcp"]
tool_timeout_sec = 300
default_tools_approval_mode = "prompt"
```

Sin `npm link`, escribe estas dos líneas en su lugar: `command = "/full/path/to/node"` y `args = ["/full/path/to/salud-cli/dist/main.js", "mcp"]`.

## Límites conocidos

- Puede que La Meva Salut no lo muestre todo. Algunos centros no están conectados a su agenda, y si una fuente de citas, anteriores
  o próximas, no se carga, puede ocultarla sin avisar. Si tu centro de salud (CAP) no usa el sistema nuevo de citas de La Meva Salut, también pueden faltar las visitas de allí.
  Los medicamentos que dispensa un hospital no aparecen.
- La Meva Salut puede mostrar su mensaje de que no hay nada recetado mientras la medicación todavía se está cargando. La herramienta solo lo da por bueno
  cuando la página ha dejado de cargar y el mensaje se ha mantenido 30 segundos. Si la página no termina nunca de cargar,
  recibes un fallo temporal (código de salida 10), no una lista vacía. Aun así, si esperabas ver algo, mira la ventana.
- **Pueden faltar informes antiguos.** La Meva Salut empieza con los informes de los últimos dos años. `--from` pone el primer día en el
  calendario de la propia La Meva Salut. Ese calendario no tiene fines de semana, así que para un sábado o un domingo la herramienta toma el viernes anterior. El
  periodo que indica La Meva Salut se muestra siempre. No se sabe desde cuándo tiene informes realmente su servidor.
- **Medicación anterior**: solo el nombre y la fecha de fin. Cuando no tiene nada que mostrar, La Meva Salut habla solo de los últimos 3 años.
- **Citas anteriores**: no se sabe desde cuándo hay, salvo que La Meva Salut pide solo las videoconsultas del último año.
  Una eConsulta no está en la lista, y una cita de hoy que ya ha pasado sigue entre las próximas. La herramienta no abre ninguna, porque La Meva Salut cargaría enseguida el documento
  adjunto. El servicio y el lugar no llevan etiqueta en la lista, y puede faltar cualquiera de los dos. En una videoconsulta, La Meva Salut pone ahí al
  profesional en lugar del servicio. Por eso estas líneas se escriben tal como están.
- La Meva Salut elige ella misma los títulos de algunas citas, anteriores y próximas, y un título puede nombrar una especialidad distinta de la que tiene la cita: fíate más de la línea del servicio.
- **Próximas citas**: la herramienta abre cada una para leerla. Los documentos adjuntos, las demás personas que participan y otros textos no se escriben: una línea te
  avisa de que hay más en la ventana de Chrome (`moreInWindow` en el JSON). Puede que La Meva Salut cargue el documento cuando se abre la cita.
- La Meva Salut puede añadir algunas cosas un momento después de abrir una cita o una receta, como la dirección, un documento adjunto o la última dispensación. La herramienta las
  espera unos seis segundos, en cada cita, así que una agenda larga tarda un rato. Por eso, "Not found" (no encontrado), "-" o que no haya ninguna línea sobre un documento también puede significar que La Meva Salut tardó más que eso, o que no pudo cargarlo.
- Un bloque o una fila que la herramienta no conoce en una receta abierta, y una línea de más en su ficha o en la ficha de una cita, no se escriben: una línea te avisa de que hay más en la
  ventana de Chrome (`moreInWindow`). Un texto que La Meva Salut pusiera en otro sitio de una receta abierta o de una ficha pasaría desapercibido. También pasaría desapercibida una línea de más en la ficha de una cita que no muestra ahí ningún lugar.
- **Nunca se lee**: el formato, el tipo de tratamiento y el número de una receta, el grupo y el código del profesional, cómo contactar con el centro de una cita, ni qué se puede hacer con una cita, como cambiarla.
- A la medicación anterior y a las citas anteriores se llega con los enlaces de la propia La Meva Salut. Cuando no tiene citas anteriores que mostrar, La Meva Salut quita ese apartado de la agenda y no dice nada. Entonces la herramienta
  dice que no muestra ninguna. Pasa lo mismo si no se han podido cargar, o si todas eran por vídeo, así que una nota debajo de la respuesta lo dice cada vez.
- La Meva Salut escribe el centro y el servicio de un informe en un solo texto, y llama al informe por su descripción o, si
  no tiene, por su tipo. La herramienta muestra las dos cosas tal como están, sin separarlas ni ordenarlas.
- **Los mensajes de eConsulta no se leen.** La Meva Salut los muestra dentro de un marco que pertenece a otra aplicación. Según su código público, si la carga
  falla, ese marco se queda en blanco, sin ningún error, así que la herramienta no podría distinguir un fallo de "no hay mensajes". No se sabe si abrirlo marca algo como leído. Léelos en La Meva Salut.
- No se leen las pantallas antiguas que se muestran dentro de un marco ni la versión en aranés de la web. Si la medicación
  o las citas ocupan varias páginas, solo se lee la primera, con un aviso. De los informes, de los diagnósticos y de las notificaciones se leen todas las páginas, y se comparan
  con el total que da la propia La Meva Salut.
- Un número se refiere al informe que está en ese puesto de la última lista que viste, con o sin `--from`. La herramienta vuelve a poner el mismo primer día antes de abrir uno. Si la lista ha cambiado, la herramienta no abre nada. Dos
  informes con la misma fecha, el mismo título y el mismo centro solo se distinguen por su puesto.
- `salud reports 1` no tiene `--json`. Un nombre que ocupa varias líneas, con su valor a media altura entre dos de ellas,
  solo se muestra si el espacio o las líneas de tabla que lo rodean dejan claro que es una sola fila. Entonces el valor va en una línea propia,
  entre las líneas de su nombre, con una línea en blanco antes y otra después de la fila. Si no, el informe se rechaza, aunque una persona
  lo entendería.
- En pruebas con informes inventados, se rechaza aproximadamente uno de cada 12 con una sola tabla sencilla, uno de cada seis con varias tablas una debajo
  de otra, y más de la mitad de los que tienen tablas una al lado de otra. Si los resultados están en letra más grande o más pequeña que el resto,
  también es más probable que se rechace.
- La herramienta no puede distinguir dos celdas si el archivo las escribe como un solo texto, o si una sola instrucción del archivo las escribe
  casi sin espacio entre ellas. Las pruebas usan informes inventados, así que un diseño que no esté en ninguno de ellos todavía podría salir
  mal. Un valor que está más o menos a medio camino entre dos encabezados, o entre las líneas de dos nombres, se queda más o menos a medio camino: mira
  el original. Las fechas, las horas y los números enteros pequeños se reconocen como encabezados. Con otros números como encabezados, por ejemplo "1/10", "0.5" o "2000", el valor conserva su orden, pero puede
  salir más cerca del encabezado de al lado que del suyo.
- Un PDF que ocupa cientos de megabytes al descomprimirse puede terminar el comando con un error de Node.js en lugar de un mensaje claro. En ese caso no se muestra ningún valor.
- La página de La Meva Salut no tiene nada que marque un informe como leído. No se sabe si su servidor anota que has abierto uno; da por hecho que sí.
- **Huecos libres**: solo los motivos que llevan directamente a un día y una hora. La página puede ser lenta: una búsqueda puede tardar dos minutos o más, y en la [web más antigua para pedir cita](#la-web-más-antigua-para-pedir-cita) la herramienta abre una página varias veces para una sola cita.
  El asistente de IA de La Meva Salut no se abre nunca, porque puede pedir cita por sí solo.
- **Notificaciones**: mostrar la lista no marca nada como leído, según lo que se ve en el código público de la página de La Meva Salut. Allí, una notificación
  solo se marca cuando se pulsa, o con el botón que las marca todas. La herramienta no pulsa ninguna de las dos cosas: en el contenido de esa página, su código solo puede pulsar el botón de
  la página siguiente. No se sabe qué anota de la visita el servidor de La Meva Salut, aparte de su registro de accesos habitual.
- **Diagnósticos y listas de espera**: en un diagnóstico inactivo La Meva Salut escribe «inactivo desde», pero el código público de la página pone ahí el primer día del diagnóstico. No lo tomes por el día en que terminó. La fecha orientativa de una lista de espera no es una cita.
  Una cuenta que para esto tiene las páginas más antiguas de La Meva Salut recibe el código de salida 9.
- La lista de notificaciones da el día, pero no la hora. Solo muestra un enlace si lleva fuera de La Meva Salut, y
  muestra el texto que La Meva Salut le pone, no adónde lleva.
  No se sabe desde cuándo hay notificaciones. La herramienta abre primero tu agenda y desde allí sigue con la campana, así que La Meva Salut también puede
  registrar una visita a tu agenda. Algunas cuentas tienen una página más antigua de notificaciones, y una línea en el menú del perfil en lugar de la campana. La herramienta no puede leer esa página (código de salida 9) y
  no la abre por sí sola, porque no se sabe qué marca como leído. `salud notifications --window` te la abre.
- La Meva Salut registra lo que lees como una visita tuya, igual que cualquier otra.

## Tu privacidad

- Chrome empieza con un perfil nuevo, vacío y temporal. El Chrome que usas cada día no se toca.
- Hasta que pulsas Intro en el terminal, la herramienta no envía **nada** a esa ventana de Chrome, así que no puede ver tu
  inicio de sesión. Una prueba comprueba que no se envía ni un solo byte. Si la ventana la ha abierto tu programa de IA, nadie pulsa Intro: entonces la herramienta le pregunta a Chrome, una vez por segundo, qué tipo de página está abierta, y no toca ninguna hasta que has pasado el inicio de sesión de La Meva Salut.
- Nunca lee cookies, almacenamiento, tokens ni el historial de navegación. Nunca llama a la interfaz privada de la web. Después de que
  pulses Intro, le pide a Chrome las direcciones de las pestañas abiertas y solo conserva de qué tipo de página se trata, por ejemplo "página de inicio de sesión".
- Para leer un informe, una pequeña parte del código de la herramienta se ejecuta en la propia página mientras llega el informe ([`catchFile`](src/agent.ts)):
  normalmente unos segundos, como máximo 40. Solo toma el PDF de la memoria, o lo abre en una pestaña nueva, e impide que se guarde. Desde el primer informe, esa ventana de Chrome no guarda ningún
  archivo, ni siquiera uno que pidas tú, hasta que termina la sesión. Un archivo que hayas guardado antes desde esa ventana está en la carpeta temporal y **se borra con ella**: sácalo antes de ahí.
- La herramienta no escribe ningún dato de salud en el disco y no envía nada a nadie más que a La Meva Salut y, si tu centro la usa, a la web más antigua para pedir cita. No tiene telemetría ni registro.
  Las páginas de la propia La Meva Salut también activan un servicio externo de analítica (Piwik PRO), según su código público, como hacen en cualquier navegador. No se sabe qué
  registra, y puede depender de tu respuesta al aviso de cookies. El propio Chrome
  guarda una caché dentro del perfil temporal, en `~/Library/Caches/salud-cli`, que se borra cuando termina la
  sesión. Después de un cierre inesperado o un corte de luz, la borra el siguiente comando de `salud`. Si no se puede borrar, la herramienta lo dice (código de salida 38).
- Tu terminal puede conservar lo que se ha escrito, y se puede ver desplazándose hacia arriba.
  También guarda los comandos que escribes, en `~/.zsh_history` y `~/.zsh_sessions`. Si los escribes en el comando, como en
  `salud book 4 2033-01-05 09:30`, eso incluye el número del motivo, el día y la hora. `salud logout` no borra eso.
- Si la sesión termina porque se acaba el tiempo o porque se cierra Chrome, la herramienta no pulsa "Cerrar sesión" ("Tancar sessió"). Los datos del inicio de sesión se borran
  con el perfil, pero no se sabe cuándo da La Meva Salut por terminada la sesión por su lado. Usa `salud logout` siempre que puedas.
- **Otros programas que se ejecutan con tu usuario de macOS pueden usar una sesión abierta.** Podrían pedir a la herramienta las mismas
  listas que tú, o leer el perfil temporal. macOS no separa los programas de un mismo usuario. Cierra la sesión cuando
  termines, y no uses la herramienta en un ordenador del que no te fíes.

## Informar de un problema

`salud inspect meds` solo muestra nombres de etiquetas HTML, funciones, recuentos y rótulos de una lista fija que está en el código de la herramienta. Todo
el resto del texto se convierte en `(text hidden)` (texto oculto). Aun así, los recuentos pueden mostrar cuántas recetas, citas o informes tienes,
si la primera cita o receta tiene observaciones o una última dispensación, y qué informes tienen una imagen. Lee el resultado antes de compartirlo, y nunca compartas lo que escriben
`meds`, `appointments`, `reports`, `notifications`, `slots` o `book`. La única excepción son las líneas del final de `slots` y `book` de las que la propia herramienta te pide que informes. Empiezan por `check` y un número.

Para `previous-meds`, `past-appointments`, `notifications` y `booking`, la herramienta pulsa el enlace de la propia La Meva Salut a esa
página, y no abre nada en ella: pulsar una notificación, por ejemplo, la marcaría como leída. `salud inspect page` no pulsa
nada en absoluto: abre tú antes la página. Una página que pertenece a otra web solo aparece como un marco que no se puede leer.
Después de elegir un motivo de visita, se rechazan todas las páginas para pedir cita menos el calendario, porque su estructura por sí sola podría
revelar el motivo. Si la web más antigua para pedir cita está abierta en una segunda pestaña, `salud inspect page` muestra esa, sin el primer paso de su formulario.

Si la ventana de Chrome sigue en blanco más de medio minuto, ciérrala y vuelve a ejecutar `salud login`.

Si `login` se detiene en una página de La Meva Salut y te lo ofrece, escribe `inspect` en lugar de pulsar solo Intro. Entonces la ventana se queda abierta
únicamente para `salud inspect`; los comandos que leen tu historial se niegan a funcionar.

## Qué se ha probado

| | Portal inventado (automático, Chrome real) | Web real |
|---|---|---|
| Iniciar sesión a mano, y encontrar después la pestaña y la persona | sí | sí, 24 de diciembre de 2026, una cuenta, en catalán |
| Abrir las recetas y las citas, e `inspect` | sí | sí, el mismo día. Esa cuenta tiene la versión nueva de ambas pantallas |
| Leer una receta o una cita, campo por campo | sí | **todavía no** |
| Medicación anterior y citas anteriores | sí | **todavía no** |
| `inspect reports` | sí | sí, el mismo día |
| `inspect` para las demás páginas, e `inspect page` | sí | **todavía no** |
| La lista de informes, y leer uno | sí, con PDF inventados | **todavía no** |
| Informes desde un día anterior (`--from`) | sí | **todavía no** |
| La lista de notificaciones | sí | **todavía no** |
| Diagnósticos, y listas de espera para una operación | sí | **todavía no** |
| Huecos libres | sí | **todavía no** |
| Pedir una cita, y encontrarla en la agenda | sí, enviada por la herramienta, por un programa de IA y por una persona inventada | **todavía no**. Nunca pidas una cita solo para probarlo |
| `salud mcp`, con un cliente MCP real | sí | **todavía no**, y no se ha probado dentro de Claude Code, Claude Desktop ni Codex |
| Cerrar la sesión, con la pregunta de la propia web | sí | sí, el mismo día |
| Los portales de las otras comunidades | sí, con páginas inventadas a partir de sus textos públicos | **todavía no**, en ninguna. Nunca pidas ni anules una cita solo para probarlo |
| Sesión caducada, sala de espera virtual, castellano | sí | **todavía no** |
| Cuentas que todavía tienen las páginas más antiguas de La Meva Salut (agenda, notificaciones) | sí | **todavía no** |
| La web más antigua para pedir cita: huecos libres y pedir una cita | sí, en una copia inventada hecha a partir de su manual público | **todavía no**. Nunca pidas una cita solo para probarlo |
| La web más antigua para pedir cita: anular una cita | sí, en la misma copia inventada, con tres suposiciones de cómo pregunta si estás seguro | **todavía no**. Nunca anules una cita solo para probarlo |

Las partes que leen una receta o una cita concreta, los informes, los diagnósticos, las listas de espera, las notificaciones, los huecos libres y la solicitud de cita se escribieron a partir del código público de las páginas de La Meva
Salut. Hasta que alguien las haya comparado con un historial real, comprueba en la web lo que muestra la herramienta.

## Desarrollo

```sh
npm run check
```

Comprueba los tipos y el estilo del código y ejecuta las pruebas. Necesita Chrome y tarda alrededor de un cuarto de hora.

Las pruebas ejecutan los comandos reales y el Chrome real con un portal inventado y personas inventadas
([test/portal.ts](test/portal.ts)). Nunca desarrolles con tu propio historial mientras un asistente de IA lo ve.

- [src/cli.ts](src/cli.ts): comandos y mensajes
- [src/daemon.ts](src/daemon.ts): el proceso en segundo plano que controla Chrome y el socket privado
- [src/lms.ts](src/lms.ts): recorre la web paso a paso; [src/agent.ts](src/agent.ts): el único código que se ejecuta dentro de sus páginas. Su `press` es el único lugar
  donde se pulsa algo. [src/older.ts](src/older.ts) es lo mismo para la web más antigua para pedir cita. Los dos rechazan cualquier control que pueda enviar, pedir cita, anular, marcar como leído o subir archivos, salvo el último botón de una cita preparada y los dos que anulan la cita que has elegido ([test/guard.test.ts](test/guard.test.ts))
- [src/portal.ts](src/portal.ts): los mismos pasos para todas las demás comunidades; [src/page.ts](src/page.ts): lee y pulsa dentro de sus páginas;
  [src/regions.ts](src/regions.ts): qué botones necesitan un sí; [src/regions/](src/regions): un archivo pequeño de datos para cada portal
- [src/pdf.ts](src/pdf.ts): convierte un PDF en líneas de texto, o lo rechaza. Usa [pdf.js](https://github.com/mozilla/pdf.js), de
  Mozilla, en una versión exacta. La herramienta lo modifica en memoria al cargarlo, para que se detenga allí donde adivinaría o se saltaría
  algo (`PATCHES`)
- [src/mcp.ts](src/mcp.ts): lo que puede pedir un programa de IA. Usa el
  [SDK de MCP](https://github.com/modelcontextprotocol/typescript-sdk) oficial, en una versión exacta. Estos dos son los únicos paquetes que la herramienta necesita para funcionar
- [src/labels.ts](src/labels.ts): todos los textos en catalán y castellano que busca la herramienta

Consulta [CONTRIBUTING.md](CONTRIBUTING.md) antes de cambiar algo, y [SECURITY.md](SECURITY.md) para informar de una vulnerabilidad; estos dos archivos y los avisos de abajo solo existen en inglés.

## Licencia

[MIT](LICENSE). El trabajo de otras personas se recoge en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). La Meva Salut y sus textos pertenecen a la Generalitat de Catalunya y al CatSalut, que no tienen nada que ver con esta herramienta.
