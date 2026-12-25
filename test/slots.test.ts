import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { SECRET } from "./portal.ts";
import { CONTROL, failed, session, sleep, until } from "./harness.ts";

const FEVER = { ca: "Febre", es: "Fiebre" };
/** What the tool presses to see the first day, and to leave again. The proposal is in LMS's history twice after its calendar. */
const words = (lang: "ca" | "es") => (lang === "ca" ? { change: "Canviar la data i l'hora", back: "Tornar", discard: "Tornar sense desar", leave: "Sortir", next: "Setmana següent" } : { change: "Cambiar la fecha y la hora", back: "Volver", discard: "Volver sin guardar", leave: "Salir", next: "Semana siguiente" });
const there = (lang: "ca" | "es") => ["request", `reason ${FEVER[lang]}`, words(lang).change];
const out = (lang: "ca" | "es") => { const w = words(lang); return [w.back, w.discard, w.leave, w.leave, w.leave, w.leave]; };

/** Every step ends with the same proof: nothing was pressed that sends, books or answers, and no booking page was opened by its address. */
const steps = (run: Parameters<typeof session>[0], first: Parameters<typeof session>[1] = {}) => session((go, w) => run(async (change, ...args) => {
  const result = await go(change, ...args);
  assert.deepEqual(w.portal.clicks.filter((c) => /^(BOOK|DISABLED|Seleccionar|hour|\d|Acced|Accep|Sol·licitar|Solicitar|Contin|CENTRE|PRESSED)|igual/.test(c)), [], JSON.stringify(change));
  assert.ok(!w.portal.hits.some((h) => h.includes("/solicitud")));
  assert.ok(!(result.out + result.err).includes(SECRET.phone));
  return result;
}, w), first);

