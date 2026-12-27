import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { REGIONS } from "../src/regions.ts";
import { pdf, TABLE } from "./pdfs.ts";
import { type Pages, RegionWorld } from "./region.ts";

describe("Carpeta del Ciudadano", () => {
  let w: RegionWorld;
  const pages: Pages = { "hit-cancel": "" };
  before(async () => {
    pages["informe.pdf"] = pages["vacunas.pdf"] = pdf([TABLE]);
    w = await RegionWorld.open("la-rioja", { pages });
    await w.login();
  });
  after(() => w.close());

  test("every part arrives at its page, through groups that are closed at first", async () => {
    assert.equal(REGIONS["la-rioja"]!.http, true);
    for (const [part, words] of Object.entries({
      meds: /INVENTOL 1 MG 60 COMPRIMIDOS \| Puede recogerla entre/, appointments: /Atención Especializada:\nZimbrología, 12\/09\/2033 10:15[^]*It books no visit/, reports: /# Informes y pruebas\n/, labs: /\[\d+: Resultados de pruebas de laboratorio\]/,
      summary: /\[\d+: Historia Clínica Resumida\]/, vaccines: /Zimbrina\s+\* 7,35/, book: /# Citas de Atención Primaria/, cancel: /ENFERMERA: 14\/11\/2033[^]*\[\d+: Anular\]/,
    })) {
      const { out, err, code } = await w.page("open", part);
      assert.equal(code, 0, `${part}: ${err}`);
      assert.match(out, words, part);
      assert.doesNotMatch(out, /DID NOT FIND|STILL LOADING/, part);
    }
    assert.equal((await w.page("open", "waiting-lists")).code, 45);
  });

  test("the way to the visits of specialists, and a report of one type in its own tab", async () => {
    let p = await w.press(await w.page("open", "appointments"), "Mis citas médicas");
    assert.match((await w.press(p, "Citas de Atención Especializada")).out, /12\/09\/2033 10:15, Hospital Ficticio/);
    p = await w.press(await w.page("open", "summary"), "Historia Clínica Resumida");
    assert.match((await w.press(p, "Ver informe")).out, /Zimbrina\s+\* 7,35/);
  });

  test("requests and changes of data are kept away, and a visit is cancelled once, after a yes", async () => {
    let p = await w.page("open", "appointments");
    for (const name of ["Contactar", "Administración", "Modificar mis datos", "Suscripciones", "Protección acceso con tarjeta", "Habilitación App móvil"]) assert.equal((await w.press(p, name, { yes: true })).code, 46, name);
    assert.equal((await w.press(p, "Solicitar", { yes: true })).code, 46);
    p = await w.page("open", "cancel");
    assert.equal((await w.press(p, "Anular")).code, 47);
    p = await w.press(p, "Anular", { yes: true });
    assert.match(p.out, /El paciente no tiene citas pendientes/);
    assert.equal(w.hits.filter((h) => h.endsWith("hit-cancel")).length, 1);
  });

  test("a page that leads back to the login host is never read, and the logout is confirmed", async (t) => {
    pages["meds.html"] = `<p>Secreto</p><script>location.href="${w.region.start}"</script>`;
    w.loggedIn = false;
    const { code, out, err } = await w.page("open", "meds");
    assert.notEqual(code, 0);
    assert.equal(out, "");
    assert.doesNotMatch(err, /Secreto/);
    await t.test("it is called a login", () => assert.equal(code, 44, err));
    // The patient logs in again by hand.
    w.loggedIn = true;
    pages["out"] = `<script>location.href="${w.region.start}?bye"</script>`;
    for (let i = 0; i < 20 && (await w.page("page")).code !== 0; i++);
    w.loggedIn = false;
    const bye = await w.run("logout");
    assert.equal(bye.code, 0, bye.err);
    assert.doesNotMatch(bye.out + bye.err, /could not be confirmed/);
  });
});

test("a PDF in the tab of the login does not stand in the way of the next part", async () => {
  const w = await RegionWorld.open("la-rioja", { pages: { "home.html": '<script>SAME_TAB = true</script><script src="/menu.html"></script>', "vacunas.pdf": pdf([TABLE]) } });
  try {
    await w.login();
    assert.match((await w.page("open", "vaccines")).out, /Zimbrina/);
    assert.match((await w.page("open", "meds")).out, /INVENTOL/);
  } finally { await w.close(); }
});
