import assert from "node:assert/strict";
import { test } from "node:test";
import { pdf, TABLE } from "./pdfs.ts";
import { RegionWorld } from "./region.ts";

test("Galicia", async (t) => {
  const at: Record<string, string> = Object.fromEntries(["home", "schedule", "activity", "sergas-reports", "surgical-waiting-list"].map((n) => [`EPACI_epaciente/${n}`, "app.html"]));
  const w = await RegionWorld.open("galicia", { home: "EPACI_epaciente/home", at, pages: {
    "x.pdf": pdf([TABLE]), "public.html": "<h1>Secreto público</h1><button>Acceder a É-Saúde</button>",
    "expired.html": '<p>Secreto detrás</p><div role="dialog"><h3>Por favor, confirma</h3><p>El recurso solicitado requiere autenticación. ¿Deseas iniciar sesión?</p><button>NO</button><button>SI</button></div>',
  } });
  try {
    await w.login();

    await t.test("reads each visit once, and only after it has loaded", async () => {
      const { out } = await w.page("open", "appointments");
      assert.equal(out.match(/12\/04\/2033 10:20/g)?.length, 1);
      assert.match(out, /# Oftalmología\nNo se efectuará el 20\/04\/2033/);
      assert.doesNotMatch(out, /No tiene citas registradas|Loading|STILL LOADING/);
    });

    await t.test("shows the other parts, and an error in the site's words", async () => {
      const p = await w.page("open", "past-appointments");
      assert.match(p.out, /= 2033\. It can be: 2033 \| 2032\][^]*02\/02\/2033 Medicina de familia/);
      assert.match((await w.page("open", "waiting-lists")).out, /hay errores en el servicio y no se puede mostrar/);
    });

    await t.test("opens a report and the medicines, which the page saves as files", async () => {
      const p = await w.page("open", "reports");
      assert.match(p.out, /a partir del: 09\/04\/2033/);
      assert.match((await w.press(p, "14/03/2033")).out, /Zimbrina\s+\* 7,35\s+mg\/dL/);
      assert.match((await w.press(await w.page("open", "meds"), "Hoja de medicación activa")).out, /Zimbrina\s+\* 7,35\s+mg\/dL/);
    });

    await t.test("never changes the person or the profile, and does not go to the booking site", async () => {
      const p = await w.page("open", "meds");
      for (const name of ["Volver a ser yo", "O teu espazo", "Pedir cita previa"]) assert.equal((await w.press(p, name, { yes: true })).code, 46, name);
    });

    await t.test("reads nothing when the session has ended", async () => {
      at["EPACI_epaciente/schedule"] = "expired.html";
      at["EPACI_epaciente/home"] = "public.html";
      for (const part of ["appointments", "meds"]) {
        const { code, out, err } = await w.page("open", part);
        assert.equal(code, 44, part);
        assert.doesNotMatch(out + err, /Secreto|autenticación/);
      }
      at["EPACI_epaciente/home"] = "app.html";
      await w.page("open", "meds");
    });

    await t.test("logs out through the menu under the patient's name", async () => {
      const { out } = await w.run("logout");
      assert.doesNotMatch(out, /could not be confirmed/);
    });
  } finally { await w.close(); }
});
