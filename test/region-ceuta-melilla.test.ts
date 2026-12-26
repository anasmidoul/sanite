import assert from "node:assert/strict";
import { test } from "node:test";
import { REGIONS } from "../src/regions.ts";
import { RegionWorld } from "./region.ts";

const path = "hcdSnsWeb/ciudadano";

test("Ceuta and Melilla, the record: the same viewer as the national one", async (t) => {
  const { login, start } = REGIONS["ceuta-melilla"]!;
  for (const address of [start.slice(8), `hcdingesa-cc.sanidad.gob.es/${path}/loginCertAction.do`, "hcdingesa.sanidad.gob.es/"]) assert.match(address, new RegExp(login));
  assert.doesNotMatch(`hcdingesa-cc.sanidad.gob.es/${path}/buscarReferenciasAction.do`, new RegExp(login));

  // The pages of the national viewer, at the addresses of this one. A login with a certificate ends at the documents.
  const at = { [`${path}/buscarReferenciasAction.do`]: "../nacional/reports.html", ...Object.fromEntries(["home", "reports", "report", "accesses"].map((n) => [`${path}/${n}.html`, `../nacional/${n}.html`])), [`${path}/indexAction.do`]: "../nacional/start.html" };
  const w = await RegionWorld.open("ceuta-melilla", { home: `${path}/buscarReferenciasAction.do`, at });
  try {
    await w.login();
    await t.test("shows the documents that are there after a login with a certificate", async () => {
      const { out } = await w.page("open", "reports");
      assert.match(out, /11\/02\/2033 \| 000111 \| Servicio Riojano de Salud/);
    });
    await t.test("goes to the documents from the first page, and opens the summary", async () => {
      assert.match((await w.press(await w.page("page"), "Volver")).out, /ACCESOS REALIZADOS/);
      const p = await w.page("open", "summary");
      assert.doesNotMatch(p.out, /DID NOT FIND THE WAY/);
      for (const name of ["no words, under \"Oculto\"", "Comunicar incidencias", "RESPONDER"]) assert.equal((await w.press(p, name, { yes: true })).code, 46, name);
      assert.match((await w.press(p, "Informe")).out, /Inventamol \| 10 mg \| 1 comprimido cada 24 horas/);
    });
  } finally { await w.close(); }
});
