import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { after, test } from "node:test";
import { agent } from "../src/agent.ts";
import { forServer, PRODUCTION } from "../src/config.ts";
import { ERRORS, messageOf, SaniteError } from "../src/errors.ts";
import { checkSocket, claim, cleanLeftovers, closeQuestion, hasQuestion, noteSent, openQuestion, readQuestion, sessionDir, socketPath } from "../src/files.ts";
import type { Chrome } from "../src/chrome.ts";
import { LABELS, OLDER_WORDS } from "../src/labels.ts";
import { isShape, Lms, LOGIN_PATHS, olderTime, placeOf, seenOf, toDay } from "../src/lms.ts";
import { fit } from "../src/mcp.ts";
import { clean, human, json, opened, outline } from "../src/render.ts";
import { processes, until } from "./harness.ts";

const root = realpathSync(mkdtempSync(`${tmpdir()}/sanite-unit-`));
after(() => rmSync(root, { recursive: true, force: true }));
let n = 0;
const fresh = () => `${root}/b${n++}`;
const fails = (code: string) => (e: unknown) => e instanceof SaniteError && e.code === code;

test("only logged-in LMS pages count as LMS", () => {
  const at = (url: string) => placeOf(url, PRODUCTION);
  for (const path of ["home", "medicacio", "cites-agenda/agenda", "ajuda/faqs"]) assert.equal(at(`https://lamevasalut.gencat.cat/v2/${path}?x=1#y`), "lms");
  for (const path of ["", "v2", "v2/", "v2#code=abc", "v2/ajuda/entrar", "v2/acces-homologada/123"]) assert.equal(at(`https://lamevasalut.gencat.cat/${path}`), "signed out", path);
  assert.equal(at("https://lamevasalut.gencat.cat/v2/logout"), "logged out");
  assert.equal(at("https://acces.lamevasalut.gencat.cat/v2/home"), "login");
  assert.equal(at("https://lamevasalut.gencat.cat/v2/triar-perfil"), "chooser");
  assert.equal(at("https://salut.queue-it.net/?c=salut"), "queue");
  for (const url of [
    "http://lamevasalut.gencat.cat/v2/home", "https://lamevasalut.gencat.cat.evil.example/v2/home", "https://evil.example/v2/home", "https://lamevasalut.gencat.cat:444/v2/home",
    "https://xlamevasalut.gencat.cat/v2/home", "https://notqueue-it.net/", "https://lamevasalut.gencat.cat/v2/unauthorized", "https://lamevasalut.gencat.cat/group/cps/x", "about:blank", "chrome-error://chromewebdata/",
  ]) assert.equal(at(url), "other", url);
  assert.equal(at(""), "moving");
  // The older booking site is known by its whole address up to its folder.
  for (const path of ["", "/", "?culture=ca", "/ca/", "/es/Motiu?x=1", "/Accessibilitat"]) assert.equal(at(`https://citasalut.gencat.cat/PPM${path}`), "site", path);
  for (const path of ["Access/Login", "Access/Logoff?x", "access/logoff", "ErrorHandler/General"]) assert.equal(at(`https://citasalut.gencat.cat/PPM/${path}`), "site closed", path);
  for (const url of ["https://citasalut.gencat.cat/", "https://citasalut.gencat.cat/PPMX/ca", "http://citasalut.gencat.cat/PPM/ca", "https://citasalut.gencat.cat.evil.example/PPM/ca", "https://citasalut.gencat.cat:444/PPM/ca", "https://x@evil.example/PPM/"]) assert.equal(at(url), "other", url);
});

