import assert from "node:assert/strict";
import { test } from "node:test";
import { castillaLaMancha } from "../src/regions/castilla-la-mancha.ts";
import { pdf, TABLE } from "./pdfs.ts";
import { RegionWorld } from "./region.ts";

async function world(steps: (w: RegionWorld) => Promise<void>) {
  const w = await RegionWorld.open("castilla-la-mancha", { home: "misaluddigital/app/inicio", at: { "misaluddigital/app/inicio": "app.html", "ion.js": "../asturias/ion.js" }, pages: { "informe.pdf": pdf([TABLE]) } });
  try { await w.login(); await steps(w); } finally { await w.close(); }
}
const hits = (w: RegionWorld, name: string) => w.hits.filter((h) => h.endsWith(`/hit-${name}`)).length;

test("Castilla-La Mancha: no part has an address, because that would end the login", () => {
  for (const [name, way] of Object.entries(castillaLaMancha.sections)) assert.ok(!way.url && way.path?.length, name);
  for (const path of ["kcauth/realms/ciudadano", "misaluddigital/callback", "misaluddigital/app/identify"]) assert.match(`sescam.jccm.es/${path}`, new RegExp(castillaLaMancha.login), path);
  assert.doesNotMatch("sescam.jccm.es/misaluddigital/app/inicio", new RegExp(castillaLaMancha.login));
});

test("Castilla-La Mancha: every part arrives through the menu, reports open, and an ended login is seen", () => world(async (w) => {
  const meds = await w.page("open", "meds");
  assert.match(meds.out, /INVENTOL 10 MG[^]*FICTICINA 5 MG[^]*Dosis: 1 cada 24 horas[^]*only one row open/);
  assert.doesNotMatch(meds.out, /No existe medicación activa|STILL LOADING|DID NOT FIND/);
  assert.match((await w.press(meds, "INVENTOL", { yes: true })).out, /Dosis: 1 cada 8 horas/);
  const past = await w.page("open", "past-appointments");
  assert.match(past.out, /20\/01\/2033[^]*03\/01\/2033/);
  assert.match((await w.page("open", "vaccines")).out, /No Administrada/);
  assert.match((await w.press(await w.page("open", "labs"), "Ver informe", { nth: 2 })).out, /Zimbrina/);
  let p = await w.page("open", "reports");
  assert.match(p.out, /# Informes Atención Primaria/);
  assert.match((await w.press(p, "Ver informe")).out, /Zimbrina/);
  p = await w.press(await w.press(await w.press(await w.page("open", "reports"), "Carpeta de Salud"), "INFORMES"), "Informes Atención Hospitalaria");
  assert.match((await w.press(p, "Ver informe")).out, /Zimbrina/);
  p = await w.press(await w.press(await w.page("page"), "Carpeta de Salud"), "MEDICACIÓN");
  assert.equal((await w.press(p, "Medicación Atención Hospitalaria", { yes: true })).code, 46);
  assert.equal(hits(w, "hospital"), 0);
  const { code, out, err } = await w.press(p, "Notificaciones", { yes: true });
  // It was pressed after a yes, so the answer says that first.
  assert.equal(code, 53, out);
  assert.equal((await w.page("page")).code, 44);
  assert.doesNotMatch(out + err, /Cita Atención Primaria/);
}));

test("Castilla-La Mancha: a booking at once, by phone, and at another hour, and a cancelling", () => world(async (w) => {
  const hours = async (kind: string) => w.press(await w.press(await w.page("open", "book"), "Medicina de Familia", { yes: true }), kind, { yes: true });
  let p = await hours("Consulta presencial");
  assert.equal((await w.press(p, "09:20")).code, 47);
  p = await w.press(p, "09:20", { yes: true });
  assert.match(p.out, /IMPORTANT: «Confirmar cita seleccionada» can book at once/);
  assert.equal((await w.press(p, "Confirmar cita")).code, 47);
  assert.equal(hits(w, "book"), 0);
  p = await w.press(p, "Confirmar cita", { yes: true });
  assert.match(p.out, /Resumen cita solicitada[^]*Hora: 09:20/);
  assert.equal((await w.press(p, "Notificación SMS", { yes: true })).code, 46);

  p = await w.press(await hours("Teleconsulta"), "09:30", { yes: true });
  p = await w.press(p, "Confirmar cita", { yes: true });
  assert.match(p.out, /IMPORTANT: «Aceptar» in this window books at once/);
  p = await w.page("fill", p.number("Indique el número"), p.stamp, "600000000");
  assert.equal((await w.press(p, "Aceptar")).code, 47);
  assert.equal(hits(w, "book"), 1);
  p = await w.press(p, "Aceptar", { yes: true });
  assert.match(p.out, /13:40[^]*IMPORTANT: Your hour was gone, and the site has ALREADY booked/);
  // The question stays in front until the patient answers it.
  assert.equal((await w.page("open", "appointments")).code, 49);
  assert.match((await w.press(await w.page("page"), "Confirmar", { yes: true })).out, /Hora: 13:40/);

  p = await w.page("open", "cancel");
  assert.match(p.out, /Hora: 13:40/);
  p = await w.press(p, "Anular cita", { yes: true });
  assert.match(p.out, /IMPORTANT: Here «Confirmar» CANCELS the visit, and «Cancelar» keeps it/);
  assert.equal((await w.press(p, "Confirmar")).code, 47);
  assert.match((await w.press(p, "Confirmar", { yes: true })).out, /La cita ha sido anulada correctamente/);
  assert.deepEqual([hits(w, "book"), hits(w, "cancel")], [2, 1]);
}));

test("Castilla-La Mancha: the logout behind a sign without words is seen", () => world(async (w) => {
  assert.doesNotMatch((await w.run("logout")).out, /could not be confirmed/);
}));

test("Castilla-La Mancha: the hour that is marked is told", () => world(async (w) => {
  let p = await w.press(await w.press(await w.page("open", "book"), "Medicina de Familia", { yes: true }), "Consulta presencial", { yes: true });
  p = await w.press(p, "09:20", { yes: true });
  assert.match(p.out, /09:20 \(chosen\)/);
}));
