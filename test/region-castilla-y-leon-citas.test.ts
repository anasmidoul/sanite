import assert from "node:assert/strict";
import { test } from "node:test";
import { RegionWorld } from "./region.ts";

test("Castilla y León, booking", async (t) => {
  const w = await RegionWorld.open("castilla-y-leon-citas", { home: "CitaPreviaWeb/#/citas", at: { "CitaPreviaWeb/": "app.html" } });
  const hits = (page: string) => w.hits.filter((h) => h.endsWith(page)).length;
  /** The form for the day and the hour, filled in. */
  const form = async (day: string) => {
    let p = await w.page("open", "book");
    p = await w.page("fill", p.number("Seleccione la categoría"), p.stamp, "MEDICO", "DE", "FAMILIA");
    p = await w.page("fill", p.number("Seleccione su motivo"), p.stamp, "MOTIVO", "INVENTADO");
    p = await w.press(p, "Solicitar Cita");
    return w.page("fill", p.number("no words"), p.stamp, day);
  };
  try {
    await w.login();

    await t.test("waits for the visits, although the page says at first that there are none", async () => {
      const p = await w.page("open", "appointments");
      assert.match(p.out, /FECHA \| HORA \| TIPO CITA[^\n]*\n18\/05\/2033 \| 09:40 \| DEMANDA \| ENFERMERIA/);
      assert.doesNotMatch(p.out, /No existen citas|Enviar resguardo|¿Seguro/);
      assert.match((await w.press(p, "Citas Especializada", { yes: true })).out, /02\/06\/2033 \| 12:15 \| HOSPITAL INVENTADO \| OFTALMOLOGIA/);
    });

    await t.test("sends nothing to the desk and nothing by e-mail", async () => {
      let p = await w.page("open", "appointments");
      for (const name of ["(Enviar por E-mail)", "Cancelar/Cambiar paciente"]) assert.equal((await w.press(p, name, { yes: true })).code, 46, name);
      p = await w.press(p, "Área Administrativa", { yes: true });
      assert.equal((await w.press(p, "Enviar", { yes: true })).code, 46);
      assert.equal(hits("hit-mail") + hits("hit-desk"), 0);
    });

    await t.test("an hour is held only after a yes, with a warning, and is given back", async () => {
      let p = await form("20/05/2033");
      assert.match(p.out, /IMPORTANT: «Reservar» books nothing yet, but the site then HOLDS a real hour/);
      assert.equal((await w.press(p, "Reservar")).code, 47);
      assert.equal(hits("held"), 0);
      p = await w.press(p, "Reservar", { yes: true });
      assert.match(p.out, /La primera cita disponible es el 20\/05\/2033 a las 10:20[^]*IMPORTANT: The site is HOLDING this hour now/);
      assert.equal(hits("held"), 1);
      // The message lies over the page, so nothing else can be pressed before it is answered.
      assert.notEqual((await w.page("open", "appointments")).code, 0);
      assert.equal((await w.press(p, "Aceptar")).code, 47);
      await w.press(p, "Cancelar", { yes: true });
      assert.deepEqual([hits("released"), hits("hit-book")], [1, 0]);
      // The first one with this name is «Cancelar/Cambiar paciente».
      p = await w.press(await w.page("page"), "Cancelar", { nth: 2, yes: true });
      assert.equal(p.code, 0);
      assert.doesNotMatch(p.out, /Reservar/);
    });

    await t.test("says in the site's words that no hour is free", async () => {
      const p = await w.press(await form("30/05/2033"), "Reservar", { yes: true });
      assert.match(p.out, /No hay huecos libres/);
      await w.press(p, "OK");
    });

    await t.test("books the hour after a second yes, and shows it in the list", async () => {
      let p = await w.press(await form("21/05/2033"), "Reservar", { yes: true });
      p = await w.press(p, "Aceptar", { yes: true });
      assert.match(p.out, /Su cita ha sido confirmada/);
      await w.press(p, "OK");
      assert.match((await w.page("open", "appointments")).out, /21\/05\/2033 \| 10:20 \| DEMANDA \| MEDICO DE FAMILIA/);
      assert.equal(hits("hit-book"), 1);
    });

    await t.test("cancels the visit that the question names", async () => {
      let p = await w.press(await w.page("open", "cancel"), "(Anular Cita)");
      assert.match(p.out, /Se va a anular la siguiente cita:[^]*Profesional: Gil Ficticio[^]*18\/05\/2033 09:40/);
      assert.equal((await w.press(p, "SI")).code, 47);
      p = await w.press(p, "NO");
      assert.equal(hits("hit-cancel"), 0);
      p = await w.press(await w.press(p, "(Anular Cita)"), "SI", { yes: true });
      assert.match(p.out, /La cita se ha anulado correctamente/);
      p = await w.press(p, "OK");
      assert.doesNotMatch(p.out, /18\/05\/2033/);
    });

    await t.test("logs out with the site's own two buttons", async () => {
      // An hour that the site still holds is given back first.
      await w.press(await form("20/05/2033"), "Reservar", { yes: true });
      const [held, released, booked] = [hits("held"), hits("released"), hits("hit-book")];
      const { out, code } = await w.run("logout");
      assert.deepEqual([hits("held"), hits("released"), hits("hit-book")], [held, released + 1, booked]);
      assert.equal(code, 0);
      assert.doesNotMatch(out, /could not be confirmed/);
    });
  } finally { await w.close(); }
});
