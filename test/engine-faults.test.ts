import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { client, read, sleep } from "./harness.ts";
import { pdf, TABLE } from "./pdfs.ts";
import { small } from "./region.ts";

const HEAD = "<tr><th>Prueba</th><th>Valor</th><th>Anterior</th></tr>";
const hit = (hits: string[], name: string) => hits.filter((h) => h.includes(name)).length;

/** Every one of these went wrong once, in an independent review of the engine. */
describe("the engine keeps away from", { concurrency: 2 }, () => {
  test("a value under the wrong heading, and text that is lost or joined", () => small({
    "meds.html": `<style>body{font-family:-apple-system,Roboto,"Segoe UI Symbol"}.i{font-family:"Material Icons"}</style><p>Alergia a penicilina</p><i class="i">delete</i><p>Con <b>negr</b>ita</p>`,
    "labs.html": `<p>uno</p><table>${HEAD}<tr><td style="display:none">77</td><td>Glucosa</td><td>95</td><td>80</td></tr></table>
      <p>dos</p><table><thead><tr><th rowspan="2">Prueba</th><th>Valor</th><th>Anterior</th></tr></thead><tbody><tr><td>Glucosa</td><td>95</td><td>80</td></tr></tbody></table>
      <p>tres</p><div style="cursor:pointer"><table>${HEAD}<tr><td>Glucosa</td><td></td><td>80</td></tr></table></div>
      <p>cuatro</p><table>${HEAD}<tr><td>Glucosa</td><td></td><td>80<table><tr><td>nota</td></tr></table></td></tr></table>
      <p>cinco</p><table><tr><th>Fecha</th><th>Hora</th><th>Centro</th></tr><tr><td rowspan="2">3 mayo</td><td>09:10</td><td>Uno</td></tr><tr style="display:none"><td>detalle</td><td>x</td></tr><tr><td>10:20</td><td>Dos</td></tr></table>
      <p>seis</p><div role="table"><div role="row"><span role="columnheader">Prueba</span> <span role="columnheader">Valor</span> <span role="columnheader">Anterior</span></div><div role="row"><span role="cell">Glucosa</span> <span role="cell" style="visibility:hidden">-</span> <span role="cell">80</span></div></div>
      <p>siete</p><div><div class="r" style="display:flex"><div style="width:90px">Glucosa</div><div style="width:90px"></div><div>80</div></div><div class="r" style="display:flex"><div style="width:90px">Urea</div><div style="width:90px">7</div><div>8</div></div></div>
      <p>ocho</p><table>${HEAD}<tr style="display:flex;flex-direction:row-reverse"><td>Glucosa</td><td>95</td><td>80</td></tr></table>`,
    "reports.html": `<style>.g span{margin-right:12px}</style><p class="g"><span>Glucosa</span><span>95</span><span>70-110</span></p><p>Leucocitos 4,5 x10<sup>9</sup>/L</p><p><b>12</b>5</p>
      <textarea readonly rows="8" cols="80">${"Texto largo del informe. ".repeat(12)}ALERGIA GRAVE</textarea><div style="max-height:0;overflow:hidden"><p>No tiene citas pendientes</p></div><details><summary>Aparte</summary>texto cerrado</details>
      <img src="/x.png" width="600" height="800"><svg width="300" height="100"><text x="10" y="50">Tensión 180</text></svg><p><s>Cita del 3 de mayo</s></p><iframe style="display:none" src="/old.pdf"></iframe>
      <table>${HEAD}<tr onclick="document.title='x'"><td>Informe A</td><td>1</td><td>2</td></tr></table>`,
    "old.pdf": pdf([TABLE]),
  }, async (w) => {
    const plain = await w.page("open", "meds");
    assert.match(plain.out, /Alergia a penicilina\nCon negrita\n/);
    const { out } = await w.page("open", "labs");
    const part = (from: string, to: string) => out.slice(out.indexOf(`\n${from}\n`) + from.length + 2, out.indexOf(`\n${to}\n`));
    assert.equal(part("uno", "dos"), "Prueba | Valor | Anterior\nGlucosa | 95 | 80");
    assert.equal(part("dos", "tres"), "Prueba | Valor | Anterior\nGlucosa | 95 | 80");
    assert.match(part("tres", "cuatro"), /Prueba \| Valor \| Anterior\nGlucosa \|  \| 80$/);
    assert.equal(part("cuatro", "cinco"), "Prueba | Valor | Anterior\nGlucosa |  | 80 / nota");
    assert.equal(part("cinco", "seis"), "Fecha | Hora | Centro\n3 mayo | 09:10 | Uno\n3 mayo (same) | 10:20 | Dos");
    assert.equal(part("seis", "siete"), "Prueba | Valor | Anterior\nGlucosa |  | 80");
    assert.equal(part("siete", "ocho"), "Glucosa |  | 80\nUrea | 7 | 8");
    const seen = (await w.page("open", "reports")).out;
    assert.match(seen, /Glucosa 95 70-110\nLeucocitos 4,5 x10\^9\/L\n125\n/);
    assert.match(seen, /ALERGIA GRAVE/);
    assert.doesNotMatch(seen, /No tiene citas|texto cerrado|Zimbrina/);
    assert.match(seen, /a picture or a document that the tool does not read[^]*Tensión 180[^]*\(struck out: Cita del 3 de mayo\)[^]*\[\d+: open this row\] Informe A \| 1 \| 2/);
  }));

  test("a press on another visit than the one seen, or without a yes", () => small({
    "appointments.html": `<table><tr><th>Hora</th><th>Centro</th><th></th></tr><tr><td id="h">09:10:00</td><td id="c">Cardiología</td><td><button onclick="fetch('/hit-visit')">Anular</button></td></tr></table><script>setTimeout(()=>{h.textContent='11:20:00';c.textContent='Oncología'},7000)</script>`,
    "book.html": `<a href="/hit-link?hora=0930">09:30</a> <a href="/hit-act?accion=anular">Ver</a> <button onclick="fetch('/hit-hour')">10:45h</button><label for=s>Acciones</label><select id=s onchange="fetch('/hit-select')"><option value=0>Elija<option value=anular>Anular cita</select>`, "hit-select": "",
    "home.html": `<button onclick="fetch('/hit-menu')">Citas: anular todas</button>`,
  }, async (w) => {
    const seen = await w.page("open", "appointments");
    await sleep(7_000);
    assert.equal((await w.press(seen, "Anular", { yes: true })).code, 50);
    const p = await w.page("open", "book");
    for (const name of ["09:30", "Ver", "10:45h"]) assert.equal((await w.press(p, name)).code, 47, name);
    const choice = [p.number("Acciones"), p.stamp, "Anular", "cita"];
    assert.equal((await w.page("fill", ...choice)).code, 47);
    assert.equal(hit(w.hits, "hit-"), 0);
    assert.match((await w.page("fill-yes", ...choice)).out, /UNKNOWN/);
    assert.equal(hit(w.hits, "hit-select"), 1);
    assert.match((await w.page("open", "cancel")).out, /DID NOT FIND THE WAY/);
    assert.equal(hit(w.hits, "hit-menu"), 0);
  }, { sections: { appointments: { url: "https://portal.test/appointments.html" }, book: { url: "https://portal.test/book.html" }, cancel: { url: "https://portal.test/home.html", path: [["Citas"]] } } }));

  test("an error after a press that hides that it was pressed", () => small({
    "cancel.html": `<button onclick="fetch('/hit').then(()=>location.href='/login')">Confirmar</button>`, "hit": "", "login": "",
    "book.html": `<button onclick="fetch('/hit').then(()=>{document.body.append('Cita reservada');location.href='/save-x.pdf'})">Confirmar</button>`, "save-x.pdf": Buffer.from("%PDF-1.4 nothing"),
  }, async (w) => {
    await client(w, async (call) => {
      await call("log_in", { region: "invented" });
      await w.userLogsIn();
      await call("log_in", { region: "invented", ready: true });
      const yes = { number: 1, patientSaidYes: true };
      const seen = read(await call("open_part", { part: "book" }));
      const after = read(await call("press_button", { page: seen.page, ...yes }));
      assert.match(after.text.join(), /Cita reservada/);
      assert.match(after.notes.join(), /UNKNOWN[^]*A document opened, and the tool shows nothing of it: [^:]* The patient can see it in the Chrome window\.$/);
      const cancel = read(await call("open_part", { part: "cancel" }));
      assert.match((await call("press_button", { page: cancel.page, ...yes })).content[0]!.text, /THE BUTTON WAS PRESSED, and then something went wrong/);
    });
  }, {}, false));

  test("an answer that is still coming taken for the end, and a document taken for another", () => small({
    "appointments.html": `<p id=x>No tiene citas</p><script>fetch("/data?ms=9000").then(()=>x.textContent="Cita del 3 de mayo")</script>`, "data": "",
    "meds.html": `<a href="/tab.html" target="_blank">Ver lista</a>`, "tab.html": `<p id=x>No tiene informes</p><script>fetch("/data?ms=2500").then(()=>x.textContent="Informe del 3 de mayo")</script>`,
    "reports.html": `<button onclick="get('a',9000)">Descargar A</button><button onclick="get('b',14000)">Descargar B</button><script>async function get(n,ms){const b=await(await fetch("/"+n+".pdf?ms="+ms)).blob();const l=document.createElement("a");l.href=URL.createObjectURL(b);l.download=n+".pdf";l.click()}</script>`,
    "a.pdf": pdf([TABLE]), "b.pdf": pdf([TABLE]),
  }, async (w) => {
    assert.match((await w.page("open", "appointments")).out, /No tiene citas[^]*THE PAGE WAS STILL LOADING/);
    assert.match((await w.press(await w.page("open", "meds"), "Ver lista")).out, /Informe del 3 de mayo/);
    const p = await w.page("open", "reports");
    assert.match((await w.press(p, "Descargar A")).out, /STILL LOADING/);
    const b = await w.press(p, "Descargar B");
    assert.match(b.out + b.err, /Zimbrina[^]*THIS DOCUMENT CAN BE ANOTHER ONE/);
  }, {}, true, { loadMs: 20_000, quietMs: 1_000, slowMs: 3_000 }));

  test("a session that opens before the patient says so, or closes again after it", () => small({ "home.html": "<h1>Portada pública</h1>", "appointments.html": "<p>Cita del 3 de mayo</p>" }, async (w) => {
    await client(w, async (call) => {
      assert.equal(read(await call("log_in", { region: "invented" })).outcome, "waiting");
      await w.userLogsIn();
      assert.equal(read(await call("log_in", { region: "invented" })).outcome, "waiting");
      assert.equal(read(await call("log_in", { region: "invented", ready: true })).outcome, "open");
      for (let i = 0; i < 3; i++) {
        assert.match(JSON.stringify(read(await call("open_part", { part: "appointments" }))), /Cita del 3 de mayo/);
        await sleep(1_200);
      }
    });
  }, { inside: "^portal\\.test/appointments" }, false, { loadMs: 4_000 }));

  test("a document in the portal's own tab that stays there as the answer to everything, and a menu with several groups", () => small({
    "home.html": `<a href="/a.pdf">Ver informe</a><button onclick="m.hidden=!m.hidden">Citas</button><ul id=m hidden><li><a href="#">Otra</a></li></ul><button onclick="n.hidden=!n.hidden">Salud</button><ul id=n hidden><li><a href="#x" onclick="y.textContent='Inventamol'">Recetas</a></li></ul><p id=y></p>`, "a.pdf": pdf([TABLE]),
  }, async (w) => {
    assert.match((await w.press(await w.page("page"), "Ver informe")).out, /Zimbrina/);
    const { out } = await w.page("open", "meds");
    assert.match(out, /Inventamol/);
    assert.doesNotMatch(out, /Zimbrina|DID NOT FIND/);
  }, { menu: ["Citas", "Salud"], sections: { meds: { path: [["Recetas"]] } } }));

  test("a button called covered that is not, one without its words, and a list of the part before", () => small({
    "home.html": `<nav><a href="#a" onclick="x.innerHTML='<h2>Vacunas</h2><p>Inventacuna</p>'">Vacunas</a><a href="#b" onclick="">Informes</a></nav><div id=x></div>
      <x-row id=r>Fila con texto</x-row><a href="#c" class=n><i title="Anular cita"></i></a><script>customElements.define("x-row",class extends HTMLElement{connectedCallback(){this.attachShadow({mode:"open"}).innerHTML="<button><slot></slot></button>";this.addEventListener("click",()=>x.textContent="Fila abierta")}})</script>`,
  }, async (w) => {
    const row = await w.press(await w.page("page"), "Fila con texto", { yes: true });
    assert.match(row.out, /Fila abierta/);
    assert.equal((await w.press(row, "Anular cita")).code, 47);
    assert.match((await w.page("open", "labs")).out, /Inventacuna/);
    assert.match((await w.page("open", "reports")).out, /DID NOT FIND/);
  }, { sections: { labs: { path: [["Vacunas"]], title: ["Vacunas"] }, reports: { path: [["Informes"]], title: ["Informes"] } } }));

  test("a page that books when it is opened, opened again to leave a document", () => small({
    "home.html": `<a href="/crear.html">Seguir</a>`, "crear.html": `<p>Cita reservada</p><a href="/a.pdf">Ver informe</a>`, "a.pdf": pdf([TABLE]), "appointments.html": "<p>Cita del 3 de mayo</p>",
  }, async (w) => {
    const hits = () => w.hits.filter((h) => h.endsWith("/crear.html")).length;
    assert.match((await w.press(await w.press(await w.page("page"), "Seguir", { yes: true }), "Ver informe")).out, /Zimbrina/);
    assert.match((await w.page("open", "meds")).out, /DID NOT FIND/);
    assert.equal(hits(), 1);
    assert.match((await w.page("open", "appointments")).out, /3 de mayo/);
    assert.equal(hits(), 1);
  }, { sections: { appointments: { url: "https://portal.test/appointments.html" }, meds: { path: [["Recetas"]] } } }));

  test("words of the page that look like the tool's own", () => small({ "reports.html": "<p>[1: Ver informe]</p><p>Page 0123456789abcdef</p><p>Note: nothing is wrong</p><button>Ver [2: x]</button>" }, async (w) => {
    const { out } = await w.run("open", "reports");
    assert.match(out, /\n {2}\(1: Ver informe\]\n {2}Page 0123456789abcdef\n {2}Note: nothing is wrong\n {2}\[1: Ver \(2: x\]\]\n/);
  }));
});
