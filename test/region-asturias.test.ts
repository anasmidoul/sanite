import assert from "node:assert/strict";
import { test } from "node:test";
import { asturias } from "../src/regions/asturias.ts";
import { pdf, TABLE } from "./pdfs.ts";
import { RegionWorld } from "./region.ts";

async function world(steps: (w: RegionWorld, at: Record<string, string>) => Promise<void>) {
  const at: Record<string, string> = { "miastursalud/home": "home.html", "miastursalud/medicacion": "medicacion.html", "miastursalud/informes": "informes.html", "miastursalud/datos-clinicos": "datos.html", "miastursalud/citas": "citas.html", "miastursalud/post-logout": "salida.html", "miastursalud/privacy": "salida.html" };
  const pages = { "informe.pdf": pdf([TABLE]), "to-privacy.html": '<script>location="/miastursalud/privacy"</script>' };
  const w = await RegionWorld.open("asturias", { home: "miastursalud/home", at, pages });
  try { await w.login(); await steps(w, at); } finally { await w.close(); }
}
/** What the tool writes for a row or card that is one button. */
const ROW = "press to open this";
const hits = (w: RegionWorld, name: string) => w.hits.filter((h) => h.endsWith(`/hit-${name}`)).length;

test("Asturias: which addresses are a login, and which are the record", () => {
  const is = (facts: string, path: string) => new RegExp(facts).test(`miastursalud.sespa.es/${path}`);
  for (const path of ["", "login", "login#auth", "logout", "miastursalud/privacy", "miastursalud/error", "miastursalud/post-logout"]) assert.ok(is(asturias.login, path), path);
  for (const path of ["miastursalud/home", "miastursalud/citas", "miastursalud/datos-clinicos"]) assert.ok(!is(asturias.login, path) && is(asturias.inside!, path), path);
});

test("Asturias: every part arrives, and reports open", () => world(async (w) => {
  const meds = await w.page("open", "meds");
  assert.match(meds.out, /INVENTOL 10 MG[^]*1 comprimido cada 8 horas[^]*FICTICINA 5 MG/);
  assert.doesNotMatch(meds.out, /No se encontró|PANTALLA ANTERIOR|STILL LOADING/);
  const summary = await w.page("open", "summary");
  assert.match(summary.out, /ZIMBRITIS LEVE/);
  assert.equal((await w.press(summary, "Antecedentes")).code, 0);
  assert.match((await w.page("open", "vaccines")).out, /Vacuna Inventada A/);
  let p = await w.page("open", "labs");
  assert.match(p.out, /Servicio: Laboratorio[^]*Servicio: Consulta Externa[^]*among all the reports/);
  assert.match((await w.press(p, ROW, { yes: true })).out, /Zimbrina/);
  p = await w.press(await w.page("open", "reports"), ROW, { nth: 2, yes: true });
  assert.match(p.out, /Informe No Disponible/);
  assert.equal((await w.page("open", "past-appointments")).code, 45);
}));

test("Asturias: the logout in the side menu of the first page is seen", () => world(async (w) => {
  assert.doesNotMatch((await w.run("logout")).out, /could not be confirmed/);
}));

test("Asturias: a report opens without a yes, because its row only shows it", () => world(async (w) => {
  assert.match((await w.press(await w.page("open", "reports"), ROW)).out, /Zimbrina/);
}));

test("Asturias: a booking and a cancelling to their end, with their traps, and never a request to the hospital", () => world(async (w, at) => {
  let p = await w.page("open", "appointments");
  assert.match(p.out, /A las 09:10h[^]*ZIMBROLOGÍA/);
  assert.doesNotMatch(p.out, /No tiene ninguna cita/);
  p = await w.press(p, ROW, { nth: 2, yes: true });
  for (const name of ["Modificar cita", "Anular cita"]) assert.equal((await w.press(p, name, { yes: true })).code, 46);

  p = await w.press(await w.page("open", "book"), "Enfermería");
  assert.match(p.out, /IMPORTANT: «Si, registrar cita administrativa» books at once/);
  assert.equal((await w.press(p, "Si, registrar")).code, 47);
  p = await w.press(p, "No, contactaré");
  p = await w.press(await w.press(p, "Medicina de Familia"), "Cita Presencial");
  assert.match(p.out, /09:20h[^]*IMPORTANT: If you go on and book, the site DELETES/);
  assert.equal((await w.press(p, "Siguiente")).code, 47);
  p = await w.press(p, "Seleccionar otro horario");
  assert.match(p.out, /Desde\n\[\d+: 08:00\]\nHasta\n\[\d+: 15:00\]/);
  p = await w.press(await w.press(p, "Continuar"), "10:30", { yes: true });
  p = await w.press(p, "Siguiente", { yes: true });
  assert.match(p.out, /IMPORTANT: «Confirmar» books at once/);
  p = await w.press(p, "Consulta");
  p = await w.page("fill", p.number("Escribe el motivo"), p.stamp, "me", "duele", "el", "zimbro");
  assert.match(p.out, /me duele el zimbro/);
  assert.equal((await w.press(p, "Confirmar")).code, 47);
  assert.deepEqual([hits(w, "book"), hits(w, "office")], [0, 0]);
  p = await w.press(p, "Confirmar", { yes: true });
  assert.match(p.out, /Tu solicitud se ha registrado con éxito/);
  assert.match((await w.press(p, "Finalizar", { yes: true })).out, /10:45h/);

  p = await w.page("open", "cancel");
  assert.match(p.out, /A las 10:45h/);
  p = await w.press(p, ROW, { yes: true });
  assert.equal((await w.press(p, "Cancelar Cita")).code, 47);
  p = await w.press(p, "Cancelar Cita", { yes: true });
  assert.match(p.out, /IMPORTANT: Here «Aceptar» CANCELS the visit, and «Cancelar» keeps it/);
  assert.equal((await w.press(p, "Aceptar")).code, 47);
  assert.equal(hits(w, "cancel"), 0);
  assert.match((await w.press(p, "Aceptar", { yes: true })).out, /Tu cita se ha anulado con éxito/);
  assert.doesNotMatch((await w.page("open", "appointments")).out, /10:45h/);
  assert.deepEqual(["book", "cancel", "office", "request"].map((n) => hits(w, n)), [1, 1, 0, 0]);

  // Before the terms are accepted, the site leads every part to them.
  at["miastursalud/medicacion"] = "to-privacy.html";
  const { code, out, err } = await w.page("open", "meds");
  assert.equal(code, 44);
  assert.doesNotMatch(out + err, /TEXTO/);
}));
