# Contribuir

Gracias. Hay dos reglas por encima de todo.

1. **Nunca datos de salud.** Ni en incidencias, pull requests, pruebas, commits o capturas: nada de lo que escribe `sanite`, ni nombres, fechas, centros o medicamentos reales, ni informes reales. Las pruebas usan un portal inventado con personas inventadas. `sanite inspect` escribe la estructura sin tus datos, pero léelo antes de compartirlo.
2. **La herramienta solo cambia algo cuando la persona dice que sí exactamente a eso.** Lee, y puede pedir o anular una cita, pulsando una vez y sin repetirlo nunca por sí sola. No oculta que es un programa, no esquiva bloqueos, no guarda inicios de sesión, no mantiene viva una sesión ni llama a la interfaz privada del portal. Un cambio que necesite algo de esto no se acepta.

## Antes de escribir código

Abre una incidencia para todo lo que sea más que un arreglo pequeño. El proyecto es pequeño a propósito: pocas funciones y pocas dependencias.

Un fallo nunca puede parecer una lista vacía, y un valor médico nunca se adivina. En caso de duda, la herramienta se niega y dice por qué.

## Cómo trabajar en él

Necesitas macOS, Node.js 24 y Google Chrome.

```sh
npm ci
npm run build
npm run check
```

`npm link` hace que el `sanite` de todos los terminales sea esta copia.

`npm run extension` crea los dos archivos de una versión en `extension/out`: `sanite.mcpb`, que abre la aplicación Claude, e `install.sh`, que instala lo mismo en el terminal.

`npm run check` comprueba los tipos y el estilo y ejecuta todas las pruebas, con ventanas de Chrome reales que no ves. Tarda alrededor de un cuarto de hora.

- `src/portal.ts` y `src/page.ts` manejan los portales de las comunidades. `src/regions.ts` decide qué botones necesitan un sí, y cada archivo de `src/regions/` tiene los datos de un portal, sacados solo de sus páginas públicas. Si usas uno de esos portales, di qué parte no se ha encontrado: nunca lo que mostraba.
- Cataluña tiene código propio: `src/lms.ts` decide qué abrir y cuándo fiarse, `src/agent.ts` funciona dentro de las páginas de La Meva Salut y `src/older.ts`, dentro de la web de citas más antigua.
- `src/daemon.ts` lleva la sesión, y `src/mcp.ts` es el servidor MCP.
- `test/portal.ts` es el portal inventado, y `test/ppm.ts`, la web de citas inventada. Copia la estructura de la real, nunca su contenido.
- Una comprobación nueva necesita una prueba que falle sin ella. Compruébalo: quítala y mira.
- Los rótulos vienen de los textos públicos de cada portal. Busca las cosas por su función y su rótulo visible, no por el nombre de la clase.

No pruebes contra un portal real de forma automática. Si pruebas algo con tu propio historial, di solo sí o no sobre lo que ha funcionado.

Los mensajes del programa y los comentarios del código están en inglés. Puedes escribir las incidencias en castellano.

Al contribuir aceptas que tu trabajo tenga la [licencia MIT](LICENSE).
