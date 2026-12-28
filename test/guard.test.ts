import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import { agent, type Query } from "../src/agent.ts";
import { Chrome } from "../src/chrome.ts";
import { LABELS, OLDER_WORDS } from "../src/labels.ts";
import { LOGIN_PATHS } from "../src/lms.ts";
import { older, type OlderQuery } from "../src/older.ts";
import { sleep, until, World } from "./harness.ts";

const BOOKING = LABELS.booking.paths;
const main = (html: string) => `<div role="region" aria-label="Contingut principal">${html}</div>`;
const visit = { section: "upcoming", name: "Dilluns 5 de maig, 2031 · 08:15h", before: [], after: [] };
const med = { section: "active", name: "X", before: [], after: ["Vigència: x"] };
const report = { section: "", name: "X", before: ["01/01/2031"], after: ["Y", "pdf"] };
const day = (chosen: boolean) => Array.from({ length: 7 }, (_, i) => `<td role="gridcell" data-ymd="2033-01-0${i + 3}" aria-disabled="false" aria-selected="${chosen && i === 2}" ${i === 2 ? "T" : ""}>${i + 3}</td>`).join("");
const table = (chosen = false) => `<table><tbody><tr>${day(chosen)}</tr></tbody></table>`;

const SEND = `<button T id="submit-button">Enviar sol·licitud</button>`;
const slot = (button = SEND) => main(`<h1>Febre</h1><section><h2>Proposta de cita</h2><p>Data</p><p id="proposal-date-value">Dimecres 5 de gener, 2033</p><p>Hora</p><p id="proposal-time-value">11:10h</p></section><textarea></textarea>${button}`);
/** What the tool knows that slot by. */
const shown = JSON.stringify(["Febre", { date: "Dimecres 5 de gener, 2033", time: "11:10h" }]);

const hours = (chosen: string, more = "") => `<div role="radiogroup" aria-label="Seleccionar Hora"><button role="radio" aria-checked="true">${chosen}</button>${more}</div>`;

/** For every query that presses something: a page on which it finds what it looks for. "T" marks that control. */
const PRESSES: [Query, string, string][] = [
  [{ op: "person.open" }, "/home", `<button T aria-label="Obrir el menú de perfil"></button>`],
  [{ op: "person.close" }, "/home", `<dialog open><h2>Menú d'usuari</h2><button T aria-label="Tancar menú d'usuari"></button></dialog>`],
  [{ op: "logout" }, "/home", `<dialog open><h2>Menú d'usuari</h2><button T>Tancar sessió</button></dialog>`],
  [{ op: "logout.confirm" }, BOOKING.proposal, `<dialog open><p>Vols sortir de La Meva Salut?</p><button T>Acceptar</button></dialog>`],
  [{ op: "open", screen: "appointments", index: 0, signature: JSON.stringify([visit]) }, "/cites-agenda/agenda", main(`<h2>Properes cites</h2><button T><h3>${visit.name}</h3></button>`)],
  [{ op: "inspect.open", screen: "meds" }, "/medicacio", main(`<h2>Medicació vigent</h2><button T><h3>X</h3><p>${med.after[0]}</p></button>`)],
  [{ op: "next", page: 1 }, "/llistat-notificacions", main(`<div><button T aria-label="Pàgina següent">»</button><p>1</p></div>`)],
  [{ op: "file", index: 0, signature: JSON.stringify([report]) }, "/informacio-clinica/informes", main(`<div><div><span>01/01/2031</span><p>X</p><p>Y</p></div><a T aria-label="Document - X">x</a></div>`)],
  [{ op: "since", day: "2020-01-31" }, "/informacio-clinica/informes", main(`<label for="d">Des de</label><input id="d" T readonly aria-haspopup="dialog" value="01/01/2029">`)],
  [{ op: "since", day: "2033-01-05" }, "/informacio-clinica/informes", main(`<div role="dialog" aria-label="Des de">${table()}</div>`)],
  [{ op: "since", day: "2020-01-31" }, "/informacio-clinica/informes", main(`<div role="dialog" aria-label="Des de"><button T aria-label="Mes anterior">‹</button>${table().replace(" T>", ">")}</div>`)],
  [{ op: "expand" }, "/medicacio/medicacio-detall", main(`<button T aria-expanded="false">Què és</button>`)],
  [{ op: "unfold" }, "/cites-agenda/llistes-espera", main(`<div><p>01/01/2031</p><h2>X</h2><button T aria-controls="more" aria-expanded="false">v</button><div id="more" hidden><div><p>Y</p><p>Z</p></div></div></div>`)],
  [{ op: "follow", to: "previous-meds" }, "/medicacio", main(`<div><h2>Medicació anterior</h2><a T>Consultar</a></div>`)],
  [{ op: "follow", to: "past-appointments" }, "/cites-agenda/agenda", main(`<div><h2>Cites anteriors</h2><a T>Veure cites anteriors</a></div>`)],
  [{ op: "follow", to: "notifications" }, "/cites-agenda/agenda", `<button T aria-label="Tens notificacions pendents de llegir."></button>`],
  [{ op: "follow", to: "booking" }, "/cites-agenda/agenda", main(`<button T>Sol·licitar cita d'atenció primària</button>`)],
  [{ op: "follow", to: "visits" }, "/cites-agenda/agenda", `<nav><div T role="link" aria-label="Cites i agenda"><p>Cites i agenda</p></div></nav>`],
  [{ op: "follow", to: "request" }, "/cites-agenda", main(`<h1>Cites i agenda</h1><a><h2 T>Sol·licitud de cites i consultes</h2><p>Demana una visita.</p></a>`)],
  [{ op: "follow", to: "old-notifications" }, "/home", `<dialog open><h2>Menú d'usuari</h2><a T aria-label="Notificacions rebudes">Notificacions rebudes</a></dialog>`],
  [{ op: "access" }, BOOKING.list, main(`<h1>Sol·licitud de cites i consultes</h1><ul><li><h2>Cites i consultes d'atenció primària</h2><button T>Accedir</button></li></ul>`)],
  [{ op: "reason", index: 0, signature: JSON.stringify([{ section: "Símptomes i cures", title: "Febre" }]) }, BOOKING.list, main(`<h2>Símptomes i cures</h2><div role="link" T><p>Febre</p><p>Acceder</p></div>`)],
  [{ op: "change" }, BOOKING.proposal, main(`<button T>Canviar la data i l'hora</button>`)],
  [{ op: "week", after: "2033-01-03" }, BOOKING.calendar, main(`<button T>Setmana següent</button>${table().replace(" T>", ">")}`)],
  [{ op: "day", day: "2033-01-05" }, BOOKING.calendar, main(table())],
  [{ op: "hour", day: "2033-01-05", time: "11:10" }, BOOKING.calendar, main(`${table(true).replace(" T>", ">")}${hours("11:00", `<button T role="radio" aria-checked="false">11:10</button>`)}`)],
  [{ op: "choose", day: "2033-01-05", time: "11:00" }, BOOKING.calendar, main(`${table(true).replace(" T>", ">")}${hours("11:00")}<button T>Seleccionar</button>`)],
  [{ op: "leave" }, BOOKING.proposal, main(`<button T aria-label="Botó, Sortir">Sortir</button>`)],
  [{ op: "leave" }, BOOKING.calendar, main(`<button T>Tornar</button>`)],
  [{ op: "leave" }, BOOKING.calendar, `<div role="dialog"><h2>Segur que vols tornar?</h2><button T>Tornar sense desar</button></div>`],
  [{ op: "leave" }, BOOKING.proposal, `<div role="dialog"><h2>Segur que vols sortir?</h2><button T>Sortir</button></div>`],
  [{ op: "leave" }, BOOKING.proposal, `<div role="dialog"><h2>Sol·licitud en procés</h2><button T>Esperar</button></div>`],
];

/** Each turns the control the query looks for into one that sends, or puts one around or inside it. The query can still find all of them. */
const TRAPS: Record<string, string> = {
  "it has the id of the final button": `t.id = "submit-button"`,
  "the final button is around it": `const b = document.createElement("div"); b.setAttribute("aria-label", "Enviar solicitud"); t.replaceWith(b); b.append(t)`,
  "an id is around it": `const b = document.createElement("div"); b.id = "submit-button"; t.replaceWith(b); b.append(t)`,
  "the final button is inside it": `const b = document.createElement("i"); b.setAttribute("aria-label", "Botó, Enviar sol·licitud"); t.append(b)`,
  "it is in a label of the final button": `const b = document.createElement("label"); b.htmlFor = "last"; t.replaceWith(b); b.append(t); const s = document.createElement("button"); s.id = "last"; document.body.append(s)`,
  "its tooltip sends": `t.title = "Enviar sol·licitud"`,
  "it uploads": `const b = document.createElement("input"); b.type = "file"; b.hidden = true; t.append(b)`,
};

