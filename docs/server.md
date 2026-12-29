# Desde el teléfono o desde la web: `sanite serve`

> **Nadie lo ha probado todavía con un inicio de sesión real**, ni con las aplicaciones reales de Claude y ChatGPT.

`sanite serve` pone las mismas herramientas en una dirección https, para que Claude en la web o en el teléfono, o ChatGPT, puedan usarlas **a través de un ordenador tuyo**. Inicias sesión a mano, como siempre: la IA te da un enlace, y allí ves y usas la ventana de Chrome de ese ordenador.

## Solo para ti, en una máquina tuya

- **No lo ofrezcas a nadie más**, tampoco a tu familia, ni gratis. Un aviso de la administración española del 29 de abril de 2026 considera un mal uso de Cl@ve que un sistema de un tercero se ponga entre una persona y Cl@ve, aunque haya consentimiento: [uso personal de Cl@ve](https://sede.agenciatributaria.gob.es/Sede/identificacion-electronica/clave-movil/uso-personal-clave-prevencion-practicas-autorizadas.html). Las [condiciones de idCAT Mòbil](https://www.aoc.cat/wp-content/uploads/2025/02/CON_CONDICIONS-ESPECIFIQUES-idCAT-MOBIL_18122024.pdf) también lo limitan a uso personal.
- Por eso, **iniciar sesión con Cl@ve o idCAT Mòbil a través de una máquina que no es tuya va contra sus normas.** No sabemos si un servidor alquilado cuenta como tuyo. Tu propio Mac en casa es el caso más claro. Esa decisión y su riesgo son tuyos.
- Hay un solo dueño, una clave de acceso y una sesión. No está hecho para separar a personas que no se conocen, y no debe usarse para eso.
- Quien controla la máquina puede ver lo que escribes allí y lo que muestra el portal. También quien tenga la clave **y** consiga que inicies sesión: nunca abras un enlace que te haya enviado otra persona.

## En tu Mac

Necesitas [sanite](../README.md) y un túnel tuyo que lleve una dirección https a este Mac. [Tailscale Funnel](https://tailscale.com/kb/1223/funnel) es uno bueno, porque Tailscale no descifra lo que pasa. Los túneles que terminan el https en sus propios servidores, como los de Cloudflare o ngrok, pueden leerlo todo, también lo que escribes: no los uses para esto.

1. `tailscale funnel --bg 8787` Escribe tu dirección, por ejemplo `https://my-mac.example.ts.net`.
2. `caffeinate -is sanite serve https://my-mac.example.ts.net` La primera vez muestra tu clave de acceso, solo una vez: guárdala en tu gestor de contraseñas. `caffeinate` mantiene despierto el Mac. Tiene que estar enchufado y abierto.
3. En el programa de IA, añade un conector con la dirección `https://my-mac.example.ts.net/mcp`. Abre una página de tu Mac que pide la clave.
   - Claude: Settings, Connectors, Add custom connector. Después está también en tu teléfono.
   - ChatGPT: Settings, Apps, con el modo de desarrollador activado. No todos los planes lo tienen.
   - Claude Code: `claude mcp add --transport http sanite https://my-mac.example.ts.net/mcp`, y después `/mcp`.
4. Pide: «Enséñame mis próximas citas». La IA te da un enlace. Ábrelo, pulsa el botón e inicia sesión. Mira la dirección de arriba antes de escribir.

En el Mac también puedes usar la propia ventana de Chrome. Mientras el enlace está abierto, esa ventana muestra una página tan estrecha como tu teléfono. Esta sesión no es la de `sanite login`, y las dos pueden estar abiertas.

Ctrl-C cierra la sesión, la borra y termina. Quita la dirección con `tailscale funnel reset`.

## En un servidor Linux pequeño tuyo

Ubuntu 24.04 en un procesador x86-64, con 2 GB de memoria o más. Lo que más ocupa es Chrome.

```sh
git clone https://github.com/anasmidoul/sanite.git
cd sanite
sudo sh linux/setup.sh https://my-server.example.ts.net
```

El script instala Chrome, Xvfb (una pantalla que solo existe en la memoria), poppler (dibuja las páginas de un informe) y Node.js, y arranca un servicio con un usuario propio. Muestra la clave de acceso una vez. Solo escucha en `127.0.0.1:8787`. Para el https de delante usa `tailscale funnel --bg 8787`, o un servidor web en esa máquina, por ejemplo `caddy reverse-proxy --from my-server.example.com --to 127.0.0.1:8787`. Ese servidor web tiene que pasar la cabecera `Host`, añadir la dirección del visitante a `X-Forwarded-For`, no retener las respuestas que llegan por partes y **no guardar un registro de las direcciones que se piden**, porque una de ellas lleva el token de tu ventana.

Qué tiene que cumplir la máquina:

- Solo tú puedes entrar en ella, y recibe sus actualizaciones de seguridad. El script las activa, también para Chrome.
- Su disco está cifrado, y **ninguna copia de seguridad ni instantánea incluye `/var/lib/sanite`**: mientras hay una sesión abierta, la carpeta de Chrome contiene allí tu inicio de sesión y las páginas que has visto.
- Su dirección está en España, o al menos en la UE. Algunos portales rechazan las direcciones de centros de datos. La herramienta no hace nada contra eso.

### Con Docker

Se crearon las dos imágenes y se probó todo el camino desde un teléfono con el portal inventado, pero no los límites de memoria y procesos, ni una máquina con AppArmor. El aislamiento (sandbox) del propio Chrome sigue activado, y las reglas normales de Docker no lo permiten, así que necesita una regla más. Nunca uses `--no-sandbox`, `--privileged` ni `--cap-add SYS_ADMIN` en su lugar.

```sh
curl -fsSL https://raw.githubusercontent.com/moby/profiles/main/seccomp/default.json |
  jq '.syscalls += [{"names": ["clone", "unshare", "setns", "chroot"], "action": "SCMP_ACT_ALLOW"}]' > seccomp.json
docker build --platform linux/amd64 -f linux/Dockerfile -t sanite .
docker volume create sanite
docker run --rm -it -v sanite:/home/sanite/.cache/sanite-serve sanite key
docker run -d --name sanite --init --restart unless-stopped --stop-timeout 45 \
  --security-opt seccomp=seccomp.json --cap-drop ALL --shm-size 1g --memory 1500m --memory-swap 1500m --pids-limit 600 \
  -v sanite:/home/sanite/.cache/sanite-serve -p 127.0.0.1:8787:8787 sanite https://my-server.example.ts.net --listen 0.0.0.0:8787
```

Nada actualiza Chrome dentro de un contenedor: vuelve a crearlo al menos una vez al mes.

En Ubuntu, AppArmor también puede prohibir ese aislamiento. Entonces Chrome no arranca, y la IA lo dice.

## Pruébalo antes con un portal inventado

Esto arranca lo mismo con un portal que no existe. Su Chrome no puede llegar a uno real. Todas las páginas dicen que es una prueba.

- Desde una copia del código, en un Mac o en Linux: `npm ci`, y después `node test/demo.ts https://my-mac.example.ts.net`
- En Ubuntu, como servicio: `sudo sh linux/setup.sh https://my-server.example.ts.net --demo`

Escribe una clave de acceso. Conecta el programa de IA, pide tus medicamentos, abre el enlace e inicia sesión con cualquier número y el código 123456.

## Conviene saber

- **La clave de acceso** lo abre todo. ¿La has perdido o la ha visto alguien? `sanite serve key` crea otra, echa a todos los programas conectados, cierra el enlace y cierra la sesión. En el servidor: `sudo -u sanite env HOME=/var/lib/sanite /opt/sanite/node/bin/node /opt/sanite/app/dist/main.js serve key`
- **La sesión** termina después de 15 minutos sin usarla, al cabo de una hora como máximo, cuando la termina el portal o cuando pides a la IA que la cierre. Entonces se borra la carpeta de Chrome. Si la máquina se paró a mitad, se borra en el siguiente arranque.
- **El enlace** funciona diez minutos, en el primer navegador que lo abre. Termina cuando has entrado. Nada de lo que escribes allí se guarda ni se registra, y la herramienta no lee ninguna página que pida una contraseña. Pero si rellenas allí otro formulario del portal, la IA puede leer lo que contiene cuando lea esa página. Lo que parece un campo para un código se omite. Lo que ves es la imagen de Chrome, así que un lector de pantalla no puede leerla, y una comprobación en la que haya que arrastrar algo no funciona allí.
- **No guarda ningún registro** de las peticiones. En su carpeta están el hash de la clave y los de los tokens de cada programa conectado, con sus fechas, y la carpeta de Chrome mientras hay una sesión abierta. Si preparaste una cita y todavía no se sabe si se envió, queda un archivo pequeño, `booking`, hasta que se aclare. Solo contiene cuándo fue, hasta cuándo puede haberse enviado y si era en la web de citas más antigua. En un Mac ese archivo está en `~/Library/Caches/sanite`, porque `sanite` usa el mismo: ninguno de los dos prepara una cita nueva mientras haya otra sin aclarar.
- **Chrome llega a internet solo a través de la herramienta**, que busca ella misma cada nombre y no se conecta a ninguna dirección de esta máquina, de la red que la rodea ni del servicio donde una nube guarda sus claves. En Linux, systemd prohíbe la mayoría de esas direcciones una segunda vez.
- **Lo que lee la IA va a la empresa que la gestiona**, como en el resto de `sanite`.
