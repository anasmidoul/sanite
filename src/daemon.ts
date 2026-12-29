import { chmodSync, existsSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import { Chrome } from "./chrome.ts";
import type { Options } from "./config.ts";
import { codeOf, NO_LOOK, type ErrorCode, SaniteError } from "./errors.ts";
import { Live } from "./live.ts";
import { claim, cleanLeftovers, closeQuestion, destroy, hasQuestion, noteSent, openQuestion, readOwner, readQuestion, socketPath } from "./files.ts";
import { INSPECTIONS, LISTS } from "./labels.ts";
import { type Driver, Portal, type PortalCommand } from "./portal.ts";
import { SECTIONS, type Section } from "./regions.ts";
import { type Agenda, type Booking, type Cancelled, Lms, type OpenedReport, type Person, type Reader, type ReadResult, type Visits } from "./lms.ts";

/** The only things the socket accepts, written as the user types them. */
type ListCommand = keyof typeof LISTS | `reports --from ${string}`;
export type Command = "status" | "logout" | ListCommand | `inspect ${(typeof INSPECTIONS)[number]}` | `reports ${number}` | `reports ${number} --window` | "notifications --window" | "window" | "slots" | `slots ${number}` | `slots ${number} ${string}` | `book ${number} ${string}` | "cancel";
const REPORT = /^reports ([1-9]\d{0,3})( --window)?$/;
/** An AI names a report or a reason by its number and the name of the list it saw. */
const AI_ID = /^(reports|slots|book|cancel) ([1-9]\d{0,3})-([0-9a-f]{16})(?= |$)/;
const FROM = /^reports --from (\d{4}-\d{2}-\d{2})$/;
const SLOTS = /^slots(?: ([1-9]\d?)(?: (\d{4}-\d{2}-\d{2}))?)?$/;
const BOOK = /^book ([1-9]\d?) (\d{4}-\d{2}-\d{2}) ((?:[01]\d|2[0-3]):[0-5]\d)$/;
/** Why the patient wants a visit, as they wrote it, on one line. The new booking page of LMS takes 250 characters. The older site does not say. */
export const cleanWords = (text: string) => text.replace(/[\p{C}\s]+/gu, " ").trim();
export const isWords = (text: string) => text !== "" && text.length <= 250 && text === cleanWords(text);
/** The words come last in the one command that has them. */
const splitWords = (text: string): [command: string, words?: string] => {
  const [, command, words] = /^((?:ai )?book send \S+ \S+ \S+) (.*)$/.exec(text) ?? [];
  return command && isWords(words!) ? [command, words!] : [text];
};
const exists = (text: string) => { const day = new Date(`${text}T00:00:00Z`); return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === text; };
/** Today where LMS is. */
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
/** A day that exists, from 1990 up to today. */
const isDay = (text: string) => exists(text) && text >= "1990-01-01" && text <= today();
/** A day that can have appointments: LMS's calendar has none in the past, on Saturdays or on Sundays. */
const isAhead = (text: string) => exists(text) && text >= today() && new Date(text).getUTCDay() % 6 !== 0;
export const isList = (text: string): text is ListCommand => Object.hasOwn(LISTS, text) || isDay(FROM.exec(text)?.[1] ?? "");
export const isSlots = (text: string) => { const [found, , day] = SLOTS.exec(text) ?? []; return found !== undefined && (day === undefined || isAhead(day)); };
export const isBook = (text: string) => isAhead(BOOK.exec(text)?.[2] ?? "");
export const isCommand = (text: string): text is Command => ["status", "logout", "notifications --window", "window", "cancel"].includes(text) || isList(text) || INSPECTIONS.some((i) => text === `inspect ${i}`) || REPORT.test(text) || isSlots(text) || isBook(text);
/**
 * "cancel" with a number comes only after the yes of who saw that visit. The others are what "sanite book" sends by itself after it handed over the window: it is still waiting for the person; the person said yes, so
 * send it and look at the agenda; the person said no; only look at the agenda; the person settled an earlier booking. Nobody can type them as a command.
 * An AI sends only what it prepared, and settles a booking only with what the person told it. Who sends must name the prepared slot again.
 */
export type BookStep = "book hold" | `book send ${string}` | "book drop" | "book check" | "book agenda" | "book settled" | "book settled no" | `cancel ${number}-${string}`;
const CANCEL = /^cancel ([1-9]\d?)(?:-([0-9a-f]{16}))?$/;
const isBookStep = (text: string): text is BookStep => ["book hold", "book drop", "book check", "book agenda", "book settled", "book settled no"].includes(text) || CANCEL.test(text) || (text.startsWith("book send ") && isBook(splitWords(text)[0].replace(" send", "")));
/** What "sanite mcp" sends. The words after "ai" are the only things an AI can ask for: lists, one report or reason of a list it got, one booking, to leave that one unsent, the window, the end of the session, and the status. */
export type AiCommand = `ai ${"status" | ListCommand | "slots" | "cancel" | `${"reports" | "slots" | "book" | "book send" | "cancel"} ${number}-${string}` | "book check" | "book drop" | "book agenda" | "book settled" | "book settled no" | "window" | "window away" | "logout"}`;
const isAiCommand = (text: string): text is AiCommand => {
  if (["ai status", "ai slots", "ai cancel", "ai book check", "ai book drop", "ai book agenda", "ai book settled", "ai book settled no", "ai window", "ai window away", "ai logout"].includes(text)) return true;
  const asked = splitWords(text)[0].slice(3).replace(/^book send /, "book ");
  return text.startsWith("ai ") && (isList(asked) || (AI_ID.test(asked) && !asked.endsWith(" --window") && [isCommand, isBookStep].some((is) => is(asked.replace(AI_ID, "$1 $2")))));
};

/** The commands for the portals of the other regions, with "ai " in front if an AI asks. The stamp names the page on which that number was seen. */
export type PortalLine = `${"" | "ai "}${`open ${Section}` | "page" | `press ${number} ${string}` | `fill${"" | "-yes"} ${number} ${string} ${string}`}`;
const portalLine = (text: string): PortalCommand | undefined => {
  const [, verb, rest = ""] = /^(?:ai )?(open|page|press|fill|fill-yes)(?: (.*))?$/.exec(text) ?? [];
  if (verb === "page" && !rest) return { do: "page" };
  if (verb === "open" && Object.hasOwn(SECTIONS, rest)) return { do: "open", section: rest as Section };
  const [, number, stamp, more] = /^([1-9]\d{0,3}) ([0-9a-f]{16})(?: (.*))?$/.exec(rest) ?? [];
  if (!number || !stamp) return undefined;
  if (verb === "press" && (more === undefined || more === "yes")) return { do: "press", number: Number(number), stamp, yes: more === "yes" };
  return verb?.startsWith("fill") && more && isWords(more) ? { do: "fill", number: Number(number), stamp, value: more, yes: verb === "fill-yes" } : undefined;
};
const isPortalLine = (text: string): text is PortalLine => portalLine(text) !== undefined;
/** What works the same in every session. */
const COMMON = ["status", "logout", "window", "ai status", "ai logout", "ai window", "ai window away"];

/** What "sanite login" sends over its private channel to the process it started. "wait for ai" comes from "sanite mcp": it does all the rest once the person has logged in. */
export type LoginMessage = "attach" | "confirm" | "confirm ai" | "keep" | "wait for ai" | "ready for ai";
export type Reply = { ok: true; data?: unknown } | { ok: false; error: ErrorCode; count?: number; seen?: string };

export interface Status { state: "waiting for login" | "not confirmed" | "open"; minutesLeft: number; ai: boolean; sessionStarted: string; /** Null: La Meva Salut. */ region: string | null }

/** What an AI gets: no name. Only whether the record is the account holder's own, and which login it comes from. */
export type Unnamed<T extends { person: Person }> = Omit<T, "person"> & { ownRecord: boolean; sessionStarted: string };

/** What the agenda shows at the day and hour of a prepared booking, and the page LMS opened after the tool sent it. "other", "waits" and "no box": the tool did not press the last button. */
export interface Sent { visit: string[] | null; page: Awaited<ReturnType<Lms["send"]>> }
export interface CheckedBooking extends Sent { ownRecord: boolean; sessionStarted: string }

/** What became of a visit after the tool pressed the button to cancel it. */
export interface Canceling { person: Person; became: Cancelled }

/** The background process: owns Chrome, the profile and the socket, for one login. */
export async function runDaemon(options: Options): Promise<void> {
  process.umask(0o077);
  const started = Date.now();
  const sessionStarted = new Date(started).toISOString();
  let lastUse = started;
  let dir: string | undefined;
  let chrome: Chrome | undefined;
  let lms: Lms | undefined;
  let portal: Portal | undefined;
  let server: Server | undefined;
  let person: Person | undefined;
  let state: Status["state"] = "waiting for login";
  /** Set while logging in: by the yes at the terminal, or because the person logged in in the window that their AI program had opened. */
  let aiAllowed = false;
  /** The slot that was left on screen to be sent, until the agenda shows it, and the terminals that wait for the person meanwhile. "asked": the command that prepared it. "sent": the last button may have been pressed. "since": the time of its question. */
  let handed: { asked: string; since: string; day: string; time: string; sent: boolean } | undefined;
  const waiting = new Set<Socket>();
  /** When the last look at the visits began, since a booking was handed over, and the last one that read them all. */
  let [seenAt, readAt] = [0, 0];
  /** Whether the page of that booking can still be there, where the person can send it or answer what it asks. */
  let open = false;
  /** Whoever looks at the visits takes that page away, so until this moment it can have been sent. That also holds for a session that ended without a word. */
  const looked = (began: number) => {
    const question = hasQuestion(options) ? readQuestion(options) : undefined;
    if (question && (open || (!question.sent && Date.now() - Date.parse(question.time) < options.totalMs))) noteSent(options);
    open = false;
    seenAt = readAt = began;
  };
  let running: Promise<unknown> | undefined;
  let ending: Promise<void> | undefined;
  let leaving: Promise<{ lmsLogout: boolean | null }> | undefined;
  const farewells: ((clean: boolean) => Promise<void>)[] = [];

  /** Chrome exits, the folder is deleted, and only then the last answers are sent. */
  const end = (last?: (clean: boolean) => Promise<void>) => {
    if (last) farewells.push(last);
    return (ending ??= (async () => {
      // If the folder was deleted by hand, a newer session can have that name now. Closing the server would delete its socket too.
      const replaced = () => dir !== undefined && ![process.pid, undefined].includes(readOwner(dir)?.pid);
      if (!replaced()) server?.close();
      lms?.cancel();
      await chrome?.close().catch(() => {});
      if (open) try { noteSent(options); } catch {} // Until now the person could send it.
      const clean = !dir || replaced() || (await destroy(dir).then(() => true, () => false));
      await Promise.all(farewells.map((f) => f(clean)));
      process.exit(0);
    })());
  };
  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const) process.on(signal, () => void end());
  // Nothing is logged: an unexpected message could quote the page.
  process.on("uncaughtException", () => void end());
  process.on("unhandledRejection", () => void end());

  // Wall-clock time, so that time asleep counts too.
  const overLimit = () => Date.now() - started > options.totalMs || ((state !== "open" || options.remote) && !running && Date.now() - lastUse > options.idleMs);

  const reply = (message: Reply) => { if (process.connected) process.send!(message, () => {}); };

  /** One command at a time. The caller going away stops it. */
  async function exclusive<T>(job: (lms: Lms, unsent: boolean) => Promise<T>, reader: Reader = "person", sends = false): Promise<T> {
    if (running) throw new SaniteError("busy");
    if (!lms || ending) throw new SaniteError("not_logged_in");
    const active = lms;
    active.cancelled = false;
    running = (async () => {
      // The page itself says whether the person is about to send something, or LMS still sends it. Going away then could stop that.
      const unsent = state === "open" && (await active.unsent().catch((error: unknown) => {
        if (codeOf(error) === "session_closed") return false; // The person may have gone on in another tab. The job itself finds out.
        if (codeOf(error) !== "temporary") throw error;
        if (handed || reader === "ai") throw new SaniteError("still_sending");
        return false; // Any other page of LMS that never ends loading does not stop the person.
      }));
      if (unsent && reader === "ai" && !sends) throw new SaniteError(handed?.sent ? "still_sending" : "booking_waiting"); // Only the person takes it away.
      try {
        // Also after the person had it. An AI does not take it away from them.
        if (state === "open" && reader === "person") await active.hideWindow();
        const done = await job(active, unsent);
        await chrome?.live?.wake(true);
        return done;
      } finally {
        // Once an unsent slot is taken away, a visit at that hour is another one.
        if (unsent && !handed?.sent && !leaving && !(await active.unsent().catch(() => false))) handed = undefined;
      }
    })();
    try {
      return await (running as Promise<T>);
    } catch (error) {
      const sends = state === "waiting for login" || reader === "ai" ? [] : ["still_sending", "no_list", "several_tabs", "login_unfinished"]; // These send the person to the window.
      if (["blocked", "page_changed", "person_unclear", "person_changed", "portal_login", "pressed_unknown", ...sends].includes(codeOf(error))) await active.showWindow();
      throw error;
    } finally {
      await active.release().catch(() => {});
      await chrome?.live?.wake(false);
      running = undefined;
      lastUse = Date.now();
    }
  }

  async function handle(command: Command | AiCommand | BookStep | PortalLine, reader: Reader = "person", list?: string): Promise<unknown> {
    const asked = portalLine(command);
    if (portal ? !asked && !COMMON.includes(command) : asked) throw new SaniteError("other_region");
    if (asked && portal) {
      const ai = command.startsWith("ai ");
      if (state !== "open") throw new SaniteError("login_unfinished");
      if (ai && !aiAllowed) throw new SaniteError("ai_off");
      if (leaving) throw new SaniteError("session_closed");
      return { ...(await exclusive(() => portal!.run(asked, ai ? "ai" : "person"), ai ? "ai" : "person")), sessionStarted };
    }
    return handleLms(command as Command | AiCommand | BookStep, reader, list);
  }

  async function handleLms(command: Command | AiCommand | BookStep, reader: Reader, list?: string): Promise<unknown> {
    if (isAiCommand(command)) {
      const asked = command.slice(3) as Command | BookStep;
      if (asked === "status") return handle(asked);
      if (!aiAllowed) throw new SaniteError(person ? "ai_off" : "login_unfinished");
      if (waiting.size) throw new SaniteError("booking_waiting");
      if (command === "ai window") return lms!.showAnyway();
      if (command === "ai window away") return lms!.hideWindow();
      if (command === "ai logout") {
        await exclusive(async (l) => { if (await l.sending()) throw new SaniteError("still_sending"); }, "ai"); // Not while a booking is on screen.
        return handle("logout");
      }
      if (asked === "book drop" || asked === "book settled" || asked === "book settled no") {
        if (asked === "book drop" && handed && !AI_ID.test(`book ${handed.asked}`)) throw new SaniteError("booking_waiting"); // The person prepared that one.
        const done = await handle(asked, "ai");
        return asked === "book drop" ? { dropped: done } : { settled: done };
      }
      if (asked.startsWith("book send ") || asked === "book check") return { ...((await handle(asked, "ai")) as Sent), ownRecord: person?.representedBy === null, sessionStarted } satisfies CheckedBooking;
      const { person: { representedBy }, ...rest } = (await handle(asked.replace(AI_ID, "$1 $2") as Command, "ai", AI_ID.exec(asked)?.[3])) as ReadResult | OpenedReport | Booking | Agenda | Visits | Canceling;
      return { ...rest, ownRecord: representedBy === null, sessionStarted } satisfies Unnamed<ReadResult | OpenedReport | Booking | Agenda | Visits | Canceling>;
    }
    if (command === "status") {
      const left = Math.min((state === "open" && !options.remote) || running ? Infinity : options.idleMs - (Date.now() - lastUse), options.totalMs - (Date.now() - started));
      return { state, minutesLeft: Math.max(0, Math.ceil(left / 60_000)), ai: aiAllowed, sessionStarted, region: options.region?.name ?? null } satisfies Status;
    }
    if (command === "logout") return (leaving ??= logOut()); // A second logout waits for the first.
    if (leaving) throw new SaniteError("session_closed");
    if (state === "waiting for login") throw new SaniteError("login_unfinished");
    if (command === "window") return lms!.showAnyway(); // Also while a booking waits for a yes: this changes nothing on the page.
    // Any other command would take the page away while the person is about to send it.
    const wantsToSend = command.startsWith("book send ");
    if (waiting.size && !wantsToSend && command !== "book check" && command !== "book drop") throw new SaniteError("busy");
    const inspected = INSPECTIONS.find((s) => command === `inspect ${s}`);
    if (inspected) return exclusive((l) => l.inspect(inspected));
    const confirmed = person;
    if (!confirmed) throw new SaniteError("person_unclear");
    if (command === "book agenda") {
      const began = Date.now();
      const agenda = await exclusive((l) => l.agenda(confirmed, hasQuestion(options) && readQuestion(options).older, reader), reader);
      if (agenda.site === "unread") seenAt = began; else looked(began);
      return agenda;
    }
    if (command === "book settled" || command === "book settled no") {
      if (!seenAt) throw new SaniteError("booking_open");
      const question = hasQuestion(options) ? readQuestion(options) : undefined;
      if (question && command === "book settled no" && readAt - Date.parse(question.sent ?? question.time) < options.copyMs) return false;
      handed = undefined;
      closeQuestion(options);
      return true;
    }
    if (command === "book drop") {
      const since = handed?.since;
      const dropped = handed !== undefined && !handed.sent && (await exclusive((l) => l.drop(confirmed, reader === "ai"), reader, true));
      if (dropped) {
        closeQuestion(options, since);
        handed = undefined;
        open = false;
      }
      return dropped;
    }
    if (wantsToSend || command === "book check") {
      if (!handed) throw new SaniteError(hasQuestion(options) ? "booking_unknown" : "no_booking");
      const slot = handed;
      // Only who prepared it has these words. An AI can have another slot in mind by now than the one on screen.
      const [named, words] = splitWords(command);
      if (wantsToSend && named !== `book send ${slot.asked}`) throw new SaniteError(slot.sent ? "booking_open" : "booking_waiting");
      const sends = wantsToSend && !slot.sent; // Never twice.
      // The other "sanite" on this Mac settled it, and can have booked another one since.
      if (sends && !(hasQuestion(options) && readQuestion(options).time === slot.since)) throw new SaniteError("no_booking");
      let page: Sent["page"] = null;
      const visit = await exclusive(async (l, unsent) => {
        if (sends) page = !unsent ? "other" : await l.send(confirmed, () => { slot.sent = true; noteSent(options); }, words);
        if (page === "waits" || page === "no box") return null;
        const still = unsent && (page !== "other" || (await l.unsent()));
        if (!still) slot.sent = true; // Perhaps: the person was faster than the tool.
        if (page === "asks" || (still && page === "other")) return await l.showWindow(), null; // The page is the person's.
        const began = Date.now();
        const found = await l.visitAt(slot.day, slot.time, confirmed).then((v) => { if (!still || slot.sent) looked(began); return v; }, (error: unknown) => {
          // A list that cannot be read is no reason to refuse a "yes" of somebody who knows it. A "no" needs one that was read.
          if ((!still || slot.sent) && !NO_LOOK.includes(codeOf(error))) seenAt = began;
          if (page !== "confirmed" && page !== "refused") throw error;
          return null; // What LMS already said must not get lost.
        });
        if (!found && page === "other") await l.showWindow(); // "Look there."
        return still && !slot.sent ? null : found; // Nobody sent it.
      }, reader, sends);
      if (visit) {
        closeQuestion(options, slot.since);
        handed = undefined;
      }
      return { visit, page } satisfies Sent;
    }
    if (command === "cancel") return exclusive((l) => l.visits(confirmed), reader);
    const [, cancels, seen] = CANCEL.exec(command) ?? [];
    if (cancels) {
      let pressed = false;
      return exclusive(async (l) => {
        const became = await l.cancelVisit(Number(cancels), confirmed, list ?? seen ?? "", (yes) => { pressed = yes; }).catch(async (error: unknown) => {
          if (!pressed) throw error;
          await l.showAnyway();
          throw new SaniteError("cancel_unknown");
        });
        return { person: confirmed, became } satisfies Canceling;
      }, reader);
    }
    const [, number, day, time] = BOOK.exec(command) ?? [];
    if (day && time) {
      return exclusive(async (l) => {
        if (hasQuestion(options)) throw new SaniteError("booking_open");
        // Before the slot is on screen, where the person could send it: whatever happens next, it is remembered.
        const chosen = (older?: boolean) => { const since = openQuestion(options, older); seenAt = readAt = 0; open = true; handed = { since, asked: `${number}${list ? `-${list}` : ""} ${day} ${time}`, day, time, sent: false }; return forget; };
        const forget = () => { if (handed) closeQuestion(options, handed.since); handed = undefined; open = false; };
        const booking = await l.booking({ number: Number(number), day, time }, confirmed, reader, list, chosen).catch((error: unknown) => { if (codeOf(error) === "slot_gone") forget(); throw error; });
        if (booking.outcome !== "ready" && booking.left) forget();
        return booking;
      }, reader);
    }
    if (command === "notifications --window") return exclusive(async (l) => { await l.showNotifications(confirmed); return confirmed; });
    const report = REPORT.exec(command);
    if (report) return exclusive((l) => l.openReport(Number(report[1]), Boolean(report[2]), confirmed, list), reader);
    const slots = SLOTS.exec(command);
    if (slots) return exclusive((l) => l.booking({ number: Number(slots[1] ?? 0), day: slots[2] }, confirmed, reader, list), reader);
    const from = FROM.exec(command)?.[1];
    return exclusive((l) => l.read(from ? "reports" : LISTS[command as keyof typeof LISTS], confirmed, reader, from), reader);
  }

  async function logOut(): Promise<{ lmsLogout: boolean | null }> {
    while (running) {
      lms?.cancel();
      await new Promise((r) => { setTimeout(r, 50); });
    }
    if (state === "waiting for login") return { lmsLogout: null };
    // Whatever state the page is in, logout must reach the end, where Chrome is closed.
    const tooLong = new Promise<false>((r) => { setTimeout(r, options.region ? 30_000 : Math.min(options.loadMs, 30_000), false); });
    return { lmsLogout: await Promise.race([exclusive((l) => l.logOut()).catch(() => false), tooLong]) };
  }

  function serve(socket: Socket) {
    let input = "";
    let owns = false;
    socket.setEncoding("utf8");
    socket.on("error", () => {});
    socket.on("close", () => { if (owns) lms?.cancel(); });
    socket.on("data", async (chunk: string) => {
      input += chunk;
      const [command, ...more] = input.split("\n") as [string, ...string[]];
      if (command.length >= (/^(ai )?(book send|fill|fill-yes) /.test(command) ? 400 : 64)) return socket.destroy();
      if (!more.length) return;
      socket.removeAllListeners("data").resume();
      if (command === "live" && chrome?.live && !overLimit()) return chrome.live.connect(socket, more.join("\n")); // What the person did at once can come in the same piece.
      if (more.join("\n")) return socket.destroy();
      if (!isCommand(command) && !isAiCommand(command) && !isBookStep(command) && !isPortalLine(command)) return socket.destroy();
      if (command === "book hold") {
        // Never answered. It lasts as long as the terminal waits, and only then the idle time counts again.
        if (!handed) return socket.destroy();
        waiting.add(socket);
        socket.once("close", () => { waiting.delete(socket); lastUse = Date.now(); });
        return;
      }
      const reads = !["status", "ai status", "logout", "window", "ai window", "ai window away"].includes(command);
      while (reads && running && lms?.cancelled) await new Promise((r) => { setTimeout(r, 50); }); // It is about to end.
      if (socket.destroyed) return;
      owns = reads && !running;
      let result: Reply;
      try {
        if (overLimit()) throw new SaniteError("session_closed"); // After a sleep, this can come before the timer.
        result = { ok: true, data: await handle(command) };
      } catch (error) {
        // That a button was pressed says more than that the session ended.
        result = (ending || leaving) && codeOf(error) !== "pressed_unknown" ? { ok: false, error: "session_closed" } : { ok: false, error: codeOf(error), ...(error instanceof SaniteError ? { count: error.count, seen: error.seen } : {}) };
      }
      owns = false;
      const send = () => new Promise<void>((resolve) => { socket.once("close", () => resolve()).end(JSON.stringify(result)); setTimeout(resolve, 1000); });
      const over = command === "logout" || (command === "ai logout" && result.ok) || (!leaving && !result.ok && (result.error === "session_expired" || result.error === "session_closed"));
      if (!over) return void send();
      await end((clean) => {
        if (!clean) result = { ok: false, error: "not_deleted" };
        return send();
      });
    });
  }

  try {
    while (!dir) {
      await cleanLeftovers(options.base);
      try {
        dir = claim(options.base);
      } catch (error) {
        // A session without a socket is starting or closing. Give a closing one time to finish.
        if (codeOf(error) !== "already_open" || existsSync(socketPath(options.base)) || Date.now() - started > 12_000) throw error;
        await new Promise((r) => { setTimeout(r, 200); });
      }
    }
    chrome = await Chrome.launch(options, dir);
    if (options.remote) new Live(chrome).onUse = () => { lastUse = Date.now(); };
    if (options.region) portal = new Portal(chrome, options);
    // "handle" lets nothing through to it that only La Meva Salut has.
    lms = (portal satisfies Driver | undefined as Lms | undefined) ?? new Lms(chrome, options);
    void chrome.exited.then(() => end());
    server = createServer(serve);
    await new Promise<void>((resolve, reject) => { server!.once("error", reject).listen(socketPath(options.base), resolve); });
    chmodSync(socketPath(options.base), 0o600);
  } catch (error) {
    reply({ ok: false, error: codeOf(error) });
    return end();
  }

  setInterval(() => {
    if (overLimit() || readOwner(dir!)?.pid !== process.pid) return void end();
    // On a Mac, Chrome goes on without a window, still logged in. Before Enter, nothing may be sent to it.
    if (state === "waiting for login" || running) return;
    chrome!.send("Target.getTargets").then(({ targetInfos }) => { if (!running && !targetInfos.some((t: { type: string }) => t.type === "page")) void end(); }, () => {});
  }, Math.min(5000, options.idleMs / 4));

  // Until the login is settled, this process lives only as long as the terminal command that started it.
  let settled = false;
  let candidate: Person | undefined;
  let polling: Promise<Person> | undefined;
  const attach = async () => {
    try {
      return (candidate = await exclusive(async (l) => {
        await l.findTab();
        state = "not confirmed";
        return l.person();
      }));
    } catch (error) {
      candidate = undefined;
      throw codeOf(error) === "session_expired" ? new SaniteError("login_unfinished") : error;
    }
  };
  const confirm = async (ai: boolean) => {
    person = candidate;
    state = "open";
    aiAllowed = ai;
    settled = true;
    await lms!.hideWindow();
  };
  /** Until LMS's own pages are there. What is wrong then can pass, such as a page that still loads: it is only told if it lasts. */
  const waitForLogin = async () => {
    // On a server a look stops whoever types. So where the tool found a login, it looks again only at another page.
    let login: number | undefined;
    for (let wrong: number | undefined; ; await new Promise((r) => { setTimeout(r, 1_000); })) {
      if (settled) return candidate!; // The patient said it meanwhile.
      const moves = chrome!.live?.moves;
      if (!(await lms!.signedIn())) { wrong = undefined; continue; }
      if (moves !== undefined && moves === login) continue;
      try {
        return await attach();
      } catch (error) {
        wrong ??= Date.now();
        if (portal && codeOf(error) === "login_unfinished") { wrong = undefined; login = moves; continue; } // Some portals have pages of their own before the login.
        if (codeOf(error) === "session_closed" || Date.now() - wrong > options.loadMs) throw error;
      }
    }
  };
  process.on("disconnect", () => { if (!settled && !leaving) void end(); });
  process.on("message", async (message: LoginMessage) => {
    if (message === "attach" || message === "wait for ai" || message === "ready for ai") {
      try {
        if (message === "attach") return reply({ ok: true, data: await attach() });
        const found = message === "ready for ai" ? await attach() : await (polling ??= waitForLogin().finally(() => { polling = undefined; }));
        if (!settled) await confirm(true);
        reply({ ok: true, data: found.representedBy === null });
      } catch (error) {
        reply({ ok: false, error: codeOf(error) });
        if (message === "wait for ai" && codeOf(error) === "session_closed") void end();
      }
    } else if ((message.startsWith("confirm") && candidate) || (message === "keep" && state === "not confirmed")) {
      if (message === "keep") settled = true;
      else await confirm(message === "confirm ai");
      reply({ ok: true });
    } else {
      reply({ ok: false, error: "login_unfinished" });
    }
  });
  if (!process.connected) return end();
  reply({ ok: true });
}
