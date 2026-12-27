import assert from "node:assert/strict";
import { test } from "node:test";
import { sleep } from "./harness.ts";
import { pdf, TABLE } from "./pdfs.ts";
import { RegionWorld } from "./region.ts";

test("Madrid", async (t) => {
  const at: Record<string, string> = { "cavi/mvc/inicio": "app.html" };
  const w = await RegionWorld.open("madrid", { home: "cavi/mvc/inicio", at, pages: { "save-report.pdf": pdf([TABLE]) } });
  try {
    await w.login();

    await t.test("keeps each value under its heading, also with a hidden column and an empty cell", async () => {
      const { out } = await w.page("open", "meds");
      const lines = out.split("\n");
      const head = lines.findIndex((l) => l.startsWith("Fecha Inicial"));
      assert.deepEqual(lines.slice(head, head + 3).map((l) => l.split(" | ")), [
        ["Fecha Inicial", "Próxima dispensación", "Fecha Final", "Tratamiento", "Posología"],
        ["03/02/2033", "05/04/2033", "03/02/2034", "FICTICINA 20 mg", "1 cada 24 horas"],
        ["10/01/2033", "", "18/04/2033", "INVENTOL 5 mg", ""],
      ]);
      assert.doesNotMatch(out, /No hay información|Esta acción puede llevar/);
    });

    await t.test("the visits, the health problems and an empty part", async () => {
      assert.match((await w.page("open", "appointments")).out, /12\/04\/2033 10:20 Medicina de Familia/);
      assert.match((await w.page("open", "summary")).out, /Descripción \| Fecha\nDiagnóstico inventado \| 08\/08\/2031/);
      assert.match((await w.page("open", "vaccines")).out, /# Vacunas\nNo hay información a mostrar en este apartado/);
    });

    await t.test("takes the entry of a part, and not the group that holds it", async () => {
      const p = await w.press(await w.press(await w.page("open", "meds"), "Mi información clínica"), "Datos clínicos");
      assert.match(p.out, /: Informes de consulta, alta y urgencias\]/);
      for (const part of ["reports", "summary", "reports"]) assert.doesNotMatch((await w.page("open", part)).out, /DID NOT FIND/, part);
    });

    await t.test("a report and a lab result are saved by the page, and read", async () => {
      for (const part of ["reports", "labs"]) assert.match((await w.press(await w.page("open", part), "Ver detalle")).out, /Zimbrina\s+\* 7,35\s+mg\/dL\s+4,10 - 6,20/, part);
    });

    await t.test("never adds, changes or deletes an entry of the record", async () => {
      const p = await w.press(await w.page("page"), "Alergias y reacciones");
      assert.match(p.out, /Alergia inventada \| 01\/05\/2030/);
      for (const name of ["Modificar registro", "Borrar registro", "Añadir nueva alergia", "Mi consulta online"]) assert.equal((await w.press(p, name, { yes: true })).code, 46, name);
      assert.equal(w.hits.filter((h) => h.endsWith("hit-edit")).length, 0);
    });

    await t.test("keeps an empty cell in its place when another cell holds a small table, in a list of jqGrid", async () => {
      const p = await w.press(await w.page("open", "vaccines"), "Cuidados de enfermería");
      assert.match(p.out, /Fecha \| Fecha fin \| Plan de cuidados \| Descripción\n01\/02\/2033 \|  \| [^\n]*Plan[^\n]*inventado[^\n]* \| 07\/07\/2032/);
    });

    await t.test("the same in a plain table", async () => {
      const p = await w.press(await w.page("page"), "Cuidados de enfermería");
      assert.match(p.out, /Fecha \| Fecha fin \| CIAP \| Descripción\n03\/03\/2033 \|  \| [^\n]*Código[^\n]*inventado[^\n]* \| 06\/06\/2032/);
    });

    await t.test("says that the page still loads while the site asks to wait", async () => {
      const p = await w.press(await w.page("open", "meds"), "Historial farmacológico");
      assert.match(p.out, /Esta acción puede llevar unos minutos[^]*STILL LOADING/);
    });

    await t.test("reads nothing when the session has ended", async () => {
      const { code, out, err } = await w.press(await w.page("page"), "Datos de mi salud");
      assert.equal(code, 44);
      assert.doesNotMatch(out + err, /Secreto|caducado/);
      await sleep(6_000);
    });

    await t.test("logs out", async () => {
      const p = await w.page("page");
      assert.equal((await w.press(p, "Cerrar Sesión", { yes: true })).code, 46);
      const { out } = await w.run("logout");
      assert.doesNotMatch(out, /could not be confirmed/);
    });
  } finally { await w.close(); }
});
