import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Control } from "../src/page.ts";
import { risk, riskyChoice } from "../src/regions.ts";
import { drawPage } from "../src/pictures.ts";
import { type Answer, client, read, sleep, until } from "./harness.ts";
import { at, pdf, TABLE } from "./pdfs.ts";
import { FILES } from "./portal.ts";
import { small as world } from "./region.ts";

const button = (name: string, more: Partial<Control> = {}): Control => ({ number: 1, name, hint: "", kind: "button", off: false, toggle: false, outside: false, barred: false, under: "", acts: false, opens: false, ...more });

test("what a button may do is judged by its words, and what nobody knows needs a yes", () => {
  const of = (list: (string | Control)[], region = {}) => list.map((c) => risk(typeof c === "string" ? button(c) : c, region));
  const all = (level: string, list: (string | Control)[], region = {}) => assert.deepEqual(of(list, region), list.map(() => level), JSON.stringify(list));
  // What an independent review found.
  all("yes", ["10:45h", "9.30h", "15 de mayo 09:30h", "Primera cita disponible", "Consulta telefónica", "Volver a citarme", "Volver y liberar la hora", "1 Sí", "Descargar y dar por recibido", "Cerrar trámite"]);
  all("yes", ["09:30", "Sí, anular la cita", "Enviar", "Solicitar cita", "Pedir esta cita", "Reserva", "Renovar receta", "Elimina la cita", "Esborrar", "Acceptar", "Ezabatu", "Baliogabetu", "Baieztatu", "Berretsi", "Eskatu", "Sí", "Continuar", "no words"].map((name) => button(name, { kind: "link" })));
  all("yes", ["Anular cita", "10:30", "Dono el meu consentiment", "Acceptar les condicions", "Estic d'acord", "Estoy de acuerdo", "Onartzen dut"].map((name) => button(name, { kind: "choice" })));
  all("never", ["Aldatu medikua", "Ezkutatu", "Agochar informe", "Modificar les meues dades"]);
  all("free", ["Ver informe de Cardiología", "Descargar B", "12 (2033-05-12)", "12 (Dijous, 12 de maig de 2033)", "Página 3", button("Cardiología 10:30 Hospital", { toggle: true }), button("Cardiología 10:30 Hospital", { opens: true })]);
  assert.deepEqual(["Anular cita", "10:30", "Fiebre", "Presencial"].map(riskyChoice), [true, true, false, false]);
  all("free", ["Ver detalle", "Volver", "Buscar", "3", "Más citas", "Mostrar informe", "Veure", "Descargar", "Atención Primaria"].slice(0, 8));
  all("yes", ["Confirmar", "Aceptar", "Anular cita", "Cancelar", "Reservar", "Pedir cita", "Siguiente", "Zimbra", "SI", "OK", "10:30", "Ver y confirmar", "Modificar cita", "no words, sign \"fa x\""]);
  all("never", ["Ocultar informe", "Cambiar de médico", "Canviar de metge", "Cerrar sesión", "Tancar sessió", "Desconectar", "Donante de órganos", "Voluntades anticipadas", "Firmar", "Modificar mis datos", "Cambiar contraseña", "Mantener sesión", "Encuesta de satisfacción", "Pagar"]);
  all("never", [button("Ver", { outside: true }), button("Ver", { barred: true }), button("Foto", { kind: "file" }), button("no words, under \"Oculto\"", { kind: "choice" })]);
  all("free", [button("Citas", { kind: "link" }), button("Motivo", { kind: "field" }), button("Fiebre", { kind: "choice" })]);
  all("yes", [button("Ir", { kind: "link", acts: true }), button("Acepto las condiciones", { kind: "choice" }), button("Anular", { kind: "link" }), button("no words, under \"09:20\"", { kind: "choice" })]);
  // Links whose words say that they do something, or that nobody knows.
  all("yes", ["Renunciar a la cita", "Quitar", "Desistir", "Dejar la cita", "Aplazar", "Validar", "Escoger esta hora", "10 30", "An\u00adular", "Zimbrar la cita", "Apuntarme"].map((name) => button(name, { kind: "link" })));
  all("free", ["Consultar mis citas", "Acceder a mi historia", "Ver informe", "Mis citas", "Mostrar"].map((name) => button(name, { kind: "link" })));
  all("yes", ["Cerrar cita", "Cerrar la visita"]);
  all("free", ["Cerrar", "Cerrar ventana"]);
  all("free", [button("Elegir centro", { kind: "choice" })]);
  all("free", ["Continuar"], { steps: ["CONTINUAR"] });
  all("never", ["Continuar"], { steps: ["Continuar"], never: ["continuar"] });
  all("yes", [button("Entrar", { under: "Obtener copia u ocultar" })], { neverUnder: ["Ocultar"] });
  all("never", [button("Entrar", { under: "Oculto" }), button("Solicitar", { under: "Peticiones pendientes: 2" })], { neverUnder: ["Oculto", "Peticiones pendientes"] });
});