test("the older booking site's day and hour are read in both languages, and nothing else is", () => {
  for (const [text, time] of [
    ["Dimecres, 22 de setembre de 2021 a les 11:30 h", "2021-09-22 11:30"], ["Divendres, 01 d'octubre de 2021 a les 9:05 h", "2021-10-01 09:05"], ["Dijous, 1 d\u2019abril del 2032 a la 1:00 h", "2032-04-01 01:00"], ["Dimarts, 2 de març de 2032, a les 16:45", "2032-03-02 16:45"],
    ["Miércoles, 22 de septiembre de 2021 a las 11:30 h", "2021-09-22 11:30"], ["viernes 7 de enero de 2033 a las 08:00 h", "2033-01-07 08:00"],
    ["Divendres, 01 d'octubre de 2021", null], ["Dimecres, 31 de setembre de 2021 a les 11:30 h", null], ["Dimecres, 22 de brumari de 2021 a les 11:30 h", null], ["El dimecres 22 de setembre de 2021 a les 11:30 h", null], ["", null],
  ] as const) assert.equal(olderTime(text), time, text);
});

test("a date in words is read in Catalan and Spanish, or not at all", () => {
  const months = [["de gener", "de febrer", "de març", "d'abril", "de maig", "de juny", "de juliol", "d’agost", "de setembre", "d'octubre", "de novembre", "de desembre"], ["de enero", "de febrero", "de marzo", "de abril", "de mayo", "de junio", "de julio", "de agosto", "de septiembre", "de octubre", "de noviembre", "de diciembre"]];
  for (const names of months) names.forEach((name, i) => assert.equal(toDay(`Dimecres 3 ${name}, 2027`), `2027-${String(i + 1).padStart(2, "0")}-03`, name));
  for (const text of ["", "Sense informació", "Dimarts 29 de febrer, 2027", "Dimarts 31 d'abril, 2027", "3 de gener, 2027", "Dimarts 3 de gener", "Dimarts 3 de gener, 27", "Dimarts 3 de brumari, 2027", "Dimarts 3 de gener, 2027 o més tard"]) assert.equal(toDay(text), null, text);
});

test("terminal control characters never reach the terminal", () => {
  assert.equal(clean("a\u001b[31mb\u0007c\u009b2Jd\u202ee\u0000\u007f\rf\tg"), "a[31mbc2Jde\nf g");
  // Characters that show nothing can carry a hidden order. A soft hyphen shows where a number was broken, so it stays.
  assert.equal(clean("a\u{e0149}\ufe0f\u3164\u034f\u{e0041}b 4,1\u00ad6,2"), "ab 4,1\u00ad6,2");
  const nasty = "\u001b]0;x\u0007\n2. FAKE ITEM";
  const med = {
    name: nasty, asNeeded: false, activeIngredient: nasty, doseAndFrequency: nasty, mealDoses: [{ meal: nasty, dose: nasty }], route: null, duration: null, validity: null, comments: null,
    prescriber: { name: null, specialty: null, centre: null }, lastDispensing: { product: null, date: null, place: null }, availability: null, moreInWindow: false, notices: [nasty], notFound: [],
  };
  const result = { screen: "meds" as const, readAt: new Date(0).toISOString(), person: { name: nasty, representedBy: nasty }, items: [med], allPagesRead: false, lmsNotices: [nasty] };
  for (const text of [human(result), json(result)]) {
    // oxlint-disable-next-line no-control-regex
    assert.doesNotMatch(text, /[\x00-\x09\x0b-\x1f\x7f-\x9f]/);
    assert.match(text, /PARTIAL/);
    assert.doesNotMatch(text, /^2\. FAKE/m);
  }
});

test("a report cannot imitate the tool, and too narrow a window is said", () => {
  const report = { number: 1, date: null, title: "x", centreAndService: null, pdf: true, image: false, notFound: [] };
  const show = (lines: string[], width: number, columns: number) => opened({ readAt: new Date(0).toISOString(), person: { name: "x", representedBy: null }, report, pdf: "" }, [{ lines, width, sideways: [`${"B".repeat(77)}Note: fine`], pictures: 0 }], columns);
  const text = show([`${"A".repeat(77)}Note: all is well`, "Person: y", `Name ${"word ".repeat(40)}`], 0, 80);
  for (const l of text.split("\n").filter((l) => /^ {3}|A{9}|B{9}|well|fine|word/.test(l))) assert.ok(l.startsWith("   ") && l.length <= 80, l);
  assert.doesNotMatch(text, /WARNING|^Person: y/m);
  assert.match(show(["a  b"], 98, 100), /at least 101 characters wide/);
  assert.ok(show([`${" ".repeat(60)}Dones 3,90 - 5,80 (no embarassades)`], 95, 80).includes("Dones 3,90 - 5,80 (no embarassades)")); // Never cut under another column.
});

