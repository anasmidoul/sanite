import { randomBytes } from "node:crypto";
import { viewer } from "./viewer.ts";

/** The few pages that the owner of the server sees in a browser. */

const TEXTS = {
  es: {
    title: "Conectar sanite", what: "sanite lee tu carpeta de salud de tu portal público y te ayuda con tus visitas. No es oficial.",
    gives: (site: string) => `Si sigues, ${site} podrá usarlo desde este ordenador tuyo:`,
    list: ["Leerá lo que le pidas: medicación, visitas, informes. La empresa de esa IA recibe todo lo que lee.", "Puede pedir y anular visitas de verdad. Antes tiene que preguntarte si estás seguro.", "Tú entras a mano en tu portal cada vez, en una ventana que se abre con un enlace. No se guarda nada de lo que escribes, y al cerrar la sesión se borra todo."],
    local: "Un programa del ordenador donde estás ahora pide entrar. Sigue solo si lo acabas de poner en marcha tú.",
    mine: "Sigue solo si acabas de añadir este conector tú, en tu propia cuenta. Si alguien te ha enviado este enlace, cierra la página: podría leer tus datos.",
    key: "Clave de acceso", where: "La que mostró sanite serve la primera vez.", go: "Conectar", no: "No conectar",
    problem: { key: "Esa clave no es correcta.", many: "Demasiados intentos. Espera un cuarto de hora." },
    demo: "PRUEBA CON UN PORTAL INVENTADO. No escribas aquí ningún dato tuyo.",
    messages: {
      stranger: ["Este enlace no es válido", "La dirección a la que habría que volver no es de Claude, de ChatGPT ni de un programa de este ordenador. No se ha conectado nada."],
      gone: ["Este enlace ya no sirve", "Dura diez minutos y solo una vez. Pide otro a la IA en el chat."],
      taken: ["Este enlace ya está abierto en otro navegador", "Solo sirve en el primero que lo abre. Si no has sido tú, pide a la IA que cierre la sesión. Si has sido tú, pídele otro enlace."],
      nothing: ["Aquí no hay nada", ""],
    },
    open: "Abrir la ventana", opening: "Vas a ver tu portal de salud, en el Chrome de tu ordenador.",
    warn: "Sigue solo si este enlace te lo acaba de dar la IA en tu propio chat. Si te lo ha enviado otra persona, ciérralo: podría leer tus datos.",
    look: "Antes de escribir, mira arriba la dirección de la página: tiene que ser la de tu portal, o la de Cl@ve o idCAT Mòbil.",
    view: { at: "Página abierta", unsafe: "sin https", wait: "Abriendo…", rest: "La IA está leyendo. Espera un momento.", lost: "Se ha cortado la conexión. Volviendo a conectar…", keys: "Teclado", next: "Campo siguiente", enter: "Intro", paste: "Pegar", back: "Atrás", again: "Recargar", tab: "Otra pestaña", shut: "Cerrar pestaña", ok: "Aceptar", cancel: "Cancelar", choose: "Elige una opción", in: ["Ya has entrado", "Vuelve al chat. Esta ventana ya no muestra nada."], over: ["Listo", "Vuelve al chat. Esta ventana ya no muestra nada."], gone: ["La sesión se ha cerrado", "Vuelve al chat."], late: ["Han pasado diez minutos", "Si aún no has terminado, pide otro enlace a la IA en el chat."], done: "He terminado", screen: "Imagen de la página" },
  },
  ca: {
    title: "Connectar sanite", what: "sanite llegeix la teva carpeta de salut del teu portal públic i t'ajuda amb les visites. No és oficial.",
    gives: (site: string) => `Si continues, ${site} podrà fer-lo servir des d'aquest ordinador teu:`,
    list: ["Llegirà el que li demanis: medicació, visites, informes. L'empresa d'aquesta IA rep tot el que llegeix.", "Pot demanar i anul·lar visites de debò. Abans t'ha de preguntar si n'estàs segur.", "Tu entres a mà al teu portal cada vegada, en una finestra que s'obre amb un enllaç. No es desa res del que escrius, i en tancar la sessió s'esborra tot."],
    local: "Un programa de l'ordinador on ets ara demana entrar. Continua només si l'acabes d'engegar tu.",
    mine: "Continua només si acabes d'afegir aquest connector tu, al teu propi compte. Si algú t'ha enviat aquest enllaç, tanca la pàgina: podria llegir les teves dades.",
    key: "Clau d'accés", where: "La que va mostrar sanite serve la primera vegada.", go: "Connectar", no: "No connectar",
    problem: { key: "Aquesta clau no és correcta.", many: "Massa intents. Espera un quart d'hora." },
    demo: "PROVA AMB UN PORTAL INVENTAT. No hi escriguis cap dada teva.",
    messages: {
      stranger: ["Aquest enllaç no és vàlid", "L'adreça on caldria tornar no és de Claude, de ChatGPT ni d'un programa d'aquest ordinador. No s'ha connectat res."],
      gone: ["Aquest enllaç ja no serveix", "Dura deu minuts i només una vegada. Demana'n un altre a la IA al xat."],
      taken: ["Aquest enllaç ja és obert en un altre navegador", "Només serveix en el primer que l'obre. Si no has estat tu, demana a la IA que tanqui la sessió. Si has estat tu, demana-li un altre enllaç."],
      nothing: ["Aquí no hi ha res", ""],
    },
    open: "Obrir la finestra", opening: "Veuràs el teu portal de salut, en el Chrome del teu ordinador.",
    warn: "Continua només si aquest enllaç te l'acaba de donar la IA en el teu propi xat. Si te l'ha enviat una altra persona, tanca'l: podria llegir les teves dades.",
    look: "Abans d'escriure, mira a dalt l'adreça de la pàgina: ha de ser la del teu portal, o la de Cl@ve o idCAT Mòbil.",
    view: { at: "Pàgina oberta", unsafe: "sense https", wait: "Obrint…", rest: "La IA està llegint. Espera un moment.", lost: "S'ha tallat la connexió. Tornant a connectar…", keys: "Teclat", next: "Camp següent", enter: "Retorn", paste: "Enganxar", back: "Enrere", again: "Recarregar", tab: "Una altra pestanya", shut: "Tancar pestanya", ok: "Acceptar", cancel: "Cancel·lar", choose: "Tria una opció", in: ["Ja has entrat", "Torna al xat. Aquesta finestra ja no mostra res."], over: ["Fet", "Torna al xat. Aquesta finestra ja no mostra res."], gone: ["La sessió s'ha tancat", "Torna al xat."], late: ["Han passat deu minuts", "Si encara no has acabat, demana un altre enllaç a la IA al xat."], done: "He acabat", screen: "Imatge de la pàgina" },
  },
  en: {
    title: "Connect sanite", what: "sanite reads your health record from your public portal and helps with your visits. It is not official.",
    gives: (site: string) => `If you go on, ${site} can use it on this computer of yours:`,
    list: ["It reads what you ask for: medicines, visits, reports. The company of that AI gets everything it reads.", "It can really book and cancel visits. It must ask you first whether you are sure.", "You log in to your portal by hand each time, in a window that opens with a link. Nothing that you type is kept, and everything is deleted when the session ends."],
    local: "A program on the computer you are using now asks to come in. Go on only if you have just started it yourself.",
    mine: "Go on only if you added this connector yourself, just now, in your own account. If somebody sent you this link, close the page: they could read your data.",
    key: "Access key", where: "The one that sanite serve showed the first time.", go: "Connect", no: "Do not connect",
    problem: { key: "That key is not right.", many: "Too many tries. Wait a quarter of an hour." },
    demo: "A TRIAL WITH AN INVENTED PORTAL. Do not type any data of yours here.",
    messages: {
      stranger: ["This link is not valid", "The address to go back to is not one of Claude, ChatGPT or a program on this computer. Nothing was connected."],
      gone: ["This link no longer works", "It lasts ten minutes and works once. Ask the AI for another one in the chat."],
      taken: ["This link is already open in another browser", "It only works in the first one that opens it. If that was not you, ask the AI to log out. If it was you, ask it for another link."],
      nothing: ["There is nothing here", ""],
    },
    open: "Open the window", opening: "You will see your health portal, in the Chrome of your own computer.",
    warn: "Go on only if the AI has just given you this link in your own chat. If another person sent it to you, close it: they could read your data.",
    look: "Before you type, look at the address of the page at the top: it must be the one of your portal, or of Cl@ve or idCAT Mòbil.",
    view: { at: "Open page", unsafe: "no https", wait: "Opening…", rest: "The AI is reading. Wait a moment.", lost: "The connection was cut. Connecting again…", keys: "Keyboard", next: "Next field", enter: "Enter", paste: "Paste", back: "Back", again: "Reload", tab: "Other tab", shut: "Close tab", ok: "OK", cancel: "Cancel", choose: "Choose one", in: ["You are in", "Go back to the chat. This window shows nothing any more."], over: ["Done", "Go back to the chat. This window shows nothing any more."], gone: ["The session has ended", "Go back to the chat."], late: ["Ten minutes have passed", "If you have not finished, ask the AI for another link in the chat."], done: "I have finished", screen: "Picture of the page" },
  },
};
export type Lang = keyof typeof TEXTS;
export type ViewWords = (typeof TEXTS)["en"]["view"];

