import assert from "node:assert/strict";
import { test } from "node:test";
import { pdf, TABLE } from "./pdfs.ts";
import { type Pages, RegionWorld } from "./region.ts";

test("País Vasco", async (t) => {
  const pages: Pages = { "documents/report.pdf": pdf([TABLE]), "hit-book": "", "hit-cancel": "", "c22/book.html": '<script>location.href="/o22PlamWar/iniciologin.do"</script>' };
  const at: Record<string, string> = { "o22PlamWar/iniciologin.do": "book-login.html", "c22/hours.html": "hours.html" };
  const w = await RegionWorld.open("pais-vasco", { at, pages });
  const hits = (page: string) => w.hits.filter((h) => h.endsWith(page)).length;
  try {
    await w.login();

    await t.test("opens every part by its words, waits for it, and goes back to the first page if needed", async () => {
      const meds = await w.page("open", "meds");
      assert.match(meds.out, /FICTICINA 20 mg comprimidos[^]*Próxima recogida: 05\/04\/2033[^]*There seem to be more pages/);
      assert.equal((await w.press(meds, "Suspendidos")).code, 0);
      assert.match((await w.page("open", "past-appointments")).out, /# Actividad/);
      const visits = await w.page("open", "appointments");
      assert.match(visits.out, /# Actividad\nCita - Medicina de familia - 12\/04\/2033 10:20 - Código de Cita: 000000/);
      const waiting = await w.page("open", "waiting-lists");
      assert.match(waiting.out, /Hospital Inventado\. Oftalmología \| En lista \| 09\/01\/2033/);
      assert.equal((await w.press(waiting, "Reclamación", { yes: true })).code, 46);
      assert.match((await w.page("open", "vaccines")).out, /Vacuna inventada - 04\/10\/2032/);
      const labs = await w.page("open", "labs");
      assert.match(labs.out, /20\/03\/2033 \| Analítica \| Pendiente de resultado/);
      assert.match((await w.press(labs, "Ver informe")).out, /Zimbrina\s+\* 7,35\s+mg\/dL/);
      assert.match((await w.page("open", "reports")).out, /02\/03\/2033 \| Analítica \| Finalizada/);
      assert.equal(hits("/hidden.html"), 0);
    });

    await t.test("cancels only after a yes, and sends no reminder", async () => {
      let p = await w.page("open", "cancel");
      assert.equal((await w.press(p, "Recordatorio de cita", { yes: true })).code, 46);
      assert.equal((await w.press(p, "Anular")).code, 47);
      p = await w.press(p, "Anular", { yes: true });
      assert.match(p.out, /«No cancelar la cita» keeps it/);
      assert.equal((await w.press(p, "Sí, cancelar la cita")).code, 47);
      assert.equal(hits("/hit-cancel"), 0);
      p = await w.press(p, "Sí, cancelar la cita", { yes: true });
      assert.match(p.out, /Texto inventado del resultado[^]*UNKNOWN/);
      assert.equal(hits("/hit-cancel"), 1);
    });

    await t.test("the login of the booking site is not read, by its address or by its form", async () => {
      for (const page of ["c22/book.html", "c22/book-login.html"]) {
        const { code, out, err } = await w.page("open", "book");
        assert.equal(code, 44, page + out);
        assert.doesNotMatch(out + err, /SECRETO|Apellido/);
        delete pages["c22/book.html"];
        at["c22/book.html"] = "book-login.html";
      }
      at["c22/book.html"] = "book.html";
    });

    await t.test("on the booking site every button after the hour needs a yes, and the code is the proof", async () => {
      let p = await w.press(await w.page("open", "book"), "Pedir una nueva cita");
      p = await w.press(p, "Presencial");
      assert.equal((await w.press(p, "09:20")).code, 47);
      p = await w.press(p, "09:20", { yes: true });
      assert.match(p.out, /09:20 \(chosen\)/);
      assert.doesNotMatch(p.out, /Código de Cita/);
      assert.equal((await w.press(p, "Confirmar cita")).code, 47);
      assert.equal(hits("/hit-book"), 0);
      p = await w.press(p, "Confirmar cita", { yes: true });
      assert.match(p.out, /Código de Cita: 000000[^]*UNKNOWN[^]*IMPORTANT: The «Código de Cita» with its number is the only proof/);
      assert.equal(hits("/hit-book"), 1);
      assert.match((await w.page("open", "meds")).out, /FICTICINA/);
    });

    await t.test("in Basque the ways are found too, and an ended session is not read", async () => {
      pages["home.html"] = '<nav><a href="/home.html">Hasiera</a></nav><section><h2>Tratamendu aktiboa</h2><p>FICTICINA</p><a href="/meds.html">ikusi gehiago</a></section><section><h2>Jarduera</h2><p>12/04/2033</p><a href="/activity.html">ikusi gehiago</a></section>';
      await w.press(await w.page("open", "meds"), "Inicio");
      assert.match((await w.page("open", "appointments")).out, /# Actividad/);
      pages["meds.html"] = '<script>location.href="/web/guest/acceso"</script>';
      pages["web/guest/acceso"] = "<p>SECRETO</p>";
      const { code, out, err } = await w.page("open", "meds");
      assert.equal(code, 44);
      assert.doesNotMatch(out + err, /SECRETO/);
    });
  } finally { await w.close(); }
});

test("País Vasco: logs out behind the name of the user", async () => {
  const w = await RegionWorld.open("pais-vasco");
  try {
    await w.login();
    assert.doesNotMatch((await w.run("logout")).out, /could not be confirmed/);
    assert.ok(w.hits.some((h) => h.endsWith("/web/guest/acceso")));
  } finally { await w.close(); }
});
