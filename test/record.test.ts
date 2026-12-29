import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { SECRET } from "./portal.ts";
import { CONTROL, failed, raw, session } from "./harness.ts";

const ACTIVE = ["diagnoses"];
const PAST = ["diagnoses", "--past"];
const WAITING = ["waiting-lists"];
const none = (out: string) => { const { status, items } = JSON.parse(out); return [status, items]; };

describe("diagnoses and waiting lists", { concurrency: 3 }, () => {
  test("diagnoses: name and date, in Catalan and Spanish, and none is opened", () => session(async (go, w) => {
    for (const lang of ["ca", "es"] as const) for (const [args, kind, active, name] of [[ACTIVE, "activeDiagnoses", true, SECRET.illness], [PAST, "inactiveDiagnoses", false, `Antiga ${SECRET.illness}`]] as const) {
      const r = await go({ lang, diagnoses: 2, pastDiagnoses: 2, pxm: true }, ...args, "--json");
      assert.equal(r.code, 0, r.err);
      const { items, limits, ...rest } = JSON.parse(r.out);
      assert.deepEqual({ ...rest, readAt: "" }, { schemaVersion: 1, source: "La Meva Salut", kind, readAt: "", person: SECRET.person, representedBy: null, status: "ok", allPagesRead: true, lmsNotices: [] });
      assert.deepEqual(items, [{ name: `${name} 1`, active, date: "28-03-2030", notFound: [] }, { name: `${name} 2`, active, date: null, notFound: ["date"] }]);
      assert.match(limits.join("\n"), active ? /^These are the ones that La Meva Salut calls active/ : /puts the first day of the diagnosis there/);
      assert.deepEqual(w.portal.clicks, []);
    }
    assert.match((await go({ diagnoses: 1 }, ...ACTIVE)).out, new RegExp(`\\n1 active diagnosis\\n\\n1\\. ${SECRET.illness} 1\\n {3}Active since +28-03-2030\\n`));
    const { out } = await go({}, ...PAST);
    assert.match(out, /\n1 inactive diagnosis\n[^]*\n {3}Date shown +28-03-2030\n/);
    assert.deepEqual(w.portal.clicks, []);
  }));

  test("every page of the diagnoses is read, and a wrong number of them is said", () => session(async (go, w) => {
    for (const args of [ACTIVE, PAST]) {
      const { items, allPagesRead } = JSON.parse((await go({ diagnoses: 23, pastDiagnoses: 23 }, ...args, "--json")).out);
      assert.deepEqual([items.length, new Set(items.map((d: { name: string }) => d.name)).size, allPagesRead], [23, 23, true]);
      assert.deepEqual(w.portal.clicks, ["next page", "next page"]);
      for (const change of [{ uncounted: true }, { recordTrick: "one more" }] as const) assert.match((await go({ diagnoses: 13, pastDiagnoses: 13, ...change }, ...args)).out, /WARNING: The number of items read does not match/);
    }
  }));

  test("none is said only when La Meva Salut says it on that very page", () => session(async (go) => {
    for (const lang of ["ca", "es"] as const) {
      for (const change of [{ diagnoses: 0 }, { diagnoses: 0, pastDiagnoses: 0 }]) assert.deepEqual(none((await go({ lang, ...change }, ...ACTIVE, "--json")).out), ["empty", []]);
      assert.deepEqual(none((await go({ lang, pastDiagnoses: 0 }, ...PAST, "--json")).out), ["empty", []]);
      assert.deepEqual(none((await go({ lang, waiting: 0 }, ...WAITING, "--json")).out), ["empty", []]);
    }
    assert.match((await go({ diagnoses: 0 }, ...ACTIVE)).out, /\nLa Meva Salut shows no active diagnoses\.\n[^]*sanite(\.\w+)? diagnoses --past|\nLa Meva Salut shows no active diagnoses\.\n/);
    // LMS then says "none, neither active nor inactive" on the page of the active ones. That is not true.
    failed(await go({ diagnoses: 0, recordTrick: "past failed" }, ...PAST), 10);
    for (const args of [ACTIVE, PAST, WAITING]) failed(await go({ diagnoses: 0, pastDiagnoses: 0, waiting: 0, emptyText: "No hi ha res." }, ...args), 8);
  }));

  test("waiting lists: what is under each card too, in Catalan and Spanish", () => session(async (go, w) => {
    for (const lang of ["ca", "es"] as const) {
      const days = lang === "ca" ? "dies" : "días";
      const { kind, items, lmsNotices, limits } = JSON.parse((await go({ lang }, ...WAITING, "--json")).out);
      assert.equal(kind, "surgeryWaitingLists");
      assert.match(lmsNotices.join("\n"), lang === "ca" ? /^Per a més informació[^]*reclamació\.$/ : /^Para más información[^]*reclamación\.$/);
      assert.match(limits.join(), /not an appointment/);
      const kindOf = lang === "ca" ? "Intervenció quirúrgica" : "Intervención quirúrgica";
      assert.deepEqual(items, [
        { name: `${SECRET.operation} 1`, status: "En espera", guideDate: "20/06/2031", about: [kindOf, SECRET.centre], includedOn: "03/02/2031", intervention: SECRET.operation, longestWait: `180 ${days}`, averageWait: `95 ${days}`, sentFrom: null, notFound: [] },
        { name: `${SECRET.operation} 2`, status: lang === "ca" ? "En derivació" : "En derivación", guideDate: null, about: [kindOf, `${SECRET.pharmacy} - ${lang === "ca" ? "Centre de destinació" : "Centro de destino"}`], includedOn: "03/02/2031", intervention: SECRET.operation, longestWait: null, averageWait: null, sentFrom: SECRET.centre, notFound: ["longestWait", "averageWait"] },
      ]);
      assert.deepEqual(w.portal.clicks, ["fold", "fold"]);
    }
    const { out } = await go({ waiting: 1 }, ...WAITING);
    assert.match(out, new RegExp(`\\n1 surgery waiting list\\n\\n1\\. ${SECRET.operation} 1\\n {3}State +En espera\\n {3}Kind and centre +Intervenció quirúrgica\\n {24}${SECRET.centre}\\n[^]*Guide date +20/06/2031 \\(not an appointment\\)`));
  }));

  test("waiting lists: what La Meva Salut leaves out, or fills in with its own placeholder, is said to be missing", () => session(async (go) => {
    const { items } = JSON.parse((await go({ recordTrick: "gaps" }, ...WAITING, "--json")).out);
    assert.deepEqual(items.map((w: { status: null; about: string[]; notFound: string[] }) => [w.status, w.about.length, w.notFound]), [
      [null, 1, ["status", "about", "longestWait", "averageWait"]], [null, 2, ["status", "longestWait", "averageWait", "sentFrom"]],
    ]);
    const { out } = await go({ recordTrick: "gaps" }, ...WAITING);
    assert.match(out, /shows only one of the two/);
    assert.match(out, /Sent from +\(/);
    assert.doesNotMatch(out, /DD\/MM|NaN/);
  }));

  for (const args of [ACTIVE, PAST, WAITING]) test(`failures and old screens never look like a list: ${args.join(" ")}`, () => session(async (go) => {
    for (const [change, code] of [[{ error: true }, 10], [{ captcha: true }, 7], [{ dialog: true }, 7], [{ screen: "framed" }, 9], [{ screen: "unknown" }, 8], [{ brokenTitle: true }, 8], [{ delay: 60_000 }, 10], [{ laterSwap: true }, 6]] as const) failed(await go({ pastDiagnoses: 2, ...change }, ...args), code);
  }));

  test("strange cards never look like a list", () => session(async (go) => {
    for (const recordTrick of ["no mark", "other mark", "more text", "two names"] as const) for (const args of [ACTIVE, PAST]) failed(await go({ pastDiagnoses: 2, recordTrick }, ...args), 8);
    failed(await go({ recordTrick: "other heading" }, ...ACTIVE), 8);
    for (const recordTrick of ["other row", "row twice", "odd row", "deaf button", "three lines", "new state", "other heading"] as const) failed(await go({ recordTrick }, ...WAITING), 8);
    assert.deepEqual(JSON.parse((await go({ recordTrick: "no name" }, ...ACTIVE, "--json")).out).items[1], { name: null, active: true, date: null, notFound: ["name", "date"] });
  }));

  test("page text cannot imitate the tool, and only the known commands exist", () => session(async (go, w) => {
    for (const args of [ACTIVE, PAST, WAITING]) assert.doesNotMatch((await go({ hostile: true }, ...args)).out, CONTROL);
    for (const command of ["diagnoses 1", "diagnoses --window", "past-diagnoses", "waiting-lists 1", "unfold"]) assert.equal(await raw(w, command), "", command);
  }));
});
