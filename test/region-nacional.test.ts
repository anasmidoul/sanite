import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { RegionWorld } from "./region.ts";

describe("the viewer of the Ministry of Health", () => {
  let w: RegionWorld;
  before(async () => {
    w = await RegionWorld.open("nacional", { home: "HcdSnsWebCC/carpetaCiudadana/ingreso", at: { "HcdSnsWebCC/carpetaCiudadana/ingreso": "home.html", ...Object.fromEntries(["home", "reports", "accesses", "report"].map((n) => [`HcdSnsWebCC/carpetaCiudadana/${n}.html`, `${n}.html`])) } });
    await w.login();
  });
  after(() => w.close());

  test("the documents of every region, those that did not answer, and labs after a search", async () => {
    let p = await w.page("open", "reports");
    assert.match(p.out, /Informes Clínicos\nFecha de última actualización \| Número de Historia \| Servicio de Salud \| +\| Oculto\n11\/02\/2033 \| 000111 \| Servicio Riojano de Salud \| \[\d+: Informe\] \| \[\d+: no words, under "Oculto" \(not chosen\)\]/);
    assert.match(p.out, /Se ha producido un error\. Inténtelo más tarde/);
    assert.doesNotMatch(p.out, /Esperando respuesta|laboratorio\nFecha/);
    for (const name of ["no words, under \"Oculto\"", "Comunicar incidencias", "RESPONDER"]) assert.equal((await w.press(p, name, { yes: true })).code, 46, name);
    p = await w.press(p, "Resultados de pruebas de laboratorio");
    p = await w.press(p, "Buscar");
    assert.match(p.out, /Informes Resultados de pruebas de laboratorio\nFecha[^\n]*\n09\/02\/2033/);
    assert.doesNotMatch(p.out, /Informes Historia Clínica Resumida\n/);
  });

  test("a document opens in its own tab, and the next part starts from the list again", async () => {
    const summary = await w.press(await w.page("open", "summary"), "Informe");
    assert.match(summary.out, /# MEDICAMENTOS\nFármaco \| Dosis \| Posología \| Fecha inicio \| Fecha fin\nInventamol \| 10 mg \| 1 comprimido cada 24 horas \| 01\/03\/2033 \|/);
    for (const part of ["labs", "reports", "summary"]) {
      const { out } = await w.page("open", part);
      assert.match(out, /Filtros de Búsqueda/, part);
      assert.doesNotMatch(out, /DID NOT FIND/, part);
    }
  });

  test("who looked at the record can be read, but no claim can be opened from there", async () => {
    let p = await w.page("open", "labs");
    p = await w.press(p, "Volver");
    assert.match(p.out, /ACCESOS REALIZADOS/);
    p = await w.press(p, "Entrar");
    assert.match(p.out, /19\/03\/2033 11:49:03 \| Medicina Interna \| HOSPITAL INVENTADO/);
    assert.equal((await w.press(p, "SALUD. Servicio Aragonés", { yes: true })).code, 46);
  });
});
