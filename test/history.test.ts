import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { SECRET } from "./portal.ts";
import { CONTROL, failed, raw, session, World } from "./harness.ts";

const PREVIOUS = ["meds", "--previous"];
const PAST = ["appointments", "--past"];
const from = (day: string) => ["reports", "--from", day];

describe("finished prescriptions and past appointments", { concurrency: 3 }, () => {
  test("finished prescriptions: name and end date, in Catalan and Spanish, and nothing is opened", () => session(async (go, w) => {
    for (const lang of ["ca", "es"] as const) {
      const r = await go({ lang, finished: 4, pxm: true }, ...PREVIOUS, "--json");
      assert.equal(r.code, 0, r.err);
      const { items, limits, ...rest } = JSON.parse(r.out);
      assert.deepEqual({ ...rest, readAt: "" }, { schemaVersion: 1, source: "La Meva Salut", kind: "previousPrescriptions", readAt: "", person: SECRET.person, representedBy: null, status: "ok", allPagesRead: true, lmsNotices: [] });
      assert.match(limits.join("\n"), /^These prescriptions are finished\. Only their name and end date[^]*last 3 years/);
      assert.deepEqual(items, [
        { name: SECRET.medA, endDate: "01/02/2030", notFound: [] }, { name: SECRET.medB, endDate: "02/02/2030", notFound: [] },
        { name: SECRET.medB, endDate: null, notFound: ["endDate"] }, { name: lang === "ca" ? "Prescripció sense nom" : "Prescripción sin nombre", endDate: "04/02/2030", notFound: [] },
      ]);
      assert.deepEqual(w.portal.clicks, []);
    }
    const { out } = await go({ finished: 3 }, ...PREVIOUS);
    assert.match(out, new RegExp(`\\n3 finished prescriptions\\n\\n1\\. ${SECRET.medA}\\n {3}Finished on +01/02/2030\\n[^]*Finished on +\\(not found on the page\\)\\n[^]*Note: These prescriptions are finished`));
    assert.doesNotMatch(out, /valid|active|vigent/i);
  }));

  test("past appointments: what the list shows, in Catalan and Spanish, and nothing is opened", () => session(async (go, w) => {
    for (const lang of ["ca", "es"] as const) {
      const r = await go({ lang, past: 4 }, ...PAST, "--json");
      assert.equal(r.code, 0, r.err);
      const { items, kind, limits, lmsNotices } = JSON.parse(r.out);
      assert.equal(kind, "pastAppointments");
      assert.match(lmsNotices.join(), /^Consulta la informació.*Pot ser que no es mostrin totes|^Consulta la información.*Es posible que no se muestren todas/);
      assert.match(limits.join(), /^Some appointments may be missing without any warning[^]*earlier today[^]*eConsulta[^]*video visit/);
      const visit = (i: number, more: object) => ({ date: `Dilluns ${i + 3} de març, 2030`, time: "09:30h", type: SECRET.visit, modality: "Presencial", lines: ["Servei de zimbre", SECRET.centre], notFound: [], ...more });
      assert.deepEqual(items, [
        visit(0, {}),
        visit(1, lang === "ca" ? { modality: "Telefònica", lines: ["Servei de zimbre", "La visita es farà al telèfon que el centre té registrat."] } : { modality: "Telefónica", lines: ["Servei de zimbre", "La visita se hará al teléfono que el centro tiene registrado."] }),
        visit(2, { modality: null, lines: [SECRET.centre], notFound: ["modality"] }),
        visit(3, { type: null, modality: "videoConsulta", lines: [SECRET.doctor], notFound: ["type"] }),
      ]);
      assert.deepEqual(w.portal.clicks, []);
    }
    const { out } = await go({ past: 1 }, ...PAST);
    assert.match(out, new RegExp(`\\n1 past appointment\\n\\n1\\. Dilluns 3 de març, 2030, 09:30h\\n {3}Type +${SECRET.visit}\\n {3}How +Presencial\\n {3}Also shown +Servei de zimbre\\n {24}${SECRET.centre}\\n`));
    // The upcoming ones carry the same limit.
    assert.match((await go({ appointments: 1 }, "appointments")).out, /Note: Some appointments may be missing without any warning/);
    assert.match(JSON.parse((await go({ appointments: 0 }, "appointments", "--json")).out).limits.join(), /Some appointments may be missing/);
  }));

  test("none is said only when LMS says it", () => session(async (go, w) => {
    for (const lang of ["ca", "es"] as const) {
      const meds = await go({ lang, finished: 0, pxm: true }, ...PREVIOUS);
      assert.equal(meds.code, 0, meds.err);
      assert.match(meds.out, /\nLa Meva Salut shows no finished prescriptions\.\n[^]*last 3 years/);
      const visits = await go({ lang, past: 0 }, ...PAST);
      assert.match(visits.out, /\nLa Meva Salut shows no past appointments\. This does NOT mean that you have had none\.\n[^]*may be missing without any warning/);
      // Without past visits, the agenda has no section for them. An older account has none of LMS's newer things either.
      for (const appointments of [0, 2]) {
        const older = await go({ lang, older: true, appointments }, ...PAST);
        assert.equal(older.code, 0, older.err);
        assert.match(older.out, new RegExp(`^Person: ${SECRET.person}\\n[^]*\\nLa Meva Salut shows no past appointments\\. This does NOT mean that you have had none\\.\\n[^]*Note: La Meva Salut shows the same when they did not load, or when all of them were by video\\.\\n`));
        assert.deepEqual(w.portal.clicks, []);
      }
    }
    assert.deepEqual((({ status, items, limits }) => [status, items, /did not load/.test(limits[0])])(JSON.parse((await go({ older: true }, ...PAST, "--json")).out)), ["empty", [], true]);
    // It could have that section under another name. And an agenda that failed says nothing about it.
    failed(await go({ older: true, unknownSection: true }, ...PAST), 26);
    for (const pastTrick of ["bare link", "message"] as const) failed(await go({ older: true, pastTrick }, ...PAST), 26);
    failed(await go({ older: true, error: true }, ...PAST), 10);
    failed(await go({ older: true, screen: "unknown" }, ...PAST), 8);
    failed(await go({ older: true, screen: "framed" }, ...PAST), 9);
    assert.equal(JSON.parse((await go({ past: 0 }, ...PAST, "--json")).out).status, "empty");
    // The text of the other screen, or a new one, is not the word of LMS about this list.
    failed(await go({ finished: 0, laterText: "Ara mateix no consta cap medicament." }, ...PREVIOUS), 8);
    failed(await go({ past: 0, laterText: "Actualment no tens cap cita pendent." }, ...PAST), 8);
    failed(await go({ pastLink: false }, ...PAST), 26);
  }));

  test("failures, strange cards and old screens never look like a list", () => session(async (go, w) => {
    for (const args of [PREVIOUS, PAST]) {
      failed(await go({ laterError: true }, ...args), 10);
      failed(await go({ error: true }, ...args), 10);
      failed(await go({ laterOdd: true }, ...args), 8);
      failed(await go({ laterExtra: true }, ...args), 8);
      failed(await go({ captcha: true }, ...args), 7);
      failed(await go({ laterDelay: 60_000 }, ...args), 10);
      failed(await go({ screen: "framed" }, ...args), 9);
      failed(await go({ dialog: true }, ...args), 7);
    }
    assert.deepEqual(w.portal.clicks, []);
  }));

  test("an ended login is said, also while the link is looked for", async () => {
    // Each needs a session of its own, because it ends it.
    for (const [change, args] of [[{ laterHelp: true }, PREVIOUS], [{ laterHelp: true }, PAST], [{ pastLink: false, leaveAfter: 1_700 }, PAST]] as const)
      await session(async (go) => {
        failed(await go(change, ...args), 4);
        failed(await go({}, "meds"), 3);
      });
  });

  test("a slow page is waited for, and the list before it does not matter", () => session(async (go) => {
    for (const args of [PREVIOUS, PAST]) assert.equal((await go({ laterDelay: 2_500, delay: 1_000 }, ...args)).code, 0);
    for (const change of [{ unknownSection: true }, { meds: 0, asNeeded: 0 }]) assert.equal((await go(change, ...PREVIOUS)).code, 0);
    assert.equal((await go({ appointments: 0 }, ...PAST)).code, 0);
    assert.match((await go({ pastLate: 1_100 }, ...PAST)).out, /\n2 past appointments\n/);
  }));

  test("the agenda gets more time than other pages", async () => {
    const w = await World.create({ delay: 4_500, laterDelay: 4_500 }, { loadMs: 3_000, agendaMs: 9_000 });
    try {
      await w.login();
      for (const args of [["appointments"], PAST]) {
        w.portal.scenario.appointments = args === PAST ? 1 : 0;
        const r = await w.run(...args);
        assert.equal(r.code, 0, r.err);
      }
    } finally { await w.close(); }
  });

  test("another person's record is never shown, and page text stays text", () => session(async (go) => {
    for (const args of [PREVIOUS, PAST]) {
      const r = await go({ hostile: true }, ...args);
      assert.equal(r.code, 0, r.err);
      assert.ok(r.out.includes(args === PREVIOUS ? SECRET.medA : SECRET.visit));
      assert.doesNotMatch(r.out, CONTROL);
    }
    failed(await go({ hostile: true, laterSwap: true }, ...PREVIOUS), 6);
    failed(await go({ hostile: true, laterSwap: true }, ...PAST), 6);
    failed(await go({ hostile: true, older: true, lateSwap: true }, ...PAST), 6);
  }, { hostile: true }));
});

