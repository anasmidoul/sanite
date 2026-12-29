# Sanite: la guía completa

Sanite abre tu portal público de salud, tú inicias sesión, y te enseña lo que hay: medicamentos, citas, informes, analíticas. En la mayoría de las comunidades también pide y anula citas.

Es un solo programa con dos formas de usarlo:

- **Servidor MCP**: hablas con tu IA (Claude, Codex, Cursor…) y ella usa Sanite por ti.
- **CLI**: escribes comandos como `sanite meds` en el terminal, sin ninguna IA.

Las dos hacen lo mismo, en las mismas comunidades. Cómo se instala está en el [README](../README.md#instalación).

**En esta página:** [Antes de usarla](#antes-de-usarla) · [Con tu IA (MCP)](#con-tu-ia-mcp) · [En el terminal (CLI)](#en-el-terminal-cli) · [Informes y analíticas](#informes-y-analíticas) · [Pedir y anular citas](#pedir-y-anular-citas) · [Comunidad por comunidad](#comunidad-por-comunidad) · [Tu privacidad](#tu-privacidad) · [Si algo va mal](#si-algo-va-mal) · [Desarrollo](#desarrollo)

## Antes de usarla

- **No es oficial** y no da consejos médicos. Si Sanite y tu portal no coinciden, el que tiene razón es el portal.
- **Podrían suspenderte el acceso.** Cada portal tiene sus condiciones, y algunas limitan la copia o la automatización. Léelas y decide tú: ese riesgo es tuyo.
- **Úsala solo con un historial que tengas permiso para ver.**
- **Es nueva, y los portales cambian.** Puede que no encuentre alguna parte, o que abra otra página: mira siempre su título.
- **No es para urgencias.** Llama al 112.

Los mensajes del programa están en inglés. Los textos médicos se muestran como los escribe tu portal, sin traducirlos ni interpretarlos.

## Con tu IA (MCP)

1. Pide algo y di tu comunidad: «Soy de Galicia. Enséñame mis informes».
2. Se abre una ventana de Chrome. **Inicias sesión tú, a mano**, como siempre.
3. Si la IA te lo pide, dile que ya has entrado. La ventana se oculta y la IA sigue.
4. Cuando termines, dile: «Cierra la sesión».

Qué debes saber:

- **Lo que lee la IA sale de tu Mac.** Va a la empresa que la gestiona, según sus condiciones. Un informe puede llevar tu nombre y tus números de identificación.
- **Puede pedir y anular citas de verdad.** Se le indica que te enseñe la cita y espere tu sí, pero Sanite no puede comprobar que lo haya hecho. Lee lo que te pregunta tu programa antes de cada paso, y no elijas nunca que `send_booking`, `cancel_visit`, `press_button` o `write_in_page` estén siempre permitidos.
- **Nunca ve tu contraseña ni tus códigos**, y no puede iniciar sesión por ti. No se los escribas en el chat.
- **Puede equivocarse.** Compara con el portal todo lo importante.
- Una sesión que abres con `sanite login` queda cerrada para la IA. Para usar la misma en los dos sitios, ábrela con `sanite login [comunidad] --ai`.
- Una IA que pueda usar tu terminal o tu ratón puede hacer allí lo mismo que tú. Lo que la frena son sus preguntas de permiso.
- El texto de una página podría intentar dar órdenes a la IA. Sanite le dice que son datos, pero no controla lo que hace con sus otras herramientas.

El programa funciona en tu Mac: un teléfono o un chat en una web no pueden usarlo por sí solos. Para usar tu propio ordenador desde fuera, mira [sanite serve](server.md).

## En el terminal (CLI)

```sh
sanite regions
sanite login [comunidad]
sanite meds
sanite logout
```

1. `sanite regions` enumera las comunidades. Cambia `[comunidad]` por el nombre de la tuya, sin corchetes. Por ejemplo: `sanite login madrid`.
2. Inicia sesión en la ventana de Chrome. Si puedes abrir varias historias, elige la persona. Vuelve al terminal y pulsa Intro.
3. Escribe los comandos de uno en uno. `sanite help` los explica todos.
4. `sanite logout` cuando termines.

| Comando | Qué hace |
|---|---|
| `sanite login [comunidad]` | Abre el portal de tu comunidad para que inicies sesión. Si no pones ninguna, abre el de Cataluña |
| `sanite open` | Enumera las partes de tu portal que conoce, y `sanite open meds` abre una. En Cataluña no hace falta: usa los demás comandos |
| `sanite meds` | Tus medicamentos |
| `sanite appointments` | Tus próximas citas. Con `--past`, las anteriores |
| `sanite reports` | Tus informes |
| `sanite open labs` | Tus analíticas. En Cataluña están en `sanite reports` |
| `sanite open vaccines` | Tus vacunas |
| `sanite diagnoses` | El resumen de tu historia, o tus problemas de salud |
| `sanite waiting-lists` | Tus listas de espera |
| `sanite book` | Pide una cita |
| `sanite cancel` | Anula una cita |
| `sanite window` | Enseña la ventana de Chrome, que normalmente está oculta |
| `sanite status` | Dice si la sesión está abierta y cuánto queda |
| `sanite logout` | Cierra la sesión y borra los datos de esa ventana |

Qué partes tiene cada portal está en la [tabla del README](../README.md#comunidades) y [más abajo](#comunidad-por-comunidad). Si pides una parte que Sanite no conoce allí, lo dice.

**Cómo se ven las páginas.** Sanite escribe la página del portal tal como es y pone un número a cada botón. Escribes el número que quieres pulsar, un número y unas palabras para rellenar un campo, o solo Intro para terminar. Un botón que puede cambiar algo, o que no conoce, necesita tu `yes`. En Cataluña escribe [listas ordenadas](#cataluña) en lugar de páginas.

**Qué no hace.** No sabe qué significa un valor ni un botón: solo cuentan las palabras del portal. No puede saber siempre de quién es la historia abierta: mira el nombre en la ventana. No muestra los colores, y algunos portales marcan solo así un valor alto o bajo. Algunos botones no los pulsa nunca, como cambiar de médico, cambiar tus datos u ocultar un informe.

**La sesión** queda abierta hasta que la cierras, hasta que la termina el portal o, como máximo, 24 horas. Sanite no hace nada para alargarla. Mientras trabaja, no toques su ventana de Chrome ni salgas de ese Chrome.

## Informes y analíticas

No tienes que descargar ni enviar nada: Sanite lee el PDF en tu Mac.

- **En el terminal** ves el texto tal como está. Si no puede leer un PDF con certeza (está escaneado, tiene columnas que se tocan, un sello encima…), no muestra **ningún** valor.
- **Una IA** recibe en ese caso las páginas como imágenes y las lee ella. Puede leer mal un número, sobre todo en un escaneo pálido.
- Un archivo dañado, protegido con contraseña o de más de 20 MB no se lee.

Antes de fiarte de un valor, mira el original en la ventana de Chrome: `sanite window`.

## Pedir y anular citas

Pide con `sanite book` y anula con `sanite cancel`, o díselo a tu IA.

- **Es de verdad.** Antes de pulsar el último botón, Sanite te pide que digas que sí. Mira bien el día, la hora, el centro y la persona.
- Pulsa ese botón **una vez**. Nunca lo intenta de nuevo por sí sola.
- Una cita está pedida o anulada solo si lo dice el portal. **Si Sanite dice "unknown" (no se sabe), no significa que no esté hecha:** mira tus citas o llama a tu centro antes de pedir otra.
- **Anular no se puede deshacer.** La hora pasa a otra persona.
- Si el portal hace preguntas médicas o muestra un aviso, te toca a ti: Sanite no las responde.
- Nunca pidas ni anules una cita solo para probarlo.

Después, comprueba siempre la cita en tu portal. Nadie ha pedido ni anulado todavía una cita con Sanite en un portal real.

## Comunidad por comunidad

En casi todas, pedir cita quiere decir cita de **atención primaria**: medicina de familia, pediatría y enfermería. Las citas del hospital normalmente se cambian por teléfono.

### Andalucía

`sanite login andalucia` · ClicSalud+

- **Para entrar:** certificado, DNIe o Cl@ve. Con solo tus datos personales se llega a las citas de primaria, no a tu historia.
- **Puedes ver:** medicamentos, citas próximas y anteriores (12 meses de primaria, 5 años de hospital), informes, analíticas, resumen, vacunas y lista de espera quirúrgica.
- **Citas:** pedir y anular en primaria, una cada vez.
- **Ten en cuenta:** al pedir, «Aceptar» ya confirma la cita. Pueden faltar algunas citas, como las de odontología o trabajo social.

### Aragón

`sanite login aragon` · Salud Informa y Carpeta de Salud

- **Para entrar:** la historia y las citas tienen dos inicios de sesión distintos.
- **Puedes ver:** medicamentos, citas, informes, resumen y lista de espera quirúrgica.
- **Citas:** pedir y anular en primaria, con hasta 30 días de antelación.
- **Ten en cuenta:** anular una cita de especialista es solo una solicitud. No hay un apartado conocido de analíticas ni de vacunas.

### Asturias

`sanite login asturias` · Mi asturSalud

- **Para entrar:** Cl@ve. Con solo la tarjeta sanitaria se llega a las citas de primaria.
- **Puedes ver:** medicamentos, próximas citas, informes (las analíticas están entre ellos), problemas de salud y vacunas (solo cuentan las «Administradas»).
- **Citas:** pedir y anular en primaria. La hora final puede ser hasta 30 minutos más tarde que la que eliges.
- **Ten en cuenta:** si pides otra cita con el mismo profesional, se borra la anterior. Sus condiciones prohíben extraer el código del portal.

### Canarias

`sanite login canarias` · miSCS

- **Para entrar:** por «Todos los servicios». La primera vez aceptas tú la página de privacidad.
- **Puedes ver:** medicamentos, citas próximas y anteriores, informes, analíticas, diagnósticos, vacunas y lista de espera.
- **Citas:** pedir y anular. Las que te dio el personal del centro se anulan por teléfono.
- **Ten en cuenta:** la sesión se cierra tras 5 minutos sin usarla. Las citas de tus familiares salen en la misma lista: mira el nombre.

### Castilla y León

`sanite login castilla-y-leon` · Carpeta del Paciente<br>
`sanite login castilla-y-leon-citas` · Cita previa Sacyl

- **Para entrar:** la historia y las citas son dos webs. En la de citas escribes tú el código de la tarjeta, el apellido y las letras de una imagen.
- **Puedes ver:** hoja de medicación, próximas citas de primaria, informes, resumen y vacunas.
- **Citas:** pedir y anular, en la web de citas. Te ofrece la primera hora libre después de la que quieres, y la guarda hasta que contestas.
- **Ten en cuenta:** usa una sola pestaña. No hay analíticas, citas anteriores ni listas de espera.

### Castilla-La Mancha

`sanite login castilla-la-mancha` · Mi Salud Digital

- **Puedes ver:** medicamentos de primaria, citas próximas y anteriores, informes, analíticas y vacunas (mira que ponga «Administrada»).
- **Citas:** pedir y anular en primaria.
- **Ten en cuenta:** si recargas la página, hay que entrar otra vez. La página de medicamentos del hospital pide que no se use una IA, así que Sanite no la abre. No hay diagnósticos ni listas de espera.

### Cataluña

`sanite login catalunya` · La Meva Salut

- **Para entrar:** el portal tiene que estar en catalán o castellano.
- **Puedes ver:** medicamentos y recetas anteriores, citas próximas y anteriores, informes y analíticas, diagnósticos, listas de espera para una operación y notificaciones.
- **Citas:** buscar huecos y pedir en primaria. Anular solo funciona en los centros que usan la web de citas más antigua.
- **Ten en cuenta:** no hay vacunas, y los mensajes de eConsulta no se leen.

Aquí el terminal escribe listas ordenadas, con algún comando más:

| Comando | Qué hace |
|---|---|
| `sanite reports 1` | Muestra el informe número 1 de la lista. Con `--window`, abre el original |
| `sanite reports --from 2020-01-31` | La lista desde ese día. Si no, son los dos últimos años |
| `sanite meds --previous` | Las recetas que ya han terminado |
| `sanite diagnoses` | Los diagnósticos activos. Con `--past`, los inactivos |
| `sanite notifications` | Los mensajes del portal |
| `sanite slots` | Busca horas libres, sin pedir nada |
| `sanite book 4 2033-01-05 09:30` | Prepara ese hueco para el motivo 4 y te pregunta si lo pides |

### Ceuta y Melilla

`sanite login ceuta-melilla` · Historia Clínica Digital del INGESA<br>
`sanite login ceuta-melilla-citas` · Cita previa del INGESA

- **Para entrar:** los documentos y las citas son dos webs. En la de citas entras con el código de tu tarjeta (CIP).
- **Puedes ver:** informes, analíticas y resumen en la primera, y tus citas en la segunda.
- **Citas:** pedir y anular con medicina de familia y enfermería.
- **Ten en cuenta:** no hay lista de medicamentos ni de vacunas.

### Comunidad de Madrid

`sanite login madrid` · Mi Carpeta de Salud

- **Puedes ver:** medicamentos, próximas citas, informes, analíticas (las de primaria, 2 años), problemas de salud y vacunas.
- **Citas:** solo verlas. Se piden en otra web, que Sanite no usa.
- **Ten en cuenta:** si entras en otro navegador, se cierra esta sesión.

### Comunitat Valenciana

`sanite login comunitat-valenciana` · Historia de Salud Electrónica

- **Puedes ver:** informes, analíticas, pruebas de imagen y resumen.
- **Citas:** no. Se piden en GVA +Salut.
- **Ten en cuenta:** la sesión se cierra tras 10 minutos sin usarla. Los informes de imagen salen a los 30 días. No hay medicamentos ni vacunas.

### Extremadura

`sanite login extremadura` · Centro de Salud Online

- **Para entrar:** certificado, DNIe o Cl@ve. Con el código de la tarjeta y la fecha de nacimiento solo se llega a las citas.
- **Puedes ver:** medicamentos, citas, informes, analíticas, resumen y vacunas.
- **Citas:** pedir y anular con medicina de familia y pediatría.
- **Ten en cuenta:** sus condiciones restringen la copia de lo que muestra. Un valor fuera de rango se marca solo con un color, que Sanite no enseña. No hay listas de espera.

### Galicia

`sanite login galicia` · É-Saúde

- **Puedes ver:** hoja de medicación, citas próximas y anteriores (año por año), informes y lista de espera quirúrgica.
- **Citas:** solo verlas. Se piden en otra web, que Sanite no usa.
- **Ten en cuenta:** una cita con «Non se efectuará» no tendrá lugar. No hay un apartado de analíticas: pueden estar entre los informes. Los documentos con PIN los abres solo tú.

### Illes Balears

`sanite login illes-balears` · EspaiSalut

- **Puedes ver:** medicamentos, citas próximas y anteriores, informes, analíticas y lista de espera.
- **Citas:** pedir y anular en primaria, en unos 15 días.
- **Ten en cuenta:** para anular una cita de hospital, el portal solo prepara un correo, y Sanite no lo envía. No hay diagnósticos ni vacunas.

### La Rioja

`sanite login la-rioja` · Carpeta del Ciudadano<br>
`sanite login la-rioja-citas` · Cita previa Rioja Salud

- **Para entrar:** la segunda web es solo para citas, con el código de la tarjeta y el DNI o NIE.
- **Puedes ver:** medicamentos, citas, informes, analíticas, resumen y vacunas.
- **Citas:** pedir y anular en primaria, en cualquiera de las dos.
- **Ten en cuenta:** el portal ofrece una sola hora, y pulsarla puede pedirla ya. No hay citas anteriores ni listas de espera.

### País Vasco

`sanite login pais-vasco` · Carpeta de Salud de Osakidetza

- **Para entrar:** aceptas tú el aviso legal.
- **Puedes ver:** medicamentos, citas próximas y anteriores, informes y analíticas en una sola lista, vacunas y lista de espera quirúrgica.
- **Citas:** pedir y anular en primaria. El «Código de Cita» es la prueba de que está pedida.
- **Ten en cuenta:** los resultados salen a los 7 días.

### Toda España

`sanite login nacional` · Historia Clínica Digital del Sistema Nacional de Salud

- **Puedes ver:** los informes, analíticas y resúmenes que comparten las comunidades. Los medicamentos, alergias y vacunas están dentro del resumen.
- **Citas:** no.
- **Ten en cuenta:** el portal anota cada consulta. Si una comunidad falla, puede faltar lo suyo.

### Las que no están

- **Navarra:** sus condiciones prohíben el acceso por un «medio no autorizado».
- **Cantabria y Murcia:** sus webs rechazan o pueden rechazar una herramienta como esta, y Sanite no lo esquiva.

Si eres de una de ellas, prueba `nacional`: puede mostrar los documentos que tu comunidad comparte.

## Tu privacidad

- Sanite funciona en tu Mac. **No tiene servidor en internet, cuenta, telemetría ni registro.**
- Usa un Chrome aparte, con un perfil vacío y temporal en `~/Library/Caches/sanite`. Ese perfil puede contener páginas e informes mientras la sesión está abierta, y se borra al cerrarla. El Chrome de cada día no se toca.
- **No lee nada mientras inicias sesión.** Empieza cuando dices que has entrado o cuando la página de inicio de sesión ha quedado atrás. Nunca lee cookies ni contraseñas, ni llama a la interfaz privada del portal.
- Da lo que lee solo a tu terminal o a tu programa de IA. Ellos sí pueden conservarlo: el terminal guarda lo escrito y los comandos, y la IA, la conversación.
- Después de preparar una cita puede quedar un archivo pequeño, `booking`, hasta saber qué pasó. Solo dice cuándo fue y en qué tipo de web, no para qué.
- El portal registra lo que miras como una visita tuya. Sus páginas pueden conectar con otros servicios, como en cualquier navegador.
- **Otros programas de tu usuario de macOS podrían usar una sesión abierta.** Ciérrala al terminar, bloquea el Mac si te vas, y no uses Sanite en un ordenador del que no te fíes.
- Un archivo que guardes desde esa ventana de Chrome puede borrarse con ella.

## Si algo va mal

Un fallo nunca se muestra como una lista vacía. Cada uno tiene su mensaje y su código de salida, que ves con `echo $?`.

| Lo que pasa | Qué hacer | Código |
|---|---|---|
| No hay sesión, o ha caducado | Entra otra vez con `sanite login` | 3, 4, 18, 44 |
| El portal te necesita: una comprobación, un aviso, una sala de espera | Míralo en la ventana: `sanite window` | 7 |
| La página no es como Sanite la conoce | Sigue tú en la ventana e [infórmanos](#informar-de-un-problema) | 8, 9 |
| No encuentra esa parte | No significa que esté vacía. Búscala en la ventana | 26, 45 |
| El portal va lento o falla | Espera y repite | 10 |
| El informe no se puede leer con certeza | Mira el original en la ventana | 23, 24, 25 |
| No se sabe si la cita está pedida o anulada | **No repitas.** Mira tus citas o llama a tu centro | 34, 41, 53 |

<details>
<summary>Todos los códigos de salida</summary>

| Código | Significado |
|---|---|
| 0 | Hecho |
| 1, 2 | Fallo interno / comando incorrecto |
| 3, 4 | No hay ninguna sesión abierta / el portal ha cerrado la sesión |
| 5, 6 | No está claro de quién es el historial / ha cambiado al de otra persona |
| 7 | Una comprobación, un aviso, un rechazo u otro idioma: te toca a ti |
| 8, 9 | La página no es como se esperaba / es una versión antigua que no se puede leer |
| 10 | Fallo temporal, o la página ha tardado demasiado |
| 11, 13 | Se está ejecutando otro comando / ya hay una sesión abierta |
| 12, 14, 19 | Carpeta de sesión insegura / falta Chrome / no es macOS |
| 15 | Se ha detenido antes de terminar, o has dicho que no |
| 16, 17 | El inicio de sesión no ha terminado / hay más de una pestaña abierta |
| 18 | Se ha cerrado la ventana de Chrome, o se ha acabado el tiempo |
| 20, 21, 22 | No hay informe con ese número / no tiene documento / la lista ha cambiado |
| 23, 24, 25 | El informe es una imagen / no se lee con certeza / está dañado, protegido o es demasiado grande |
| 26 | No ha encontrado cómo llegar a esa página |
| 27, 28 | Para programas de IA: sin permiso en esta sesión / respuesta demasiado larga |
| 29 | `inspect page`: esa página podría revelar el motivo de tu visita |
| 30, 31 | No hay motivo con ese número / el hueco ya no está libre |
| 32 | Todavía no se sabe qué pasó con una cita anterior |
| 33 | Ya tienes una cita ese día a esa hora |
| 34 | No se sabe si la cita está pedida |
| 35, 37 | Hay una solicitud en pantalla que te espera / puede que todavía se esté enviando algo |
| 38 | No se han podido borrar todos los datos temporales: ejecuta `sanite status` |
| 39, 40 | Se ha abierto una web de citas desconocida / no se encuentra la lista de citas de esa web |
| 41 | No se sabe si la cita se ha anulado |
| 42, 43 | No encuentra un botón seguro para anular / no puede anular en esas páginas |
| 44 | El portal muestra un inicio de sesión, sus condiciones o una sesión caducada |
| 45 | No conoce ningún camino a esa parte |
| 46, 47 | No pulsa nunca ese botón / necesita tu sí. No se ha pulsado nada |
| 48 | Para programas de IA: ese botón ya se pulsó en esa página |
| 49, 50 | El botón está desactivado o tapado / la página ha cambiado. No se ha pulsado nada |
| 51, 52 | Ese comando no funciona en este portal / no conoce esa comunidad |
| 53 | **El botón se pulsó** y después algo falló. No lo vuelvas a pulsar |

</details>

### Informar de un problema

Abre una [incidencia](https://github.com/anasmidoul/sanite/issues/new/choose) y di tu comunidad, el comando y el código de salida. **Nunca pongas datos de salud**, ni capturas, ni nombres, ni fechas, ni lo que escriben `meds`, `reports` y los demás comandos.

En Cataluña, `sanite inspect meds` escribe cómo está hecha la página sin tus datos. Léelo antes de compartirlo: puede mostrar cuántas cosas hay.

### Para otros programas

En Cataluña, `--json` al final de un comando que muestra una lista da un formato que otros programas pueden leer. Un campo que no se encuentra es `null`, y su nombre está en `notFound`. Si el comando falla, no escribe nada en la salida estándar: mira el código de salida.

## Desarrollo

Cómo prepararlo está en [CONTRIBUTING.md](../CONTRIBUTING.md). Dónde está cada cosa:

- [src/cli.ts](../src/cli.ts): los comandos. [src/mcp.ts](../src/mcp.ts): lo que puede pedir una IA
- [src/daemon.ts](../src/daemon.ts): la sesión, con su Chrome
- [src/portal.ts](../src/portal.ts) y [src/page.ts](../src/page.ts): leen y pulsan en los portales. [src/regions/](../src/regions): un archivo de datos para cada uno
- [src/lms.ts](../src/lms.ts), [src/agent.ts](../src/agent.ts) y [src/older.ts](../src/older.ts): las listas ordenadas de Cataluña
- [src/pdf.ts](../src/pdf.ts): el texto de un PDF, o nada. [src/pictures.ts](../src/pictures.ts): sus páginas como imágenes

## Licencia

[MIT](../LICENSE). El trabajo de otras personas se recoge en [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