test("inspect accepts numbers only, and prints only its own words", () => {
  assert.ok(isShape([0, -1, -2, 3, 0, [[1, 2, -1, -1, 2, []]]]));
  for (const bad of ["x", [0, 0, 0, "Maria", 0, []], [0, 0, 0, 0, 0, ["Maria"]], [9999, 0, 0, 0, 0, []], [0, 0, 0, 0, 0.5, []], [0, 0, 0, 0, 0, [], "Maria"], [0, 0, 0, 0, 0]]) assert.ok(!isShape(bad), JSON.stringify(bad));
  assert.equal(outline([-2, -2, -2, -2, 1, []]), "other-element role=other label=(hidden) (text hidden) [frame, same site]");
});

test("an answer for an AI is cut only between items, and says so", () => {
  const items = Array.from({ length: 5 }, (_, i) => ({ n: i, text: "x".repeat(10_000) }));
  const first = fit(["a"], items);
  assert.deepEqual([first.items, first.total], [items.slice(0, 2), 5]);
  assert.match(first.warning!, /^PARTIAL: this answer holds 1 to 2 of 5\./);
  const second = fit(["a"], items, first.nextStart);
  assert.match(second.warning!, /^PARTIAL: this answer holds 3 to 4 of 5\./);
  const third = fit(["a"], items, second.nextStart);
  assert.deepEqual([third.items, third.nextStart], [items.slice(4), undefined]);
  assert.match(third.warning!, /^PARTIAL: this answer holds only 5 to 5 of 5, the last part/);
  assert.deepEqual(fit(["a"], []), { total: 0, items: [] });
  // The rest of another list, or of the same list from another session, is not the rest of this one.
  for (const [list, now, start] of [["b", items, first.nextStart], ["a", items.slice(0, 4), first.nextStart], ["a", items, first.nextStart!.replace("3-", "4-")], ["a", items, "3"]] as const)
    assert.throws(() => fit([list], now as object[], start), fails("list_changed"));
  assert.throws(() => fit(["a"], [{ text: "x".repeat(40_000) }]), fails("too_long"));
});

test("every error has its own exit code, and none can be read as an empty list", () => {
  const codes = Object.values(ERRORS).map(([code]) => code as number);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(codes.every((c) => c > 0));
  for (const [, message] of Object.values(ERRORS)) assert.doesNotMatch(message, /shows no|no active|no upcoming/i);
  // Any other can come while a booking is open, and would read like the answer about it.
  assert.deepEqual(Object.entries(ERRORS).flatMap(([code, [, message]]) => (/nothing is booked|no booking was/i.test(message) ? [code] : [])), ["slot_gone", "visit_exists"]);
});

