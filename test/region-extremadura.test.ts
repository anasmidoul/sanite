import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { REGIONS } from "../src/regions.ts";
import { pdf, TABLE } from "./pdfs.ts";
import { type Pages, RegionWorld } from "./region.ts";

const at: Record<string, string> = {
  "csonline/index.xhtml": "home.html", "csonline/aud/citas/consultarCitas.xhtml": "visits.html", "csonline/aud/citas/tipoCita.xhtml": "book.html",
  "csonline/a/historia.xhtml": "history.html", "csonline/a/informes.xhtml": "reports.html", "csonline/a/laboratorio.xhtml": "labs.html", "csonline/a/tratamientos.xhtml": "meds.html",
};

describe("Centro de Salud Online", () => {
  let w: RegionWorld;
  const pages: Pages = { "level.js": "", "hit-book": "", "hit-cancel": "" };
  const hits = (name: string) => w.hits.filter((h) => h.endsWith(name)).length;
  before(async () => {
    pages["save-informe.pdf"] = pdf([TABLE]);
    w = await RegionWorld.open("extremadura", { home: "csonline/index.xhtml", pages, at });
    await w.login();
  });
  after(() => w.close());

  test("every part arrives at its page, and what is hidden or still loads is not taken for the truth", async () => {
    for (const [part, words] of Object.entries({
      meds: /\[\d+: Detalle\] \| INVENTOL 1 MG 60 COMPRIMIDOS \| 1 cada 24 horas \| 08\/07\/2033/, appointments: /29\/08\/2033 \| 08:30 \| Medicina de familia/, labs: /\[\d+: Detalle\] \| 10\/05\/2033/,
      summary: /# Alergias\nPolvo de zimbro/, vaccines: /Vacuna inventada, 03\/02\/2033/, book: /\[\d+: Administrativa\]/, cancel: /\[\d+: Anular\][^]*«Anular» is this site's word/,
    })) {
      const { out, err, code } = await w.page("open", part);
      assert.equal(code, 0, `${part}: ${err}`);
      assert.match(out, words, part);
      assert.doesNotMatch(out, /CARGANDO|DID NOT FIND|STILL LOADING|No se encontraron|zona segura/, part);
    }
    assert.equal((await w.page("open", "waiting-lists")).code, 45);
  });

  test("reports of the chosen type only, a document, and the values of the labs", async () => {
    let p = await w.page("open", "reports");
    assert.match(p.out, /No se encontraron registros\.[^]*Choose a type of report first/);
    p = await w.page("fill", p.number("Tipo de informe"), p.stamp, "Informes", "de", "urgencias");
    assert.match(p.out, /\[\d+: Descargar\] \| 23\/01\/2033 \| Hospital Ficticio/);
    assert.match((await w.press(p, "Descargar")).out, /Zimbrina\s+\* 7,35/);
    p = await w.press(await w.page("open", "labs"), "Detalle");
    assert.match(p.out, /Zimbrina \| 131 \| mg\/dL \| 70 - 110/);
  });

  test("the steps that nobody knows all need a yes, and so does each press that cancels", async () => {
    let p = await w.press(await w.page("open", "book"), "Demanda");
    for (const name of ["Zimbrar", "Quillofar"]) {
      assert.equal((await w.press(p, name)).code, 47, name);
      assert.equal(hits("hit-book"), 0);
      p = await w.press(p, name, { yes: true });
    }
    assert.match(p.out, /Texto inventado de la cita del 29\/08\/2033[^]*UNKNOWN/);
    assert.equal(hits("hit-book"), 1);

    p = await w.page("open", "cancel");
    assert.equal((await w.press(p, "Anular")).code, 47);
    p = await w.press(p, "Anular", { yes: true });
    assert.match(p.out, /== In front of the page ==\nAnular cita\n¿Desea anular la cita\?/);
    assert.equal((await w.press(p, "ACEPTAR")).code, 47);
    assert.equal(hits("hit-cancel"), 0);
    p = await w.press(p, "ACEPTAR", { yes: true });
    assert.match(p.out, /12\/09\/2033 \| 10:15/);
    assert.doesNotMatch(p.out, /29\/08\/2033/);
    assert.equal(hits("hit-cancel"), 1);
  });

  test("the low login is told apart from an empty record, and leaves the visits open", async () => {
    pages["level.js"] = "window.LOW = true";
    const p = await w.page("open", "meds");
    assert.match(p.out, /Acceso a zona segura[^]*IMPORTANT: This part needs the stronger login[^]*NOT mean that there is nothing/);
    for (const name of ["Certificado Digital", "Cl@ve", "Usuario Restringido", "Hoja de reclamaciones", "Baja de servicios", "Tarjeta Sanitaria Virtual"]) assert.equal((await w.press(p, name, { yes: true })).code, 46, name);
    assert.match((await w.page("open", "appointments")).out, /12\/09\/2033/);
  });

  test("without a login nothing is read", async () => {
    const login = new RegExp(REGIONS.extremadura!.login, "i");
    for (const path of ["", "web/", "csonline/publico/noSeEntrar.xhtml"]) assert.match(`saludextremadura.ses.es/${path}`, login);
    for (const path of ["csonline/", ...Object.keys(at)]) assert.doesNotMatch(`saludextremadura.ses.es/${path}`, login);
    pages["visits.html"] = `<script>location.href="/csonline/index.xhtml"</script>`;
    at["csonline/index.xhtml"] = "login.html";
    const { code, out, err } = await w.page("open", "appointments");
    assert.deepEqual([code, out], [44, ""], err);
  });
});
