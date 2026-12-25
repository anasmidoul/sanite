import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import { agent, type Query } from "../src/agent.ts";
import { Chrome } from "../src/chrome.ts";
import { LABELS } from "../src/labels.ts";
import { LOGIN_PATHS } from "../src/lms.ts";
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
  [{ op: "follow", to: "previous-meds" }, "/medicacio", main(`<div><h2>Medicació anterior</h2><a T>Consultar</a></div>`)],
  [{ op: "follow", to: "past-appointments" }, "/cites-agenda/agenda", main(`<div><h2>Cites anteriors</h2><a T>Veure cites anteriors</a></div>`)],
  [{ op: "follow", to: "notifications" }, "/cites-agenda/agenda", `<button T aria-label="Tens notificacions pendents de llegir."></button>`],
  [{ op: "follow", to: "booking" }, "/cites-agenda/agenda", main(`<button T>Sol·licitar cita d'atenció primària</button>`)],
  [{ op: "follow", to: "visits" }, "/cites-agenda/agenda", `<nav><div T role="link" aria-label="Cites i agenda"><p>Cites i agenda</p></div></nav>`],
  [{ op: "follow", to: "request" }, "/cites-agenda", main(`<h1>Cites i agenda</h1><a><h2 T>Sol·licitud de cites i consultes</h2><p>Demana una visita.</p></a>`)],
  [{ op: "follow", to: "old-notifications" }, "/home", `<dialog open><h2>Menú d'usuari</h2><a T aria-label="Notificacions rebudes">Notificacions rebudes</a></dialog>`],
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
  const run = async (query: Query, path: string, html: string, change = "") => {
    // Chrome drops address changes when there are too many of them, without a word.
    assert.ok(await page(`if(location.pathname!==${JSON.stringify(`/v2${path}`)})history.replaceState(null,"",${JSON.stringify(`/v2${path}`)});location.pathname===${JSON.stringify(`/v2${path}`)}`));
    await page(`{document.body.innerHTML=${JSON.stringify(html.replace(/ T(?=[ >])/, ' data-t=""'))};globalThis.clicks=0;{const t=document.querySelector("[data-t]");${change}}}`);
    const { frameTree } = await chrome.send("Page.getFrameTree", {}, session);
    const { executionContextId } = await chrome.send("Page.createIsolatedWorld", { frameId: frameTree.frame.id }, session);
    return page(`(${agent.toString()})(${JSON.stringify(query)},${JSON.stringify(LABELS)},${JSON.stringify(w.portal.origin)},${JSON.stringify(LOGIN_PATHS.source)})`, executionContextId);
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
    const mark = (text: string) => `document.documentElement.dataset.salud = "${text}";`;
    const watched = mark("not pressed");
    assert.deepEqual(await press({ op: "send", shown }, BOOKING.proposal, slot(), watched), { pressed: true, clicks: 1 });
    assert.deepEqual(await press({ op: "send", shown }, BOOKING.proposal, slot(SEND.replace("sol·licitud", "solicitud")), watched), { pressed: true, clicks: 1 });
    // Pressed before, whoever did it. LMS may show the slot as if nothing had happened, or something else already.
    for (const [path, change] of [[BOOKING.proposal, "pressed"], [BOOKING.proposal, "gone on"], [BOOKING.confirmed, "pressed"]] as const) assert.deepEqual(await press({ op: "send", shown }, path, slot(), mark(change)), { pressed: true, clicks: 0 }, change);
    // Nobody watched this document.
    assert.deepEqual(await press({ op: "send", shown }, BOOKING.proposal, slot(), "delete document.documentElement.dataset.salud"), none);
    for (const [query] of PRESSES) assert.equal((await press(query, BOOKING.proposal, slot())).clicks, 0, JSON.stringify(query));
    for (const other of ["", "[]", shown.replace("11:10h", "11:00h"), shown.replace("5 de gener", "6 de gener"), shown.replace("Febre", "Tos")]) assert.deepEqual(await press({ op: "send", shown: other }, BOOKING.proposal, slot(), watched), none, other);
    for (const path of [BOOKING.list, BOOKING.calendar, BOOKING.refused, BOOKING.confirmed, `${BOOKING.list}/cita-presencial`, "/cites-agenda/agenda"]) assert.deepEqual(await press({ op: "send", shown }, path, slot(), watched), none, path);
    const box = (html: string) => `const b = document.createElement("div"); b.innerHTML = ${JSON.stringify(html)}; t.before(b)`;
    // Without exactly that, "nobody has pressed it" is not certain either. No press here, whatever it answers.
    const drop = async (change: string, path = BOOKING.proposal, other = shown) => { const { dropped } = await run({ op: "drop", shown: other }, path, slot(), change); assert.equal(await page("clicks"), 0); return Boolean(dropped); };
    assert.equal(await drop(watched), true);
    for (const change of ["pressed", "gone on", "dropped"]) assert.equal(await drop(mark(change)), false, change);
    assert.equal(await drop("delete document.documentElement.dataset.salud"), false);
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
    assert.equal(await reached(`document.documentElement.dataset.salud = "not pressed"`), 1);
  });
});
