import assert from "node:assert/strict";
import { existsSync, lstatSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { describe, test } from "node:test";
import type { Options } from "../src/config.ts";
import { type Scenario, SECRET } from "./portal.ts";
import { CONTROL, failed, Login, raw, session, sleep, until, World } from "./harness.ts";

const SLOT = ["2", "2033-01-05", "11:10"];
const ENTER = "Type the whole word yes to book it, or no to stop:";
/** What the terminal sends after a yes. */
const SEND = `book send ${SLOT.join(" ")}`;
const mark = (w: World) => `${w.base}/booking`;
/** The final buttons of LMS, and everything else that would send, book or answer something. */
const FINAL = /^(BOOK|CANCEL|MARK|Sol·licitar|Solicitar|Contin|Accep|Acced|CENTRE|REASON)|igual/;

async function world(steps: (w: World) => Promise<void>, scenario: Partial<Scenario> = {}, options: Partial<Options> = {}) {
  const w = await World.create(scenario, options);
  try {
    await w.login();
    assert.equal((await w.run("slots")).code, 0);
    w.portal.clicks.length = 0;
    await steps(w);
    assert.deepEqual(w.portal.clicks.filter((c) => FINAL.test(c)), []);
    assert.ok(!w.printed.includes(SECRET.phone));
  } finally { await w.close(); }
}
const book = (w: World, ...slot: string[]) => new Login(w, w.spawn("book", ...(slot.length ? slot : SLOT)));
/** Goes as far as the slot being on screen, with the question. */
async function handedOver(w: World): Promise<Login> {
  const b = book(w);
  await b.sees(ENTER);
  return b;
}
const unknown = (r: { code: number | null; out: string; err: string }) => {
  assert.equal(r.code, 34, r.err);
  assert.match(r.err, /UNKNOWN: the tool cannot tell whether the visit is booked\. This does NOT mean that it is not\. Do not book it again before you know[^]*out of date for about five minutes[^]*call your centre/);
  assert.doesNotMatch(r.out + r.err, /BOOKED:|was not booked\.$|not been booked/);
};

describe("booking", { concurrency: 3 }, () => {
  for (const lang of ["ca", "es"] as const)
    test(`the whole way in ${lang}: the slot is prepared, only the person sends it, and the agenda is the proof`, () => world(async (w) => {
      const b = await handedOver(w);
      const es = lang === "es";
      assert.match(b.text, new RegExp(`Person: ${SECRET.person}\\n[^]*Reason 2: ${es ? "Fiebre" : "Febre"}\\n[^]*Ready to book\\n {3}Date +2033-01-05 \\(Dimecres 5 de gener, 2033\\)\\n {3}Time +11:10\\n {3}How +presencial\\n {3}Professional +${SECRET.professional} - ${es ? "Médico/a" : "Metge/essa"}\\n {3}Service +Medicina de fam[ií]lia\\n {3}Centre +${SECRET.centre}\\n {3}Place +${SECRET.address}\\n[^]*NOTHING IS BOOKED YET\\.\\n- If you type yes, the tool presses «Enviar sol·licitud»[^]*books exactly this visit[^]*\\n- If you type no, or press Ctrl-C, nothing is booked[^]*press that button yourself`));
      assert.doesNotMatch(b.text, /BOOKED:/);
      const way = es ? ["Fiebre", "Cambiar la fecha y la hora", "Semana siguiente"] : ["Febre", "Canviar la data i l'hora", "Setmana següent"];
      assert.deepEqual(w.portal.clicks, ["request", `reason ${way[0]}`, way[1], way[2], "11:10", "Seleccionar"]);
      // The only thing left on disk is a time, in a file of its own.
      assert.equal(lstatSync(mark(w)).mode & 0o777, 0o600);
      assert.match(readFileSync(mark(w), "utf8"), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
      // LMS needs a while. Enter comes at once.
      w.portal.scenario = { ...w.portal.scenario, userSends: true };
      await sleep(400);
      await b.type("");
      const r = await b.done;
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, new RegExp(`\\nBOOKED: your agenda in La Meva Salut now shows a visit on 2033-01-05 at 11:10 that was not there before\\.\\n {3}${es ? "Miércoles 5 de enero" : "Dimecres 5 de gener"}, 2033 · 11:10h\\n`));
      assert.deepEqual(w.portal.clicks.slice(6), [es ? "Enviar solicitud" : "Enviar sol·licitud", "sent by the user"]);
      assert.ok(!existsSync(mark(w)));
      // The same slot a second time is refused before LMS hears of the reason.
      w.portal.scenario.userSends = false;
      w.portal.clicks.length = 0;
      failed(await w.run("book", "2", "5/1/2033", "11.10"), 33); // The same day and hour, as people write them.
      assert.deepEqual(w.portal.clicks, []);
    }, { lang, sendDelay: 2_500 }));

  test("a visit that is not in the agenda is unknown, and the next booking first asks about it", () => world(async (w) => {
    const b = await handedOver(w);
    w.portal.scenario = { ...w.portal.scenario, userSends: true, lost: true, booked: [["2033-01-05", "16:00"]] };
    await until(() => w.portal.clicks.includes("sent by the user"));
    await b.type("");
    unknown(await b.done);
    assert.ok(existsSync(mark(w)));
    w.portal.scenario.userSends = false;

    // It comes late. The tool shows the agenda and lets the person judge.
    w.portal.scenario.booked = [["2033-01-05", "11:10"]];
    w.portal.clicks.length = 0;
    const later = book(w, "2", "2032-12-31", "08:45");
    await later.sees("type the word settled");
    assert.match(later.text, /not known whether an earlier booking went through[^]*Upcoming appointments of [^]*Dimecres 5 de gener, 2033 · 11:10h[^]*You started a booking on [^]*five minutes/);
    await later.type("yes");
    const stopped = await later.done;
    assert.equal(stopped.code, 32);
    assert.deepEqual(w.portal.clicks, []);
    assert.ok(existsSync(mark(w)));

    const again = book(w, "2", "2032-12-31", "08:45");
    await again.sees("type the word settled");
    await again.type(" Settled ");
    await again.sees(ENTER);
    assert.match(again.text, /Date +2032-12-31 [^]*Time +08:45/);
    // This time the person looks for another hour by hand. A visit at that hour, booked elsewhere meanwhile, is not this one.
    Object.assign(w.portal.scenario, { userSends: "changes", booked: [["2032-12-31", "08:45"]] });
    await sleep(600);
    await again.type("");
    unknown(await again.done);
    assert.deepEqual(w.portal.clicks.filter((c) => c === "Seleccionar").length, 1);
  }));

  test("the open question outlives the session, and only the person who has seen the agenda can close it", async () => {
    const w = await World.create();
    try {
      await w.login();
      await w.run("slots");
      await w.run("appointments"); // Seen before the booking, which says nothing about it.
      const b = await handedOver(w);
      for (const line of ["book settled", "ai book settled", "ai book hold", `ai book ${SLOT.join(" ")}`]) {
        const answer = await raw(w, line);
        assert.equal(answer, line === "book settled" ? '{"ok":false,"error":"busy"}' : "", line);
      }
      assert.equal(await raw(w, "ai book check"), '{"ok":false,"error":"ai_off"}');
      b.child.kill("SIGKILL");
      await b.done;
      await until(() => existsSync(mark(w)));
      await sleep(300);
      assert.equal(await raw(w, "book settled"), '{"ok":false,"error":"booking_open"}');
      assert.equal(await raw(w, `book ${SLOT.join(" ")}`), '{"ok":false,"error":"booking_open"}');
      assert.equal((await w.run("logout")).code, 0);
      assert.deepEqual(readdirSync(w.base), ["booking"]);

      w.portal.scenario.loggedIn = false;
      await w.login();
      assert.equal(await raw(w, "book hold"), "");
      assert.equal(await raw(w, "book check"), '{"ok":false,"error":"booking_unknown"}');
      assert.equal(await raw(w, "book settled"), '{"ok":false,"error":"booking_open"}');
      // Without anybody at the terminal nothing starts.
      const alone = await w.run("book", ...SLOT);
      assert.equal(alone.code, 32);
      assert.ok(existsSync(mark(w)));
      assert.equal((await w.run("appointments")).code, 0);
      // "salud book" alone settles it, without a new booking.
      const settling = new Login(w, w.spawn("book"));
      await settling.sees("type the word settled");
      await settling.type("settled");
      assert.equal((await settling.done).code, 0);
      assert.ok(!existsSync(mark(w)));
      assert.match((await w.run("book")).out, /No prepared booking is open/);
      for (const args of [["settled"], ["hold"], ["drop"], ["check"], ["2"], ["2", "2033-01-05"], ["2", "2033-01-05", "24:00"], ["2", "2033-01-05", "930"], ["2", "2033-01-08", "09:30"], ["2", "2020-01-31", "09:30"], ["2", "2033-01-05", "09:30", "--json"]]) assert.equal((await w.run("book", ...args)).code, 2, args.join(" "));
    } finally { await w.close(); }
  });

  test("an agenda that is an old copy, fails or belongs to another person never says what became of it", async () => {
    for (const [change, why] of [[{ staleAgenda: true }, /^(?![^]*did not answer)/], [{ error: true }, /did not answer properly/], [{ ward: true }, /not the person you confirmed/], [{ loggedIn: false }, /ended the session/]] as const)
      await world(async (w) => {
        const b = await handedOver(w);
        w.portal.scenario = { ...w.portal.scenario, userSends: true };
        await until(() => w.portal.clicks.includes("sent by the user"));
        w.portal.scenario = { ...w.portal.scenario, ...change };
        await b.type("");
        const r = await b.done;
        unknown(r);
        assert.match(r.err, why);
        assert.ok(existsSync(mark(w)));
        if (!("error" in change)) return;
        // Nothing here may read like the answer about that booking.
        const next = await w.run("book");
        failed(next, 10);
        assert.doesNotMatch(next.err, /booked nothing/);
      });
  });

  test("page text stays text in what booking prints, and Ctrl-C or another person's agenda is still unknown", () => world(async (w) => {
    const isClean = (text: string) => assert.doesNotMatch(text, CONTROL);
    const b = await handedOver(w);
    assert.match(b.text, /112[^]*La Meva Salut will receive the reason you chose/);
    w.portal.scenario.userSends = true;
    await until(() => w.portal.clicks.includes("sent by the user"));
    w.portal.scenario.userSends = false;
    await b.type("");
    const booked = await b.done;
    assert.equal(booked.code, 0, booked.err);
    assert.ok(booked.out.slice(booked.out.indexOf("BOOKED: ")).includes(SECRET.visit));
    isClean(b.text);

    const swapped = book(w, "2", "2032-12-31", "08:45");
    await swapped.sees(ENTER);
    const sent = async (n: number) => { Object.assign(w.portal.scenario, { userSends: true, lost: true }); await until(() => w.portal.clicks.filter((c) => c === "sent by the user").length === n); w.portal.scenario.userSends = false; };
    await sent(2);
    w.portal.scenario.lateSwap = true;
    await swapped.type("");
    const r = await swapped.done;
    unknown(r);
    assert.match(r.err, /not the person you confirmed/);
    w.portal.scenario.lateSwap = false;

    const settling = book(w, "2", "2032-12-31", "08:45");
    await settling.sees("type the word settled");
    assert.ok(settling.text.includes(SECRET.visit));
    isClean(settling.text);
    await settling.type("settled");
    await settling.sees(ENTER);
    await sent(3);
    w.portal.scenario.delay = 2_000;
    await settling.type("");
    await settling.sees("Reading your agenda");
    settling.child.kill("SIGINT");
    unknown(await settling.done);
    assert.ok(existsSync(mark(w)));
  }, { hostile: true }));

  test("a slot that is gone, or that LMS changes, is not handed over", () => session(async (go, w) => {
    await go({}, "slots");
    const refused = async (change: Partial<Scenario>, code: number, last: string | undefined, ...slot: string[]) => {
      const r = await go(change, "book", ...(slot.length ? slot : SLOT));
      failed(r, code);
      assert.doesNotMatch(r.err, /UNKNOWN/);
      assert.equal(w.portal.clicks.at(-1), last);
      assert.deepEqual(w.portal.clicks.filter((c) => FINAL.test(c)), []);
      assert.ok(!existsSync(mark(w)));
    };
    const free = { "2033-01-05": ["11:00"] };
    await refused({ free }, 31, "Sortir"); // It was there a moment ago.
    assert.ok(!w.portal.clicks.includes("Seleccionar"));
    await refused({ free: {} }, 31, "Sortir");
    await refused({ bookingTrick: "other hour" }, 31, "Sortir");
    await refused({ bookingTrick: "other day" }, 31, "Sortir");
    assert.ok(w.portal.clicks.includes("Seleccionar"));
    await refused({}, 31, "Sortir", "2", "2033-02-02", "10:00"); // Too far on.
    await refused({ free, bookingTrick: "no way out" }, 7, "Sortir");
    await refused({ bookingTrick: "deaf hour" }, 8, "11:10");
    await refused({ bookingTrick: "must write" }, 7, "reason Febre");
    await refused({ booked: [["2033-01-05", "11:10"]] }, 33, undefined); // Nothing at all was pressed.
    await refused({ pager: true }, 8, undefined);
    await refused({ action: true }, 8, undefined); // An agenda that is not understood could hide that visit.
    for (const proposal of ["none", "request"] as const) {
      const r = await go({ proposal }, "book", ...SLOT);
      assert.equal(r.code, 31);
      assert.match(r.out, proposal === "none" ? /no appointments online for this reason/ : /only takes a written request/);
      assert.doesNotMatch(r.out, /NOTHING IS BOOKED YET|Ready in/);
    }
    // From "Seleccionar" on, the person could send that slot. Whatever happens then, it is remembered.
    const left = async (change: Partial<Scenario>, why: RegExp, ...slot: string[]) => {
      const r = await go(change, "book", ...slot);
      unknown(r);
      assert.match(r.err, why);
      assert.equal(w.portal.clicks.at(-1), "Seleccionar");
      assert.ok(existsSync(mark(w)));
      rmSync(mark(w));
      return r;
    };
    await left({ bookingTrick: "late slot" }, /needs you/, ...SLOT); // LMS asks whether so late a visit is all right. Only the person can say.
    // Another record, or another hour. If the tool stops then, nothing of it may stay on screen, ready to send.
    const nothingToSend = async (why: string) => {
      w.portal.scenario.userSends = true;
      await sleep(700);
      assert.deepEqual(w.portal.scenario.booked, [], why);
      w.portal.scenario.userSends = false;
    };
    await left({ swapAtBooking: "chosen" }, /not the person you confirmed/, ...SLOT);
    await nothingToSend("another record");
    await go({}, "slots");
    w.portal.scenario.bookingTrick = "other hour";
    w.portal.clicks.length = 0;
    const stopped = w.spawn("book", ...SLOT);
    await until(() => w.portal.clicks.includes("Seleccionar"));
    await sleep(700);
    stopped.kill("SIGINT");
    await sleep(1_500);
    await nothingToSend("Ctrl-C");
    assert.ok(existsSync(mark(w)));
    rmSync(mark(w));
    // The person sends that other hour, although the tool asks to leave the window alone. "Nothing is booked" would be false then.
    await go({}, "slots");
    w.portal.scenario.bookingTrick = "other hour";
    w.portal.clicks.length = 0;
    const other = w.finish(w.spawn("book", ...SLOT));
    await until(() => w.portal.clicks.includes("Seleccionar"));
    w.portal.scenario.userSends = "during the check";
    unknown(await other);
    assert.deepEqual(w.portal.scenario.booked, [["2033-01-05", "18:45"]]);
    assert.ok(existsSync(mark(w)));
    rmSync(mark(w));
    // The end of the input is a no.
    const ended = await go({}, "book", "12", "2032-12-29", "10:15");
    assert.equal(ended.code, 15, ended.err);
    assert.match(ended.out, /La Meva Salut says: La baixa laboral no es pot sol·licitar per aquest canal[^]*\nNOT BOOKED\./);
    assert.ok(!existsSync(mark(w)));
  }));

  test("the session stays open while the person reads, and nothing else can take the page away", () => world(async (w) => {
    const b = await handedOver(w);
    for (const args of [["meds"], ["slots"], ["inspect", "page"]]) assert.equal((await w.run(...args)).code, 11);
    await sleep(17_000);
    assert.match((await w.run("status")).out, /^A session is open/);
    // The terminal goes away without a word: from now on the usual limit counts.
    b.child.kill("SIGKILL");
    await until(() => !existsSync(`${w.base}/session`), 25_000);
    assert.ok(existsSync(mark(w)));
  }, {}, { idleMs: 14_000 }));

  test("a session that ends meanwhile is said at once, as unknown", async () => {
    await world(async (w) => {
      const b = await handedOver(w);
      assert.equal((await w.run("logout")).code, 0);
      const r = await b.done; // Without Enter.
      unknown(r);
      assert.match(r.err, /window was closed or the time limit passed/);
    });
    // LMS still sends when the person logs out.
    await world(async (w) => {
      const b = await handedOver(w);
      w.portal.scenario.userSends = true;
      await sleep(400);
      assert.equal((await w.run("logout")).code, 0);
      unknown(await b.done);
      assert.deepEqual(w.portal.scenario.booked, [["2033-01-05", "11:10"]]);
    }, { sendDelay: 2_500, bookingTrick: "silent sending" });
    await world(async (w) => {
      const b = await handedOver(w);
      unknown(await b.done);
    }, {}, { totalMs: 45_000 });
  });

  /** How often the tool pressed the last button. */
  const pressed = (w: World) => w.portal.clicks.filter((c) => c === "BOOK").length;
  const sending = (steps: (w: World) => Promise<void>, scenario: Partial<Scenario> = {}) => session(async (go, w) => {
    await go({}, "slots");
    w.portal.clicks.length = 0;
    await steps(w);
    assert.ok(!w.printed.includes(SECRET.phone));
  }, scenario);

  for (const lang of ["ca", "es"] as const)
    test(`after a yes in ${lang} the tool sends it, once, and the agenda is the proof`, () => sending(async (w) => {
      const b = await handedOver(w);
      assert.match(b.text, /NOTHING IS BOOKED YET\.\n- If you type yes, the tool presses [^]*cannot cancel/);
      await b.type("y"); // Only the whole word.
      await b.sees(ENTER);
      assert.equal(pressed(w), 0);
      await b.type(" Yes ");
      const r = await b.done;
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, /\nBOOKED: your agenda in La Meva Salut now shows a visit on 2033-01-05 at 11:10 that was not there before\./);
      assert.equal(pressed(w), 1);
      assert.deepEqual(w.portal.scenario.booked, [["2033-01-05", "11:10"]]);
      assert.ok(!existsSync(mark(w)));
      assert.equal(await raw(w, SEND), '{"ok":false,"error":"no_booking"}');
      failed(await w.run("book", ...SLOT), 33);
      assert.equal(pressed(w), 1);
    }, { lang, sendDelay: 1_000 }));

  // What LMS does, how often the tool then has pressed, what it says, and what it answers when another booking is asked for.
  const open = /booking_open/;
  const stays = /still_sending/;
  // LMS may have finished a slow sending by then, and the agenda shows the visit.
  const slow = /booking_open|visit_exists/;
  const ends: [Partial<Scenario>, number, RegExp, RegExp][] = [
    [{ lost: true }, 1, /opened its page for a confirmed visit, so do not send it again/, open], [{ bookingTrick: "send refused" }, 1, /opened its error page/, open], [{ bookingTrick: "send dead" }, 1, /may still be sending/, stays],
    [{ bookingTrick: "send asks" }, 1, /needs you/, stays], [{ bookingTrick: "send error" }, 1, /UNKNOWN/, open], [{ bookingTrick: "send off" }, 0, /did NOT press the last button[^]*only if somebody pressed that button/, open],
    [{ bookingTrick: "silent sending", sendDelay: 9_000 }, 1, /may still be sending/, slow], [{ bookingTrick: "slot stays", sendDelay: 9_000 }, 1, /may still be sending/, slow],
  ];
  for (const part of [0, 1, 2]) test(`whatever LMS does after the press, it is never pressed twice and never said to be not booked (${part + 1} of 3)`, () => sending(async (w) => {
    for (const [change, presses, why, next] of ends.filter((_, i) => i % 3 === part)) {
      const normal = { bookingTrick: "" as const, lost: false, sendDelay: 100, booked: [], userSends: false };
      Object.assign(w.portal.scenario, normal, change);
      w.portal.clicks.length = 0;
      const b = await handedOver(w);
      await b.type("yes");
      const r = await b.done;
      unknown(r);
      assert.match(r.err, why, JSON.stringify(change));
      assert.equal(pressed(w), presses, JSON.stringify(change));
      assert.ok(existsSync(mark(w)));
      // Not even if the same command comes again.
      await raw(w, SEND);
      assert.equal(pressed(w), presses, JSON.stringify(change));
      assert.match(await raw(w, `book ${SLOT.join(" ")}`), next, JSON.stringify(change));
      assert.ok(!w.portal.clicks.includes("Continuar"));
      // A page that hangs is the person's to leave.
      w.portal.scenario.userSends = "leaves";
      await sleep(400);
      rmSync(mark(w), { force: true });
    }
  }));

  test("nothing is pressed when another person's record, another page or no slot is on screen by then", () => sending(async (w) => {
    const again = async (change: Partial<Scenario>) => {
      Object.assign(w.portal.scenario, { userSends: false, booked: [] });
      rmSync(mark(w), { force: true });
      assert.equal((await w.run("slots")).code, 0);
      const b = await handedOver(w);
      Object.assign(w.portal.scenario, change);
      await sleep(600);
      w.portal.hits.length = w.portal.clicks.length = 0;
      await b.type("yes");
      return b.done;
    };
    // The person is looking for another hour. That page is theirs.
    const moved = await again({ userSends: "changes" });
    unknown(moved);
    assert.match(moved.err, /did NOT press the last button/);
    assert.deepEqual([w.portal.clicks, w.portal.hits], [[], []]); // Not even the profile menu was opened.
    // The person pressed the button, and types yes too.
    const both = await again({ userSends: true });
    assert.equal(both.code, 0, both.err);
    assert.deepEqual([pressed(w), w.portal.scenario.booked], [0, [["2033-01-05", "11:10"]]]);
    const swapped = await again({ userSends: "swaps" });
    unknown(swapped);
    assert.match(swapped.err, /not the person you confirmed/);
    // And that slot is off the screen.
    w.portal.scenario.userSends = true;
    await sleep(700);
    assert.deepEqual([pressed(w), w.portal.scenario.booked], [0, []]);
  }, { watchMenu: true }));

  test("the person's own press is the one press, also when LMS shows nothing or the tool is about to press", () => sending(async (w) => {
    for (const [userSends, bookingTrick, answer] of [[true, "slot stays", ""], [true, "slot stays", "yes"], ["during the check", "slot stays", "yes"], ["during the check", "", "yes"]] as const) {
      const which = JSON.stringify([userSends, bookingTrick, answer]);
      Object.assign(w.portal.scenario, { userSends: false, bookingTrick, booked: [] });
      w.portal.clicks.length = 0;
      const b = await handedOver(w);
      w.portal.scenario.userSends = userSends;
      await sleep(400);
      await b.type(answer);
      const r = await b.done;
      assert.equal(r.code, 0, which + r.err);
      assert.deepEqual([pressed(w), w.portal.clicks.filter((c) => c === "sent by the user").length, w.portal.scenario.booked], [0, 1, [["2033-01-05", "11:10"]]], which);
    }
    // Ctrl-C before the tool's own press takes the slot off the screen. Not this one: LMS is sending it, and the tool still knows which one it is.
    Object.assign(w.portal.scenario, { userSends: false, booked: [] });
    w.portal.clicks.length = 0;
    const b = await handedOver(w);
    w.portal.scenario.userSends = "during a slow check";
    await sleep(400);
    await b.type("yes");
    await until(() => w.portal.clicks.includes("Enviar sol·licitud"));
    b.child.kill("SIGINT");
    unknown(await b.done);
    assert.match(await raw(w, "book check"), /"visit":\["Dimecres 5 de gener, 2033 · 11:10h"/);
    assert.equal(pressed(w), 0);
  }, { sendDelay: 3_000 }));

  test("a yes typed before the question is no answer, and what LMS said is not lost when its agenda fails", () => sending(async (w) => {
    const b = book(w);
    await b.type("yes");
    await b.sees(ENTER);
    await sleep(1_500);
    assert.doesNotMatch(b.text, /Booking it/);
    await b.type("yes");
    await until(() => w.portal.clicks.includes("sent by the tool"));
    w.portal.scenario.error = true;
    const r = await b.done;
    unknown(r);
    assert.match(r.err, /opened its page for a confirmed visit, so do not send it again/);
  }));

  test("in a real terminal, a yes without Enter before the question is no answer either", () => sending(async (w) => {
    const b = new Login(w, w.inTerminal("book", ...SLOT));
    await b.sees("Preparing the booking");
    b.child.stdin!.write("yes");
    await b.sees(ENTER);
    await sleep(500);
    b.child.stdin!.write("\r");
    await b.sees("NOT BOOKED");
    b.child.stdin!.end();
    await b.done;
    // Ctrl-C is a no, also in the moment before the question.
    const c = new Login(w, w.inTerminal("book", ...SLOT));
    await new Promise<void>((seen) => { c.child.stdout!.on("data", () => { if (c.text.includes("60 minutes after login")) seen(); }); });
    await sleep(40);
    c.child.stdin!.write("\x03");
    await c.sees("NOT BOOKED");
    c.child.stdin!.end();
    await c.done;
    assert.equal(pressed(w), 0);
  }));

  test("a no is not booked, for certain, and that slot can no longer be sent", () => sending(async (w) => {
    for (const answer of ["no", "N", ""]) {
      const b = await handedOver(w);
      await b.type(answer);
      const r = await b.done;
      assert.equal(r.code, 15, r.err);
      assert.match(r.out, /\nNOT BOOKED\. The last button was not pressed, and the tool has left that page\. To choose another visit: [^\n]* book\n$/);
      assert.doesNotMatch(r.err, /UNKNOWN/);
      assert.ok(!existsSync(mark(w)));
      assert.match((await w.run("inspect", "page")).out, /"Agenda"/);
      w.portal.scenario.userSends = true;
      await sleep(700);
      assert.deepEqual([w.portal.clicks.includes("Enviar sol·licitud"), w.portal.scenario.booked], [false, []]);
      w.portal.scenario.userSends = false;
    }
    assert.equal(await raw(w, "book drop"), '{"ok":true,"data":false}');
    // Somebody pressed it, LMS sends it slowly, and the agenda does not show it.
    const b = await handedOver(w);
    Object.assign(w.portal.scenario, { userSends: true, lost: true });
    await until(() => w.portal.clicks.includes("Enviar sol·licitud"));
    await b.type("no");
    unknown(await b.done);
    assert.ok(w.portal.clicks.includes("sent by the user"));
    assert.ok(existsSync(mark(w)));
    // The same slot is sent from another tab, and this page knows nothing of it.
    rmSync(mark(w));
    Object.assign(w.portal.scenario, { userSends: false, lost: false, booked: [] });
    const c = await handedOver(w);
    w.portal.scenario.userSends = "in another tab";
    await until(() => w.portal.scenario.booked.length > 0);
    await sleep(700);
    await raw(w, SEND); // Not even after a yes.
    await c.type("no");
    unknown(await c.done);
    assert.ok(existsSync(mark(w)));
    assert.equal(pressed(w), 0);
  }, { sendDelay: 2_500 }));

  test("a request that LMS is still sending stays on screen", () => sending(async (w) => {
    await w.run("slots", "2");
    w.portal.scenario.userSends = true;
    await until(() => w.portal.clicks.includes("Enviar sol·licitud"));
    failed(await w.run("meds"), 37);
    await until(() => w.portal.clicks.includes("sent by the user"));
  }, { proposal: "request", bookingTrick: "slot stays", sendDelay: 9_000 }));

  test("Ctrl-C while LMS sends is unknown, and does not stop LMS", () => sending(async (w) => {
    const b = await handedOver(w);
    await b.type("yes");
    await until(() => pressed(w) === 1);
    b.child.kill("SIGINT");
    unknown(await b.done);
    await until(() => w.portal.clicks.includes("sent by the tool"));
    assert.deepEqual(w.portal.scenario.booked, [["2033-01-05", "11:10"]]);
    // The next look at the agenda finds it, without another press.
    assert.match(await raw(w, SEND), /"visit":\["Dimecres 5 de gener, 2033 · 11:10h"/);
    assert.equal(pressed(w), 1);
    assert.ok(!existsSync(mark(w)));
  }, { sendDelay: 2_500 }));
});
