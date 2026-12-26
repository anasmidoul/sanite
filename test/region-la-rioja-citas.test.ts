import assert from "node:assert/strict";
import { test } from "node:test";
import { RegionWorld } from "./region.ts";

test("Cita previa Rioja Salud: one page to see, book and cancel, and no word of its login page", async () => {
  const at = { inside: "home.html" };
  const w = await RegionWorld.open("la-rioja-citas", { home: "inside", pages: { "hit-book": "", "hit-cancel": "" }, at });
  const hits = (name: string) => w.hits.filter((h) => h.endsWith(name)).length;
  try {
    await w.login();
    assert.match((await w.page("open", "appointments")).out, /El paciente no tiene citas pendientes\.[^]*Only visits in primary care/);
    let p = await w.page("open", "book");
    p = await w.page("fill", p.number("Día"), p.stamp, "10/11/2033");
    p = await w.press(p, "Buscar cita enfermera");
    assert.match(p.out, /ENFERMERA: INVENTADO PRUEBA\. Después del 10\/11\/2033: Lunes 14 De Noviembre 2033, a las 15:56\n\[\d+: Quillofar\]/);
    assert.equal((await w.press(p, "Quillofar")).code, 47);
    assert.equal(hits("hit-book"), 0);
    p = await w.press(p, "Quillofar", { yes: true });
    assert.match(p.out, /Cita confirmada\.[^]*ENFERMERA \(Cita Espontánea\)[^]*\(off\)[^]*IMPORTANT: The site allows one visit with each professional/);
    assert.equal(hits("hit-book"), 1);

    p = await w.page("open", "cancel");
    assert.equal((await w.press(p, "Anular")).code, 47);
    p = await w.press(p, "Anular", { yes: true });
    assert.match(p.out, /El paciente no tiene citas pendientes/);
    assert.equal(hits("hit-cancel"), 1);
  } finally { await w.close(); }

  // The same address before the login.
  const out = await RegionWorld.open("la-rioja-citas", { home: "inside", at: { inside: "login.html" } });
  try { await assert.rejects(out.login(), /does not look finished/); } finally { await out.close(); }
});
