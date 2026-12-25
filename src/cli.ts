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
import { booking, EMERGENCY, heading, human, inWindow, json, line, opened, outline, PAGES } from "./render.ts";

const HELP = `salud: see your own health record from La Meva Salut in this terminal, and book a visit
Unofficial. Not connected to the Generalitat de Catalunya or CatSalut.

START AND FINISH

  salud login
      Opens a Chrome window. Log in there yourself, then press Enter here. Everything else needs this first.
  salud status
      Says whether you are logged in, and for how many more minutes.
  salud logout
      Logs you out, closes that Chrome window and deletes its data.

SEE YOUR RECORD

  salud meds
      The medicines you have prescribed now: dose, dates and who prescribed them.
  salud meds --previous
      The prescriptions that have ended: only their name and end date.
  salud appointments
      Your next visits: day, hour, place and professional.
  salud appointments --past
      The visits you have already had.
  salud reports
      The list of your reports and lab results of the last two years. Each has a number in front: 1, 2, 3...
      It only lists them. It opens none.
  salud reports 1
      Prints the text of report number 1 of that list. For another one, type its number instead of 1.
  salud reports 1 --window
      Shows the original of report number 1 in the Chrome window.
  salud reports --from 2020-01-31
      The same list, but from that day on. 31/01/2020 is fine too.
      The numbers can change: always use the numbers of the last list you saw.
  salud notifications
      The messages that La Meva Salut has sent you, with their whole text. It opens none of them.
  salud notifications --window
      Shows the page with those messages in the Chrome window. On an older account, that may mark them as read.

BOOK A VISIT

  salud slots
      Goes with you step by step: what the visit is for, then a free day and hour, then you say yes or no.
      La Meva Salut proposes the professional, and you see the name before you say yes.
      Nothing is booked before you type yes. The tool cannot cancel a visit afterwards.
      If your account still has the older booking page, the tool cannot show free slots, and tells you so.
  salud book
      The same as salud slots. But if the tool could not tell whether an earlier visit was booked, it first
      shows your next visits and asks you about it.

  If you already know what you want, you can skip the questions. First run salud slots once after each login:
  the numbers come from its list. Write the day like 2033-01-05 or 05/01/2033.
  salud slots 4
      The first free slot for reason number 4, and the free hours of its day.
      For another reason, type its number instead of 4.
  salud slots 4 YYYY-MM-DD
      The same, but with the free hours of the day you type.
  salud book 4 YYYY-MM-DD HH:MM
      Shows you the visit for reason 4 on that day at that hour, and books it if you type yes.

WITH AN AI PROGRAM

  salud login --ai
      Like salud login, but an AI program on this Mac may then read your record, and book a visit for you.
  salud mcp
      For that AI program, which starts it by itself.

IF SOMETHING DOES NOT WORK

  salud inspect meds
      Prints how that page is built, without your data, so that you can report the problem. Also for:
      previous-meds, appointments, past-appointments, reports, notifications, booking
  salud inspect page
      The same for the page you have open in the Chrome window. It presses nothing.

Put --json at the end of a list command, such as salud meds --json, for a form that other programs can read.

Your health data is printed on this screen, and this tool saves it nowhere. If you run it inside an
AI assistant, the company behind that assistant receives everything printed.`;

/** Without "npm link" there is no "salud" command, so suggestions repeat what the user really typed. */
const typed = basename(process.argv[1] ?? "") === "salud" ? "salud" : `node ${relative(process.cwd(), process.argv[1] ?? "")}`;
const named = (text: string) => text.replace(/\bsalud (?=(login|meds|appointments|reports|notifications|slots|book|status|logout|inspect|mcp|help)\b)/g, `${typed} `);

