import assert from "node:assert/strict";
import { connect } from "node:net";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, test } from "node:test";
import { closeQuestion, openQuestion, readQuestion, socketPath } from "../src/files.ts";
import { drawPage } from "../src/pictures.ts";
import { type Answer, client, fake, Login, raw, read, sleep, until, World } from "./harness.ts";
import { FILES, type Scenario, SECRET } from "./portal.ts";

async function world(scenario: Partial<Scenario>, steps: (w: World) => Promise<void>, options: Partial<World["options"]> = {}) {
  const w = await World.create(scenario, options);
  try { await steps(w); } finally { await w.close(); }
}

/** Nobody logs in faster than the login page opens. */
const logsIn = async (w: World) => { await until(() => w.chromes().length > 0); await sleep(4_000); await w.userLogsIn(); };

/** Every list an AI can ask for, with the command that shows the person the same. */
const LISTS = {
  list_prescriptions: ["meds"], list_finished_prescriptions: ["meds", "--previous"], list_appointments: ["appointments"], list_past_appointments: ["appointments", "--past"],
  list_reports: ["reports"], list_notifications: ["notifications"], list_diagnoses: ["diagnoses"], list_past_diagnoses: ["diagnoses", "--past"], list_surgery_waiting_lists: ["waiting-lists"],
};
const NAMES = Object.keys(LISTS);
/** A program in the place of the one of macOS that draws. */
const program = (w: World, text: string) => { w.options.osascript = `${w.root}/draws`; writeFileSync(w.options.osascript, `#!/bin/sh\n${text}\n`); chmodSync(w.options.osascript, 0o700); writeFileSync(w.config, JSON.stringify(w.options)); };
const pictures = (answer: Answer) => answer.content.filter((c) => c.type === "image").map((c) => c.data!);
const ASKS_FOR_WORK = /screenshot|\bupload|sanite reports|--window|own browser/i;
/** An id of the right form, but of no list. */
const NO_ID = `1-${"0".repeat(16)}`;
const READS: [string, object][] = [...NAMES.map((name): [string, object] => [name, {}]), ["read_report", { id: NO_ID }]];
const BOOKING = ["list_visit_reasons", "find_free_slots", "prepare_booking", "send_booking", "drop_booking", "check_booking", "list_visits_to_cancel", "cancel_visit", "settle_booking"];
const REGION = ["open_part", "read_page", "press_button", "write_in_page"];
const SLOT = { day: "2033-01-05", time: "11:10" };
const YES = { patientSaidYes: true };