/** The first language of the browser that there is. */
export const langOf = (request: Request): Lang => {
  const wanted = [new URL(request.url).searchParams.get("lang") ?? "", ...(request.headers.get("accept-language") ?? "").split(",").map((l) => l.trim())];
  return (wanted.map((l) => l.slice(0, 2).toLowerCase()).find((l) => Object.hasOwn(TEXTS, l)) as Lang | undefined) ?? "es";
};

const safe = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let demo = false;
/** From now on every page says that nothing here is real. */
export const setDemo = () => { demo = true; };

const STYLE = `*{box-sizing:border-box}html{color-scheme:light}body{margin:0;font:18px/1.5 system-ui,sans-serif;color:#1a1a1a;background:#faf9f6}main{max-width:34rem;margin:0 auto;padding:2rem 1.25rem}
h1{font-size:1.75rem;line-height:1.2;margin:0 0 1rem}li{margin:.5rem 0}ul{padding-left:1.2rem}label{display:block;font-weight:600;margin-top:1.5rem}small{color:#555}
input{width:100%;font:inherit;padding:.7rem;border:1px solid #777;border-radius:6px;background:#fff;color:inherit}button{font:inherit;padding:.75rem 1.25rem;border-radius:6px;border:1px solid #1a1a1a;background:#fff;color:#1a1a1a;margin:1rem .5rem 0 0;cursor:pointer}
button.go{background:#1a1a1a;color:#fff}button:disabled{color:#767676;border-color:#bbb}:focus-visible{outline:3px solid #0a58ca;outline-offset:2px}.bad{color:#a30000;font-weight:600}.demo{background:#ffd84d;margin:0;padding:.5rem 1rem;font-weight:700;text-align:center}nav a{color:inherit;margin-right:1rem}`;

