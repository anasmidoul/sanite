import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { SECRET } from "./portal.ts";
import { sleep, until, World } from "./harness.ts";

/** Files under the private folder whose name or content says that a report was saved. */
const saved = (w: World) => readdirSync(w.base, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`)
  .filter((path) => { try { return /\.pdf|crdownload|\/downloads\//i.test(path) || readFileSync(path).includes("Informe d'an"); } catch { return false; } });

describe("opening a report", { concurrency: 3 }, () => {
  test("its text is shown, from memory, and nothing is saved", async () => {
    const w = await World.create();
    try {
      await w.login();
      for (const n of [3, 12]) {
        w.portal.clicks.length = 0;
        const r = await w.run("reports", String(n));
        assert.equal(r.code, 0, r.err);
        assert.ok(r.out.includes(`Person: ${SECRET.person}`) && r.out.includes(`${n}. `) && r.out.includes(`${SECRET.report} ${n}\n`));
        assert.match(r.out, /--- Page 1 of 2 ---\n {3}Informe[^]*\n {3}Zimbrina +\* 7,35 +mg\/dL +4,10 - 6,20\n[^]*--- Page 2 of 2 ---\n {3}Comentari de la segona pàgina\n/);
        // oxlint-disable-next-line no-control-regex
        assert.doesNotMatch(r.out, /\u001b|^Person: Algú/m);
        assert.deepEqual(w.portal.clicks, [...(n > 10 ? ["next page"] : []), `Descarregar ${SECRET.report} ${n}`, "saved"]);
      }
      await sleep(500);
      assert.deepEqual(saved(w), []);
      // The page is as it was: the list still works, and so does logout.
      assert.equal((await w.run("reports")).code, 0);
      const none = await w.run("reports", "24");
      assert.deepEqual([none.code, none.out], [20, ""]);
      assert.match(none.err, /no report with that number\. La Meva Salut lists 23, /);
      w.portal.scenario.bareReport = true;
      assert.equal((await w.run("reports", "2")).code, 22);
      assert.equal((await w.run("reports")).code, 0);
      assert.equal((await w.run("reports", "2")).code, 21);
      assert.doesNotMatch((await w.run("logout")).out, /could not/);
    } finally { await w.close(); }
  });

  test("a scan, a damaged file or an unclear text shows no values, and the original opens instead", async () => {
    const w = await World.create();
    try {
      await w.login();
      for (const [file, code, why] of [["scan", 23, /a picture, not text/], ["unclear", 24, /not certain how to read this report[^]*\(check \d+\)/], ["broken", 25, /damaged, locked or larger/], ["none", 10, /did not answer/]] as const) {
        w.portal.scenario.file = file;
        w.portal.clicks.length = 0;
        const r = await w.run("reports", "1");
        assert.deepEqual([r.code, r.out], [code, ""], r.err);
        assert.match(r.err, why);
        if (code !== 10) assert.match(r.err, /no values are shown[^]*Opening the original in the Chrome window instead[^]*It is open now, in a new tab/);
        assert.equal(w.portal.clicks.filter((c) => c.startsWith("Descarregar")).length, code === 10 ? 1 : 2);
      }
      // The original does not open either. What is wrong with the report is still what counts.
      w.portal.scenario.file = "scan";
      w.portal.clicks.length = 0;
      const going = w.run("reports", "1");
      await until(() => w.portal.clicks.includes("saved"));
      w.portal.scenario.file = "none";
      const twice = await going;
      assert.deepEqual([twice.code, twice.out], [23, ""]);
      assert.match(twice.err, /a picture, not text[^]*\nsalud: La Meva Salut did not answer properly/);
      assert.doesNotMatch(twice.err, /It is open now/);
      assert.deepEqual(saved(w), []);
      // It arrives after the tool gave up. Chrome must refuse to save it.
      Object.assign(w.portal.scenario, { file: "text", fileDelay: 5_500 });
      w.portal.clicks.length = 0;
      assert.equal((await w.run("reports", "1")).code, 10);
      await until(() => w.portal.clicks.includes("saved"));
      await sleep(500);
      assert.deepEqual(saved(w), []);
    } finally { await w.close(); }
  });

  test("a number never means another report, and a login page is left at once", async () => {
    const w = await World.create({ twins: true, reports: 4 });
    try {
      await w.login();
      assert.equal((await w.run("reports")).code, 0);
      assert.equal((await w.run("reports", "3")).code, 0);
      w.portal.clicks.length = 0;
      w.portal.scenario.onTop = true; // Number 3 now looks the same, and is another one.
      assert.equal((await w.run("reports", "3")).code, 22);
      assert.deepEqual(w.portal.clicks, []);
      assert.equal((await w.run("reports")).code, 0);
      Object.assign(w.portal.scenario, { signsOut: true, fileDelay: 5_000 });
      assert.equal((await w.run("reports", "1")).code, 4);
      assert.match(w.portal.clicks.join(), /page is clean/);
      assert.deepEqual(saved(w), []);
    } finally { await w.close(); }
  });

  test("the person changes, or the user stops, while a report is on its way", async () => {
    const w = await World.create({ fileDelay: 2_000 });
    try {
      await w.login();
      const going = w.spawn("reports", "1");
      const done = w.finish(going);
      await until(() => w.portal.clicks.some((c) => c.startsWith("Descarregar")));
      going.kill("SIGINT");
      await done;
      await until(() => w.portal.clicks.includes("saved"));
      await sleep(500);
      assert.deepEqual(saved(w), []);
      assert.match((await w.run("status")).out, /A session is open/);
      w.portal.scenario.swapAtFile = true;
      const other = await w.run("reports", "1");
      assert.deepEqual([other.code, other.out], [6, ""]);
    } finally { await w.close(); }
  });

  test("a report without a title still has its document", async () => {
    const w = await World.create({ title: "", reports: 1 });
    try {
      await w.login();
      const [item] = JSON.parse((await w.run("reports", "--json")).out).items;
      assert.deepEqual([item.title, item.pdf, item.notFound], [null, true, ["title"]]);
      assert.equal((await w.run("reports", "1")).code, 0);
    } finally { await w.close(); }
  });

  test("the original opens in the window, and the next commands still work", async () => {
    const w = await World.create();
    try {
      await w.login();
      w.portal.scenario.file = "scan";
      const r = await w.run("reports", "1", "--window");
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, new RegExp(`1\\. 02/11/2031 {2}${SECRET.report} 1\\n[^]*open in a new tab`));
      assert.equal((await w.run("reports", "--json")).code, 0);
      assert.equal((await w.run("meds")).code, 0);
      assert.deepEqual(saved(w), []);
      assert.doesNotMatch((await w.run("logout")).out, /could not/);
    } finally { await w.close(); }
  });
});
