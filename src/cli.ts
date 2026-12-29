import type { ChildProcess } from "node:child_process";
import { basename, relative } from "node:path";
import { createInterface } from "node:readline/promises";
import { ask, exchange, startDaemon } from "./ask.ts";
import { forServer, type Options } from "./config.ts";
import { type Canceling, cleanWords, type Command, isBook, isCommand, isList, isSlots, isWords, type PortalLine, type Sent, type Status } from "./daemon.ts";
import { CHANGING, codeOf, CUT_OFF, ERRORS, messageOf, SaniteError } from "./errors.ts";
import { hasQuestion, readQuestion } from "./files.ts";
import type { Agenda, Booking, OpenedReport, Outline, Person, ReadResult, Visits } from "./lms.ts";
import { readPdf } from "./pdf.ts";
import type { PageView } from "./portal.ts";
import { plainWords, type Region, type Section, SECTIONS } from "./regions.ts";
import { booking, document, EMERGENCY, heading, human, inWindow, json, line, opened, outline, PAGES, pageText, REPORT, sectionList, SITE } from "./render.ts";

const HELP = `sanite: see your own public health record in this terminal, and book a visit. For Catalonia and most other regions of Spain
Unofficial. Not connected to any health service.

START AND FINISH

  sanite login [region]
      Opens a Chrome window at the portal of your region. Log in there yourself, then press Enter here.
      Write the name of your region instead of [region], for example: sanite login madrid
      Everything else needs this first. sanite regions lists the names.
  sanite login
      The same for Catalonia (La Meva Salut).
  sanite status
      Says whether you are logged in, and for how many more minutes.
  sanite window
      Shows that Chrome window. The tool keeps it hidden while you don't need it.
      Your next command hides it again.
  sanite logout
      Logs you out, closes that Chrome window and deletes its data.

IN ANY REGION BUT CATALONIA

  sanite open meds
      Opens that part of the portal and prints the page, with a number on each button. Then it asks what to press.
      A button that can change something needs your yes. sanite open alone lists the parts of your portal.
      sanite meds, sanite appointments, sanite book and the like do the same.

The rest of this page is for Catalonia.

SEE YOUR RECORD

  sanite meds
      The medicines you have prescribed now: dose, dates and who prescribed them.
  sanite meds --previous
      The prescriptions that have ended: only their name and end date.
  sanite appointments
      Your next visits: day, hour, place and professional.
  sanite appointments --past
      The visits you have already had.
  sanite reports
      The list of your reports and lab results of the last two years. Each has a number in front: 1, 2, 3...
      It only lists them. It opens none.
  sanite reports 1
      Prints the text of report number 1 of that list. For another one, type its number instead of 1.
  sanite reports 1 --window
      Shows the original of report number 1 in the Chrome window.
  sanite reports --from 2020-01-31
      The same list, but from that day on. 31/01/2020 is fine too.
      The numbers can change: always use the numbers of the last list you saw.
  sanite diagnoses
      The diagnoses that are active in your record: only their name and since when.
  sanite diagnoses --past
      The ones that La Meva Salut calls inactive.
  sanite waiting-lists
      The waiting lists for an operation that you are on, with the usual waiting times.
  sanite notifications
      The messages that La Meva Salut has sent you, with their whole text. It opens none of them.
  sanite notifications --window
      Shows the page with those messages in the Chrome window, also the older page that sanite notifications
      cannot read. Nobody knows whether opening that older page marks them as read.

FIND A FREE HOUR

  sanite slots
      Only looks, and never books. It asks what the visit is for, and shows the free days and hours.
      Under the hours you see the command that books one of them.

BOOK A VISIT

  sanite book
      Goes with you step by step: what the visit is for, then a free day and hour, then you say yes or no.
      You see the centre, the day and the hour before you say yes, and the professional if the site gives the name.
      Nothing is booked before you type yes.
      Some centres still use La Meva Salut's older booking site. The tool then opens it in a second tab.
      For most visits there it asks you why you want the visit, and your centre gets exactly what you type.
      If the tool could not tell whether an earlier visit was booked, this first shows your next visits
      and asks you about it.

  If you already know what you want, you can skip the questions. First run sanite slots once after each login,
  note the number of your reason, and press Enter to stop. Write the day like 2033-01-05 or 05/01/2033.
  sanite slots 4
      The first free slot for reason number 4, and the free hours of its day.
      For another reason, type its number instead of 4.
  sanite slots 4 2033-01-05
      The same, but with the free hours of that day.
  sanite book 4 2033-01-05 09:30
      Shows you the visit for reason 4 on that day at that hour, and books it if you type yes.

CANCEL A VISIT

  sanite cancel
      Shows the visits on your centre's booking site, asks which one, and cancels it if you type yes.

WITH AN AI PROGRAM

  sanite login --ai
      Like sanite login, but an AI program on this Mac may then read your record, and book or cancel a visit for you.
  sanite mcp
      For that AI program, which starts it by itself.
  sanite serve
      To use sanite from your phone or from the web, through this computer. Without anything else it explains how.

IF SOMETHING DOES NOT WORK

  sanite inspect meds
      Prints how that page is built, without your data, so that you can report the problem. Also for:
      previous-meds, appointments, past-appointments, reports, notifications, booking
  sanite inspect page
      The same for the page you have open in the Chrome window. It presses nothing.

Put --json at the end of a list command, such as sanite meds --json, for a form that other programs can read.

Your health data is printed on this screen, and this tool saves it nowhere. If you run it inside an
AI assistant, the company behind that assistant receives everything printed.`;

