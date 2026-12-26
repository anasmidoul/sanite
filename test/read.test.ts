import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { NORMAL, type Scenario, SECRET } from "./portal.ts";
import { World } from "./harness.ts";

/** Runs several situations inside one login. Each starts from the normal portal. */
async function session(steps: (go: (change: Partial<Scenario>, ...args: string[]) => ReturnType<World["run"]>, w: World) => Promise<void>, first: Partial<Scenario> = {}) {
  const w = await World.create(first);
  try {
    await w.login();
    await steps((change, ...args) => {
      w.portal.scenario = { ...NORMAL, ...first, loggedIn: true, ...change };
      w.portal.clicks.length = 0;
      return w.run(...args);
    }, w);
  } finally { await w.close(); }
}

/** A failed read: its own exit code, a clear message, and nothing that looks like a list. */
function failed(r: { code: number | null; out: string; err: string }, code: number) {
  assert.equal(r.code, code, r.err + r.out);
  assert.equal(r.out, "");
  assert.match(r.err, /^salud: /m);
  assert.doesNotMatch(r.err, /shows no active|shows no upcoming/);
  for (const secret of Object.values(SECRET)) assert.ok(!r.err.includes(secret));
}

describe("reading", { concurrency: 3 }, () => {
  test("prescriptions: every field, in Catalan and Spanish", () => session(async (go, w) => {
    for (const lang of ["ca", "es"] as const) {
      const r = await go({ lang }, "meds", "--json");
      assert.equal(r.code, 0, r.err);
      const { items, ...rest } = JSON.parse(r.out);
      assert.deepEqual({ ...rest, readAt: "" }, {
        schemaVersion: 1, source: "La Meva Salut", kind: "activePrescriptions", readAt: "", person: SECRET.person, representedBy: null, status: "ok", allPagesRead: true, lmsNotices: [],
        limits: ["Medicines dispensed by a hospital are not shown in La Meva Salut."],
      });
      assert.deepEqual(items[0], {
        name: SECRET.medA, asNeeded: false, activeIngredient: SECRET.ingredient, doseAndFrequency: SECRET.dose, mealDoses: [{ meal: "Esmorzar", dose: "1,5" }, { meal: "Dinar", dose: "-" }],
        route: "Vía oral", duration: "99 dies", validity: "01/02/2031 - 03/04/2032", comments: `${SECRET.comment}\nSegona línia`,
        prescriber: { name: SECRET.doctor, specialty: "Zimbrologia", centre: SECRET.centre },
        lastDispensing: { product: SECRET.medA, date: "05/06/2031", place: SECRET.pharmacy }, availability: lang === "ca" ? "Ja disponible" : "Ya disponible", notices: [], notFound: [],
      });
      assert.deepEqual(items.map((i: any) => [i.name, i.asNeeded]), [[SECRET.medA, false], [SECRET.medB, false], ["INVENTAMOL 5", true]]);
      assert.deepEqual(items[1].notFound, ["lastDispensing.product", "lastDispensing.date", "lastDispensing.place"]);
      assert.equal(items[1].notices.length, 1);
      assert.deepEqual(w.portal.clicks, ["card 0", "card 1", "card 2"]);
    }
  }));

  test("appointments: every field, and never a control that changes a visit", () => session(async (go, w) => {
    for (const lang of ["ca", "es"] as const) {
      const r = await go({ lang }, "appointments", "--json");
      assert.equal(r.code, 0, r.err);
      const { items, lmsNotices, kind } = JSON.parse(r.out);
      assert.equal(kind, "upcomingAppointments");
      assert.match(lmsNotices[0], /És possible que no es mostrin totes|Es posible que no se muestren todas/);
      assert.deepEqual(items[0], {
        date: "Dilluns 5 de maig, 2031", time: "08:15h", type: SECRET.visit, modality: "Presencial", centre: SECRET.centre, place: { label: lang === "ca" ? "Lloc" : "Lugar", value: SECRET.address },
        service: "Servei de zimbre", professional: SECRET.professional, notes: SECRET.notes, notices: [], notFound: [],
      });
      assert.deepEqual([items[1].time, items[1].modality, items[1].place.value, items[1].notes, items[1].notFound], ["09:15h (Hora orientativa)", "Telefònica", "+00 000 111", null, ["notes"]]);
      assert.equal(items.length, 2);
      assert.deepEqual(w.portal.clicks, ["visit 0", "visit 1"]);
    }
  }));

  test("reports: every page, in Catalan and Spanish, and never a control that opens one", () => session(async (go, w) => {
    for (const lang of ["ca", "es"] as const) {
      const r = await go({ lang }, "reports", "--json");
      assert.equal(r.code, 0, r.err);
      const { items, kind, period, status, allPagesRead, limits, lmsNotices } = JSON.parse(r.out);
      assert.deepEqual([kind, period, status, allPagesRead, items.length], ["reports", { from: "24/12/2029", to: "24/12/2031" }, "ok", true, 23]);
      assert.match(limits[0], /OLDER REPORTS MAY BE MISSING/);
      assert.match(lmsNotices.join(), /^Si trobes a faltar|^Si no encuentras/);
      assert.deepEqual(items[0], { number: 1, date: "02/11/2031", title: `${SECRET.report} 1`, centreAndService: `${SECRET.centre} - ${SECRET.laboratory}`, pdf: true, image: false, notFound: [] });
      assert.deepEqual(items.map((i: any) => [i.number, i.title]), Array.from({ length: 23 }, (_, i) => [i + 1, `${SECRET.report} ${i + 1}`]));
      assert.deepEqual([items[2].pdf, items[2].image], [true, true]);
      assert.deepEqual(w.portal.clicks, ["next page", "next page"]);
    }
    const { out } = await go({ reports: 1 }, "reports");
    assert.match(out, /Period: 24\/12\/2029 to 24\/12\/2031[^]*\n1 report\n[^]*1\. 02\/11\/2031 {2}Anal[^]*Note: OLDER REPORTS MAY BE MISSING/);
    assert.doesNotMatch(out, /WARNING/);
    assert.deepEqual(w.portal.clicks, []);
  }));

  test("reports: a wrong count, a changed list, a missing field and an empty period are all said", () => session(async (go) => {
    for (const change of [{ oddReport: true }, { uncounted: true }]) {
      const r = await go({ ...change, reports: 12 }, "reports");
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, /WARNING: .*may be PARTIAL/);
    }
    failed(await go({ newReport: true }, "reports"), 10);
    failed(await go({ error: true }, "reports"), 10);
    failed(await go({ brokenTitle: true }, "reports"), 8);
    failed(await go({ reports: 0, emptyText: "No hi ha res." }, "reports"), 8);
    failed(await go({ screen: "framed" }, "reports"), 9);
    const bare = JSON.parse((await go({ bareReport: true, reports: 2 }, "reports", "--json")).out).items[1];
    assert.deepEqual([bare.date, bare.centreAndService, bare.pdf, bare.notFound], [null, null, false, ["date", "centreAndService"]]);
    assert.match((await go({ filter: true, reports: 1 }, "reports")).out, /Period: \(not found on the page\)/);
    const none = await go({ reports: 0, delay: 1500 }, "reports");
    assert.match(none.out, /La Meva Salut shows no reports for this period\.[^]*OLDER REPORTS MAY BE MISSING/);
  }));

  test("an action that looks like a visit is never pressed", () => session(async (go, w) => {
    failed(await go({ action: true }, "appointments"), 8);
    assert.deepEqual(w.portal.clicks, []);
    assert.equal((await go({ action: true }, "inspect", "appointments")).code, 0);
    assert.deepEqual(w.portal.clicks, ["visit 0"]);
  }));

  test("empty is said only when LMS says it, and only once it has stopped loading", () => session(async (go) => {
    const nothing = { meds: 0, asNeeded: 0, appointments: 0 };
    for (const [args, words] of [[["meds"], "La Meva Salut shows no active prescriptions."], [["appointments"], "La Meva Salut shows no upcoming appointments."]] as const) {
      const r = await go(nothing, ...args);
      assert.equal(r.code, 0, r.err);
      assert.ok(r.out.includes(words));
    }
    assert.equal(JSON.parse((await go({ ...nothing, lang: "es" }, "meds", "--json")).out).status, "empty");
    // LMS's agenda can pause between two requests, and its medication page can say "nothing" before it asks.
    assert.equal((await go({ ...nothing, quiet: 1000 }, "appointments")).code, 0);
    const paused = await go({ staleEmpty: true, quiet: 900, meds: 1, asNeeded: 0 }, "meds", "--json");
    assert.equal(JSON.parse(paused.out).items.length, 1);
    const parts = await go({ inParts: true, meds: 2, asNeeded: 0 }, "meds", "--json");
    assert.equal(JSON.parse(parts.out).items.length, 2);
    // LMS shows its empty text first and the list 1.5 seconds later.
    const late = await go({ staleEmpty: true, delay: 1500, meds: 1, asNeeded: 0 }, "meds", "--json");
    assert.equal(JSON.parse(late.out).items.length, 1);
    // The same, for longer than the tool holds on to an empty message. Time alone must never decide.
    const later = await go({ staleEmpty: true, delay: 4500, meds: 1, asNeeded: 0 }, "meds", "--json");
    assert.equal(JSON.parse(later.out).items.length, 1);
    failed(await go({ staleEmpty: true, delay: 4500, error: true }, "meds"), 10);
    failed(await go({ ...nothing, emptyText: "No hi ha res." }, "meds"), 8);
  }));

  test("failures never look empty", () => session(async (go) => {
    failed(await go({ error: true }, "meds"), 10);
    failed(await go({ error: true }, "appointments"), 10);
    failed(await go({ detailError: true }, "meds"), 10);
    failed(await go({ unknownSection: true }, "meds"), 8);
    failed(await go({ screen: "framed" }, "meds"), 9);
    failed(await go({ screen: "framed" }, "appointments"), 9);
  }));

  test("changed pages and pages that need the user stop the read", () => session(async (go, w) => {
    failed(await go({ brokenTitle: true }, "meds"), 8);
    failed(await go({ captcha: true }, "meds"), 7);
    failed(await go({ screen: "unknown" }, "meds"), 8);
    failed(await go({ captcha: true }, "inspect", "meds"), 7);
    failed(await go({ dialog: true }, "meds"), 7);
    assert.deepEqual(w.portal.clicks, []);
    assert.equal((await go({}, "appointments")).code, 0);
  }));

  test("an item that does not match its card, or a list that changes, is never shown", () => session(async (go) => {
    failed(await go({ wrongDetail: true }, "meds"), 8);
    failed(await go({ wrongDetail: true }, "appointments"), 8);
    failed(await go({ wrongDetail: true, undated: true, appointments: 1 }, "appointments"), 8);
    failed(await go({ listChangesAt: 1 }, "meds"), 10);
    failed(await go({ oddCard: true }, "meds"), 8);
    failed(await go({ earlyCard: true }, "meds"), 8);
  }));

  test("a slow page is waited for, and a page that never answers is a temporary fault", () => session(async (go) => {
    const slow = await go({ delay: 2500, meds: 1, asNeeded: 0 }, "meds");
    assert.equal(slow.code, 0, slow.err);
    failed(await go({ delay: 60_000 }, "appointments"), 10);
  }));

  test("more pages and date filters are reported, missing fields are marked", () => session(async (go, w) => {
    const more = await go({ pager: true, filter: true }, "meds");
    assert.match(more.out, /WARNING: .*PARTIAL/);
    assert.match(more.out, /La Meva Salut says: Mostrant resultats des de 01\/01\/2031/);
    assert.ok(!w.portal.clicks.includes("next"));
    assert.equal(JSON.parse((await go({ pager: true }, "meds", "--json")).out).allPagesRead, false);
    const med = JSON.parse((await go({ missingRow: true, meds: 1, asNeeded: 0 }, "meds", "--json")).out).items[0];
    assert.deepEqual([med.activeIngredient, med.notFound], [null, ["activeIngredient"]]);
    const visit = JSON.parse((await go({ missingRow: true, appointments: 1 }, "appointments", "--json")).out).items[0];
    assert.deepEqual([visit.professional, visit.notFound], [null, ["professional"]]);
    const counted = await go({ counter: true, meds: 1, asNeeded: 0 }, "meds");
    assert.match(counted.out, /WARNING: .*PARTIAL[^]*La Meva Salut says: S'han trobat un total de 12 resultats/);
    const strange = JSON.parse((await go({ repeatedRow: true, oddBadge: true, meds: 1, asNeeded: 0 }, "meds", "--json")).out).items[0];
    assert.deepEqual([strange.activeIngredient, strange.availability, strange.notFound], [null, "Novetat", ["activeIngredient"]]);
    const undated = JSON.parse((await go({ undated: true }, "appointments", "--json")).out).items;
    assert.deepEqual([undated.length, undated[0].date, undated[0].notFound.includes("date"), undated[1].date], [2, null, true, "Dilluns 6 de maig, 2031"]);
    const untitled = JSON.parse((await go({ untitled: true, appointments: 1 }, "appointments", "--json")).out).items[0];
    assert.deepEqual([untitled.type, untitled.notFound], [null, ["type"]]);
    assert.match((await go({ missingRow: true, meds: 1, asNeeded: 0 }, "meds")).out, /Active ingredient +\(not found on the page\)/);
  }));

  test("hostile page text cannot control the terminal", () => session(async (go) => {
    for (const args of [["meds"], ["meds", "--json"], ["appointments"], ["reports"]]) {
      const r = await go({ hostile: true }, ...args);
      assert.equal(r.code, 0, r.err);
      assert.ok(r.out.includes(args[0] === "meds" ? SECRET.medA : args[0] === "reports" ? SECRET.report : SECRET.visit));
      // oxlint-disable-next-line no-control-regex
      assert.doesNotMatch(r.out, /[\x00-\x09\x0b-\x1f\x7f-\x9f\u202e]/);
    }
  }, { hostile: true }));

  test("inspect shows structure and none of the invented values", () => session(async (go, w) => {
    for (const change of [{}, { screen: "framed" as const }, { screen: "unknown" as const }, { lang: "es" as const, ward: true }])
      for (const screen of ["meds", "appointments", "reports"]) {
        const r = await go({ ...change, extraSecrets: true }, "inspect", screen);
        assert.equal(r.code, 0, r.err);
        for (const [key, secret] of Object.entries(SECRET))
          for (const word of [secret, ...secret.split(/[\s.-]+/).filter((x) => x.length > 4 && !["Prendre", "Portar", "Consulta", "Farmàcia"].includes(x))]) assert.ok(!r.out.toLowerCase().includes(word.toLowerCase()), `${key}: ${word}`);
        assert.doesNotMatch(r.out, /https?:|127\.0|Presencial|Telef[òo]nica\b|dispon|"Lloc"|\d{2}\/\d{2}|Agenda.*\d{4}/i);
        assert.match(r.out, /== Profile menu\ndialog/);
        if ("screen" in change && change.screen === "framed") assert.match(r.out, /iframe .*\[frame, same site\]\n\s+body\n\s+h1 \(text hidden\)/);
        if (!("screen" in change)) assert.match(r.out, screen === "reports" ? /a label=\(hidden\)\n\s+div\n\s+span "Descarregar"[^]*label="Pàgina següent"[^]*== No report was opened/ : /== First item, opened/);
        if (screen === "reports") assert.deepEqual(w.portal.clicks, []);
      }
  }));
});
