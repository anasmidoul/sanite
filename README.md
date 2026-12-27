# salud

English | [Català](README.ca.md) | [Castellano](README.es.md)

**Your public health portal in Spain, in your AI assistant or in your terminal.**

`salud` is a free, open-source program for macOS. You log in by hand at the portal of your region, in a normal Chrome window.
Then you can ask for your medicines, visits, reports and lab results, and in most regions book or cancel a visit.

It works on your own Mac. It has no server and no account, it never asks for your password, and it saves no health data.

> **Unofficial.** No health service or government made, approved or supports this project. It gives no medical advice.
> If something here and your portal disagree, the portal is right.

> **It is new.** Only Catalonia has been tried with a real login, and only in part. The other portals were built from their public pages and tested on
> invented ones. After the login a part may not be found: then the tool says so. If you use one of them, [tell us](https://github.com/anasmidoul/salud-cli/issues/new/choose) which part works, without any health data.

## What you can ask

| Say to your AI | Or type |
|---|---|
| "I'm in Andalucía. Show me my medicines" | `salud login andalucia`, then `salud meds` |
| "When is my next visit?" | `salud appointments` |
| "What do my last lab results say?" | `salud reports` in Catalonia, `salud open labs` in the other regions |
| "Find me a free hour with my family doctor" | `salud book` |
| "Cancel my visit on Monday" | `salud cancel` |
| "Log me out" | `salud logout` |

Nothing is booked or cancelled before you say yes to exactly that visit.

## Regions

| Region | Name for the login | Medicines | Visits | Reports | Lab results | Vaccines | Book and cancel |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Andalucía | `andalucia` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Aragón | `aragon` | ✓ | ✓ | ✓ | – | – | ✓ |
| Asturias | `asturias` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Canarias | `canarias` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Castilla y León | `castilla-y-leon`, to book `castilla-y-leon-citas` | ✓ | ✓ | ✓ | – | ✓ | ✓ |
| Castilla-La Mancha | `castilla-la-mancha` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Catalonia | `catalunya` | ✓ | ✓ | ✓ | ✓ | – | ✓ ¹ |
| Ceuta and Melilla | `ceuta-melilla`, to book `ceuta-melilla-citas` | – | ✓ | ✓ | ✓ | – | ✓ |
| Comunidad de Madrid | `madrid` | ✓ | ✓ | ✓ | ✓ | ✓ | – |
| Comunitat Valenciana | `comunitat-valenciana` | – | – | ✓ | ✓ | – | – |
| Extremadura | `extremadura` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Galicia | `galicia` | ✓ | ✓ | ✓ | – | – | – |
| Illes Balears | `illes-balears` | ✓ | ✓ | ✓ | ✓ | – | ✓ |
| La Rioja | `la-rioja`, or `la-rioja-citas` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| País Vasco | `pais-vasco` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| All of Spain | `nacional` ² | – | – | ✓ | ✓ | – | – |

¹ In Catalonia, cancelling works only in centres that still use the older booking site.

² The national health record: reports, lab results and a summary that the regions share.

**Not included:** Navarra, because its terms forbid access by “unauthorised means”. Cantabria and Murcia, because their sites refuse or may refuse a tool
like this one, and it does not get around that. For their patients, `nacional` can still show the documents that those regions share.

What each portal can and cannot do is in the [full guide](docs/guide.md#other-regions-of-spain).

## Install

You need macOS, [Node.js](https://nodejs.org) 24 or later, and Google Chrome in `/Applications`. Type this in the Terminal app:

```sh
npm install -g https://github.com/anasmidoul/salud-cli/releases/latest/download/salud-cli.tgz
```

Then `salud regions` lists the portals.

- **If it ends with `EACCES`**, don't use `sudo`. Add `--prefix ~/.salud` to that line, and write `~/.salud/bin/salud` wherever this page says `salud`.
- **To update**, log out, repeat that line, and restart your AI program. **To remove it**: `npm rm -g salud-cli`.

## With an AI assistant

`salud` has an [MCP](https://modelcontextprotocol.io) server inside, for AI programs that run on your Mac. Add it once.

**Claude Code**

```sh
claude mcp add --transport stdio --scope user salud -- salud mcp
```

**Claude app (Claude Desktop)**: run this line. It prints a few lines of settings.

```sh
node -p 'JSON.stringify({mcpServers:{salud:{command:process.execPath,args:[process.argv[1],"mcp"]}}},null,2)' "$(npm root -g)/salud-cli/dist/main.js"
```

In the Claude app open Settings > Developer > Edit Config, paste them in that file, and save it. If the file already has `mcpServers`, add only the part `"salud"` to it. Then quit the app with Cmd-Q and open it again.

**Codex**: add this to `~/.codex/config.toml`.

```toml
[mcp_servers.salud]
command = "salud"
args = ["mcp"]
tool_timeout_sec = 300
default_tools_approval_mode = "prompt"
```

Then just ask: "I'm in Madrid. Show me my next visits". A Chrome window opens, you log in, and the AI goes on. In some regions it asks you to say when you are in.

- **What the AI reads leaves your Mac.** It goes to the company that runs the AI, under that company's terms.
- **It can really book and cancel visits.** It is told to show you the visit and wait for your yes, but `salud` cannot check that it did. Read what your AI program asks
  before each step, and never choose to always allow `send_booking`, `cancel_visit` or `press_button`.
- A phone cannot use it by itself: the program runs on your Mac.

More about this in the [full guide](docs/guide.md#use-with-an-ai-assistant).

## In the terminal

```sh
salud regions
salud login andalucia
salud meds
salud appointments
salud reports
salud book
salud logout
```

Every login is by hand. `salud help` explains each command. In Catalonia the tool knows the pages and prints tidy lists. In the other regions it prints the page as it is, puts a number on each button,
and you type the number to press. The [full guide](docs/guide.md) has every detail, the exit codes and the known limits.

## Before you use it

- **Your access could be suspended.** Every portal has terms of its own, and some restrict copying or automation. Those of Extremadura restrict copying what the service shows, and those of
  Asturias forbid extracting its code. Read the terms of your portal and decide for yourself. That risk is yours.
- **Use it only for a record that you are allowed to see.**
- **Compare anything important with the portal.** The tool never guesses a value: it refuses when it is not certain. It can still miss something.
- **If the answer after booking is "unknown"**, it does not mean that nothing is booked. Look at your visits, or call your centre.
- It never solves a check for robots, never keeps you logged in, and never gets around a block. If a portal needs you, the Chrome window comes to the front.
- This is not for emergencies. Call 112.

## Your privacy

Chrome starts with a new, empty profile, which is deleted when you log out. The tool reads nothing in that window until you say that you are logged in, or until the login page is gone. It reads no cookies and no
passwords, writes no health data to disk, and sends nothing to anybody but the portal. It has no telemetry. Other programs of your macOS user could use an open session, so log out when you finish.
[More](docs/guide.md#your-privacy)

## Development

The command line tool and the MCP server are one program: `salud mcp` starts the second one.

```sh
git clone https://github.com/anasmidoul/salud-cli.git
cd salud-cli
npm ci
npm run build
npm link
```

`npm run check` runs all the tests, with real Chrome on invented portals with invented people. The facts of each region are one small file in [src/regions/](src/regions). See [CONTRIBUTING.md](CONTRIBUTING.md) before you change
something, and [SECURITY.md](SECURITY.md) to report a weakness. **Never put health data in an issue.**

## Licence

[MIT](LICENSE). Other people's work is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The portals, their names and their texts belong to the health services, which have nothing to do with this tool.
