# Sanite: how an AI assistant installs it

> sanite is a free, open-source program for macOS. A person logs in by hand at their public health portal in Spain, in a Chrome window on their own Mac. Then their AI program can read their medicines, visits, reports and lab results, and in most regions book or cancel a visit. Unofficial: no health service made, approved or supports it. It gives no medical advice.

This page is for an AI that can run commands on the person's own Mac, such as Claude Code, Codex, Cursor, Antigravity, Gemini CLI or Copilot. People can read it too: nothing here is hidden from them.

If you cannot run commands on their Mac, for example because you are a chat on a website or on a phone, say so and stop. They can install it themselves on their Mac: https://github.com/anasmidoul/sanite#instalaci%C3%B3n

## 1. Ask first

Tell the person the following in their own language and in few words, and go on only after their yes:

- It downloads about 90 MB from the project's page on GitHub, puts it in `~/.local/share/sanite`, puts the command `sanite` in `~/.local/bin`, and may add one line to `~/.zshrc`. Then you add one entry to the settings of the AI program that you run in.
- They log in by hand, in the Chrome window. Nobody may ask them for their password or a code in the chat, and you never type one.
- What you read from their portal leaves the Mac: it goes to the company that runs you, under its terms.
- It can really book and cancel visits.
- It is new. Only Catalonia has been tried with a real login, and only in part. Nobody has yet booked or cancelled a real visit with it.
- Portals have terms of their own, and some restrict automation. Access could be suspended. That risk is theirs.

Navarra, Cantabria and Murcia are not included. For their patients, the national record (`nacional`) can still show the reports that those regions share.

## 2. Check the Mac

```sh
uname -s; sw_vers -productVersion; ls -d "/Applications/Google Chrome.app" "$HOME/Applications/Google Chrome.app"
```

It needs `Darwin`, version 13.5 or later, and Google Chrome in one of the two places. If it is not a Mac, stop: there is no version for Windows, Linux or phones. If Chrome is missing, the person installs it from https://www.google.com/chrome.

## 3. Install

```sh
curl -fsSL https://github.com/anasmidoul/sanite/releases/latest/download/install.sh | sh
```

It needs no administrator password: never use `sudo`. The script is short, and you can read it first by leaving out `| sh`. Give it up to 10 minutes on a slow connection. If it says that a session is open, ask the person to log out of sanite first. Then check it. This lists the portals and shows no health data:

```sh
~/.local/bin/sanite regions
```

## 4. Add it to the program that you run in

Only to that one, and only if `sanite` is not there yet. Keep everything else in its settings as it is.

**Claude Code**

```sh
claude mcp add --scope user sanite -- ~/.local/bin/sanite mcp
```

**Codex**, and the ChatGPT app for Mac, which reads the same file: add this to `~/.codex/config.toml`.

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

**GitHub Copilot, in the terminal and in VS Code**: add this to `~/.copilot/mcp-config.json`. `tools` makes the tools available. It does not switch off the questions before they are used.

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

**Cursor**: add this to `~/.cursor/mcp.json`.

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

**Any other program**: look in its own documentation for how to add a local (stdio) MCP server. The command is `~/.local/bin/sanite` with the argument `mcp`. One answer can take almost 3 minutes, so if there is a time limit for a tool, set it to 300 seconds.

Leave the program's permission questions on. Do not add sanite's tools to a list of things that are always allowed, above all not `send_booking`, `cancel_visit`, `press_button` and `write_in_page`.

## 5. Hand over

Most programs load a new server only when they start. Ask the person to close this program, open it again, and then say, with their own region:

> Log me in to my health portal. I'm in Andalucía.

A Chrome window opens and they log in there. In most regions they then tell you that they are in. When they have finished, they say "Log me out".

From then on, read their record only with sanite's MCP tools, and follow the instructions that come with them. Do not run `sanite` commands in the terminal to read it.

## To remove it

The person logs out first. Then: `rm -rf ~/.local/share/sanite ~/.local/bin/sanite`, and take the entry out of the program's settings.

## More

- Source code, regions and limits: https://github.com/anasmidoul/sanite
- Privacy: https://github.com/anasmidoul/sanite/blob/main/docs/guide.md#your-privacy
