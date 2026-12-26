import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { describe, test } from "node:test";
import { type Scenario, SECRET } from "./portal.ts";
import { failed, Login, raw, session, sleep, until, World } from "./harness.ts";

const older = { older: true } as const;
const ENTER = "Type the whole word yes to book it, or no to stop:";
const DOCTOR = "Visita presencial amb el/la metge/ssa de família";
const SOCIAL = "Cita amb el/la treballador/a social";
const mark = (w: World) => `${w.base}/booking`;
/** Whether a page of that site is still open, or also in front. A tab behind another one gives a sign only once a second. */
async function siteOpen(w: World, sign: "alive" | "front" = "alive"): Promise<boolean> {
  await sleep(200);
  const from = Date.now();
  await sleep(1_500);
  return w.portal[sign] > from;
}
/** What no command may ever print, and the tool may never press there. */
function clean(w: World, sends = 0) {
  for (const secret of [SECRET.cip, SECRET.phone, SECRET.token, SECRET.password, SECRET.comment]) assert.ok(!w.printed.includes(secret), secret);
  assert.deepEqual(w.portal.clicks.filter((c) => /^SITE|dead/.test(c)), Array(sends).fill("SITE SEND"));
}
async function world(steps: (w: World) => Promise<void>, scenario: Partial<Scenario> = {}, ...more: [Parameters<typeof World.create>[1]?]) {
  const w = await World.create({ ...older, ...scenario }, ...more);
  try {
    await w.login();
    const list = await w.run("slots");
    assert.equal(list.code, 0, list.err);
    w.portal.clicks.length = 0;
    await steps(w);
  } finally { await w.close(); }
}
/** Goes as far as the slot being on screen, with the question. */
async function asked(w: World, ...slot: string[]): Promise<Login> {
  const b = new Login(w, w.spawn("book", ...(slot.length ? slot : ["6", "2033-01-07", "12:00"])));
  await b.sees(ENTER);
  return b;
}
const does = async (w: World, siteUser: Scenario["siteUser"]) => { w.portal.scenario.siteUser = siteUser; await sleep(700); };
const unknown = (r: { code: number | null; out: string; err: string }) => {
  assert.equal(r.code, 34, r.err);
  assert.match(r.err, /UNKNOWN: the tool cannot tell whether the visit is booked\. This does NOT mean that it is not\./);
  assert.doesNotMatch(r.out + r.err, /BOOKED:|NOT BOOKED\./);
};

