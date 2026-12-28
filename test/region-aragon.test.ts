import assert from "node:assert/strict";
import { test } from "node:test";
import { RegionWorld } from "./region.ts";

const TOTEM = "CitaPreviaTotem/citaprevia";
const [RECORD, FRAME] = ["portalsi/web/salud/servicios-prestaciones/carpeta-de-sanite", "portalsi/web/salud/tramites-gestiones/cita-previa"];

test("Aragón", async (t) => {
  const at: Record<string, string> = { [RECORD]: "home.html", [FRAME]: "frame.html", "CitaPreviaTotem/start.htm": "login.html", [`${TOTEM}/start.htm`]: "visits.html", [`${TOTEM}/crearcita.htm`]: "booked.html", [`${TOTEM}/anulacita.htm`]: "booked.html" };
  const w = await RegionWorld.open("aragon", { home: RECORD, at, pages: { "moved.html": '<script>location.href="/CitaPreviaTotem/start.htm"</script>', "expired.html": '<div id="sessionCaducada"><p>SECRETO</p></div>' } });
  const hits = (page: string) => w.hits.filter((h) => h.endsWith(page)).length;
  try {
    await w.login();

    await t.test("opens every part of the record", async () => {
      assert.match((await w.page("open", "meds")).out, /FICTICINA 20 mg comprimidos \| 1 cada 24 horas \| 03\/02\/2033/);
      assert.match((await w.page("open", "reports")).out, /14\/03\/2033[^]*Informe de consulta - Hospital Inventado - 02\/11\/2031[^]*Ver menos/);
      assert.match((await w.page("open", "summary")).out, /Zimbrosis inventada/);
      const p = await w.page("open", "waiting-lists");
      assert.match(p.out, /Oftalmología\. Fecha de inclusión: 09\/01\/2033/);
      assert.equal((await w.press(p, "Solicitar anulación", { yes: true })).code, 46);
      assert.equal((await w.press(p, "Mis datos", { yes: true })).code, 46);
      assert.equal(hits("/leave-list"), 0);
    });

    await t.test("the second login, for the visits, is not read, in a frame or not, and is no dead end", async () => {
      const frame = await w.press(await w.page("open", "meds"), "Cita primaria");
      assert.equal(frame.code, 44, frame.out);
      assert.doesNotMatch(frame.out + frame.err, /SECRETO|tarjeta/);
      assert.match((await w.page("open", "meds")).out, /FICTICINA/);
      at["CitaPreviaTotem/start.htm"] = "visits.html";
      assert.match((await w.press(await w.page("open", "meds"), "Cita primaria")).out, /12\/04\/2033\n10:20\nMédico de familia\n\[\d+: Anular cita\]/);
      at["CitaPreviaTotem/start.htm"] = "login.html";
    });

    await t.test("cancels only the visit that was asked for last, once, after two yeses", async () => {
      assert.match((await w.page("open", "past-appointments")).out, /15\/01\/2033 Enfermería/);
      let p = await w.page("open", "cancel");
      for (const name of ["Solicitar modificación", "Cambiar a telefónica"]) assert.equal((await w.press(p, name, { yes: true })).code, 46);
      assert.equal((await w.press(p, "Anular cita")).code, 47);
      p = await w.press(p, "Anular cita", { yes: true });
      assert.match(p.out, /12\/04\/2033 a las 10:20h[^]*IMPORTANT: One button cancels the visit at once/);
      assert.equal((await w.press(p, 'no words, sign "icono eliminar"', { yes: true })).code, 50);
      p = await w.press(p, "Cancelar", { yes: true });
      // The question that was closed would still answer together with this one.
      assert.equal((await w.press(p, 'no words, sign "icono eliminar"', { yes: true })).code, 50);
      p = await w.press(await w.page("open", "cancel"), 'no words, sign "icono eliminar"', { yes: true });
      assert.match(p.out, /21\/04\/2033 a las 09:05h/);
      assert.equal((await w.press(p, "Aceptar")).code, 47);
      assert.equal(hits("/anulacita.htm"), 0);
      p = await w.press(p, "Aceptar", { yes: true });
      assert.match(p.out, /Texto inventado: 21\/04\/2033 a las 09:05h\.[^]*UNKNOWN/);
      assert.doesNotMatch(p.out, /Texto inventado: 12\/04/);
      assert.equal(hits("/anulacita.htm"), 1);
      p = await w.press(await w.page("open", "cancel"), "Solicitar anulación", { yes: true });
      assert.match(p.out, /IMPORTANT: This only asks for the visit to be cancelled/);
    });

    await t.test("books once, and what books is never opened again", async () => {
      let p = await w.page("open", "book");
      assert.equal((await w.press(p, "09:10")).code, 47);
      p = await w.press(p, "09:10", { yes: true });
      assert.match(p.out, /¿Desea confirmar la cita para: Médico de familia, el martes 05\/04\/2033 a las 09:10h/);
      assert.equal((await w.press(p, "Aceptar")).code, 47);
      p = await w.press(p, "Aceptar", { yes: true });
      assert.match(p.out, /Debe indicar un motivo/);
      p = await w.page("fill", p.number("Motivo"), p.stamp, "Revisión");
      p = await w.press(p, "Aceptar", { yes: true });
      assert.match(p.out, /Texto inventado del resultado[^]*UNKNOWN/);
      await w.page("page");
      assert.match((await w.page("open", "appointments")).out, /12\/04\/2033/);
      assert.equal(hits("/crearcita.htm"), 1);
    });

    await t.test("an ended session is not read, and the logout is confirmed", async () => {
      at[`${TOTEM}/start.htm`] = "expired.html";
      const { code, out, err } = await w.page("open", "appointments");
      assert.equal(code, 44);
      assert.doesNotMatch(out + err, /SECRETO/);
      at[`${TOTEM}/start.htm`] = "visits.html";
      await w.page("open", "appointments");
      assert.doesNotMatch((await w.run("logout")).out, /could not be confirmed/);
      assert.equal(hits("/startExit.htm"), 1);
    });
  } finally { await w.close(); }
});
