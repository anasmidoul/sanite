import assert from "node:assert/strict";
import { test } from "node:test";
import { pdf, TABLE } from "./pdfs.ts";
import { RegionWorld } from "./region.ts";

const app = "hse/hseportal";

test("Comunitat Valenciana", async (t) => {
  const at: Record<string, string> = { [`${app}/inicio`]: "inicio.html", [`${app}/desconexion`]: "closed.html" };
  const w = await RegionWorld.open("comunitat-valenciana", { home: `${app}/inicio`, at, pages: { "lab.pdf": pdf([TABLE]), "denied.html": "<p>⛔ Acceso denegado. Serás redirigido...</p><p>Secreto</p>" } });
  try {
    await w.login();

    await t.test("goes through the menu of the region, not through the national one with the same words", async () => {
      assert.match((await w.page("open", "reports")).out, /\[\d+: Informe Clínico de Urgencias\]/);
      // The menu that was left open lies over the page.
      const p = await w.page("open", "labs");
      assert.match(p.out, /# Pruebas de Laboratorio\n12 resultados\nINFORME \| FECHA FIRMA \| FECHA MUESTRA \| CENTRO \| VISIBILIDAD\n\[\d+: Visualizar informe\] \| 28\/02\/2033 \|  \| C\.S\. INVENTADO 1 \|/);
      assert.match(p.out, /There seem to be more pages/);
      assert.match((await w.press(p, "Siguiente")).out, /17\/02\/2033 \|  \| C\.S\. INVENTADO 12 /);
      assert.doesNotMatch(p.out, /OTRA REGION/);
    });

    await t.test("opens a report, and never touches the button in its row that hides it", async () => {
      let p = await w.page("open", "labs");
      assert.equal((await w.press(p, "Mostrar informe", { yes: true })).code, 46);
      p = await w.press(p, "Visualizar informe");
      assert.match(p.out, /Zimbrina\s+\* 7,35\s+mg\/dL\s+4,10 - 6,20/);
      assert.equal(w.hits.filter((h) => h.endsWith("hit-hide")).length, 0);
    });

    await t.test("a list without reports says so in the site's words", async () => {
      const p = await w.press(await w.page("open", "reports"), "Informe Clínico de Urgencias");
      assert.match(p.out, /# Informe Clínico de Urgencias\nNo hay informes disponibles/);
    });

    await t.test("a summary that did not load is not taken for the list that was there before", async () => {
      await w.page("open", "labs");
      const { out } = await w.page("open", "summary");
      assert.match(out, /DID NOT FIND THE WAY|did NOT load\. The table/);
    });

    await t.test("reads nothing when the site refuses", async () => {
      at[`${app}/inicio`] = "denied.html";
      const { code, out, err } = await w.page("open", "labs");
      assert.equal(code, 44);
      assert.doesNotMatch(out + err, /Secreto|denegado/);
    });

    await t.test("logs out", async () => {
      at[`${app}/inicio`] = "inicio.html";
      await w.page("open", "labs");
      const { out } = await w.run("logout");
      assert.doesNotMatch(out, /could not be confirmed/);
    });
  } finally { await w.close(); }
});