describe("reports from an earlier day", { concurrency: 3 }, () => {
  test("the filter of LMS is set by its own calendar, in Catalan and Spanish", () => session(async (go, w) => {
    for (const lang of ["ca", "es"] as const) {
      const r = await go({ lang }, ...from("2020-01-31"), "--json");
      assert.equal(r.code, 0, r.err);
      const { items, kind, period, allPagesRead } = JSON.parse(r.out);
      assert.deepEqual([kind, period, allPagesRead, items.length, items[24].date], ["reports", { from: "31/01/2020", to: "24/12/2031" }, true, 25, "02/03/2020"]);
      assert.deepEqual(w.portal.clicks, ["since 2020-01-31", "next page", "next page"]);
    }
    // A Saturday, a Sunday, and the first of a month that falls on one: the Friday before.
    for (const [day, friday] of [["2020-02-02", "2020-01-31"], ["2020-02-29", "2020-02-28"]] as const) {
      const r = await go({ reports: 1 }, ...from(day));
      assert.match(r.out, new RegExp(`Period: ${friday.split("-").reverse().join("/")} to 24/12/2031[^]*\\n3 reports\\n`));
      assert.deepEqual(w.portal.clicks, [`since ${friday}`]);
    }
  }));

  test("a later day narrows the list, and none is said of that period only", () => session(async (go, w) => {
    const some = await go({ since: "2015-01-01", reports: 1 }, ...from("2020-03-03"));
    assert.match(some.out, /Period: 03\/03\/2020 to 24\/12\/2031[^]*\n1 report\n/);
    assert.deepEqual(w.portal.clicks, ["since 2020-03-03"]);
    const none = await go({ since: "2015-01-01", reports: 0 }, ...from("2020-03-03"));
    assert.equal(none.code, 0, none.err);
    assert.match(none.out, /\nLa Meva Salut shows no reports between 03\/03\/2020 and 24\/12\/2031\.\n/);
    const { status, period } = JSON.parse((await go({ since: "2020-03-03", reports: 0 }, ...from("2020-03-03"), "--json")).out);
    assert.deepEqual([status, period.from], ["empty", "03/03/2020"]); // The day was already set.
    assert.deepEqual(w.portal.clicks, []);
  }));

  test("the old list under the new period is not taken for the new one", () => session(async (go) => {
    for (const change of [{ reports: 1 }, { reports: 0 }, { reports: 12 }, { reports: 1, lag: 50, laterDelay: 2_500 }]) {
      const r = await go({ lag: 1_000, ...change }, ...from("2020-01-31"), "--json");
      assert.equal(r.code, 0, r.err);
      assert.equal(JSON.parse(r.out).items.length, change.reports + 2);
    }
  }));

  test("failures after the change never look like a list", () => session(async (go, w) => {
    // Even the number of reports belongs to one person. No list was shown before, so nothing else would notice.
    failed(await go({ lateSwap: true, delay: 2_000 }, "reports", "99"), 6);
    failed(await go({ lateSwap: true, delay: 2_000, bareReport: true }, "reports", "2"), 6);
    failed(await go({ captcha: true }, ...from("2020-01-31")), 7);
    failed(await go({ laterNotice: true }, ...from("2020-01-31")), 7);
    assert.deepEqual(w.portal.clicks, []);
    failed(await go({ laterError: true }, ...from("2020-01-31")), 10);
    failed(await go({ laterDelay: 60_000 }, ...from("2020-01-31")), 10);
    failed(await go({ filter: true }, ...from("2020-01-31")), 8); // LMS states no period.
    failed(await go({ laterSwap: true }, ...from("2020-01-31")), 6);
  }));

  test("a number belongs to the list last shown, with its first day", () => session(async (go, w) => {
    const few = { reports: 2 };
    assert.equal((await go(few, ...from("2020-02-01"))).code, 0);
    const third = await go(few, "reports", "3");
    assert.equal(third.code, 0, third.err);
    assert.match(third.out, new RegExp(`\\n3\\. 02/03/2020 {2}${SECRET.report} 3\\n`));
    assert.deepEqual(w.portal.clicks, ["since 2020-01-31", `Descarregar ${SECRET.report} 3`, "saved"]);
    assert.equal((await go(few, "reports", "3", "--window")).code, 0);
    assert.equal(w.portal.clicks[0], "since 2020-01-31");
    // One more has arrived, and in the second case one has gone too, so the count is the same.
    for (const change of [{ onTop: true }, { onTop: true, reports: 1 }]) {
      failed(await go({ ...few, ...change }, "reports", "3"), 22);
      assert.deepEqual(w.portal.clicks, ["since 2020-01-31"]);
    }
    // The usual list is shown again, and there is no number 3 in it.
    assert.equal((await go(few, "reports")).code, 0);
    failed(await go(few, "reports", "3"), 20);
    assert.deepEqual(w.portal.clicks, []);
  }));

  test("only a real day up to today is accepted, and nothing else reaches the page", async () => {
    const w = await World.create();
    try {
      await w.login();
      const before = w.portal.hits.length;
      const madrid = (ms: number) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
      const bad = ["2020-02-30", "2021-02-29", "2020-13-01", "2020-1-31", "31/02/2020", "1989-12-31", madrid(Date.now() + 864e5), "2020-01-31T00:00", "+2020-01-31", "2020-01-31\n", "today", ""];
      for (const args of [...bad.map(from), ["reports", "--from"], ["reports", "--from", "2020-01-31", "--window"], ["reports", "--from", "2020-01-31", "3"], ["meds", "--past"], ["appointments", "--previous"], ["meds", "--previous", "--from", "2020-01-31"], ["reports", "from", "2020-01-31"]]) {
        const r = await w.run(...args);
        assert.deepEqual([r.code, r.out], [2, ""], args.join(" "));
      }
      for (const command of ["reports --from 2020-02-30", "reports --from 2020-01-31 --window", "previous-meds", "meds --previous x"]) assert.equal(await raw(w, command), "", command);
      assert.equal(w.portal.hits.length, before);
      // As people write it here.
      assert.equal((await w.run(...from(madrid(Date.now()).split("-").reverse().join("/")))).code, 0);
    } finally { await w.close(); }
  });
});
