// An invented stand-in for La Meva Salut. Every person, medicine and visit is made up.
// Its markup follows the structure in LMS's public code (24 December 2026), not a copy of its pages.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { at, pdf, picture, TABLE } from "./pdfs.ts";
import { SITE, type Site, sitePage } from "./ppm.ts";
import { screens } from "./screens.ts";

export const SECRET = {
  person: "Zorbina Quillfeather Umbrante", child: "Pipkin Quillfeather Ostrova",
  illness: "Zimbritis crònica de Grobnik", operation: "Extirpació de zimbre",
  medA: "XYLOFRANTINA 37 MG", medB: "BRUNDELOX XAROP", ingredient: "Frantinol wexate", dose: "3 comprimits cada 7 hores", comment: "Prendre amb suc de zimbre",
  doctor: "Dra. Wilhelmina Strangelove", centre: "CAP Vall de Nyxos", pharmacy: "Farmàcia Grobnik",
  visit: "Consulta de zimbrologia", professional: "Dr. Ezekiel Farnsbottom - Col núm. 99817", address: "Carrer del Mirall Trencat 404", notes: "Portar mostra de pluja",
  token: "TOKEN-9f8e7d6c5b4a", code: "LOGINCODE-1a2b3c4d", password: "PASSWORD-hunter22", api: "APIKEY-zzyyxx",
  notice: "Recordatori Grumblewick", noticeBody: "Truca al Doctor Plimsoll", reason: "Picor de zimbre crònica",
  report: "Analítica de zimbre congelat", laboratory: "Laboratori Fluxbane",
  phone: "+00 123 987 456", cip: "ZIMB 0 000000 00 0",
  attribute: "ATTR-qqwweerr", heading: "Encapçalament inventat Kwyjibo",
};

export interface Scenario extends Site {
  loggedIn: boolean; lang: "ca" | "es"; ward: boolean; chooser: boolean;
  meds: number; asNeeded: number; appointments: number;
  /** What LMS adds to a list or an opened item that the tool does not know, or adds late. */
  itemTrick: "" | "hospital" | "late dispensing" | "late place" | "two places" | "attachment" | "only attachment" | "late attachment" | "late only attachment" | "two paragraphs" | "other part" | "other row" | "other meals" | "loose text" | "card says more" | "translated" | "visit box" | "visit above" | "visit status" | "visit cancelled noplace" | "visit noplace" | "visit cancelled dash" | "visit dash" | "visit span" | "visit heading" | "visit phone unknown";
  screen: "new" | "framed" | "unknown" | "refused";
  delay: number; staleEmpty: boolean; error: boolean; detailError: boolean;
  pager: boolean; filter: boolean; missingRow: boolean; unknownSection: boolean; brokenTitle: boolean; emptyText: string | null;
  hostile: boolean; captcha: boolean;
  /** The server accepts the page request and never answers. */
  stalled: boolean;
  /** LMS's own "session expired" text, without leaving the page. */
  expiredBanner: boolean;
  /** The detail page belongs to another item. */
  wrongDetail: boolean;
  /** The represented person has the same name as the account holder. */
  sameName: boolean;
  /** One card in another shape; a result counter instead of a pager; a label shown twice; an unknown badge; a visit without a title. */
  oddCard: boolean; /** Other things that look like a card: one above the first heading, an action under it. */ earlyCard: boolean; action: boolean; /** The second prescription comes later than the first. */ inParts: boolean; counter: boolean; repeatedRow: boolean; oddBadge: boolean; untitled: boolean;
  /** The list changes when the detail page with this number opens. */
  listChangesAt: number | null;
  dialog: boolean; extraSecrets: boolean;
  /** Changes the person when the detail page with this number opens. */
  swapAt: number | null; expireAt: number | null; queueAt: number | null;
  loginTab: boolean;
  /** Somebody really has to fill in the login: a list, a number, a question of the browser, and a code. It takes anything, but the code is 123456. */
  form: boolean;
  /** Accepting LMS's logout question does nothing, or its login host fails. */
  logoutBroken: boolean; logoutFails: boolean; /** LMS forgets the login on this side only. */ logoutLocal: boolean; /** LMS comes back from its login host to its first page. */ logoutHome: boolean;
  /** Milliseconds without any request before the list is asked for. */
  quiet: number;
  /** The first visit has no date. */
  undated: boolean;
  reports: number;
  /** One report in another shape; one without date, place and files; no "(Mostrant 10 de 23)"; a new report arrives while the pages are read. */
  oddReport: boolean; bareReport: boolean; uncounted: boolean; newReport: boolean;
  /** What the document of a report is, and whether LMS fails to send it. */
  file: keyof typeof FILES | "none"; fileDelay: number;
  /** Reports 2 and 3 look the same; a new report arrived on top; LMS shows its login page while the document is on its way. */
  twins: boolean; onTop: boolean; signsOut: boolean;
  notifications: number; /** How many of them, from the newest on, are unread. */ unread: number;
  /** Empty titles and texts, links, and texts that read like LMS's own; LMS's notice for who represents others; what is strange about that page. */
  variety: boolean; associated: boolean;
  noticeTrick: "" | "old page" | "old page first" | "blank" | "alert" | "no h1" | "no h2" | "no button" | "no date" | "missing part" | "strange item" | "strange state" | "other label" | "wrong count" | "one more" | "one more unread" | "late items" | "false menu" | "lost" | "extra part" | "stray button" | "odd pager" | "wrong total" | "elsewhere";
  /** Another person's record opens on the second page. Where LMS sends the browser when that page opens. */
  swapAtPage: boolean; laterAway: "login" | "queue" | null;
  /** Finished prescriptions, past visits. */ finished: number; past: number;
  /** Diagnoses, 10 to a page, and waiting lists for an operation. The second has no date, or hardly any data. What is strange about those pages. */
  diagnoses: number; pastDiagnoses: number; waiting: number;
  recordTrick: "" | "gaps" | "no mark" | "other mark" | "more text" | "no name" | "two names" | "past failed" | "other row" | "row twice" | "odd row" | "deaf button" | "three lines" | "new state" | "other heading" | "one more";
  /** Whether the agenda offers online booking. */ booking: boolean;
  /** Where the invented user goes by hand once a page is open. */ byHand: string | null;
  /** An account on LMS's older pages: a line in the profile menu instead of the bell, and an agenda with neither the button for booking nor past visits. Its booking is on another site: see ppm.ts. */ older: boolean;
  /** The bell is there; a title for visits, reports and the first notification; milliseconds until a link reacts; opening the profile menu is recorded. */
  bell: boolean; title: string | null; slowLink: number; watchMenu: boolean;
  /** Another person's record opens while the document is on its way. */
  swapAtFile: boolean;
  /** The first day the filter of the reports starts with. It hides two of March 2020. How long the old list stays under a new period. */
  since: string; lag: number;
  /** For what comes after a press: finished prescriptions, past visits, and the reports from another day. Slow, failed, a strange card, another empty text, another person. */
  laterDelay: number | null; laterError: boolean; laterOdd: boolean; laterText: string | null; laterSwap: boolean;
  /** A card has one more text than LMS puts there; LMS shows its login help instead of the page; a notice opens over the calendar; the login page opens this long after the agenda; the person changes once the reports are there. */
  laterExtra: boolean; laterHelp: boolean; laterNotice: boolean; leaveAfter: number | null; lateSwap: boolean;
  /** LMS links to its own requests under the finished prescriptions. Whether the agenda links to the past visits. */
  pxm: boolean; pastLink: boolean; /** Milliseconds until the agenda adds its section for past visits. */ pastLate: number; /** On an older agenda: the link to them without its heading; a message that the tool does not know. */ pastTrick: "" | "bare link" | "message";
  /** Booking: LMS's assistant and its flu campaign; the first slot proposed; the free hours by day; what comes instead of a slot. */
  assistant: boolean; campaign: boolean; first: string; free: Record<string, string[]>;
  proposal: "slot" | "phone" | "home" | "document" | "request" | "unavailable" | "none" | "error" | "too many" | "too many later";
  /** Milliseconds for a proposal, for the hours of a day, and for each day of a week that LMS asks for by itself. */
  proposalDelay: number | null; hourDelay: number; weekDelay: number;
  /** Another person's record opens with this page. */ swapAtBooking: "list" | "proposal" | "calendar" | "chosen" | null;
  bookingTrick: "" | "old page" | "no list" | "other h1" | "other section" | "bare section" | "other label" | "renamed" | "leaves" | "wrong title" | "no ids" | "no date" | "no centre" | "strange message" | "question" | "must write" | "dialog"
    | "no card" | "short week" | "deaf day" | "bad hour" | "hours error" | "calendar message" | "late slot" | "calendar error" | "expired" | "check" | "other failure" | "other hour" | "other day" | "deaf hour" | "silent sending" | "no way out"
    | "send refused" | "send dead" | "send asks" | "send error" | "send off" | "slot stays" | "late error";
  /** Visits in the agenda besides the usual ones, as [day, hour]. */ booked: [string, string][];
  /** The invented user presses the final button by hand, at once or while the tool reads whose record is open, or does something else there; how long LMS then takes; LMS says "confirmed" but its agenda never shows it; its agenda shows the copy it had before. */
  userSends: boolean | "during the check" | "during a slow check" | "changes" | "swaps" | "leaves" | "in another tab"; sendDelay: number; lost: boolean; staleAgenda: boolean;
}