const ZORBINA = "Zorbina Quillfeather Umbrante";
const DENTIST = "Cita amb l'odontòleg/òloga";
/** Pages of the older booking site: the first one, one reason with its calendar, and the visits. */
const start = (row = `<a href="#" T>${DENTIST}</a>`, visits = "<button>Veure les teves cites</button>") => `<main>${visits}<div>${row}</div><div><a href="#">Sol·licitud de la baixa</a></div></main>`;
const green = (n: number, more = "", t = "") => `<td class="dateAvailable ${more}" data-handler="selectDay" data-month="0" data-year="2033"><a href="#"${t}>${n}</a></td>`;
const month = (t = "", day = "") => `<div class="ui-datepicker"><a class="ui-datepicker-next"${t}>Següent</a><div class="ui-datepicker-title"><span>gener</span> <span>2033</span></div><table><tr>${green(4, "", day)}${green(5, "ui-datepicker-current-day")}</tr></table></div>`;
const LAST = "<button T>Sol·licitar</button>";
const visitPage = ({ calendar = month(), hour = "11:10", items = `<a href="#">11:00</a><a href="#">11:10</a>`, last = LAST, more = "" } = {}) => `<main><span>${DENTIST}</span>${more}${calendar}<button>${hour}</button><div hidden>${items}</div>${last}<div><p>Nom</p><p>Zorbina Quillfeather</p><p>CIP</p><p>x</p><p>Centre</p><p>CAP Nyxos</p></div></main>`;
const person = ZORBINA;
const want = JSON.stringify([DENTIST, "2033-01-05", "11:10", ["11:00", "11:10"], "CAP Nyxos"]);
const OLDER_PRESSES: [OlderQuery, string][] = [
  [{ op: "older.visits", person }, start(`<a href="#">${DENTIST}</a>`, "<button T>Veure les teves cites</button>")],
  [{ op: "older.reason", person, want: DENTIST }, start()],
  [{ op: "older.reason", person, want: DENTIST }, start(`<p>${DENTIST}</p><a href="#" T><img alt=""></a>`)],
  [{ op: "older.reason", person, want: DENTIST }, start(`<p T>${DENTIST}</p>`)],
  [{ op: "older.month", person, want: "gener 2033" }, visitPage({ calendar: month(" T"), last: "" })],
  [{ op: "older.day", person, want: "2033-01-04" }, visitPage({ calendar: month("", " T"), last: "" })],
  [{ op: "older.hour", person, want: "2033-01-05 11:00" }, visitPage({ items: `<a href="#" T>11:00</a><a href="#">11:10</a>`, last: "" })],
];

