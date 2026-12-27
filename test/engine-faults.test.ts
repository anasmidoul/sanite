import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { client, read, sleep, until } from "./harness.ts";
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
    assert.match(plain.out, /Alergia a penicilina\n\(sign "delete"\)\nCon negrita\n/);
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

  test("a unit or a sign that gets lost, and a value that moves when a place is empty", () => {
    const cells = (...list: string[]) => list.map((t) => `<div>${t}</div>`).join("");
    const rows = (row: string) => [["Prueba", "Actual", "Anterior"], ["Glucosa", "", "180"], ["Urea", "7", "8"]].map((r, i) => `<div class="${row} n${i}">${cells(...r)}</div>`).join("");
    return small({
      "meds.html": `<p>Vitamina B12: 5 <font face="Symbol">m</font>g/L</p><p>Potasio <span style="font-family:Symbol">&gt;</span> 6</p><style>.i{font-family:"Material Icons"}.fa{font-family:FontAwesome}.fa::before{content:"\\f062"}.star::after{content:"*"}</style>
        <p>Sodio 150 <i class="fa fa-arrow-up"></i></p><p>Calcio 9,9 <i class="i">arrow_upward</i></p><p>Hierro 20 <svg width="12" height="12"></svg></p><p class="star">Cloro 99</p><button>Ver <i class="i">print</i></button><button>Ver 6,9 <i class="fa fa-arrow-down"></i></button>`,
      "labs.html": `<style>.f{display:flex}.f>div{width:90px}.t{display:table-row}.t>div{display:table-cell;width:90px}.b::after{content:"";display:block;clear:both}.b>div{float:left;width:25%;min-height:1px}.c{display:contents}</style>
        <p>flex</p><div><div class="head f">${cells("Prueba", "Actual", "Anterior")}</div><div class="body f">${cells("Glucosa", "", "180")}</div></div>
        <p>css table</p><div>${rows("t")}</div><p>floats</p><div>${rows("b")}</div>
        <p>grid</p><div style="display:grid;grid-template-columns:90px 90px 90px">${rows("c")}</div>
        <p>card</p><div role="button" class="f">${cells("Glucosa", "", "180")}</div>
        <p>fewer</p><div><div class="f">${cells("Prueba", "Actual", "Anterior")}</div><div class="f"><div>Glucosa</div><div style="margin-left:90px">180</div></div></div>
        <p>placed</p><div role="grid" style="position:relative;height:60px">${[["Prueba", "Anterior", "Actual"], ["Glucosa", "180", "90"]].map((r) => `<div role="row" style="position:relative;height:20px">${r.map((t, i) => `<span role="gridcell" style="position:absolute;left:${[0, 200, 100][i]}px">${t}</span>`).join("")}</div>`).join("")}</div>
        <p>merged</p><table><tr><td>Grupo</td><td>Prueba</td><td>Valor</td><td>Anterior</td></tr><tr><td rowspan="2">Bioquimica</td><td>Glucosa</td><td>90</td><td><table><tr><td>85</td></tr></table></td></tr><tr><td>Urea</td><td>30</td><td>25</td></tr><tr><td colspan="3">Creatinina</td><td>1,1</td></tr></table><p>end</p>`,
    }, async (w) => {
      const { out } = await w.page("open", "meds");
      assert.match(out, /B12: 5 \(sign "m" of the font Symbol\)g\/L\nPotasio > 6\nSodio 150 \(sign "fa arrow up"\)\nCalcio 9,9 \(sign "arrow upward"\)\nHierro 20 \(a sign without words\)\nCloro 99 \*\n\[1: Ver\] \[2: Ver 6,9 \(sign "fa arrow down"\)\]\n/);
      assert.match(out, /Note: Colours are not shown/);
      const labs = (await w.page("open", "labs")).out;
      const part = (from: string, to: string) => labs.slice(labs.indexOf(`\n${from}\n`) + from.length + 2, labs.indexOf(`\n${to}\n`));
      const names = ["flex", "css table", "floats", "grid", "card", "fewer", "placed", "merged", "end"];
      const whole = "Prueba | Actual | Anterior\nGlucosa |  | 180\nUrea | 7 | 8";
      assert.deepEqual(names.slice(0, -1).map((name, i) => part(name, names[i + 1]!)), [
        "Prueba | Actual | Anterior\nGlucosa |  | 180", whole, whole, whole, "[1: press to open this]\nGlucosa |  | 180", "Prueba | Actual | Anterior\nGlucosa |  | 180", "Prueba | Actual | Anterior\nGlucosa | 90 | 180",
        "Grupo | Prueba | Valor | Anterior\nBioquimica\nGlucosa\n90\n85\n(above) | Urea | 30 | 25\nCreatinina |  |  | 1,1",
      ]);
    });
  });

  test("the document of before shown as the one that was asked for", () => small({
    "a.pdf": pdf([TABLE]), "reports.html": `<h1>Informes</h1><button onclick="go('/a.pdf')">Ver informe de marzo</button><button onclick="go('/no.pdf')">Ver informe de abril</button><button onclick="go('/a.pdf?ms=9000')">Ver informe lento</button><button onclick="go('/a.pdf?ms=30000')">Ver informe muy lento</button><iframe id=v width=600 height=300 style="display:none"></iframe>
      <script>async function go(u){const r=await fetch(u);if(!r.ok)return;v.style.display="block";v.src=URL.createObjectURL(await r.blob())}</script>`,
    "labs.html": `<form method=post action="/a.pdf"><button>Ver informe</button></form>`,
  }, async (w) => {
    const march = await w.press(await w.page("open", "reports"), "Ver informe de marzo");
    assert.match(march.out, /Zimbrina/);
    assert.doesNotMatch(march.out, /CAN BE ANOTHER ONE/);
    assert.match((await w.press(march, "Ver informe de abril")).out, /Zimbrina[^]*THIS DOCUMENT CAN BE ANOTHER ONE/);
    // The answer to a form is not asked for a second time.
    const from = w.hits.length;
    const posted = await w.press(await w.page("open", "labs"), "Ver informe", { yes: true });
    assert.match(posted.out, /A file came that the tool cannot read/);
    assert.deepEqual(w.hits.slice(from).filter((h) => h.endsWith("/a.pdf")), ["POST /a.pdf"]);
    const again = await w.page("open", "reports");
    const slow = await w.press(again, "Ver informe lento");
    assert.match(slow.out, /STILL LOADING/);
    assert.match((await w.press(slow, "Ver informe muy lento")).out, /Zimbrina[^]*THIS DOCUMENT CAN BE ANOTHER ONE/);
  }, {}, true, { loadMs: 8_000, quietMs: 1_000, slowMs: 2_500 }));

  test("a document that did come and is not shown, and another site that takes the portal away", () => small({
    "labs.html": `<button onclick="if(confirm('¿Descargar?'))location.href='/save-a.pdf'">Descargar uno</button><a target="_blank" href="/save-b.pdf?ms=6000">Descargar dos</a><button onclick="window.open('http://outside.localhost:'+location.port+'/out.html')">Ver otra web</button>`,
    "save-a.pdf": pdf([TABLE]), "save-b.pdf": pdf([TABLE]), "out.html": "<p>Otra empresa</p>",
  }, async (w) => {
    const asked = await w.press(await w.page("open", "labs"), "Descargar uno");
    assert.match(asked.out, /¿Descargar\?/);
    assert.match((await w.press(asked, "OK", { yes: true })).out, /Zimbrina/);
    // Chrome asks before a third one, unless it is told not to.
    for (let i = 0; i < 3; i++) assert.match((await w.press(await w.page("open", "labs"), "Descargar dos")).out, /Zimbrina/);
    const other = await w.press(await w.page("open", "labs"), "Ver otra web");
    assert.match(other.out + other.err, /Descargar uno[^]*another site in a tab of its own/);
    assert.doesNotMatch(other.out, /Otra empresa/);
    assert.equal((await w.page("page")).code, 0);
  }, {}, true, { loadMs: 15_000, quietMs: 1_000, slowMs: 12_000 }));

  test("a clock that stops the patient from confirming, a choice without a yes, two equal names, a card with a button in it, and a login in a frame", () => small({
    "home.html": `<style>.off{display:none}</style><div class="carousel"><p>Vacunate</p><p class=off>Dona vida</p><p class=off>Verano y calor</p></div><button onclick="document.body.append('Abierto')">Ver citas</button><script>n=0;setInterval(()=>{++n;document.querySelectorAll(".carousel p").forEach((p,i)=>p.className=i===n%3?"":"off")},4000)</script>`,
    "book.html": `<p>Dispone de <span id=c>04:59</span> para confirmar la cita</p><button onclick="fetch('/hit-c');document.body.append('Reservada')">Confirmar</button><script>n=299;setInterval(()=>{n--;c.textContent=String(n/60|0).padStart(2,"0")+":"+String(n%60).padStart(2,"0")},1000)</script>`, "hit-c": "",
    "appointments.html": `<label for=s>Confirmar asistencia</label><select id=s onchange="fetch('/hit-s')"><option value=0>Elija<option value=1>No asistiré</select><label for=d>Profesional</label><select id=d onchange="fetch('/hit-d')"><option value=0>-<option value=11>Garcia Ana<option value=22>Garcia Ana</select>
      <div role=button onclick="fetch('/hit-card')"><p>Cita 3 de mayo</p><p>Cardiologia</p><button onclick="event.stopPropagation();fetch('/hit-inner')">Anular</button></div><a href="/ver?centro=Garc%EDa">Ver centro</a>`,
    "hit-s": "", "hit-d": "", "hit-card": "", "hit-inner": "",
    "cancel.html": `<iframe src="/login" width=600 height=200></iframe>`, "login": "<p>Secreto del login</p><button>Entrar al portal</button>",
  }, async (w) => {
    const home = await w.page("page");
    await sleep(3_500);
    assert.match((await w.press(home, "Ver citas")).out, /Abierto/);
    assert.match((await w.press(await w.page("open", "book"), "Confirmar", { yes: true })).out, /Reservada/);
    const p = await w.page("open", "appointments");
    assert.equal((await w.page("fill", p.number("Confirmar"), p.stamp, "No", "asistiré")).code, 47);
    assert.equal((await w.page("fill", p.number("Profesional"), p.stamp, "Garcia", "Ana")).code, 49);
    assert.equal(hit(w.hits, "hit-s") + hit(w.hits, "hit-d"), 0);
    assert.match(p.out, /\[3: press to open this\]\nCita 3 de mayo\nCardiologia\n\[4: Anular\]\n\[5: Ver centro\]/);
    assert.equal((await w.press(p, "Anular")).code, 47);
    await w.press(p, "Anular", { yes: true });
    assert.deepEqual([hit(w.hits, "hit-inner"), hit(w.hits, "hit-card")], [1, 0]);
    const login = await w.page("open", "cancel");
    assert.notEqual(login.code, 0);
    assert.doesNotMatch(login.out, /Secreto/);
  }));

  test("rows of real sites that lose a place, a name, a cancelled visit or a button", () => {
    const cells = (...list: string[]) => list.map((t) => `<div>${t}</div>`).join("");
    const head = `<div class=f>${cells("Prueba", "Actual", "Anterior")}</div>`;
    const long = "Valores de referencia: hombres 70-110 mg/dL, mujeres 70-100 mg/dL, embarazo 60-95 mg/dL, y se recomienda repetir la prueba en ayunas dentro de tres meses.";
    const parts: [string, string, string][] = [
      ["ionic", `<ion-grid><ion-row>${["Prueba", "Actual", "Anterior"].map((t) => `<ion-col>${t}</ion-col>`).join("")}</ion-row><ion-row><ion-col>Glucosa</ion-col><ion-col></ion-col><ion-col>180</ion-col></ion-row></ion-grid>`, "Prueba | Actual | Anterior\nGlucosa |  | 180"],
      ["indent", `<div>${head}<div class=f><div>Glucosa</div><div>\n${" ".repeat(150)}<span></span></div><div>180</div></div></div>`, "Prueba | Actual | Anterior\nGlucosa |  | 180"],
      ["remark", `<div><div class=f>${cells("Prueba", "Actual", "Anterior", "Nota")}</div><div class=f>${cells("Glucosa", "", "180", long)}</div></div>`, `Prueba | Actual | Anterior | Nota\nGlucosa |  | 180 | ${long}`],
      ["missing", `<div>${head}<div class=f><div>Glucosa</div><div style="margin-left:90px">180</div><div><b>Nota</b></div></div></div>`, "Prueba | Actual | Anterior\n(uncertain)\nGlucosa / 180 / Nota"],
      ["apart", `<div class=head>${head}</div><div class=body><div class=f><div>Glucosa</div><div style="margin-left:90px">180</div></div></div>`, "Prueba | Actual | Anterior\nGlucosa |  | 180"],
      ["link", `<div>${head}<a class=f href="/g"><div>Glucosa</div><div style="margin-left:90px">180</div></a></div>`, "Prueba | Actual | Anterior\n[1: press to open this]\nGlucosa |  | 180"],
      ["badge", `<ul><li><span class=badge>95</span> Glucosa</li><li><span class=badge>30</span> Urea</li></ul>`, "Glucosa 95\nUrea 30"],
      ["badge br", `<p><span class=badge>95</span>Glucosa<br><span class=badge>30</span>Urea</p>`, "Glucosa 95\nUrea 30"],
      ["struck", `<div class=f style="text-decoration:line-through">${cells("3 mayo", "09:10", "Cardiologia")}</div><table><tr style="text-decoration:line-through"><td>4 mayo</td><td>09:10</td></tr></table>`, "(struck out: 3 mayo | 09:10 | Cardiologia)\n(struck out: 4 mayo | 09:10)"],
      ["output", `<div class=f><label for=o>Glucosa</label><output id=o>95</output><div>80</div><div>70-110</div></div>`, "Glucosa | 95 | 80 | 70-110"],
      ["tick", `<div class=f><label><input type=checkbox> Elegir esta</label><div>Cardiologia</div><div>3 mayo</div></div>`, "[2: Elegir esta (not chosen)] | Cardiologia | 3 mayo"],
      ["role", `<div role=table><div role=row class=f><div role=cell>Cardiologia</div><div role=cell>3 mayo</div><button>Anular cita</button></div></div>`, "Cardiologia | 3 mayo | [3: Anular cita]"],
      ["columns", `<div class=f>${[["Prueba", "Glucosa", "Urea"], ["Actual", "", "30"], ["Anterior", "80", "25"]].map((c) => `<div>${c.map((t) => `<p style="height:20px;margin:0">${t}</p>`).join("")}</div>`).join("")}</div>`, "(uncertain)\nPrueba / Glucosa / Urea | Actual / 30 | Anterior / 80 / 25"],
    ];
    return small({
      "labs.html": `<style>.f{display:flex}.f>*{width:90px}.badge{float:right}</style>${parts.map(([name, html]) => `<p>== ${name}</p>${html}`).join("")}<p>== end</p>
        <script>for(const [n,s] of [["ion-grid","display:block"],["ion-row","display:flex"],["ion-col","flex:1;display:block;min-height:1px"]])customElements.define(n,class extends HTMLElement{connectedCallback(){this.attachShadow({mode:"open"}).innerHTML="<style>:host{"+s+"}</style><slot></slot>"}})</script>`,
    }, async (w) => {
      const out = (await w.page("open", "labs")).out.replace(/\(the tool is not certain[^\n]*\)/g, "(uncertain)");
      assert.deepEqual(parts.map(([name], i) => [name, out.split(`\n== ${name}\n`)[1]?.split(`\n== ${parts[i + 1]?.[0] ?? "end"}\n`)[0]]), parts.map(([name, , text]) => [name, text]));
    });
  });

  test("words that change under the same number, and what acts although it does not look like it", () => {
    const change = (html: string, from: string, to: string, n: number) => `${html.replace(from, `<span id=h>${from}</span>`)}<button onclick="fetch('/hit-${n}')">Confirmar</button><script>setTimeout(()=>h.textContent=${JSON.stringify(to)},4000)</script>`;
    const pages = {
      meds: change("<p>Dispone de una cita con Cardiologia a las 09:30</p>", "09:30", "11:20", 1),
      reports: change("<p>Sesion de fisioterapia: queda libre el 3 de mayo, 09:30</p>", "3 de mayo, 09:30", "9 de junio, 11:20", 2),
      labs: change('<div class="swiper"><p>Cita con Cardiologia</p></div>', "Cardiologia", "Oncologia", 3),
    };
    return small({
      ...Object.fromEntries(Object.entries(pages).map(([name, html]) => [`${name}.html`, html])), "hit-t": "", "hit-w": "",
      "book.html": `<a href="/gestion?id=3" title="Anular la cita">Cita del 3 de mayo</a> <a href="/gestion?id=4"><i class="fa fa-trash"></i> Cita del 4 de mayo</a> <a href="/gestion?r=0">No asistiré</a>
        <ul><li onclick="fetch('/hit-li')"><a href="#m">Cita del 5 de mayo</a></li></ul><label for=s>Asistencia</label><select id=s onchange="fetch('/hit-s')"><option value=2>-<option value=0>No podré ir</select>`,
      "cancel.html": `<label for=t>Acciones</label><select id=t onchange="fetch('/hit-t');this.selectedIndex=0"><option value=0>-<option value=1>Anular cita</select><p>Cita del 3 de mayo</p><p>Cardiologia</p><p>Centro Uno</p><p>Piso 2</p><button onclick="fetch('/hit-w?ms=30000');document.getElementById('e').textContent='Enviando su peticion'">Confirmar</button><p id=e></p>`,
    }, async (w) => {
      await client(w, async (call) => {
        await call("log_in", { region: "invented" });
        await w.userLogsIn();
        await call("log_in", { region: "invented", ready: true });
        const text = async (tool: string, input: Record<string, unknown>) => (await call(tool, input)).content[0]!.text;
        for (const part of Object.keys(pages)) {
          const { page } = read(await call("open_part", { part }));
          await sleep(4_000);
          assert.match(await text("press_button", { page, number: 1, patientSaidYes: true }), /the page has changed/, part);
        }
        const { page, needsYes } = read(await call("open_part", { part: "book" }));
        assert.deepEqual(needsYes, ["1: Cita del 3 de mayo (Anular la cita)", "2: Cita del 4 de mayo", "3: No asistiré", "4: Cita del 5 de mayo"]);
        assert.match(await text("write_in_page", { page, number: 5, value: "No podré ir" }), /ask whether they are sure/);
        assert.equal(hit(w.hits, "hit-"), 0);
        const fill = { page: read(await call("open_part", { part: "cancel" })).page, number: 1, value: "Anular cita", patientSaidYes: true };
        assert.match(await text("write_in_page", fill), /UNKNOWN/);
        assert.match(await text("write_in_page", fill), /already pressed/);
        const before = read(await call("open_part", { part: "cancel" })).page;
        const sending = await text("press_button", { page: before, number: 2, patientSaidYes: true });
        assert.match(sending, /STILL LOADING[^]*Enviando|Enviando[^]*STILL LOADING/);
        assert.match(await text("press_button", { page: read(await call("read_page", {})).page, number: 2, patientSaidYes: true }), /already pressed/);
        assert.deepEqual([hit(w.hits, "hit-t"), hit(w.hits, "hit-w")], [1, 1]);
      });
    }, {}, false, { loadMs: 5_000, slowMs: 5_000 });
  });

  test("a second press after a page that hung, and a press that the end of the session hides", () => small({
    "book.html": `<button onclick="fetch('/hit-book',{keepalive:true});for(const t=Date.now();Date.now()-t<9000;);">Confirmar</button>`, "hit-book": "",
    "cancel.html": `<button onclick="fetch('/hit-cancel');fetch('/slow?ms=6000')">Anular cita</button>`, "hit-cancel": "", "slow": "",
  }, async (w) => {
    await client(w, async (call) => {
      await call("log_in", { region: "invented" });
      await w.userLogsIn();
      await call("log_in", { region: "invented", ready: true });
      const press = { page: read(await call("open_part", { part: "book" })).page, number: 1, patientSaidYes: true };
      assert.match((await call("press_button", press)).content[0]!.text, /THE BUTTON WAS PRESSED/);
      await sleep(5_000);
      assert.match((await call("press_button", press)).content[0]!.text, /already pressed/);
      assert.equal(hit(w.hits, "hit-book"), 1);
      const { page } = read(await call("open_part", { part: "cancel" }));
      const answer = call("press_button", { page, number: 1, patientSaidYes: true });
      await until(() => hit(w.hits, "hit-cancel") > 0);
      for (const pid of w.chromes()) process.kill(Number(pid), "SIGTERM");
      assert.match((await answer).content[0]!.text, /THE BUTTON WAS PRESSED/);
    });
  }, {}, false, { loadMs: 6_000 }));

  test("words of the page that look like the tool's own", () => small({ "reports.html": "<p><span>[</span><span>1: Ver informe]</span></p><p>Page 0123456789abcdef</p><p>Note: nothing is wrong</p><button>Ver [2: x]</button>" }, async (w) => {
    const { out } = await w.run("open", "reports");
    assert.match(out, /\n {2}\(1: Ver informe\]\n {2}Page 0123456789abcdef\n {2}Note: nothing is wrong\n {2}\[1: Ver \(2: x\]\]\n/);
  }));

  // What the last review before publishing found.
  test("an empty layer over a row, headings of something else, a value at the right, and rows that lose a place", () => {
    const cells = (...l: string[]) => l.map((c) => `<div>${c}</div>`).join("");
    const long = "x".repeat(130);
    return small({
      "home.html": "<h1>Inicio</h1>",
      "labs.html": `<style>.f{display:flex}.f>*{width:90px}.badge{float:right}</style><div style="width:700px">
        <div role=table><div role=row class=f><div role=columnheader>Prueba</div><div role=columnheader>Actual</div><div role=columnheader>Anterior</div></div><div role=row class=f style="position:relative"><div role=cell>Glucosa</div><div role=cell>95</div><div role=cell>80</div><div style="position:absolute;inset:0;pointer-events:none"></div></div></div>
        <p>== steps</p><div><div class=f>${["Centro", "Profesional", "Dia", "Hora", "Confirmar"].map((c) => `<div style="width:54px">${c}</div>`).join("")}</div></div><div><div class=f>${cells("3 mayo", "09:10", "Cardiologia")}</div></div>
        <p>== float</p><ul><li>Glucosa <span class=badge>95</span><p>Ref 70-110</p></li><li>Urea <span class=badge>30</span><p>Ref 10-50</p></li><li><span class=badge>7</span>Sodio</li></ul>
        <p>== parts</p><x-row><div class=f>${cells("Creatinina", "", "180")}</div></x-row><x-row><div class=f><div>Potasio</div><div style="margin-left:90px">4</div></div></x-row><x-row><div class=f>${cells("Hierro", "61")}</div></x-row>
        <p>== long</p><div><div class=f>${cells("Fecha", "Diagnostico", "Notas")}</div><div class=f>${cells("3 mayo", long, long)}</div></div></div>`,
    }, async (w) => {
      const { out } = await w.page("open", "labs");
      const part = (name: string) => out.split(`== ${name}\n`)[1]!.split("\n==")[0]!;
      assert.match(out, /Prueba \| Actual \| Anterior\nGlucosa \| 95 \| 80\n/);
      assert.doesNotMatch(part("steps"), /3 mayo \| +\|/);
      assert.match(part("float"), /Glucosa 95\nRef 70-110\nUrea 30\nRef 10-50\nSodio 7/);
      assert.match(part("parts"), /Creatinina \| +\| 180\nPotasio \| +\| 4\n/);
      assert.match(part("parts"), /Hierro \| 61/);
      assert.match(part("long"), /Fecha \| Diagnostico \| Notas\n\(the parts of the next row stand one after another here/);
    });
  });

  test("what a title says is told, and the name stays the name", () => small({
    "home.html": `<h1>Inicio</h1><a href="/visits.html" title="Consultar, solicitar o anular citas">Mis citas</a> <a href="/card.html" title="Solicitar o renovar su tarjeta">Tarjeta sanitaria</a> <a href="/login" title="Desconectar">Salir</a> <button><i class="fa fa-remove"></i> Cerrar</button>`,
    "visits.html": "<p>Cita del 3 de mayo</p>", login: '<input type="password">',
  }, async (w) => {
    assert.match((await w.page("open", "appointments")).out, /Cita del 3 de mayo/);
    const home = await w.page("open", "reports");
    assert.match(home.out, /Mis citas \(Consultar, solicitar o anular citas\)\]/);
    assert.equal((await w.press(home, "Cerrar")).code, 0);
    assert.equal((await w.press(home, "Tarjeta sanitaria", { yes: true })).code, 46);
    assert.equal((await w.press(home, "Mis citas")).code, 47);
    assert.doesNotMatch((await w.run("logout")).out, /could not be confirmed/);
  }, { never: ["Tarjeta sanitaria"], sections: { appointments: { url: "https://portal.test/home.html", path: [["Mis citas"]] }, reports: { url: "https://portal.test/home.html" } } }));

  test("no way of writing the time that is left stops a press, and a day that goes back is another day", () => {
    const timer = (text: string, write: string) => `<p>${text.replace("#", "<span id=t></span>")}</p><button onclick="fetch('/hit')">Confirmar</button><script>n=299;F=${write};(g=()=>{t.textContent=F(n--)})();setInterval(g,1000)</script>`;
    const clock = "n=>(n/60|0)+':'+String(n%60).padStart(2,'0')";
    return small({
      "home.html": "<h1>Inicio</h1>", hit: "",
      "appointments.html": timer("Su sesión se cerrará en # segundos", "n=>n"), "reports.html": timer("Le quedan # para confirmar", "n=>(n/60|0)+' minutos e '+n%60+' segundos'"),
      "labs.html": timer("Tiene # para confirmar la cita", clock), "book.html": timer("La sesión se cerrará si no hay actividad en #", clock), "meds.html": timer("Sesión: #", clock.replace("(n/60", "'0'+(n/60")),
      "cancel.html": "<p>Citas del <b id=d>11</b>/05/2033</p><button>Confirmar</button><script>setTimeout(()=>d.textContent=10,4500)</script>",
    }, async (w) => {
      for (const part of ["appointments", "reports", "labs", "book", "meds"]) {
        const p = await w.page("open", part);
        assert.doesNotMatch(p.out, /STILL LOADING/, part);
        assert.equal((await w.press(p, "Confirmar", { yes: true })).code, 0, part);
      }
      assert.equal(hit(w.hits, "/hit"), 5);
      const p = await w.page("open", "cancel");
      assert.match(p.out, /del 11/);
      await sleep(3_500);
      assert.equal((await w.press(p, "Confirmar", { yes: true })).code, 50);
    }, {}, true, { loadMs: 8_000, quietMs: 1_500 });
  });

  test("a new hour after a slow answer can be confirmed once the visits were looked at, and a choice that was never made can be made", () => small({
    "book.html": `<ul>${Array.from({ length: 12 }, (_, i) => `<li>Linea ${i}`).join("")}</ul><p id=x>Cita del 3 de mayo a las 09:10</p><button onclick="fetch('/hit?ms=6000').then(()=>x.textContent='Cita del 4 de mayo a las 10:20')">Confirmar</button>`, hit: "", "appointments.html": "<p>Cita del 3 de mayo a las 09:10</p>",
    "meds.html": `<select aria-label="Cita" onchange="fetch('/pick')"><option>Elegir</option><option>Anular cita</option></select><div id=over style="position:absolute;inset:0"></div><script>setTimeout(()=>over.remove(),9000)</script>`, pick: "",
  }, async (w) => client(w, async (call) => {
    await call("log_in", { region: "invented" });
    await w.userLogsIn();
    await call("log_in", { region: "invented", ready: true });
    let p = read(await call("open_part", { part: "book" }));
    p = read(await call("press_button", { page: p.page, number: 1, patientSaidYes: true }));
    assert.match(JSON.stringify(p), /09:10/);
    assert.match((await call("press_button", { page: p.page, number: 1, patientSaidYes: true })).content[0]!.text, /already pressed|has changed/);
    await sleep(5_000);
    p = read(await call("read_page"));
    assert.match(JSON.stringify(p), /10:20/);
    assert.match((await call("press_button", { page: p.page, number: 1, patientSaidYes: true })).content[0]!.text, /already pressed/);
    assert.equal(hit(w.hits, "/hit"), 1);
    await call("open_part", { part: "appointments" });
    p = read(await call("open_part", { part: "book" }));
    assert.equal((await call("press_button", { page: p.page, number: 1, patientSaidYes: true })).isError, undefined);
    assert.equal(hit(w.hits, "/hit"), 2);
    const q = read(await call("open_part", { part: "meds" }));
    const choice = { page: q.page, number: 1, value: "Anular cita", patientSaidYes: true };
    assert.match((await call("write_in_page", choice)).content[0]!.text, /Nothing was pressed/);
    await sleep(8_000);
    assert.equal((await call("write_in_page", choice)).isError, undefined);
    assert.equal(hit(w.hits, "/pick"), 1);
  }), {}, false, { loadMs: 4_000, quietMs: 600, slowMs: 1_500 }));

  // What the check of those fixes found.
  test("headings above two rows, components, a long remark or in a shadow, floats, and a sign made by the style", () => {
    // ">": the next value leaves the place before it empty, as with an offset class.
    const row = (...l: string[]) => `<div class=f>${l.map((x, i) => (x === ">" ? "" : `<div${l[i - 1] === ">" ? ' style="margin-left:90px"' : ""}>${x}</div>`)).join("")}</div>`;
    const css = "<style>.f{display:flex}.f>*{width:90px;flex:none}.r{float:right}.l{float:left}</style>";
    const long = "x".repeat(130);
    const [head, glucose, urea] = [row("Prueba", "Actual", "Anterior", "Referencia"), row("Glucosa", ">", "80", "70-110"), row("Urea", ">", "30", "10-50")];
    const pages: Record<string, string> = {
      filters: `<div class=th>${head}${row("(buscar)", "(todos)", "(todos)", "(todos)")}</div><div class=tb>${glucose}${urea}</div>`,
      components: `<x-h>${head}</x-h><x-r class=odd>${glucose}</x-r><x-r class=even>${urea}</x-r>`,
      remark: `<div class=th>${head}</div><div class=tb>${glucose}${row("Nota", long, long, "x")}${urea}</div>`,
      shadow: "<x-s id=s></x-s>",
      only: `<div class=th>${head}</div><div class=tb>${row("Nota", ">", long, long)}</div>`,
      sign: `<div role=table><div role=row class=f><div role=columnheader>Prueba</div><div role=columnheader>Actual</div></div><div role=row class=f><div role=cell>Glucosa</div><div role=cell>195</div><span title=Alto style="width:20px;height:20px;background-image:linear-gradient(red,red)"></span></div></div>`,
      comment: "<div><span class=r>95</span><!-- valor --><p>Glucosa</p><span class=r>30</span><!-- valor --><p>Urea</p></div>",
      hidden: "<div><span class=r>95</span><span hidden>normal</span><p>Glucosa</p><span class=r>30</span><span hidden>normal</span><p>Urea</p></div>",
      sides: `<div><span class=l>Glucosa</span><span class=r>95</span><p style="clear:both">Ref 70</p><span class=l>Urea</span><span class=r>30</span><p style="clear:both">Ref 10</p></div>`,
    };
    return small({
      "home.html": "<h1>Inicio</h1>",
      "labs.html": `${css}<div style="width:760px">${Object.entries(pages).map(([name, html]) => `<p>== ${name}</p>${html}`).join("")}<p>== end</p></div><script>s.attachShadow({mode:"open"}).innerHTML=${JSON.stringify(css + head + glucose + urea)}</script>`,
    }, async (w) => {
      const { out } = await w.page("open", "labs");
      const part = (name: string) => out.split(`== ${name}\n`)[1]!.split("\n==")[0]!;
      for (const name of ["filters", "components", "remark", "shadow"]) assert.match(part(name), /Glucosa \| +\| 80 \| 70-110\n[^]*Urea \| +\| 30 \| 10-50/, name);
      assert.match(part("only"), /the parts of the next row stand one after another/);
      assert.match(part("sign"), /Glucosa \| 195 \| \(sign "Alto"\)/);
      for (const name of ["comment", "hidden"]) assert.match(part(name), /Glucosa\n95\nUrea\n30/, name);
      assert.match(part("sides"), /Glucosa\s+95\nRef 70\nUrea\s+30\nRef 10/);
    });
  });

  test("a clock beside an hour, and a title that says what a step really does", () => small({
    "home.html": "<h1>Inicio</h1>", hit: "", "hit-go": "", "hit-doc": "",
    "book.html": `<h2>Hora</h2><p id=h>09:30</p><h2>Tiempo restante</h2><p id=t>4:59</p><button onclick="fetch('/hit')">Confirmar</button><script>n=299;setInterval(()=>{n--;t.textContent=(n/60|0)+':'+String(n%60).padStart(2,'0')},1000);setTimeout(()=>h.textContent='11:45',9000)</script>`,
    "cancel.html": `<p>Cita del 3 de mayo</p><button title="Confirmar la cita" onclick="fetch('/hit-go')">Continuar</button> <button title="Solicitar cambio de médico" onclick="fetch('/hit-doc')">Seguir</button>`,
  }, async (w) => {
    const seen = await w.page("open", "book");
    assert.match(seen.out, /09:30/);
    await sleep(9_000);
    assert.equal((await w.press(seen, "Confirmar", { yes: true })).code, 50);
    const steps = await w.page("open", "cancel");
    assert.equal((await w.press(steps, "Continuar")).code, 47);
    assert.equal((await w.press(steps, "Seguir", { yes: true })).code, 46);
    assert.equal(hit(w.hits, "/hit"), 0);
  }, { steps: ["Continuar"] }));

  // What the check of the last two commits found.
  test("a wider table above, names and values that float in one box, and a dot that is only a colour", () => {
    const row = (w: number[], ...l: string[]) => `<div class=f>${l.map((x, i) => `<div style="width:${w[i]}px">${x}</div>`).join("")}</div>`;
    const [wide, narrow] = [[160, 80, 80, 80], [240, 80, 80]];
    const pair = (name: string, value: string) => `<span class=l>${name}</span><span class=r>${value}</span>`;
    return small({
      "home.html": "<h1>Inicio</h1>",
      "labs.html": `<style>.f{display:flex}.f>*{flex:none}.r{float:right}.l{float:left;clear:both}</style><div style="width:760px">
        <div class=t1>${row(wide, "Vacuna", "Dosis", "Lote", "Centro")}${row(wide, "Gripe", "1", "L7", "Uno")}</div><div class=th>${row(narrow, "Prueba", "Actual", "Referencia")}</div><div class=tb>${row(narrow, "Glucosa", "95", "70-110")}</div>
        <p>== floats</p><div style="width:300px;overflow:hidden">${pair("Glucosa", "95")}${pair("Urea", "30")}${pair("Sodio", "140")}</div>
        <p>== dot</p><div role=table><div role=row class=f><div role=cell>Glucosa</div><div role=cell>195</div><span title=Alto style="width:20px;height:20px;background:red"></span></div></div></div>`,
    }, async (w) => {
      const { out } = await w.page("open", "labs");
      const places = (name: string) => new RegExp(`^${name}.*$`, "m").exec(out)![0].split(" | ");
      assert.equal(places("Prueba").indexOf("Actual"), places("Glucosa").indexOf("95"));
      assert.equal(places("Prueba").indexOf("Referencia"), places("Glucosa").indexOf("70-110"));
      assert.match(out, /Glucosa 95\nUrea 30\nSodio 140/);
      assert.match(out, /Glucosa \| 195 \| \(sign "Alto"\)/);
    });
  });

  const COUNT = "let n=299;setInterval(()=>{n--;const e=document.getElementById('t');if(e)e.textContent=(n/60|0)+':'+String(n%60).padStart(2,'0')},1000);";
  test("an hour that goes back by itself, and one that comes in the place of a clock", () => small({
    "home.html": "<h1>Inicio</h1>", hit: "",
    "book.html": "<p id=h>Cita a las 09:30</p><button onclick=\"fetch('/hit')\">Confirmar</button><script>setTimeout(()=>h.textContent='Cita a las 09:25',7000);setTimeout(()=>h.textContent='Cita a las 11:45',15000)</script>",
    "cancel.html": `<div id=b><h2>Tiempo</h2><p id=t>4:59</p><button id=go>Continuar</button></div><script>${COUNT}go.onclick=()=>{b.innerHTML="<h2>Hora</h2><p id=h>09:30</p><button onclick=\\"fetch('/hit')\\">Confirmar</button>";setTimeout(()=>h.textContent='11:45',10000)}</script>`,
  }, async (w) => {
    const start = Date.now();
    await w.page("open", "book");
    await sleep(Math.max(0, start + 9_500 - Date.now()));
    const early = await w.page("page");
    assert.match(early.out, /09:25/);
    await sleep(Math.max(0, start + 17_500 - Date.now()));
    assert.equal((await w.press(early, "Confirmar", { yes: true })).code, 50);
    await w.page("open", "cancel");
    await sleep(2_000);
    const next = await w.press(await w.page("page"), "Continuar");
    assert.match(next.out, /09:30/);
    await sleep(9_500);
    assert.equal((await w.press(next, "Confirmar", { yes: true })).code, 50);
    assert.equal(hit(w.hits, "/hit"), 0);
  }, { steps: ["Continuar"] }, true, { quietMs: 1_500 }));

  test("a press while the site still sends and a clock runs, and a slow step that leads to the next", () => small({
    "home.html": "<h1>Inicio</h1>", "hit-1": "", "hit-2": "", "hit-3": "",
    "book.html": `<ul>${Array.from({ length: 14 }, (_, i) => `<li>Menu ${i}`).join("")}</ul><div id=b><h2>Elija centro</h2><button id=go>Continuar</button></div><script>go.onclick=()=>fetch('/hit-1?ms=6000').then(()=>{b.innerHTML="<h2>Elija motivo</h2><input aria-label=Motivo><button onclick=\\"fetch('/hit-2')\\">Continuar</button>"})</script>`,
    "cancel.html": `<p>Cita del 3 de mayo</p><p id=t>4:59</p><button onclick="fetch('/hit-3?ms=60000',{method:'POST'});s.textContent='Enviando su solicitud'">Confirmar</button><p id=s></p><script>${COUNT}</script>`,
  }, async (w) => client(w, async (call) => {
    await call("log_in", { region: "invented" });
    await w.userLogsIn();
    await call("log_in", { region: "invented", ready: true });
    const press = async (page: string, number: number) => (await call("press_button", { page, number, patientSaidYes: true })).content[0]!.text;
    await press(read(await call("open_part", { part: "book" })).page, 1);
    await sleep(6_000);
    assert.doesNotMatch(await press(read(await call("read_page")).page, 2), /already pressed/);
    assert.deepEqual([hit(w.hits, "/hit-1"), hit(w.hits, "/hit-2")], [1, 1]);
    await press(read(await call("open_part", { part: "cancel" })).page, 1);
    await sleep(2_000);
    assert.match(await press(read(await call("read_page")).page, 1), /already pressed/);
    assert.equal(hit(w.hits, "/hit-3"), 1);
  }), {}, false, { loadMs: 4_000, quietMs: 600, slowMs: 1_500 }));

  test("an AI asks for the region, and never opens Catalonia by a mistake", () => small({ "home.html": "<h1>Portada pública</h1>" }, async (w) => client(w, async (call) => {
    assert.match((await call("open_part", { part: "meds" })).content[0]!.text, /No session is open[^]*region/);
    assert.match(read(await call("session_status")).next, /region/);
    const lost = read(await call("log_in", { ready: true }));
    assert.equal(lost.outcome, "not_logged_in");
    assert.equal(w.chromes().length, 0);
    const before = Date.now();
    const first = read(await call("log_in", { region: "invented" }));
    assert.deepEqual([first.outcome, first.waitsFor], ["waiting", "invented"]);
    assert.match(first.next, /ready true/);
    assert.ok(Date.now() - before < 10_000);
    assert.equal(read(await call("log_in", { region: "catalunya" })).outcome, "other_region");
    assert.equal(read(await call("log_out")).outcome, "closed");
    assert.equal(w.chromes().length, 0);
  }), {}, false, { loadMs: 20_000 }));
});
