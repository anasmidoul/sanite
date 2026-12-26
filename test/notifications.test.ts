import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { NORMAL, SECRET } from "./portal.ts";
import { CONTROL, failed, raw, session, World } from "./harness.ts";

const N = ["notifications"];
const JSON_ = ["notifications", "--json"];
const ROLLOUT = /^Aquest servei està en fase de prova|^Este servicio está en fase de prueba/;
const day = (i: number) => new Date(Date.UTC(2031, 11, 24 - i)).toISOString().slice(0, 10).split("-").reverse().join("/");
const item = (i: number, more: object = {}) => ({ date: day(i), title: `${SECRET.notice} ${i + 1}`, body: SECRET.noticeBody, unread: false, linkText: null, notFound: [], ...more });

/** Every step ends with the same proof: nothing was pressed but LMS's own next button, and the page was never opened by its address. */
const steps = (run: Parameters<typeof session>[0], first: Parameters<typeof session>[1] = {}) => session((go, w) => run(async (change, ...args) => {
  const result = await go(change, ...args);
  assert.deepEqual(w.portal.clicks.filter((c) => c !== "next page"), [], JSON.stringify(change));
  assert.ok(!w.portal.hits.some((h) => h.includes("/v2/llistat-notificacions")));
  assert.equal(w.portal.hits.some((h) => h.includes("/group/cps/")), Boolean(change.noticeTrick?.startsWith("old")) || args.includes("--window"), JSON.stringify(change));
  w.portal.hits.length = 0;
  return result;
}, w), first);

