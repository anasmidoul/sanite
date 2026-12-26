import assert from "node:assert/strict";
import { test } from "node:test";
import { sleep } from "./harness.ts";
import { pdf, TABLE } from "./pdfs.ts";
import { RegionWorld } from "./region.ts";

test("Castilla y León, the record, on pages that are only a guess", async (t) => {
  const at: Record<string, string> = { "capa/": "record.html", "capa/lib/web/viewer.html": "viewer.html", "capa/report.pdf": "report.pdf", "capa/logout": "start.html" };
  const w = await RegionWorld.open("castilla-y-leon", { home: "capa/", at, pages: { "report.pdf": pdf([TABLE]), "closed.html": "<h3>Secreto. Ha accedido a Carpeta del Paciente desde otra pestaña del navegador. Sesión finalizada por motivos de seguridad</h3>" } });
  try {
    await w.login();

    await t.test("opens its parts, also those in a closed group of the menu", async () => {
      const p = await w.page("open", "meds");
      assert.match(p.out, /Medicamento \| Inicio \| Fin\nINVENTOPRIL 10 MG \|  \| 10\/01\/2034/);
      assert.equal((await w.press(p, "Modificación de Datos de Contacto", { yes: true })).code, 46);
      assert.match((await w.page("open", "vaccines")).out, /Vacuna inventada 03\/10\/2032/);
      assert.match((await w.page("open", "summary")).out, /Diagnóstico inventado/);
    });

    await t.test("says that a part did not load when the old one stays on the page", async () => {
      await w.page("open", "meds");
      const { out } = await w.page("open", "appointments");
      assert.match(out, /INVENTOPRIL[^]*información puede no estar actualizada[^]*IMPORTANT: That part did NOT load/);
    });

    await t.test("a report opens in the site's own viewer, and is read as the document that it is", async () => {
      let p = await w.page("open", "reports");
      // The summary opened this group of the menu before, so the same press closes it.
      assert.doesNotMatch(p.out, /Informes de alta de urgencias/);
      p = await w.press(p, "Informes");
      p = await w.press(p, "Informes de alta de urgencias");
      p = await w.press(p, "Descargar");
      assert.match(p.out, /Zimbrina\s+\* 7,35\s+mg\/dL\s+4,10 - 6,20/);
    });

    await t.test("reads nothing without a login, although the address is the same", async () => {
      const refused = (p: { code: number | null; out: string; err: string }) => { assert.equal(p.code, 44); assert.doesNotMatch(p.out + p.err, /Secreto/); };
      const p = await w.page("page");
      at["capa/"] = "start.html";
      refused(await w.press(p, "Inicio"));
      at["capa/"] = "closed.html";
      await sleep(2_000);
      refused(await w.page("open", "meds"));
    });
  } finally { await w.close(); }
});