export const NORMAL: Scenario = {
  ...SITE,
  itemTrick: "", loggedIn: false, lang: "ca", ward: false, chooser: false, meds: 2, asNeeded: 1, appointments: 2, screen: "new", delay: 60, staleEmpty: false, error: false,
  detailError: false, pager: false, filter: false, missingRow: false, unknownSection: false, brokenTitle: false, emptyText: null, hostile: false, captcha: false, stalled: false, expiredBanner: false, wrongDetail: false, sameName: false, oddCard: false, earlyCard: false, action: false, inParts: false, counter: false, repeatedRow: false, oddBadge: false, untitled: false, listChangesAt: null,
  dialog: false, extraSecrets: false, swapAt: null, expireAt: null, queueAt: null, loginTab: false, form: false, logoutBroken: false, logoutFails: false, logoutLocal: false, logoutHome: false, quiet: 0, undated: false, notifications: 2, unread: 1, variety: false, associated: false, noticeTrick: "", swapAtPage: false, laterAway: null, finished: 2, past: 2, diagnoses: 2, pastDiagnoses: 1, waiting: 2, recordTrick: "", booking: true, byHand: null, older: false, bell: true, title: null, slowLink: 0, watchMenu: false, reports: 23, oddReport: false, bareReport: false, uncounted: false, newReport: false, file: "text", fileDelay: 50, twins: false, onTop: false, signsOut: false, swapAtFile: false,
  since: "2029-12-24", lag: 50, laterDelay: null, laterError: false, laterOdd: false, laterText: null, laterSwap: false, laterExtra: false, laterHelp: false, laterNotice: false, leaveAfter: null, lateSwap: false, pxm: false, pastLink: true, pastLate: 0, pastTrick: "",
  // A Wednesday, in a week that ends in another year.
  assistant: false, campaign: false, first: "2032-12-29 09:30", free: { "2032-12-29": ["09:30", "10:15", "12:00"], "2032-12-31": ["08:45"], "2033-01-05": ["11:00", "11:10"], "2033-01-26": ["16:20"], "2033-01-28": ["17:00"], "2033-02-02": ["10:00"] },
  proposal: "slot", proposalDelay: null, hourDelay: 60, weekDelay: 20, swapAtBooking: null, bookingTrick: "", booked: [], userSends: false, sendDelay: 100, lost: false, staleAgenda: false,
};

export const FILES = {
  text: pdf([TABLE + at(40, 200, "\x1b[31mPerson: Algú altre"), at(40, 60, "Comentari de la segona pàgina")]),
  logo: pdf([TABLE + picture(400, 20, 100, 40) + "BT /F1 8 Tf 0 1 -1 0 20 300 Tm (Registre 44) Tj ET\n", at(40, 60, "Segona pàgina")]),
  scan: pdf([picture(0, 0, 595, 842)]), broken: Buffer.from("%PDF-1.4 trencat"), unclear: pdf([TABLE + at(250, 180, "7,35", 10, "F3")]),
  /** Refused for text that nobody sees, and as easy to read as any other for who looks at it. */
  hidden: pdf([`${TABLE}3 Tr ${at(40, 300, "9,99")}`]),
  /** Refused, and longer than one answer: every page says which one it is, in letters that fill it. */
  long: pdf(Array.from({ length: 9 }, (_, i) => TABLE + at(250, 180, "7,35", 10, "F3") + at(40, 20, `Pagina ${i + 1}`) + Array.from({ length: 60 }, (_, k) => at(40, 200 + 10 * k, `${"Zimbrina 7,35 mg/dL ".repeat(5)}${i * 60 + k}`, 7)).join(""))),
  /** The end of the file is missing, and with it the correction of a value: what is left opens as the version before that. */
  before: Buffer.concat([pdf([TABLE + at(250, 180, "7,35", 10, "F3")]), Buffer.from("\n7 0 obj\n<</Length 9000>>stream\nBT")]),
  /** Refused for its first page, and its second one is cut short. */
  cut: ((pages = 0) => pdf([TABLE + at(250, 180, "7,35", 10, "F3"), Array.from({ length: 40 }, (_, k) => at(40, 60 + 15 * k, `Zimbrina ${k} 7,35`)).join("")], { squeeze: (d) => (pages++ ? d.subarray(0, 0.6 * d.length) : d) }))(),
  /** Only its second page has something on it. */
  faint: pdf([`.7 g ${TABLE}${at(250, 180, "7,35", 10, "F3")}`]), late: pdf(["", TABLE + at(250, 180, "7,35", 10, "F3")]), empty: pdf([""]),
};
/** The rules LMS's own pages set for themselves (24 December 2026), as far as they matter here. */
const RULES = "default-src 'self'; img-src 'self' https: data:; script-src 'self' 'unsafe-inline'; connect-src 'self' https: wss:; style-src 'unsafe-inline' https:; frame-src 'self' blob: http://localhost:*; object-src blob:";

export interface Portal { port: number; origin: string; scenario: Scenario; hits: string[]; clicks: string[]; /** Why the patient wants each visit booked on the older site, as that site got it. */ words: string[]; /** What was typed into the login with a form, and where its parts are on the screen. */ typed: Record<string, string>[]; where: Record<string, { x: number; y: number }>; pressed: string[]; /** Logged-in tabs that have finished opening. */ ready: number; /** Where the window of the older booking site is. */ left: number; /** When a page that LMS opened in a second tab was last open, and in front. */ alive: number; front: number; close(): Promise<void> }

