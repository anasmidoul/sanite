import { type ChildProcess, spawn } from "node:child_process";
import { basename, relative } from "node:path";
import { createInterface } from "node:readline/promises";
import { ask } from "./ask.ts";
import type { Options } from "./config.ts";
import { type Command, isBook, isCommand, isList, isSlots, type LoginMessage, type Reply, type Sent, type Status } from "./daemon.ts";
import { codeOf, ERRORS, messageOf, SaludError } from "./errors.ts";
import { hasQuestion, questionTime } from "./files.ts";
import type { Booking, OpenedReport, Outline, Person, ReadResult } from "./lms.ts";
import { readPdf } from "./pdf.ts";
import { booking, EMERGENCY, human, inWindow, json, line, opened, outline, PAGES } from "./render.ts";

const HELP = `salud - see your own prescriptions, appointments, reports, notifications and free slots from La Meva Salut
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
  salud notifications          your notifications, with their whole text (opens none of them)
  salud slots                  the reasons for a primary care visit that La Meva Salut lists, numbered
  salud slots 4                the first free slot for reason number 4, and the free hours of that day
  salud slots 4 YYYY-MM-DD     the same, with the free hours of that day: Monday to Friday, from
                               today on. Reserves nothing. La Meva Salut receives the reason, and
                               may record that you looked
  salud book 4 YYYY-MM-DD 09:30
                               shows you exactly that slot and books it if you type yes
  salud book                   says what became of an earlier booking, if that is still open
  salud login --ai             as login, and an AI program may read this session, and book a visit,
                               through salud mcp
  salud mcp                    for AI programs: they start it themselves
  salud status                 whether a session is open
  salud logout                 log out of La Meva Salut, close Chrome, delete its data
  salud inspect meds           page structure only, without your data, to report a problem. Also for:
                               previous-meds, appointments, past-appointments, reports,
                               notifications, booking
  salud inspect page           the same for the page you have open; presses nothing

The lists and slots can also be printed as JSON: put --json at the end.

Your health data is printed on this screen and saved nowhere by this tool. If you run it
inside an AI assistant, that assistant's provider receives everything printed.`;

/** Without "npm link" there is no "salud" command, so suggestions repeat what the user really typed. */
const typed = basename(process.argv[1] ?? "") === "salud" ? "salud" : `node ${relative(process.cwd(), process.argv[1] ?? "")}`;
const named = (text: string) => text.replace(/\bsalud (?=(login|meds|appointments|reports|notifications|slots|book|status|logout|inspect|mcp|help)\b)/g, `${typed} `);

const say = (text: string) => process.stdout.write(`${text}\n`);
const tell = (text: string) => process.stderr.write(`${text}\n`);

export async function main(args: string[], options: Options): Promise<number> {
  try {
    if (process.platform !== "darwin") throw new SaludError("unsupported");
    const command = args.join(" ");
    if (["", "help", "--help", "-h"].includes(command)) return say(named(HELP)), 0;
    if (command === "login" || command === "login --ai") return await login(options, command !== "login");
    if (command === "mcp") return (await import("./mcp.ts")).serve(options), 0;
    if (command === "book") {
      if (!hasQuestion(options.base)) return say(messageOf(new SaludError("no_booking"))), 0;
      await settle(options);
      return say(named("Settled. A new booking can be prepared.")), 0;
    }
    const asJson = args.at(-1) === "--json";
    const name = (asJson ? args.slice(0, -1) : args).join(" ");
    if (!isCommand(name) || (asJson && !isList(name) && !isSlots(name))) throw new SaludError("usage");
    return await (isBook(name) ? book(name, options) : run(name, asJson, options));
  } catch (error) {
    tell(`salud: ${named(messageOf(error))}`);
    if (codeOf(error) === "no_link" && /^(slots|book)$/.test(args[0]!)) tell("Your centre may not offer online booking in La Meva Salut.");
    return ERRORS[codeOf(error)][0];
  }
}

