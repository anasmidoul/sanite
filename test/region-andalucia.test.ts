import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { REGIONS } from "../src/regions.ts";
import { pdf, TABLE } from "./pdfs.ts";
import { type Pages, RegionWorld } from "./region.ts";

const BASE = "servicioandaluzdesalud/clicsalud/pages/";
const MINE = `${BASE}ciudadano/`;

describe("ClicSalud+", () => {
  let w: RegionWorld;
  const pages: Pages = { "hit-book": "", "hit-cancel": "" };
  const at: Record<string, string> = {
    [`${BASE}portada.jsf`]: "home.html", [`${BASE}informe.pdf`]: "informe.pdf",
    ...Object.fromEntries(Object.entries({ "agenda/pedirCita": "book", "agenda/miscitas": "visits", "agenda/esperaQuirurgica": "more", "historia/datosBasicos": "more", "historia/calendarioVacunacion": "more", "historia/medicacion/medicacionActiva": "meds", "historia/informesClinicos": "reports", "historia/pruebasAnaliticas": "labs" }).map(([path, file]) => [`${MINE}${path}.jsf`, `${file}.html`])),
  };
  const hits = (name: string) => w.hits.filter((h) => h.endsWith(name)).length;
  before(async () => {
    pages["informe.pdf"] = pdf([TABLE]);
    w = await RegionWorld.open("andalucia", { home: `${BASE}portada.jsf`, pages, at });
    await w.login();
  });
  after(() => w.close());

  test("every part arrives at its page, and what is hidden or still loads is not taken for the truth", async () => {
    for (const [part, words] of Object.entries({
      meds: /INVENTOL 1MG 60 COMPRIMIDOS\][^]*1 comprimido cada 24 horas\nNo tiene disponibles más envases/, appointments: /02\/08\/2033\n11:10\nFaltan 4 días\nConsulta - Enfermería/, "past-appointments": /últimos 12 meses\.\n31\/01\/2033\n15:36\nConsulta - Medicina de Familia/,
      reports: /Cardiología - Hospital Inventado\] 27\/06\/2033/, labs: /99000001 \[\d+: Villaficticia - Urgencias\] 10\/05\/2033/, summary: /# Alergias y contraindicaciones\nPolvo de zimbro/, vaccines: /No tiene próximas vacunas[^]*of your children/, "waiting-lists": /Operación inventada/,
      book: /# 1\. Seleccionar tipo de cita\n\[\d+: Medicina de familia\]/, cancel: /Consulta - Enfermería/,
    })) {
      const { out, err, code } = await w.page("open", part);
      assert.equal(code, 0, `${part}: ${err}`);
      assert.match(out, words, part);
      assert.doesNotMatch(out, /Cargando|DID NOT FIND|STILL LOADING|No hay pruebas/, part);
    }
  });

  test("a filter, the values of a lab report, and a report with its PDF", async () => {
    let p = await w.press(await w.page("open", "labs"), "Hospitalización");
    assert.match(p.out, /No hay pruebas analíticas/);
    p = await w.press(await w.page("open", "labs"), "Villaficticia - Urgencias", { yes: true });
    assert.match(p.out, /Prueba \| Resultado \| Unidad \| Valores referencia\nZimbrina \| 14,0 \| g\/dL \| 12 - 16/);
    p = await w.page("open", "reports");
    assert.equal((await w.press(p, "Su información en el Sistema Nacional", { yes: true })).code, 46);
    p = await w.press(p, "Cardiología", { yes: true });
    assert.match(p.out, /Motivo de ingreso Texto inventado/);
    assert.match((await w.press(p, "Imprimir")).out, /Zimbrina\s+\* 7,35/);
  });

  test("books on the right one of two months, only after a yes to the last button, and cancels", async () => {
    let p = await w.page("open", "book");
    for (const name of ["Gestionar tarjeta sanitaria", "Elección de centro", "Datos de contacto", "Seguimiento", "Incapacidad temporal", "no words"]) assert.equal((await w.press(p, name, { yes: true })).code, 46, name);
    p = await w.press(p, "Medicina de familia");
    assert.match(p.out, /\nAGOSTO\nLun \| Mar[^]*\n\[\d+: 29\] \| \[\d+: 30\] \| 31[^]*\nSEPTIEMBRE\nLun \| Mar[^]*\| 29 \| \[\d+: 30\]/);
    p = await w.press(p, "30", { nth: 2 });
    assert.equal((await w.press(p, "08:30")).code, 47);
    p = await w.press(p, "08:30", { yes: true });
    assert.match(p.out, /El 30\/09\/2033 - 08:30 en el centro[^]*IMPORTANT: «Aceptar» books at once/);
    assert.equal((await w.press(p, "Aceptar")).code, 47);
    assert.equal(hits("hit-book"), 0);
    const booked = await w.press(p, "Aceptar", { yes: true });
    assert.match(booked.out, /# Mis citas[^]*30\/09\/2033\n08:30\nConsulta - Medicina de Familia/);
    assert.equal((await w.press(p, "Aceptar", { yes: true })).code, 50);
    assert.equal(hits("hit-book"), 1);

    p = await w.page("open", "cancel");
    assert.match(p.out, /IMPORTANT: «Cancelar cita» cancels the visit itself/);
    assert.equal((await w.press(p, "Cancelar cita")).code, 47);
    assert.equal(hits("hit-cancel"), 0);
    p = await w.press(p, "Cancelar cita", { yes: true });
    assert.match(p.out, /Consulta - Enfermería/);
    assert.doesNotMatch(p.out, /30\/09\/2033/);
    assert.equal(hits("hit-cancel"), 1);
  });

  test("without a login nothing is read, neither at the public addresses nor on the first page", async () => {
    const login = new RegExp(REGIONS.andalucia!.login, "i");
    const host = "www.sspa.juntadeandalucia.es/";
    for (const path of ["", "servicioandaluzdesalud/ciudadania/clicsalud/salud", `${BASE}anonimo/agenda/miscitas.jsf`]) assert.match(host + path, login);
    for (const path of ["servicioandaluzdesalud/clicsalud/", `${BASE}portada.jsf`, `${MINE}agenda/miscitas.jsf`]) assert.doesNotMatch(host + path, login);
    at[`${BASE}portada.jsf`] = "login.html";
    pages["visits.html"] = `<script>location.href="/${BASE}portada.jsf"</script>`;
    const { code, out, err } = await w.page("open", "appointments");
    assert.deepEqual([code, out], [44, ""], err);
  });
});