describe("what may never be pressed", () => {
  let w: World;
  let chrome: Chrome;
  let session: string;
  const page = async (expression: string, contextId?: number) => {
    const answer = await chrome.send("Runtime.evaluate", { expression, contextId, returnByValue: true }, session);
    assert.equal(answer.exceptionDetails, undefined, JSON.stringify(answer.exceptionDetails));
    return answer.result.value;
  };
  /** Draws a page, changes it, and runs one query on it as the tool does. */
  const run = async (query: Query | OlderQuery, path: string, html: string, change = "") => {
    // Chrome drops address changes when there are too many of them, without a word.
    assert.ok(await page(`if(location.pathname!==${JSON.stringify(`/v2${path}`)})history.replaceState(null,"",${JSON.stringify(`/v2${path}`)});location.pathname===${JSON.stringify(`/v2${path}`)}`));
    await page(`{document.body.innerHTML=${JSON.stringify(html.replace(/ T(?=[ >])/, ' data-t=""'))};globalThis.clicks=0;{const t=document.querySelector("[data-t]");${change}}}`);
    const { frameTree } = await chrome.send("Page.getFrameTree", {}, session);
    const { executionContextId } = await chrome.send("Page.createIsolatedWorld", { frameId: frameTree.frame.id }, session);
    const [code, ...given] = "person" in query ? [older, query, w.portal.origin, "/Access/"] : [agent, query, LABELS, w.portal.origin, LOGIN_PATHS.source];
    return page(`(${code.toString()})(${given.map((g) => JSON.stringify(g)).join()})`, executionContextId);
  };
  /** Counts every click too, whatever was hit. */
  const press = async (...on: Parameters<typeof run>) => ({ pressed: (await run(...on)).pressed, clicks: await page("clicks") });

  before(async () => {
    w = await World.create();
    mkdirSync(`${w.base}/session`, { recursive: true });
    chrome = await Chrome.launch({ ...w.options, startUrl: `${w.portal.origin}/group/cps/x` }, `${w.base}/session`);
    let tab: { targetId: string } | undefined;
    for (; !tab; await sleep(100)) tab = (await chrome.send("Target.getTargets")).targetInfos.find((t: { type: string; url: string }) => t.type === "page" && t.url.includes("/group/cps/"));
    session = (await chrome.send("Target.attachToTarget", { targetId: tab.targetId, flatten: true })).sessionId;
    await until(() => w.portal.hits.some((h) => h.includes("/group/cps/")));
    await sleep(500);
    await page(`addEventListener("click",(e)=>{clicks++;if(!globalThis.byHand){e.preventDefault();e.stopImmediatePropagation()}},true)`);
  });
  after(async () => { await chrome?.close(); await w.close(); });

  test("every press of the tool is refused when the control sends, or has one that sends in it or around it", async () => {
    const presses = new Set(PRESSES.map(([q]) => q.op));
    const reads = ["person.read", "back", "list", "detail", "still", "inspect", "booking"];
    const sends = ["send", "drop"]; // They have tests of their own, below.
    // A new query that presses something must be added above.
    const all = [...agent.toString().matchAll(/case "([a-z.]+)":/g)].map((m) => m[1]!);
    assert.deepEqual(all.filter((op) => !reads.includes(op) && !sends.includes(op) && !(presses as Set<string>).has(op)), []);
    for (const [query, path, html] of PRESSES) {
      const name = JSON.stringify([query, path]);
      assert.deepEqual(await press(query, path, html), { pressed: true, clicks: 1 }, name);
      for (const [trap, change] of Object.entries(TRAPS)) assert.deepEqual(await press(query, path, html, change), { pressed: false, clicks: 0 }, `${trap}: ${name}`);
    }
  });

  test("every name is known, in both languages and however it is written", async () => {
    const button = `<button T aria-label="Canviar la data i l'hora">x</button>`;
    const names = ["Enviar sol·licitud", "Enviar solicitud", "ENVIAR SOL·LICITUD", "Enviar sol\u2027licitud", "Enviar so\u0140licitud", " Enviar\nsol·licitud… ", "Botó, Enviar sol·licitud", "Botón, Enviar solicitud", "Sol·licitar cita", "Solicitar cita",
      "Sol·licitar cita o gestió", "Solicitar cita o gestión", "Enllaç a Assistent digital", "Asistente digital", "Anul·lar la cita", "Anular la cita", "Confirmar l’anul·lació", "Confirmar la anulación",
      "Marcar totes com a llegides (2 pendents de llegir)", "Marcar todas como leídas", "Adjuntar arxius", "Notificació: x. y. Llegida", "Notificación: x. y. No leída. Fecha: 01/01/2031"];
    for (const name of names) {
      const set = `t.innerHTML = "<span></span>"; t.firstChild.setAttribute("aria-label", ${JSON.stringify(name)})`;
      assert.deepEqual(await press({ op: "change" }, BOOKING.proposal, main(button), set), { pressed: false, clicks: 0 }, name);
      if (name.startsWith("Notificaci")) continue;
      assert.deepEqual(await press({ op: "change" }, BOOKING.proposal, main(button), `t.textContent = ${JSON.stringify(name)}`), { pressed: false, clicks: 0 }, name);
    }
  });

  test("inside the booking pages nothing else can be pressed, whatever query finds it", async () => {
    const html = PRESSES.find(([q]) => q.op === "person.open")![2];
    for (const path of [...Object.values(BOOKING), `${BOOKING.list}/assistent-digital`, `${BOOKING.list}/refinament`, "/gestions-tramits/baixa-medica"]) {
      assert.deepEqual(await press({ op: "person.open" }, path, html + main("")), { pressed: true, clicks: 1 }, path); // The header is not part of them.
      assert.deepEqual(await press({ op: "person.open" }, path, main(html)), { pressed: false, clicks: 0 }, path);
      assert.deepEqual(await press({ op: "expand" }, path, main(`<button T aria-expanded="false">Què és</button>`)), { pressed: false, clicks: 0 }, path);
    }
    for (const role of ["dialog", "alertdialog"]) assert.deepEqual(await press({ op: "change" }, BOOKING.proposal, `${main(`<button T>Canviar la data i l'hora</button>`)}<div role="${role}"><p>Truca al 112</p></div>`), { pressed: false, clicks: 0 }, role);
    // A question that the tool does not know, a day that is closed, a control of another page.
    assert.deepEqual(await press({ op: "leave" }, BOOKING.proposal, `<div role="dialog"><h2>Cita fora del període recomanat</h2><button T>Sortir</button></div>`), { pressed: false, clicks: 0 });
    assert.deepEqual(await press({ op: "day", day: "2033-01-05" }, BOOKING.calendar, main(table()), `t.setAttribute("aria-disabled", "true")`), { pressed: false, clicks: 0 });
    // "Seleccionar" only for exactly the day and the hour asked for.
    const [query, path, page] = PRESSES.find(([q]) => q.op === "choose")!;
    for (const wrong of [{ day: "2033-01-06" }, { time: "11:10" }, { time: "" }]) assert.deepEqual(await press({ ...query, ...wrong } as Query, path, page), { pressed: false, clicks: 0 });
    for (const change of [`t.disabled = true`, `document.querySelector("[aria-selected=true]").setAttribute("aria-selected", "false")`]) assert.deepEqual(await press(query, path, page, change), { pressed: false, clicks: 0 });
    assert.deepEqual(await press({ op: "change" }, BOOKING.list, main(`<button T>Canviar la data i l'hora</button>`)), { pressed: false, clicks: 0 });
  });

  test("the last button of a booking is pressed only by the query that sends, and only under exactly the slot it names", async () => {
    const none = { pressed: false, clicks: 0 };
    const mark = (text: string) => `document.documentElement.dataset.sanite = "${text}";`;
    const watched = mark("not pressed");
    assert.deepEqual(await press({ op: "send", shown }, BOOKING.proposal, slot(), watched), { pressed: true, clicks: 1 });
    assert.deepEqual(await press({ op: "send", shown }, BOOKING.proposal, slot(SEND.replace("sol·licitud", "solicitud")), watched), { pressed: true, clicks: 1 });
    // Pressed before, whoever did it. LMS may show the slot as if nothing had happened, or something else already.
    for (const [path, change] of [[BOOKING.proposal, "pressed"], [BOOKING.proposal, "gone on"], [BOOKING.confirmed, "pressed"]] as const) assert.deepEqual(await press({ op: "send", shown }, path, slot(), mark(change)), { pressed: true, clicks: 0 }, change);
    // Nobody watched this document.
    assert.deepEqual(await press({ op: "send", shown }, BOOKING.proposal, slot(), "delete document.documentElement.dataset.sanite"), none);
    for (const [query] of PRESSES) assert.equal((await press(query, BOOKING.proposal, slot())).clicks, 0, JSON.stringify(query));
    for (const other of ["", "[]", shown.replace("11:10h", "11:00h"), shown.replace("5 de gener", "6 de gener"), shown.replace("Febre", "Tos")]) assert.deepEqual(await press({ op: "send", shown: other }, BOOKING.proposal, slot(), watched), none, other);
    for (const path of [BOOKING.list, BOOKING.calendar, BOOKING.refused, BOOKING.confirmed, `${BOOKING.list}/cita-presencial`, "/cites-agenda/agenda"]) assert.deepEqual(await press({ op: "send", shown }, path, slot(), watched), none, path);
    const box = (html: string) => `const b = document.createElement("div"); b.innerHTML = ${JSON.stringify(html)}; t.before(b)`;
    // Without exactly that, "nobody has pressed it" is not certain either. No press here, whatever it answers.
    const drop = async (change: string, path = BOOKING.proposal, other = shown) => { const { dropped } = await run({ op: "drop", shown: other }, path, slot(), change); assert.equal(await page("clicks"), 0); return Boolean(dropped); };
    assert.equal(await drop(watched), true);
    for (const change of ["pressed", "gone on", "dropped"]) assert.equal(await drop(mark(change)), false, change);
    assert.equal(await drop("delete document.documentElement.dataset.sanite"), false);
    assert.equal(await drop(watched, BOOKING.calendar), false);
    assert.equal(await drop(watched, BOOKING.proposal, shown.replace("11:10h", "11:00h")), false);
    for (const change of [
      `t.disabled = true`, `t.id = "x"`, `t.textContent = "Sol·licitar cita"`, `t.hidden = true`, `t.before(t.cloneNode(true))`, `document.querySelector("h2").textContent = "Destinatari de la sol·licitud"`,
      `document.querySelector("#proposal-time-value").textContent = "11:00h"`, `document.querySelector("#proposal-date-value").textContent = "Dijous 6 de gener, 2033"`,
      box(`<div role="progressbar">x</div>`), box(`<div role="alert"><p>Truca al 112.</p></div>`), box(`<div role="alert"><p>S'ha produït un error en processar la teva sol·licitud.</p></div>`),
      box(`<fieldset><input type="radio"></fieldset>`), box(`<h2>Motiu (Obligatori)</h2>`), box(`<iframe src="about:blank"></iframe>`),
      `const d = document.createElement("div"); d.setAttribute("role", "dialog"); d.textContent = "Truca al 112"; document.body.append(d)`,
    ]) {
      assert.deepEqual(await press({ op: "send", shown }, BOOKING.proposal, slot(), watched + change), none, change);
      assert.equal(await drop(watched + change), false, change);
    }
  });

  test("the page remembers a press of the last button until LMS has gone on or says that it failed", async () => {
    const empty = (message = "") => main(`${message}<h1>Febre</h1><button T id="submit-button">Enviar sol·licitud</button><button>Sortir</button>`);
    const error = "<p>S'ha produït un error en processar la teva sol·licitud.</p>";
    const failed = empty(`<div role="alert">${error}</div>`);
    const state = async (html: string, change = "") => { const { pressed, busy } = await run({ op: "booking" }, BOOKING.proposal, html, change); return [pressed, busy]; };
    const [reason, list, reasons] = PRESSES.find(([q]) => q.op === "reason")!;
    await run(reason, list, reasons);
    await page("globalThis.byHand = true");
    assert.deepEqual(await state(empty()), [false, false]);
    assert.deepEqual(await state(empty(), "t.click()"), [true, true]);
    assert.deepEqual(await state(empty()), [true, true]); // LMS has drawn the same page anew.
    assert.deepEqual(await press({ op: "leave" }, BOOKING.proposal, empty()), { pressed: false, clicks: 0 });
    assert.deepEqual(await state(failed), [true, false]);
    assert.deepEqual(await state(failed, "t.click()"), [true, true]); // A second try, with the error of the first one still there.
    assert.deepEqual(await state(empty(`<div role="alert"></div>`), `t.click(); document.querySelector("[role=alert]").innerHTML = ${JSON.stringify(error)}`), [true, false]); // The place for messages was there before.
    // LMS goes on, and the person opens another slot by hand. The tool sees nothing of that page in between.
    await page(`history.pushState(null, "", ${JSON.stringify(`/v2${BOOKING.confirmed}`)})`);
    assert.deepEqual(await state(empty()), [true, false]);
    // The person said no. From then on the button does nothing, whoever presses it, until the tool chooses a reason again.
    await page("globalThis.byHand = false");
    await run(reason, list, reasons);
    await page("globalThis.byHand = true");
    const reached = async (change = "") => { await page("globalThis.reached = 0"); await run({ op: "booking" }, BOOKING.proposal, slot(), `t.addEventListener("click", () => reached++); ${change}`); return page("t = document.querySelector('[data-t]'), t.click(), reached"); };
    assert.equal((await run({ op: "drop", shown }, BOOKING.proposal, slot())).dropped, true);
    assert.equal(await reached(), 0);
    assert.deepEqual(await state(slot()), [false, false]);
    assert.equal(await reached(`document.documentElement.dataset.sanite = "not pressed"`), 1);
  });

  test("on the older booking site an hour that the tool cannot read is never taken for none", async () => {
    // The telephone and the opening hours of the centre stand elsewhere on that page.
    const read = async (items: string, onScreen = "") => { const { hours, strange } = await run({ op: "older", person }, "/x", visitPage({ hour: "Selecció hora", items, last: `<div>${onScreen}<p>Pas 1/3</p>${LAST}</div><p>De 8:00 a 20:00 h, 93 000 00 00</p>` })); return [hours, strange]; };
    assert.deepEqual(await read(`<a href="#">9:30</a><a href="#">10.10 h.</a>`), [["09:30", "10:10"], false]);
    assert.deepEqual(await read(`<a href="#" class="disabled">09:30</a><a href="#">10:10</a>`), [["10:10"], false]);
    assert.deepEqual(await read(`<div style="visibility:hidden;pointer-events:none"><a href="#">09:30</a></div>`), [["09:30"], false]); // A closed menu.
    assert.deepEqual(await read("", "<select><option>x</option><option disabled>09:30</option><option>10:10</option></select>"), [["10:10"], false]);
    assert.deepEqual(await read("<p>Pas 3: Selecciona l'hora.</p>"), [[], false]);
    for (const items of [`<a href="#">09:30 - 09:59</a>`, `<a href="#"><b>09</b>:<b>30</b></a>`, `<a href="#">9 h</a>`, `<a href="#">0930</a>`, `<input type="button" value="09.30 hores">`, `<a href="#" class="disabled">09:30</a>`, `<li class="disabled"><a href="#">09:30</a></li>`, `<li aria-disabled="true"><a href="#">09:30</a></li>`, "<button disabled><b>09:30</b></button>", "<fieldset disabled><button>09:30</button></fieldset>"])
      assert.deepEqual(await read(items), [[], true], items);
    for (const items of ["9 h, 10 h", "<select disabled><option>x</option><option>09:30</option></select>", "<select><option>x</option><optgroup disabled><option>09:30</option></optgroup></select>"])
      assert.deepEqual(await read("", items), [[], true], items);
  });

  test("on the older booking site the reasons and the way to the visits are also known in other words, and nothing else is", async () => {
    const link = async (...words: string[]) => (await press({ op: "older.visits", person }, "/x", start(`<a href="#">${DENTIST}</a>`, words.map((w) => `<button>${w}</button>`).join("")))).clicks === 1;
    for (const words of ["Veure les teves cites", "Verure las teves cites", "Ver todas tus citas", "Les teves cites", "Tus citas", "Cites programades", "Cites", "Gestiona les teves cites", "Gestió de cites", "Llistat de cites", "Mis próximas citas", "Consultar cites", "Consulta o anul·la les teves cites", "Consulta o anula tus citas"]) assert.equal(await link(words), true, words);
    // Behind some of these a page could pass for a list without visits.
    for (const words of ["Demana cites", "Pedir citas", "Reservar cites", "Reprogramar cites", "Sol·licitud de cites", "Noves cites", "Cites, consultes i gestions", "Citas y gestiones", "Motius de cites", "Cites anteriors", "Historial de citas", "Anul·la cites", "Anul·lar cites", "Anul·la les teves cites", "Consulta o anul·la la teva cita del dia 5", "Consulta, canvia o anul·la les teves cites", "Cancelar citas", "Canvia les teves cites", "Modificar citas", "Torna a les cites", "Ajuda amb les cites", "Informació sobre cites", "Recordatoris de cites", "Cites amb especialistes", "Veure com demanar cites", "Cita prèvia", "Vacunació"]) assert.equal(await link(words), false, words);
    // The same words in the forms that a page can give them. Whatever else speaks of cancelling beside them stops the press.
    const [see, both] = ["Consulta o anul·la les teves cites", `<a href="#">${DENTIST}</a>`];
    const pressed = async (html: string) => (await press({ op: "older.visits", person }, "/x", start(both, html))).pressed;
    for (const html of [`<a href="#"><span>${see}</span><span>›</span></a>`, `<a href="#">Consulta o <b>anul·la</b> les teves cites</a>`, `<a href="#" id="anulacio" title="${see} (s'obre aquí)">${see}</a>`, `<div><p>${see}</p><a href="#" aria-label="${see}">›</a></div>`, `<div><p>${see}</p><a href="#" id="consultaAnulacio"><i></i></a></div>`]) assert.equal(await pressed(html), true, html);
    for (const html of [`<a href="#"><span>${see}</span><span>Anul·la</span></a>`, `<a href="#" title="Anul·la">${see}</a>`, `<a href="#">${see}<i aria-label="Cancel·la la cita"></i></a>`, `<p>Consulta o <a href="#">anul·la</a> les teves cites</p>`, `<p>Consulta o <button>anul·la</button> les teves cites</p>`, `<div><span>${see}</span><button id="anular-totes"><i></i></button></div>`]) assert.equal(await pressed(html), false, html);
    // Of several, only the one in the words of the manual.
    assert.deepEqual([await link("Les teves cites", "Cites programades"), await link("Les teves cites", "Veure les teves cites")], [false, true]);
    // Words that cannot be pressed are a title or a sentence.
    assert.deepEqual(await press({ op: "older.visits", person }, "/x", start(`<a href="#">${DENTIST}</a>`, "<p>Les teves cites</p>")), { pressed: false, clicks: 0 });
    const reasons = async (...titles: string[]) => (await run({ op: "older", person }, "/x", `<main>${titles.map((t) => `<div><a href="#">${t}</a></div>`).join("")}</main>`)).reasons;
    const known: [string, number][] = [["Visita presencial amb el/la metge/ssa de família", 0], ["Cita con medicina de familia", 0], ["Demanar visita amb infermeria", 1], ["Consulta presencial con el/la enfermero/a", 1], ["Cita amb pediatria", 2], ["Cita amb treball social", 3], ["Cita con el/la odontólogo/a", 4], ["Cita amb el dentista", 4], ["Cita amb infermeria per a la medicació", 1]];
    assert.deepEqual(await reasons(...known.map(([t]) => t)), known.map(([title, kind]) => ({ title, kind })));
    // Those that send a request at once, ask something first, or are only a sentence. With one reason alone and no way to the visits it can be any page.
    const other = ["Consulta no presencial amb el/la metge/ssa de família", "Cita telefònica amb infermeria", "Cita amb el metge per telèfon", "Visita amb el metge en línia", "Visita amb el metge per videotrucada", "Cita amb el metge per correu electrònic", "Cita amb el metge (eConsulta)", "Cita amb el metge per trucada", "Cita con el médico por llamada", "Cita amb el metge (virtual)", "Visita amb el metge a distància", "Cita amb infermeria per xat", "Cita con el médico para un informe", "Cita amb la llevadora", "Vacunació", "Canvi de metge", "Si no trobes el motiu, demana cita amb infermeria"];
    assert.deepEqual(await reasons(DENTIST, "Cita amb infermeria", ...other), [{ title: DENTIST, kind: 4 }, { title: "Cita amb infermeria", kind: 1 }]);
    assert.deepEqual(await reasons(DENTIST, ...other), []);
    // What else it offers, without the menus.
    assert.deepEqual((await run({ op: "older", person }, "/x", `<header><a href="#">Ajuda</a></header><main><div role="navigation"><a href="#">Inici</a></div>${["Cita amb infermeria", DENTIST, "Vacunació"].map((t) => `<a href="#">${t}</a>`).join("")}</main>`)).others, ["Vacunació"]);
  });

  test("on the older booking site a page is the list of the visits only if the tool can read it as one", async () => {
    const on = async (html: string) => (await run({ op: "older", person }, "/x", html)).onVisits;
    const list = (...more: string[]) => `<header><a href="#">Cites</a></header><main><p>Les teves cites</p>${more.join("")}</main>`;
    const visit = (when: string) => `<div><p>${DENTIST}</p><p>${when}</p></div>`;
    const offers = ["Cita amb infermeria", DENTIST].map((t) => `<a href="#">${t}</a>`);
    const notice = "<p>Campanya de vacunació: a partir del 13 d'octubre pots demanar cita al teu centre, de 8:00 a 20:00 h.</p>";
    const [when, day] = ["Dimecres, 5 de gener de 2033 a les 11:10 h", "Dimarts, 4 de gener de 2033"];
    // One day or hour alone is no visit, and the two hours of a centre are none.
    const alone = ["De dilluns a divendres, de 8:00 a 20:00 h", "Plaça 11 de Setembre", "Vacunació de la grip a partir del 14 d'octubre", "Darrera actualització 12/11/2032", "Darrera actualització 5.11.2032", "Truca al 00 000 03 33 des de les 8 h", "Truca al 00 000 03 03 des de les 8 h", "Et donarem resposta en 24-48 h, fins al 24 de desembre"];
    for (const html of [list(), list(visit(when)), list(...offers), list(notice), list(...offers, "<p>Horari: 8:00 - 20:00 h</p>"), list(...offers, "<p>Pots anul·lar una cita fins a 2 hores abans.</p>"), list("<p>C/ Mar 12</p><p>Horari</p><p>8:00-20:00 h</p>"), list(visit(when), visit(day), "<p>Av. 11 de Setembre, 3</p><p>de 8:00 a 20:00 h</p>"), list(visit(when), visit(day), "<p>Truca al 061 des de les 8 h</p>"), ...alone.map((words) => list(`<p>${words}</p>`)), `<main><a href="#">Veure les teves cites</a><a href="#"><p>${DENTIST}</p><p>${when}</p></a></main>`]) assert.equal(await on(html), true, html);
    // Still empty, the first page, something else, and days in a form that the tool does not know: that is no list without visits.
    const days = ["Dimecres, 5 de gener de 2033, 11:10 h", "05/01/2033", "5-1-33", "2033-01-05", "dc. 5 gen.", "5 d'abril", "Dc 05/01", "Gener 5, 2033", "Dimecres 5<br>de gener", "<div>5</div><div>GEN</div>", "<div>GEN</div><div>5</div>", "5/1, 11:10", "5/1 a les 11 h", "11h10"];
    const oneLine = ["05/01/2033 11:10", "5-1-33 11:10", "5 gen. 2033 11:10"].map((when) => list(`<p>Visita presencial amb el/la metge/ssa de família - ${when} - CAP Nyxos, planta 2</p>`));
    const table = ["<td>05/01/2033</td>", "<td>5</td><td>gener</td>", "<td>5/1</td><td>9.30h</td>"].map((cells) => list(`<table><tr><td>${DENTIST}</td><td>Cita presencial amb el professional que tens assignat</td>${cells}</tr></table>`));
    // Such a visit beside others that it can read, and one in a whole sentence.
    const beside = [visit(`Dimecres, 5 de gener de 2033</p><p>11:10 h`), `<table><tr><td>${DENTIST}</td><td>${day}</td><td>11:10 h</td></tr></table>`, visit(day) + visit("Dimecres, 5 de gener de 2033, 11:10 h"), visit(when) + visit("07/01/2033 12:00"), visit(when) + visit("<div>7</div><div>GEN</div>12:00"), visit(when) + `<div><p>Vacunació</p><p>7/1 a les 12 h</p></div>`, visit(when) + `<div><p>Vacunació</p><p><span>7</span><span>GEN</span> 12 h</p></div>`, visit(when) + `<div><p>Cita amb infermeria</p><p>Dimecres 5 a les 12:00</p></div>`].map((html) => list(html));
    const sentences = ["Tens una cita presencial programada amb el servei d'infermeria per al dimecres 5 de gener de 2033 a les 11:10 h.", "Tens una cita presencial programada amb el servei d'infermeria per al dimecres 5 de gener a les 11:10 h.", "Cita amb la llevadora - 05.01.2033 11:10 - CAP Nyxos, planta 2, porta 3, al costat de l'ascensor", "Cita amb la llevadora - 05/01/2033 11:10 - CAP Nyxos - Centre obert de 8:00 a 20:00 h"].map((words) => list(`<p>${words}</p>`));
    for (const html of [...beside, ...sentences, `<header><a href="#">Cites</a></header><main></main>`, `<main></main><p>Les teves cites</p>`, start(), "<main><p>x</p></main>", ...days.map((when) => list(visit(when))), list(notice, visit("05/01/2033")), ...oneLine, ...table, list("<p>Cita amb la llevadora</p><p>GEN</p><p>5</p><p>11h10</p>")]) assert.equal(await on(html), false, html);
  });

  test("on the older booking site a visit on the first page is no reason to choose, and its day and hour can stand apart", async () => {
    const read = async (html: string) => { const { reasons, visits } = await run({ op: "older", person }, "/x", html); return [reasons.map((r: { title: string }) => r.title), visits.map((v: { when: string }) => v.when)]; };
    const [when, nurse] = ["Dimecres, 5 de gener de 2033 a les 11:10 h", "Visita presencial amb infermeria"];
    const visit = (title: string, day = `<b>${when}</b>`) => `<div><p>${title}</p><p>${day}</p></div>`;
    const reasons = ["Cita amb infermeria", DENTIST].map((t) => `<a href="#">${t}</a>`).join("");
    for (const title of [nurse, DENTIST]) for (const html of [`<main>${visit(title)}${reasons}</main>`, `<main><div>${visit(title)}${reasons}</div></main>`, `<main><p>${title}</p><p>${when}</p>${reasons}</main>`]) assert.deepEqual(await read(html), [["Cita amb infermeria", DENTIST], [when]], html);
    assert.deepEqual(await read(`<main>${visit("Vacunació")}<button>Veure les teves cites</button><a href="#">${DENTIST}</a></main>`), [[DENTIST], [when]]);
    assert.deepEqual(await press({ op: "older.reason", person, want: DENTIST }, "/x", `<main>${visit(DENTIST)}${reasons}</main>`, `document.querySelector("p").title = "Sol·licitar"`), { pressed: true, clicks: 1 }); // The link, not the words of the visit.
    // Such a visit can be a link too, and the reasons rows with a link beside the words.
    const rows = ["Cita amb infermeria", DENTIST].map((t) => `<div><div>${t}</div><div><a href="#"><img alt=""></a></div></div>`).join("");
    const linked = `<main><button>Veure les teves cites</button><a href="#"><p>${nurse}</p><p>${when}</p></a>${rows}</main>`;
    for (const more of ["", "<p>Visita amb infermera Nyxos</p>"]) assert.deepEqual(await read(linked.replace(`<p>${when}`, `${more}<p>${when}`)), [["Cita amb infermeria", DENTIST], [when]], more);
    assert.deepEqual(await press({ op: "older.reason", person, want: nurse }, "/x", linked), { pressed: false, clicks: 0 });
    // The list itself. A sentence about cancelled visits is not about this one.
    assert.deepEqual(await read(`<main><div><p>${nurse}</p><p>${when}</p><p>Si una cita ha estat anul·lada pel centre, t'avisarem.</p></div></main>`), [[], [when]]);
    assert.deepEqual(await read(`<main>${visit(nurse)}${visit(DENTIST, "<b>Dijous, 6 de gener de 2033</b> <span>a les</span> <b>9:30 h</b>")}${visit(DENTIST, "Divendres, 7 de gener de 2033")}</main>`), [[], [when, "Dijous, 6 de gener de 2033 a les 9:30 h"]]);
  });

  test("what the tool tells of an unknown page of that site has no word of its own, and nothing about a visit", async () => {
    const words = async (html: string) => {
      const { words: rows, ...answer } = await run({ op: "older.words", person: "", want: OLDER_WORDS.join(" ") }, "/x", html);
      assert.equal(await page("clicks"), 0);
      assert.deepEqual(Object.keys(answer).sort(), ["held", "hidden", "more"]);
      return [answer.held, answer.more, answer.hidden, ...rows.map((row: number[]) => row.map((at) => { assert.ok(OLDER_WORDS[at]); return OLDER_WORDS[at]; }).join(" "))];
    };
    const about = `<h1>Benvingut/da, ${ZORBINA} de la Vall</h1><p>CAP Nyxos</p><p>Tens diabetis</p>`;
    // A line with any other word is only counted: "cita amb la ..." would tell of the midwife.
    assert.deepEqual(await words(`<main>${about}<p>Gestiona les teves cites</p><a href="#">Cita amb la llevadora</a><a href="#">${DENTIST}</a><p>No tens cites</p><p>Consulta no presencial</p></main>`), [false, 6, false, "gestiona les teves cites", "consulta no presencial"]);
    // Nor does a day in the sentence of a notice hold them back, nor the hours of a centre. A sentence about a visit does.
    assert.deepEqual(await words(`<main><p>Campanya de vacunació 2026-2027: a partir del 13 d'octubre pots demanar cita al teu centre, de 8:00 a 20:00 h.</p><p>Horari: 8:00 - 20:00 h</p><p>Recorda que per a les analítiques has d'arribar al centre en dejú abans de les 9:00 h.</p><p>Motius</p></main>`), [false, 1, false, "motius"]);
    assert.deepEqual(await words(`<main><p>Tens una cita presencial programada amb el servei d'<b>infermeria</b> per al <b>dimecres 5 de gener</b> a les <b>11:10 h</b> al teu centre.</p><p>Motius</p></main>`), [true, 0, false]);
    // The first page has numbers that are no day and no hour. A reason can be there, but closed.
    assert.deepEqual(await words(`<main><p>Cites i consultes</p><div hidden><a href="#">${DENTIST}</a></div><p>Et donarem resposta en 24-48 h.</p><p>En cas d'emergència, truca al 061 o al 112.</p><p>Pas 1/3</p></main>`), [false, 3, true, "cites i consultes"]);
    // Or it is where the tool does not look.
    assert.deepEqual(await words(`<main><p>Motius</p></main><a href="#">${DENTIST}</a>`), [false, 0, true, "motius"]);
    for (const visit of ["Dimarts, 4 de gener de 2033", "<b>5</b><br><b>GEN</b>", "3 gen. 2033", "04/01/2033", "4-1-33", "24/12", "09:30", "9.30 h", "10 h", "Ja tens una cita programada", month()]) assert.deepEqual(await words(`<main>${about}<p>Consulta amb infermeria</p><p>${visit}</p><button>Continuar</button></main>`), [true, 0, false], visit);
    for (const [html, is] of [[`<iframe height="200"></iframe>`, true], [`<iframe height="1"></iframe>`, false], [`<iframe height="200" hidden></iframe>`, false]] as const) assert.equal((await run({ op: "older", person }, "/x", `<main><p>x</p>${html}</main>`)).frame, is, html);
    for (const word of OLDER_WORDS) assert.match(word, /^[\p{Ll}·]+$/u);
    assert.deepEqual("cap sense sin tens tienes hi hay teva tu mi propera próxima programada pendent pendiente confirmada anul·lar anular cancelar pediatra llevadora comadrona embaràs embarazo sexual reproductiva baixa baja nova nueva".split(" ").filter((w) => OLDER_WORDS.includes(w)), []);
  });

  test("on the older booking site only one query presses the last button, and only under exactly the slot it names", async () => {
    const none = { pressed: false, clicks: 0 };
    const on = async (query: OlderQuery, html: string, change = "") => { const { pressed, clicks } = await press(query, "/x", html, `delete document.documentElement.dataset.sanite;${change}`); return { pressed, clicks }; };
    const all = [...older.toString().matchAll(/case "([a-z.]+)":/g)].map((m) => m[1]!);
    assert.deepEqual(all.filter((op) => !["older", "older.words", "older.write", "older.send", "older.drop", "older.cancel", "older.cancel.yes"].includes(op) && !OLDER_PRESSES.some(([q]) => q.op === op)), []);
    const around = (tag: string, name: string) => `const b = document.createElement("${tag}"); t.replaceWith(b); b.append(t, " ${name}")`;
    for (const [query, html] of OLDER_PRESSES) {
      const name = JSON.stringify([query, html]);
      assert.deepEqual(await on(query, html), { pressed: true, clicks: 1 }, name);
      for (const change of [
        ...["Sol·licitar", "Solicitar", "Anul·lar cita", "Anular cita", "Anul·la la cita", "Anula", "Descarregar comprovant", "Desconnectar", "Confirmar"].map((n) => `const b = document.createElement("i"); b.setAttribute("aria-label", "${n}"); t.append(b)`),
        `t.title = "Sol·licitar"`, ...["submit", "btnAnular", "cancelar", "Logoff-desconnectar"].map((id) => `t.id = "${id}"`), `document.querySelector("main").insertAdjacentHTML("beforeend", "<div class='loader-container'>x</div>")`,
        ...["popup", "popup-confirm-xsm", "modal"].map((c) => `document.body.insertAdjacentHTML("beforeend", "<div class='${c}'>Segur?</div>")`), `document.body.insertAdjacentHTML("beforeend", "<div role='dialog'>x</div>")`,
        ...(/^older\.(hour|reason)$/.test(query.op) && !html.includes("<img") ? [around("button", "Sol·licitar"), around("label", "Anul·lar cita")] : []),
      ]) assert.deepEqual(await on(query, html, change), none, `${change}: ${name}`);
      // The visits, what comes after sending, and the page of another kind of reason, which sends at once.
      for (const other of [
        `<main><p>Les teves cites</p><p>${DENTIST}</p><p>Dimecres, 5 de gener de 2033 a les 11:10 h</p><a T>Descarregar comprovant</a><button>Anul·lar cita</button></main>`,
        `<main><p>La teva cita s'ha programat correctament.</p><a T>Descarregar comprovant</a><button>Anul·lar cita</button></main>`,
        `<main><p>Consulta no presencial amb el/la infermer/a</p><textarea></textarea>${LAST}</main>`,
      ]) assert.deepEqual(await on(query, other), none, `${other}: ${name}`);
    }
    // Another month, day, hour or reason than the one asked for. A red day.
    for (const [query, html, change] of [
      [{ op: "older.month", person, want: "febrer 2033" }, OLDER_PRESSES[4]![1], ""], [{ op: "older.day", person, want: "2033-01-06" }, OLDER_PRESSES[5]![1], ""], [{ op: "older.hour", person, want: "2033-01-04 11:00" }, OLDER_PRESSES[6]![1], ""], [{ op: "older.hour", person, want: "2033-01-05 11:20" }, OLDER_PRESSES[6]![1], ""],
      [{ op: "older.reason", person, want: "Vacunació" }, start(), `t.textContent = "Vacunació"`], [{ op: "older.day", person, want: "2033-01-04" }, OLDER_PRESSES[5]![1], `t.parentElement.className = "dateNotAvailable"`], [{ op: "older.month", person, want: "gener 2033" }, OLDER_PRESSES[4]![1], `t.classList.add("ui-state-disabled")`],
    ] as [OlderQuery, string, string][]) assert.deepEqual(await on(query, html, change), none, JSON.stringify(query));

    const watched = `document.documentElement.dataset.sanite = "not pressed";`;
    const send: OlderQuery = { op: "older.send", person, want };
    for (const last of [LAST, "<button T>Solicitar</button>", `<input T type="submit" value="Sol·licitar">`, `<a T role="button">Sol\u2027licitar</a>`]) assert.deepEqual(await on(send, visitPage({ last }), watched), { pressed: true, clicks: 1 }, last);
    assert.deepEqual(await on(send, visitPage({ more: "<textarea>x</textarea>" }), watched), none); // Not without the words that must be there.
    assert.deepEqual(await on(send, visitPage(), `document.documentElement.dataset.sanite = "pressed";`), { pressed: true, clicks: 0 }); // Never twice.
    const refused: [string, string][] = [
      ["nobody watched this page", visitPage()], ["no text yet", visitPage({ more: "<textarea></textarea>" })], ["off", visitPage({ last: "<button T disabled>Sol·licitar</button>" })], ["off by its class", visitPage({ last: `<a T class="disabled">Sol·licitar</a>` })], ["off by its style", visitPage({ last: `<a T style="pointer-events:none">Sol·licitar</a>` })],
      ["another hour", visitPage({ hour: "11:00" })], ["other hours to choose from", visitPage({ items: `<a href="#">11:10</a>` })], ["another day", visitPage({ calendar: month().replace("ui-datepicker-current-day", "") })], ["another reason", visitPage().replace(DENTIST, "Cita amb el/la treballador/a social")], ["another centre", visitPage().replace("CAP Nyxos", "CAP Altre")],
      ["another person", visitPage().replace("Zorbina Quillfeather", "Pipkin Quillfeather")], ["no name", visitPage().replace("<p>Nom</p>", "")], ["a brother or sister", visitPage().replace("Zorbina Quillfeather", "QUILLFEATHER UMBRANTE, X.")], ["an initial", visitPage().replace("Zorbina Quillfeather", "QUILLFEATHER UMBRANTE, Z.")], ["a first name only", visitPage().replace("Zorbina Quillfeather", "Zorbina")], ["surnames only", visitPage().replace("Zorbina Quillfeather", "QUILLFEATHER UMBRANTE")], ["two buttons", visitPage({ last: `${LAST}<button>Sol·licitar</button>` })],
      ["a field it does not know", visitPage({ more: `<input type="radio">` })], ["something to choose", visitPage({ more: "<select><option>x</option><option>y</option></select>" })], ["a question", visitPage({ more: `<div class="popup">Segur?</div>` })], ["still loading", visitPage({ more: `<div class="loader-container">x</div>` })],
    ];
    for (const [why, html] of refused) {
      const mark = why === "nobody watched this page" ? "" : watched;
      assert.deepEqual(await on(send, html, mark), none, why);
      // Then "nobody has pressed it" is not certain either, but where only the slot is another one, or the button is still off.
      const { dropped } = await run({ op: "older.drop", person }, "/x", html, `delete document.documentElement.dataset.sanite;${mark}`);
      assert.equal(Boolean(dropped), /^(no text yet|off|another (hour|day|reason|centre)|other hours)/.test(why), why);
      // For an AI it must also still be the slot that it prepared: the patient can have chosen another one.
      const exact = await run({ op: "older.drop", person, want }, "/x", html, `delete document.documentElement.dataset.sanite;${mark}`);
      assert.equal(Boolean(exact.dropped), /^(no text yet|off)/.test(why), why);
    }
    // The patient's words go into the one empty box of exactly such a page, whole and once. Nothing is pressed for that.
    const text = (await page("globalThis.heard = []; for (const name of ['input', 'keyup', 'change']) addEventListener(name, (e) => heard.push(e.type), true); '<b>Tos</b>'")) as string;
    const write = async (html: string, change = watched) => { await run({ op: "older.write", person, want: text }, "/x", html, `heard.length = 0; delete document.documentElement.dataset.sanite; ${change}`); const [value, clicks, heard] = await page("[document.querySelector('textarea,main input')?.value, clicks, heard.join(' ')]"); assert.equal(clicks, 0); return [value, heard]; };
    for (const box of ["<textarea></textarea>", "<input>", `<input type="text" value=" ">`, "<textarea maxlength=10></textarea>"]) assert.deepEqual(await write(visitPage({ more: box })), [text, "input keyup change"], box);
    const empty = visitPage({ more: "<textarea></textarea>" });
    for (const [html, change] of [
      [empty, `document.documentElement.dataset.sanite = "pressed";`], [visitPage({ more: "<textarea>x</textarea>" })], [visitPage({ more: "<textarea maxlength=9></textarea>" })], [visitPage({ more: "<textarea readonly></textarea>" })], [visitPage({ more: "<textarea disabled></textarea>" })], [visitPage({ more: "<textarea></textarea><textarea></textarea>" })], [visitPage({ more: `<textarea></textarea><input type="radio">` })], [visitPage()],
      [empty, ""], [empty, `document.documentElement.dataset.sanite = "dropped";`], [empty.replace("Zorbina Quillfeather", "Pipkin Quillfeather")], [empty.replace("<p>Nom</p>", "")], [visitPage({ more: `<textarea></textarea><div class="popup">Segur?</div>` })], [visitPage({ more: `<textarea></textarea><div class="loader-container">x</div>` })],
    ] as [string, string?][]) { const [value, heard] = await write(html, change); assert.deepEqual([value === text, heard], [false, ""], `${html} ${change}`); }
    // The site can cut what the tool wrote, and shorter words may come in its place. What somebody else wrote stays, also if they only made it shorter.
    const box = `${watched}const box = document.querySelector("textarea");`;
    assert.deepEqual(await write(empty, `${box}box.addEventListener("input", () => { box.value = box.value.slice(0, 5); });`), [text.slice(0, 5), "input keyup change"]);
    for (const [value, other] of [["Mal de cap", false], ["Mal de", true], ["Mal de cap, i febre", true]] as const) assert.deepEqual(await write(empty, `${box}box.value = "${value}"; box.dataset.sanite = "Mal de cap";`), other ? [value, ""] : [text, "input keyup change"], value);
    // An AI may leave the tool's words behind, but not the patient's.
    for (const [value, dropped] of [["Mal de cap", true], ["", true], ["Mal de", false]] as const) assert.equal((await run({ op: "older.drop", person, want }, "/x", empty, `delete document.documentElement.dataset.sanite; ${box}box.value = "${value}"; box.dataset.sanite = "Mal de cap";`)).dropped, dropped, value);
    // It is sent only if the box still holds exactly those words.
    for (const [value, pressed] of [[text, true], [`${text}.`, false], ["", false]] as const) assert.equal((await on({ ...send, words: text }, empty, `${watched}document.querySelector("textarea").value = ${JSON.stringify(value)}`)).pressed, pressed, value);
    // How a name can be written there, and names that are nearly the same.
    for (const [asked, right, wrong] of [
      ["Isabel Garcia i Puig", ["Isabel Garcia i Puig", "GARCIA PUIG, ISABEL", "Garcia y Puig Isabel", "GARCIA, ISABEL"], ["Garcia i Puig", "GARCIA PUIG", "Isabel", "Isabel Soler Puig", "Isabel Iborra Puig", "Ignasi Garcia Puig"]],
      ["Ignasi Garcia Puig", ["IGNASI GARCIA I PUIG"], ["Isabel Garcia i Puig", "Pere Garcia i Puig"]],
      ["Dolors Arago Puig", ["Dolors d'Aragó i Puig"], ["Joan d'Aragó Puig"]],
      ["Laia Fuente Roca", ["DE LA FUENTE ROCA, LAIA"], ["Marc de la Fuente Roca"]],
      ["M. Dolors Garcia Martinez", ["Maria Dolors Garcia Martinez", "Mª Dolors Garcia"], ["GARCIA MARTINEZ", "Joan Garcia Martinez", "Marta Dolors Garcia"]],
      ["Isabel Garcia", ["Isabel Garcia Puig"], ["Garcia Isabel Puig"]],
      ["Maria Garcia Puig", ["GARCIA PUIG, MARIA", "Mª Garcia Puig"], ["Josep Maria Garcia Puig", "Maria Josep Garcia Puig", "M. Garcia Puig"]],
      ["Maria Carmen Garcia Puig", ["M.ª Carmen Garcia Puig", "GARCIA PUIG, MªCARMEN", "M CARMEN GARCIA PUIG"], ["Maria Garcia Puig"]],
      ["Josep Maria Garcia Puig", ["Josep M. Garcia Puig", "GARCIA I PUIG JOSEP Mª"], ["Maria Josep Garcia Puig", "GARCIA PUIG MARIA JOSEP", "Josep Garcia Puig"]],
      ["Marcel·la Garcia Puig", ["MARCEL.LA GARCIA", "Marcella Garcia Puig"], ["Marcel Garcia Puig"]],
      ["Martin Martin Garcia", ["MARTIN GARCIA, MARTIN", "Martin Martin"], ["MARTIN GARCIA", "Pau Martin Garcia"]],
    ] as const) for (const name of [...right, ...wrong]) assert.deepEqual(await on({ ...send, person: asked }, visitPage().replace("Zorbina Quillfeather", name), watched), right.includes(name as never) ? { pressed: true, clicks: 1 } : none, `${name}: ${asked}`);
    // After a "no" that button does nothing, whoever presses it. "older.hour" is what starts to watch it.
    await page("globalThis.byHand = true");
    const [hour, html] = OLDER_PRESSES[6]!;
    const reached = () => page(`globalThis.reached = 0; { const last = [...document.querySelectorAll("button")].at(-1); last.addEventListener("click", () => reached++); last.click(); } reached + document.documentElement.dataset.sanite`);
    const whole = html.replace("</main>", "<button>Sol·licitar</button></main>");
    assert.equal((await run(hour, "/x", whole, "delete document.documentElement.dataset.sanite")).pressed, true);
    assert.equal(await reached(), "1pressed");
    await run(hour, "/x", whole, "delete document.documentElement.dataset.sanite");
    await run({ op: "older.drop", person }, "/x", visitPage());
    assert.equal(await reached(), "0dropped");
    await page("globalThis.byHand = false");
  });

  test("on the older booking site only two queries cancel, and only the visit they name", async () => {
    const none = { pressed: false, clicks: 0 };
    const once = { pressed: true, clicks: 1 };
    const on = async (query: OlderQuery, html: string, change = "") => { const { pressed, clicks } = await press(query, "/x", html, `delete document.documentElement.dataset.saniteCancels;${change}`); return { pressed, clicks }; };
    const card = (hour: string, button: string, more = "") => `<div><div><p>${DENTIST}</p><p>Dimecres, 5 de gener de 2033 a les ${hour} h</p>${more}<p>Centre: CAP Nyxos</p></div><div><a href="#">Descarregar comprovant</a>${button}</div></div>`;
    const cards = (button = "<button T>Anul·lar cita</button>", more = "", hour = "11:10") => `<main><h2>Les teves cites</h2>${card("09:00", "<button>Anul·lar cita</button>")}${card(hour, button, more)}</main>`;
    const lines = JSON.stringify([DENTIST, "Dimecres, 5 de gener de 2033 a les 11:10 h", "Centre: CAP Nyxos"]);
    const cancel: OlderQuery = { op: "older.cancel", person, want: lines };
    for (const button of ["<button T>Anul·lar cita</button>", "<button T>Anular cita</button>", "<a T href='#'>Anul\u2027lar la cita</a>", `<input T type="button" value="Anul·lar">`]) assert.deepEqual(await on(cancel, cards(button)), once, button);
    for (const [why, html, change] of [
      ["another hour", cards(undefined, "", "11:20")], ["another line", cards(undefined, "<p>Cita telefònica</p>")], ["the button of another one without a day", cards("").replace("</main>", "") + "<div><p>Cita amb infermeria</p><p>Data pendent</p><button T>Anul·lar cita</button></div></main>"], ["twice the same", cards(undefined, "", "11:10").replace("09:00", "11:10")], ["two buttons", cards("<button T>Anul·lar cita</button><button>Anul·lar cita</button>")], ["no button", cards("<button T>Canviar cita</button>")],
      ["a button for the proof", cards("<button T>Anul·la el comprovant</button>")], ["off", cards("<button T disabled>Anul·lar cita</button>")], ["a question", `${cards()}<div class="popup">Segur?</div>`], ["still loading", `${cards()}<div class="loader-container">x</div>`],
      ["asked before", cards(), `document.documentElement.dataset.saniteCancels = "asked";`], ["the page of a reason", visitPage({ last: "<button T>Anul·lar cita</button>" })], ["another person", cards().replace("</main>", "<p>Nom</p><p>Pipkin Quillfeather</p><p>CIP</p><p>x</p></main>")],
    ] as [string, string, string?][]) assert.deepEqual(await on(cancel, html, change), none, why);

    // A visit is only what looks as in the manual. Whatever else is around the day, the button could be that of another one.
    const read = async (html: string) => ((await run({ op: "older", person }, "/x", `<main><h2>Les teves cites</h2>${html}</main>`)) as { cards: { lines: string[]; cancel: boolean }[] }).cards;
    const [button, first, undated] = ["<button>Anul·lar cita</button>", `<p>${DENTIST}</p><p>Cita presencial</p><p>Dimecres, 5 de gener de 2033 a les 11:10 h</p><p>Servei: Zorbina Fizzwick</p><p>Centre: CAP Nyxos</p><p>Telf: 000</p>`, "<p>Analítica de sang</p><p>Data pendent</p>"];
    assert.deepEqual((await read(`<div>${first}${button}</div>`)).map((c) => [c.cancel, c.lines.length]), [[true, 5]]); // Without the line that has a name of the patient.
    for (const [why, html] of [
      ["boxes", `<div><div class="card">${first}</div><div class="card pending">${undated}${button}</div></div>`], ["no boxes", `<div>${first}${undated}${button}</div>`], ["the other one first", `<div>${undated}${button}${first}</div>`],
      ["with its centre", `<div>${first}${undated}<p>Centre: CAP Nyxos</p>${button}</div>`], ["rows", `<table><tr class="odd"><td>Dimecres, 5 de gener de 2033 a les 11:10 h</td><td>Vacunació</td></tr><tr class="even"><td>Data pendent</td><td>Analítica</td><td>${button}</td></tr></table>`],
      ["a note", `<div><p>Pots anul·lar-la fins a 24 hores abans.</p>${first}${button}</div>`], ["two buttons", `<div>${first}${button}${button}</div>`],
    ] as const) assert.deepEqual((await read(html)).map((c) => c.cancel), [false], why);
    // Which words say that a visit was cancelled.
    const there = async (note: string) => (await read(`<div>${first}<p>${note}</p></div>`)).length;
    for (const note of ["Cita anul·lada", "ANULADA", "Cita anulada por el centro", "La teva cita programada per al dimecres, 5 de gener de 2033 s'ha anul·lat.", "Aquesta cita ha estat anul·lada i no es pot recuperar."]) assert.equal(await there(note), 0, note);
    for (const note of ["Aquesta cita pot ser anul·lada fins a 24 hores abans.", "Rebràs un SMS quan la cita ha estat anul·lada pel centre.", "Una vez que la cita ha sido anulada, no podrás recuperarla.", "Consulta aquí si la teva cita ha estat anul·lada.", "La cita queda anul·lada si arribes més de 10 minuts tard.", "No s'ha anul·lat", "La teva cita no s'ha anul·lat.", "Esta cita solo puede ser anulada por teléfono."]) assert.equal(await there(note), 1, note);
    assert.equal((await read(`<table><tr><td>Dimecres, 5 de gener de 2033 a les 11:10 h</td><td>${DENTIST}</td><td>Anul·lada</td></tr></table>`)).length, 0);
    // Nothing of who the patient is, but always the day.
    for (const more of ["Hola Zorbina, tens 1 cita programada", "Sra. Quillfeather", "CIP: x"]) assert.ok((await read(`<table><tr><td>Dimecres, 5 de gener de 2033 a les 11:10 h</td><td>${more}</td></tr></table>`)).every((c) => c.lines.length === 1 && c.lines[0]!.includes("11:10")), more);

    const yes: OlderQuery = { op: "older.cancel.yes", person, want: lines };
    const asked = `document.documentElement.dataset.saniteCancels = "asked";`;
    const ask = (words = "Segur que vols anul·lar la cita?", buttons = `<button class="buttonConfirmCancel">Cancel·lar</button><button T class="buttonConfirmAccept">Acceptar</button>`) => `${cards("<button>Anul·lar cita</button>")}<div class="popup-confirm-xsm"><p>${words}</p>${buttons}</div>`;
    for (const html of [ask(), ask("¿Seguro que quieres anular la cita de las 11:10 h?", "<button>Volver</button><button T>Sí</button>"), ask(undefined, "<button>Tornar</button><button T>Anul·lar cita</button>"), ask("<b>Anul·lació de cita</b><br>Estàs segur que <i>vols</i> anul·lar la teva cita programada per al dimecres, 5 de gener de 2033 a les 11:10 h? Aquesta acció no es pot desfer.", "<button>No</button><a T href='#'>Aceptar</a>"),
      ask("Vols anul·lar la cita del dimecres 5 de gener de 2033?")]) assert.deepEqual(await on(yes, html, asked), once, html);
    for (const [why, html, change] of [
      ["not after the tool's own press", ask(), ""], ["a second time", ask(), `document.documentElement.dataset.saniteCancels = "yes";`], ["about something else", ask("Vols sortir?")], ["all of a series", ask("Vols anul·lar totes les cites de la sèrie?")], ["a link that says more", ask(undefined, "<a href='#'>S'anul·laran totes</a><button>Tornar</button><button T>Acceptar</button>")], ["a wait", ask("Segur que vols anul·lar la cita? No en podràs demanar cap altra fins d'aquí a 30 dies.")], ["not a question", ask("Anulación de cita")], ["another day", ask("Vols anul·lar la cita del dijous 6 de gener de 2033?")], ["not to cancel it", ask("Segur que no vols anul·lar la cita?")], ["a button for all", ask(undefined, "<button>Tornar</button><button T>Anul·lar totes les cites</button>")], ["another hour", ask("Segur que vols anul·lar la cita de les 09:00 h?")], ["a reason to choose", ask("Anul·lar <select><option>Motiu</option></select>")],
      ["a box to tick", ask(`Anul·lar <input type="checkbox">`)], ["two that say yes", ask(undefined, "<button T>Acceptar</button><button>Confirmar</button>")], ["none that says yes", ask(undefined, "<button T>Cancel·lar</button><button>Cancelar</button>")], ["one that says yes and no", ask(undefined, `<button T class="buttonConfirmCancel">Acceptar</button>`)],
      ["two questions", `${ask()}<div class="modal">x</div>`], ["still loading", `${ask()}<div class="loader-container">x</div>`], ["no question", cards("<button T>Anul·lar cita</button>")],
    ] as [string, string, string?][]) assert.deepEqual(await on(yes, html, change ?? asked), none, why);
  });
});
