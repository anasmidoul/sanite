import assert from "node:assert/strict";
import { test } from "node:test";
import { type Pages, RegionWorld } from "./region.ts";

test("Illes Balears", async (t) => {
  const pages: Pages = { "hit-cancel": "", "secur/logout.jsp": '<script>location.href="/es/"</script>' };
  const at: Record<string, string> = {
    "es/": "home.html", "es/menu-citas/proximas": "visits.html", "es/menu-citas/anteriores": "past.html", "es/menu-citas/espera": "waiting.html", "es/menu-citas/nueva-cita": "book.html",
    "es/menu-citas/proximas/anular-cita": "hospital.html", "es/menu-medicacion/hoja": "meds.html", "es/menu-historia/informes": "reports.html", "es/menu-historia/resultados": "labs.html",
  };
  const w = await RegionWorld.open("illes-balears", { home: "es/", at, pages });
  const hits = (page: string) => w.hits.filter((h) => h.endsWith(page)).length;
  /** Up to the visits that the site offers. */
  const offered = async () => {
    let p = await w.page("open", "book");
    for (const name of ["Elija un área", "Profesional sanitario", "Seleccione un tipo", "Dolor de cabeza"]) p = await w.press(p, name);
    return p;
  };
  try {
    await w.login();

    await t.test("opens every part, waits for it, and takes no hidden words and no error for an empty list", async () => {
      const meds = await w.page("open", "meds");
      assert.match(meds.out, /Inventamol 500 mg comprimidos\n1 comprimido cada 8 horas/);
      assert.doesNotMatch(meds.out, /No cuenta con|Cargando/);
      assert.equal((await w.press(meds, "Trámites", { yes: true })).code, 46);
      const reports = await w.page("open", "reports");
      assert.match(reports.out, /Error al obtener los documentos[^]*IMPORTANT: This is an error of the site\. It does NOT mean that there is nothing/);
      assert.doesNotMatch(reports.out, /No se han encontrado/);
      assert.match((await w.page("open", "labs")).out, /Analítica inventada 02\/03\/2033/);
      const past = await w.page("open", "past-appointments");
      assert.match(past.out, /Cita inventada 10\/01\/2033/);
      assert.doesNotMatch(past.out, /No hay citas/);
      assert.match((await w.page("open", "waiting-lists")).out, /Usted no se encuentra actualmente en ninguna lista de espera/);
    });

    await t.test("books once after a yes, and says it when the site says nothing", async () => {
      let p = await offered();
      assert.match(p.out, /press to open this\]\nLunes 07\/03\/2033 - 09:20|Lunes 07\/03\/2033 - 09:20 \/ Centro/);
      const card = p.out.match(/\[(\d+): [^\]]*\](?=\nLunes 07)|\[(\d+): Lunes 07/)!;
      p = await w.page("press", card[1] ?? card[2]!, p.stamp, "yes");
      assert.match(p.out, /¿Desea confirmar su cita en Centro de Salud Inventado \?[^]*IMPORTANT: This question does not say the day and the hour/);
      assert.equal((await w.press(p, "Confirmar")).code, 47);
      assert.equal(hits("/hit-book"), 0);
      const silent = await w.press(p, "Confirmar", { yes: true });
      assert.doesNotMatch(silent.out, /reservada correctamente/);
      assert.match(silent.out, /UNKNOWN/);
      assert.equal(hits("/hit-book"), 1);

      pages["hit-book"] = "";
      p = await w.press(await offered(), "Otras fechas");
      p = await w.page("fill", p.number("Fecha"), p.stamp, "09/03/2033");
      const other = p.out.match(/\[(\d+): [^\]]*\](?=\nMiércoles)|\[(\d+): Miércoles/)!;
      p = await w.page("press", other[1] ?? other[2]!, p.stamp, "yes");
      p = await w.press(p, "Confirmar", { yes: true });
      assert.match(p.out, /Cita reservada correctamente[^]*Miércoles 09\/03\/2033 - 10:40[^]*IMPORTANT: The list of the visits can be late/);
      assert.equal(hits("/hit-book"), 2);
    });

    await t.test("cancels a visit of primary care after a yes", async () => {
      let p = await w.page("open", "cancel");
      assert.match(p.out, /Lunes 07\/03\/2033 - 09:20/);
      p = await w.press(p, "Anular cita", { yes: true });
      assert.match(p.out, /IMPORTANT: This question does not say which visit/);
      assert.equal((await w.press(p, "Anular")).code, 47);
      assert.equal(hits("/hit-cancel"), 0);
      p = await w.press(p, "Anular", { yes: true });
      assert.match(p.out, /Su cita ha sido cancelada correctamente/);
      assert.equal(hits("/hit-cancel"), 1);
    });

    await t.test("never sends the request for a visit in a hospital, and says that it cancels nothing", async () => {
      const p = await w.press(await w.page("open", "cancel"), "Solicitar anulación", { yes: true });
      assert.match(p.out, /IMPORTANT: The form for hospital visits only sends a request/);
      for (const name of ["Siguiente", "Enviar"]) assert.equal((await w.press(p, name, { yes: true })).code, 46);
      assert.equal(hits("/hit-hospital"), 0);
    });

    await t.test("a page for guests is not read, and the logout is confirmed", async () => {
      at["es/menu-citas/proximas"] = "guest.html";
      const { code, out, err } = await w.page("open", "appointments");
      assert.equal(code, 44);
      assert.doesNotMatch(out + err, /SECRETO/);
      await w.page("open", "meds");
      at["es/"] = "guest.html";
      assert.doesNotMatch((await w.run("logout")).out, /could not be confirmed/);
      assert.equal(hits("/secur/logout.jsp"), 1);
    });
  } finally { await w.close(); }
});