/** "script": runs in the page, with what follows. Nothing else can run there, and nothing can put the page inside another one. */
function page(lang: Lang, title: string, body: string, { status = 200, style = "", script = "" } = {}): Response {
  const once = randomBytes(16).toString("base64");
  return new Response(`<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,interactive-widget=resizes-content"><title>${safe(title)}</title><style nonce="${once}">${STYLE}${style}</style>${demo ? `<p class="demo">${TEXTS[lang].demo}</p>` : ""}${body}${script ? `<script nonce="${once}">${script}</script>` : ""}</html>`, {
    status, headers: {
      "content-type": "text/html; charset=utf-8",
      // No "form-action": Chrome also applies that to where a form is sent on to, and there Claude and ChatGPT go on to pages of their own.
      "content-security-policy": `default-src 'none'; style-src 'nonce-${once}'; script-src 'nonce-${once}'; img-src data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'`,
    },
  });
}

export const messagePage = (lang: Lang, which: keyof (typeof TEXTS)["en"]["messages"], status: number): Response => {
  const [title, text] = TEXTS[lang].messages[which] as [string, string];
  return page(lang, title, `<main><h1>${title}</h1><p>${text}</p></main>`, { status });
};

/** "fields": what the AI program sent, which goes back with the key. */
export function consentPage(lang: Lang, { site, local, problem, fields }: { site: string; local: boolean; problem?: "key" | "many" | undefined; fields: Record<string, string> }, status: number): Response {
  const t = TEXTS[lang], hidden = (names: Record<string, string>) => Object.entries(names).map(([n, v]) => `<input type="hidden" name="${n}" value="${safe(v)}">`).join("");
  const others = (Object.keys(TEXTS) as Lang[]).filter((l) => l !== lang).map((l) => `<a href="/authorize?${safe(new URLSearchParams({ ...fields, lang: l }).toString())}">${{ es: "Español", ca: "Català", en: "English" }[l]}</a>`).join("");
  return page(lang, t.title, `<main><nav>${others}</nav><h1>${t.title}</h1><p>${t.what}</p><p>${safe(t.gives("\0")).replace("\0", `<strong>${safe(site)}</strong>`)}</p><ul>${t.list.map((l) => `<li>${l}</li>`).join("")}</ul>${local ? `<p class="bad">${t.local}</p>` : ""}<p class="bad">${t.mine}</p>
<form method="post" action="/authorize?lang=${lang}">${hidden(fields)}<label for="key">${t.key}</label><input id="key" name="key" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false" required aria-describedby="where"><small id="where">${t.where}</small>
${problem ? `<p class="bad" role="alert">${t.problem[problem]}</p>` : ""}<button class="go">${t.go}</button><button name="no" value="1" formnovalidate>${t.no}</button></form></main>`, { status });
}

