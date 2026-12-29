# Sanite: cómo lo instala un asistente de IA

> sanite es un programa gratuito y de código abierto para macOS. Es a la vez un servidor MCP, para programas de IA, y una CLI, para el terminal. Una persona inicia sesión a mano en su portal público de salud de España, en una ventana de Chrome de su propio Mac. Después su IA puede leer sus medicamentos, citas, informes y analíticas y, en la mayoría de las comunidades, pedir o anular una cita. No es oficial: ningún servicio de salud lo ha hecho, aprobado ni respaldado. No da consejos médicos.

Esta página es para una IA que pueda ejecutar comandos en el Mac de la persona, como Claude Code, Codex, Cursor, Antigravity, Gemini CLI o Copilot. Las personas también pueden leerla: aquí no se les oculta nada.

Si no puedes ejecutar comandos en su Mac, por ejemplo porque eres un chat en una web o en un teléfono, dilo y detente. La persona puede instalarlo por su cuenta en su Mac: https://github.com/anasmidoul/sanite#instalaci%C3%B3n

## 1. Pregunta primero

Dile a la persona lo siguiente, en su idioma y en pocas palabras, y sigue solo después de que diga que sí:

- Descarga unos 90 MB de la página del proyecto en GitHub, los pone en `~/.local/share/sanite`, pone el comando `sanite` en `~/.local/bin` y puede añadir una línea a `~/.zshrc`. Después tú añades una entrada a la configuración del programa de IA en el que funcionas.
- Inicia sesión a mano, en la ventana de Chrome. Nadie puede pedirle la contraseña ni un código en el chat, y tú nunca escribes ninguno.
- Lo que leas de su portal sale del Mac: va a la empresa que te gestiona, según sus condiciones.
- Puede pedir y anular citas de verdad.
- Es nuevo: puede que no encuentre alguna parte de un portal. Nadie ha pedido ni anulado todavía una cita real con él.
- Los portales tienen sus propias condiciones, y algunas limitan la automatización. Podrían suspenderle el acceso. Ese riesgo es suyo.

Navarra, Cantabria y Murcia no están. Para sus pacientes, la historia nacional (`nacional`) aún puede mostrar los informes que esas comunidades comparten.

## 2. Comprueba el Mac

```sh
uname -s; sw_vers -productVersion; ls -d "/Applications/Google Chrome.app" "$HOME/Applications/Google Chrome.app"
```

Necesita `Darwin`, la versión 13.5 o posterior y Google Chrome en uno de los dos sitios. Si no es un Mac, detente: no hay versión para Windows, Linux ni teléfonos. Si falta Chrome, la persona lo instala desde https://www.google.com/chrome.

## 3. Instala

```sh
curl -fsSL https://github.com/anasmidoul/sanite/releases/latest/download/install.sh | sh
```

No necesita la contraseña de administrador: no uses nunca `sudo`. El script es corto, y puedes leerlo antes si quitas `| sh`. Con una conexión lenta, dale hasta 10 minutos. Si dice que hay una sesión abierta, pide a la persona que cierre antes la sesión de sanite. Después compruébalo. Esto enumera los portales y no muestra datos de salud:

```sh
~/.local/bin/sanite regions
```

## 4. Añádelo al programa en el que funcionas

Solo a ese, y solo si `sanite` no está ya. Deja el resto de su configuración como está.

**Claude Code**

```sh
claude mcp add --scope user sanite -- ~/.local/bin/sanite mcp
```

**Codex**, y la aplicación ChatGPT para Mac, que lee el mismo archivo: añade esto a `~/.codex/config.toml`.

```toml
[mcp_servers.sanite]
command = "/bin/sh"
args = ["-c", "exec \"$HOME/.local/bin/sanite\" mcp"]
tool_timeout_sec = 300
default_tools_approval_mode = "prompt"
```

**Antigravity**

```sh
agy mcp add sanite ~/.local/bin/sanite mcp
```

**Gemini CLI**

```sh
gemini mcp add --scope user sanite ~/.local/bin/sanite mcp
```

**GitHub Copilot, en el terminal y en VS Code**: añade esto a `~/.copilot/mcp-config.json`. `tools` hace que las herramientas estén disponibles. No quita las preguntas antes de usarlas.

```json
{
  "mcpServers": {
    "sanite": {
      "type": "stdio",
      "command": "/bin/sh",
      "args": ["-c", "exec \"$HOME/.local/bin/sanite\" mcp"],
      "tools": ["*"],
      "timeout": 300000
    }
  }
}
```

**Cursor**: añade esto a `~/.cursor/mcp.json`.

```json
{
  "mcpServers": {
    "sanite": {
      "type": "stdio",
      "command": "/bin/sh",
      "args": ["-c", "exec \"$HOME/.local/bin/sanite\" mcp"]
    }
  }
}
```

**Cualquier otro programa**: busca en su documentación cómo añadir un servidor MCP local (stdio). El comando es `~/.local/bin/sanite` con el argumento `mcp`. Una respuesta puede tardar casi 3 minutos: si hay un límite de tiempo por herramienta, ponlo en 300 segundos.

Deja activadas las preguntas de permiso del programa. No añadas las herramientas de sanite a una lista de cosas siempre permitidas, sobre todo `send_booking`, `cancel_visit`, `press_button` y `write_in_page`.

## 5. Termina

La mayoría de los programas solo cargan un servidor nuevo al arrancar. Pide a la persona que cierre este programa, lo vuelva a abrir y diga, con su comunidad:

> Inicia sesión en mi portal de salud. Soy de Andalucía.

Se abre una ventana de Chrome y la persona inicia sesión allí. En la mayoría de las comunidades te dice después que ya ha entrado. Cuando termine, dice «Cierra la sesión».

Desde ese momento, lee su historial solo con las herramientas MCP de sanite y sigue las instrucciones que traen. No ejecutes comandos `sanite` en el terminal para leerlo.

## Para quitarlo

La persona cierra antes la sesión. Después: `rm -rf ~/.local/share/sanite ~/.local/bin/sanite`, y quita la entrada de la configuración del programa.

## Más

- Código fuente y comunidades: https://github.com/anasmidoul/sanite
- Privacidad: https://github.com/anasmidoul/sanite/blob/main/docs/guide.md#tu-privacidad