describe("the older booking site", { concurrency: 3 }, () => {
  for (const [siteLook, lang, ward] of [[1, "ca", false], [2, "es", true], [3, "ca", false]] as const)
    test(`the whole way in look ${siteLook}, in ${lang}: the reasons, the free days, one slot, and a yes that books exactly that`, async () => {
      const es = lang === "es";
      const [access, title] = es ? ["Acceder", "Visita presencial con el/la médico/a de familia"] : ["Accedir", DOCTOR];
      await world(async (w) => {
        const run = async (...args: string[]) => { w.portal.clicks.length = 0; const r = await w.run(...args); assert.equal(r.code, 0, r.err); assert.equal(await siteOpen(w), false); return r.out; };
        const names = es
          ? ["Seguimiento de un problema de salud crónico", "Cura de una herida o llaga", "Administración de medicación inyectable", "Cita con el/la trabajador/a social", "Cita con el/la odontólogo/a", title, "Visita presencial con el/la enfermero/a"]
          : ["Seguiment d'un problema de salut crònic", "Cura d'una ferida o nafra", "Administració de medicació injectable", SOCIAL, "Cita amb l'odontòleg/òloga", title, "Visita presencial amb el/la infermer/a"];
        const list = JSON.parse(await run("slots", "--json"));
        assert.deepEqual([list.kind, list.outcome, list.person, list.items], ["bookingReasons", "reasons", ward ? SECRET.child : SECRET.person, names.map((name, i) => ({ number: i + 1, section: "", title: name, kind: "slots" }))]);
        assert.deepEqual(w.portal.clicks, [access]);

        const first = await run("slots", "6");
        assert.match(first, new RegExp(`\\nReason 6: ${title}\\n\\nFree days and hours on the booking site of your centre\\. Nothing is reserved or booked\\.\\n\\nFree hours on 2033-01-04 \\(Tuesday\\)\\n {3}09:30 {2}10:10\\n\\nOther free days in January 2033\\n {3}Fri 2033-01-07\\n\\nNote`));
        assert.deepEqual(w.portal.clicks, [access, `site ${title}`, ...(siteLook === 2 ? ["site day 2033-01-04"] : [])]);

        // A day of the next month.
        const other = JSON.parse(await run("slots", "6", "2/2/2033", "--json"));
        assert.deepEqual([other.outcome, other.day, other.freeDays, other.proposal], ["slots", { date: "2033-02-02", shown: "hours", hours: ["11:20", "16:45"] }, ["2033-02-02"], { date: "2033-02-02", time: "11:20", dateText: "", modality: null, professional: null, service: null, centre: SECRET.centre, place: null, notFound: [] }]);
        const way = [access, `site ${title}`, "site month 2033-02", "site day 2033-02-02"];
        assert.deepEqual(w.portal.clicks, way);

        w.portal.clicks.length = 0;
        const b = await asked(w, "6", "2033-02-02", "16:45");
        assert.match(b.text, new RegExp(`Reason 6: ${title}\\n[^]*Ready to book\\n {3}Date +2033-02-02 \\(Wednesday\\)\\n {3}Time +16:45\\n {3}Professional +this site gives the name only after booking\\n {3}Centre +${SECRET.centre}\\n[^]*NOTHING IS BOOKED YET\\.\\n- FIRST write why you want the visit: in the Chrome window, in the empty box of the booking page[^]*presses «Sol·licitar»`));
        const ready = [access, "site visits", ...way, "site hour 16:45"];
        assert.deepEqual(w.portal.clicks, ready);
        await does(w, "writes");
        await b.type("yes");
        const r = await b.done;
        assert.equal(r.code, 0, r.err);
        assert.match(r.out, new RegExp(`\\nBOOKED: the booking site now lists a visit on 2033-02-02 at 16:45 that was not there before\\.\\n {3}${title}\\n {3}Cita presencial\\n {3}${es ? "Miércoles, 02 de febrero de 2033 a las" : "Dimecres, 02 de febrer de 2033 a les"} 16:45 h\\n[^]*${SECRET.professional}[^]*${SECRET.centre}\\n[^]*333\\n[^\\n]* appointments may not show it\\.[^\\n]*\\n$`));
        assert.deepEqual(w.portal.clicks, [...ready, "SITE SEND", access, "site visits"]);
        assert.deepEqual(w.portal.scenario.siteVisits, [["2033-02-02", "16:45", title]]);
        assert.equal(existsSync(mark(w)), false);
        assert.equal(await siteOpen(w), false);

        // The same slot a second time, and then something else in LMS's own tab.
        w.portal.clicks.length = 0;
        failed(await w.run("book", "6", "2033-02-02", "16:45"), 33);
        assert.deepEqual(w.portal.clicks, [access, "site visits"]);
        clean(w);
        assert.equal((await w.run("meds")).code, 0);
      }, { siteLook, lang, ward, hourDelay: 400 });
    });

  test("answers that are not a slot say so, and none is taken for another", () => session(async (go, w) => {
    await go({}, "slots");
    const says = async (change: Partial<Scenario>, args: string[], outcome: string, text: RegExp) => {
      const r = await go(change, "slots", ...args);
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, text);
      assert.equal(JSON.parse((await go(change, "slots", ...args, "--json")).out).outcome, outcome);
      clean(w);
    };
    await says({ siteTrick: "already" }, ["6"], "has_visit", /already have a visit of this kind[^]*The booking site says: Ja tens una cita presencial programada amb el servei d'infermeria per al dimecres 22 de setembre de 2032 a les 13:00 h/);
    for (const siteFree of [{}, { "2033-01-08": ["10:00"] }] as Scenario["siteFree"][]) await says({ siteFree }, ["6"], "none_online", /shows no day from Monday to Friday that can be chosen[^]*not certain/);
    await says({}, ["6", "2033-01-05"], "slots", /\nHours on 2033-01-05 \(Wednesday\)\n {3}The booking site does not let this day be chosen\. This does NOT mean that it is full\.\n\nOther free days in January 2033\n {3}Tue 2033-01-04 {2}Fri 2033-01-07\n/);
    await says({}, ["6", "2033-04-05"], "slots", /\nHours on 2033-04-05 \(Tuesday\)\n {3}The tool did not get to this day\.[^\n]*«Accedir»[^\n]*\n\nOther free days in February 2033\n {3}Wed 2033-02-02\n/);
    // LMS's button, or that site's first page, comes late. Or there is one reason less.
    await says({ siteTrick: "late app" }, ["6"], "slots", /Free hours on 2033-01-04/);
    await says({ siteTrick: "slow" }, ["6"], "slots", /Free hours on 2033-01-04/);
    failed(await go({ siteTrick: "fewer" }, "slots", "6"), 22);
    const none = await go({}, "slots", "8");
    failed(none, 30);
    assert.match(none.err, /lists 7, numbered from 1/);
    clean(w);
  }, older));

  for (const tricks of [[["no app", 26], ["app error", 10], ["no tab", 10], ["stuck", 10]], [["other host", 39], ["queue", 7], ["signed off", 10]]] as const) test(`what goes wrong on the way to that site is a failure: ${tricks[0]![0]}`, () => session(async (go, w) => {
    for (const [siteTrick, code] of tricks) {
      failed(await go({ siteTrick }, "slots"), code);
      clean(w);
      assert.equal(await siteOpen(w, "front"), code === 39 || code === 7, siteTrick); // Those two are for the person.
      assert.ok(!w.portal.hits.some((h) => h.startsWith("altre.")) || siteTrick !== "stuck");
    }
  }, older));

  test("after something went wrong on the way to that site, the next command works again", () => session(async (go, w) => {
    // LMS opens the tab at once, and it stays empty.
    failed(await go({ siteTrick: "stuck", siteLook: 2 }, "slots"), 10);
    assert.equal((await go({}, "slots")).code, 0);
    assert.equal((await go({}, "meds")).code, 0);
    // Another person's record is open now. That site would open for that person.
    w.portal.clicks.length = 0;
    failed(await go({ swapAtBooking: "list" }, "slots"), 6);
    assert.ok(!w.portal.clicks.includes("Accedir"));
    // Its first page is there, but never stops working: the person can have pressed something on it.
    failed(await go({ siteTrick: "busy first" }, "slots"), 10);
    assert.equal(await siteOpen(w), true);
    failed(await go({}, "slots"), 37);
  }, older));

  test("its first page is known also if it comes late", () => session(async (go, w) => {
    // What else is on it is told in its own words, and never pressed.
    for (const siteTrick of ["", "late words", "late first"] as const) assert.match((await go({ siteTrick }, "slots")).out, /\n +7\. Visita presencial amb el\/la infermer\/a\n[^]*\nNote: That site has more: Dubtes sobre tractament o medicació; Vacunació; Per altres motius, [^\n]*; Sol·licitud de la baixa; [^\n]*; Cita amb la llevadora; [^\n]*\. The tool leaves these out/, siteTrick);
    clean(w);
  }, older));

  test("without its button for the visits that site only tells the free hours, and what the tool needs to know that button is told", () => session(async (go, w) => {
    const nothing = "it books nothing there: it could not check the result";
    const lines = /\ncheck 54: busy no, blank no, popup no, frame no, known yes, link no, reasons yes, [^\n]*, hidden no\nwords: \[cites consultes i gestions\] [^\n]*; lines with other words: more than 5\n$/;
    const usual = await go({}, "slots");
    assert.ok(!usual.out.includes(nothing) && !usual.out.includes("check 54"));
    const list = await go({ siteTrick: "no visits button" }, "slots");
    assert.ok(list.out.includes(nothing));
    assert.match(list.out, lines);
    const hours = await go({ siteTrick: "no visits button" }, "slots", "4");
    assert.match(hours.out, /Free hours on 2033-01-04/);
    assert.ok(hours.out.includes(nothing));
    const r = await go({ siteTrick: "no visits button" }, "book", "4", "2033-01-07", "12:00");
    failed(r, 40);
    assert.match(r.err, lines); // At its end: with those words nothing else needs asking.
    assert.deepEqual([w.portal.clicks, existsSync(mark(w)), await siteOpen(w, "front")], [["Accedir"], false, true]);
    // With a day on that page its words stay there, so its structure is worth asking for.
    assert.match((await go({ siteTrick: "no visits button", siteLook: 2 }, "book", "4", "2033-01-07", "12:00")).err, /\ncheck 54: [^\n]*\nwords: left out, because a day or an hour is on that page\n[^\n]* inspect page\n$/);
    clean(w);
  }, older));

  test("the list of the visits is not believed before it is there, nor if the tool cannot read its days", () => session(async (go, w) => {
    await go({}, "slots");
    const [day, hour] = ["2033-01-07", "12:00"];
    const siteVisits: Scenario["siteVisits"] = [[day, hour, SOCIAL]];
    for (const siteTrick of ["late list", "slow list"] as const) failed(await go({ siteTrick, siteVisits }, "book", "4", day, hour), 33);
    // What is told of it is the same with visits and without.
    for (const siteTrick of ["unread days", "no list"] as const) {
      const r = await go({ siteTrick, siteVisits }, "book", "4", day, hour);
      failed(r, 8);
      assert.match(r.err, /\(check 16\)[^]*\ncheck 16: busy no, blank no, popup no, frame no, link no\n[^\n]* inspect page\n$/, siteTrick);
      assert.deepEqual([w.portal.clicks, existsSync(mark(w))], [["Accedir", "site visits"], false]);
    }
    clean(w);
  }, older));

  test("a list without visits that offers some is no first page", () => world(async (w) => {
    const b = await asked(w, "4", "2033-01-07", "12:00");
    await b.type("yes");
    const r = await b.done;
    assert.equal(r.code, 0, r.err);
    clean(w, 1);
  }, { siteTrick: "offers" }));

  test("a booking works too where that site says it in newer words", () => world(async (w) => {
    const list = JSON.parse((await w.run("slots", "--json")).out).items.map((r: { title: string }) => r.title);
    assert.deepEqual(list.slice(3), ["Cita amb treball social", "Cita amb odontologia", "Cita amb medicina de família", "Demanar visita amb infermeria"]);
    const b = await asked(w, "4", "2033-01-07", "12:00");
    await b.type("yes");
    const r = await b.done;
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /\nBOOKED: [^\n]*\n {3}Cita amb treball social\n/);
    clean(w, 1);
  }, { siteTrick: "other words" }));

  test("the list of the visits is also found behind a row whose words speak of cancelling", () => session(async (go, w) => {
    const [day, hour] = ["2033-01-07", "12:00"];
    for (const [siteLook, lang] of [[1, "ca"], [2, "es"], [3, "ca"]] as const) {
      const site = { siteTrick: "see or cancel", siteLook, lang } as const;
      const list = await go(site, "slots");
      assert.ok(list.code === 0 && !/check 54|Consulta o anul/.test(list.out), list.out + list.err);
      failed(await go({ ...site, siteVisits: [[day, hour, SOCIAL]] }, "book", "4", day, hour), 33); // Read there, and so not booked twice.
    }
    clean(w);
  }, older));

  test("the window stays out of the way, except when the patient must write or asks for it", () => world(async (w) => {
    const away = async () => { await sleep(400); return w.portal.left > 500; };
    const b = await asked(w, "4", "2033-01-07", "12:00"); // Nothing to write.
    assert.equal(await away(), true);
    const shown = await w.run("window");
    assert.deepEqual([shown.code, shown.out], [0, "The Chrome window is in front now. Your next command moves it out of the way again.\n"], shown.err);
    assert.equal(await away(), false);
    await b.type("no");
    assert.equal((await b.done).code, 15);
    const writes = await asked(w);
    assert.equal(await away(), false);
    await does(w, "writes");
    await writes.type("yes");
    assert.equal((await writes.done).code, 0);
    assert.equal(await away(), true); // The last page of that site it was on.
    clean(w, 1);
  }));

  test("an AI does not take the window away from the patient", async () => {
    const w = await World.create({ ...older, siteTrick: "no visits button" });
    try {
      await w.login("yes");
      await w.run("slots");
      failed(await w.run("book", "4", "2033-01-07", "12:00"), 40); // "You can book that visit there yourself, in the Chrome window."
      const away = async () => { w.portal.left = -1; await until(() => w.portal.left !== -1); return w.portal.left > 500; };
      assert.equal(await away(), false);
      // Refused before it opens anything, so that page stays in front and tells where it is.
      assert.match(await raw(w, `ai reports 1-${"0".repeat(16)}`), /"list_changed"/);
      await sleep(500);
      assert.equal(await away(), false);
    } finally { await w.close(); }
  });

  test("two reasons for the same professional are not taken for one another", () => session(async (go, w) => {
    assert.match((await go({ siteTrick: "wrong alike" }, "slots")).out, /\n +4\. Cita amb infermeria\n[^]*\n +7\. Visita presencial amb el\/la infermer\/a\n/);
    const r = await go({ siteTrick: "wrong alike" }, "slots", "4");
    failed(r, 8);
    assert.match(r.err, /\(check 17\)/);
    clean(w);
  }, older));

  test("a page between LMS and the first page of that site is told without a word about the patient, and stays open", () => session(async (go, w) => {
    const between = await go({ siteTrick: "in between" }, "slots");
    failed(between, 8);
    assert.match(between.err, /\(check 14\)[^]*Nothing in them is about you[^\n]*\ncheck 14: busy no, blank no, popup no, frame no, known no, link no, reasons no, [^\n]*, odd no, hidden no\nwords: \[tria un centre per continuar\] \[continuar\]; lines with other words: 1 to 5\n$/);
    assert.equal(await siteOpen(w, "front"), true);
    // Its reasons are there, but closed.
    assert.match((await go({ siteTrick: "hidden" }, "slots")).err, /\ncheck 14: [^\n]*, known no, link yes, [^\n]*, hidden yes\nwords: [^\n]*\[veure les teves cites\][^\n]*\n$/);
    clean(w);
  }, older));

  for (const tricks of [[["blank", 10, false], ["check", 7, true], ["translated", 7, true], ["error page", 10, false]], [["questions", 8, true], ["popup", 7, true], ["wrong reason", 8, true]], [["other name", 6, false], ["no name", 8, true], ["unknown field", 8, true]]] as const) test(`a page of that site that is not as expected stops the tool, and stays open for the person: ${tricks[0][0]}`, () => session(async (go, w) => {
    await go({}, "slots");
    for (const [siteTrick, code, open] of tricks) {
      const r = await go({ siteTrick }, "slots", "6");
      assert.equal(r.code, code, `${siteTrick}: ${r.err}`);
      failed(r, code);
      assert.equal(/\nThis time the tool has booked nothing\.\n/.test(r.err), code !== 6, siteTrick);
      assert.equal(await siteOpen(w, open ? "front" : "alive"), open, siteTrick);
      assert.equal(/\ncheck \d+: \w+ (yes|no), /.test(r.err), !["translated", "error page", "other name"].includes(siteTrick), `${siteTrick}: ${r.err}`);
      if (code === 8) assert.match(r.err, /\(check \d+\)[^]* inspect page\n$/);
      // Such a page can say that there is a visit already. What is told of it does not.
      if (siteTrick === "no name") for (const err of [r.err, (await go({ siteTrick: "no name already" }, "slots", "6")).err]) assert.match(err, /\ncheck 17: person no, title yes, odd no\n[^\n]* inspect page\n$/);
      if (siteTrick === "translated") { // Nothing on it counts, so it can be sending something.
        failed(await go({}, "slots"), 37);
        await does(w, "closes");
      }
      clean(w);
    }
  }, older));

  const slot = ["4", "2033-01-07", "12:00"];
  const refusals: [string, number, Partial<Scenario>[]][] = [["is gone", 31, [{ siteFree: { "2033-01-07": ["12:20"] } }, { siteFree: { "2033-01-07": [] } }, { siteFree: { "2033-01-04": ["12:00"] } }]], ["does not react", 8, [{ siteTrick: "deaf day" }, { siteTrick: "deaf hour" }, { siteTrick: "two buttons" }]]];
  for (const [what, code, changes] of refusals) test(`nothing is chosen where the slot ${what}`, () => session(async (go, w) => {
    await go({}, "slots");
    for (const change of changes) {
      failed(await go(change, "book", ...slot), code);
      assert.equal(existsSync(mark(w)), false, JSON.stringify(change));
      clean(w);
    }
  }, older));

  test("nothing is chosen where there is a visit of that kind, and a cancelled visit is none", () => session(async (go, w) => {
    await go({}, "slots");
    const has = await go({ siteTrick: "already" }, "book", ...slot);
    assert.equal(has.code, 31);
    assert.match(has.out, /already have a visit of this kind/);
    // A cancelled visit at that hour, which the site still shows, is no visit.
    const b = new Login(w, w.spawn("book", "4", "2033-01-04", "09:30"));
    w.portal.scenario.siteTrick = "";
    await b.sees(ENTER);
    assert.doesNotMatch(b.text, /FIRST write/); // Nothing to write for this one.
    await b.type("no");
    assert.equal((await b.done).code, 15);
    clean(w);
  }, older));

  test("without the patient's own words nothing is sent, and the question comes again", () => world(async (w) => {
    const b = await asked(w);
    await b.type("yes");
    await b.sees("NOT BOOKED YET.");
    await b.sees(ENTER);
    assert.deepEqual(w.portal.scenario.siteVisits, []);
    await does(w, "writes");
    await b.type("yes");
    const r = await b.done;
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /\nBOOKED: /);
    clean(w, 1);
  }));

  test("a no books nothing, and Enter finds a visit that the person sent by hand", () => world(async (w) => {
    // At the hour of a visit that was cancelled, which the site still lists: "Cita anulada".
    const no = await asked(w, "6", "2033-01-04", "09:30");
    await does(w, "writes");
    await no.type("no");
    const r = await no.done;
    assert.equal(r.code, 15);
    assert.match(r.out, /\nNOT BOOKED\. The last button was not pressed/);
    assert.deepEqual([w.portal.scenario.siteVisits, existsSync(mark(w)), await siteOpen(w)], [[], false, false]);
    // Also after choosing another hour there.
    w.portal.scenario.siteUser = "";
    const changed = await asked(w);
    await does(w, "other hour");
    await changed.type("no");
    assert.equal((await changed.done).code, 15);
    assert.equal(existsSync(mark(w)), false);
    for (const answer of ["", "yes"]) {
      w.portal.scenario.siteUser = "";
      w.portal.scenario.siteVisits = [];
      const by = await asked(w);
      await does(w, "sends");
      await by.type(answer);
      const sent = await by.done;
      assert.equal(sent.code, 0, sent.err);
      assert.match(sent.out, /\nBOOKED: the booking site now lists a visit on 2033-01-07 at 12:00/);
      assert.deepEqual(w.portal.scenario.siteVisits, [["2033-01-07", "12:00", "Visita presencial con el/la médico/a de familia"]]); // Once.
    }
    clean(w);
  }, { lang: "es" }));

  test("after anything else the person does there, the tool presses nothing and does not know", () => world(async (w) => {
    for (const [siteUser, answer] of [["other hour", "yes"], ["leaves", "yes"], ["leaves", "no"], ["closes", "no"]] as const) {
      w.portal.scenario.siteUser = "";
      const b = await asked(w, "4", "2033-01-07", "12:00");
      await does(w, siteUser);
      await b.type(answer);
      const r = await b.done;
      unknown(r);
      if (answer === "yes") assert.match(r.err, /did NOT press the last button/);
      clean(w);
      assert.ok(existsSync(mark(w)));
      // The site's own list helps to settle it.
      w.portal.scenario.siteVisits = siteUser === "leaves" ? [["2033-01-05", "08:20", SOCIAL]] : [];
      const settling = new Login(w, w.spawn("book"));
      await settling.sees("type the word settled");
      if (siteUser === "leaves") assert.match(settling.text, new RegExp(`Upcoming appointments of [^]*\\nOn your centre's older booking site\\n\\(the same visit can be in both lists\\)\\n\\n {3}${SOCIAL}\\n {3}Cita presencial\\n {3}Dimecres, 05 de gener de 2033 a les 08:20 h`));
      else assert.match(settling.text, /\nOn your centre's older booking site\n\nThe tool found no visit there\. That is not certain/);
      await settling.type("settled");
      assert.equal((await settling.done).code, 0);
      w.portal.scenario.siteVisits = [];
    }
    // The same visit can have been sent from a second tab of LMS.
    Object.assign(w.portal.scenario, { siteUser: "", siteTrick: "own tab" });
    const no = await asked(w, "4", "2033-01-07", "12:00");
    await no.type("no");
    unknown(await no.done);
    clean(w);
  }));

  test("after the last button, only the site's own list makes it a booking", async () => {
    for (const [change, says, open] of [
      [{ siteTrick: "asks" }, /The last button was pressed, but the booking site still shows that page, or a question/, true], [{ siteTrick: "stays" }, /The last button was pressed, but the booking site still shows that page, or a question/, true],
      [{ siteTrick: "send error" }, /opened its error page after the booking was sent/, true], [{ lost: true }, /The Chrome window now shows the booking site's own list of your visits/, true],
    ] as const) await world(async (w) => {
      const b = await asked(w, "4", "2033-01-07", "12:00");
      await b.type("yes");
      const r = await b.done;
      unknown(r);
      assert.match(r.err, says);
      assert.equal(await siteOpen(w), open);
      clean(w, 1);
      if ("lost" in change || change.siteTrick === "send error") return;
      failed(await w.run("slots"), 37); // It may still be sending.
      // That does not keep the person from saying what became of it.
      const settling = new Login(w, w.spawn("book"));
      await settling.sees("type the word settled");
      await settling.type("settled");
      assert.equal((await settling.done).code, 0);
      assert.equal(await siteOpen(w), true);
      await does(w, "closes");
      assert.equal((await w.run("slots")).code, 0);
      clean(w, 1);
    }, change);
  });

  test("hours never come under another day, however late the site sends them", () => session(async (go, w) => {
    await go({}, "slots");
    const friday = /\nFree hours on 2033-01-07 \(Friday\)\n {3}12:00\n/;
    for (const change of [{ siteTrick: "slow hours" }, { siteTrick: "slow hours", siteLook: 3 }, { siteLook: 3, hourDelay: 3_000 }, { siteTrick: "very late", siteLook: 3 }, { siteTrick: "no mark", hourDelay: 2_500 }, { siteTrick: "twice" }] as const) {
      const late = await go(change, "slots", "4", "2033-01-07");
      assert.match(late.out, friday, late.err);
    }
    assert.match((await go({ siteTrick: "twice" }, "slots", "4")).out, /\n\nOther free days in January 2033\n {3}Fri 2033-01-07\n/);
    clean(w);
  }, older));

  test("hours never come under another day of a new month, for which the site chooses a day by itself", () => session(async (go, w) => {
    await go({}, "slots");
    const siteFree = { "2033-01-04": ["09:30", "10:10"], "2033-02-02": ["11:20", "16:45"], "2033-02-09": ["13:00"] };
    for (const [siteLook, day, hours] of [[1, "2033-02-02", "11:20  16:45"], [3, "2033-02-02", "11:20  16:45"], [1, "2033-02-09", "13:00"]] as const) {
      // The hours of the day that the site chooses come later than those of a day that somebody presses.
      const r = await go({ siteTrick: "auto month", siteLook, siteFree, hourDelay: 1_000 }, "slots", "4", day);
      assert.match(r.out, new RegExp(`\\nFree hours on ${day} \\(Wednesday\\)\\n {3}${hours}\\n`), r.err);
    }
    clean(w);
  }, older));

  test("a day without hours is said to have none only if the site shows none", () => session(async (go, w) => {
    await go({}, "slots");
    const friday = /\nFree hours on 2033-01-07 \(Friday\)\n {3}12:00\n/;
    // Hours in a form that the tool does not know.
    failed(await go({ siteTrick: "odd hours" }, "slots", "4"), 8);
    // The site has marked its first free day, but sends its hours only once somebody chooses it.
    assert.match((await go({ siteTrick: "only marked" }, "slots", "4")).out, /\nFree hours on 2033-01-04 \(Tuesday\)\n {3}09:30 {2}10:10\n/);
    // One leaves the hours of the day before on screen meanwhile, the other shows none.
    failed(await go({ siteTrick: "later hours" }, "slots", "4", "2033-01-07"), 8);
    assert.match((await go({ siteTrick: "later hours", siteLook: 3 }, "slots", "4", "2033-01-07")).out, /\nHours on 2033-01-07 \(Friday\)\n {3}The booking site marks this day as free, but showed no hours for it\./);
    // Two days can have the same hours.
    assert.match((await go({ siteFree: { "2033-01-04": ["12:00"], "2033-01-07": ["12:00"] } }, "slots", "4", "2033-01-07")).out, friday);
    // The last hours of its first free day were just taken.
    const siteFree = { "2033-01-04": [], "2033-01-07": ["12:00"] };
    for (const siteLook of [1, 2, 3] as const) assert.match((await go({ siteLook, siteFree }, "slots", "4")).out, /\nHours on 2033-01-04 \(Tuesday\)\n {3}The booking site marks this day as free, but showed no hours for it\.[^\n]*\n\nOther free days in January 2033\n {3}Fri 2033-01-07\n/);
    assert.match((await go({ siteFree }, "slots", "4", "2033-01-07")).out, friday);
    clean(w);
  }, older));

  test("only the tab that LMS opened for that site is used and closed", () => session(async (go, w) => {
    const own = async () => { await sleep(600); return w.portal.clicks.at(-1); };
    const r = await go({ siteTrick: "own tab" }, "slots");
    assert.equal(r.code, 0, r.err);
    assert.equal(await own(), "own tabs open");
    failed(await go({ siteTrick: "only own tab" }, "slots"), 10);
    assert.equal(await own(), "own tabs open");
  }, older));

  test("a site that the tool does not know stays open for the person, also after the next command", () => session(async (go, w) => {
    const r = await go({ siteTrick: "other host" }, "slots");
    failed(r, 39);
    assert.match(r.err, /\nThis time the tool has booked nothing\.\n/);
    assert.equal((await go({}, "slots")).code, 0);
    assert.equal(await siteOpen(w), true);
  }, older));

  test("the site's own list is only believed for this person, and is found under any title", () => world(async (w) => {
    const slot = ["4", "2033-01-07", "12:00"];
    for (const siteTrick of ["sibling", "other list"] as const) {
      w.portal.scenario.siteTrick = siteTrick;
      failed(await w.run("book", ...slot), 6);
      assert.equal(existsSync(mark(w)), false);
    }
    // With a visit on it, it has the words of the link to it and a reason, like the first page.
    Object.assign(w.portal.scenario, { siteTrick: "same title", siteVisits: [["2033-01-04", "10:10", "Visita presencial amb el/la metge/ssa de família"]] });
    const no = await asked(w, ...slot);
    await no.type("no");
    assert.equal((await no.done).code, 15);
    // Its only visit stands next to a sentence about cancelled ones.
    Object.assign(w.portal.scenario, { siteTrick: "notice", siteVisits: [] });
    const yes = await asked(w, ...slot);
    await yes.type("yes");
    const r = await yes.done;
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /\nBOOKED: /);
    clean(w, 1);
  }));

  test("a visit that the person sends before the tool asks is not forgotten, nor is a question of the browser", async () => {
    await world(async (w) => {
      const r = await w.run("book", "4", "2033-01-07", "12:00");
      unknown(r);
      assert.deepEqual([w.portal.scenario.siteVisits, existsSync(mark(w))], [[["2033-01-07", "12:00", SOCIAL]], true]);
      clean(w);
    }, { siteTrick: "early" });
    await world(async (w) => {
      const b = await asked(w, "4", "2033-01-07", "12:00");
      await b.type("yes");
      unknown(await b.done);
      failed(await w.run("slots"), 37);
      clean(w, 1);
    }, { siteTrick: "confirm" });
  });

  test("after an unknown booking a new session still looks at that site, and an AI never does", async () => {
    const w = await World.create({ ...older, lost: true });
    const settling = async (words: RegExp, answer: string, code: number) => {
      const b = new Login(w, w.spawn("book"));
      await b.sees("type the word settled");
      assert.match(b.text, words);
      await b.type(answer);
      assert.equal((await b.done).code, code);
    };
    try {
      await w.login("yes");
      assert.equal((await w.run("slots")).code, 0);
      const b = await asked(w, "4", "2033-01-07", "12:00");
      await b.type("yes");
      unknown(await b.done);
      w.portal.scenario.siteVisits = [["2033-01-07", "12:00", SOCIAL]];
      w.portal.clicks.length = 0;
      assert.deepEqual([JSON.parse(await raw(w, "ai book check")).error, w.portal.clicks], ["booking_open", []]);

      await w.run("logout");
      w.portal.scenario.loggedIn = false;
      await w.login();
      // The page of a check there is the person's. What LMS showed before is not lost.
      for (const siteTrick of ["no app", "check"] as const) {
        w.portal.scenario.siteTrick = siteTrick;
        await settling(/Upcoming appointments of [^]*\nOn your centre's older booking site\n\nThe tool could not read the list there now\. That is where you started the booking, so the visit can be booked even if you do not see it above\./, "", 32);
      }
      w.portal.scenario.siteTrick = "other list";
      failed(await w.run("book"), 6);
      w.portal.scenario.siteTrick = "";
      await settling(new RegExp(`Upcoming appointments of [^]*\\n\\(the same visit can be in both lists\\)\\n\\n {3}${SOCIAL}\\n {3}Cita presencial\\n {3}Divendres, 07 de gener de 2033 a les 12:00 h`), "settled", 0);
    } finally { await w.close(); }
  });

  test("LMS may open its tab without the switch that lets every page do so, also behind the button in the agenda", () => world(async (w) => {
    assert.match((await w.run("slots", "6")).out, /Free hours on 2033-01-04/);
  }, { older: false, bookingTrick: "old page" }, { chromeArgs: ["--headless=new", "--use-mock-keychain", "--disable-gpu", "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--disable-sync"] }));

  test("an AI is told that only the patient can use that site, and nothing opens it", async () => {
    const w = await World.create(older);
    try {
      await w.login("yes");
      const { ok, data } = JSON.parse(await raw(w, "ai slots"));
      assert.deepEqual([ok, data.outcome, w.portal.clicks], [true, "not_available_here", ["request"]]);
      assert.equal((await w.run("slots")).code, 0);
      w.portal.clicks.length = 0;
      assert.equal(JSON.parse(await raw(w, "ai slots")).data.outcome, "not_available_here");
      assert.deepEqual(w.portal.clicks, ["request"]);
    } finally { await w.close(); }
  });

  test("the structure of its pages can be reported without data, but not that of a visit's page", () => world(async (w) => {
    await w.run("slots");
    w.portal.scenario.siteTrick = "questions";
    assert.equal((await w.run("slots", "6")).code, 8);
    const page = await w.run("inspect", "page");
    assert.equal(page.code, 0, page.err);
    assert.match(page.out, /\(text hidden\)/);
    assert.doesNotMatch(page.out, /febre|metge|família/i);
    w.portal.scenario.siteTrick = "unknown field";
    assert.equal((await w.run("slots", "6")).code, 8);
    const form = await w.run("inspect", "page");
    assert.equal(form.code, 0, form.err);
    assert.match(form.out, /#diaContainer/);
    // Such a page without the parts that the tool knows: they alone may be shown.
    w.portal.scenario.siteTrick = "other form";
    assert.equal((await w.run("slots", "6")).code, 8);
    failed(await w.run("inspect", "page"), 29);
    for (const secret of Object.values(SECRET)) assert.ok(!w.printed.includes(secret) || [SECRET.person].includes(secret), secret);
  }));
});