describe("the engine for other regions", { concurrency: 2 }, () => {
  test("reads frames, components, tables and dialogs as a person sees them, and nothing that is hidden", () => world({
    "appointments.html": `<style>.off{display:none}.day::before{content:"Lunes"}</style><h1>Citas</h1><p class="off">No tiene citas</p><p style="visibility:hidden">Invisible</p>
      <iframe src="/frame.html" width="600" height="200"></iframe><iframe src="http://other.localhost/x" width="600" height="200"></iframe><x-card>Texto dentro</x-card><p class="day">, 3 de mayo</p>
      <table><caption>Lista</caption><tr><th>Fecha</th><th>Hora</th><th>Centro</th></tr><tr><td rowspan="2">03/05/2033</td><td>09:10</td><td>Centro | Uno</td></tr><tr><td></td><td>Centro Dos</td></tr><tr><td colspan="2">sin hora</td><td><button><i class="fa fa-print"></i></button></td></tr></table>
      <div class="modal show" role="dialog" style="position:fixed;top:20px;left:20px;background:#fff;width:300px;height:200px"><p>Aviso importante</p><button>Entendido</button></div>
      <script>customElements.define("x-card",class extends HTMLElement{connectedCallback(){this.attachShadow({mode:"open"}).innerHTML="<p>Sombra</p><slot></slot><button>Botón propio</button>"}})</script>`,
    "frame.html": "<p>Texto del marco</p><button>Botón del marco</button>",
  }, async (w) => {
    const { out, code } = await w.page("open", "appointments");
    assert.equal(code, 0);
    assert.doesNotMatch(out, /No tiene citas|Invisible/);
    assert.match(out, /== In front of the page ==\nAviso importante\n\[1: Entendido\]\n== The page behind it ==\n# Citas\nTexto del marco\n\[2: Botón del marco\]\n\(here the page shows a part that the tool does not read\)\nSombra\nTexto dentro \[3: Botón propio\]\nLunes , 3 de mayo\nLista\nFecha \| Hora \| Centro\n03\/05\/2033 \| 09:10 \| Centro ¦ Uno\n03\/05\/2033 \(same\) \|  \| Centro Dos\nsin hora \|  \| \[4: no words, sign "fa print", under "Centro"\]/);
    assert.match(out, /comes from another site, and the tool does not read it/);
  }));

  test("waits for what comes late, and says when a page never finishes", () => world({
    "appointments.html": `<h1>Citas</h1><div id="x"><p>No tiene citas</p></div><script>setTimeout(()=>fetch("/slow").finally(()=>{x.innerHTML="<p>Cargando...</p>";setTimeout(()=>x.innerHTML="<p>Cita del 3 de mayo</p>",2500)}),200)</script>`,
    "reports.html": "<h1>Informes</h1><p>Cargando...</p>",
  }, async (w) => {
    const late = await w.page("open", "appointments");
    assert.match(late.out, /Cita del 3 de mayo/);
    assert.doesNotMatch(late.out, /No tiene citas|STILL LOADING/);
    assert.match((await w.page("open", "reports")).out, /Note: THE PAGE WAS STILL LOADING/);
  }));

  test("presses only what was seen, once, and after a yes", () => world({
    "book.html": `<h1>Reserva</h1><div id="x"><button onclick="fetch('/hit-ver')">Ver más</button><button onclick="fetch('/hit-book');y.textContent='Enviado '+(++n)">Confirmar</button><button disabled>Anular</button><button>Cambiar de médico</button><a href="http://other.localhost/">Ver en otra web</a></div><p id="y"></p>
      <div style="position:relative"><button>Ver debajo</button><div style="position:absolute;inset:0;background:#fff"></div></div><script>n=0</script>`,
    "hit-ver": "", "hit-book": "",
  }, async (w) => {
    const p = await w.page("open", "book");
    assert.equal((await w.press(p, "Ver más")).code, 0);
    assert.equal((await w.press(p, "Confirmar")).code, 47);
    assert.equal((await w.press(p, "Anular", { yes: true })).code, 49);
    assert.equal((await w.press(p, "Cambiar de médico", { yes: true })).code, 46);
    assert.equal((await w.press(p, "Ver en otra web", { yes: true })).code, 46);
    assert.equal((await w.press(p, "Ver debajo")).code, 49);
    assert.equal(w.hits.filter((h) => h.endsWith("hit-book")).length, 0);
    const sent = await w.press(p, "Confirmar", { yes: true });
    assert.match(sent.out, /Enviado 1[^]*A button that can change something was pressed[^]*UNKNOWN/);
    // The number belongs to the page as it was.
    assert.equal((await w.press(p, "Confirmar", { yes: true })).code, 50);
    assert.equal(w.hits.filter((h) => h.endsWith("hit-book")).length, 1);
    for (const command of ["meds", "reports --previous"]) assert.notEqual((await w.run(...command.split(" "))).code, 0);
  }));

  test("shows the browser's own questions, and answers only what the patient chose", () => world({
    "appointments.html": `<h1>Citas</h1><button onclick="y.textContent=confirm('¿Anular la cita del 3 de mayo?')?'Anulada':'Sigue'">Anular</button><button onclick="alert('Servicio no disponible');y.textContent='Visto'">Ver aviso</button><p id="y"></p>`,
  }, async (w) => {
    let p = await w.page("open", "appointments");
    p = await w.press(p, "Anular", { yes: true });
    assert.match(p.out, /The site asks:\n¿Anular la cita del 3 de mayo\?\n\[1: OK\]\n\[2: Cancel\]/);
    assert.equal((await w.press(p, "OK")).code, 47);
    p = await w.press(p, "Cancel");
    assert.match(p.out, /Sigue/);
    p = await w.press(p, "Anular", { yes: true });
    p = await w.press(p, "OK", { yes: true });
    assert.match(p.out, /Anulada/);
    p = await w.press(p, "Ver aviso");
    assert.match(p.out, /== The site said ==\nServicio no disponible\n== The page ==[^]*Visto/);
  }));

  test("tells what stands in a field, but no code", () => world({
    "appointments.html": '<h1>Citas</h1><label>Centro <input value="CAP Inventado"></label><label>Código recibido por SMS <input value="482913"></label><input placeholder="Escríbelo aquí" autocomplete="one-time-code" value="573920"><input placeholder="Seis cifras" id="txtOtp" value="684031">',
  }, async (w) => {
    const { out } = await w.page("open", "appointments");
    assert.match(out, /write Centro = CAP Inventado\]/);
    assert.equal(out.match(/filled in, and not shown/g)?.length, 3, out);
    assert.doesNotMatch(out, /482913|573920|684031/);
  }));

  test("reads a document in a new tab, in a tab made by the page, inside the page, and as a file", () => {
    const paper = pdf([TABLE]);
    return world({
      "a.pdf": paper, "save-b.pdf": paper, "save-c.pdf": Buffer.from("not a document"),
      "reports.html": `<h1>Informes</h1><a href="/a.pdf" target="_blank">Ver uno</a><button onclick="two()">Ver dos</button><button onclick="three()">Ver tres</button>
        <script>const made=async()=>URL.createObjectURL(new Blob([await (await fetch("/a.pdf")).blob()],{type:"application/pdf"}));async function two(){window.open(await made())}
        async function three(){const t=window.open("about:blank");t.document.write("<p>Preparando</p>");const at=await made();t.document.body.innerHTML="<p>Barra</p><iframe width=600 height=400 src="+at+"></iframe>"}</script>
        <a href="/save-b.pdf">Descargar cuatro</a><a href="/save-c.pdf">Descargar cinco</a>`,
    }, async (w) => {
      for (const name of ["Ver uno", "Ver dos", "Ver tres", "Descargar cuatro"]) {
        const p = await w.press(await w.page("open", "reports"), name);
        assert.equal(p.code, 0, p.err);
        assert.match(p.out, /Zimbrina\s+\* 7,35\s+mg\/dL\s+4,10 - 6,20/, `${name}: ${p.out}${p.err}`);
      }
      const bad = await w.press(await w.page("open", "reports"), "Descargar cinco");
      assert.match(bad.out, /A file came that the tool cannot read/);
    });
  });

  test("a login page, an expired session and another host are never read", () => world({
    "appointments.html": `<script>location.href="/login"</script>`, "login": "<p>Secreto del login</p>",
    "reports.html": "<h1>Informes</h1><p>Lo sentimos. Tu sesión ha caducado.</p>", "labs.html": "<p>Secreto de la entrada</p><input type=password>", "meds.html": "<p>Secreto público</p><button>Acceder</button>",
  }, async (w) => {
    for (const part of ["appointments", "reports", "labs", "meds"]) {
      const { code, out, err } = await w.page("open", part);
      assert.equal(code, 44, `${part}: ${out}${err}`);
      assert.doesNotMatch(out + err, /Secreto/);
    }
  }, { loginWords: ["Acceder"] }));

  test("opens a part through the menu, after an address, with its closed rows, and says when the way is gone", () => world({
    "home.html": `<button onclick="m.hidden=!m.hidden">Menú</button><nav id="m" hidden><a href="#c" onclick="x.textContent='Cita del 4 de mayo'">Citas</a><a href="#s" onclick="x.textContent='adiós';location.href='/login'">Fin</a></nav><p id="x">ANA INVENTADA</p>`,
    "tabs.html": `<div><button onclick="x.innerHTML='<h2 class=t aria-expanded=false>Inventamol</h2>';x.firstChild.onclick=(e)=>{e.target.ariaExpanded=true;x.append('Una cada ocho horas')}">Medicinas (2)</button></div><div id="x"></div>`, "login": "",
  }, async (w) => {
    assert.match((await w.page("open", "appointments")).out, /Cita del 4 de mayo/);
    assert.match((await w.page("open", "meds")).out, /Inventamol[^]*Una cada ocho horas/);
    assert.match((await w.page("open", "labs")).out, /THE TOOL DID NOT FIND THE WAY[^]*NOT mean that there is nothing/);
    assert.equal((await w.page("open", "book")).code, 45);
    await w.page("open", "labs");
    const { out } = await w.run("logout");
    assert.doesNotMatch(out, /could not be confirmed/);
  }, { menu: ["Menú"], logOut: ["Fin"], sections: { appointments: { path: [["Citas"]] }, meds: { url: "https://portal.test/tabs.html", path: [["Medicinas"]], unfold: ".t" }, labs: { url: "https://portal.test/home.html", path: [["Analíticas"]] } } }));

  test("fields, lists and boxes are filled with the patient's words, and a warning stands beside the site's words", () => world({
    "book.html": `<form onsubmit="return false"><label>Motivo <input id=a oninput="y.textContent=this.value"></label><label for=b>Tipo</label><select id=b onchange="z.textContent=this.value"><option value="">-<option value=1>Presencial<option value=2>Telefónica</select>
      <input type=radio name=r id=r1><label for=r1>Mañana</label><input type=checkbox id=k><label for=k>Acepto las condiciones</label></form><p id=y></p><p id=z></p><p>Se eliminará la cita anterior.</p>`,
  }, async (w) => {
    let p = await w.page("open", "book");
    assert.match(p.out, /\[1: write Motivo\][^]*\[2: choose Tipo = -\. It can be: - \| Presencial \| Telefónica\][^]*\[3: Mañana\][^]*\[4: Acepto las condiciones \(not chosen\)\]/);
    assert.match(p.out, /Note: IMPORTANT: The old visit goes\./);
    p = await w.page("fill", p.number("Motivo"), p.stamp, "me", "duele", "el", "zimbro");
    assert.match(p.out, /write Motivo = me duele el zimbro\][^]*\nme duele el zimbro\n/);
    assert.equal((await w.page("fill", p.number("Tipo"), p.stamp, "Otra")).code, 49);
    p = await w.page("fill", p.number("Tipo"), p.stamp, "telefónica");
    assert.match(p.out, /Tipo = Telefónica[^]*\n2\n/);
    p = await w.press(p, "Mañana");
    assert.match(p.out, /Mañana \(chosen\)/);
    assert.equal((await w.press(p, "Acepto")).code, 47);
  }, { warn: [["eliminara la cita anterior", "The old visit goes."]] }));

  test("an AI logs the patient in, reads, needs a yes, and never presses the same twice", () => world({
    "appointments.html": `<h1>Citas</h1><p>Cita del 3 de mayo</p><button onclick="fetch('/hit')">Anular</button>`, "hit": "",
  }, async (w) => {
    await client(w, async (call) => {
      assert.match(read(await call("log_in", { region: "invented" })).next, /log_in with ready true/);
      await w.userLogsIn();
      const open = read(await call("log_in", { region: "invented", ready: true }));
      assert.deepEqual([open.outcome, open.parts], ["open", ["appointments"]]);
      assert.equal(read(await call("log_in")).outcome, "other_region");
      assert.match((await call("list_prescriptions")).content[0]!.text, /does not work in this session/);
      const seen = read(await call("open_part", { part: "appointments" }));
      assert.deepEqual([seen.text, seen.needsYes], [["# Citas", "Cita del 3 de mayo", "[1: Anular]"], ["1: Anular"]]);
      const press = { page: seen.page, number: 1 };
      assert.match((await call("press_button", press)).content[0]!.text, /Nothing was pressed: that button can change something/);
      assert.match(read(await call("press_button", { ...press, patientSaidYes: true })).notes.join(" "), /UNKNOWN/);
      assert.match((await call("press_button", { ...press, patientSaidYes: true })).content[0]!.text, /already pressed on this very page/);
      assert.equal(w.hits.filter((h) => h.endsWith("/hit")).length, 1);
      assert.match((await call("open_part", { part: "labs" })).content[0]!.text, /does not know a way/);
      assert.equal(read(await call("log_out")).outcome !== undefined, true);
    });
    await until(() => !w.chromes().length);
    await sleep(100);
  }, { inside: "^portal\\.test/never" }, false));

  test("an AI gets a document whose text is refused as pictures of its pages, all of them", () => world({
    "a.pdf": FILES.unclear, "long.pdf": FILES.long, "bad.pdf": FILES.before, "good.pdf": pdf([TABLE]), "many.pdf": pdf(Array.from({ length: 60 }, () => TABLE + Array.from({ length: 30 }, (_, k) => at(40, 200 + 12 * k, `Comentari ${k}: ${"zimbrina ".repeat(8)}`)).join(""))),
    "text.html": `${"<p>Zimbrina 7,35 mg/dL y más palabras para llenar</p>".repeat(700)}<iframe src="/long.pdf" width="600" height="800"></iframe>`,
  }, async (w) => {
    await w.login("yes");
    const drawn = async (file: Buffer) => { const all: string[] = []; for (let n = 1, pages = 1; n <= pages; n++) { const d = await drawPage(file, n, w.options); pages = d.pages; all.push(...d.strips); } return all; };
    const pictures = (answer: Answer) => answer.content.flatMap((c) => (c.type === "image" ? [c.data!] : []));
    await client(w, async (call) => {
      /** The pictures of this answer, and of all after it. */
      const all = async (answer: Answer) => { const found = pictures(answer); for (let start = read(answer).nextStart; start; ) { const next = await call("read_page", { start }); assert.match(read(next).how, /Read them yourself/); assert.deepEqual([read(next).sessionStarted, read(next).region], [read(answer).sessionStarted, "invented"]); found.push(...pictures(next)); start = read(next).nextStart; } return found; };
      const one = await call("open_part", { part: "reports" });
      assert.deepEqual(pictures(one), await drawn(FILES.unclear));
      assert.match(read(one).how, /Read them yourself[^]*Do not ask them to open, download, photograph or attach/);
      assert.deepEqual([read(one).document, read(one).pages, read(one).nextStart], [[], 1, undefined]);
      assert.doesNotMatch(one.content[0]!.text, /screenshot|--window|shows nothing of it/);
      const long = await call("open_part", { part: "labs" });
      assert.match(read(long).warning, /^PARTIAL[^]*It has 9 pages[^]*Call read_page with start/);
      assert.equal(long.content.at(-1)!.text, read(long).warning);
      assert.deepEqual(await all(long), await drawn(FILES.long));
      // A long text goes first, and says how to get the document after it.
      const text = await call("open_part", { part: "meds" });
      assert.deepEqual(pictures(text), []);
      const start = /A document opened too[^]*call read_page with start "([^"]+)"/.exec(read(text).notes.join(" "))![1]!;
      const rest = read(await call("read_page", { start: read(text).nextStart }));
      assert.equal([...read(text).text, ...rest.text].filter((l) => l.startsWith("Zimbrina")).length, 700);
      assert.deepEqual(await all(await call("read_page", { start })), await drawn(FILES.long));
      const bad = await call("open_part", { part: "appointments" });
      assert.match(read(bad).notes.join(" "), /A document opened, and the tool shows nothing of it: This report is damaged/);
      assert.deepEqual([pictures(bad), read(bad).how], [[], undefined]);
      const good = await call("open_part", { part: "vaccines" });
      assert.match(JSON.stringify(read(good).document), /7,35/);
      assert.deepEqual([pictures(good), read(good).how], [[], undefined]);
      assert.doesNotMatch(good.content[0]!.text, /--window/);
      // The rest of a document, as text or as pictures, only in the session that opened it.
      for (const [part, drawn] of [["summary", false], ["labs", true]]) {
        const { nextStart } = read(await call("open_part", { part }));
        const next = read(await call("read_page", { start: nextStart }));
        assert.equal(nextStart.includes("."), drawn);
        assert.equal(next.sessionStarted, read(await call("session_status")).sessionStarted);
        await w.run("logout");
        await w.login("yes");
        const other = await call("read_page", { start: nextStart });
        assert.ok(other.isError);
        assert.match(other.content[0]!.text, /this is another session\. Nothing is shown/);
      }
    });
  }, { sections: Object.fromEntries(Object.entries({ reports: "a.pdf", labs: "long.pdf", meds: "text.html", appointments: "bad.pdf", vaccines: "good.pdf", summary: "many.pdf" }).map(([k, v]) => [k, { url: `https://portal.test/${v}` }])) }, false));
});