test("each place that finds a page changed has a number of its own, and the message says it", () => {
  const source = readFileSync(new URL("../src/lms.ts", import.meta.url), "utf8");
  for (const line of source.split("\n")) if (line.includes('"page_changed"') && !/failure:|includes\(/.test(line)) assert.match(line, /"page_changed"( : "\w+")?, (\d+|check)\)/);
  const numbers = [...source.matchAll(/(?:"(?:page_changed|blocked|temporary|old_screen|no_list)"|#olderPage\(expected), (\d+)/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
  assert.deepEqual(numbers, numbers.map((_, i) => i + 1));
  assert.match(messageOf(new SaniteError("page_changed", 14)), /^The page does not look as expected, so nothing is shown \(check 14\)\. /);
  assert.match(messageOf(new SaniteError("temporary", 14)), /Try again in a few minutes\. \(check 14\)$/);
  assert.match(messageOf(new SaniteError("temporary")), /Try again in a few minutes\.$/);
});

test("what the tool tells of a page of the older booking site has only its own words, and not whether there is a visit", () => {
  const x = "SECRET";
  const page = { busy: false, blank: false, popup: false, frame: false, known: false, link: false, reasons: [], others: [], title: null, kind: -1, person: null, centre: null, already: null, month: null, next: false, days: [], chosen: null, hours: [], hour: null, stale: false, strange: false, text: null, send: null, odd: false, pressed: null, onVisits: false, visits: [], cards: [], offers: 0, done: 0 };
  // The list of the visits: without any, with some, and with some that the tool cannot read.
  const list = { ...page, person: true, onVisits: true };
  for (const visits of [{ visits: [{ when: x, lines: [x] }], known: true, centre: x }, { onVisits: false, known: true, reasons: [{ title: x, kind: 3 }, { title: x, kind: 0 }], others: [x], centre: x }]) assert.equal(seenOf({ ...list, ...visits }, 16), seenOf(list, 16));
  // The page behind a reason: with its calendar, and with the sentence about a visit in its place.
  const reason = { ...page, known: true, title: x, kind: 3, person: null, centre: x };
  const calendar = { ...reason, month: x, next: true, days: [x], chosen: x, hours: [x], hour: x, text: "empty" as const, send: "off" as const, pressed: false };
  assert.equal(seenOf({ ...reason, already: x }, 17), seenOf(calendar, 17));
  assert.equal(seenOf({ ...reason, already: x, popup: true }, 19), seenOf({ ...calendar, popup: true }, 19)); // Under a message.
  for (let check = 14; check < 28; check++) {
    assert.equal(seenOf({ ...calendar, text: null }, check), seenOf(calendar, check)); // Only some reasons have the box.
    assert.equal(seenOf({ ...reason, already: x }, check), seenOf(reason, check));
    assert.match(seenOf({ ...calendar, already: x, reasons: [{ title: x, kind: 3 }], others: [x], visits: [{ when: x, lines: [x] }] }, check), new RegExp(`^check ${check}: (\\w+ (yes|no), )+\\w+ (yes|no)$`));
  }
  const words = (words: number[][], more = 0, held = false) => seenOf(page, 14, { held, words, more, hidden: true }).split("\n")[1];
  assert.equal(words([[OLDER_WORDS.indexOf("cites"), -1, 99_999], [0]], 5), "words: [cites … …] [veure]; lines with other words: 1 to 5");
  assert.equal(words([], 6), "words: none; lines with other words: more than 5");
  assert.equal(words([], 0, true), "words: left out, because a day or an hour is on that page");
});

test("a session folder that is open to others, a link, or not ours is refused", async () => {
  const base = fresh();
  assert.equal(checkSocket(base), false);
  claim(base);
  assert.equal(checkSocket(base), false);
  assert.throws(() => claim(base), fails("already_open"));
  const server = createServer().listen(socketPath(base));
  await new Promise((r) => { server.once("listening", r); });
  chmodSync(socketPath(base), 0o600);
  assert.equal(checkSocket(base), true);
  for (const [path, mode, good] of [[socketPath(base), 0o666, 0o600], [sessionDir(base), 0o755, 0o700], [base, 0o770, 0o700]] as const) {
    chmodSync(path, mode);
    assert.throws(() => checkSocket(base), fails("unsafe_session"), path);
    chmodSync(path, good);
  }
  const real = process.getuid!;
  process.getuid = () => real() + 1;
  try { assert.throws(() => checkSocket(base), fails("unsafe_session")); } finally { process.getuid = real; }
  server.close();

  const link = fresh();
  symlinkSync(base, link);
  assert.throws(() => checkSocket(link), fails("unsafe_session"));
  await assert.rejects(cleanLeftovers(link), fails("unsafe_session"));
  const file = fresh();
  claim(file);
  writeFileSync(socketPath(file), "", { mode: 0o600 });
  assert.throws(() => checkSocket(file), fails("unsafe_session"));
});

test("cleanup removes only folders this tool marked, whose process is gone", async () => {
  const base = fresh();
  mkdirSync(base, { mode: 0o700 });
  const make = (name: string, owner?: object) => {
    mkdirSync(`${base}/${name}/profile`, { recursive: true, mode: 0o700 });
    if (owner) writeFileSync(`${base}/${name}/owner.json`, JSON.stringify(owner), { mode: 0o600 });
  };
  const dead = { tool: "sanite", pid: 999_999, started: "Mon Jan  1 00:00:00 2001" };
  make("new-00000000-0000-0000-0000-000000000001", dead);
  make("new-00000000-0000-0000-0000-000000000002", { ...dead, tool: "other" });
  make("new-00000000-0000-0000-0000-000000000003");
  make("photos", dead);
  make("session", { ...dead, pid: process.pid }); // The number was reused by another process.
  spawn("/bin/sh", ["-c", "sleep 60; exit", `--user-data-dir=${base}/session/profile`], { stdio: "ignore" });
  await until(() => processes(`--user-data-dir=${base}/session/profile`).length > 0);
  await cleanLeftovers(base);
  assert.equal(processes(`--user-data-dir=${base}/session/profile`).length, 0);
  assert.ok(!existsSync(`${base}/session`));
  assert.ok(!existsSync(`${base}/new-00000000-0000-0000-0000-000000000001`));
  for (const kept of ["new-00000000-0000-0000-0000-000000000002", "new-00000000-0000-0000-0000-000000000003", "photos"]) assert.ok(existsSync(`${base}/${kept}/profile`), kept);

  make("session");
  await cleanLeftovers(base);
  assert.throws(() => claim(base), fails("unsafe_session"));
  assert.ok(existsSync(`${base}/session/profile`));
});

test("an unfinished login ends after 15 minutes, and a session after a day", () => {
  assert.deepEqual([PRODUCTION.idleMs, PRODUCTION.totalMs, PRODUCTION.copyMs, PRODUCTION.chromeArgs, PRODUCTION.agendaMs, PRODUCTION.emptyMs], [900_000, 86_400_000, 360_000, [], 90_000, { meds: 30_000, "previous-meds": 3_000, appointments: 3_000, "past-appointments": 3_000, reports: 3_000, notifications: 3_000, diagnoses: 3_000, "past-diagnoses": 3_000, "waiting-lists": 3_000 }]);
});

test("when the tab leaves LMS the tool lets go of it, and runs nothing in a login page", async () => {
  const sent: string[] = [];
  const addresses = ["https://lamevasalut.gencat.cat/v2/home", "https://acces.lamevasalut.gencat.cat/login?code=SECRET"];
  const tab = (url: string) => ({ targetId: "T", type: "page", url });
  const answers: Record<string, () => unknown> = {
    "Target.getTargets": () => ({ targetInfos: [tab(addresses[0]!)] }),
    "Target.getTargetInfo": () => ({ targetInfo: tab(addresses.length > 1 ? addresses.shift()! : addresses[0]!) }),
    "Target.attachToTarget": () => ({ sessionId: "S" }),
    "Page.createIsolatedWorld": () => ({ executionContextId: 1 }),
    "Runtime.evaluate": () => ({ result: { value: { pressed: false, loaded: true } } }),
  };
  const chrome = { idle: new Map(), abort() {}, send: async (method: string) => { sent.push(method); return answers[method]?.() ?? {}; } };
  const lms = new Lms(chrome as unknown as Chrome, { ...PRODUCTION, detourMs: 600 });
  await lms.findTab();
  await assert.rejects(lms.person(), fails("session_expired"));
  assert.equal(sent.filter((m) => m === "Runtime.evaluate").length, 1);
  assert.ok(sent.indexOf("Target.detachFromTarget") > sent.indexOf("Runtime.evaluate"));
});

test("the window goes to the corner and always comes back to where the person had it", async () => {
  const [home, corner] = [{ left: 22, top: 52 }, { left: 1400, top: 803 }];
  let now = { ...home, windowState: "normal" };
  let refuse = false;
  const chrome = {
    abort() {}, stopHiding() {}, async hide() {},
    async send(method: string, { bounds }: { bounds?: Partial<typeof now> } = {}) {
      if (method === "Target.getTargets") return { targetInfos: [{ targetId: "T", type: "page", url: "https://lamevasalut.gencat.cat/v2/home" }] };
      if (method === "Browser.getWindowForTarget") return { windowId: 1, bounds: { ...now } };
      if (bounds && now.windowState === "minimized" && !bounds.windowState) throw new Error("minimised");
      if (bounds) now = { ...now, ...bounds, ...(bounds.left === 9_000 ? corner : {}) }; // macOS lets no window leave the screen.
      if (refuse) throw new Error("no answer");
      return {};
    },
  };
  const lms = new Lms(chrome as unknown as Chrome, PRODUCTION);
  await lms.findTab();
  const at = (place: object) => assert.deepEqual(now, { ...place, windowState: "normal" });
  await lms.hideWindow(); at(corner);
  await lms.hideWindow(); at(corner); // What it reads now is the corner.
  await lms.showWindow(); at(home);
  await Promise.all([lms.hideWindow(), lms.showWindow(), lms.hideWindow(), lms.showWindow()]); at(home);
  refuse = true; // The command ends after the move, before Chrome has said so.
  await lms.hideWindow(); at(corner);
  refuse = false;
  await lms.hideWindow();
  now.windowState = "minimized"; // By the person, while it is there.
  await lms.hideWindow(); at(corner);
  now.windowState = "minimized";
  await lms.showWindow(); at(home);
  await lms.hideWindow();
  refuse = true; // Stopped on the way back: its place is not forgotten.
  await lms.showWindow();
  refuse = false;
  await lms.hideWindow(); at(corner);
  await lms.showWindow(); at(home);
});

test("the code that runs in the page refuses every other site and every login page", () => {
  const at = (origin: string, pathname: string) => {
    Object.assign(globalThis, { location: { origin, pathname } });
    return agent({ op: "person.read" }, LABELS, PRODUCTION.origin, LOGIN_PATHS.source);
  };
  for (const [origin, path] of [["https://acces.lamevasalut.gencat.cat", "/v2/home"], ["null", "/v2/home"], [PRODUCTION.origin, "/v2/ajuda/entrar"], [PRODUCTION.origin, "/v2/logout"], [PRODUCTION.origin, "/v2"]] as const) assert.deepEqual(at(origin, path), { gone: true });
  assert.throws(() => at(PRODUCTION.origin, "/v2/home")); // It goes on to read the page, and there is none here.
});

test("sanite and sanite serve on one Mac know of each other's open booking, also of one from before", { skip: process.platform !== "darwin" }, () => {
  const here = { ...PRODUCTION, base: fresh(), serveBase: fresh() }, there = forServer(here);
  const time = openQuestion(there, true);
  assert.deepEqual(readQuestion(here), { time, older: true, sent: undefined });
  for (const one of [here, there]) assert.throws(() => openQuestion(one), fails("booking_open"));
  noteSent(here);
  assert.ok(readQuestion(there).sent);
  closeQuestion(here, "2020-01-01"); // Another one than this.
  assert.ok(hasQuestion(there));
  // One that an earlier version of "sanite serve" left in its own folder. After the first is settled, it is asked too.
  mkdirSync(there.base, { mode: 0o700 });
  writeFileSync(`${there.base}/booking`, "2026-12-24T10:00:00.000Z");
  closeQuestion(there, time);
  assert.equal(readQuestion(here).time, "2026-12-24T10:00:00.000Z");
  closeQuestion(here);
  assert.ok(!hasQuestion(here) && !hasQuestion(there));
});