describe("free slots", { concurrency: 3 }, () => {
  test("the reasons are numbered by section with their kind, in Catalan and Spanish, and none is opened", () => steps(async (go, w) => {
    for (const lang of ["ca", "es"] as const) {
      const r = await go({ lang, campaign: true }, "slots", "--json");
      assert.equal(r.code, 0, r.err);
      const { items, limits, lmsNotices, ...rest } = JSON.parse(r.out);
      assert.deepEqual({ ...rest, readAt: "", meaning: "" }, { schemaVersion: 1, source: "La Meva Salut", kind: "bookingReasons", readAt: "", person: SECRET.person, representedBy: null, outcome: "reasons", meaning: "" });
      assert.match(lmsNotices[0], lang === "ca" ? /^Recorda que aquest canal no és per a urgències\. .*061/ : /^Recuerda que este canal no es para urgencias\. .*061/);
      assert.match(limits.join(), /^This is not for emergencies[^]*not what your centre offers/);
      assert.deepEqual(items.map((i: { number: number }) => i.number), Array.from({ length: 17 }, (_, i) => i + 1));
      const kinds = (kind: string | null) => items.filter((i: { kind: string }) => i.kind === kind).map((i: { number: number }) => i.number);
      assert.deepEqual([kinds("asks_questions_first"), kinds("other_list"), kinds("request_only"), kinds("slots"), kinds(null)], [[1], [9, 11, 15, 17], [16], [2, 3, 4, 5, 6, 7, 8, 10, 12, 13, 14], []]);
      assert.deepEqual(items[2], { number: 3, section: lang === "ca" ? "Símptomes i cures" : "Síntomas y curas", title: FEVER[lang], kind: "slots" });
      assert.deepEqual(w.portal.clicks, ["request"]);
    }
    const { out: text } = await go({}, "slots");
    assert.match(text, /\nSímptomes i cures\n {4}1\. Símptomes gripals\n[^]*\nMedicació i vacunes\n {4}8\. Vacunes i altres immunitzacions {2}\[only in the window: opens another list\]\n[^]*\n {3}15\. Atenció de la salut sexual i reproductiva {2}\[only in the window: a written request, no hours\]\n[^]*La Meva Salut says: Recorda que aquest canal no és per a urgències/);
    assert.doesNotMatch(text, /agenda/);
    // LMS's assistant is never listed. It takes the place of "Altres motius".
    const helped = JSON.parse((await go({ assistant: true }, "slots", "--json")).out);
    assert.deepEqual([helped.items.length, helped.items[14].title], [15, "Atenció de la salut sexual i reproductiva"]);
    assert.doesNotMatch(JSON.stringify(helped.items), /ssistent/);
    // A reason the tool does not know gets no kind.
    const renamed = JSON.parse((await go({ bookingTrick: "renamed" }, "slots", "--json")).out);
    assert.deepEqual([renamed.items[1].title, renamed.items[1].kind], ["Febre alta", null]);
  }));

  test("the first slot and the hours of its day, in Catalan and Spanish, and every page is left again", () => steps(async (go, w) => {
    for (const lang of ["ca", "es"] as const) {
      assert.equal((await go({ lang }, "slots")).code, 0);
      const r = await go({ lang }, "slots", "2", "--json");
      assert.equal(r.code, 0, r.err);
      assert.match(r.err, /^This is not for emergencies[^\n]*112[^\n]*\nLa Meva Salut will receive the reason you chose/);
      const { reason, proposal, day, limits, ...rest } = JSON.parse(r.out);
      assert.deepEqual([rest.kind, rest.outcome, rest.items], ["freeSlots", "slots", undefined]);
      assert.deepEqual(reason, { number: 2, section: lang === "ca" ? "Símptomes i cures" : "Síntomas y curas", title: FEVER[lang], kind: "slots" });
      assert.deepEqual(proposal, {
        date: "2032-12-29", time: "09:30", dateText: "Dimecres 29 de desembre, 2032", modality: "presencial", professional: `${SECRET.professional} - ${lang === "ca" ? "Metge/essa" : "Médico/a"}`,
        service: lang === "ca" ? "Medicina de família" : "Medicina de familia", centre: SECRET.centre, place: SECRET.address, notFound: [],
      });
      assert.deepEqual(day, { date: "2032-12-29", shown: "hours", hours: ["09:30", "10:15", "12:00"] });
      assert.match(limits.join(), /not reserved\. It can be gone a minute later[^]*cannot tell which/);
      assert.doesNotMatch(limits.join(), /could not leave/);
      assert.deepEqual(w.portal.clicks, [...there(lang), ...out(lang)]);
    }
    await go({}, "slots");
    const { out: text } = await go({}, "slots", "2");
    assert.match(text, /\nReason 2: Febre\n\nLa Meva Salut proposes a free slot\. Nothing is reserved or booked\.\n\nFirst free slot\n {3}Date +2032-12-29 \(Dimecres 29 de desembre, 2032\)\n {3}Time +09:30\n[^]*\nFree hours on 2032-12-29\n {3}09:30 {2}10:15 {2}12:00\n/);
  }));

  test("a visit by phone or at home: no place is missing, and the phone number is printed nowhere", () => steps(async (go) => {
    await go({ lang: "es" }, "slots");
    assert.match((await go({ lang: "es" }, "slots", "12")).out, /La Meva Salut says: La baja laboral no se puede solicitar por este canal/);
    for (const [lang, proposal, kind] of [["es", "phone", "telefónica"], ["es", "home", "domiciliaria"], ["ca", "phone", "telefònica"], ["ca", "home", "domiciliària"]] as const)
      for (const args of [["slots", "2"], ["slots", "2", "--json"]]) {
        if (args.length === 2) await go({ lang }, "slots");
        const r = await go({ lang, proposal }, ...args);
        assert.equal(r.code, 0, r.err);
        assert.match(r.out, new RegExp(kind));
        assert.doesNotMatch(r.out, /not found on the page|"notFound": \[\n|987/);
      }
    // The notice about sick leave is LMS's own, and is passed on.
    const leave = await go({}, "slots", "12");
    assert.match(leave.out, /La Meva Salut says: La baixa laboral no es pot sol·licitar per aquest canal/);
    const bare = JSON.parse((await go({ missingRow: true }, "slots", "2", "--json")).out).proposal;
    assert.deepEqual([bare.place, bare.service, bare.professional, bare.notFound], [null, null, null, ["place", "professional", "service"]]);
    assert.deepEqual(JSON.parse((await go({ bookingTrick: "no centre" }, "slots", "2", "--json")).out).proposal.notFound, ["centre"]);
  }));

  test("the hours of a given day: same week, next year, four weeks on, and no further", () => steps(async (go, w) => {
    await go({}, "slots");
    const ask = async (day: string, change = {}) => {
      const r = await go(change, "slots", "2", day, "--json");
      assert.equal(r.code, 0, r.err);
      const { meaning, ...found } = JSON.parse(r.out).day;
      return { ...found, meaning, weeks: w.portal.clicks.filter((c) => c === "Setmana següent").length, days: w.portal.clicks.filter((c) => c.startsWith("day ")) };
    };
    const hours = (date: string, list: string[], weeks: number, days: string[]) => ({ date, shown: "hours", hours: list, meaning: undefined, weeks, days });
    assert.deepEqual(await ask("2032-12-31"), hours("2032-12-31", ["08:45"], 0, ["day 2032-12-31"]));
    assert.deepEqual(await ask("2033-01-05"), hours("2033-01-05", ["11:00", "11:10"], 1, [])); // LMS chooses the first day that has hours.
    assert.deepEqual(await ask("2033-01-28"), hours("2033-01-28", ["17:00"], 4, ["day 2033-01-28"]));
    for (const day of ["2033-01-31", "2032-12-28"]) {
      const { shown, meaning } = await ask(day);
      assert.deepEqual([shown, w.portal.clicks.includes("Canviar la data i l'hora")], ["outside", false]);
      assert.match(meaning, /did not look at this day/);
    }
  }));

  test("a day without hours is never called full, and the hours of another week are never shown", () => steps(async (go, w) => {
    await go({}, "slots");
    // Nothing is free in that week. The hours of the week before stay on screen.
    const stale = await go({}, "slots", "2", "2033-01-12", "--json");
    const { day } = JSON.parse(stale.out);
    assert.deepEqual([day.shown, day.hours], ["closed", []]);
    assert.match(day.meaning, /does NOT mean that it is full\. La Meva Salut shows the same when something fails/);
    assert.doesNotMatch(stale.out, /11:00/);
    // The day before has hours, and LMS chooses that one.
    assert.deepEqual(JSON.parse((await go({}, "slots", "2", "2033-01-06", "--json")).out).day.hours, []);
    // Its answers are so slow that the day still looks free, and is pressed.
    const slow = await go({ weekDelay: 2_600 }, "slots", "2", "2033-01-14");
    assert.equal(slow.code, 0, slow.err);
    assert.ok(w.portal.clicks.includes("day 2033-01-14"));
    assert.match(slow.out, /\nHours on 2033-01-14\n {3}La Meva Salut shows no hours for this day\. La Meva Salut shows the same when something fails on its side/);
    assert.doesNotMatch(slow.out, /no free|11:00|is full/);
    assert.equal((await go({ hourDelay: 2_600, proposalDelay: 2_600 }, "slots", "2")).code, 0);
    await go({ lang: "es" }, "slots");
    assert.match((await go({ lang: "es", weekDelay: 2_600 }, "slots", "2", "2033-01-14")).out, /shows no hours for this day/);
    failed(await go({ lang: "es", bookingTrick: "hours error" }, "slots", "2"), 10);
  }));

  test("each other answer has its own outcome, in Catalan and Spanish", () => steps(async (go, w) => {
    for (const lang of ["ca", "es"] as const) {
      await go({ lang }, "slots");
      for (const [proposal, outcome, said, left] of [
        ["none", "none_online", /has no appointments online[^]*not certain[^]*says: (Ara mateix no hi ha cites|Ahora mismo no hay citas) disponib/, true],
        ["unavailable", "professional_unavailable", /not certain[^]*says: No (es pot tramitar|se puede tramitar)/, true],
        ["too many", "too_many_pending", /too many appointments[^]*says: (Es podrà|Se podrá) crear/, true],
        ["too many later", "too_many_pending", /too many appointments/, true],
        ["request", "callback_or_request_only", /only takes a written request/, false],
        ["document", "document_request", /request for a document/, false],
      ] as const) {
        // One language is read as text, the other as JSON.
        const r = await go({ lang, proposal }, "slots", "2", ...(lang === "ca" ? [] : ["--json"]));
        assert.equal(r.code, 0, `${proposal}: ${r.err}`);
        if (lang === "ca") assert.match(r.out, said);
        else {
          const { outcome: got, meaning, lmsNotices, proposal: none, day } = JSON.parse(r.out);
          assert.deepEqual([got, none, day], [outcome, null, null]);
          assert.match([meaning, ...lmsNotices.map((n: string) => `says: ${n}`)].join(" "), said);
        }
        assert.doesNotMatch(r.out, /proposes a free slot|could not leave|First free slot/);
        assert.equal(w.portal.clicks.at(-1) === words(lang).leave, left, proposal);
      }
    }
  }));

  test("a reason that does not lead straight to a slot is not opened", () => steps(async (go, w) => {
    await go({ campaign: true }, "slots");
    for (const [number, outcome] of [["1", "asks_questions_first"], ["9", "other_list"], ["16", "callback_or_request_only"], ["17", "other_list"]] as const) {
      const r = await go({ campaign: true }, "slots", number, "--json");
      assert.equal(r.code, 0, r.err);
      const { outcome: got, proposal, day } = JSON.parse(r.out);
      assert.deepEqual([got, proposal, day, w.portal.clicks], [outcome, null, null, ["request"]]);
    }
    await go({ bookingTrick: "renamed" }, "slots");
    assert.equal(JSON.parse((await go({ bookingTrick: "renamed" }, "slots", "2", "--json")).out).outcome, "unknown_reason");
    assert.deepEqual(w.portal.clicks, ["request"]);
    const old = await go({ bookingTrick: "old page" }, "slots", "2");
    assert.match(old.out, /old booking page now[^]*does NOT mean there are no slots/);
    assert.match((await go({ bookingTrick: "old page" }, "slots")).out, /old booking page now/);
  }));

  test("without its button in the agenda, LMS's own menu and card lead to the same page", () => steps(async (go, w) => {
    for (const lang of ["ca", "es"] as const) {
      const r = await go({ lang, booking: false }, "slots", "--json");
      assert.equal(r.code, 0, r.err);
      assert.equal(JSON.parse(r.out).items.length, 16);
      const day = await go({ lang, booking: false }, "slots", "2");
      assert.match(day.out, /\nFirst free slot\n[^]*\nFree hours on 2032-12-29\n/);
      assert.deepEqual(w.portal.clicks.slice(0, 2), ["request", `reason ${FEVER[lang]}`]);
      // On an older account, that page belongs to another application.
      const older = await go({ lang, older: true }, "slots");
      assert.equal(older.code, 0, older.err);
      assert.match(older.out, /old booking page now[^]*does NOT mean there are no slots/);
      assert.deepEqual(w.portal.clicks, ["request"]);
    }
  }));

  test("a number belongs to the list last shown", () => steps(async (go, w) => {
    failed(await go({}, "slots", "2"), 22);
    assert.equal((await go({}, "slots")).code, 0);
    failed(await go({ campaign: true }, "slots", "2"), 22); // One more reason on top.
    failed(await go({ lang: "es" }, "slots", "2"), 22);
    const none = await go({}, "slots", "17");
    failed(none, 30);
    assert.match(none.err, /lists 16, numbered from 1/);
    assert.deepEqual(w.portal.clicks, ["request"]);
  }));

  test("questions, unknown messages, windows and pages stop the tool", () => steps(async (go, w) => {
    await go({}, "slots");
    for (const bookingTrick of ["strange message", "question", "must write", "dialog", "leaves"] as const) {
      w.portal.hits.length = 0;
      failed(await go({ bookingTrick }, "slots", "2"), 7);
      assert.deepEqual(w.portal.clicks, ["request", "reason Febre"], bookingTrick);
      assert.equal(w.portal.hits.filter((h) => h.endsWith("/agenda")).length, 1, bookingTrick); // The person must see it, so the tool does not go back there.
    }
    // What was read stays true if the page cannot be left. It is said.
    const stays = await go({ bookingTrick: "no way out" }, "slots", "2");
    assert.equal(stays.code, 0, stays.err);
    assert.match(stays.out, /09:30 {2}10:15[^]*Note: The tool could not leave the booking page by itself\. It sent nothing/);
    failed(await go({ bookingTrick: "calendar message" }, "slots", "2"), 7);
    failed(await go({ bookingTrick: "check" }, "slots", "2"), 7);
    const stopped = await go({ bookingTrick: "strange message" }, "slots", "2");
    assert.match(stopped.err, /112/);
    assert.match(stopped.err, /a slot is on screen that you did not choose, do not send it/);
    failed(await go({ bookingTrick: "calendar error" }, "slots", "2"), 10);
    failed(await go({ bookingTrick: "other failure", proposal: "too many" }, "slots", "2"), 10);
    failed(await go({ dialog: true }, "slots"), 7);
    failed(await go({ captcha: true }, "slots"), 7);
    failed(await go({ bookingTrick: "expired" }, "slots", "2"), 4);
  }));

  test("failures and changed pages never look like an answer", () => steps(async (go, w) => {
    await go({}, "slots");
    for (const bookingTrick of ["other h1", "other section", "bare section", "other label"] as const) failed(await go({ bookingTrick }, "slots"), 8);
    failed(await go({ bookingTrick: "no list" }, "slots"), 10);
    // LMS proposes a slot of its own at once. If the tool stops there, nobody asked for that slot and nobody may send it by mistake.
    const nothingToSend = async (why: string) => {
      w.portal.scenario.userSends = true;
      await sleep(700);
      assert.deepEqual(w.portal.scenario.booked, [], why);
    };
    for (const bookingTrick of ["wrong title", "no ids", "no date", "short week", "bad hour"] as const) {
      failed(await go({ bookingTrick, booked: [] }, "slots", "2"), 8);
      await nothingToSend(bookingTrick);
    }
    Object.assign(w.portal.scenario, { bookingTrick: "", userSends: false });
    w.portal.clicks.length = 0;
    const stopped = w.spawn("slots", "2");
    await until(() => w.portal.clicks.includes("reason Febre"));
    await sleep(600);
    stopped.kill("SIGINT");
    await sleep(1_000);
    await nothingToSend("Ctrl-C");
    failed(await go({ bookingTrick: "deaf day" }, "slots", "2", "2032-12-31"), 8);
    failed(await go({ bookingTrick: "hours error" }, "slots", "2"), 10);
    failed(await go({ proposal: "error" }, "slots", "2"), 10);
    failed(await go({ error: true }, "slots"), 10);
    failed(await go({ proposalDelay: 60_000 }, "slots", "2"), 10);
    const none = await go({ booking: false, bookingTrick: "no card" }, "slots");
    failed(none, 26);
    assert.match(none.err, /may not offer online booking/);
    // Also when LMS does not answer: the way back to the agenda must not wait for it.
    await go({}, "slots");
    w.portal.clicks.length = 0;
    const unanswered = w.spawn("slots", "2");
    await until(() => w.portal.clicks.includes("reason Febre"));
    await sleep(600);
    w.portal.scenario.stalled = true;
    unanswered.kill("SIGINT");
    await sleep(1_000);
    await nothingToSend("Ctrl-C, no answer");
  }));

  test("another person's record is never shown, and page text stays text", () => steps(async (go) => {
    await go({}, "slots");
    for (const args of [["slots", "2"], ["slots", "2", "--json"]]) {
      const r = await go({ hostile: true }, ...args);
      assert.equal(r.code, 0, r.err);
      assert.ok(r.out.includes(SECRET.address));
      assert.doesNotMatch(r.out, CONTROL);
    }
    failed(await go({ hostile: true, swapAtBooking: "list" }, "slots"), 6);
    for (const swapAtBooking of ["list", "proposal", "calendar"] as const) failed(await go({ hostile: true, swapAtBooking }, "slots", "2"), 6);
    failed(await go({ hostile: true, swapAtBooking: "proposal", proposal: "none" }, "slots", "2"), 6);
  }, { hostile: true }));

  test("only a working day from today on is accepted", () => session(async (go, w) => {
    const before = w.portal.hits.length;
    for (const args of [["0"], ["2", "2033-02-29"], ["2", "2020-01-31"], ["2", "2033-01-01"], ["2", "2033-01-02"], ["2", "2033-1-3"], ["2", "2033-01-03", "09:30"], ["2", "3"], ["100"], ["--from", "2033-01-03"]])
      assert.deepEqual(await go({}, "slots", ...args), { code: 2, out: "", err: "salud: Unknown command, or a day that is not accepted. Write a day as YYYY-MM-DD: Monday to Friday from today on for slots and book, 1990-01-01 up to today for reports. Run: node test/cli-entry.ts help\n" }, args.join(" "));
    assert.equal(w.portal.hits.length, before);
  }));
});
