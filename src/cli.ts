import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { connect } from "node:net";
import { basename, relative } from "node:path";
import { createInterface } from "node:readline/promises";
import type { Options } from "./config.ts";
import { type Command, isCommand, isList, type LoginMessage, type Reply, type Status } from "./daemon.ts";
import { codeOf, ERRORS, messageOf, SaludError } from "./errors.ts";
import { checkSocket, cleanLeftovers, sessionDir, socketPath } from "./files.ts";
import type { OpenedReport, Outline, Person, ReadResult } from "./lms.ts";
import { readPdf } from "./pdf.ts";
import { clean, human, inWindow, json, opened, outline } from "./render.ts";

const HELP = `salud - see your own prescriptions, appointments, reports and notifications from La Meva Salut
Unofficial. Not connected to the Generalitat de Catalunya or CatSalut.

  salud login                  open a Chrome window; you log in, then press Enter here
  salud meds                   active prescriptions
  salud meds --previous        finished prescriptions: name and end date only
  salud appointments           upcoming appointments
  salud appointments --past    past appointments, as the list shows them
  salud reports                list of reports and lab results of the last two years (opens none of them)
  salud reports --from 2020-01-31
                               the same, from that day on (written like this, 1990-01-01 up to today)
  salud reports 3              the text of report number 3 of the list you last saw, as it is written
  salud reports 3 --window     the original of report number 3, in the Chrome window
  salud notifications          your notifications, with their whole text (opens none, marks none as read)
  salud status                 whether a session is open
  salud logout                 log out of La Meva Salut, close Chrome, delete its data
  salud inspect meds           page structure only, without your data, to report a problem. Also for:
                               previous-meds, appointments, past-appointments, reports,
                               notifications, booking
  salud inspect page           the same for the page you have open; presses nothing

The lists can also be printed as JSON: put --json at the end.

Your health data is printed on this screen and saved nowhere by this tool. If you run it
inside an AI assistant, that assistant's provider receives everything printed.`;

/** Without "npm link" there is no "salud" command, so suggestions repeat what the user really typed. */
const typed = basename(process.argv[1] ?? "") === "salud" ? "salud" : `node ${relative(process.cwd(), process.argv[1] ?? "")}`;
const named = (text: string) => text.replace(/\bsalud (?=(login|meds|appointments|reports|notifications|status|logout|inspect|help)\b)/g, `${typed} `);

const say = (text: string) => process.stdout.write(`${text}\n`);
const tell = (text: string) => process.stderr.write(`${text}\n`);

export async function main(args: string[], options: Options): Promise<number> {
  try {
    if (process.platform !== "darwin") throw new SaludError("unsupported");
    const command = args.join(" ");
    if (["", "help", "--help", "-h"].includes(command)) return say(named(HELP)), 0;
    if (command === "login") return await login(options);
    const asJson = args.at(-1) === "--json";
    const name = (asJson ? args.slice(0, -1) : args).join(" ");
    if (!isCommand(name) || (asJson && !isList(name))) throw new SaludError("usage");
    return await run(name, asJson, options);
  } catch (error) {
    tell(`salud: ${named(messageOf(error))}`);
    return ERRORS[codeOf(error)][0];
  }
}

async function run(name: Command, asJson: boolean, options: Options): Promise<number> {
  const report = /^reports \d/.test(name);
  if (isList(name) || report || name.startsWith("inspect")) tell("Reading La Meva Salut. This can take a minute or more. Please leave the Chrome window alone.");
  let data: unknown;
  try {
    data = await ask(name, options);
  } catch (error) {
    if (codeOf(error) !== "not_logged_in" || (name !== "status" && name !== "logout")) throw error;
    say("No session is open.");
    return 0;
  }
  if (name === "status") {
    const { state, minutesLeft } = data as Status;
    say(state === "open" ? `A session is open. It closes by itself in ${minutesLeft} min or less if you don't use it.` : state === "not confirmed" ? named("A window is open, but no person was confirmed. Only salud inspect and salud logout work.") : named("A window is open, waiting for you to finish salud login."));
  } else if (name === "logout") {
    const { lmsLogout } = data as { lmsLogout: boolean | null };
    if (lmsLogout === false) say("La Meva Salut's own logout could not be confirmed.");
    say("Chrome is closed and its temporary data is deleted.");
  } else if (report) {
    const result = data as OpenedReport;
    if (result.pdf === null) return say(inWindow(result)), 0;
    say(opened(result, await readPdf(new Uint8Array(Buffer.from(result.pdf, "base64"))), process.stdout.columns || 80));
  } else if (isList(name)) {
    say((asJson ? json : human)(data as ReadResult));
  } else {
    const { menu, list, detail } = data as Outline;
    say(`Structure of "${name.slice(8)}". Text that is not on a fixed list of labels is hidden.\nThe number of similar blocks (x3) can show how many items you have. Read it before you share it.\n`);
    if (!["inspect meds", "inspect appointments", "inspect reports"].includes(name)) return say(`== Page\n${outline(list)}`), 0;
    say(`${menu ? `== Profile menu\n${outline(menu)}` : "== The profile menu could not be opened"}\n\n== List\n${outline(list)}`);
    say(detail ? `\n== First item, opened\n${outline(detail)}` : name === "inspect reports" ? "\n== No report was opened" : "\n== No item could be opened");
  }
  return 0;
}