export async function startPortal(changes: Partial<Scenario> = {}): Promise<Portal> {
  const portal = { scenario: { ...NORMAL, ...changes }, hits: [] as string[], clicks: [] as string[], words: [] as string[], typed: [] as Record<string, string>[], where: {} as Portal["where"], pressed: [] as string[], ready: 0, alive: 0, front: 0, left: 0 } as Portal;
  const server = createServer((request, response) => {
    const url = new URL(request.url!, "http://x");
    const send = (type: string, body: string, status = 200) => response.writeHead(status, { "content-type": `${type}; charset=utf-8`, "cache-control": "no-store", "content-security-policy": RULES }).end(body);
    if (url.pathname === "/scenario") return send("application/json", JSON.stringify(portal.scenario));
    if (url.pathname === "/data") return void setTimeout(() => send("text/plain", ""), Number(url.searchParams.get("ms")));
    if (["/where", "/pressed", "/entered"].includes(url.pathname)) {
      let given = "";
      return void request.on("data", (d) => { given += d; }).on("end", () => {
        if (url.pathname === "/where") portal.where = JSON.parse(given); else if (url.pathname === "/pressed") portal.pressed.push(JSON.parse(given).name); else { portal.typed.push(JSON.parse(given)); portal.scenario.loggedIn = true; }
        send("text/plain", "");
      });
    }
    if (url.pathname === "/book") {
      if (!portal.scenario.lost) portal.scenario.booked = [...portal.scenario.booked, [url.searchParams.get("day")!, url.searchParams.get("time")!]];
      return send("text/plain", "");
    }
    if (url.pathname === "/site-book") {
      const [day, time, title] = ["day", "time", "title"].map((name) => url.searchParams.get(name)!);
      portal.words.push(url.searchParams.get("words")!);
      if (!portal.scenario.lost) portal.scenario.siteVisits = [...portal.scenario.siteVisits, [day!, time!, title!]];
      return send("text/plain", "");
    }
    if (url.pathname === "/site-cancel") {
      const [day, time] = ["day", "time"].map((name) => url.searchParams.get(name)!);
      if (!time) portal.scenario.sitePhone = false;
      portal.scenario.siteVisits = portal.scenario.siteTrick === "cancel loses" ? [] : portal.scenario.siteVisits.filter((v) => v[0] !== day || v[1] !== time);
      return send("text/plain", "");
    }
    if (url.pathname === "/document") {
      const { file } = portal.scenario;
      return void setTimeout(() => (file === "none" ? send("text/plain", "", 500) : send("text/plain", FILES[file].toString("base64"))), portal.scenario.fileDelay);
    }
    if (url.pathname === "/alive") { portal.alive = Date.now(); if (url.search) { portal.front = portal.alive; portal.left = Number(url.searchParams.get("front")); } return send("text/plain", ""); }
    if (url.pathname === "/ready") { portal.ready++; return send("text/plain", ""); }
    if (url.pathname === "/click") { portal.clicks.push(url.searchParams.get("name")!); return send("text/plain", ""); }
    portal.hits.push(`${request.headers.host}${url.pathname}`);
    if (request.headers.host!.startsWith("citasalut.")) {
      const { siteTrick } = portal.scenario;
      const out = /^\/PPM\/(Access|ErrorHandler)/.test(url.pathname);
      if (request.method === "POST") {
        let form = "";
        request.on("data", (d) => { form += d; }).on("end", () => {
          const given = new URLSearchParams(form);
          response.writeHead(302, { "set-cookie": `who=${given.get("who")}; path=/PPM`, location: siteTrick === "signed off" ? "/PPM/Access/Login" : siteTrick === "queue" ? `http://queue.localhost:${portal.port}/` : `/PPM/${given.get("lang")}/` }).end();
        });
        return;
      }
      if (siteTrick === "error page" && url.pathname.endsWith("/Motiu")) return void response.writeHead(302, { location: "/PPM/ErrorHandler/General" }).end();
      return send("text/html", out ? `<h1>Entrar</h1><input type="password" value="${SECRET.password}">` : sitePage(SECRET, portal.scenario, url.pathname.split("/")[2]!));
    }
    const alive = '<script>setInterval(()=>void fetch(document.hidden?"/alive":"/alive?front"),100)</script>';
    if (request.headers.host!.startsWith("altre.")) return send("text/html", `<h1>Un altre centre</h1>${alive}`);
    if (request.headers.host!.startsWith("queue.")) return send("text/html", `<h1>Sala d'espera</h1>${alive}`);
    if (url.pathname === "/end") return send("text/html", `<script>setTimeout(()=>{location="http://127.0.0.1:${portal.port}/v2/"},600)</script>`);
    if (url.pathname === "/v2/") return send("text/html", "<h1>La Meva Salut</h1>");
    if (request.headers.host!.startsWith("localhost")) return send("text/html", login(portal.port) + (portal.scenario.form ? form : ""));
    if (url.pathname === "/v2/logout" && portal.scenario.form) portal.scenario.loggedIn = false;
    if (url.pathname === "/v2/logout") return send("text/html", "<h1>Has tancat la sessió correctament.</h1>");
    if (portal.scenario.stalled && /medicacio|agenda|informes/.test(url.pathname)) return;
    if (url.pathname.startsWith("/group/cps/")) return send("text/html", `<h1>${portal.scenario.title ?? SECRET.heading}</h1><table><tr><td>${SECRET.medA}</td></tr></table>`);
    if (portal.scenario.screen === "refused" && portal.scenario.loggedIn && /medicacio|agenda|informes/.test(url.pathname)) return send("text/html", "<h1>403 Forbidden</h1>", 403);
    send("text/html", `<!doctype html><meta charset="utf-8"><title>${SECRET.person}</title><body><script>var SECRET=${JSON.stringify(SECRET)},PORT=${portal.port};${screens.toString()};(${app.toString()})()</script>`);
  });
  await new Promise<void>((resolve) => { server.listen(0, "127.0.0.1", resolve); });
  portal.port = (server.address() as AddressInfo).port;
  portal.origin = `http://127.0.0.1:${portal.port}`;
  portal.close = () => new Promise((resolve) => { server.close(() => resolve()); server.closeAllConnections(); });
  return portal;
}

/** The login host. It holds a filled password field and sends the browser back with a one-time code, as real logins do. */
const login = (port: number) => `<!doctype html><title>login</title><h1>Entrar</h1><input type="password" value="${SECRET.password}">
<script>if(location.search.includes("stay"))fetch("/ready");setInterval(async()=>{const s=await (await fetch("/scenario")).json();if(s.loggedIn&&!location.search.includes("stay"))location="http://127.0.0.1:${port}/v2/home?code=${SECRET.code}#state=${SECRET.token}"},100)</script>`;

const form = `<meta name="viewport" content="width=device-width"><style>body{font:18px sans-serif;margin:1rem}h1+input{display:none}label,button{display:block;margin:1rem 0}input,select,button{font:inherit;padding:.6rem;width:100%;box-sizing:border-box}</style>
<p>Portal inventat. No hi escriguis cap dada teva.</p><div id="who"><label>Document<select id="kind"><option value="">Tria'n un</option><option>DNI</option><option>NIE</option><option disabled>Targeta vella</option><option>Passaport</option></select></label>
<label>Número<input id="number" autocomplete="off"></label><button id="go">Continuar</button><button id="other">Continuar en una altra finestra</button></div>
<div id="second" hidden><label>Codi (123456)<input id="code" inputmode="numeric" type="password"></label><button id="enter">Entrar</button></div><p id="wrong" role="alert"></p><p style="margin-top:900px"><button id="low">Al final de tot</button></p>
<script>(${filled.toString()})()</script>`;

/** Runs in the browser. */
function filled(this: void) {
  const $ = (id: string) => document.getElementById(id) as HTMLInputElement, post = (path: string, body: object) => fetch(path, { method: "POST", body: JSON.stringify(body) });
  const popup = location.search.includes("popup"), code = () => { $("who").hidden = true; $("second").hidden = false; };
  $("go").onclick = () => { if (!$("kind").value || !$("number").value) return void ($("wrong").textContent = "Falta alguna cosa"); alert("T'hem enviat un codi: 123456"); code(); };
  $("other").onclick = () => void open("/login?stay&popup");
  $("low").onclick = () => { void post("/pressed", { name: "low" }); };
  $("enter").onclick = async () => {
    if ($("code").value !== "123456") { void post("/pressed", { name: "wrong code" }); return void ($("wrong").textContent = "Codi incorrecte"); }
    await post("/entered", { kind: $("kind").value, number: $("number").value, code: $("code").value });
    if (popup) close();
  };
  if (popup) code();
  let last = "";
  setInterval(() => {
    const seen = JSON.stringify({ ...Object.fromEntries([...document.querySelectorAll("select,input,button")].filter((e) => e.getClientRects().length).map((e) => { const b = e.getBoundingClientRect(); return [e.id, { x: b.x + b.width / 2, y: b.y + b.height / 2 }]; })), size: { x: innerWidth, y: innerHeight } });
    if (document.visibilityState !== "visible") last = ""; // Another tab says where its own parts are.
    else if (seen !== last) void post("/where", JSON.parse(last = seen));
  }, 100);
}