/** Without "npm link" there is no "sanite" command, so suggestions repeat what the user really typed. */
const typed = basename(process.argv[1] ?? "") === "sanite" ? "sanite" : `node ${relative(process.cwd(), process.argv[1] ?? "")}`;
const named = (text: string) => text.replace(/\bsanite (?=(login|meds|appointments|reports|diagnoses|waiting-lists|notifications|slots|book|cancel|status|logout|window|inspect|mcp|help|regions|open|page)\b)/g, `${typed} `);

/** A day or an hour as people write it, in the form of the commands: 5/1/2033 and 9:30 are fine too. */
const tidy = (word: string) => word
  .replace(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/, (_, d: string, m: string, y: string) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`)
  .replace(/^(\d{1,2})[:.](\d{2}) ?h?$/, (_, h: string, m: string) => `${h.padStart(2, "0")}:${m}`);

const NOTHING = "This time the tool has booked nothing.";
/** While an earlier booking is open, NOTHING would read like the answer about that one. */
const stoppedText = (options: Options) => (hasQuestion(options) ? "Stopped." : `Stopped. ${NOTHING}`);
const say = (text: string) => process.stdout.write(`${text}\n`);
const tell = (text: string) => process.stderr.write(`${text}\n`);
/** What is enough to read once, also where one command asks several things. */
const told = new Set<string>();
const once = (text: string) => (told.has(text) ? "" : (told.add(text), `${text}\n`));
/** An answer that can send the person to the window, which is out of the way. */
const sayWindow = (text: string) => { say(text); if (text.includes("Chrome window")) process.stderr.write(once(named("To see the Chrome window: sanite window"))); };

export async function main(typedArgs: string[], options: Options): Promise<number> {
  const args = typedArgs.map(tidy);
  try {
    if (args[0] === "serve") return await (await import("./serve.ts")).serveCommand(typedArgs.slice(1), forServer(options));
    if (process.platform !== "darwin") throw new SaniteError("unsupported");
    const command = args.join(" ");
    if (["", "help", "--help", "-h"].includes(command)) return say(named(HELP)), 0;
    if (command === "regions") return say(named(regionList(options))), 0;
    if (args[0] === "login") {
      const ai = args.at(-1) === "--ai";
      const wanted = plainWords((ai ? args.slice(1, -1) : args.slice(1)).join(" "));
      const region = wanted ? Object.entries(options.regions).find(([id, r]) => [plainWords(id), plainWords(r.name)].includes(wanted))?.[0] : undefined;
      if (wanted && !region && !/^catal(unya|onia|una)$/.test(wanted)) throw new SaniteError("no_region");
      return await login(options, ai, region);
    }
    if (["open", "page", "press", "fill", "fill-yes"].includes(args[0]!)) return await portal(typedArgs, options);
    if (command === "mcp") return (await import("./mcp.ts")).serve(options), 0;
    // Somebody who can answer questions gets the booking step by step. A script gets the list.
    const asks = process.stdin.isTTY && process.stdout.isTTY;
    if (command === "book" && (!asks || hasQuestion(options))) {
      if (!hasQuestion(options)) return say(messageOf(new SaniteError("no_booking"))), 0;
      await settle(options);
      return say(named("Settled. To book another visit: sanite book")), 0;
    }
    if (command === "book" || (command === "slots" && asks)) return await guide(options, command === "book");
    if (command === "cancel") return await cancel(options);
    const asJson = args.at(-1) === "--json";
    const name = (asJson ? args.slice(0, -1) : args).join(" ");
    if (!isCommand(name) || (asJson && !isList(name) && !isSlots(name))) throw new SaniteError("usage");
    return await (isBook(name) ? book(name, options) : run(name, asJson, options));
  } catch (error) {
    // In a session of another region, the same words open that part of its portal.
    const section = codeOf(error) === "other_region" && PARTS[args.join(" ")];
    if (section) return portal(["open", section], options).catch((e: unknown) => { tell(`sanite: ${named(messageOf(e))}`); return ERRORS[codeOf(e)][0]; });
    // Once a slot is ready, "book" turns this into "booking_unknown".
    tell(codeOf(error) === "cancelled" && /^(slots|book)$/.test(args[0]!) ? `\n${stoppedText(options)}` : `sanite: ${named(messageOf(error))}`);
    if (/^(blocked|page_changed|temporary|other_site|session_closed|session_expired)$/.test(codeOf(error)) && /^(slots|book)$/.test(args[0]!) && !hasQuestion(options)) tell(NOTHING);
    if (args[0] === "cancel" && /^(page_changed|list_changed)$/.test(codeOf(error))) tell("Nothing was cancelled.");
    if (codeOf(error) === "no_link" && /^(slots|book)$/.test(args[0]!)) tell("Your centre may not offer online booking in La Meva Salut.");
    const seen = error instanceof SaniteError && error.seen;
    if (seen) tell(`If the tool keeps stopping there, report the lines below: they help to fix it. ${REPORT}\n${seen}`);
    // The lines of its first page mostly have words. For any other page its structure helps more.
    if (/^(page_changed|no_list)$/.test(codeOf(error)) && /^(slots|book)$/.test(args[0]!) && !/\nwords: (?!left out)/.test(seen || "")) tell(named(seen ? "To help more, report also what this prints: sanite inspect page" : "You can go on there yourself. To help to fix this, report the check number and what this prints: sanite inspect page"));
    if (codeOf(error) === "old_screen") tell(named(args[0] === "notifications" ? "To see it in the Chrome window: sanite notifications --window\nNobody knows whether opening that older page marks your notifications as read." : `You can read that page yourself in the Chrome window: sanite window. To help to add it here, ${/^(diagnoses|waiting-lists)$/.test(args[0]!) ? "leave that page open and report what this prints: sanite inspect page" : "report what this prints: sanite inspect meds (or appointments, or reports)"}`));
    return ERRORS[codeOf(error)][0];
  }
}

/** Commands for La Meva Salut that have the same meaning anywhere. */
const PARTS: Record<string, Section> = { meds: "meds", appointments: "appointments", "appointments --past": "past-appointments", reports: "reports", diagnoses: "summary", "waiting-lists": "waiting-lists", slots: "book", book: "book", cancel: "cancel" };

const regionList = ({ regions }: Options) => `Log in to the portal of your region:

   sanite login ${"catalunya".padEnd(22)}La Meva Salut (sanite login alone does the same)
${Object.entries(regions).map(([id, r]) => `   sanite login ${id.padEnd(22)}${r.portal}`).join("\n")}

Apart from La Meva Salut, these were made from the public pages of each portal, so a part may not be found after the login.
Then the tool shows the page and its buttons. Compare what you read here with the Chrome window.`;

/** One page of another region's portal and, for somebody at a terminal, what to do there next. */
async function portal([verb, ...rest]: string[], options: Options): Promise<number> {
  const { region: name } = (await ask("status", options)) as Status;
  const region = Object.values(options.regions).find((r) => r.name === name);
  if (!region) throw new SaniteError("other_region");
  const asks = process.stdin.isTTY && process.stdout.isTTY;
  if (verb === "open" && !rest.length) { say(named(`${region.portal} (${region.name}). The parts that this tool knows:\n\n${sectionList(region)}\n\nFor example: sanite open ${Object.keys(region.sections)[0]}`)); if (!asks) return 0; }
  const get = async (command: string) => {
    tell(`Reading ${region.portal}. This can take a minute. Please leave the Chrome window alone.`);
    const view = (await ask(command as PortalLine, options).catch((error: unknown) => { throw CHANGING.test(command) && CUT_OFF.includes(codeOf(error)) ? new SaniteError("pressed_unknown") : error; })) as PageView;
    if (view.pdf && view.pdf !== "other") {
      try {
        say(`The document that opened:\n\n${document(await readPdf(new Uint8Array(Buffer.from(view.pdf, "base64"))), process.stdout.columns || 80)}`);
      } catch (error) { tell(`sanite: ${messageOf(error)} You can see it in the Chrome window: ${named("sanite window")}`); }
    }
    if (!view.pdf || view.pdf === "other" || view.lines.length || view.missing) sayWindow(pageText(view, region));
    return view;
  };
  const known = verb === "open" && !rest.length ? undefined : await get([verb, ...rest].join(" "));
  if (!asks) { if (known) say(`Page ${known.stamp}`); return 0; }
  const isSure = async (what: string) => /^(y|yes|s|si|sí)$/i.test((await prompt(`That can change something, such as book or cancel a visit. Do you want to ${what}? Type yes or no: `)).trim());
  for (let view = known; ; ) {
    const typed = (await prompt(`\n${view?.lines.length ? "Type a number to press that button, a number and words to write or choose there, or a part, like meds" : "Type a part, like meds"}. Press Enter to stop: `)).trim();
    if (!typed) return 0;
    const [, number, words] = /^(\d{1,4})(?: (.+))?$/.exec(typed) ?? [];
    const part = Object.hasOwn(SECTIONS, typed) ? typed : PARTS[typed];
    if (!part && typed !== "page" && !(number && view)) { say("The tool did not understand that. Type page to see the page again."); continue; }
    try {
      if (part) view = await get(`open ${part}`);
      else if (typed === "page") view = await get("page");
      else if (words) view = await get(`fill ${number} ${view!.stamp} ${cleanWords(words)}`);
      else {
        const sure = view!.yes.includes(Number(number));
        if (sure && !(await isSure(`press "${line(view!.names[Number(number) - 1]!)}"`))) { say("Nothing was pressed."); continue; }
        view = await get(`press ${number} ${view!.stamp}${sure ? " yes" : ""}`);
      }
    } catch (error) {
      if (words && codeOf(error) === "needs_yes") {
        if (!(await isSure(`choose "${words}"`))) { say("Nothing was chosen."); continue; }
        try { view = await get(`fill-yes ${number} ${view!.stamp} ${cleanWords(words)}`); } catch (e) { tell(`sanite: ${named(messageOf(e))}`); }
        continue;
      }
      if (["cancelled", "session_closed", "not_logged_in"].includes(codeOf(error))) throw error;
      tell(`sanite: ${named(messageOf(error))}`);
    }
  }
}

async function run(name: Command, asJson: boolean, options: Options): Promise<number> {
  if (isSlots(name)) return await slots(name, options, asJson), 0;
  if (!["status", "logout", "window"].includes(name)) tell("Reading the site. This can take a minute or more. Please leave the Chrome window alone.");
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
    const { state, minutesLeft, ai, region } = data as Status;
    say(state === "open" ? `A session is open${region ? ` at the portal of ${region}` : ""}. It stays open for ${Math.ceil(minutesLeft / 60)} h at most. ${region ?? "La Meva Salut"} can end it sooner.${ai ? " An AI program may read it, and book a visit, through sanite mcp." : ""}` : state === "not confirmed" ? named("A window is open, but no person was confirmed. Only sanite inspect and sanite logout work.") : named("A window is open, waiting for you to finish sanite login."));
  } else if (name === "logout") {
    const { lmsLogout } = data as { lmsLogout: boolean | null };
    if (lmsLogout === false) say("The site's own logout could not be confirmed.");
    say("Chrome is closed and its temporary data is deleted.");
  } else if (name === "window") {
    say("The Chrome window is in front now. Your next command hides it again.");
  } else if (name === "notifications --window") {
    say(`${heading(data as Person)}\n\nThe page with the notifications is open in the Chrome window.`);
  } else if (isList(name)) {
    const { items } = data as ReadResult;
    if (asJson) say(json(data as ReadResult)); else sayWindow(human(data as ReadResult));
    if (name.startsWith("reports") && !asJson) say(named(`${items.length ? "\nTo open one, type its number. For number 1:\n   sanite reports 1            prints its text here\n   sanite reports 1 --window   shows the original in the Chrome window\n" : ""}\nFor older ones, type an earlier first day, for example:\n   sanite reports --from 2020-01-31`));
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
    tell(`sanite: ${messageOf(error)}\nOpening the original in the Chrome window instead. Please leave that window alone until it is there.`);
    const failed = await get(`${name} --window` as Command).then(() => null, (second: unknown) => second);
    tell(failed ? `sanite: ${named(messageOf(failed))}` : "It is open now, in a new tab. Close that tab when you finish. The tool saves no file.");
    return ERRORS[codeOf(error)][0]; // Of the first failure, which is about this report.
  }
}

/** The reasons for a visit, or the free hours for one of them. */
async function slots(name: Command, options: Options, asJson = false): Promise<Booking> {
  tell(`${once(EMERGENCY)}${name === "slots" ? "" : once(SENDS)}Reading La Meva Salut. This can take two minutes or more. Nothing is reserved or booked. Please leave the Chrome window alone.`);
  const result = (await ask(name, options)) as Booking;
  (asJson ? say : sayWindow)(booking(result, asJson));
  return result;
}

/** Finds a free hour, and with "books" also books it, by asking one thing after another. Each step is one of the commands that can also be typed alone. */
async function guide(options: Options, books: boolean): Promise<number> {
  const step = (n: 1 | 2 | 3, text: string) => `STEP ${n} OF ${books ? 3 : 2}: ${text}\n`;
  say(`${books ? "Booking a visit, step by step. Nothing is booked before you type yes at the end." : "Looking for free hours. This books nothing."}\n\n${step(1, "WHAT IS THE VISIT FOR?")}`);
  const first = await slots("slots", options);
  for (let before = ""; first.reasons.length; ) {
    const number = (await prompt(`\n${before}Type the number of what the visit is for, or press Enter to stop: `)).trim();
    if (!number) break;
    if (!first.reasons.some((r) => String(r.number) === number)) { say("That number is not in the list."); continue; }
    say(`\n${step(2, books ? "WHICH DAY AND HOUR?" : "WHICH DAY?")}`);
    let found = await slots(`slots ${number}` as Command, options);
    for (let chosen = ""; found.proposal && found.day; ) {
      const { date, hours } = found.day;
      const offered = found.older?.link === false ? [] : hours; // Without that site's list of the visits the tool books nothing there.
      const example = found.older?.days.find((d) => d !== date) ?? found.proposal.date;
      const time = offered.includes(chosen) ? chosen : offered[0];
      if (!books && time) say(named(`\nTo book ${time} on ${date}, stop here and type the line below. For another hour, change its last part.\n   sanite book ${number} ${date} ${time}`));
      const answer = tidy((await prompt(`\nType ${books && offered.length ? `one of these hours, like ${offered[0]}, to go on, or ` : ""}another day, like ${example}, to see its hours. Press Enter to go back: `)).trim());
      if (!answer) break;
      chosen = answer;
      if (!books && offered.includes(answer)) continue;
      if (offered.includes(answer)) {
        say(`\n${step(3, "IS THIS RIGHT?")}`);
        return book(`book ${number} ${date} ${answer}` as Command, options);
      }
      const other = `slots ${number} ${answer}`;
      if (isSlots(other)) found = await slots(other as Command, options);
      else if (hours.includes(answer)) sayWindow(messageOf(new SaniteError("no_list")));
      else say(/^\d\d:\d\d$/.test(answer) ? `${answer} is not one of the free hours in this list.` : `The tool did not understand that. Type ${books && offered.length ? `an hour of this list, for example ${offered[0]}, or ` : ""}a day from Monday to Friday, from today on, for example ${example}.`);
    }
    if (!found.left) break; // The window shows a page that is now the person's.
    say(`\n${step(1, "WHAT IS THE VISIT FOR?")}\n${booking(first, false).split(/\n(?:La Meva Salut says|Note):/)[0]}`);
    before = found.proposal ? "" : `For number ${number}, no free slot was shown: see the answer above this list. You can try another number.\n`;
  }
  say(stoppedText(options));
  return 0;
}

/** Shows the agenda, and the older booking site's list if that booking was there, and asks what became of it. Only the person at the terminal can say so. */
async function settle(options: Options): Promise<void> {
  const { person, visits, whole, site } = (await ask("book agenda", options)) as Agenda;
  const list = (all: string[][]) => all.map((v) => `\n   ${v.map(line).join("\n   ")}\n`).join("");
  sayWindow(`Upcoming appointments of ${line(person.name)}${whole ? "" : " (PARTIAL: see the rest in the Chrome window)"}\n${list(visits) || "\n   La Meva Salut shows none.\n"}`);
  if (site) sayWindow(`On your centre's older booking site\n${site === "unread" ? `\n${SITE.unread}\n` : site.length ? `(the same visit can be in both lists)\n${list(site)}` : `\n${SITE.empty}\n`}`);
  const prepared = new Date(readQuestion(options).time).toLocaleString("en-GB");
  const answer = await prompt(`You started a booking on ${prepared}, which is not the day of the visit, and the tool does not know whether it went through. If it was for another person, open that person's record first.
La Meva Salut can go on showing an older list for about five minutes, and can leave out appointments without a word.
If you know now whether that visit is booked, type the word settled. You know it if you see it in a list of your visits, or if your centre told you.
If you do not know, press Enter to stop, and call your centre: `).catch(() => "");
  if (answer.trim().toLowerCase() !== "settled") throw new SaniteError("booking_open");
  await ask("book settled", options);
}

