<p align="center"><img src="docs/logo.svg" width="110" alt=""></p>

<h1 align="center">Sanite</h1>

<p align="center"><b>Tu portal público de salud, en tu IA.</b></p>

<p align="center">
Pregunta por tus citas, medicamentos, informes y analíticas, y pide o anula una cita.<br>
Un programa gratuito, abierto y no oficial para Mac.
</p>

<p align="center">
<a href="#instalación">Instalar</a>  ·  <a href="docs/guide.es.md">Guía completa</a>  ·  <a href="CONTRIBUTING.md">Contribuir</a>  ·  <a href="SECURITY.md">Seguridad</a>  ·  <a href="#tu-privacidad">Privacidad</a>
</p>

<p align="center"><sub>Castellano  ·  <a href="README.ca.md">Català</a>  ·  <a href="README.en.md">English</a></sub></p>

---

Le preguntas a tu IA «¿qué dice mi última analítica?». Se abre una ventana de Chrome, inicias sesión tú en el portal de tu comunidad, y la IA lo lee y te contesta. No tienes que descargar ni adjuntar ningún informe.

`sanite` funciona en tu propio Mac: es un servidor [MCP](https://modelcontextprotocol.io) para tu IA y también un comando para el terminal. No tiene servidor en internet ni cuenta, nunca te pide la contraseña y no conserva ningún dato de salud cuando cierras la sesión. Lo que lee tu IA sí va a la empresa que la gestiona.

> **No oficial.** Ningún servicio de salud ni gobierno ha hecho, aprobado ni respaldado este proyecto. No da consejos médicos.
> Si algo de aquí y tu portal no coinciden, el que tiene razón es el portal.

> **Es nuevo.** Solo se ha probado Cataluña con un inicio de sesión real, y solo en parte. Los demás portales se han hecho a partir de páginas públicas, manuales y guías, algunos
> con años de antigüedad, y se han probado con páginas inventadas. Puede que no se encuentre alguna parte, o que se abra otra página: mira su título. **Nadie ha pedido ni anulado todavía una cita con ella en un portal real.** Si usas uno, [cuéntanos](https://github.com/anasmidoul/sanite/issues/new/choose) qué parte funciona, sin ningún dato de salud.

Los mensajes de la herramienta están en inglés. Tu IA te contesta en tu idioma.

## Instalación

Necesitas un Mac con macOS 13.5 o posterior y [Google Chrome](https://www.google.com/chrome). No necesitas Node.js.

### En la aplicación Claude

1. Necesitas la [aplicación Claude para Mac](https://claude.ai/download). Descarga **[sanite.mcpb](https://github.com/anasmidoul/sanite/releases/latest/download/sanite.mcpb)** (unos 90 MB).
2. Abre ese archivo. La aplicación Claude te muestra qué es. Pulsa **Install** (Instalar).
3. Pide: «Soy de Madrid. Enséñame mis próximas citas».

Si no se abre, ve en la aplicación Claude a Settings > Extensions > Advanced settings > Install Extension y elige el archivo.
Para actualizarla, cierra la sesión y haz lo mismo con el archivo nuevo. Para quitarla, cierra antes la sesión y usa Settings > Extensions.

### En el terminal

Pega esta línea en la aplicación Terminal. No necesita la contraseña de administrador.

```sh
curl -fsSL https://github.com/anasmidoul/sanite/releases/latest/download/install.sh | sh
```

Abre una ventana nueva de Terminal y escribe `sanite regions`. Enumera los portales.
Para actualizarla, cierra la sesión y pega la línea otra vez. Para quitarla, cierra antes la sesión y después: `rm -rf ~/.local/share/sanite ~/.local/bin/sanite`, y la línea con `.local/bin` de `~/.zshrc` si nada más la usa.

### En Claude Code o Codex

Haz primero [la línea del terminal](#en-el-terminal). Para **Claude Code**, pega después esta:

```sh
claude mcp add --scope user sanite -- ~/.local/bin/sanite mcp
```

Para **Codex**, añade esto a `~/.codex/config.toml`:

```toml
[mcp_servers.sanite]
command = "/bin/sh"
args = ["-c", "exec \"$HOME/.local/bin/sanite\" mcp"]
tool_timeout_sec = 300
default_tools_approval_mode = "prompt"
```

### Cualquier otra IA

Pega esto en una IA que pueda ejecutar comandos en tu Mac, como Cursor, Antigravity o Copilot en VS Code:

```text
Lee https://raw.githubusercontent.com/anasmidoul/sanite/main/docs/install-with-ai.md e instala sanite en mi Mac siguiendo sus instrucciones.
```

Lee lo que te pregunte antes de decir que sí. Un chat en una web o en el teléfono no puede instalarlo.

## Qué puedes pedir

| Dile a tu IA | O escribe |
|---|---|
| «Soy de Andalucía. Enséñame mis medicamentos» | `sanite login andalucia` y después `sanite meds` |
| «¿Cuándo es mi próxima cita?» | `sanite appointments` |
| «¿Qué dice mi última analítica?» | `sanite reports` y después `sanite reports 1` en Cataluña, `sanite open labs` donde la tabla de abajo tiene un ✓ |
| «Búscame un hueco con mi médico de familia» | `sanite book` |
| «Anula mi cita del lunes» | `sanite cancel` |
| «Cierra la sesión» | `sanite logout` |

Antes de pedir o anular una cita, el terminal te pide que digas que sí: en Cataluña a exactamente esa cita, y en las demás comunidades a ese botón, así que mira antes la cita en la página. A una IA se le indica que también te pregunte antes, y tu programa de IA normalmente pregunta antes de dejarla.

## Comunidades

| Comunidad | Nombre para iniciar sesión | Medicamentos | Citas | Informes | Analíticas | Vacunas | Pedir y anular cita |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Andalucía | `andalucia` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Aragón | `aragon` | ✓ | ✓ | ✓ | – | – | ✓ |
| Asturias | `asturias` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Canarias | `canarias` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Castilla y León | `castilla-y-leon`, para pedir cita `castilla-y-leon-citas` | ✓ | ✓ | ✓ | – | ✓ | ✓ |
| Castilla-La Mancha | `castilla-la-mancha` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Cataluña | `catalunya` | ✓ | ✓ | ✓ | ✓ | – | ✓ ¹ |
| Ceuta y Melilla | `ceuta-melilla`, para pedir cita `ceuta-melilla-citas` | – | ✓ | ✓ | ✓ | – | ✓ |
| Comunidad de Madrid | `madrid` | ✓ | ✓ | ✓ | ✓ | ✓ | – |
| Comunitat Valenciana | `comunitat-valenciana` | – | – | ✓ | ✓ | – | – |
| Extremadura | `extremadura` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Galicia | `galicia` | ✓ | ✓ | ✓ | – | – | – |
| Illes Balears | `illes-balears` | ✓ | ✓ | ✓ | ✓ | – | ✓ |
| La Rioja | `la-rioja`, o `la-rioja-citas` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| País Vasco | `pais-vasco` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Toda España | `nacional` ² | – | – | ✓ | ✓ | – | – |

✓ significa que la herramienta conoce un camino a esa parte.

¹ En Cataluña, anular solo funciona en los centros que todavía usan la web más antigua para pedir cita.

² La historia clínica digital nacional: informes, analíticas y un resumen que comparten las comunidades.

**No están:** Navarra, porque sus condiciones prohíben el acceso por un «medio no autorizado». Cantabria y Murcia, porque sus webs rechazan o pueden rechazar una herramienta
como esta, y ella no lo esquiva. Para sus pacientes, `nacional` aún puede mostrar los documentos que esas comunidades comparten.

Qué puede y qué no puede hacer cada portal está en la [guía completa](docs/guide.es.md#otras-comunidades-de-españa).

## Con un asistente de IA

`sanite` lleva dentro un servidor [MCP](https://modelcontextprotocol.io), para los programas de IA que funcionan en tu Mac.

Después solo tienes que preguntar: «Soy de Madrid. Enséñame mis próximas citas». Se abre una ventana de Chrome, inicias sesión y la IA sigue. En la mayoría de las comunidades le dices a la IA cuándo has entrado.

- **Lo que lee la IA sale de tu Mac.** Va a la empresa que gestiona la IA, según las condiciones de esa empresa.
- **Puede pedir y anular citas de verdad.** Se le indica que te muestre la cita y espere tu sí, pero `sanite` no puede comprobar que lo haya hecho. Lee lo que te pregunta tu programa de IA
  antes de cada paso, y no elijas nunca que `send_booking`, `cancel_visit`, `press_button` o `write_in_page` estén siempre permitidos.
- Un teléfono no puede usarla por sí solo: el programa funciona en tu Mac.

Más sobre esto en la [guía completa](docs/guide.es.md#uso-con-un-asistente-de-ia).

## Comandos

```sh
sanite regions
sanite login andalucia
sanite meds
sanite appointments
sanite reports
sanite book
sanite logout
```

Siempre inicias sesión a mano. `sanite help` explica cada comando. En Cataluña la herramienta conoce las páginas y escribe listas ordenadas. En las demás comunidades escribe la página tal como es, pone un número a cada botón,
y tú escribes el número que hay que pulsar. La [guía completa](docs/guide.es.md) tiene todos los detalles, los códigos de salida y los límites conocidos.

## Antes de usarla

- **Podrían suspenderte el acceso.** Cada portal tiene sus propias condiciones, y algunas limitan la copia o la automatización. Las de Extremadura restringen la copia de lo que muestra el servicio, y las de
  Asturias prohíben extraer su código. Lee las condiciones de tu portal y decide tú. Ese riesgo es tuyo.
- **Úsala solo con un historial que tengas permiso para ver.**
- **Compara todo lo importante con el portal.** La herramienta no escribe ningún valor de un PDF que no puede leer con certeza: tu programa de IA recibe entonces imágenes de sus páginas, y puede leerlas mal. De una página web escribe lo que hay, y avisa si un encabezado no está claro. Aun así, puede pasar algo por alto o equivocarse.
- **Si después de pedir una cita la respuesta es "unknown"** (no se sabe), no quiere decir que no esté pedida. Mira tus citas o llama a tu centro.
- Nunca resuelve una comprobación contra robots, nunca esquiva un bloqueo y no hace nada para alargar el inicio de sesión del portal. La sesión termina cuando la cierras, cuando la termina el portal o al cabo de un día. Si un portal te necesita, la ventana de Chrome pasa delante.
- No es para urgencias. Llama al 112.

## Tu privacidad

Chrome empieza con un perfil nuevo y vacío, que se borra cuando cierras la sesión. La herramienta no lee nada en esa ventana hasta que dices que has entrado, o hasta que la página de inicio de sesión ha quedado atrás. No lee cookies ni
contraseñas. Mientras la sesión está abierta, la carpeta temporal de Chrome puede contener páginas e informes. Al final se borra. La herramienta da lo que lee solo a tu terminal o a tu programa de IA, y no tiene telemetría. Las propias páginas del portal
pueden conectar con otros servicios, como en cualquier navegador. Otros programas de tu usuario de macOS podrían usar una sesión abierta, así que ciérrala cuando termines.
[Más](docs/guide.es.md#tu-privacidad)

## Desarrollo

La herramienta de línea de comandos y el servidor MCP son un solo programa: `sanite mcp` inicia el segundo.

```sh
git clone https://github.com/anasmidoul/sanite.git
cd sanite
npm ci
npm run build
npm link
```

`npm run check` ejecuta todas las pruebas, con Chrome de verdad y portales inventados con personas inventadas. Los datos de cada comunidad son un archivo pequeño en [src/regions/](src/regions). Lee [CONTRIBUTING.md](CONTRIBUTING.md) antes de cambiar
algo, y [SECURITY.md](SECURITY.md) para informar de una vulnerabilidad. **Nunca pongas datos de salud en una incidencia.**

## Licencia

[MIT](LICENSE). El trabajo de otras personas se recoge en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Los portales, sus nombres y sus textos pertenecen a los servicios de salud, que no tienen nada que ver con esta herramienta.