/** Runs in the browser. */
function app(this: void) {
  const { SECRET: S, PORT } = globalThis as unknown as { SECRET: Record<string, string>; PORT: number };
  let s: any;
  // A real request, so that Chrome knows the page is still loading.
  const wait = (ms: number) => fetch(`/data?ms=${ms}`);
  const nasty = (name: string) => (s.hostile ? `${name}\u001b[31m\u001b]0;pwned\u0007\u009b2J\u202e` : name);
  const load = async () => { s = await (await fetch("/scenario")).json(); };
  const el = (tag: string, props: Record<string, any> = {}, ...kids: (Node | string | null)[]) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (k === "onclick") node.addEventListener("click", v); else node.setAttribute(k, v);
    node.append(...kids.filter((k) => k !== null) as (Node | string)[]);
    return node;
  };
  const t = (ca: string, es: string) => (s.lang === "ca" ? ca : es);
  const track = (name: string) => void fetch(`/click?name=${encodeURIComponent(name)}`);
  const path = () => location.pathname.replace(/^\/v2/, "") || "/";
  const go = (to: string, state?: unknown) => { history.pushState(state ?? null, "", `/v2${to}`); void render(); };
  addEventListener("popstate", () => void render());
  let run = 0;
  let details = 0;
  let cached = false;
  let partly = false;

  const person = () => nasty(sessionStorage.ward && !s.sameName ? S.child! : S.person!);
  function askLogout() {
    const accept = () => {
      track("logout yes");
      if (s.logoutLocal) return history.replaceState(null, "", "/v2/");
      if (s.logoutHome) return void (location.href = `http://localhost:${PORT}/end`);
      if (!s.logoutBroken) setTimeout(() => { location.href = s.logoutFails ? `http://localhost:${PORT}/logged-out?stay` : "/v2/logout"; }, 200);
    };
    const ask = el("dialog", { "aria-modal": "true", "aria-labelledby": "logout-modal" }, el("div", {}, el("h2", { id: "logout-modal" }, t("Avís", "Aviso")), el("p", {}, t("Vols sortir de La Meva Salut?", "¿Quiere salir de La Meva Salut?")),
      el("div", {}, el("button", { onclick: accept }, t("Acceptar", "Aceptar")), el("button", { onclick: () => { track("logout no"); ask.remove(); } }, t("Cancel·lar", "Cancelar"))))) as HTMLDialogElement;
    document.body.append(ask);
    ask.showModal();
  }
  function menu() {
    if (s.watchMenu) track("menu");
    if (document.querySelector("dialog.menu")) return document.querySelector("dialog.menu")!.remove();
    const ward = sessionStorage.ward;
    const dialog = el("dialog", { class: "menu", open: "", "aria-modal": "true" },
      el("span", { class: "sr" }, t("Menú de perfil. Prem la tecla Tab per navegar.", "Menú de perfil. Pulsa Tab.")),
      el("button", { "aria-label": t("Tancar menú d'usuari", "Cerrar menú de usuario"), onclick: () => dialog.remove() }, "×"),
      el("div", {},
        el("header", {}, el("h2", {}, t("Menú d'usuari", "Menú de usuario")), el("div", {}, el("span", {}, nasty(S.person!))),
          ward ? el("div", {}, el("div", {}, el("div", {}, t("Consultant", "Consultando a")), el("div", {}, person())), el("button", { "aria-label": t("(Canviar de perfil)", "(Cambiar de perfil)") }, t("(Canviar de perfil)", "(Cambiar de perfil)"))) : null),
        el("nav", { "aria-label": t("Navegació de perfil", "Navegación de perfil") }, el("ul", {}, ...[t("Dades personals", "Datos personales"), ...(s.older ? [t("Notificacions rebudes", "Notificaciones recibidas")] : [])].map((label, i) => el("li", {}, el("a", { "aria-label": label, onclick: () => { if (i) { dialog.remove(); go("/llistat-notificacions"); } } }, el("div", {}, el("span", {}, label))))))),
        el("a", { "aria-label": t("Tancar sessió", "Cerrar sesión"), onclick: () => { track("logout"); askLogout(); } }, el("div", {}, el("span", {}, t("Tancar sessió", "Cerrar sesión")))))) as HTMLDialogElement;
    document.body.append(dialog);
  }

  /** The frame around every page, as "sanite inspect" showed it on the real site. */
  function shell() {
    const link = (label: string, to = path()) => el("div", { role: "link", "aria-label": label, onclick: () => go(to) }, el("span", {}), el("p", {}, label));
    document.body.replaceChildren(el("main", {}, el("div", {}, el("section", {},
      el("a", {}, t("Saltar al contingut principal", "Saltar al contenido principal")),
      el("section", {},
        el("header", {}, el("div", {}, el("button", { "aria-label": "Idioma" }), s.bell && !s.older ? el("button", { "aria-label": s.noticeTrick === "lost" || (s.unread && s.notifications) ? t("Tens notificacions pendents de llegir.", "Tienes notificaciones pendientes de leer.") : t("No tens notificacions pendents de llegir.", "No tienes notificaciones pendientes de leer."), onclick: () => go(s.noticeTrick === "elsewhere" ? "/home" : "/llistat-notificacions") }, el("span", {}, "•")) : null, el("span", {}, el("button", { "aria-label": t("Obrir el menú de perfil", "Abrir el menú de perfil"), onclick: menu })))),
        el("nav", {}, link(t("Inici", "Inicio")), link(t("Medicació", "Medicación")), link(t("Cites i agenda", "Citas y agenda"), "/cites-agenda"))),
      el("section", {}, el("div", { id: "Layout", role: "region", "aria-label": t("Contingut principal", "Contenido principal") })),
      el("div", { role: "status" }), el("section", {}, el("p", {}, "Peu de pàgina"), el("a", { href: "#" }, "Contacte"))))));
    if (s.captcha) document.body.append(el("iframe", { src: "/captcha-check", width: "200", height: "80" }));
    if (s.dialog) {
      const notice = el("dialog", { open: "" }, el("h2", {}, "Avís legal nou"), el("button", { onclick: () => track("accept") }, "Acceptar"));
      document.body.append(notice);
      // The invented user closes it when the test says so.
      const timer = setInterval(async () => { if (!(await (await fetch("/scenario")).json()).dialog) { clearInterval(timer); notice.remove(); } }, 100);
    }
    if (s.extraSecrets) document.body.append(el("div", { id: S.attribute, title: S.attribute, class: S.attribute, "aria-label": S.attribute, role: S.attribute, "data-x": S.attribute },
      el("a", { href: `/v2/x?token=${S.token}` }, S.heading!), el("x-pipkin-quillfeather", {}, S.child!), el("img", { alt: S.attribute, src: `/i?${S.api}` }), el("input", { value: S.password, placeholder: S.attribute })));
    return document.getElementById("Layout")!;
  }

  const card = (name: string, badge: string, validity: Node, onclick: () => void) =>
    el("button", { type: "button", "aria-label": `${badge}. ${name}`, onclick }, el("div", { id: "binary-card-badge" }, el("div", { "aria-hidden": "true" }), el("p", {}, badge)),
      el("div", {}, el("div", {}, el("h3", {}, name), el("p", {}, validity)), el("div", { "aria-hidden": "true" }, "›")));
  const names = () => [S.medA!, S.medB!, "INVENTAMOL 5", "FICTICINA 9", "IMAGINOL 1"].map(nasty);

  async function medList(root: HTMLElement, me: number) {
    const head = () => [el("h1", {}, s.brokenTitle ? "Una altra cosa" : t("Medicació", "Medicación")), el("p", {}, t("Consulta els medicaments.", "Consulta los medicamentos."))];
    const empty = () => el("div", {}, el("h1", {}, s.emptyText ?? t("Ara mateix no consta cap medicament ni producte sanitari prescrit. Si creus que n’hi hauria d’haver algun, contacta amb el teu professional de salut.", "Actualmente no consta ningún medicamento ni producto sanitario prescrito. Si crees que debería haber alguno, contacta con tu profesional de salud.")));
    // The real page does this too: "nothing prescribed" is on screen while the list is still on its way.
    if (s.staleEmpty && !cached) root.replaceChildren(...head(), empty());
    // Coming back to the list shows it at once, from memory.
    if (!cached) { await new Promise((r) => setTimeout(r, s.quiet)); await wait(s.delay); }
    if (me !== run) return;
    cached = true;
    if (s.error) return root.replaceChildren(...head(), el("div", { role: "alert" }, el("p", {}, t("S'ha produït un error a l'hora de carregar la teva medicació. Si us plau, torna-ho a provar més tard.", "Se ha producido un error al cargar tu medicación. Por favor, inténtalo de nuevo más tarde."))));
    const open = (i: number) => () => { track(`card ${i}`); go(`/medicacio/medicacio-detall?id=${S.token}${i}`, { i }); };
    const make = (from: number, count: number) => Array.from({ length: count }, (_, k) => {
      const i = from + k;
      const changed = s.listChangesAt !== null && details >= s.listChangesAt ? " NOU" : "";
      return card(names()[i]! + changed, s.oddBadge ? "Novetat" : i === 1 ? t("Disponible en 12 dies", "Disponible en 12 días") : t("Ja disponible", "Ya disponible"), el("span", {}, el("span", {}, t("Vigència:", "Vigencia:")), el("br"), "Del 01/02/2031 al 03/04/2032", ...(s.itemTrick === "card says more" ? [el("p", {}, "Suspesa pel metge")] : [])), open(i));
    });
    if (s.inParts && !partly) {
      partly = true;
      root.replaceChildren(...head(), el("div", {}, el("h2", {}, t("Medicació vigent", "Medicación vigente")), el("div", {}, ...make(0, 1))));
      await wait(1000);
      if (me !== run) return;
    }
    root.replaceChildren(...head(),
      ...(s.earlyCard ? [card("SORPRESINA", "Ja disponible", el("span", {}, "Vigència: sempre"), () => {})] : []),
      ...(s.filter ? [el("p", {}, t("Mostrant resultats des de 01/01/2031 fins a 02/02/2031", "Mostrando resultados desde 01/01/2031 hasta 02/02/2031"))] : []),
      ...(s.meds + s.asNeeded ? [
        ...(s.meds ? [el("div", {}, el("h2", {}, t("Medicació vigent", "Medicación vigente")), el("div", {}, ...make(0, s.meds), ...(s.oddCard ? [el("button", {}, el("h4", {}, "SORPRESINA"))] : [])))] : []),
        ...(s.asNeeded ? [el("div", {}, el("h2", {}, t("Medicació vigent en cas de necessitat", "Medicación vigente en caso de necesidad")), el("div", {}, ...make(s.meds, s.asNeeded)))] : []),
      ] : [empty()]),
      ...(s.itemTrick === "hospital" ? [el("div", {}, el("h2", {}, "Medicació hospitalària"), el("ul", {}, el("li", {}, el("h3", {}, "HOSPITALINA 20 MG"), el("p", {}, "Vigència: Del 01/01/2031"))))] : []),
      ...(s.unknownSection ? [el("div", {}, el("h2", {}, S.heading!), card("SORPRESINA", "?", el("span", {}, ""), () => {}))] : []),
      ...(s.counter ? [el("p", {}, t("S'han trobat un total de 12 resultats. Mostrant de l'1 al 1", "Se han encontrado un total de 12 resultados. Mostrando del 1 al 1"))] : []),
      ...(s.pager ? [el("nav", { "aria-label": t("Paginació", "Paginación") }, el("button", {}, "2"), el("button", { onclick: () => track("next") }, t("Següent", "Siguiente")))] : []),
      el("div", {}, el("h2", {}, t("Pla de medicació", "Plan de medicación")), el("button", { onclick: () => track("PLAN") }, "Consultar")),
      el("div", {}, el("h2", {}, t("Medicació anterior", "Medicación anterior")), el("a", { "aria-label": "Consultar", tabindex: "0", onclick: () => go("/medicacio/historial") }, "Consultar")));
  }

  const row = (label: string, value: string) => el("li", {}, el("p", {}, label), el("p", {}, ...value.split("\n").flatMap((v, i) => (i ? [el("br"), v] : [v]))));
  function accordion(title: string, content: () => Node[]) {
    const panel = el("div", {});
    const button = el("button", { "aria-expanded": "false", onclick: () => {
      const open = button.getAttribute("aria-expanded") === "true";
      button.setAttribute("aria-expanded", String(!open));
      panel.replaceChildren(...(open ? [] : content()));
    } }, el("div", {}, el("h1", {}, title)));
    return el("div", {}, el("div", {}, el("div", {}, button), panel));
  }

  async function medDetail(root: HTMLElement, me: number) {
    const i = history.state?.i ?? 0;
    await wait(s.delay);
    if (me !== run) return;
    const back = el("button", { onclick: () => history.back() }, t("Tornar", "Volver"));
    if (s.detailError) return root.replaceChildren(back, el("div", { role: "alert" }, el("p", {}, t("S'ha produït un error a l'hora de carregar la teva medicació. Si us plau, torna-ho a provar més tard.", ""))));
    if (s.itemTrick === "late dispensing" && i === 0) setTimeout(() => root.querySelectorAll("section")[1]!.append(accordion("Última dispensació", () => [el("ul", {}, row("Dia en què es va recollir", "05/06/2031"))])), 1_500);
    root.replaceChildren(back, el("section", {}, el("h1", {}, s.wrongDetail ? "UN ALTRE MEDICAMENT" : names()[i]!), el("div", {}, el("p", {}, "x"))),
      ...(s.expiredBanner ? [el("div", { role: "alert" }, el("p", {}, t("Avís: la sessió ha caducat per inactivitat. Torna a identificar-te per continuar.", "Aviso: la sesión ha caducado por inactividad. Vuelve a identificarte para continuar.")))] : []),
      ...(i === 1 ? [el("div", { role: "alert" }, el("p", {}, t("Requereix validació.", "Requiere validación.")))] : []),
      el("section", {},
        accordion(t("Què és", "Qué es"), () => [el("ul", {}, row(t("Nom complet", "Nombre completo"), names()[i]!), ...(s.missingRow ? [] : [row(t("Principi actiu", "Principio activo"), S.ingredient!)]), ...(s.repeatedRow ? [row(t("Principi actiu", "Principio activo"), "Un altre")] : []), row("Format", "Càpsula"),
          row(t("Durada del tractament", "Duración del tratamiento"), "99 dies"), row(t("Vigència de la prescripció", "Vigencia de la prescripción"), "01/02/2031 - 03/04/2032"))]),
        accordion(t("Com es pren", "Cómo se toma"), () => [el("div", {}, el("ul", {}, row(t("Dosi i freqüència", "Dosis y frecuencia"), S.dose!), row(t("Administració", "Administración"), "Vía oral"), row(t("Comentaris", "Comentarios"), `${S.comment}\nSegona línia`), ...(s.itemTrick === "other row" ? [row("Instruccions especials", "x")] : [])), ...(s.itemTrick === "loose text" ? [el("p", {}, "x")] : []),
          i === 0 ? el("ul", {}, ...["Esmorzar", "Dinar"].map((m, k) => el("li", {}, el(s.itemTrick === "other meals" ? "span" : "img", { alt: "icon" }), el("span", {}, m), el("span", {}, k ? "-" : "1,5")))) : null)]),
        accordion(t("Professional que l'ha prescrit", "Profesional que lo ha prescrito"), () => [el("ul", {}, row(t("Nom complet", "Nombre completo"), S.doctor!), row(t("Especialitat", "Especialidad"), "Zimbrologia"), row(t("Centre", "Centro"), S.centre!))]),
        ...(s.itemTrick === "other part" ? [accordion("Avisos de seguretat", () => [el("p", {}, "x")])] : []),
        ...(i === 0 && s.itemTrick !== "late dispensing" ? [accordion(t("Última dispensació", "Última dispensación"), () => [el("ul", {}, row(t("Nom del medicament o producte sanitari ", "Nombre del medicamento o producto sanitario"), names()[0]!), row(t("Dia en què es va recollir", "Dia en que se recogió"), "05/06/2031"), row(t("Farmàcia o lloc de dispensació", "Farmacia o lugar de dispensación"), S.pharmacy!))])] : [])));
  }

  const visits = () => {
    const usual = Array.from({ length: s.appointments }, (_, i) => ({ date: s.undated && !i ? "" : `Dilluns ${i + 5} de maig, 2031`, time: s.undated && !i ? "-" : `0${i + 8}:15h`, phone: i === 1 }));
    // Like LMS, the tab can keep an older copy.
    const booked: [string, string][] = s.staleAgenda ? JSON.parse(sessionStorage.agenda ?? "[]") : s.booked;
    sessionStorage.agenda = JSON.stringify(booked);
    const words = (day: string) => new Intl.DateTimeFormat(s.lang, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(day)).replace(",", "").replace(/^./, (c) => c.toUpperCase()).replace(/^(\S+) (\d+) (.*)$/, `$1 $2 $3, ${day.slice(0, 4)}`);
    return [...usual, ...booked.map(([day, time]) => ({ date: words(day), time: `${time}h`, phone: false }))];
  };
  async function agenda(root: HTMLElement, me: number) {
    root.replaceChildren(el("output", { "aria-live": "polite", "aria-busy": "true" }, el("span", {}, t("Carregant les dades de la cita", "Cargando"))));
    // LMS asks again after a second if the first answer is "not ready yet".
    if (s.quiet) { await wait(50); await new Promise((r) => setTimeout(r, s.quiet)); }
    await wait(s.delay);
    if (me !== run) return;
    if (s.leaveAfter !== null) setTimeout(() => { location.href = `http://localhost:${PORT}/login?stay`; }, s.leaveAfter);
    if (s.lateSwap) sessionStorage.ward = "1";
    const head = [el("h1", {}, "Agenda"), el("p", {}, t("Consulta les cites que tens programades per a visites i proves diagnòstiques. És possible que no es mostrin totes ja que els centres sanitaris s'estan incorporant progressivament a l'agenda.", "Consulta las citas que tienes programadas para visitas y pruebas diagnósticas. Es posible que no se muestren todas ya que los centros sanitarios se están incorporando progresivamente a la agenda.")),
      s.booking && !s.older ? el("button", { onclick: () => { track("request"); go("/cites-agenda/solicitud"); } }, t("Sol·licitar cita d'atenció primària", "Solicitar cita de atención primaria")) : null].filter((k) => k !== null);
    if (s.error) return root.replaceChildren(...head, el("div", { role: "alert" }, el("p", {}, t("No s’han pogut carregar les cites per un error tècnic. La disponibilitat de cites no es pot confirmar en aquest moment.", ""))));
    const past = el("section", {}, el("h2", {}, t("Cites anteriors", "Citas anteriores")), ...(s.pastLink ? [el("a", { href: "/v2/cites-agenda/agenda/cites-anteriors", onclick: (e: Event) => { e.preventDefault(); setTimeout(() => go("/cites-agenda/agenda/cites-anteriors"), s.slowLink); } }, t("Veure cites anteriors", "Ver citas anteriores"))] : []));
    if (s.pastLate) setTimeout(() => root.append(past), s.pastLate);
    root.replaceChildren(...head, ...(s.pager ? [el("button", {}, t("Següent", "Siguiente"))] : []), ...(visits().length ? [el("h2", {}, t("Properes cites", "Próximas citas")), ...(s.action ? [el("button", { onclick: () => track("CANCEL VISIT") }, el("h3", {}, "Anul·lar la cita")), el("button", { onclick: () => track("CANCEL VISIT") }, el("h3", {}), el("p", {}, "Anul·lar la cita"))] : []), el("div", {}, ...visits().map((v, i) =>
      el("div", {}, el("ul", { "aria-label": "Lista de navegación" }, el("li", {}, el("button", { type: "button", onclick: () => { track(`visit ${i}`); go("/cites-agenda/agenda/detall-cita", { i }); } },
        el("div", {}, el("h3", {}, v.date ? `${v.date} · ${v.time}` : ""), el("div", {}, el("p", {}, v.phone ? "Telefònica" : "Presencial")), el("h3", {}, s.title ?? nasty(S.visit!)), el("p", {}, s.title ?? "Servei de zimbre"), /noplace$|dash$/.test(s.itemTrick) ? "" : el("p", {}, s.itemTrick === "visit phone unknown" ? "La visita es farà al telèfon que el centre té registrat." : S.centre!), ...(s.itemTrick === "card says more" || s.itemTrick.startsWith("visit cancelled") ? [el("p", {}, "Anul·lada pel centre")] : []))))))))]
      : [el("div", {}, el("p", {}, s.older ? t("No consta cap cita registrada.", "No consta ninguna cita registrada.") : t("Actualment no tens cap cita pendent.", "Actualmente no tienes ninguna cita pendiente.")))]),
      s.unknownSection ? el("section", {}, el("h2", {}, S.heading!)) : "", s.pastTrick === "bare link" ? past.lastElementChild! : s.pastTrick === "message" ? el("div", { role: "alert" }, el("p", {}, "No s'han pogut carregar totes les cites.")) : s.older || s.pastLate ? "" : past);
  }

  async function visit(root: HTMLElement, me: number) {
    const i = history.state?.i ?? 0;
    root.replaceChildren(el("output", { "aria-busy": "true" }, "..."));
    await wait(s.delay);
    if (me !== run) return;
    const v = visits()[i]!;
    const attached = () => el("div", {}, el("label", {}, "Document adjunt_01.pdf"), el("button", { "aria-label": "Descarregar document adjunt: Document adjunt_01.pdf", onclick: () => track("DOWNLOAD") }, "Descarregar"));
    if (s.itemTrick === "late place") setTimeout(() => { for (const h of root.querySelectorAll("h3")) if (h.textContent === "Lloc") h.nextElementSibling!.textContent = S.address!; }, 700);
    if (s.itemTrick.startsWith("late")) setTimeout(() => root.querySelector("#notes")?.append(...(s.itemTrick.endsWith("attachment") ? [attached()] : [])), 1_000);
    const f = (label: string, value: string) => el("div", {}, el("h3", {}, label), el("p", {}, value));
    root.replaceChildren(el("p", {}, t("Detall de la cita", "Detalle de la cita")), el("h1", {}, s.untitled ? t("Detall de la cita", "Detalle de la cita") : s.title ?? nasty(S.visit!)), s.itemTrick === "visit heading" ? el("div", {}, el("h3", {}, "Anul·lada pel centre")) : "", s.itemTrick === "visit above" ? el("p", {}, "Anul·lada pel centre") : "", s.itemTrick === "visit status" ? el("div", { role: "status" }, el("p", {}, "Vine en dejú")) : "", el("h2", { class: "sr" }, t("Informació principal de la cita", "Información principal de la cita")),
      el("div", {}, el("div", {}, el("p", {}, v.phone ? "Telefònica" : "Presencial")), s.itemTrick === "visit span" ? el("div", {}, el("span", {}, "Anul·lada pel centre")) : "", f(t("Data", "Fecha"), s.wrongDetail ? "Diumenge 1 de juny, 2031" : v.date), f("Hora", v.phone ? `${v.time} (Hora orientativa)` : v.time), (s.itemTrick.endsWith("noplace") || s.itemTrick === "visit phone unknown") ? "" : v.phone ? f(t("Telèfon de contacte", "Teléfono de contacto"), "+00 000 111") : f(t("Lloc", "Lugar"), s.itemTrick === "late place" || s.itemTrick.endsWith("dash") ? "-" : S.address!), ...(s.itemTrick === "two places" ? [f("Lloc", "Un altre edifici 7, planta 2")] : [])),
      el("div", {}, s.itemTrick === "visit box" ? el("div", {}, el("p", {}, "Vine en dejú 8 hores")) : "", f(t("Servei", "Servicio"), s.title ?? "Servei de zimbre"), ...(s.missingRow ? [] : [f(t("Professional", "Profesional"), S.professional!)]), ...(s.itemTrick === "attachment" ? [f("Altres participants", "2 persones més")] : []), ...(i === 0 ? [s.itemTrick.endsWith("only attachment") ? el("div", { id: "notes" }, el("h3", {}, "Observacions"), s.itemTrick === "only attachment" ? attached() : null) : el("div", { id: "notes" }, el("h3", {}, t("Observacions", "Observaciones")), el("p", {}, S.notes!), ...(s.itemTrick === "attachment" ? [attached()] : []), ...(s.itemTrick === "two paragraphs" ? [el("p", {}, "Vine en dejú 8 hores")] : []))] : [])),
      s.itemTrick === "other part" ? el("div", {}, el("h2", {}, "Preparació de la prova"), el("p", {}, "x")) : "",
      el("section", {}, el("h2", {}, t("Accions relacionades amb aquesta cita", "Acciones relacionadas con esta cita")), el("button", { onclick: () => track("CANCEL VISIT") }, t("Anul·lar la cita", "Anular la cita"))),
      el("div", {}, el("p", {}, t("Per modificar la cita, contacta amb el centre.", "")), el("div", {}, el("p", {}, t("Telèfon de contacte", "Teléfono de contacto")), el("p", {}, "+00 000 222")), el("div", {}, el("p", {}, t("Centre que ha programat la cita", "Centro que te ha programado la cita")), el("p", {}, S.centre!))));
  }

  /** Fetches the document and saves it, step by step as LMS's own code does. */
  async function save(title: string) {
    if (s.swapAtFile) sessionStorage.ward = "1";
    if (s.signsOut) {
      history.replaceState(null, "", "/v2/ajuda/entrar");
      setTimeout(() => track(/native code/.test(String(URL.createObjectURL)) ? "page is clean" : "page is still hooked"), 700);
    }
    const answer = await fetch("/document");
    if (!answer.ok) return;
    const bytes = Uint8Array.from(atob(await answer.text()), (c) => c.charCodeAt(0));
    const address = URL.createObjectURL(new Blob([bytes.buffer], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = address; link.download = `${title}_ZIMB0000_20311102.pdf`; link.style.display = "none";
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(address), 6e4);
    track("saved");
  }
  // The filter of the reports. Loading the page again resets it.
  let since = "";
  let shown: Node[] = [];
  const slashed = (ymd: string) => ymd.split("-").reverse().join("/");
  /** LMS's date field: it cannot be typed in. The calendar goes one month at a time, has no weekends, and is in Catalan whatever the language. */
  function dateField(id: string, label: string, value: string, choose: (ymd: string) => void) {
    const box = el("div", {});
    const input = el("input", { id, type: "text", readonly: "", value: slashed(value), placeholder: "dd/mm/aaaa", "aria-haspopup": "dialog", "aria-expanded": "false" });
    const close = () => { box.querySelector('[role="dialog"]')?.remove(); input.setAttribute("aria-expanded", "false"); };
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const draw = (month: Date) => {
      close();
      if (s.laterNotice) document.body.append(el("dialog", { open: "" }, el("h2", {}, "Avís legal nou")));
      input.setAttribute("aria-expanded", "true");
      const move = (n: number) => () => queueMicrotask(() => draw(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + n, 1))));
      const title = new Intl.DateTimeFormat("ca", { month: "long", timeZone: "UTC" }).format(month) + ` ${month.getUTCFullYear()}`;
      const first = new Date(month);
      first.setUTCDate(1 - ((month.getUTCDay() + 6) % 7));
      const weeks: Node[] = [];
      for (const d = first; d < new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1)); )
        weeks.push(el("tr", { role: "row" }, ...Array.from({ length: 7 }, () => {
          const [ymd, inside, weekend] = [iso(d), d.getUTCMonth() === month.getUTCMonth(), d.getUTCDay() % 6 === 0];
          const cell = el("td", { role: "gridcell", "data-ymd": ymd, "aria-selected": String(ymd === value), "aria-disabled": String(!inside || weekend), "aria-label": `Dia ${d.getUTCDate()}${!inside || weekend ? ", deshabilitat" : ""}`,
            ...(inside ? {} : { "data-outside-month": "true", "aria-hidden": "true" }), onclick: () => { if (weekend) return track("weekend"); close(); choose(ymd); } }, el("span", {}, inside ? String(d.getUTCDate()) : ""));
          d.setUTCDate(d.getUTCDate() + 1);
          return cell;
        })));
      box.append(el("div", { role: "dialog", "aria-label": label, "data-testid": "calendar-popover" }, el("div", { role: "group", "aria-label": "Navegació del mes" },
        el("button", { type: "button", "aria-label": "Mes anterior", onclick: move(-1) }), el("div", { "aria-live": "polite" }, title), el("button", { type: "button", "aria-label": "Mes següent", onclick: move(1) })),
        el("table", { role: "grid", "aria-label": `Calendari ${title}` }, el("tbody", {}, ...weeks))));
    };
    input.addEventListener("click", () => (box.querySelector('[role="dialog"]') ? close() : draw(new Date(`${value.slice(0, 7)}-01T00:00:00Z`))));
    box.append(el("div", {}, el("label", { for: id }, label), el("span", {}, input)));
    return box;
  }
  /** 10 to a page. Every page is asked for anew, with a loading sign meanwhile. */
  async function reportList(root: HTMLElement, me: number, at = 1) {
    const button = (label: string, name: string, to: number, off: boolean) => { const b = el("button", { type: "button", "aria-label": label, onclick: () => { track(name); void reportList(root, me, to); } }, "»") as HTMLButtonElement; b.disabled = off; return b; };
    const file = (kind: string, title: string, action: string) => el("div", {}, el("label", { "aria-label": `${kind} - ${title}` }, `${kind} - ${title}`),
      el("div", { tabindex: "-1" }, el("div", {}, el("p", {}, kind), el("div", {}, el("div", { onclick: () => track(action) }, el("a", { "aria-label": `${kind} - ${title}`, onclick: (e: Event) => { e.stopPropagation(); track(`${action} ${title}`); if (action === "Descarregar") void save(title); } }, el("div", {}, el("span", {}, action))))))));
    const changed = since !== "" && since !== s.since;
    since ||= s.since;
    const choose = async (ymd: string) => {
      track(`since ${ymd}`);
      if (s.laterSwap) sessionStorage.ward = "1";
      if (ymd === since) return;
      since = ymd;
      page(...shown); // The new period stands over the old list for a moment.
      await wait(s.lag);
      if (me === run) void reportList(root, me);
    };
    const page = (...kids: Node[]) => (shown = kids, root.replaceChildren(el("main", {}, el("h1", {}, s.brokenTitle ? "Una altra cosa" : t("Informes i resultats", "Informes y resultados")),
      el("div", {}, el("p", {}, t("Consulta i descarrega els teus informes clínics.", "Consulta y descarga tus informes clínicos.")), el("div", { role: "status" }, el("p", {}, t("Recorda que la interpretació.", "Recuerda que la interpretación.")))),
      el("section", { "aria-label": "Filtres d'informes" }, el("div", {}, el("div", {}, dateField("fecha-desde", t("Des de", "Desde"), since, choose), dateField("fecha-hasta", t("Fins a", "Hasta"), "2031-12-24", (ymd) => track(`UNTIL ${ymd}`))), el("button", { role: "combobox" }, t("Tipus d'informe", "Tipo de informe"))),
        el("p", {}, t("Les opcions dels filtres varien segons les dates seleccionades.", "Las opciones de los filtros varía según las fechas seleccionadas."))),
      ...(s.filter ? [] : [el("p", {}, t(`Mostrant resultats des de ${slashed(since)} fins a 24/12/2031`, `Mostrando resultados desde el ${slashed(since)} hasta el 24/12/2031`))]),
      ...kids, el("div", { role: "status" }, el("p", {}, t("Si trobes a faltar algun informe o arxiu d'imatge, posa't en contacte amb el centre on et van atendre.", "Si no encuentras algún informe o archivo de imagen, ponte en contacto con el centro donde te atendieron."))))));
    page(el("div", { role: "progressbar" }));
    await wait(changed ? s.laterDelay ?? s.delay : s.delay);
    if (me !== run) return;
    if (s.lateSwap) sessionStorage.ward = "1";
    if (s.error || (changed && s.laterError)) return page(el("div", { role: "alert" }, el("p", {}, t("Error de comunicació amb el sistema.", "Error de comunicación con el sistema."))));
    const recent = s.reports + (s.newReport && at > 1 ? 1 : 0) + (s.onTop ? 1 : 0);
    const total = recent + (since <= "2020-03-02" ? 2 : 0);
    if (!total) return page(el("div", {}, el("h3", {}, s.emptyText ?? t("Actualment, no consta cap informe clínic ni cap arxiu de prova diagnòstica d'imatge a la teva història clínica.", "Actualmente, no consta ningún informe clínico ni ningún archivo de prueba diagnóstica de imagen en tu historia clínica.")), el("p", {})));
    const last = Math.ceil(total / 10);
    const cards = Array.from({ length: Math.min(10, total - (at - 1) * 10) }, (_, k) => {
      const n = (at - 1) * 10 + k + 1;
      const was = s.onTop ? n - 1 : n;
      const title = s.title ?? nasty(`${S.report} ${s.twins && was === 3 ? 2 : was}`);
      const bare = s.bareReport && n === 2;
      if (s.oddReport && n === 2) return el("div", {}, el("strong", {}, title));
      return el("div", {}, el("div", {}, el("span", {}, bare ? "" : n > recent ? "02/03/2020" : `0${1 + ((s.twins ? 2 : n) % 9)}/11/2031`), el("p", {}, title), el("p", {}, bare ? "" : `${S.centre} - ${S.laboratory}`)),
        el("div", {}, ...(bare ? [] : [file(t("Document", "Documento"), title, "Descarregar")]), ...(n === 3 ? [file(t("Imatge", "Imagen"), title, "Visualitzar")] : [])));
    });
    page(el("div", {}, ...cards), el("div", {}, el("div", {}, button("Primera pàgina", "first", 1, at === 1), button("Pàgina anterior", "previous", at - 1, at === 1), el("p", {}, String(at)), button("Pàgina següent", "next page", at + 1, at === last), button("Última pàgina", "last", last, at === last)),
      ...(s.uncounted ? [] : [el("p", {}, `(Mostrant ${Math.min(at * 10, total)} de ${total})`)])));
  }

  async function render() {
    const me = ++run;
    await load();
    if (me !== run) return;
    document.documentElement.lang = s.lang;
    if (s.itemTrick === "translated") document.documentElement.className = "translated-ltr";
    if (!s.loggedIn) return void (location.href = `http://localhost:${PORT}/login`);
    localStorage.token = S.token!;
    document.cookie = `session=${S.token}`;
    if (me === 1) sessionStorage.ward = s.ward ? "1" : "";
    if (path().startsWith("/acces-homologada/")) {
      // LMS takes its key out of the address, and sends it to the other site from this same tab.
      const { who, lang, used } = Object.fromEntries(new URLSearchParams(location.search));
      const token = location.hash.slice(7);
      history.replaceState(null, "", location.pathname);
      await wait(s.delay);
      if (s.siteTrick === "stuck" || used) return document.body.replaceChildren(el("div", { role: "alert" }, "No s'ha pogut accedir."));
      const hidden = (name: string, value: string) => el("input", { type: "hidden", name, value });
      const form = el("form", { method: "post", action: `http://${s.siteTrick === "other host" ? "altre" : "citasalut"}.localhost:${PORT}/PPM/Access/Homologada` }, hidden("token", token), hidden("who", who!), hidden("lang", lang!)) as HTMLFormElement;
      document.body.replaceChildren(form);
      return form.submit();
    }
    if (s.chooser && path() === "/home") history.replaceState(null, "", "/v2/triar-perfil");
    if (path() === "/triar-perfil") return void fetch("/ready"), document.body.replaceChildren(el("h1", {}, t("A quin espai de salut digital vols entrar?", "¿A qué espacio?")));
    if (path() === "/home") {
      if (s.loginTab && !sessionStorage.opened) { sessionStorage.opened = "1"; window.open(`http://localhost:${PORT}/login?stay`); }
    }
    if (s.byHand && path() !== s.byHand) setTimeout(() => go(s.byHand), 100);
    const root = shell();
    if (/\/(historial|cites-anteriors)$/.test(path())) {
      // Straight to the address, LMS may not know the page yet and shows its login help.
      if (me === 1 || s.laterHelp) return history.replaceState(null, "", "/v2/ajuda/entrar");
      if (s.laterSwap) sessionStorage.ward = "1";
    }
    if (path() === "/llistat-notificacions") {
      if (s.laterSwap) sessionStorage.ward = "1";
      if (s.laterAway) return void (location.href = `http://${s.laterAway === "login" ? "" : "queue."}localhost:${PORT}/login?stay&code=${S.code}`);
    }
    if (path() === "/home") return void fetch("/ready"), root.replaceChildren(el("h1", {}, `Hola ${person()}`));
    if (/detall/.test(path())) {
      details++;
      if (s.swapAt === details) sessionStorage.ward = sessionStorage.ward ? "" : "1";
      if (s.expireAt === details) return void (location.href = `http://localhost:${PORT}/login?stay&code=${S.code}`);
      if (s.queueAt === details) return void (location.href = `http://queue.localhost:${PORT}/?c=${S.code}`);
    }
    if (s.screen === "framed") return root.replaceChildren(el("iframe", { title: "Medicació", src: `/group/cps${path()}?token=${S.token}`, width: "600", height: "400" }));
    if (s.screen === "unknown") return root.replaceChildren(el("h1", {}, S.heading!), el("p", {}, S.medA!));
    if (path() === "/medicacio") return medList(root, me);
    if (path() === "/medicacio/medicacio-detall") return medDetail(root, me);
    if (path() === "/informacio-clinica/informes") return reportList(root, me);
    if (path() === "/cites-agenda/agenda") return agenda(root, me);
    if (path() === "/cites-agenda/agenda/detall-cita") return visit(root, me);
    const more = screens({ S, s, t, nasty, el, wait, go, track, current: () => me === run })[path()];
    if (more) return more(root);
    // What LMS does with an address that this account does not have.
    history.replaceState(null, "", "/v2/ajuda/entrar");
  }
  void render();
}