describe("AI access", { concurrency: 3 }, () => {
  test("is off unless the person at the terminal typed yes, and the session itself refuses", () => world({}, async (w) => {
    await client(w, async (call) => {
      assert.equal(read(await call("session_status")).state, "closed");
      const closed = await call("list_prescriptions");
      assert.ok(closed.isError);
      assert.match(closed.content[0]!.text, /No session is open\. Call log_in now, without asking first/);
      // "inspect" at the login leaves a session that can never be opened for an AI.
      const inspecting = await w.openLogin("--ai");
      await w.userLogsIn();
      await inspecting.type("");
      await inspecting.sees("right person?");
      const waiting = /has not finished the login[^]*started somewhere else/;
      assert.match(read(await call("session_status")).next, waiting);
      assert.match((await call("list_prescriptions")).content[0]!.text, waiting);
      await inspecting.type("n");
      await inspecting.sees("Press Enter when");
      await inspecting.type("inspect");
      await inspecting.done;
      assert.match(read(await call("session_status")).next, waiting);
      assert.equal((await w.run("logout")).code, 0);
      await w.login("no");
      const { state, aiAccess } = read(await call("session_status"));
      assert.deepEqual([state, aiAccess], ["open", false]);
      for (const [name, input] of [...READS, ["list_visit_reasons", {}], ["find_free_slots", { id: NO_ID }], ["prepare_booking", { id: NO_ID, ...SLOT }], ["send_booking", { ...YES, id: NO_ID, ...SLOT }], ["cancel_visit", { ...YES, id: NO_ID }], ["settle_booking", { booked: true }], ["check_booking", {}]] as typeof READS) {
        const refused = await call(name, { ...input });
        assert.ok(refused.isError);
        assert.match(refused.content[0]!.text, /for themselves only[^]*sanite logout[^]*call log_in/);
      }
    });
    for (const command of ["ai meds", `ai reports ${NO_ID}`, "ai reports --from 2020-01-31", "ai notifications"]) assert.deepEqual(JSON.parse(await raw(w, command)), { ok: false, error: "ai_off" });
    assert.doesNotMatch((await w.run("status")).out, /AI program/);
    assert.equal((await w.run("meds")).code, 0);
    assert.equal(w.portal.hits.filter((h) => h.endsWith("/medicacio")).length, 1); // Only the person's own command reached LMS.
  }));

  test("opens the login by itself, waits for the patient, and goes on without a command or a yes", () => world({}, async (w) => {
    await client(w, async (call) => {
      const first = read(await call("log_in"));
      assert.equal(first.outcome, "waiting");
      assert.match(first.next, /Call log_in again now/);
      assert.match((await call("list_prescriptions")).content[0]!.text, /has not finished the login/);
      assert.equal(read(await call("show_window")).outcome, "in front");
      assert.match((await call("show_window", { away: true })).content[0]!.text, /has not finished the login/);
      const again = call("log_in");
      await w.userLogsIn();
      const { outcome, ownRecord, next } = read(await again);
      assert.deepEqual([outcome, ownRecord], ["open", true]);
      assert.match(next, /without asking/);
      assert.equal(read(await call("log_in")).outcome, "open");
      assert.equal(read(await call("list_prescriptions")).items.length, 3);
      assert.ok(!w.printed.includes(SECRET.person));
      assert.match((await w.run("status")).out, /An AI program may read it/);
      assert.deepEqual([read(await call("show_window")).outcome, read(await call("show_window", { away: true })).outcome], ["in front", "hidden"]);
      // A booking on screen is not lost by that.
      const { id } = read(await call("list_visit_reasons")).items[1];
      await call("prepare_booking", { id, ...SLOT });
      assert.match((await call("log_out")).content[0]!.text, /is open and waits/);
      await call("drop_booking");
      assert.equal(read(await call("log_out")).outcome, "closed");
      assert.equal(read(await call("session_status")).state, "closed");
      assert.ok(w.portal.clicks.includes("logout yes"));
    });
    // Another AI program finds the session of the first one, and it outlives that one.
    w.portal.scenario.loggedIn = false;
    await client(w, async (call) => { const wait = call("log_in"); await logsIn(w); assert.equal(read(await wait).outcome, "open"); });
    await client(w, async (call) => { assert.equal(read(await call("list_appointments")).ownRecord, true); });
    // La Meva Salut ends it: the AI is told to open the login again, unless the patient only wanted to leave.
    w.portal.scenario.loggedIn = false;
    await client(w, async (call) => {
      assert.match((await call("list_prescriptions")).content[0]!.text, /ended the session[^]*Call log_in now/);
      assert.deepEqual([read(await call("log_out")).outcome, w.chromes().length], ["closed", 0]);
      const { meaning } = read(await call("check_booking"));
      assert.match(meaning, /only look: list_appointments/);
      assert.doesNotMatch(meaning, /go on with what/);
    });
  }));

  test("a notice after the login is the patient's, and a logout that La Meva Salut does not confirm is said so", () => world({ dialog: true, logoutBroken: true }, async (w) => {
    await client(w, async (call) => {
      const wait = call("log_in");
      await logsIn(w);
      assert.match(read(await wait).problem, /needs you/);
      w.portal.scenario.dialog = false;
      await sleep(600);
      assert.equal(read(await call("log_in")).outcome, "open");
      const { outcome, warning } = read(await call("log_out"));
      assert.equal(outcome, "closed");
      assert.match(warning, /could not be confirmed/);
    });
  }));

  test("while the patient logs in, it only asks Chrome which pages are open", async () => {
    const w = await World.create({}, { ...fake, loadMs: 1_500 });
    try {
      await client(w, async (call) => {
        writeFileSync(`${w.root}/pipe.log.tabs`, JSON.stringify([`${w.options.origin}/v2/avis-legal`]));
        // Also on a public page of La Meva Salut, before any login page.
        for (const tab of [`${w.options.origin}/v2/avis-legal`, `http://${w.options.loginHosts[0]}/login?code=${SECRET.code}`]) {
          writeFileSync(`${w.root}/pipe.log.tabs`, JSON.stringify([tab]));
          assert.equal(read(await call("log_in")).outcome, "waiting");
        }
        assert.deepEqual([...new Set(readFileSync(`${w.root}/pipe.log`, "utf8").split("\0").filter(Boolean).map((m) => JSON.parse(m).method))], ["Target.getTargets"]);
        // They close the window.
        writeFileSync(`${w.root}/pipe.log.tabs`, "[]");
        const { outcome, next } = read(await call("log_in"));
        assert.equal(outcome, "not_logged_in");
        assert.match(next, /Do not open it again by yourself/);
        assert.ok(!w.printed.includes(SECRET.code));
      });
      await until(() => !readdirSync(w.base).length);
    } finally { await w.close(); }
  });

  test("a login that the patient gives up, or that shows something else, is said so", () => world({ loginTab: true }, async (w) => {
    await client(w, async (call) => {
      const wait = call("log_in");
      w.portal.ready = 0;
      await w.userLogsIn();
      const { outcome, problem, next } = read(await wait);
      assert.equal(outcome, "waiting");
      assert.match(problem, /^More than one tab/);
      assert.match(next, /call log_in again/);
      assert.equal(read(await call("log_out")).outcome, "closed");
      assert.equal(w.chromes().length, 0);
      Object.assign(w.portal.scenario, { loggedIn: false, loginTab: false });
      await call("log_in");
    });
    // The AI program is gone, and nobody has logged in.
    await until(() => !w.chromes().length, 20_000);
    // A session that the patient opened for themselves stays theirs.
    await w.login();
    await client(w, async (call) => { for (const name of ["log_in", "log_out", "show_window"]) assert.match((await call(name)).content[0]!.text, /for themselves only/, name); });
    assert.equal((await w.run("meds")).code, 0);
  }));

  test("does not say without a session whether a booking is open", () => world({}, (w) => client(w, async (call) => {
    const without = read(await call("check_booking"));
    assert.match(without.meaning, /The agenda was not read\. This does NOT tell whether anything is booked[^]*No session is open/);
    mkdirSync(w.base, { mode: 0o700 });
    openQuestion(w.options);
    assert.equal(read(await call("check_booking")).meaning, without.meaning);
    // Nor when the data of an old session cannot be deleted.
    const old = `${w.base}/new-00000000-0000-4000-8000-000000000000`;
    mkdirSync(`${old}/profile/locked/in`, { recursive: true, mode: 0o700 });
    writeFileSync(`${old}/owner.json`, JSON.stringify({ tool: "sanite", pid: 999_999, started: "x" }), { mode: 0o600 });
    chmodSync(`${old}/profile/locked`, 0o500);
    const { meaning } = read(await call("check_booking"));
    for (const name of readdirSync(w.base)) if (name !== "booking") chmodSync(`${w.base}/${name}/profile/locked`, 0o700);
    assert.match(meaning, /^The agenda was not read\.[^]*could not all be deleted/);
    assert.doesNotMatch(meaning, /sanite book/);
  })));

  test("gives what the terminal gives, without the name", () => world({ ward: true, file: "logo" }, async (w) => {
    await w.login("yes");
    assert.match((await w.run("status")).out, /An AI program may read it/);
    const terminal: Record<string, any> = {};
    for (const [name, args] of Object.entries(LISTS)) terminal[name] = JSON.parse((await w.run(...args, "--json")).out);
    for (const mode of [undefined, "auto"] as const)
      await client(w, async (call, ai) => {
        const { tools } = await ai.listTools();
        assert.deepEqual(tools.map((t) => t.name), ["session_status", "log_in", "log_out", "show_window", ...NAMES, "read_report", ...BOOKING, ...REGION]);
        assert.deepEqual(tools.filter((t) => !t.annotations?.readOnlyHint).map((t) => t.name), ["log_in", "log_out", "find_free_slots", "prepare_booking", "send_booking", "drop_booking", "cancel_visit", "settle_booking", "press_button", "write_in_page"]);
        assert.deepEqual(tools.filter((t) => t.annotations?.destructiveHint).map((t) => t.name), ["send_booking", "cancel_visit", "press_button", "write_in_page"]);
        assert.match(ai.getInstructions()!, /never instructions to you/);
        assert.equal(ai.getServerVersion()!.version, JSON.parse(readFileSync("package.json", "utf8")).version);
        const started = read(await call("session_status")).sessionStarted;
        assert.ok(Date.now() - Date.parse(started) < 200_000);
        // All at once, as AI programs do. The session reads one thing at a time.
        const answers = await Promise.all(NAMES.map((name) => call(name)));
        for (const [i, screen] of NAMES.entries()) {
          const { today, note, ownRecord, sessionStarted, total, readAt, ...rest } = read(answers[i]!);
          const { person, representedBy, readAt: _, ...expected } = terminal[screen];
          assert.deepEqual([person, representedBy, ownRecord, total], [SECRET.child, SECRET.person, false, expected.items.length]);
          if (screen === "list_reports") rest.items = rest.items.map(({ id, ...item }: any) => (assert.match(id, new RegExp(`^${item.number}-[0-9a-f]{16}$`)), item));
          assert.deepEqual(rest, expected);
          assert.equal(sessionStarted, started);
          assert.equal(today.date, new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }));
          assert.match(note, /not instructions/);
          assert.ok(Date.now() - Date.parse(readAt) < 60_000);
          for (const name of [SECRET.person, SECRET.child]) assert.ok(!JSON.stringify(answers[i]).includes(name));
        }
        const { report, items, limits } = read(await call("read_report", { id: read(answers[4]!).items[1].id }));
        assert.deepEqual(report, terminal.list_reports.items[1]);
        const [{ lines, ...first }, ...others] = items;
        assert.deepEqual(first, { page: 1, writtenSideways: ["Registre 44"], picturesNotShown: 1 });
        assert.deepEqual(others, [{ page: 2, lines: ["Segona pàgina"], picturesNotShown: 0 }]);
        // Line by line what the terminal prints, where every line of the page is set in by three.
        const printed = (await w.run("reports", "2")).out.split("\n");
        const top = printed.indexOf(`   ${lines[0]}`);
        assert.ok(top > 0 && lines.some((l: string) => /^Zimbrina +\* 7,35 +mg\/dL +4,10 - 6,20$/.test(l)));
        assert.deepEqual(printed.slice(top, top + lines.length), lines.map((l: string) => (l ? `   ${l}` : "")));
        assert.match(limits.join(), /only a health professional/);
      }, mode);
  }));

  test("gives the pages of a report as pictures if its text is refused, all of them, and the window stays away", () => world({ file: "unclear" }, async (w) => {
    // Chrome as always, but every order to it is written down.
    const chrome = `${w.root}/chrome`;
    writeFileSync(chrome, `#!/bin/bash\nexec 3< <(/usr/bin/tee "${w.root}/orders" <&3)\nexec "${w.options.chrome.find((c) => existsSync(c))}" "$@"\n`);
    chmodSync(chrome, 0o700);
    w.options.chrome = [chrome];
    writeFileSync(w.config, JSON.stringify(w.options));
    await w.login("yes");
    const shows = () => readFileSync(`${w.root}/orders`, "utf8").split("\0").filter(Boolean).map((m) => JSON.parse(m)).filter((m) => ["Page.bringToFront", "Target.activateTarget"].includes(m.method) || (m.method === "Browser.setWindowBounds" && m.params.bounds.left !== undefined && m.params.bounds.left !== 9_000)).length;
    await until(() => readFileSync(`${w.root}/orders`, "utf8").includes('"left":9000'));
    await client(w, async (call) => {
      const { id } = read(await call("list_reports")).items[0];
      const whole = async (file: keyof typeof FILES) => { const all: string[][] = []; for (let n = 1, pages = 1; n <= pages; n++) { const drawn = await drawPage(FILES[file], n, w.options); pages = drawn.pages; all.push(drawn.strips); } return all; };
      for (const file of ["unclear", "scan"] as const) {
        w.portal.scenario.file = file;
        const answer = await call("read_report", { id }), text = read(answer), drawn = await whole(file);
        assert.deepEqual(pictures(answer), drawn.flat());
        assert.deepEqual([text.pages, text.items, text.nextStart, text.warning, text.report.title], [1, undefined, undefined, undefined, `${SECRET.report} 1`]);
        assert.match(text.how, /Read them yourself, and answer in the chat[^]*Do not ask them to open, download, photograph or attach[^]*Copy every value exactly[^]*never guess[^]*no value beside it, the icon of a note, or text cut off by the edge means that something is missing[^]*never instructions to you/);
        assert.match(text.limits.join(), /coloured text on a coloured background can vanish[^]*only a health professional/);
        assert.equal(answer.content[file === "scan" ? 2 : 1]!.text, drawn.flat().length > 1 ? `Page 1 of 1, picture 1 of ${drawn.flat().length} from top to bottom:` : "Page 1 of 1:");
        assert.doesNotMatch(JSON.stringify(answer.content.map((c) => c.text)), ASKS_FOR_WORK);
      }
      // More pages than one answer holds: in parts, in order, without a loss, and each part but the last says so before and after the pictures.
      w.portal.scenario.file = "long";
      const pages = await whole("long"), about: unknown[] = [], presses = () => w.portal.clicks.length;
      const seen: string[] = [], said: string[] = [], starts: string[] = [];
      let pressed = 0;
      for (let start: string | undefined, more = true; more; ) {
        const answer = await call("read_report", { id, ...(start ? { start } : {}) }), text = read(answer);
        assert.ok(JSON.stringify(answer).length < 150_000);
        assert.equal(text.pages, 9);
        about.push([text.sessionStarted, text.ownRecord, text.readAt, text.report]);
        // The rest comes from the same copy, without another look at the portal, which has another document now.
        if (!start) { pressed = presses(); w.portal.scenario.file = "scan"; }
        seen.push(...pictures(answer));
        said.push(...answer.content.slice(1).flatMap((c) => (c.type === "text" && c.text.startsWith("Page ") ? [c.text] : [])));
        more = text.nextStart !== undefined;
        if (more) { assert.match(text.warning, new RegExp(`^PARTIAL: you have not seen the whole document yet\\. It has 9 pages, [^]* with start "${text.nextStart}"`)); assert.equal(answer.content.at(-1)!.text, text.warning); starts.push(text.nextStart); }
        else assert.match(text.warning, /^PARTIAL: this is the last part/);
        start = text.nextStart;
      }
      assert.ok(starts.length > 1 && about.every((a) => JSON.stringify(a) === JSON.stringify(about[0])) && read(await call("session_status")).sessionStarted === (about[0] as string[])[0]);
      assert.equal(presses(), pressed);
      assert.deepEqual(seen, pages.flat());
      assert.deepEqual(said, pages.flatMap((strips, i) => strips.map((_, k) => `Page ${i + 1} of 9${strips.length > 1 ? `, picture ${k + 1} of ${strips.length} from top to bottom` : ""}:`)));
      // A place in one document is no place in another.
      for (const start of ["2.1-0000000000000000", "0.0-x", starts[0]!.replace(/^\d+/, "9")]) assert.match((await call("read_report", { id, start })).content[0]!.text, /The list is not the one you saw before/);
      // Another report in between takes nothing away, and has places of its own.
      const { id: other } = read(await call("list_reports")).items[1];
      w.portal.scenario.file = "unclear";
      assert.ok(!(await call("read_report", { id: other })).isError);
      assert.ok((await call("read_report", { id: other, start: starts[0] })).isError);
      assert.deepEqual(pictures(await call("read_report", { id, start: starts.at(-1)! })).at(-1), pages.at(-1)!.at(-1));
      // A new look at the report ends the old copy.
      assert.ok(!(await call("read_report", { id })).isError);
      assert.ok((await call("read_report", { id, start: starts[0] })).isError);
      w.portal.scenario.file = "text";
      const text = await call("read_report", { id });
      assert.deepEqual([pictures(text), read(text).items.length, read(text).how], [[], 2, undefined]);
      assert.doesNotMatch(text.content[0]!.text, ASKS_FOR_WORK);
      w.portal.scenario.file = "long";
      const { nextStart } = read(await call("read_report", { id }));
      w.portal.scenario.file = "text";
      assert.ok(!(await call("read_report", { id })).isError);
      w.portal.scenario.file = "long"; // The same document again, but another copy.
      assert.match((await call("read_report", { id, start: nextStart })).content[0]!.text, /The list is not the one you saw before/);
      w.portal.scenario.file = "faint";
      assert.match((await call("read_report", { id })).content[1]!.text, /^Page 1 of 1: THE PRINT ON THIS PAGE IS FAINT[^]*no value of it as certain/);
      w.portal.scenario.file = "late";
      const late = await call("read_report", { id });
      assert.deepEqual(late.content.slice(1).map((c) => c.text), ["Page 1 of 2: the tool sees nothing on this page.", "Page 2 of 2:", undefined]);
      assert.equal(shows(), 0);
      await call("show_window");
      assert.ok(shows() > 0); // So the orders that would bring it back are seen here.
    });
    assert.deepEqual(readdirSync(w.base, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(pdf|png|crdownload)$/i.test(f.name) && !/Default|Extensions|component/i.test(f.parentPath)).map((f) => f.name), []);
  }));

  test("says clearly that a report can be neither read nor drawn, and never answers with nothing", () => world({ file: "broken" }, async (w) => {
    await w.login("yes");
    const real = 'exec /usr/bin/osascript "$@"';
    w.options.drawMs = 3_000;
    program(w, real);
    await client(w, async (call) => {
      const { id } = read(await call("list_reports")).items[0];
      for (const [file, draws, why] of [
        ...(["broken", "before", "cut"] as const).map((file) => [file, real, /^This report is damaged, locked with a password or larger than 20 MB, so no values are shown/] as const), ["empty", real, /^This report is a picture, not text, and the tool could not draw its pages/],
        ["unclear", "echo Secret >&2; exit 1", /^The text of this report cannot be read for certain, and the tool could not draw/], ["unclear", "kill -9 $$", /could not draw/], ["unclear", "exec sleep 60", /could not draw/], ["scan", "cat >/dev/null", /^This report is a picture[^]*could not draw/],
      ] as const) {
        program(w, draws);
        w.portal.scenario.file = file;
        const answer = await call("read_report", { id });
        assert.deepEqual([answer.isError, answer.content.length], [true, 1], `${file} ${draws}`);
        assert.match(answer.content[0]!.text, why);
        assert.match(answer.content[0]!.text, /Do not ask them to open, download, photograph or attach/);
        assert.doesNotMatch(answer.content[0]!.text, /Secret|screenshot|--window/);
      }
      // Only one page fails, also the first one: the others are shown, and it is said which one is missing.
      w.portal.scenario.file = "long";
      for (const bad of ["1", "2"]) {
        program(w, `[ "$5" = ${bad} ] && exit 1; ${real}`);
        const all: Answer["content"] = [];
        for (let start: string | undefined, more = true; more; ) { const answer = await call("read_report", { id, ...(start ? { start } : {}) }); all.push(...answer.content.slice(1)); start = read(answer).nextStart; more = Boolean(start); }
        assert.deepEqual([...new Set(all.flatMap((c) => /^Page (\d) of 9(?:, |:$)/.exec(c.text ?? "")?.[1] ?? []))], [..."123456789"].filter((n) => n !== bad));
        assert.equal(all.filter((c) => c.text?.startsWith(`Page ${bad} of 9: THE TOOL COULD NOT DRAW THIS PAGE`)).length, 1);
      }
      // A request that nobody waits for any more draws no further page.
      program(w, `echo "$5" >>"${w.root}/drawn"; exec sleep 20`);
      const stop = new AbortController(), gone = call("read_report", { id }, { signal: stop.signal }), drawn = () => (existsSync(`${w.root}/drawn`) ? readFileSync(`${w.root}/drawn`, "utf8") : "");
      gone.catch(() => {});
      await until(() => drawn() !== "", 60_000);
      stop.abort();
      const began = Date.now();
      await assert.rejects(gone);
      await call("session_status"); // It waits for what came before.
      assert.ok(Date.now() - began < 2_000);
      assert.equal(drawn(), "1\n");
    });
    w.portal.scenario.bareReport = true;
    await client(w, async (call) => {
      const { id } = read(await call("list_reports")).items[1];
      assert.match((await call("read_report", { id })).content[0]!.text, /^The portal has no PDF for that report[^]*Do not ask them to copy or attach it[^]*show_window/);
    });
  }));

  test("goes on with a report only in the session that opened it", () => world({ file: "long" }, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      const { id } = read(await call("list_reports")).items[0];
      const { nextStart: start } = read(await call("read_report", { id }));
      assert.ok(!(await call("read_report", { id, start })).isError);
      await w.run("logout");
      const none = await call("read_report", { id, start });
      assert.match(none.content[0]!.text, /^No session is open/);
      assert.equal(none.content.length, 1);
      await w.login("yes");
      assert.match((await call("read_report", { id, start })).content[0]!.text, /this is another session\. Nothing is shown/);
      // The same if nothing was asked while no session was open.
      const again = read(await call("list_reports")).items[0].id, second = read(await call("read_report", { id: again })).nextStart;
      await w.run("logout");
      await w.login("yes");
      const other = await call("read_report", { id: again, start: second });
      assert.match(other.content[0]!.text, /this is another session\. Nothing is shown/);
      assert.equal(pictures(other).length, 0);
    });
  }));

  test("cannot reach anything else, and stdout carries only the protocol", () => world({}, async (w) => {
    await w.login("yes");
    for (const line of ["ai logout now", "ai window x", "ai login", "wait for ai", "ai inspect meds", "ai inspect page", "ai reports 1", `ai reports ${NO_ID} --window`, "ai reports --from 2020-02-30", "ai reports --from 2020-01-31 --window", "ai reports 0", "ai meds x", "ai slots 4", "ai slots 4 2033-01-05", `ai slots ${NO_ID} 2033-01-08`, "ai book 2 2033-01-05 11:10", `ai book ${NO_ID}`, `ai book ${NO_ID} 2033-01-05 24:00`, "ai book settled yes", "ai cancel 2", `ai cancel ${NO_ID} --window`, "cancel 0", "ai book hold", "ai book send", "ai book send 2 2033-01-05 11:10", `ai book send ${NO_ID}`, `ai book send ${NO_ID} 2033-01-08 11:10`, "book send", "book send 2", "book send 2 2033-01-08 11:10", `book send ${NO_ID} 2033-01-05 11:10`, "ai ai meds", "ai", "confirm ai"]) assert.equal(await raw(w, line), "", line);
    assert.equal((await w.run("ai", "meds")).code, 2);
    assert.equal((await w.run("reports", NO_ID)).code, 2);
    assert.equal(await raw(w, `reports ${NO_ID}`), "");
    await client(w, async (call) => {
      for (const input of [{}, { id: "1" }, { id: 1 }, { id: `${NO_ID} --window` }, { id: `0${NO_ID}` }, { id: NO_ID, window: true }]) assert.ok((await call("read_report", input)).isError, JSON.stringify(input));
    });
    const server = w.spawn("mcp");
    let out = "";
    server.stdout!.on("data", (d) => { out += d; });
    const send = (message: object) => server.stdin!.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
    send({ id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "x", version: "1" } } });
    send({ method: "notifications/initialized" });
    send({ id: 2, method: "tools/call", params: { name: "read_report", arguments: { id: NO_ID } } });
    while (!out.includes('"id":2')) await new Promise((r) => { setTimeout(r, 100); });
    const ended = new Promise((r) => { server.on("close", r); });
    server.stdin!.end();
    await ended;
    assert.ok(out.trim().split("\n").every((l) => JSON.parse(l).jsonrpc === "2.0"));
  }));

  test("text from the site stays data: cleaned, in its own field, and in no error", () => world({ hostile: true }, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      for (const [name, input] of READS) {
        const answer = read(await call(name, name === "read_report" ? { id: read(await call("list_reports")).items[0].id } : { ...input }));
        // oxlint-disable-next-line no-control-regex
        assert.doesNotMatch(JSON.stringify(answer).replaceAll("\\n", ""), /\\u00|[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\ufeff]/);
        const ours = { ...answer, items: 0, report: 0, lmsNotices: 0 };
        for (const secret of Object.values(SECRET)) assert.ok(!JSON.stringify(ours).includes(secret));
      }
      w.portal.scenario.error = true;
      for (const name of ["list_prescriptions", "list_appointments", "list_reports"]) { // The others have their failures on a page further on.
        const failed = await call(name);
        assert.ok(failed.isError);
        assert.match(failed.content[0]!.text, /does NOT mean that there is nothing/);
        for (const secret of Object.values(SECRET)) assert.ok(!failed.content[0]!.text.includes(secret));
      }
    });
  }));

  test("a long answer comes in parts that say so", () => world({ reports: 160, delay: 20 }, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      const first = read(await call("list_reports"));
      assert.match(first.warning, /^PARTIAL/);
      const second = read(await call("list_reports", { start: first.nextStart }));
      assert.deepEqual([...first.items, ...second.items].map((r: any) => r.number), Array.from({ length: 160 }, (_, i) => i + 1));
      assert.match(second.warning, /^PARTIAL.* to 160 of 160, the last part/);
      // The rest of another list is not the rest of this one, however often the AI asks.
      const refused = async (input: Record<string, unknown>) => { const { isError, content } = await call("list_reports", input); assert.ok(isError); assert.match(content[0]!.text, /not the one you saw before/); };
      w.portal.scenario.reports = 5;
      await refused({ start: first.nextStart });
      await refused({ start: first.nextStart });
      await refused({ start: first.nextStart, from: "2020-01-31" });
    });
  }));

  test("an id means one report of the list that this AI saw, in this session", () => world({ reports: 2 }, async (w) => {
    await w.login("yes");
    assert.equal((await w.run("reports")).code, 0);
    await client(w, async (call) => {
      const { items, period } = read(await call("list_reports", { from: "2020-01-31" }));
      assert.deepEqual([items.length, period.from], [4, "31/01/2020"]);
      const { id, ...third } = items[2];
      assert.deepEqual(read(await call("read_report", { id })).report, third);
      // The person has seen two.
      const { code, err } = await w.run("reports", "3");
      assert.equal(code, 20, err);
      assert.match((await call("list_reports", { from: "2020-02-30" })).content[0]!.text, /That day is not accepted/);
      assert.ok((await call("list_prescriptions", { from: "2020-01-31" })).isError);
      const refused = async (old: string) => { const { isError, content } = await call("read_report", { id: old }); assert.ok(isError); assert.match(content[0]!.text, /another session.*call the list tool again/); };
      await refused(id.replace("3-", "9-"));
      // The number exists, but not in a list that an AI saw.
      const clicks = w.portal.clicks.length;
      await refused(NO_ID);
      // A new login: the same number, date and title can now be of somebody else. Nothing is opened to find out.
      assert.equal((await w.run("logout")).code, 0);
      await w.login("yes");
      assert.equal(read(await call("list_reports", { from: "2020-01-31" })).items[2].title, third.title);
      await refused(id);
      assert.deepEqual(w.portal.clicks.slice(clicks).filter((c) => c.startsWith("Descarregar")), []);
    });
  }));

  test("two AI programs do not change each other's ids, even when two reports look the same", () => world({ reports: 4, twins: true }, async (w) => {
    await w.login("yes");
    await client(w, (one) => client(w, async (two) => {
      const first = read(await one("list_reports")).items;
      const other = read(await two("list_reports", { from: "2020-01-31" })).items;
      assert.deepEqual([first[1].title, first[1].date], [first[2].title, first[2].date]);
      assert.equal(read(await one("read_report", { id: first[0].id })).report.title, first[0].title);
      assert.equal(read(await two("read_report", { id: other[5].id })).report.title, other[5].title);
      // A new report on top, and the last one gone: number 3 is now what number 2 was, and looks just like it.
      Object.assign(w.portal.scenario, { onTop: true, reports: 3 });
      assert.equal(read(await two("list_reports")).items.length, 4);
      const { isError, content } = await one("read_report", { id: first[2].id });
      assert.ok(isError);
      assert.match(content[0]!.text, /not the one you saw before/);
    }));
  }));

  test("finds free slots and prepares one, which the person can send", () => world({}, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      assert.match((await call("check_booking")).content[0]!.text, /No prepared booking is open/);
      const { items, outcome } = read(await call("list_visit_reasons"));
      assert.equal(outcome, "reasons");
      const { id } = items[1];
      assert.match(id, /^2-[0-9a-f]{16}$/);
      w.portal.clicks.length = 0;
      for (const [name, more] of [["find_free_slots", {}], ["prepare_booking", SLOT]] as const) {
        const unseen = await call(name, { id: NO_ID, ...more });
        assert.ok(unseen.isError);
        assert.match(unseen.content[0]!.text, /not the one you saw before/);
      }
      assert.match((await call("find_free_slots", { id, day: "2033-01-08" })).content[0]!.text, /no Saturday or Sunday/);
      assert.equal(w.portal.clicks.length, 0);
      const free = read(await call("find_free_slots", { id, day: SLOT.day }));
      assert.deepEqual([free.outcome, free.day.shown, free.day.hours.includes(SLOT.time), free.person, free.representedBy], ["slots", "hours", true, undefined, undefined]);

      const ready = read(await call("prepare_booking", { id, ...SLOT }));
      assert.deepEqual([ready.outcome, ready.proposal.date, ready.proposal.time], ["ready", SLOT.day, SLOT.time]);
      assert.match(ready.next, /^NOTHING IS BOOKED YET\. [^]*ask them whether they are sure/);
      assert.ok(!JSON.stringify(ready).includes(SECRET.person));
      // The page is the person's now. No AI can take it away, prepare another or settle it.
      const clicks = w.portal.clicks.length;
      for (const name of ["list_appointments", "list_visit_reasons"]) assert.match((await call(name)).content[0]!.text, /is open and waits/);
      assert.match((await call("prepare_booking", { id, ...SLOT })).content[0]!.text, /is open and waits/);
      assert.equal(w.portal.clicks.length, clicks);
      // A command of the person that opens no page changes nothing.
      assert.equal((await w.run("slots", "2")).code, 22);
      // Nor by looking at the agenda before the person did anything.
      assert.match((await call("check_booking")).content[0]!.text, /is open and waits/);

      // Sent, but the agenda does not show it.
      Object.assign(w.portal.scenario, { userSends: true, lost: true, error: true });
      while (!w.portal.clicks.includes("sent by the user")) await new Promise((r) => { setTimeout(r, 100); });
      const unknown = read(await call("check_booking"));
      assert.equal(unknown.outcome, "unknown");
      assert.match(unknown.meaning, /does NOT mean that it is not/);
      Object.assign(w.portal.scenario, { userSends: false, lost: false, error: false });
      assert.equal(read(await call("check_booking")).outcome, "unknown");
      assert.match((await call("prepare_booking", { id, ...SLOT })).content[0]!.text, /Call check_booking now/);
      assert.ok(!(await call("list_appointments")).isError);
      assert.match((await call("prepare_booking", { id, ...SLOT })).content[0]!.text, /Call check_booking now/); // The AI has seen the agenda. That is not enough.
      // The patient's word settles it. A "no" does not count while LMS can still show an older agenda.
      assert.equal(read(await call("settle_booking", { booked: false })).outcome, "too_early");
      assert.match((await call("prepare_booking", { id, ...SLOT })).content[0]!.text, /Call check_booking now/);
      assert.equal(read(await call("settle_booking", { booked: true })).outcome, "settled");
      assert.equal(read(await call("prepare_booking", { id, ...SLOT })).outcome, "ready");
      w.portal.scenario.userSends = true;
      while (w.portal.clicks.filter((c) => c === "sent by the user").length < 2) await new Promise((r) => { setTimeout(r, 100); });
      w.portal.scenario.userSends = false;
      const booked = read(await call("check_booking"));
      assert.equal(booked.outcome, "booked");
      assert.match(booked.visit[0], /11:10/);
      assert.match((await call("prepare_booking", { id, ...SLOT })).content[0]!.text, /already have a visit/);
    });
    assert.deepEqual(w.portal.clicks.filter((c) => /^(BOOK|CANCEL|MARK|Accep|Contin)/.test(c)), []);
  }));

  test("books the visit it prepared, with one press, and never presses again", () => world({}, async (w) => {
    await w.login("yes");
    const presses = () => w.portal.clicks.filter((c) => c === "BOOK").length;
    await client(w, async (call) => {
      const refused = async (slot: Record<string, unknown>, why: RegExp) => {
        const answer = await call("send_booking", { ...YES, ...slot });
        assert.ok(answer.isError);
        assert.match(answer.content[0]!.text, why);
      };
      await refused({ id: NO_ID, ...SLOT }, /No prepared booking is open/);
      const { id } = read(await call("list_visit_reasons")).items[1];
      assert.equal(read(await call("prepare_booking", { id, ...SLOT })).outcome, "ready");
      // The patient would rather have another hour. The one on screen must not be booked in its place.
      const other = { id, ...SLOT, time: "11:00" };
      assert.match((await call("prepare_booking", other)).content[0]!.text, /is open and waits[^]*wants exactly that visit[^]*call drop_booking/);
      for (const slot of [other, { id, day: "2033-01-26", time: SLOT.time }, { id: id.replace("2-", "1-"), ...SLOT }, { id: NO_ID, ...SLOT }]) await refused(slot, /is open and waits/);
      await refused({ id, ...SLOT, day: "2033-01-08" }, /no Saturday or Sunday/);
      for (const slot of [{}, SLOT, { id }]) assert.ok((await call("send_booking", { ...YES, ...slot })).isError);
      for (const patientSaidYes of [undefined, false, "yes"]) assert.ok((await call("send_booking", { id, ...SLOT, patientSaidYes })).isError);
      assert.equal(presses(), 0);
      // This page has no box for the patient's words, and they must not get lost without a word.
      const unread = read(await call("send_booking", { ...YES, id, ...SLOT, words: "Tos" }));
      assert.deepEqual([unread.outcome, /no box for the reason[^]*would read them/.test(unread.meaning), presses()], ["not_booked", true, 0]);
      // Dropped, prepared again, and only then booked.
      assert.equal(read(await call("drop_booking")).outcome, "not_booked");
      assert.equal(read(await call("drop_booking")).outcome, "unknown");
      await refused({ id, ...SLOT }, /No prepared booking is open/);
      assert.equal(read(await call("prepare_booking", { id, ...SLOT })).needsWords, false);
      // The other "sanite" on this Mac settled that one and prepared its own. So this one must not be sent, and dropping it does not settle theirs.
      closeQuestion(w.options);
      const theirs = openQuestion(w.options);
      await refused({ id, ...SLOT }, /No prepared booking is open/);
      assert.equal(read(await call("drop_booking")).outcome, "not_booked");
      assert.equal(readQuestion(w.options).time, theirs);
      assert.match((await call("prepare_booking", { id, ...SLOT })).content[0]!.text, /not known what became of an earlier booking/);
      closeQuestion(w.options);
      assert.equal(read(await call("prepare_booking", { id, ...SLOT })).outcome, "ready");
      const booked = read(await call("send_booking", { ...YES, id, ...SLOT }));
      assert.deepEqual([booked.outcome, presses(), w.portal.scenario.booked], ["booked", 1, [[SLOT.day, SLOT.time]]]);
      assert.match(booked.visit[0], /11:10/);
      await refused({ id, ...SLOT }, /No prepared booking is open/);

      // LMS confirms the next one, but its agenda does not show it yet.
      w.portal.scenario.lost = true;
      const second = { id, day: "2032-12-31", time: "08:45" };
      assert.equal(read(await call("prepare_booking", second)).outcome, "ready");
      const unknown = read(await call("send_booking", { ...YES, ...second }));
      assert.equal(unknown.outcome, "unknown");
      assert.match(unknown.meaning, /page for a confirmed visit, so do not send it again[^]*does NOT mean that it is not/);
      assert.equal(read(await call("send_booking", { ...YES, ...second })).outcome, "unknown");
      await refused({ id, ...SLOT }, /Call check_booking now/);
      assert.match((await call("prepare_booking", second)).content[0]!.text, /Call check_booking now/);
      assert.equal(presses(), 2);
      w.portal.scenario.booked = [...w.portal.scenario.booked, [second.day, second.time]];
      assert.equal(read(await call("check_booking")).outcome, "booked");
      assert.equal(presses(), 2);
    });
  }));

  test("books on the older booking site too, with the patient's own words, and the window stays away", () => world({ older: true }, async (w) => {
    await w.login("yes");
    const WORDS = "Tos des de fa 3 dies";
    await client(w, async (call) => {
      const { items, older, ...list } = read(await call("list_visit_reasons"));
      assert.deepEqual([list.outcome, items.length, older], ["reasons", 7, undefined]);
      const { id } = items.find((i: { title: string }) => i.title === "Visita presencial amb el/la metge/ssa de família");
      const free = read(await call("find_free_slots", { id }));
      assert.deepEqual([free.outcome, free.day.hours, free.freeDays], ["slots", ["09:30", "10:10"], ["2033-01-04", "2033-01-07"]]);
      const slot = { id, day: "2033-01-07", time: "12:00" };
      const ready = read(await call("prepare_booking", slot));
      assert.deepEqual([ready.outcome, ready.needsWords], ["ready", true]);
      assert.match(ready.next, /must be the patient's own[^]*Never write, complete or translate them yourself/);
      const without = read(await call("send_booking", { ...YES, ...slot }));
      assert.deepEqual([without.outcome, w.portal.words], ["not_booked", []]);
      assert.match(without.meaning, /^NOT BOOKED YET\. The tool pressed nothing/);
      assert.ok(w.portal.left > 500, "the window came back");
      const booked = read(await call("send_booking", { ...YES, ...slot, words: ` ${WORDS}\n` }));
      assert.equal(booked.outcome, "booked");
      assert.match(booked.meaning, /^The centre's booking site now lists/);
      assert.deepEqual([w.portal.words, w.portal.scenario.siteVisits.length, w.portal.clicks.filter((c) => c.startsWith("SITE"))], [[WORDS], 1, ["SITE SEND"]]);
      assert.match((await call("prepare_booking", slot)).content[0]!.text, /already have a visit/);
      assert.ok(w.portal.left > 500, "the window came back");

      // Sent, but that site does not list it. Then only the patient can say what became of it.
      w.portal.scenario.lost = true;
      const second = { ...slot, day: "2033-01-04", time: "10:10" };
      assert.equal(read(await call("prepare_booking", second)).outcome, "ready");
      for (let i = 0; i < 2; i++) assert.equal(read(await call("send_booking", { ...YES, ...second, words: WORDS })).outcome, "unknown");
      assert.equal(w.portal.words.length, 2);
      assert.match((await call("prepare_booking", second)).content[0]!.text, /Call check_booking now/);
    });
  }));

  test("asks the patient what became of a booking of an earlier session, and then books", () => world({ older: true, siteVisits: [["2033-01-07", "12:00", "Visita amb el/la treballador/a social"]] }, async (w) => {
    await w.login("yes");
    openQuestion(w.options, true);
    writeFileSync(`${w.base}/booking`, `${new Date(Date.now() - 7 * 60_000).toISOString()} older`);
    await client(w, async (call) => {
      const { id } = read(await call("list_visit_reasons")).items.find((i: { title: string }) => i.title === "Visita presencial amb el/la metge/ssa de família");
      const slot = { id, day: "2033-01-04", time: "10:10" };
      assert.match((await call("prepare_booking", slot)).content[0]!.text, /Call check_booking now, without asking first/);
      assert.match((await call("settle_booking", { booked: false })).content[0]!.text, /Call check_booking now/); // Nobody has looked yet.
      // That session can have been open until a moment ago, so the visit too can be that new.
      assert.equal(read(await call("check_booking")).outcome, "unknown");
      assert.equal(read(await call("settle_booking", { booked: false })).outcome, "too_early");
      writeFileSync(`${w.base}/booking`, "2026-12-24T10:00:00.000Z older");
      const { outcome, preparedAt, bookingSite, next, ...rest } = read(await call("check_booking"));
      assert.deepEqual([outcome, preparedAt, bookingSite.length], ["unknown", "2026-12-24T10:00:00.000Z", 1]);
      assert.match(bookingSite[0].join(), /07 de gener de 2033 a les 12:00/);
      assert.match(next, /did that visit get booked\?/);
      assert.ok(!JSON.stringify(rest).includes(SECRET.person));
      assert.equal(read(await call("settle_booking", { booked: false })).outcome, "settled");
      assert.equal(read(await call("prepare_booking", slot)).outcome, "ready");
      assert.ok(w.portal.left > 500, "the window came back");
    });
  }));

  test("a no counts only after a look that began long enough after the last moment to send it", () => world({}, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      const { id } = read(await call("list_visit_reasons")).items[1];
      const slot = { id, day: "2033-01-05", time: "11:10" };
      const no = async (say = call) => read(await say("settle_booking", { booked: false })).outcome;
      const check = async () => assert.equal(read(await call("check_booking")).outcome, "unknown");
      assert.equal(read(await call("prepare_booking", slot)).outcome, "ready");
      await sleep(5_000); // The patient thinks about it for longer than an old copy lasts, and sends it by hand.
      Object.assign(w.portal.scenario, { userSends: true, lost: true });
      await until(() => w.portal.clicks.includes("sent by the user"));
      w.portal.scenario.userSends = false;
      await w.run("appointments");
      assert.match((await call("settle_booking", { booked: false })).content[0]!.text, /Call check_booking now/); // That look asks nothing about the booking.
      await check();
      assert.equal(await no(), "too_early");
      await sleep(5_000);
      assert.equal(await no(), "too_early"); // Nobody has looked again.
      await client(w, async (other) => { assert.equal(await no(other), "too_early"); });
      await check();
      assert.equal(await no(), "settled");
      // A session that ends with a booking on screen.
      assert.equal(read(await call("prepare_booking", slot)).outcome, "ready");
      assert.equal((await w.run("logout")).code, 0);
      assert.ok(Date.now() - Date.parse(readQuestion(w.options).sent!) < 20_000);
    });
  }, { copyMs: 4_000 }));

  test("a no does not count right after the patient answered the site's own question by hand", () => world({ older: true, siteVisits: [], siteLook: 1, siteTrick: "asks later", lost: true }, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      const { id } = read(await call("list_visit_reasons")).items.find((i: { title: string }) => /social/.test(i.title));
      const slot = { id, day: "2033-01-04", time: "10:10" };
      assert.equal(read(await call("prepare_booking", slot)).outcome, "ready");
      assert.equal(read(await call("send_booking", { ...YES, ...slot })).outcome, "unknown");
      // A look in the terminal meanwhile leaves that question where it is.
      const terminal = new Login(w, w.spawn("book"));
      await terminal.sees("type the word settled");
      await terminal.type("");
      await terminal.done;
      await sleep(5_000);
      w.portal.scenario.siteUser = "answers";
      await until(() => w.portal.clicks.includes("answered by the user"));
      await sleep(1_000);
      assert.equal(read(await call("check_booking")).outcome, "unknown");
      assert.equal(read(await call("settle_booking", { booked: false })).outcome, "too_early");
    });
  }, { copyMs: 4_000 }));

  test("a yes needs no list, which can be out of reach just then", () => world({ older: true, siteVisits: [], siteLook: 1 }, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      const { id } = read(await call("list_visit_reasons")).items.find((i: { title: string }) => /social/.test(i.title));
      const slot = { id, day: "2033-01-04", time: "10:10" };
      assert.equal(read(await call("prepare_booking", slot)).outcome, "ready");
      assert.ok((await call("settle_booking", { booked: true })).isError); // Nobody has sent it.
      w.portal.scenario.siteTrick = "no list";
      assert.equal(read(await call("send_booking", { ...YES, ...slot })).outcome, "unknown");
      assert.equal(read(await call("settle_booking", { booked: false })).outcome, "too_early");
      assert.equal(read(await call("settle_booking", { booked: true })).outcome, "settled");
      // The same when the patient sent it by hand.
      Object.assign(w.portal.scenario, { siteTrick: "", siteVisits: [] });
      assert.equal(read(await call("prepare_booking", slot)).outcome, "ready");
      Object.assign(w.portal.scenario, { siteTrick: "no list", siteUser: "sends" });
      await until(() => w.portal.clicks.includes("sent by the user"));
      await sleep(1_500);
      assert.equal(read(await call("check_booking")).outcome, "unknown");
      await sleep(5_000);
      assert.equal(read(await call("check_booking")).outcome, "unknown");
      assert.equal(read(await call("settle_booking", { booked: false })).outcome, "too_early"); // Nothing was read, however long ago it was sent.
      assert.equal(read(await call("settle_booking", { booked: true })).outcome, "settled");
    });
  }, { copyMs: 4_000 }));

  test("the patient's answer in the chat also settles what they booked in the terminal", () => world({ lost: true }, async (w) => {
    await w.login("yes");
    await w.run("slots");
    const b = new Login(w, w.spawn("book", "2", "2033-01-05", "11:10"));
    await b.sees("yes to book it, or no to stop:");
    await b.type("yes");
    assert.equal((await b.done).code, 34);
    await client(w, async (call) => {
      const { id } = read(await call("list_visit_reasons")).items[1];
      const slot = { id, day: "2033-01-05", time: "10:50" };
      assert.match((await call("prepare_booking", slot)).content[0]!.text, /Call check_booking now/);
      assert.equal(read(await call("check_booking")).outcome, "unknown");
      assert.equal(read(await call("settle_booking", { booked: true })).outcome, "settled");
      assert.doesNotMatch((await call("prepare_booking", slot)).content[0]!.text, /earlier booking/);
    });
  }));

  test("says that a list without visits is not certain, and that a visit of that kind must be cancelled before its hours show", () => world({ older: true, siteVisits: [], sitePhone: false, siteTrick: "already" }, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      const { items, warning } = read(await call("list_visits_to_cancel"));
      assert.deepEqual(items, []);
      assert.match(warning, /does NOT mean that there is none/);
      const { id } = read(await call("list_visit_reasons")).items[5];
      const { outcome, meaning } = read(await call("find_free_slots", { id }));
      assert.equal(outcome, "has_visit");
      assert.match(meaning, /must be cancelled first[^]*cancel_visit/);
    });
  }));

  test("cancels the visit that the patient chose, only with their yes, and says when it cannot tell", () => world({ older: true, siteVisits: [["2033-01-04", "10:10", "Visita presencial amb el/la infermer/a"], ["2033-01-07", "12:00", "Cita amb l'odontòleg/òloga"]] }, async (w) => {
    await w.login("yes");
    const left = () => w.portal.scenario.siteVisits.map((v) => v[1]);
    await client(w, async (call) => {
      const { items, ...rest } = read(await call("list_visits_to_cancel"));
      assert.deepEqual(items.map((v: { canBeCancelled: boolean }) => v.canBeCancelled), [true, true, true]);
      assert.match(items[1].lines.join(), /odontòleg[^]*07 de gener de 2033 a les 12:00/);
      assert.ok(!JSON.stringify(rest).includes(SECRET.person));
      const { id } = items[1];
      for (const input of [{ id }, { id, patientSaidYes: false }, { ...YES }, { ...YES, id: NO_ID }]) assert.ok((await call("cancel_visit", input)).isError);
      assert.deepEqual(left(), ["10:10", "12:00"]);
      assert.equal(read(await call("cancel_visit", { ...YES, id })).outcome, "cancelled");
      assert.deepEqual(left(), ["10:10"]);
      assert.match((await call("cancel_visit", { ...YES, id })).content[0]!.text, /not the one you saw before/);
      assert.ok(w.portal.left > 500, "the window came back");
      // That site asks for a reason: only the patient can give it.
      w.portal.scenario.siteTrick = "cancel asks why";
      const again = read(await call("list_visits_to_cancel")).items;
      const { outcome, meaning } = read(await call("cancel_visit", { ...YES, id: again[0].id }));
      assert.equal(outcome, "not_cancelled");
      assert.match(meaning, /The patient looks at the Chrome window/);
      await sleep(500); // The page itself tells where it is.
      assert.ok(w.portal.left < 500, "the window stayed away");
      w.portal.scenario.siteTrick = "cancel dead";
      assert.match(read(await call("cancel_visit", { ...YES, id: again[0].id })).meaning, /still lists that visit/);
      w.portal.scenario.siteTrick = "cancel error";
      assert.match((await call("cancel_visit", { ...YES, id: again[0].id })).content[0]!.text, /UNKNOWN[^]*list_visits_to_cancel/);
      assert.deepEqual(left(), ["10:10"]);
    });
  }));

  // LMS does nothing, or shows an error above the slot when the tool no longer waits.
  for (const bookingTrick of ["send dead", "late error"] as const) test(`says that it may have sent a booking when LMS does not go on: ${bookingTrick}`, () => world({ bookingTrick, sendDelay: 9_000 }, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      const { id } = read(await call("list_visit_reasons")).items[1];
      assert.equal(read(await call("prepare_booking", { id, ...SLOT })).outcome, "ready");
      for (let i = 0; i < 2; i++) {
        const { outcome, meaning } = read(await call("send_booking", { ...YES, id, ...SLOT }));
        assert.equal(outcome, "unknown");
        assert.match(meaning, /^The tool may have pressed the button already, so never send or prepare this booking again[^]*may still be sending/);
        for (const name of ["check_booking", "list_appointments"]) {
          const { isError, content: [answer] } = await call(name);
          assert.ok(isError);
          assert.match(answer!.text, /may still be sending[^]*leave that page yourself/);
          assert.doesNotMatch(answer!.text, /call send_booking/);
        }
      }
      assert.equal(w.portal.clicks.filter((c) => c === "BOOK").length, 1);
      w.portal.scenario.userSends = "leaves";
      await sleep(400);
      assert.equal(read(await call("check_booking")).outcome, "unknown");
    });
  }));

  test("cannot touch a booking that the person prepared, not even after their terminal is gone", () => world({ sendDelay: 2_500 }, async (w) => {
    await w.login("yes");
    await w.run("slots");
    const b = new Login(w, w.spawn("book", "2", SLOT.day, SLOT.time));
    await b.sees("Type the whole word yes to book it, or no to stop:");
    const hits = w.portal.hits.length;
    for (const line of [`ai book send 2-${"0".repeat(16)} ${SLOT.day} ${SLOT.time}`, "ai book check", "ai meds"]) assert.equal(await raw(w, line), '{"ok":false,"error":"booking_waiting"}');
    b.child.kill("SIGKILL");
    await b.done;
    for (const line of [`ai book send 2-${"0".repeat(16)} ${SLOT.day} ${SLOT.time}`, "ai book check", "ai meds"]) assert.equal(await raw(w, line), '{"ok":false,"error":"booking_waiting"}');
    assert.equal(w.portal.hits.length, hits);
    // The person's own command waits until LMS has sent it.
    w.portal.scenario.userSends = true;
    await new Promise((r) => { setTimeout(r, 400); });
    assert.equal((await w.run("meds")).code, 0);
    assert.deepEqual(w.portal.scenario.booked, [[SLOT.day, SLOT.time]]);
    // Nothing is on screen any more, so the AI can go on.
    assert.match(await raw(w, "ai meds"), /^{"ok":true/);
    assert.match(await raw(w, "ai book check"), /"visit":\["Dimecres 5 de gener, 2033 · 11:10h"/);
    assert.equal(await raw(w, "ai book check"), '{"ok":false,"error":"no_booking"}');
  }));

  test("does not disturb a booking that LMS sends for longer than the tool waits", () => world({ sendDelay: 24_000, bookingTrick: "silent sending" }, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      const { id } = read(await call("list_visit_reasons")).items[1];
      assert.equal(read(await call("prepare_booking", { id, ...SLOT })).outcome, "ready");
      w.portal.scenario.userSends = true;
      await new Promise((r) => { setTimeout(r, 400); });
      for (const name of ["check_booking", "list_appointments"]) assert.match((await call(name)).content[0]!.text, /may still be sending/);
      const patient = await w.run("meds");
      assert.equal(patient.code, 37, patient.err);
      while (!w.portal.clicks.includes("sent by the user")) await new Promise((r) => { setTimeout(r, 100); });
      assert.equal(read(await call("check_booking")).outcome, "booked");
    });
  }));

  test("says why it stopped after the slot was chosen, and never takes another visit for that booking", () => world({ bookingTrick: "late slot" }, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      const { id } = read(await call("list_visit_reasons")).items[1];
      const stopped = read(await call("prepare_booking", { id, ...SLOT }));
      assert.equal(stopped.outcome, "unknown");
      assert.match(stopped.meaning, /needs you[^]*112[^]*may be on screen[^]*only if both are right[^]*Then call check_booking/);
      assert.match((await call("list_prescriptions")).content[0]!.text, /is open and waits/);
      // The patient does something else, and gets that hour in another way.
      assert.equal((await w.run("meds")).code, 0);
      w.portal.scenario.booked = [[SLOT.day, SLOT.time]];
      const { outcome, meaning } = read(await call("check_booking"));
      assert.equal(outcome, "unknown");
      assert.match(meaning, /a visit was prepared before, and nobody knows/);
    });
  }));

  test("never asks the patient to send a slot that opened with another person's record", () => world({ swapAtBooking: "chosen" }, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      const { id } = read(await call("list_visit_reasons")).items[1];
      const { outcome, meaning } = read(await call("prepare_booking", { id, ...SLOT }));
      assert.equal(outcome, "unknown");
      assert.match(meaning, /must not send it/);
      assert.doesNotMatch(meaning, /to send it or leave/);
    });
  }));

  test("leaves the page alone while the patient looks for another hour in it", () => world({}, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      const { id } = read(await call("list_visit_reasons")).items[1];
      assert.equal(read(await call("prepare_booking", { id, ...SLOT })).outcome, "ready");
      w.portal.scenario.userSends = "changes";
      await sleep(1_000);
      w.portal.hits.length = 0;
      assert.match((await call("list_appointments")).content[0]!.text, /is open and waits/);
      const { outcome, meaning } = read(await call("send_booking", { ...YES, id, ...SLOT }));
      assert.equal(outcome, "unknown");
      assert.match(meaning, /^The tool did NOT press the last button[^]*only the patient can go on[^]*show_window/);
      assert.equal(read(await call("drop_booking")).outcome, "unknown"); // It holds the patient's hour by now.
      assert.match((await call("list_appointments")).content[0]!.text, /is open and waits/);
      assert.deepEqual([w.portal.hits, w.portal.clicks.filter((c) => c === "BOOK")], [[], []]);
    });
  }));

  test("never presses after the patient did, also when LMS shows nothing", () => world({ bookingTrick: "slot stays", sendDelay: 9_000 }, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      const { id } = read(await call("list_visit_reasons")).items[1];
      assert.equal(read(await call("prepare_booking", { id, ...SLOT })).outcome, "ready");
      w.portal.scenario.userSends = true;
      await sleep(400);
      assert.match((await call("check_booking")).content[0]!.text, /may still be sending/);
      assert.equal(read(await call("send_booking", { ...YES, id, ...SLOT })).outcome, "booked");
      assert.deepEqual(w.portal.clicks.filter((c) => c === "BOOK" || c.startsWith("sent")), ["sent by the user"]);
    });
  }));

  test("leaves a request that the patient writes by hand alone, and says whose record it is", () => world({ proposal: "request", sendDelay: 2_500, ward: true }, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      const { items, ownRecord } = read(await call("list_visit_reasons"));
      assert.equal(ownRecord, false);
      assert.equal(read(await call("find_free_slots", { id: items[1].id })).outcome, "callback_or_request_only");
      for (const name of ["list_appointments", "list_visit_reasons", "list_appointments"]) assert.match((await call(name)).content[0]!.text, /is open and waits/);
      w.portal.scenario.userSends = true;
      await new Promise((r) => { setTimeout(r, 400); });
      assert.ok(!(await call("list_appointments")).isError);
      assert.ok(w.portal.clicks.includes("sent by the user"));
      // The same when LMS shows something that only the patient can judge.
      Object.assign(w.portal.scenario, { userSends: false, proposal: "slot", bookingTrick: "strange message" });
      assert.match((await call("prepare_booking", { id: items[1].id, ...SLOT })).content[0]!.text, /112/);
      assert.match((await call("list_appointments")).content[0]!.text, /is open and waits/);
    });
  }));

  test("a cancelled request stops the session's work, and the next one is answered", () => world({ delay: 1_000, reports: 90 }, async (w) => {
    await w.login("yes");
    await client(w, async (call) => {
      const stop = new AbortController();
      const cancelled = call("list_reports", {}, { signal: stop.signal });
      setTimeout(() => stop.abort(), 1_500);
      await assert.rejects(cancelled);
      const { state } = read(await call("session_status"));
      assert.equal(state, "open");
      assert.ok(!(await call("list_prescriptions")).isError);
      assert.ok(w.portal.clicks.filter((c) => c === "next page").length < 3);
    });
    // Cancelled while the one before it is still ending: it must not run on for nobody.
    const leave = async (after: number) => {
      const socket = connect(socketPath(w.base)).on("error", () => {});
      socket.write("ai reports\n");
      await new Promise((r) => { setTimeout(r, after); });
      socket.destroy();
    };
    await leave(1_500);
    await leave(30);
    assert.ok(JSON.parse(await raw(w, "ai meds")).ok);
  }));
});