const SENDS = "La Meva Salut will receive the reason you chose. It may record that you looked at it.";

/** Prepares one booking, sends it once the person says yes, and then looks at the agenda. */
async function book(name: Command, options: Options): Promise<number> {
  const prepare = async () => {
    tell(`${once(EMERGENCY)}${once(SENDS)}Preparing the booking. This can take three minutes or more. Nothing is booked before you say yes. Please leave the Chrome window alone.`);
    const before = hasQuestion(options);
    return (await ask(name, options).catch((error: unknown) => {
      if (before || !hasQuestion(options)) throw error;
      // The slot was already chosen, and may be on screen.
      tell(`\nsanite: ${named(messageOf(error))}`);
      throw new SaniteError("booking_unknown");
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
  sayWindow(booking(result, false));
  if (result.outcome !== "ready") return ERRORS.slot_gone[0];
  const { older } = result;
  const agenda = older ? "the booking site's list of your visits" : "your agenda";
  const terms = (words = "") => `
${words && `Your centre will get this reason: ${words}\n\n`}NOTHING IS BOOKED YET.
- If you type yes, the tool ${words ? "writes that in the site's box, " : ""}presses ${older ? "«Sol·licitar» («Solicitar» in Spanish)" : "«Enviar sol·licitud» («Enviar solicitud» in Spanish)"} and books exactly this visit. ${older ? "To cancel it afterwards: sanite cancel" : "It cannot cancel it afterwards: you do that in your agenda."}
- If you type no, or press Ctrl-C, nothing is booked, and the tool leaves that page.
- You can also press that button yourself in the Chrome window${named(", which sanite window shows from another terminal")}.${words && " Look first whether your whole reason is there: the tool writes it only after your yes."} Then press Enter here, and the tool looks at ${agenda}.
- Do not close this terminal window before you answer: then the tool cannot check whether the visit is booked.
The session stays open while you read, but not longer than 24 hours after login.
`;
  const { date, time } = result.proposal!;
  const left = new AbortController();
  // Without this, Ctrl-C while the agenda is read would leave "nothing is booked yet" as the last word.
  const stopped = () => { tell(`\nsanite: ${named(messageOf(new SaniteError("booking_unknown")))}`); process.exit(ERRORS.booking_unknown[0]); };
  process.once("SIGINT", stopped);
  try {
    const lost = ask("book hold", options, left.signal).then(() => { throw new SaniteError("session_closed"); });
    lost.catch(() => {});
    // Ctrl-C, and the end of the input, are a no.
    const no = (error: unknown) => { if (codeOf(error) !== "cancelled") throw error; return "no"; };
    let answer: string;
    let sent: Sent;
    say(older?.write ? `\nNOTHING IS BOOKED YET.\nYour centre's booking site asks why you want this visit. ${EMERGENCY}` : terms());
    do {
      let words = "";
      while (older?.write && !words) {
        words = cleanWords(await prompt("\nType the reason in your own words, on one line, or press Enter to stop: ", lost).catch(no));
        if (/^(no?)?$/i.test(words)) { words = ""; break; }
        if (/^yes$/i.test(words) || !isWords(words)) { say(words.length > 250 ? `That is too long: ${words.length} characters. The tool takes up to 250.` : "First the reason. The yes comes after it."); words = ""; }
      }
      if (words) say(terms(words));
      if (older?.write && !words) answer = "no";
      else do answer = (await prompt("Type the whole word yes to book it, or no to stop: ", lost).catch(no)).trim().toLowerCase(); while (!["yes", "no", "n", ""].includes(answer));
      // Enter and "no" are the same: the page itself knows whether somebody pressed the button.
      if (answer !== "yes") {
        tell("\nMaking sure that the last button was not pressed. Please wait a few seconds.");
        if (await ask("book drop", options)) {
          say(named("\nNOT BOOKED. The last button was not pressed, and the tool has left that page. To choose another visit: sanite book"));
          return ERRORS.cancelled[0];
        }
      }
      tell(`${answer === "yes" ? "Booking it, and then reading" : "Reading"} ${agenda}. This can take a minute or more. Please leave the Chrome window alone.`);
      sent = (await ask(answer === "yes" ? `book send ${name.slice(5)}${words && ` ${words}`}` : "book check", options)) as Sent;
      if (sent.page === "waits") tell(`\n${PAGES.waits}\n${named("You can try shorter words here. If you wrote in that box yourself, look at it with sanite window, in another terminal, and send it there. Enter here stops, and leaves that page.")}`);
    } while (sent.page === "waits");
    const { visit, page } = sent;
    if (!visit && (page || older)) tell(`\n${page ? PAGES[page] : named("If the Chrome window shows the booking site's own list of your visits, look there: sanite appointments can leave such a visit out.")}`);
    if (!visit) throw new SaniteError("booking_unknown");
    say(`\nBOOKED: ${older ? "the booking site now lists" : "your agenda in La Meva Salut now shows"} a visit on ${date} at ${time} that was not there before.\n   ${visit.map(line).join("\n   ")}${older ? named("\nsanite appointments may not show it. To cancel it: sanite cancel") : ""}`);
    return 0;
  } catch (error) {
    // From here on nothing that fails may read like "not booked".
    if (codeOf(error) !== "booking_unknown") tell(`\nsanite: ${named(messageOf(error))}`);
    throw new SaniteError("booking_unknown");
  } finally {
    left.abort();
    process.removeListener("SIGINT", stopped);
  }
}

/** Shows the visits, asks which one, and cancels it after a yes. */
async function cancel(options: Options): Promise<number> {
  tell("Reading your centre's booking site. This can take a minute or more. Please leave the Chrome window alone.");
  const { person, visits, list } = (await ask("cancel", options)) as Visits;
  const shown = ({ lines }: Visits["visits"][number]) => lines.map(line).join("\n   ");
  say(`Upcoming visits of ${line(person.name)} on the booking site\nVisits of other centres, such as a hospital, can be missing.\n${visits.map((v) => `\n${v.number}. ${shown(v)}${v.cancel ? "" : "\n   (the tool finds no button that certainly cancels this one: do it on the booking site, or call your centre)"}\n`).join("") || "\nThe tool found none there. That is not certain: the site can show the same when something fails.\n"}`);
  if (!visits.some((v) => v.cancel)) return 0;
  const number = Number((await prompt("Type the number of the visit to cancel, or press Enter to stop: ")).trim());
  const visit = visits.find((v) => v.number === number);
  if (!visit) throw new SaniteError(number ? "no_cancel" : "cancelled");
  if (!visit.cancel) throw new SaniteError("no_cancel");
  say(`\nTHIS VISIT WILL BE CANCELLED\n   ${shown(visit)}\nThis cannot be undone: the hour goes to somebody else.`);
  if ((await prompt("Type the whole word yes to cancel it, or no to keep it: ")).trim().toLowerCase() !== "yes") return say("Nothing was cancelled."), 0;
  tell("Cancelling. This can take a minute or more. Please leave the Chrome window alone.");
  const { became } = (await ask(`cancel ${number}-${list}`, options).catch((error: unknown) => { throw CUT_OFF.includes(codeOf(error)) ? new SaniteError("cancel_unknown") : error; })) as Canceling;
  if (became === "gone") return say("\nCANCELLED. The booking site no longer lists that visit."), 0;
  sayWindow(became === "listed" ? "\nNOT CANCELLED, as far as the booking site shows: it still lists that visit. Look at it in the Chrome window, or call your centre."
    : "\nNOT CANCELLED YET. The booking site asks or says something that this tool does not answer. Look at the Chrome window and answer it there. Then see what is left with: sanite cancel".replace("sanite cancel", named("sanite cancel")));
  return ERRORS.cancel_unknown[0];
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
  if (stopped || process.stdin.readableEnded) throw new SaniteError("cancelled");
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const closed = new Promise<never>((_, reject) => { terminal.once("close", () => reject(new SaniteError("cancelled"))); });
  closed.catch(() => {});
  try {
    return await Promise.race([terminal.question(text), closed, ...(meanwhile ? [meanwhile] : [])]);
  } finally {
    terminal.close(); // Its own listeners go with it. One that stays would write what is typed at the next question a second time.
  }
}

const AI_NOTICE = `
AI ACCESS, FOR THIS SESSION ONLY
Any AI program on this Mac that you have connected to "sanite mcp" can then read what you can read here:
prescriptions, appointments, the list of reports, the text of a report, diagnoses, waiting lists and notifications.
It can also look for free slots, which sends La Meva Salut the reason for the visit, and book a visit, with a reason in words that it types for you.
- Everything it reads goes to the company that runs that AI, under that company's terms. This tool cannot take it back.
- The tool leaves out your name, but the texts themselves can hold it: a report can show your name and
  identity numbers, and a notification or a comment can name you too.
- THE AI CAN REALLY BOOK A VISIT FOR YOU. It is told to do that only if you ask for that visit, but this tool cannot check it.
  It can also cancel one, and is told to ask you first.
- The AI cannot log in for you, choose the person, or turn this access on. sanite logout ends it.
`;

const regionNotice = (region: Region) => `
AI ACCESS, FOR THIS SESSION ONLY
Any AI program on this Mac that you have connected to "sanite mcp" can then read the pages of ${region.portal} that you can read, with your name if they show it.
- Everything it reads goes to the company that runs that AI, under that company's terms. This tool cannot take it back.
- THE AI CAN REALLY PRESS BUTTONS THERE, AND SO BOOK OR CANCEL A VISIT. It is told to ask you first for each button that can change something, but this tool cannot check that it did.
- It cannot log in for you, or turn this access on. sanite logout ends it.
`;

const READY = `
Ready. Now you can type:
   sanite meds            the medicines you have prescribed now
   sanite appointments    your next visits
   sanite reports         your reports and lab results, each with a number
   sanite diagnoses       the diagnoses in your record
   sanite notifications   the messages that La Meva Salut has sent you
   sanite slots           looks for free hours, and books nothing
   sanite book            books a visit, step by step
   sanite cancel          cancels a visit, after your yes
   sanite window          shows the Chrome window
   sanite help            everything else
Chrome is hidden now, but still open: don't quit it, the tool works there. It comes back by itself when La Meva Salut needs you.
When you finish: sanite logout`;

async function login(options: Options, ai: boolean, id?: string): Promise<number> {
  const region = id === undefined ? undefined : options.regions[id];
  const daemon = startDaemon(options, id);
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  // Ctrl-C or the end of input: leaving drops the channel, and the background process then closes everything.
  const stopped = new Promise<never>((_, reject) => { terminal.once("close", () => reject(new SaniteError("cancelled"))); });
  stopped.catch(() => {});
  const question = (text: string) => Promise.race([terminal.question(text), stopped, lost(daemon)]);
  try {
    await Promise.race([exchange(daemon), stopped]);
    say(region ? `A Chrome window is opening at ${region.portal} (${region.name}). It uses a new, empty profile.

1. Log in there yourself. This tool sees nothing until you press Enter here.
   A file you save from that window is deleted when the session ends: move it out of its folder first.
2. If you can open several people's records, choose the person now. This tool cannot tell whose record is open.
3. When you can see your own page, come back here.
${region.notes.map((n) => `\nNote: ${n}`).join("")}
This region was made from the public pages of its portal. Compare what you read here with the Chrome window.
` : `A Chrome window is opening at La Meva Salut. It uses a new, empty profile.

1. Log in there yourself, and answer the cookie notice. This tool sees nothing until you press Enter here.
   A file you save from that window is deleted when the session ends: move it out of its folder first.
2. If La Meva Salut asks whose space to open, choose the person.
3. When you can see the home page, come back here.

After you press Enter, this tool can control that window. Chrome shows no sign of it.
It then hides that Chrome, and leaves your own Chrome alone. Keep only one tab open there.
`);
    for (;;) {
      const typed = await question("Press Enter when you are logged in (Ctrl-C to cancel): ");
      try {
        if (typed.trim() === "inspect" && !region) {
          await exchange(daemon, "keep");
          say(named("No person was confirmed. Only sanite inspect, sanite status and sanite logout will work."));
          return 0;
        }
        const person = (await Promise.race([exchange(daemon, "attach"), stopped])) as Person;
        if (region) {
          if (ai) say(named(regionNotice(region)));
          const allowed = ai && (await question("Type yes to allow it, or press Enter to go on without AI access: ")).trim().toLowerCase() === "yes";
          await exchange(daemon, allowed ? "confirm ai" : "confirm");
          if (ai) say(allowed ? "\nAI access is on." : "\nAI access stays off.");
          say(named(`\nReady. Now you can type:\n   sanite open            the parts of this portal: ${Object.keys(region.sections).join(", ")}\n   sanite open ${(Object.keys(region.sections)[0] ?? "").padEnd(11)}opens one of them\n   sanite page            the page that is open in the Chrome window\n   sanite window          shows the Chrome window\nWhen you finish: sanite logout`));
          return 0;
        }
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
        tell(`\n${named(messageOf(error))}`);
        // On other pages the tool has let go of the window, and there is nothing to inspect.
        if ((code === "person_unclear" || code === "blocked") && ((await ask("status", options)) as Status).state === "not confirmed") tell(named("If this keeps happening, type inspect and press Enter: the window stays open for sanite inspect only."));
      }
    }
  } finally {
    terminal.removeAllListeners("close");
    terminal.close();
    if (daemon.connected) daemon.disconnect();
    daemon.unref();
  }
}

const lost = (daemon: ChildProcess) => new Promise<never>((_, reject) => { daemon.once("disconnect", () => reject(new SaniteError("session_closed"))); });
