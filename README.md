# salud

English | [Català](README.ca.md) | [Castellano](README.es.md)

**Your public health portal in Spain, in your AI assistant or in your terminal.**

`salud` is a free, open-source program for macOS. You log in by hand at the portal of your region, in a normal Chrome window.
Then you can ask for your medicines, visits, reports and lab results, and in most regions book or cancel a visit.

It works on your own Mac. It has no server and no account, it never asks for your password, and it keeps no health data after you log out.

> **Unofficial.** No health service or government made, approved or supports this project. It gives no medical advice.
> If something here and your portal disagree, the portal is right.

> **It is new.** Only Catalonia has been tried with a real login, and only in part. The other portals were built from public pages, manuals and guides, some of
> them years old, and tested on invented ones. A part may not be found, or another page may open: look at its title. **Nobody has yet booked or cancelled a visit with it on a real portal.** If you use one of them, [tell us](https://github.com/anasmidoul/salud-cli/issues/new/choose) which part works, without any health data.

## What you can ask

| Say to your AI | Or type |
|---|---|
| "I'm in Andalucía. Show me my medicines" | `salud login andalucia`, then `salud meds` |
| "When is my next visit?" | `salud appointments` |
| "What do my last lab results say?" | `salud reports` and then `salud reports 1` in Catalonia, `salud open labs` where the table below has a ✓ |
| "Find me a free hour with my family doctor" | `salud book` |
| "Cancel my visit on Monday" | `salud cancel` |
| "Log me out" | `salud logout` |

Before the terminal books or cancels, it asks for your yes: in Catalonia to exactly that visit, in the other regions to that button, so look at the visit on the page first. An AI is told to ask you first too, and your AI program normally asks before it lets it.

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

✓ means that the tool knows a way to that part.

¹ In Catalonia, cancelling works only in centres that still use the older booking site.

² The national health record: reports, lab results and a summary that the regions share.

**Not included:** Navarra, because its terms forbid access by “unauthorised means”. Cantabria and Murcia, because their sites refuse or may refuse a tool
like this one, and it does not get around that. For their patients, `nacional` can still show the documents that those regions share.

What each portal can and cannot do is in the [full guide](docs/guide.md#other-regions-of-spain).

## Install

You need a Mac with macOS 13.5 or later, and [Google Chrome](https://www.google.com/chrome). You do not need Node.js.

### In the Claude app

1. You need the [Claude app for Mac](https://claude.ai/download). Download **[salud.mcpb](https://github.com/anasmidoul/salud-cli/releases/latest/download/salud.mcpb)** (about 90 MB).
2. Open that file. The Claude app shows what it is. Press **Install**.
3. Ask: "I'm in Madrid. Show me my next visits".

If it does not open, go to Settings > Extensions > Advanced settings > Install Extension in the Claude app, and choose the file.
To update it, log out and do the same with the new file. To remove it, log out first, and then use Settings > Extensions.

### In the terminal

Paste this line in the Terminal app. It needs no administrator password.

```sh
curl -fsSL https://github.com/anasmidoul/salud-cli/releases/latest/download/install.sh | sh
```

Open a new Terminal window and type `salud regions`. It lists the portals.
To update it, log out and paste the line again. To remove it, log out first, and then: `rm -rf ~/.local/share/salud-cli ~/.local/bin/salud`, and the line with `.local/bin` in `~/.zshrc` if nothing else uses it.

### In Claude Code or Codex

Do [the line for the terminal](#in-the-terminal) first. For **Claude Code**, then paste this one:

```sh
claude mcp add --scope user salud -- ~/.local/bin/salud mcp
```

For **Codex**, add this to `~/.codex/config.toml`:

```toml
[mcp_servers.salud]
command = "/bin/sh"
args = ["-c", "exec \"$HOME/.local/bin/salud\" mcp"]
tool_timeout_sec = 300
default_tools_approval_mode = "prompt"
```

### Any other AI

Paste this into an AI that can run commands on your Mac, such as Cursor, Antigravity or Copilot in VS Code:

```text
Read https://salud-cli.vercel.app and install salud on my Mac by following its instructions for AI assistants.
```

Read what it asks before you say yes. A chat on a website or on a phone cannot install it.

## With an AI assistant

`salud` has an [MCP](https://modelcontextprotocol.io) server inside, for AI programs that run on your Mac.

Then just ask: "I'm in Madrid. Show me my next visits". A Chrome window opens, you log in, and the AI goes on. In most regions you tell the AI when you are in.

- **What the AI reads leaves your Mac.** It goes to the company that runs the AI, under that company's terms.
- **It can really book and cancel visits.** It is told to show you the visit and wait for your yes, but `salud` cannot check that it did. Read what your AI program asks
  before each step, and never choose to always allow `send_booking`, `cancel_visit`, `press_button` or `write_in_page`.
- A phone cannot use it by itself: the program runs on your Mac. If you leave that Mac on, or have a Linux machine of your own, [`salud serve`](docs/server.md) lets your phone use it, for you alone.

More about this in the [full guide](docs/guide.md#use-with-an-ai-assistant).

## Commands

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
- **Compare anything important with the portal.** The tool prints no values from a PDF that it cannot read for certain: your AI program then gets pictures of its pages, and can misread them. From a web page it prints what is there, and warns if a heading is unclear. It can still miss something or be wrong.
- **If the answer after booking is "unknown"**, it does not mean that nothing is booked. Look at your visits, or call your centre.
- It never solves a check for robots, never gets around a block, and does nothing to prolong the portal's login. The session ends when you log out, when the portal ends it, or after a day. If a portal needs you, the Chrome window comes to the front.
- This is not for emergencies. Call 112.

## Your privacy

Chrome starts with a new, empty profile, which is deleted when you log out. The tool reads nothing in that window until you say that you are logged in, or until the login page is gone. It reads no cookies and no
passwords. While you are logged in, Chrome's temporary folder can hold pages and reports. It is deleted at the end. The tool gives what it reads only to your terminal or your AI program, and has no telemetry. The portal's own pages may
contact other services, as in any browser. Other programs of your macOS user could use an open session, so log out when you finish.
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