describe("notifications", { concurrency: 3 }, () => {
  test("all pages are read, in LMS's order, in Catalan and Spanish, and nothing is opened", () => steps(async (go, w) => {
    for (const lang of ["ca", "es"] as const) {
      const r = await go({ lang, notifications: 23, unread: 8 }, ...JSON_);
      assert.equal(r.code, 0, r.err);
      const { items, limits, lmsNotices, ...rest } = JSON.parse(r.out);
      assert.deepEqual({ ...rest, readAt: "" }, { schemaVersion: 1, source: "La Meva Salut", kind: "notifications", readAt: "", person: SECRET.person, representedBy: null, status: "ok", allPagesRead: true });
      assert.equal(lmsNotices.length, 1);
      assert.match(lmsNotices[0], ROLLOUT);
      assert.match(limits.join(), /^The tool opened no notification/);
      assert.deepEqual(items, Array.from({ length: 23 }, (_, i) => item(i, { unread: i < 8 })));
      assert.deepEqual(w.portal.clicks, ["next page", "next page", "next page"]);
    }
  }));

  test("one page, exactly six, and one more than that", () => steps(async (go, w) => {
    for (const notifications of [1, 6, 7, 12]) {
      const r = await go({ notifications, unread: 0 }, ...JSON_);
      assert.equal(r.code, 0, r.err);
      const { items, allPagesRead } = JSON.parse(r.out);
      assert.deepEqual([items, allPagesRead], [Array.from({ length: notifications }, (_, i) => item(i)), true]);
      assert.equal(w.portal.clicks.length, notifications > 6 ? 1 : 0);
    }
    const { out } = await go({ notifications: 1, associated: true }, ...N);
    assert.match(out, new RegExp(`\\n1 notification\\n\\n1\\. 24/12/2031 {2}${SECRET.notice} 1\\n {3}Unread +yes\\n {3}Text +${SECRET.noticeBody}\\n\\nLa Meva Salut says: Aquest servei[^\\n]*\\nLa Meva Salut says: Pots canviar de perfil[^\\n]*\\nNote: The tool opened no notification`));
  }));

  test("empty titles and texts, links, and texts that read like LMS's own", () => steps(async (go) => {
    for (const lang of ["ca", "es"] as const) {
      const r = await go({ lang, notifications: 11, unread: 3, variety: true }, ...JSON_);
      assert.equal(r.code, 0, r.err);
      const { items, allPagesRead, lmsNotices } = JSON.parse(r.out);
      assert.deepEqual([allPagesRead, lmsNotices.length], [true, 1]);
      assert.deepEqual(items.slice(0, 7), [
        item(0, { unread: true }), item(1, { unread: true, title: null, notFound: ["title"] }), item(2, { unread: true, body: null, notFound: ["body"] }),
        item(3, { body: "Ja ho saps. Leída. Fecha: 01/01/2030" }), item(4, { body: "Primera línia.\nSegona línia." }),
        item(5, { linkText: "Consulta la campanya" }), item(6, { linkText: lang === "ca" ? "Obrir enllaç extern" : "Abrir enlace externo" }),
      ]);
      assert.match(items[7].title, /^No t/);
      assert.match(items[8].title, /99 resultats$/);
      assert.deepEqual(items[10], item(10, { notFound: ["linkText"] }));
      assert.equal(items.length, 11);
    }
    const { out } = await go({ notifications: 6, unread: 0, variety: true }, ...N);
    assert.match(out, /\n2\. 23\/12\/2031 {2}\(title not found on the page\)\n {3}Unread +no\n[^]*\n3\. [^]*Text +\(not found on the page\)\n[^]*Link shown as +Consulta la campanya\n/);
    assert.match(out, /\n {3}Text +Primera línia\.\n {4,}Segona línia\.\n/);
    assert.doesNotMatch(out, /WARNING/);
    assert.match((await go({ notifications: 11, variety: true }, ...N)).out, /Link shown as +\(not found on the page\)/);
  }));

  test("none is said only when LMS says it", () => steps(async (go) => {
    for (const lang of ["ca", "es"] as const) {
      const none = await go({ lang, notifications: 0, laterDelay: 1_500 }, ...N);
      assert.equal(none.code, 0, none.err);
      assert.match(none.out, /\nLa Meva Salut shows no notifications\.\n/);
    }
    assert.equal(JSON.parse((await go({ notifications: 0 }, ...JSON_)).out).status, "empty");
    // LMS says "none" for an answer without content too. Its own bell can tell that this is not so.
    for (const lang of ["ca", "es"] as const) failed(await go({ lang, notifications: 0, noticeTrick: "lost" }, ...N), 10);
    failed(await go({ laterText: "No hi ha res." }, ...N), 8);
    for (const noticeTrick of ["alert", "blank", "no h1", "no h2", "no button", "wrong count"] as const) failed(await go({ notifications: 0, noticeTrick }, ...N), 8);
  }));

  test("a page that is not as expected is never shown as a list", () => steps(async (go) => {
    for (const noticeTrick of ["no h1", "no h2", "no button", "no date", "missing part", "strange item", "strange state", "other label", "wrong count", "extra part", "stray button"] as const)
      failed(await go({ notifications: 3, noticeTrick }, ...N), 8);
  }));

  test("failures, a slow page, the old page and a missing bell are all said", () => steps(async (go) => {
    for (const lang of ["ca", "es"] as const) failed(await go({ lang, laterError: true }, ...N), 10);
    failed(await go({ laterDelay: 60_000 }, ...N), 10);
    failed(await go({ noticeTrick: "old page" }, ...N), 9);
    failed(await go({ bell: false }, ...N), 26);
    // Its menu says that LMS uses the older page. Nobody knows what that one marks as read, so it is not even opened.
    for (const lang of ["ca", "es"] as const) {
      const older = await go({ lang, older: true }, ...N);
      failed(older, 9);
      assert.match(older.err, /older version of this page[^]*does NOT mean that it is empty[^]* notifications --window\n.*marks your notifications as read/);
      assert.equal((await go({ lang, older: true }, "inspect", "notifications")).code, 9);
    }
    failed(await go({ dialog: true }, ...N), 7);
    failed(await go({ captcha: true }, ...N), 7);
    failed(await go({ screen: "refused" }, ...N), 7);
    // A slow page, the old page for a moment, an agenda that fails, and one that never answers: the notifications are still there.
    for (const change of [{ laterDelay: 2_500, delay: 1_000 }, { noticeTrick: "old page first" as const }, { error: true }, { delay: 40_000, laterDelay: 60 }]) {
      const r = await go(change, ...N);
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, /\n2 notifications\n/);
    }
  }));

  test("the page opens in the window when the person asks for it, on older accounts too, and nothing in it is pressed", () => session(async (go, w) => {
    const window = [...N, "--window"];
    for (const lang of ["ca", "es"] as const) for (const older of [false, true]) {
      w.portal.hits.length = 0;
      const r = await go({ lang, older }, ...window);
      assert.equal(r.code, 0, r.err);
      assert.equal(r.out, `Person: ${SECRET.person}\n\nThe page with the notifications is open in the Chrome window.\n`);
      assert.deepEqual([w.portal.clicks, w.portal.hits.some((h) => h.endsWith("/group/cps/llistat-notificacions"))], [[], older]);
      // Then its structure can be reported, without a word of the page.
      const page = await go({ lang, older }, "inspect", "page");
      assert.match(page.out, older ? /iframe \[frame, same site\]\n +body\n +h1 \(text hidden\)/ : /"Llistat de notificacions"|"Listado de notificaciones"/);
      assert.ok(![SECRET.heading, SECRET.notice, SECRET.noticeBody, SECRET.medA].some((x) => page.out.includes(x)));
    }
    failed(await go({ bell: false }, ...window), 26);
    assert.doesNotMatch((await go({ bell: false }, "inspect", "page")).out, /dialog/); // The profile menu is closed again.
    failed(await go({ dialog: true }, ...window), 7);
    failed(await go({ laterError: true }, ...window), 10);
    failed(await go({ noticeTrick: "elsewhere" }, ...window), 8);
    failed(await go({ older: true, laterSwap: true }, ...window), 6);
    assert.equal(await raw(w, "ai notifications --window"), "");
    assert.equal((await go({}, ...window, "--json")).code, 2);
  }));

  test("a list that changes between two pages is not shown, and a wrong count is said", () => steps(async (go) => {
    for (const noticeTrick of ["one more", "one more unread"] as const) failed(await go({ notifications: 7, noticeTrick }, ...N), 10);
    // The number of the new page stands over the old items for a moment.
    const late = await go({ notifications: 8, noticeTrick: "late items" }, ...JSON_);
    assert.equal(late.code, 0, late.err);
    assert.deepEqual(JSON.parse(late.out).items, Array.from({ length: 8 }, (_, i) => item(i, { unread: i < 1 })));
    const uncounted = await go({ notifications: 7, uncounted: true }, ...N);
    assert.match(uncounted.out, /WARNING: .*may be PARTIAL/);
    for (const [noticeTrick, shown] of [["wrong total", 7], ["odd pager", 6]] as const) {
      const { out } = await go({ notifications: 7, unread: 0, noticeTrick }, ...N);
      assert.match(out, new RegExp(`\\n${shown} notifications\\n`));
      assert.match(out, /WARNING: .*may be PARTIAL/);
    }
  }));

  test("another person's record is never shown, and page text stays text", () => steps(async (go) => {
    for (const args of [N, JSON_]) {
      const r = await go({ hostile: true, notifications: 7, variety: true }, ...args);
      assert.equal(r.code, 0, r.err);
      assert.ok(r.out.includes(`${SECRET.notice} 7`) && r.out.includes("Consulta la campanya"));
      assert.doesNotMatch(r.out, CONTROL);
    }
    failed(await go({ hostile: true, laterSwap: true }, ...N), 6);
    failed(await go({ hostile: true, notifications: 7, swapAtPage: true }, ...N), 6);
  }, { hostile: true }));

  test("a represented person's own notifications", () => steps(async (go) => {
    const { person, representedBy, items } = JSON.parse((await go({}, ...JSON_)).out);
    assert.deepEqual([person, representedBy, items.length], [SECRET.child, SECRET.person, 2]);
  }, { ward: true }));

  test("a waiting room or an ended session stops it", async () => {
    for (const [change, code] of [[{ laterAway: "queue" }, 7], [{ laterAway: "login" }, 4], [{ expiredBanner: true }, 4], [{ loggedIn: false }, 4]] as const) {
      const w = await World.create();
      try {
        await w.login();
        w.portal.scenario = { ...NORMAL, loggedIn: true, ...change };
        failed(await w.run(...N), code);
        assert.deepEqual(w.portal.clicks, []);
      } finally { await w.close(); }
    }
  });

  test("inside the page of notifications only the next button can be pressed", () => steps(async (go, w) => {
    // A control there that the tool would press anywhere else.
    failed(await go({ noticeTrick: "false menu" }, ...N), 7);
    assert.deepEqual(w.portal.clicks, []);
  }));

  test("the tool has no way to send keys or invented mouse events", () => {
    const source = (file: string) => readFileSync(new URL(`../src/${file}.ts`, import.meta.url), "utf8");
    for (const file of ["agent", "lms", "chrome", "daemon"]) assert.doesNotMatch(source(file), /Input\.|dispatchEvent|KeyboardEvent/, file);
    // The two exceptions, both on the older booking site: after the tool chose an hour in a drop-down or wrote the patient's words in the box, that page is told so. None names a key.
    assert.deepEqual(source("older").match(/Input\.|dispatchEvent.*?;|KeyboardEvent/g), ['dispatchEvent(new Event(name, { bubbles: true }));', 'dispatchEvent(new Event("change", { bubbles: true }));'].reverse());
  });
});
