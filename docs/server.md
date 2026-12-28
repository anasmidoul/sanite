# From your phone or from the web: `salud serve`

> **Not in the version that you download yet**, and never tried with a real login. It is only in the source code.

`salud serve` puts the same tools at an https address, so that Claude on the web or on your phone, or ChatGPT, can use them **through a computer of your own**. You log in by hand as always: the AI gives you a link, and there you see and use the Chrome window of that computer.

## Only for you, on a machine of yours

- **Do not offer it to anybody else**, not to family either, and not for free. A notice of 29 April 2026 of the Spanish administration calls it misuse of Cl@ve if a system of a third party stands between a person and Cl@ve, also with their consent: [personal use of Cl@ve](https://sede.agenciatributaria.gob.es/Sede/identificacion-electronica/clave-movil/uso-personal-clave-prevencion-practicas-autorizadas.html). The [terms of idCAT Mòbil](https://www.aoc.cat/wp-content/uploads/2025/02/CON_CONDICIONS-ESPECIFIQUES-idCAT-MOBIL_18122024.pdf) also keep it personal.
- So **a login with Cl@ve or idCAT Mòbil through a machine that is not your own is against their rules.** We do not know whether a rented server counts as your own. Your own Mac at home is the clearer case. That decision and its risk are yours.
- There is one owner, one access key and one session. It is not made to keep strangers apart, and must not be used for that.
- Whoever controls the machine can see what you type there and what the portal shows. So can whoever holds the key **and** gets a login from you: never open a link that somebody else sent you.

## On your Mac

You need [salud](../README.en.md) and a tunnel of your own that leads an https address to this Mac. [Tailscale Funnel](https://tailscale.com/kb/1223/funnel) is a good one, because Tailscale does not decrypt what passes. Tunnels that end the https on their own servers, such as those of Cloudflare or ngrok, can read everything, also what you type: do not use them for this.

1. `tailscale funnel --bg 8787` It prints your address, such as `https://my-mac.example.ts.net`.
2. `caffeinate -is salud serve https://my-mac.example.ts.net` The first time it shows your access key, only once: keep it in your password manager. `caffeinate` keeps the Mac awake. It must be plugged in and open.
3. In the AI program, add a connector with the address `https://my-mac.example.ts.net/mcp`. It opens a page of your Mac that asks for the key.
   - Claude: Settings, Connectors, Add custom connector. After that it is there on your phone too.
   - ChatGPT: Settings, Apps, with the developer mode on. Not every plan has it.
   - Claude Code: `claude mcp add --transport http salud https://my-mac.example.ts.net/mcp`, then `/mcp`.
4. Ask: "Show me my next visits". The AI gives you a link. Open it, press the button, and log in. Look at the address at the top before you type.

On the Mac you can also use the Chrome window itself. While the link is open, that window shows a page as narrow as your phone. This session is another one than that of `salud login`, and both can be open.

Ctrl-C logs out, deletes the session and stops. Turn the address off with `tailscale funnel reset`.

## On a small Linux server of your own

Ubuntu 24.04 on an x86-64 processor, with 2 GB of memory or more. Chrome is the big part.

```sh
git clone https://github.com/anasmidoul/salud-cli.git
cd salud-cli
sudo sh linux/setup.sh https://my-server.example.ts.net
```

The script installs Chrome, Xvfb (a screen that exists only in memory), poppler (it draws the pages of a report) and Node.js, and starts a service under a user of its own. It shows the access key once. It listens at `127.0.0.1:8787` only. For the https in front of it use `tailscale funnel --bg 8787`, or a web server on that machine, for example `caddy reverse-proxy --from my-server.example.com --to 127.0.0.1:8787`. That web server must pass on the `Host` header, add the visitor's address to `X-Forwarded-For`, not hold back answers that come in parts, and **keep no log of the addresses that are asked for**, because one of them holds the token of your window.

What must be true of the machine:

- Only you can log in to it, and it gets its security updates. The script turns them on, also for Chrome.
- Its disk is encrypted, and **no backup or snapshot includes `/var/lib/salud`**: while a session is open, Chrome's folder there holds your login and pages that you saw.
- Its address is in Spain, or at least in the EU. Some portals refuse the addresses of data centres. The tool does nothing against that.

### With Docker

Both images were built and the whole way from a phone was tried with the invented portal, but not the limits for memory and processes, nor a machine with AppArmor. Chrome's own sandbox stays on, and Docker's usual rules do not allow it, so it needs a rule more. Never use `--no-sandbox`, `--privileged` or `--cap-add SYS_ADMIN` instead.

```sh
curl -fsSL https://raw.githubusercontent.com/moby/profiles/main/seccomp/default.json |
  jq '.syscalls += [{"names": ["clone", "unshare", "setns", "chroot"], "action": "SCMP_ACT_ALLOW"}]' > seccomp.json
docker build --platform linux/amd64 -f linux/Dockerfile -t salud .
docker volume create salud
docker run --rm -it -v salud:/home/salud/.cache/salud-serve salud key
docker run -d --name salud --init --restart unless-stopped --stop-timeout 45 \
  --security-opt seccomp=seccomp.json --cap-drop ALL --shm-size 1g --memory 1500m --memory-swap 1500m --pids-limit 600 \
  -v salud:/home/salud/.cache/salud-serve -p 127.0.0.1:8787:8787 salud https://my-server.example.ts.net --listen 0.0.0.0:8787
```

Nothing updates Chrome in a container: build it again at least once a month.

On Ubuntu the machine's AppArmor can also forbid the sandbox. Then Chrome does not start, and the AI says so.

## Try it first with an invented portal

This starts the same thing with a portal that does not exist. Its Chrome cannot reach a real one. Every page says that it is a trial.

- From a copy of the code, on a Mac or on Linux: `npm ci`, then `node test/demo.ts https://my-mac.example.ts.net`
- On Ubuntu as a service: `sudo sh linux/setup.sh https://my-server.example.ts.net --demo`

It prints an access key. Connect the AI program, ask for your medicines, open the link, and log in with any number and the code 123456.

## Good to know

- **The access key** opens everything. Lost it, or somebody saw it? `salud serve key` makes another one, throws every connected program out, closes the link and logs the session out. On the server: `sudo -u salud env HOME=/var/lib/salud /opt/salud/node/bin/node /opt/salud/app/dist/main.js serve key`
- **The session** ends after 15 minutes without use, after an hour at the latest, when the portal ends it, or when you ask the AI to log out. Then Chrome's folder is deleted. If the machine stopped in the middle, that happens at the next start.
- **The link** works for ten minutes, in the first browser that opens it. It ends when you are logged in. Nothing that you type there is kept or logged, and the tool reads no page that asks for a password. But if you fill in another form of the portal there, the AI can read what stands in it once it reads that page. What looks like a field for a code is left out. The picture in it is what Chrome shows, so a screen reader cannot read it, and a check that needs dragging does not work there.
- **It keeps no log** of requests. In its folder are the hash of the key and the hashes of the tokens of each connected program, with their dates, and Chrome's folder while a session is open. If you prepared a booking and it is not known yet whether it was sent, a small file `booking` stays until that is settled. It holds only when that was, until when it can have been sent, and whether it was on the older booking site. On a Mac that file is in `~/Library/Caches/salud-cli`, because `salud` itself uses the same one: neither prepares a new booking while one of the other is not settled.
- **Chrome reaches the internet only through the tool**, which looks up every name itself and connects to no address of this machine, of the network around it, or of the service where a cloud keeps its keys. On Linux, systemd forbids most of these addresses a second time.
- **What the AI reads goes to the company that runs it**, as with the rest of `salud`.