/** Sends one command to the background process. */
async function ask(name: Command, options: Options): Promise<unknown> {
  let answer: string | null = null;
  for (const end = Date.now() + 15_000; answer === null; ) {
    await cleanLeftovers(options.base);
    if (!existsSync(sessionDir(options.base))) throw new SaludError("not_logged_in");
    if (checkSocket(options.base)) answer = await talk(name, options);
    if (answer !== null) break;
    // The session is just starting or closing. Say which only when it is settled.
    if (Date.now() > end) throw new SaludError("busy");
    await new Promise((r) => { setTimeout(r, 200); });
  }
  if (!answer) throw new SaludError("session_closed");
  const reply = JSON.parse(answer) as Reply;
  if (!reply.ok) throw new SaludError(reply.error, reply.count);
  return reply.data;
}

/** Returns null if nobody answers at the socket. */
const talk = (name: Command, options: Options) =>
  new Promise<string | null>((resolve) => {
    let text = "";
    let connected = false;
    const socket = connect(socketPath(options.base), () => { connected = true; });
    socket.write(`${name}\n`);
    socket
      .setEncoding("utf8")
      .on("data", (chunk: string) => { text += chunk; })
      .on("error", () => {})
      .on("close", () => resolve(connected ? text : null));
  });

async function login(options: Options): Promise<number> {
  const daemon = spawn(process.execPath, options.daemon, { detached: true, stdio: ["ignore", "ignore", "ignore", "ipc"], cwd: "/" });
  daemon.setMaxListeners(0);
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  // Ctrl-C or the end of input: leaving drops the channel, and the background process then closes everything.
  const stopped = new Promise<never>((_, reject) => { terminal.once("close", () => reject(new SaludError("cancelled"))); });
  stopped.catch(() => {});
  const question = (text: string) => Promise.race([terminal.question(text), stopped, lost(daemon)]);
  try {
    await Promise.race([exchange(daemon), stopped]);
    say(`A Chrome window is opening at La Meva Salut. It uses a new, empty profile.

1. Log in there yourself, and answer the cookie notice. This tool sees nothing until you press Enter here.
2. If La Meva Salut asks whose space to open, choose the person.
3. When you can see the home page, come back here.

After you press Enter, this tool can control that window. Chrome shows no sign of it.
Keep only one tab open, and don't use the window while a command is running.
`);
    for (;;) {
      const typed = await question("Press Enter when you are logged in (Ctrl-C to cancel): ");
      try {
        if (typed.trim() === "inspect") {
          await exchange(daemon, "keep");
          say(named("No person was confirmed. Only salud inspect, salud status and salud logout will work."));
          return 0;
        }
        const person = (await Promise.race([exchange(daemon, "attach"), stopped])) as Person;
        const flat = (s: string) => clean(s).replaceAll("\n", " ");
        say(`\nRecord open: ${flat(person.name)}${person.representedBy === null ? "" : `\n(opened from the account of ${flat(person.representedBy)})`}`);
        const answer = await question("Is this the right person? Type y or n: ");
        if (/^(y|yes|s|si|sí)$/i.test(answer.trim())) {
          await exchange(daemon, "confirm");
          say(named("\nReady. Try: salud meds, salud appointments or salud reports\nWhen you finish: salud logout"));
          return 0;
        }
        say("\nChoose the right person in the Chrome window (profile menu, change profile).");
      } catch (error) {
        const code = codeOf(error);
        if (code === "session_closed" || code === "cancelled") throw error;
        tell(`\n${named(ERRORS[code][1])}`);
        if (code === "person_unclear" || code === "blocked") tell(named("If this keeps happening, type inspect and press Enter: the window stays open for salud inspect only."));
      }
    }
  } finally {
    terminal.removeAllListeners("close");
    terminal.close();
    if (daemon.connected) daemon.disconnect();
    daemon.unref();
  }
}

const lost = (daemon: ChildProcess) => new Promise<never>((_, reject) => { daemon.once("disconnect", () => reject(new SaludError("session_closed"))); });

/** Sends one message to the starting background process, if any, and waits for its answer. */
function exchange(daemon: ChildProcess, message?: LoginMessage): Promise<unknown> {
  const answer = new Promise<unknown>((resolve, reject) => {
    daemon.once("message", (reply: Reply) => (reply.ok ? resolve(reply.data) : reject(new SaludError(reply.error))));
    daemon.once("error", () => reject(new SaludError("internal")));
    daemon.once("disconnect", () => reject(new SaludError("session_closed")));
  });
  if (message) daemon.send(message);
  return answer;
}
