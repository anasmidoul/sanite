import assert from "node:assert/strict";
import { test } from "node:test";
import { canarias } from "../src/regions/canarias.ts";
import { pdf, TABLE } from "./pdfs.ts";
import { RegionWorld } from "./region.ts";

const BASE = "aplicaciones/scs/miscs";
async function world(steps: (w: RegionWorld, at: Record<string, string>) => Promise<void>) {
  const at: Record<string, string> = Object.fromEntries([...["home", "medicacion", "citas"].map((n) => [`${BASE}/${n}`, `${n}.html`]), ...["informes_clinicos", "analiticas", "diagnosticos_medicos", "vacunas"].map((n) => [`${BASE}/historial-clinico/${n}`, "historial.html"]), ...["inicio", "politica-privacidad"].map((n) => [`${BASE}/${n}`, "salida.html"])]);
  const pages = { "informe.pdf": pdf([TABLE]), "to-privacy.html": `<script>location="/${BASE}/politica-privacidad"</script>` };
  const w = await RegionWorld.open("canarias", { home: `${BASE}/home`, at, pages });
  try { await w.login(); await steps(w, at); } finally { await w.close(); }
}
const hits = (w: RegionWorld, name: string) => w.hits.filter((h) => h.endsWith(`/hit-${name}`)).length;

test("Canarias: which addresses are a login, and which are the record", () => {
  const is = (facts: string, path: string) => new RegExp(facts).test(`www3.gobiernodecanarias.org/${BASE}/${path}`);
  for (const path of ["", "inicio", "login-clave", "login-citas-at-primaria", "crear-cuenta", "politica-privacidad"]) assert.ok(is(canarias.login, path) && !is(canarias.inside!, path), path);
  for (const path of ["home", "citas", "medicacion", "historial-clinico/vacunas"]) assert.ok(!is(canarias.login, path) && is(canarias.inside!, path), path);
});

test("Canarias: every part arrives, rows are opened, reports open, and the logout is seen", () => world(async (w) => {
  const meds = await w.page("open", "meds");
  assert.match(meds.out, /15\/05\/2033 de INVENTOPRIL[^]*15\/05\/2033 de FICTICILINA/);
  assert.doesNotMatch(meds.out, /Aún no tienes|STILL LOADING/);
  for (const name of ["Toma de las 9", "Renovar receta"]) assert.equal((await w.press(meds, name, { yes: true })).code, 46, name);
  for (const [part, words] of [["summary", /ZIMBRITIS LEVE/], ["vaccines", /Vacuna Inventada A/], ["past-appointments", /8 de febrero de 2033/], ["waiting-lists", /Zimbroscopia/]] as const) {
    const { out } = await w.page("open", part);
    assert.match(out, words);
    assert.doesNotMatch(out, /Aún no|DID NOT FIND/);
  }
  for (const part of ["reports", "labs"]) assert.match((await w.press(await w.page("open", part), "Mostrar informe")).out, /Zimbrina/, part);
  assert.doesNotMatch((await w.run("logout")).out, /could not be confirmed/);
}));

test("Canarias: a success that proves nothing, a booking to its end, and the privacy page", () => world(async (w, at) => {
  let p = await w.page("open", "cancel");
  assert.match(p.out, /HUGO PRUEBA INVENTADO/);
  assert.doesNotMatch(p.out, /Aún no tienes/);
  p = await w.press(p, "Mostrar detalle", { nth: 2 });
  assert.equal((await w.press(p, "Modificar cita", { yes: true })).code, 46);
  p = await w.press(p, "Cancelar cita", { yes: true });
  assert.match(p.out, /IMPORTANT: Here «Cancelar cita» CANCELS the visit at once/);
  assert.equal((await w.press(p, "Cancelar cita")).code, 47);
  assert.equal(hits(w, "cancel"), 0);
  p = await w.press(p, "Cancelar cita", { yes: true });
  assert.match(p.out, /¡Cita cancelada![^]*IMPORTANT: This does NOT prove it/);
  p = await w.page("open", "appointments");
  assert.match(p.out, /Matrona/);
  p = await w.press(await w.press(await w.press(p, "Mostrar detalle"), "Cancelar cita", { yes: true }), "Cancelar cita", { yes: true });
  assert.match(p.out, /IMPORTANT: This does NOT prove it/);
  assert.doesNotMatch((await w.page("open", "appointments")).out, /Medicina/);

  p = await w.press(await w.page("open", "book"), "Tipo de cita");
  p = await w.press(p, "Enfermería");
  assert.match(p.out, /Tipo de cita Enfermería/);
  p = await w.press(p, "Continuar");
  assert.match(p.out, /\[\d+: 12 \(2033-05-12\)\]/);
  assert.doesNotMatch(p.out, /\[\d+: 11/);
  p = await w.press(p, "10:15", { yes: true });
  p = await w.press(p, "Continuar");
  assert.match(p.out, /12\/05\/2033, 10:15[^]*IMPORTANT: «Confirmar» books at once/);
  p = await w.press(p, "Confirmar", { yes: true });
  assert.match(p.out, /Ha ocurrido un error/);
  assert.doesNotMatch(p.out, /¡Todo listo!/);
  p = await w.press(await w.press(p, "Volver"), "13 (2033-05-13)");
  p = await w.press(await w.press(p, "8:30", { yes: true }), "Continuar");
  assert.equal((await w.press(p, "Confirmar")).code, 47);
  assert.equal(hits(w, "book"), 1);
  assert.match((await w.press(p, "Confirmar", { yes: true })).out, /Tu cita ha sido correctamente programada/);
  assert.match((await w.page("open", "appointments")).out, /8:30[^]*Medicina/);
  assert.deepEqual(["book", "cancel", "change"].map((n) => hits(w, n)), [2, 2, 0]);

  at[`${BASE}/medicacion`] = "to-privacy.html";
  const { code, out, err } = await w.page("open", "meds");
  assert.equal(code, 44);
  assert.doesNotMatch(out + err, /TEXTO/);
}));