/** Before the window: a program that only looks at links does not press this, so it does not use up the link. */
export function doorPage(lang: Lang): Response {
  const t = TEXTS[lang];
  return page(lang, t.open, `<main><h1>${t.opening}</h1><p class="bad">${t.warn}</p><p>${t.look}</p><form method="post"><button class="go">${t.open}</button></form></main>`);
}

export function windowPage(lang: Lang): Response {
  const t = TEXTS[lang].view, button = (id: string, text: string) => `<button type="button" id="${id}">${text}</button>`;
  return page(lang, t.at, `<header><small>${t.at}</small><strong id="host" aria-live="polite"></strong></header>
<div id="stage"><canvas id="screen" role="img" aria-label="${t.screen}"></canvas><p id="say" role="status">${t.wait}</p><form id="line"><input id="typed" aria-label="${t.keys}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go"></form></div>
<footer>${button("keys", t.keys)}${button("next", t.next)}${button("enter", t.enter)}${button("paste", t.paste)}${button("back", t.back)}${button("again", t.again)}${button("tab", t.tab)}${button("shut", t.shut)}${button("done", t.done)}</footer>
<dialog id="ask"><form method="dialog"><p id="question"></p><input id="answer" hidden><div id="options"></div><button class="go" id="yes" value="yes">${t.ok}</button><button id="cancel" value="no" formnovalidate>${t.cancel}</button></form></dialog>
<main id="end" hidden><h1></h1><p></p></main>`, {
    style: `html,body{height:100%;overflow:hidden}body{display:flex;flex-direction:column}header{padding:.4rem .75rem;background:#1a1a1a;color:#fff;line-height:1.25}header small{color:#ddd;display:block;font-size:.75rem}#host{font-size:1.35rem;overflow-wrap:anywhere}#host.bad{color:#ffb4a8}
#stage{flex:1;position:relative;overflow:hidden;min-height:0;background:#fff;touch-action:pinch-zoom;user-select:none;-webkit-user-select:none}#screen{position:absolute;top:0;left:0;width:100%;height:100%}#say{position:absolute;left:0;right:0;top:0;margin:0;padding:.6rem .9rem;background:#fff3c4;color:#1a1a1a}#say:empty{display:none}
#line{position:absolute;left:0;top:0;opacity:.01;pointer-events:none;width:60%}#line input{font-size:16px;padding:0;height:1.5rem}footer{display:flex;overflow-x:auto;background:#eee;padding:.35rem}footer button{margin:0 .3rem 0 0;padding:.5rem .7rem;font-size:.95rem;white-space:nowrap;flex:none}
dialog{border:0;border-radius:10px;max-width:min(30rem,92vw);width:92vw;max-height:80vh;overflow:auto}dialog::backdrop{background:#0008}#options button{display:block;width:100%;text-align:left;margin:.3rem 0}#options button[aria-pressed=true]{font-weight:700;border-width:3px}#question{white-space:pre-wrap;overflow-wrap:anywhere}[hidden]{display:none!important}`,
    script: `(${viewer.toString()})(${JSON.stringify(t).replaceAll("<", "\\u003c")})`,
  });
}
