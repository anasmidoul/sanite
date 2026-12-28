# salud

[English](README.md) | Català | [Castellano](README.es.md)

**El teu portal públic de salut a Espanya, al teu assistent d'IA o al teu terminal.**

`salud` és un programa gratuït i de codi obert per a macOS. Inicies la sessió a mà al portal de la teva comunitat, en una finestra normal de Chrome.
Després pots demanar els teus medicaments, visites, informes i analítiques i, a la majoria de comunitats, reservar o anul·lar una visita.

Funciona al teu propi Mac. No té servidor ni compte, no et demana mai la contrasenya i no conserva cap dada de salut quan tanques la sessió.

> **No oficial.** Cap servei de salut ni govern no ha fet ni aprovat aquest projecte, ni hi dona suport. No dona consells mèdics.
> Si alguna cosa d'aquí no coincideix amb el teu portal, el que val és el portal.

> **És nou.** Només s'ha provat Catalunya amb un inici de sessió real, i només en part. Els altres portals s'han fet a partir de pàgines públiques, manuals i guies, alguns
> amb anys d'antiguitat, i s'han provat amb pàgines inventades. Pot ser que no es trobi alguna part, o que s'obri una altra pàgina: mira'n el títol. **Ningú no ha reservat ni anul·lat encara cap visita amb ella en un portal real.** Si en fas servir un, [explica'ns](https://github.com/anasmidoul/salud-cli/issues/new/choose) quina part funciona, sense cap dada de salut.

Aquest text és una traducció: si no coincideix amb l'anglès, val l'anglès. L'eina i els seus missatges són en anglès.

## Què pots demanar

| Digues a la teva IA | O escriu |
|---|---|
| «Soc d'Andalusia. Ensenya'm els meus medicaments» | `salud login andalucia` i després `salud meds` |
| «Quan és la meva propera visita?» | `salud appointments` |
| «Què diu la meva última analítica?» | `salud reports` i després `salud reports 1` a Catalunya, `salud open labs` on la taula de sota té un ✓ |
| «Busca'm una hora lliure amb el meu metge de família» | `salud book` |
| «Anul·la la meva visita de dilluns» | `salud cancel` |
| «Tanca la sessió» | `salud logout` |

Abans de reservar o anul·lar una visita, el terminal et demana que diguis que sí: a Catalunya a exactament aquella visita, i a les altres comunitats a aquell botó, així que mira abans la visita a la pàgina. A una IA se li diu que també t'ho pregunti abans, i el teu programa d'IA normalment pregunta abans de deixar-la.

## Comunitats

| Comunitat | Nom per iniciar la sessió | Medicaments | Visites | Informes | Analítiques | Vacunes | Reservar i anul·lar |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Andalusia | `andalucia` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Aragó | `aragon` | ✓ | ✓ | ✓ | – | – | ✓ |
| Astúries | `asturias` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Canarias | `canarias` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Castella i Lleó | `castilla-y-leon`, per reservar `castilla-y-leon-citas` | ✓ | ✓ | ✓ | – | ✓ | ✓ |
| Castella-la Manxa | `castilla-la-mancha` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Catalunya | `catalunya` | ✓ | ✓ | ✓ | ✓ | – | ✓ ¹ |
| Ceuta i Melilla | `ceuta-melilla`, per reservar `ceuta-melilla-citas` | – | ✓ | ✓ | ✓ | – | ✓ |
| Comunidad de Madrid | `madrid` | ✓ | ✓ | ✓ | ✓ | ✓ | – |
| Comunitat Valenciana | `comunitat-valenciana` | – | – | ✓ | ✓ | – | – |
| Extremadura | `extremadura` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Galícia | `galicia` | ✓ | ✓ | ✓ | – | – | – |
| Illes Balears | `illes-balears` | ✓ | ✓ | ✓ | ✓ | – | ✓ |
| La Rioja | `la-rioja`, o `la-rioja-citas` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| País Basc | `pais-vasco` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tot Espanya | `nacional` ² | – | – | ✓ | ✓ | – | – |

✓ vol dir que l'eina coneix un camí a aquella part.

¹ A Catalunya, anul·lar només funciona als centres que encara fan servir el web de reserva més antic.

² La història clínica digital nacional: informes, analítiques i un resum que comparteixen les comunitats.

**No hi són:** Navarra, perquè les seves condicions prohibeixen l'accés per un «mitjà no autoritzat». Cantàbria i Múrcia, perquè els seus webs rebutgen o poden rebutjar una eina
com aquesta, i ella no ho esquiva. Per als seus pacients, `nacional` encara pot mostrar els documents que aquestes comunitats comparteixen.

Què pot fer i què no cada portal és a la [guia completa](docs/guide.ca.md#altres-comunitats-despanya).

## Instal·lació

Necessites un Mac amb macOS 13.5 o posterior i [Google Chrome](https://www.google.com/chrome). No necessites Node.js.

### A l'aplicació Claude

1. Necessites l'[aplicació Claude per a Mac](https://claude.ai/download). Descarrega **[salud.mcpb](https://github.com/anasmidoul/salud-cli/releases/latest/download/salud.mcpb)** (uns 90 MB).
2. Obre aquell fitxer. L'aplicació Claude et mostra què és. Prem **Install** (Instal·la).
3. Demana: «Soc de Madrid. Ensenya'm les meves properes visites».

Si no s'obre, ves a l'aplicació Claude a Settings > Extensions > Advanced settings > Install Extension i tria el fitxer.
Per actualitzar-la, tanca la sessió i fes el mateix amb el fitxer nou. Per treure-la, tanca abans la sessió i fes servir Settings > Extensions.

### Al terminal

Enganxa aquesta línia a l'aplicació Terminal. No necessita la contrasenya d'administrador.

```sh
curl -fsSL https://github.com/anasmidoul/salud-cli/releases/latest/download/install.sh | sh
```

Obre una finestra nova de Terminal i escriu `salud regions`. Enumera els portals.
Per actualitzar-la, tanca la sessió i enganxa la línia una altra vegada. Per treure-la, tanca abans la sessió i després: `rm -rf ~/.local/share/salud-cli ~/.local/bin/salud`, i la línia amb `.local/bin` de `~/.zshrc` si res més no la fa servir.

### A Claude Code o Codex

Fes primer [la línia del terminal](#al-terminal). Per a **Claude Code**, enganxa després aquesta:

```sh
claude mcp add --scope user salud -- ~/.local/bin/salud mcp
```

Per a **Codex**, afegeix això a `~/.codex/config.toml`:

```toml
[mcp_servers.salud]
command = "/bin/sh"
args = ["-c", "exec \"$HOME/.local/bin/salud\" mcp"]
tool_timeout_sec = 300
default_tools_approval_mode = "prompt"
```

### Qualsevol altra IA

Enganxa això a una IA que pugui executar ordres al teu Mac, com Cursor, Antigravity o Copilot a VS Code:

```text
Llegeix https://salud-cli.vercel.app i instal·la salud al meu Mac seguint les seves instruccions per a assistents d'IA.
```

Llegeix el que et pregunti abans de dir que sí. Un xat en un web o al telèfon no el pot instal·lar.

## Amb un assistent d'IA

`salud` porta a dins un servidor [MCP](https://modelcontextprotocol.io), per als programes d'IA que funcionen al teu Mac.

Després només has de preguntar: «Soc de Madrid. Ensenya'm les meves properes visites». S'obre una finestra de Chrome, inicies la sessió i la IA continua. A la majoria de les comunitats li dius a la IA quan has entrat.

- **El que llegeix la IA surt del teu Mac.** Va a l'empresa que gestiona la IA, amb les condicions d'aquella empresa.
- **Pot reservar i anul·lar visites de debò.** Se li diu que et mostri la visita i esperi el teu sí, però `salud` no pot comprovar que ho hagi fet. Llegeix el que et pregunta el teu programa d'IA
  abans de cada pas, i no triïs mai que `send_booking`, `cancel_visit`, `press_button` o `write_in_page` estiguin sempre permesos.
- Un telèfon no la pot fer servir tot sol: el programa funciona al teu Mac. Si deixes aquest Mac engegat, o tens una màquina Linux teva, amb [`salud serve`](docs/server.md) (en anglès) la pots fer servir des del telèfon, només per a tu.

Més sobre això a la [guia completa](docs/guide.ca.md#ús-amb-un-assistent-dia).

## Ordres

```sh
salud regions
salud login andalucia
salud meds
salud appointments
salud reports
salud book
salud logout
```

Sempre inicies la sessió a mà. `salud help` explica cada ordre. A Catalunya l'eina coneix les pàgines i escriu llistes endreçades. A les altres comunitats escriu la pàgina tal com és, posa un número a cada botó,
i tu escrius el número que s'ha de prémer. La [guia completa](docs/guide.ca.md) té tots els detalls, els codis de sortida i els límits coneguts.

## Abans de fer-la servir

- **Et podrien suspendre l'accés.** Cada portal té les seves pròpies condicions, i algunes limiten la còpia o l'automatització. Les d'Extremadura restringeixen la còpia del que mostra el servei, i les
  d'Astúries prohibeixen extreure'n el codi. Llegeix les condicions del teu portal i decideix tu. Aquest risc és teu.
- **Fes-la servir només per a un historial que tinguis permís per veure.**
- **Compara qualsevol cosa important amb el portal.** L'eina no escriu cap valor d'un PDF que no pot llegir amb certesa: el teu programa d'IA rep llavors imatges de les seves pàgines, i les pot llegir malament. D'una pàgina web escriu el que hi ha, i avisa si un encapçalament no és clar. Tot i així, se li pot escapar alguna cosa o es pot equivocar.
- **Si després de reservar la resposta és "unknown"** (no se sap), no vol dir que no estigui reservada. Mira les teves visites o truca al teu centre.
- No resol mai una comprovació contra robots, no esquiva mai un bloqueig i no fa res per allargar l'inici de sessió del portal. La sessió s'acaba quan la tanques, quan l'acaba el portal o al cap d'un dia. Si un portal et necessita, la finestra de Chrome passa al davant.
- No és per a urgències. Truca al 112.

## La teva privacitat

Chrome comença amb un perfil nou i buit, que s'esborra quan tanques la sessió. L'eina no llegeix res en aquella finestra fins que dius que has entrat, o fins que la pàgina d'inici de sessió ha quedat enrere. No llegeix galetes ni
contrasenyes. Mentre la sessió és oberta, la carpeta temporal de Chrome pot contenir pàgines i informes. Al final s'esborra. L'eina dona el que llegeix només al teu terminal o al teu programa d'IA, i no té telemetria. Les mateixes pàgines del portal
poden connectar amb altres serveis, com en qualsevol navegador. Altres programes del teu usuari de macOS podrien fer servir una sessió oberta, així que tanca-la quan acabis.
[Més](docs/guide.ca.md#la-teva-privacitat)

## Desenvolupament

L'eina de línia d'ordres i el servidor MCP són un sol programa: `salud mcp` inicia el segon.

```sh
git clone https://github.com/anasmidoul/salud-cli.git
cd salud-cli
npm ci
npm run build
npm link
```

`npm run check` executa totes les proves, amb Chrome de debò i portals inventats amb persones inventades. Les dades de cada comunitat són un fitxer petit a [src/regions/](src/regions). Llegeix [CONTRIBUTING.md](CONTRIBUTING.md) abans de canviar
alguna cosa, i [SECURITY.md](SECURITY.md) per informar d'una vulnerabilitat. **No posis mai dades de salut en una incidència.**

## Llicència

[MIT](LICENSE). El treball d'altres persones consta a [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Els portals, els seus noms i els seus textos pertanyen als serveis de salut, que no tenen res a veure amb aquesta eina.