async function run(name: Command, asJson: boolean, options: Options): Promise<number> {
  const report = /^reports \d/.test(name);
  if (isList(name) || report || name.startsWith("inspect")) tell("Reading La Meva Salut. This can take a minute or more. Please leave the Chrome window alone.");
  if (isSlots(name)) tell(`${EMERGENCY}\n${name === "slots" ? "" : `${SENDS}\n`}Reading La Meva Salut. This can take two minutes or more. Nothing is reserved or booked. Please leave the Chrome window alone.`);
  let data: unknown;
  try {
    data = await ask(name, options);
  } catch (error) {
    if (codeOf(error) !== "not_logged_in" || (name !== "status" && name !== "logout")) throw error;
    say("No session is open.");
    return 0;
  }
  if (name === "status") {
    const { state, minutesLeft, ai } = data as Status;
    say(state === "open" ? `A session is open. It closes by itself in ${minutesLeft} min or less if you don't use it.${ai ? " An AI program may read it, and book a visit, through salud mcp." : ""}` : state === "not confirmed" ? named("A window is open, but no person was confirmed. Only salud inspect and salud logout work.") : named("A window is open, waiting for you to finish salud login."));
  } else if (name === "logout") {
    const { lmsLogout } = data as { lmsLogout: boolean | null };
    if (lmsLogout === false) say("La Meva Salut's own logout could not be confirmed.");
    say("Chrome is closed and its temporary data is deleted.");
  } else if (report) {
    const result = data as OpenedReport;
    if (result.pdf === null) return say(inWindow(result)), 0;
    say(opened(result, await readPdf(new Uint8Array(Buffer.from(result.pdf, "base64"))), process.stdout.columns || 80));
  } else if (isSlots(name)) {
    say(booking(data as Booking, asJson));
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

/** Shows the agenda and asks what became of an earlier booking. Only the person at the terminal can say so. */
async function settle(options: Options): Promise<void> {
  const { person, visits, whole } = (await ask("book agenda", options)) as { person: Person; visits: string[][]; whole: boolean };
  say(`Upcoming appointments of ${line(person.name)}${whole ? "" : " (PARTIAL: see the rest in the Chrome window)"}\n${visits.map((v) => `\n   ${v.map(line).join("\n   ")}\n`).join("") || "\n   La Meva Salut shows none.\n"}`);
  const prepared = new Date(questionTime(options.base)).toLocaleString("en-GB");
  const answer = await prompt(`An earlier booking was prepared on ${prepared}. If it was for another person, open that person's record first.
La Meva Salut can go on showing an older list for about five minutes, and can leave out appointments without a word.
Is that booking settled? It is if you see it in this list, or if you know that it was not booked.
If you are not sure, call your centre first. Type settled to go on, or press Enter to stop: `);
  if (answer.trim().toLowerCase() !== "settled") throw new SaludError("booking_open");
  await ask("book settled", options);
}

const SENDS = "La Meva Salut will receive the reason you chose. It may record that you looked at it.";

/** Prepares one booking, sends it once the person says yes, and then looks at the agenda. */
async function book(name: Command, options: Options): Promise<number> {
  const prepare = async () => {
    tell(`${EMERGENCY}\n${SENDS}\nPreparing the booking. This can take three minutes or more. Nothing is booked before you say yes. Please leave the Chrome window alone.`);
    const before = hasQuestion(options.base);
    return (await ask(name, options).catch((error: unknown) => {
      if (before || !hasQuestion(options.base)) throw error;
      // The slot was already chosen, and may be on screen.
      tell(`\nsalud: ${named(messageOf(error))}`);
      throw new SaludError("booking_unknown");
    })) as Booking;
  };
  let result: Booking;
  try {
    result = await prepare();
  } catch (error) {
    if (codeOf(error) !== "booking_open") throw error;
    tell(`${named(messageOf(error))} Reading them now.`);
    await settle(options);
    result = await prepare();
  }
  say(booking(result, false));
  if (result.outcome !== "ready") return ERRORS.slot_gone[0];
  say(`
NOTHING IS BOOKED YET. If you type yes, the tool presses «Enviar sol·licitud» («Enviar solicitud» in Spanish) and books exactly this visit. It cannot cancel it afterwards.
You can also press that button yourself in the Chrome window. The session stays open while you read, but not longer than 60 minutes after login.
`);
  const { date, time } = result.proposal!;
  const left = new AbortController();
  // Without this, Ctrl-C while the agenda is read would leave "nothing is booked yet" as the last word.
  const stopped = () => { tell(`\nsalud: ${named(messageOf(new SaludError("booking_unknown")))}`); process.exit(ERRORS.booking_unknown[0]); };
  process.once("SIGINT", stopped);
  try {
    const lost = ask("book hold", options, left.signal).then(() => { throw new SaludError("session_closed"); });
    lost.catch(() => {});
    let answer: string;
    do answer = (await prompt("Type yes to book it. Press Enter if you decided not to, or if you pressed the button yourself: ", lost)).trim().toLowerCase(); while (answer && answer !== "yes");
    tell(`${answer ? "Booking it, and then reading" : "Reading"} your agenda. This can take a minute or more. Please leave the Chrome window alone.`);
    const { visit, page } = (await ask(answer ? `book send ${name.slice(5)}` : "book check", options)) as Sent;
    if (!visit && page) tell(`\n${PAGES[page]}`);
    if (!visit) throw new SaludError("booking_unknown");
    say(`\nBOOKED: your agenda in La Meva Salut now shows a visit on ${date} at ${time} that was not there before.\n   ${visit.map(line).join("\n   ")}`);
    return 0;
  } catch (error) {
    // From here on nothing that fails may read like "not booked".
    if (codeOf(error) !== "booking_unknown") tell(`\nsalud: ${named(messageOf(error))}`);
    throw new SaludError("booking_unknown");
  } finally {
    left.abort();
    process.removeListener("SIGINT", stopped);
  }
}

/** One question at the terminal. "meanwhile" can end it. Ctrl-C and the end of the input do too. */
async function prompt(text: string, meanwhile?: Promise<never>): Promise<string> {
  // What was typed before the question is no answer to it. Without the raw mode, a terminal keeps back a line that has no Enter yet, and gives it later.
  let stopped = false;
  const early = (typed: Buffer) => { stopped ||= typed.includes(3); }; // Ctrl-C, which is only a character in that mode.
  process.stdin.setRawMode?.(true);
  process.stdin.on("data", early).resume();
  await new Promise((r) => { setTimeout(r, 100); });
  process.stdin.off("data", early).pause();
  process.stdin.setRawMode?.(false);
  if (stopped || process.stdin.readableEnded) throw new SaludError("cancelled");
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const closed = new Promise<never>((_, reject) => { terminal.once("close", () => reject(new SaludError("cancelled"))); });
  closed.catch(() => {});
  try {
    return await Promise.race([terminal.question(text), closed, ...(meanwhile ? [meanwhile] : [])]);
  } finally {
    terminal.removeAllListeners("close");
    terminal.close();
  }
}

const AI_NOTICE = `
AI ACCESS, FOR THIS SESSION ONLY
Any AI program on this Mac that you have connected to "salud mcp" can then read what you can read here:
prescriptions, appointments, the list of reports, the text of a report and notifications.
It can also look for free slots, which sends La Meva Salut the reason for the visit, and book a visit.
- Everything it reads goes to the company that runs that AI, under that company's terms. This tool cannot take it back.
- The tool leaves out your name, but the texts themselves can hold it: a report can show your name and
  identity numbers, and a notification or a comment can name you too.
- THE AI CAN REALLY BOOK A VISIT FOR YOU. It is told to do that only if you ask for that visit, but this tool cannot check it.
  It cannot cancel or change one.
- The AI cannot log in, choose the person, or turn this access on. salud logout ends it.
`;

async function login(options: Options, ai: boolean): Promise<number> {
  // Only what Chrome needs: NODE_OPTIONS can open a debugging port, and SSLKEYLOGFILE makes Chrome write its keys to a file.
  const env = Object.fromEntries(["HOME", "USER", "LOGNAME", "PATH", "TMPDIR", "LANG"].map((name) => [name, process.env[name]]));
  const daemon = spawn(process.execPath, options.daemon, { env, detached: true, stdio: ["ignore", "ignore", "ignore", "ipc"], cwd: "/" });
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
   A file you save from that window is deleted when the session ends: move it out of its folder first.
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
        say(`\nRecord open: ${line(person.name)}${person.representedBy === null ? "" : `\n(opened from the account of ${line(person.representedBy)})`}`);
        const answer = await question("Is this the right person? Type y or n: ");
        if (/^(y|yes|s|si|sí)$/i.test(answer.trim())) {
          if (ai) say(named(AI_NOTICE));
          const allowed = ai && (await question("Type yes to allow it, or press Enter to go on without AI access: ")).trim().toLowerCase() === "yes";
          await exchange(daemon, allowed ? "confirm ai" : "confirm");
          if (ai) say(allowed ? "\nAI access is on." : "\nAI access stays off.");
          say(named("\nReady. Try: salud meds, salud appointments or salud reports\nWhen you finish: salud logout"));
          return 0;
        }
        say("\nChoose the right person in the Chrome window (profile menu, change profile).");
      } catch (error) {
        const code = codeOf(error);
        if (code === "session_closed" || code === "cancelled") throw error;
        tell(`\n${named(ERRORS[code][1])}`);
        // On other pages the tool has let go of the window, and there is nothing to inspect.
        if ((code === "person_unclear" || code === "blocked") && ((await ask("status", options)) as Status).state === "not confirmed") tell(named("If this keeps happening, type inspect and press Enter: the window stays open for salud inspect only."));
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