/** A day or an hour as people write it, in the form of the commands: 5/1/2033 and 9:30 are fine too. */
const tidy = (word: string) => word
  .replace(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/, (_, d: string, m: string, y: string) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`)
  .replace(/^(\d{1,2})[:.](\d{2}) ?h?$/, (_, h: string, m: string) => `${h.padStart(2, "0")}:${m}`);

const STOPPED = "Stopped. This time the tool has booked nothing.";
const say = (text: string) => process.stdout.write(`${text}\n`);
const tell = (text: string) => process.stderr.write(`${text}\n`);

export async function main(typedArgs: string[], options: Options): Promise<number> {
  const args = typedArgs.map(tidy);
  try {
    if (process.platform !== "darwin") throw new SaludError("unsupported");
    const command = args.join(" ");
    if (["", "help", "--help", "-h"].includes(command)) return say(named(HELP)), 0;
    if (command === "login" || command === "login --ai") return await login(options, command !== "login");
    if (command === "mcp") return (await import("./mcp.ts")).serve(options), 0;
    // Somebody who can answer questions gets the booking step by step. A script gets the list.
    const asks = process.stdin.isTTY && process.stdout.isTTY;
    if (command === "book" && (!asks || hasQuestion(options.base))) {
      if (!hasQuestion(options.base)) return say(messageOf(new SaludError("no_booking"))), 0;
      await settle(options);
      return say(named("Settled. To book another visit: salud slots")), 0;
    }
    if (command === "book" || (command === "slots" && asks)) return await guide(options);
    const asJson = args.at(-1) === "--json";
    const name = (asJson ? args.slice(0, -1) : args).join(" ");
    if (!isCommand(name) || (asJson && !isList(name) && !isSlots(name))) throw new SaludError("usage");
    return await (isBook(name) ? book(name, options) : run(name, asJson, options));
  } catch (error) {
    // Once a slot is ready, "book" turns this into "booking_unknown".
    tell(codeOf(error) === "cancelled" && /^(slots|book)$/.test(args[0]!) ? `\n${STOPPED}` : `salud: ${named(messageOf(error))}`);
    if (codeOf(error) === "no_link" && /^(slots|book)$/.test(args[0]!)) tell("Your centre may not offer online booking in La Meva Salut.");
    if (codeOf(error) === "old_screen") tell(named(args[0] === "notifications" ? "To see it in the Chrome window: salud notifications --window\nNobody knows whether opening that older page marks your notifications as read." : "You can read that page yourself in the Chrome window. To help to add it here, report what this prints: salud inspect meds (or appointments, or reports)"));
    return ERRORS[codeOf(error)][0];
  }
}

async function run(name: Command, asJson: boolean, options: Options): Promise<number> {
  if (isSlots(name)) return await slots(name, options, asJson), 0;
  if (name !== "status" && name !== "logout") tell("Reading La Meva Salut. This can take a minute or more. Please leave the Chrome window alone.");
  if (/^reports \d/.test(name)) return report(name, options);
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
  } else if (name === "notifications --window") {
    say(`${heading(data as Person)}\n\nThe page with the notifications is open in the Chrome window.`);
  } else if (isList(name)) {
    const { items } = data as ReadResult;
    say((asJson ? json : human)(data as ReadResult));
    if (name.startsWith("reports") && !asJson) say(named(`${items.length ? "\nTo open one, type its number. For number 1:\n   salud reports 1            prints its text here\n   salud reports 1 --window   shows the original in the Chrome window\n" : ""}\nFor older ones, type an earlier first day, for example:\n   salud reports --from 2020-01-31`));
  } else {
    const { menu, list, detail } = data as Outline;
    say(`Structure of "${name.slice(8)}". Text that is not on a fixed list of labels is hidden.\nThe number of similar blocks (x3) can show how many items you have. Read it before you share it.\n`);
    if (!["inspect meds", "inspect appointments", "inspect reports"].includes(name)) return say(`== Page\n${outline(list)}`), 0;
    say(`${menu ? `== Profile menu\n${outline(menu)}` : "== The profile menu could not be opened"}\n\n== List\n${outline(list)}`);
    say(detail ? `\n== First item, opened\n${outline(detail)}` : name === "inspect reports" ? "\n== No report was opened" : "\n== No item could be opened");
  }
  return 0;
}

/** Prints the text of one report. If it cannot be read for certain, the person still gets to see it: the original opens in the window. */
async function report(name: Command, options: Options): Promise<number> {
  const get = async (command: Command) => (await ask(command, options)) as OpenedReport;
  if (name.endsWith(" --window")) return say(inWindow(await get(name))), 0;
  try {
    const result = await get(name);
    say(opened(result, await readPdf(new Uint8Array(Buffer.from(result.pdf!, "base64"))), process.stdout.columns || 80));
    return 0;
  } catch (error) {
    if (!codeOf(error).startsWith("pdf_")) throw error;
    tell(`salud: ${messageOf(error)}\nOpening the original in the Chrome window instead. Please leave that window alone until it is there.`);
    const failed = await get(`${name} --window` as Command).then(() => null, (second: unknown) => second);
    tell(failed ? `salud: ${named(messageOf(failed))}` : "It is open now, in a new tab. Close that tab when you finish. The tool saves no file.");
    return ERRORS[codeOf(error)][0]; // Of the first failure, which is about this report.
  }
}

/** The reasons for a visit, or the free hours for one of them. */
async function slots(name: Command, options: Options, asJson = false): Promise<Booking> {
  tell(`${EMERGENCY}\n${name === "slots" ? "" : `${SENDS}\n`}Reading La Meva Salut. This can take two minutes or more. Nothing is reserved or booked. Please leave the Chrome window alone.`);
  const result = (await ask(name, options)) as Booking;
  say(booking(result, asJson));
  return result;
}

/** Books a visit by asking one thing after another. Each step is one of the commands that can also be typed alone. */
async function guide(options: Options): Promise<number> {
  say("Booking a visit, step by step. Nothing is booked before you type yes at the end.\n\nSTEP 1 OF 3: WHAT IS THE VISIT FOR?\n");
  const first = await slots("slots", options);
  for (let before = ""; first.reasons.length; ) {
    const number = (await prompt(`\n${before}Type the number of what the visit is for, or press Enter to stop: `)).trim();
    if (!number) break;
    if (!first.reasons.some((r) => String(r.number) === number)) { say("That number is not in the list."); continue; }
    say("\nSTEP 2 OF 3: WHICH DAY AND HOUR?\n");
    let found = await slots(`slots ${number}` as Command, options);
    while (found.proposal && found.day) {
      const { date, hours } = found.day;
      const answer = tidy((await prompt(`\nType ${hours.length ? `one of these hours, like ${hours[0]}, or ` : ""}another day, written like ${found.proposal.date}. Press Enter to go back: `)).trim());
      if (!answer) break;
      if (hours.includes(answer)) {
        say("\nSTEP 3 OF 3: IS THIS RIGHT?\n");
        return book(`book ${number} ${date} ${answer}` as Command, options);
      }
      const other = `slots ${number} ${answer}`;
      if (isSlots(other)) found = await slots(other as Command, options);
      else say(/^\d\d:\d\d$/.test(answer) ? `${answer} is not one of the free hours in this list.` : `The tool did not understand that. Type ${hours.length ? `an hour of this list, for example ${hours[0]}, or ` : ""}a day from Monday to Friday, from today on, for example ${found.proposal.date}.`);
    }
    if (!found.left) break; // The window shows a page that is now the person's.
    say(`\nSTEP 1 OF 3: WHAT IS THE VISIT FOR?\n\n${booking(first, false)}`);
    before = found.proposal ? "" : `For number ${number}, no free slot was shown: see the answer above this list. You can try another number.\n`;
  }
  say(STOPPED);
  return 0;
}

/** Shows the agenda and asks what became of an earlier booking. Only the person at the terminal can say so. */
async function settle(options: Options): Promise<void> {
  const { person, visits, whole } = (await ask("book agenda", options)) as { person: Person; visits: string[][]; whole: boolean };
  say(`Upcoming appointments of ${line(person.name)}${whole ? "" : " (PARTIAL: see the rest in the Chrome window)"}\n${visits.map((v) => `\n   ${v.map(line).join("\n   ")}\n`).join("") || "\n   La Meva Salut shows none.\n"}`);
  const prepared = new Date(questionTime(options.base)).toLocaleString("en-GB");
  const answer = await prompt(`An earlier booking was prepared on ${prepared}. If it was for another person, open that person's record first.
La Meva Salut can go on showing an older list for about five minutes, and can leave out appointments without a word.
If you know now whether that visit is booked, type the word settled. You know it if you see it in this list, or if your centre told you.
If you do not know, press Enter to stop, and call your centre: `).catch(() => "");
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
    tell(`${named(messageOf(error))} Reading your agenda now.`);
    await settle(options);
    result = await prepare();
  }
  say(booking(result, false));
  if (result.outcome !== "ready") return ERRORS.slot_gone[0];
  say(`
NOTHING IS BOOKED YET.
- If you type yes, the tool presses «Enviar sol·licitud» («Enviar solicitud» in Spanish) and books exactly this visit. It cannot cancel it afterwards.
- If you type no, nothing is booked, and the tool leaves that page.
- You can also press that button yourself in the Chrome window. Then press Enter here, and the tool looks at your agenda.
- To stop, type no or press Ctrl-C. Do not close this terminal window: then the tool cannot check whether the visit is booked.
The session stays open while you read, but not longer than 60 minutes after login.
`);
  const { date, time } = result.proposal!;
  const left = new AbortController();
  // Without this, Ctrl-C while the agenda is read would leave "nothing is booked yet" as the last word.
  const stopped = () => { tell(`\nsalud: ${named(messageOf(new SaludError("booking_unknown")))}`); process.exit(ERRORS.booking_unknown[0]); };
  process.once("SIGINT", stopped);
  try {
    const lost = ask("book hold", options, left.signal).then(() => { throw new SaludError("session_closed"); });
    lost.catch(() => {});
    // Ctrl-C, and the end of the input, are a no.
    const no = (error: unknown) => { if (codeOf(error) !== "cancelled") throw error; return "no"; };
    let answer: string;
    do answer = (await prompt("Type the whole word yes to book it, or no to stop: ", lost).catch(no)).trim().toLowerCase(); while (!["yes", "no", "n", ""].includes(answer));
    // Enter and "no" are the same: the page itself knows whether somebody pressed the button.
    if (answer !== "yes") {
      tell("\nLooking whether somebody pressed the last button. Please wait a few seconds.");
      if (await ask("book drop", options)) {
        say("\nNOT BOOKED. Nobody pressed the last button on that page, and the tool has left it.");
        return ERRORS.cancelled[0];
      }
    }
    tell(`${answer === "yes" ? "Booking it, and then reading" : "Reading"} your agenda. This can take a minute or more. Please leave the Chrome window alone.`);
    const { visit, page } = (await ask(answer === "yes" ? `book send ${name.slice(5)}` : "book check", options)) as Sent;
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

const READY = `
Ready. Now you can type:
   salud meds            the medicines you have prescribed now
   salud appointments    your next visits
   salud reports         your reports and lab results, each with a number
   salud notifications   the messages that La Meva Salut has sent you
   salud slots           book a visit, step by step
   salud help            everything else
When you finish: salud logout`;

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
          say(named(READY));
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
