// An invented stand-in for "Programació per motius", the older booking site that La Meva Salut opens for some centres. Every person, visit and hour is made up.
// Its words and order follow its public manual (March 2022), its ids and classes its public styles, its calendar jQuery UI (December 2026).
// Nobody could look behind its login. So what the manual leaves open is drawn in three ways ("siteLook"), and the tool has to manage with each.

export interface Site {
  /** How rows, hours, buttons and the person's name look. */ siteLook: 1 | 2 | 3;
  /** Free hours by day. One is a Saturday. */ siteFree: Record<string, string[]>;
  /** Its own list of visits, as [day, hour, reason]. LMS's agenda does not have them. */ siteVisits: [string, string, string][]; /** One more, by phone, without an hour. */ sitePhone: boolean;
  /** What goes wrong: before the site opens, on its first page, behind a reason, on the page with the calendar, and after the last button. */
  siteTrick: "" | "no app" | "app error" | "late app" | "no tab" | "stuck" | "other host" | "queue" | "signed off" | "blank" | "slow" | "popup" | "check" | "translated" | "fewer"
    | "other words" | "see or cancel" | "no visits button" | "late words" | "late first" | "in between" | "wrong alike" | "hidden" | "late list" | "slow list" | "unread days" | "offers" | "no name already"
    | "error page" | "questions" | "wrong reason" | "already" | "other name" | "no name" | "unknown field" | "two buttons" | "late already" | "deaf day" | "deaf hour" | "no list"
    | "asks" | "stays" | "send error" | "confirm" | "own tab" | "only own tab" | "slow hours" | "later hours" | "sibling" | "early" | "other form" | "same title" | "notice" | "other list" | "busy first" | "odd hours" | "very late" | "auto month" | "no mark" | "only marked" | "twice" | "short box" | "cuts" | "form again" | "sent meanwhile"
    | "cancel dead" | "cancel refused" | "cancel asks why" | "cancel other hour" | "cancel confirm" | "cancel error" | "cancel hangs" | "cancel loses" | "cancel empty" | "cancel line" | "cancel all" | "cancel done" | "cancel undated" | "cancel says not" | "cancel link" | "cancel too late" | "list with name" | "list with hello" | "asks later";
  /** What the invented person does by hand on the page with the calendar. */
  siteUser: "" | "writes" | "starts to write" | "sends" | "other hour" | "other day" | "leaves" | "closes" | "answers";
}
export const SITE: Site = { siteLook: 1, siteFree: { "2033-01-04": ["09:30", "10:10"], "2033-01-07": ["12:00"], "2033-01-08": ["10:00"], "2033-02-02": ["11:20", "16:45"] }, siteVisits: [], sitePhone: true, siteTrick: "", siteUser: "" };

/** One page of the site, whole, as its server sends it. */
export const sitePage = (secret: object, scenario: object, lang: string) => `<!doctype html><html lang="${lang}"><meta charset="utf-8"><title>Cites</title>
<body class="notranslate" translate="no"><header id="header"><nav class="header navbar"><div class="container"><button class="dropdown-toggle cultureSwitcher">Català</button><a href="/PPM/Access/Logoff">Desconnectar</a></div></nav></header>
<div class="container"><main role="main" class="pb-3"></main></div>
<div class="loader-container" id="demanar-cita-loader" style="display:none"><div class="loader">◌</div></div><div class="loader-container" id="anulacion-cita-loader" style="display:none"><div class="loader">◌</div></div><div id="overlay-back"></div><div id="msgContainer" class="msg-error popup" style="display:none">x</div>
<script>var SECRET=${JSON.stringify(secret)},s=${JSON.stringify(scenario)};(${site.toString()})()</script>`;

/** Runs in the browser. */
function site(this: void) {
  const { SECRET: S, s } = globalThis as unknown as { SECRET: Record<string, string>; s: any };
  const { siteLook: look, siteTrick: trick } = s;
  const [, , lang, page] = location.pathname.split("/");
  const t = (ca: string, es: string) => (lang === "ca" ? ca : es);
  const el = (tag: string, props: Record<string, any> = {}, ...kids: (Node | string)[]) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (k === "onclick") node.addEventListener("click", v); else node.setAttribute(k, v);
    node.append(...kids);
    return node;
  };
  const wait = (ms: number) => fetch(`/data?ms=${ms}`, { cache: "no-store" }); // Else Chrome lets a second one of the same length wait for the first.
  const track = (name: string) => fetch(`/click?name=${encodeURIComponent(name)}`);
  const go = async (name: string, to: string) => { await track(name); location.href = to; };
  const at = (to: string) => `/PPM/${lang}/${to}`;
  const main = document.querySelector("main")!;
  const show = (id: string, on: boolean) => { document.getElementById(id)!.style.display = on ? "block" : "none"; };
  const loader = (on: boolean) => show("demanar-cita-loader", on);
  const words = (day: string) => new Intl.DateTimeFormat(lang, { weekday: "long", day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(day)).replace(/ del (\d{4})$/, " de $1").replace(/^./, (c) => c.toUpperCase());

  /** Its name for a reason in both languages, and what is behind it: a day and an hour, the same after a text of the patient, or something else. */
  const REASONS: [string, string, "slots" | "write" | "other"][] = [
    ["Dubtes sobre tractament o medicació", "Dudas sobre tratamiento o medicación", "other"],
    ["Seguiment d'un problema de salut crònic", "Seguimiento de un problema de salud crónico", "write"],
    ["Vacunació", "Vacunación", "other"],
    ["Cura d'una ferida o nafra", "Cura de una herida o llaga", "write"],
    ["Administració de medicació injectable", "Administración de medicación inyectable", "write"],
    ["Per altres motius, explica'ns breument què necessites", "Por otros motivos, explícanos brevemente qué necesitas", "other"],
    ["Cita amb el/la treballador/a social", "Cita con el/la trabajador/a social", "slots"],
    ["Cita amb l'odontòleg/òloga", "Cita con el/la odontólogo/a", "slots"],
    ["Cita amb la llevadora", "Cita con la comadrona", "other"],
    ["Consulta no presencial amb el/la infermer/a", "Consulta no presencial con el/la enfermero/a", "other"],
    ["Consulta no presencial amb el/la metge/ssa de família", "Consulta no presencial con el/la médico/a de familia", "other"],
    ["Visita presencial amb el/la metge/ssa de família", "Visita presencial con el/la médico/a de familia", "write"],
    ["Visita presencial amb el/la infermer/a", "Visita presencial con el/la enfermero/a", "write"],
    ["Sol·licitud de la baixa", "Solicitud de la baja", "other"],
    ["Còpia del pla de medicació", "Copia del plan de medicación", "other"],
  ];
  /** The same reasons as newer pages of CatSalut call them. Or two reasons for the same professional, and one opens the page of the other. */
  const NEWER: Record<number, [string, string]> = trick === "wrong alike" ? { 6: ["Cita amb infermeria", "Cita con enfermería"] } : trick !== "other words" ? {} : { 6: ["Cita amb treball social", "Cita con trabajo social"], 7: ["Cita amb odontologia", "Cita con odontología"], 11: ["Cita amb medicina de família", "Cita con medicina de familia"], 12: ["Demanar visita amb infermeria", "Pedir visita con enfermería"] };
  const named = (reason: (typeof REASONS)[number]) => { const [ca, es] = NEWER[REASONS.indexOf(reason)] ?? reason; return t(ca, es); };

  function row(reason: (typeof REASONS)[number]) {
    const title = named(reason);
    const open = (e: Event) => { e.preventDefault(); void go(reason[2] === "other" ? `SITE ${title}` : `site ${title}`, at(`Motiu?n=${REASONS.indexOf(reason)}`)); };
    // The cards of the last block have two lines.
    const text = el("div", {}, ...title.split(/(?<=^(?:Visita|Consulta no) presencial) /).flatMap((part, i) => (i ? [el("br"), part] : [part])));
    if (reason === REASONS[5]) text.append(el("br"), el("small", {}, t("Et donarem resposta en 24-48 h.", "Te daremos respuesta en 24-48 h.")), " ", el("small", {}, t("En cas d'emergència, truca al 061 o al 112.", "En caso de emergencia, llama al 061 o al 112.")));
    if (look === 1) return el("a", { href: "#", class: "row", onclick: open }, text, el("img", { alt: "" }));
    if (look === 2) return el("div", { class: "boxBorderBottom" }, text, el("div", {}, el("a", { href: "#", id: "solicitarCita", onclick: open }, el("img", { alt: "" }))));
    return el("div", { class: "boxBorderBottom", onclick: open }, text, el("i", {}));
  }
  function first() {
    const label = trick === "other words" ? t("Gestiona les teves cites", "Gestiona tus citas") : t(look === 3 ? "Verure las teves cites" : "Veure les teves cites", "Ver tus citas");
    const visits = async (e: Event) => {
      e.preventDefault();
      // The first page stays for a while, and only its button says that something is on its way.
      if (trick === "slow list") { (e.currentTarget as HTMLElement).textContent = "Un moment"; await wait(4_000); }
      void go("site visits", at("Cites"));
    };
    /** The way to the visits is a row like those of the reasons, whose words and id speak of cancelling too. */
    const cancels = t("Consulta o anul·la les teves cites", "Consulta o anula tus citas");
    const inRow = trick !== "see or cancel" ? [] : [look === 1 ? el("a", { href: "#", id: "consultaAnulacio", onclick: visits }, cancels) : look === 2
      ? el("div", {}, el("div", {}, cancels), el("div", {}, el("a", { href: "#", id: "consultaAnulacio", "aria-label": cancels, onclick: visits }, el("img", { alt: "" })))) : el("div", { style: "cursor:pointer", onclick: visits }, cancels, el("i", {}))];
    const block = (title: string, from: number, to: number) => el("div", { class: "box" }, el("span", {}, title), el("p", {}, t("Selecciona una de les següents opcions:", "Selecciona una de las siguientes opciones:")), el("div", trick === "hidden" ? { style: "display:none" } : {}, ...REASONS.slice(from, to).filter(([ca]) => trick !== "fewer" || !/odont/.test(ca)).map(row)));
    main.replaceChildren(el("div", {}, el("span", { class: "page-title" }, t("Cites, consultes i gestions", "Citas, consultas y gestiones")), ["no visits button", "see or cancel"].includes(trick) ? el("a", { href: "#", onclick: () => track("SITE HELP") }, t("Ajuda amb les cites", "Ayuda con las citas")) : look === 1 ? el("button", { class: "button-gestio-cites-sm", onclick: visits }, label) : look === 2 ? el("a", { href: "#", onclick: visits }, label) : el("input", { type: "button", value: label, onclick: visits })),
      el("div", { class: "warningBoxYellow-xsm" }, look === 2 ? "Tancat el 24 de desembre" : "Campanya de vacunació: a partir del 13 d'octubre pots demanar cita al teu centre, de 8:00 a 20:00 h."), el("span", {}, t("Motius", "Motivos")), ...inRow, block(t("Cites i consultes", "Citas y consultas"), 0, 6), block(t("Baixa laboral", "Baja laboral"), 13, 15), block(t("Altres motius i gestions", "Otros motivos y gestiones"), 6, 9),
      el("span", {}, t("Si no trobes el teu motiu, selecciona \"cita amb el teu professional sanitari\".", "Si no encuentras tu motivo, selecciona \"cita con tu profesional sanitario\".")), block("", 9, 13));
    // Something to press that never stays the same.
    if (look === 3) { const clock = el("button", { type: "button", onclick: () => track("SITE CLOCK") }, "0"); main.append(clock); setInterval(() => { clock.textContent = String(Number(clock.textContent) + 1); }, 200); }
  }

  const name = document.cookie.includes("who=child") || trick === "other name" ? S.child! : S.person!;
  function data() {
    const [given, ...family] = name.split(" ");
    const called = trick === "sibling" ? `${family.join(" ")}, X.` : look === 1 ? name : look === 2 ? `${family.join(" ")}, ${given}`.toUpperCase() : `${given} ${family[0]}`;
    const rows: [string, (Node | string)[]][] = [...(trick.startsWith("no name") ? [] : [[t("Nom", "Nombre"), [called]] as [string, string[]]]), ["CIP", [S.cip!]], [t("Centre", "Centro"), [S.centre!, el("br"), S.address!]], [t("Horari", "Horario"), ["8:00 - 20:00 h"]]];
    return el("div", { class: "box" }, el("div", {}, t("Les meves dades", "Mis datos")), look === 2
      ? el("table", {}, ...rows.map(([label, value]) => el("tr", {}, el("td", {}, label), el("td", {}, ...value))))
      : el("div", {}, ...rows.map(([label, value]) => (look === 1 ? el("div", {}, el("div", {}, label), el("div", {}, ...value)) : el("p", {}, `${label}: `, ...value)))));
  }

  const reason = REASONS[Number(new URLSearchParams(location.search).get("n"))]!;
  const title = named(trick === "wrong reason" ? REASONS[3]! : trick === "wrong alike" ? REASONS[12]! : reason);
  const popup = (...kids: Node[]) => document.body.append(el("div", { class: "popup-confirm-xsm" }, ...kids));
  const head = (more: string) => el("div", {}, el("div", {}, el("span", {}, title)), el("div", {}, el("span", {}, more)));
  /** Cancelling: the manual shows the button and what comes after it, not what comes between. So one look asks nothing, and two ask in their own way. */
  const cancel = async (day: string, time: string, card: () => HTMLElement) => {
    await track("SITE CANCEL");
    const does = async () => {
      await track(`cancel ${day} ${time}`.trim());
      if (trick === "cancel dead") return;
      if (["cancel empty", "cancel line", "cancel says not", "cancel too late"].includes(trick)) return void (localStorage.pressed = "1");
      if (trick === "cancel error") return void (location.href = "/PPM/ErrorHandler/General");
      show("anulacion-cita-loader", true);
      await wait(trick === "cancel hangs" ? 60_000 : s.sendDelay);
      if (trick !== "cancel refused") await fetch(`/site-cancel?day=${day}&time=${time}`);
      show("anulacion-cita-loader", false);
      card().replaceChildren(el("div", { class: "propostaVisitaInfoKO" }, el("b", {}, t("Cita anul·lada", "Cita anulada")), el("div", {}, t(`La teva cita programada per al ${words(day).toLowerCase()} s'ha anul·lat.`, `Tu cita programada para el ${words(day).toLowerCase()} se ha anulado.`))));
    };
    if (trick === "cancel confirm") return void (confirm("Segur?") && (await does()));
    if (trick === "cancel done") {
      await fetch(`/site-cancel?day=${day}&time=${time}`);
      return popup(el("p", {}, "La teva cita s'ha anul·lat correctament."), el("button", {}, "Acceptar"));
    }
    if (trick === "cancel link") return popup(el("p", {}, "Segur que vols anul·lar la cita?"), el("a", { href: "#" }, "S'anul·laran totes les cites de la sèrie"), el("button", {}, "Tornar"), el("button", { onclick: () => track("SITE ALL") }, "Acceptar"));
    if (trick === "cancel all") return popup(el("p", {}, "Aquesta cita forma part d'una sèrie. Vols anul·lar totes les cites de la sèrie?"), el("button", {}, "Tornar"), el("button", { onclick: () => track("SITE ALL") }, "Acceptar"));
    if (look === 2 && !trick.startsWith("cancel")) return does();
    const layer = el("div", { class: "popup-confirm-xxsm" }, el("p", {}, t(`Segur que vols anul·lar la cita${trick === "cancel other hour" ? " de les 08:05 h" : ""}?`, `¿Seguro que quieres anular la cita${trick === "cancel other hour" ? " de las 08:05 h" : ""}?`)), ...(trick === "cancel asks why" ? [el("select", {}, el("option", {}, "Motiu"), el("option", {}, "Ja no la necessito"))] : []));
    layer.append(el("button", { class: "buttonConfirmCancel-xxsm", onclick: () => { void track("SITE NO"); layer.remove(); } }, look === 3 ? t("Tornar", "Volver") : t("Cancel·lar", "Cancelar")), el("button", { class: "buttonConfirmAccept-xxsm", onclick: () => { layer.remove(); void does(); } }, look === 3 ? t("Anul·lar cita", "Anular cita") : t("Acceptar", "Aceptar")));
    document.body.append(layer);
  };
  const actions = (day = "", time = "") => { const row: HTMLElement = el("div", {}, el("a", { href: "#", onclick: () => track("SITE DOWNLOAD") }, t("Descarregar comprovant", "Descargar comprobante")), el("button", { type: "button", onclick: () => cancel(day, time, () => row.parentElement!.parentElement!) }, t("Anul·lar cita", "Anular cita"))); return row; };
  /** The site takes one visit of each kind. */
  function already() {
    main.replaceChildren(head(""), el("div", { class: "box" }, el("p", {}, t("Ja tens una cita presencial programada amb el servei d'", "Ya tienes una cita presencial programada con el servicio de "), el("b", {}, t("infermeria", "enfermería")), t(" per al ", " para el "), el("b", {}, t("dimecres 22 de setembre de 2032 a les 13:00 h", "miércoles 22 de septiembre de 2032 a las 13:00 h")), t(" en relació al motiu: ", " en relación al motivo: "), el("b", {}, named(REASONS[3]!)), "."), actions()), data());
  }
  const confirmed = () => main.replaceChildren(el("div", { class: "propostaVisitaInfoOK" }, el("span", {}, t("La teva cita s'ha programat correctament.", "Tu cita se ha programado correctamente.")), actions()), data());

  function form() {
    const free: Record<string, string[]> = s.siteFree;
    const writes = reason[2] === "write";
    const days = Object.keys(free).sort();
    let month = (days[0] ?? "2033-01").slice(0, 7);
    const lastMonth = (days.at(-1) ?? month).slice(0, 7);
    let [day, hour, byUser] = ["", "", false];
    let hours: string[] = [];
    let pressed = false;
    /** "twice": the page comes with its first day and the hours of it, and then asks for all of it once more. */
    let all = trick !== "twice";
    const [calendar, times, foot] = [el("div", { id: "diaContainer", class: "hasDatepicker" }), el("div", { id: "horaContainer" }), el("div", { id: "submitContainer" })];
    const box = el(look === 3 ? "input" : "textarea", { class: "text-inquiry", ...(look === 3 ? { type: "text" } : {}) }) as HTMLTextAreaElement;
    const label = t("Sol·licitar", "Solicitar");
    const last = (look === 1 ? el("button", { type: "button", class: "buttonSolicitar" }, label) : look === 2 ? el("input", { type: "submit", class: "buttonSolicitar", value: label }) : el("a", { role: "button", tabindex: "0", class: "buttonSolicitar" }, label)) as HTMLButtonElement;
    const complete = () => Boolean(day && hour && (!writes || box.value.trim()));
    const update = () => { if (look === 3) last.classList.toggle("disabled", !complete()); else last.disabled = !complete(); };
    box.addEventListener(({ 1: "input", 2: "keyup", 3: "change" } as const)[look as 1 | 2 | 3], update); // Nobody knows which of them the real site waits for.
    if (trick === "short box") box.maxLength = 10;
    if (trick === "sent meanwhile") box.addEventListener("input", () => { byUser = true; last.click(); byUser = false; });
    if (trick === "cuts") box.addEventListener("input", () => { box.value = box.value.slice(0, 10); });

    const MONTHS = t("gener febrer març abril maig juny juliol agost setembre octubre novembre desembre", "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre").split(" ");
    const move = (by: number) => (e: Event) => { e.preventDefault(); const d = new Date(`${month}-01`); d.setUTCMonth(d.getUTCMonth() + by); month = d.toISOString().slice(0, 7); void track(`site month ${month}`); draw(look === 3); if (look === 3) void wait(s.weekDelay * 20).then(() => draw()); if (trick === "auto month") void choose(days.find((d) => d.startsWith(month))!, 4_000); };
    /** jQuery UI draws all of it anew each time. "waiting": which days are free is not known yet. */
    function draw(waiting = false) {
      const [year, m] = month.split("-").map(Number) as [number, number];
      const cell = (d: Date) => {
        const iso = d.toISOString().slice(0, 10);
        const n = String(d.getUTCDate());
        if (d.getUTCMonth() !== m - 1) return el("td", { class: " ui-datepicker-other-month ui-datepicker-unselectable ui-state-disabled" }, "\u00a0");
        const open = iso in free && !waiting && (all || iso === day);
        const colour = look === 3 ? "" : open ? " dateAvailable" : " dateNotAvailable";
        const chosen = iso === day && (trick !== "no mark" || pressed);
        // On one of these, a red day can be pressed too.
        return open || (look === 2 && d.getUTCDay() % 6) ? el("td", { class: `${colour}${chosen ? "  ui-datepicker-current-day" : ""}`, "data-handler": "selectDay", "data-event": "click", "data-month": String(m - 1), "data-year": String(year), onclick: () => { void track(open ? `site day ${iso}` : "SITE RED DAY"); pressed = true; if (trick !== "deaf day") void choose(iso); } }, el("a", { class: `ui-state-default${chosen ? " ui-state-active" : ""}`, href: "#", onclick: (e: Event) => e.preventDefault() }, n))
          : el("td", { class: ` ui-datepicker-unselectable ui-state-disabled${colour}` }, el("span", { class: "ui-state-default" }, n));
      };
      const d = new Date(`${month}-01`);
      d.setUTCDate(1 - ((d.getUTCDay() + 6) % 7));
      const weeks: Node[] = [];
      while (d.toISOString().slice(0, 7) <= month) weeks.push(el("tr", {}, ...Array.from({ length: 7 }, () => { const td = cell(d); d.setUTCDate(d.getUTCDate() + 1); return td; })));
      const arrow = (way: "prev" | "next", by: number, off: boolean) => el("a", { class: `ui-datepicker-${way} ui-corner-all${off ? " ui-state-disabled" : ""}`, ...(off ? {} : { "data-handler": way, "data-event": "click", onclick: move(by) }) }, el("span", { class: "ui-icon" }, by < 0 ? "Anterior" : "Següent"));
      calendar.replaceChildren(el("div", { class: "ui-datepicker-inline ui-datepicker ui-widget ui-widget-content ui-helper-clearfix ui-corner-all", style: "display: block;" }, el("div", { class: "ui-datepicker-header" }, arrow("prev", -1, month <= (days[0] ?? month).slice(0, 7)), arrow("next", 1, month >= lastMonth), el("div", { class: "ui-datepicker-title" }, el("span", { class: "ui-datepicker-month" }, MONTHS[m - 1]!), "\u00a0", el("span", { class: "ui-datepicker-year" }, String(year)))),
        el("table", { class: "ui-datepicker-calendar" }, el("thead", {}, el("tr", {}, ...["Dl", "Dt", "Dc", "Dj", "Dv", "Ds", "Dg"].map((w) => el("th", {}, w)))), el("tbody", {}, ...weeks))));
    }
    function drawHours() {
      const none = t("Selecció hora", "Selección hora");
      const pick = (h: string) => { void track(`site hour ${h}`); if (trick === "deaf hour") return; hour = h; if (look !== 2) drawHours(); update(); };
      const items = (tag: string, name: string) => hours.map((h) => el(tag, { class: `${name}${look === 3 && h === hour ? " active" : ""}`, ...(tag === "a" ? { href: "#" } : { type: "button" }), onclick: (e: Event) => { e.preventDefault(); pick(h); } }, trick === "odd hours" ? `${h} - ${h}` : look === 3 ? h.replace(/^0/, "") : h));
      const choice = el("select", { class: "form-control" }, el("option", { value: "" }, none), ...hours.map((h, i) => el("option", { value: String(i) }, `${h.replace(":", ".")} h.`))) as HTMLSelectElement;
      choice.addEventListener("change", () => pick(hours[Number(choice.value)]!));
      times.replaceChildren(el("span", {}, t("Pas 3: Selecciona l'hora.", "Paso 3: Selecciona la hora.")), look === 1 ? el("div", { class: "dropdown dropdown-hores-mob" }, el("button", { type: "button", class: "dropdown-toggle" }, hour || none), el("div", { class: "dropdown-menu", style: "display:none" }, ...items("a", "dropdown-item"))) : look === 2 ? choice : el("div", {}, ...items("button", "btn")));
      update();
    }
    async function choose(iso: string, late?: number) {
      [day, hour] = [iso, ""];
      draw();
      update();
      // The hours of the day before stay on screen, or there is a sign, or they are gone at once.
      if (look === 2) loader(true);
      if (look === 3) { hours = []; drawHours(); }
      // How late the hours of its first day and of another one are. Nothing shows any of it. With some tricks they are drawn also after another day was chosen.
      const [own, others] = ({ "slow hours": [2_500, 3_500], "very late": [7_500, 4_000], "later hours": [s.hourDelay, 8_000] } as Record<string, [number, number]>)[trick] ?? [s.hourDelay, s.hourDelay];
      await wait(late ?? (iso === days[0] ? own : others));
      if (day !== iso && !/slow hours|very late|auto month|no mark|twice/.test(trick)) return;
      hours = free[iso] ?? [];
      if (!all) { all = true; draw(); }
      loader(false);
      drawHours();
    }
    async function send() {
      if (!complete()) return void track("site dead button");
      void track(byUser ? "sent by the user" : "SITE SEND");
      if (trick === "confirm" && !confirm("Segur?")) return;
      if (trick === "asks") return popup(el("p", {}, "Segur?"), el("button", { onclick: () => track("SITE YES") }, "Acceptar"));
      if (trick === "asks later") {
        popup(el("p", {}, "Segur?"), el("button", {}, "Acceptar"));
        while ((await (await fetch("/scenario")).json()).siteUser !== "answers") await wait(100);
        await fetch(`/site-book?day=${day}&time=${hour}&title=${encodeURIComponent(title)}&words=`);
        await track("answered by the user");
        return void (location.href = at("Confirmacio"));
      }
      if (trick === "stays") return;
      loader(true);
      await wait(s.sendDelay);
      if (trick === "send error") return void (location.href = "/PPM/ErrorHandler/General");
      await fetch(`/site-book?day=${day}&time=${hour}&title=${encodeURIComponent(title)}&words=${encodeURIComponent(box.value)}`);
      loader(false);
      if (trick === "form again") return location.reload();
      if (look === 3) confirmed(); else location.href = at("Confirmacio");
    }
    const whole = el("form", { id: "mainForm" }, ...(writes ? [el("div", {}, el("span", {}, t("Pas 1: Quin és el motiu de la teva visita?", "Paso 1: ¿Cuál es el motivo de tu visita?")), box)] : []), el("div", { class: "boxCalendar" }, el("span", {}, t("Pas 2: Selecciona la data.", "Paso 2: Selecciona la fecha.")), calendar,
      el("p", {}, t("Si no trobes una data que s'ajusti a la teva disponibilitat, també pots sol·licitar una ", "Si no encuentras una fecha que se ajuste a tu disponibilidad, también puedes solicitar una "), el("a", { href: "#", onclick: () => track("SITE OTHER WAY") }, "Consulta no presencial"), ".")), times, foot);
    foot.append(el("span", {}, "Pas 1/3"), last, ...(trick === "two buttons" ? [last.cloneNode(true)] : []));
    if (trick === "unknown field") whole.prepend(el("label", {}, el("input", { type: "radio", name: "x" }), "Tens febre?"));
    whole.addEventListener("submit", (e) => { e.preventDefault(); void send(); });
    if (look !== 2) last.addEventListener("click", (e) => { e.preventDefault(); void send(); });
    main.replaceChildren(head(t("Sol·licita una cita presencial", "Solicita una cita presencial")), el("div", { class: "box" }, whole), data());
    draw();
    drawHours();
    if (trick === "twice") { hours = free[days[0]!]!; drawHours(); }
    if (trick === "only marked") { day = days[0]!; draw(); } else if (look !== 2 && days[0]) void choose(days[0], trick === "twice" ? 2_500 : undefined);
    if (trick === "popup") { show("overlay-back", true); show("msgContainer", true); }
    if (trick === "late already") setTimeout(already, 700);

    if (trick === "early") { const waiting = setInterval(() => { if (!hour) return; clearInterval(waiting); byUser = true; last.click(); byUser = false; }, 20); }
    let did = "";
    setInterval(async () => {
      const { siteUser } = await (await fetch("/scenario")).json();
      const does = siteUser === "sends" && s.siteVisits.length ? "starts to write" : siteUser; // Once. Then the form is there again.
      if (does === did) return;
      did = does;
      if (does === "leaves") location.href = at("");
      if (does === "closes") window.close();
      if (does === "starts to write") { box.value = S.comment!; update(); }
      if (does === "other day") void choose("2033-01-04", 20_000);
      if (does === "other hour") { [day, hours] = ["2033-01-04", free["2033-01-04"]!]; hour = "10:10"; draw(); drawHours(); }
      if (does !== "writes" && does !== "sends") return;
      box.value = S.comment!;
      update();
      if (does === "sends") { byUser = true; last.click(); byUser = false; }
    }, 100);
  }

  /** Every visit of the patient, soonest first. One is by phone and has no hour, one was cancelled a moment ago. */
  function visits() {
    if (trick === "no list") return main.replaceChildren(el("span", {}, "x"));
    const card = (title: string, badge: string, date: string, ...at: string[]) => el("div", { class: "box" }, el("div", { class: "boxBorderBottom" }, el("span", {}, title)), el("div", { class: "box" }, el("span", {}, badge), el(look === 2 ? "p" : "div", {}, ...date.split(look === 2 ? / (?=a l[ea]s )/ : "\n").flatMap((part) => [el("b", {}, part), " "])), el("div", {}, el("b", {}, t("Servei d'infermeria: ", "Servicio de enfermería: ")), S.professional!), el("div", {}, el("b", {}, t("Centre: ", "Centro: ")), S.centre!), el("div", {}, "Telf: +00 000 333"), actions(...at)));
    const hour = (day: string, time: string) => `${words(day)}${trick === "unread days" ? "," : ` ${t("a les", "a las")}`} ${time} h`;
    const booked = (s.siteVisits as [string, string, string][]).map(([day, time, title]) => card(title, t("Cita presencial", "Cita presencial"), hour(day, time), day, time));
    // Without visits it can offer some. Two reasons are also what makes a first page.
    if (trick === "offers") return main.replaceChildren(el("span", {}, t("Les teves cites", "Tus citas")), ...booked, row(REASONS[11]!), row(REASONS[12]!));
    if (trick === "cancel empty" && localStorage.pressed) return main.replaceChildren(el("span", {}, "Les teves cites"), el("p", {}, "Ara mateix no podem mostrar les teves cites. Torna-ho a provar més tard."));
    if (trick === "cancel line" && localStorage.pressed) booked[0]?.append(el("p", {}, "Petició d'anul·lació rebuda"));
    if (trick === "cancel says not" && localStorage.pressed) booked[0]?.lastElementChild!.append(el("p", {}, "No s'ha anul·lat"));
    if (trick === "cancel too late") {
      booked[0]?.lastElementChild!.prepend(el("p", {}, "Aquesta cita pot ser anul·lada fins a 24 hores abans."));
      if (localStorage.pressed) booked[0]?.querySelector("button")!.remove();
    }
    if (trick === "cancel undated") { // One without a button, and in the same block one without a day.
      booked[0]?.querySelector("button")!.parentElement!.remove();
      return main.replaceChildren(el("span", {}, "Les teves cites"), el("div", {}, ...booked.slice(0, 1), ...(s.sitePhone ? [card("Analítica de sang", "Pendent", "Data pendent: et trucarem", "2033-01-03")] : [])));
    }
    if (trick === "list with hello") {
      const [given, family] = S.person!.split(" ");
      return main.replaceChildren(el("div", {}, el("p", {}, `Hola de nou, ${given}!`), el("p", {}, "Cognom"), el("p", {}, family!), el("p", {}, `Sra. ${family}, aquestes són les teves cites`), el("span", {}, "Les teves cites"), ...booked.map((c) => { c.querySelector("button")!.parentElement!.remove(); return c; })));
    }
    if (trick === "list with name") return main.replaceChildren(el("div", {}, el("span", {}, "Les teves cites"), el("p", {}, `Pacient: ${S.person}`), data(), ...booked));
    if (trick === "notice") return main.replaceChildren(el("div", {}, el("span", {}, t("Les teves cites", "Tus citas")), ...booked, el("p", {}, "Si una cita ha estat anul·lada pel centre, t'avisarem.")));
    main.replaceChildren(el("span", {}, trick === "same title" ? t("Veure les teves cites", "Ver tus citas") : t("Les teves cites", "Tus citas")), ...booked, ...(trick === "other list" ? [el("p", {}, `Nom: ${S.child}`), el("p", {}, `CIP: ${S.cip}`)] : []),
      ...(s.sitePhone ? [card(named(REASONS[9]!), t("Cita telefònica", "Cita telefónica"), words("2033-01-03"), "2033-01-03")] : []),
      el("div", { class: "box propostaVisitaInfoKO" }, el("b", {}, t("Cita anul·lada", "Cita anulada")), el("div", {}, hour("2033-01-04", "09:30")), el("div", {}, t("La teva cita s'ha anul·lat.", "Tu cita se ha anulado."))));
  }

  const draw = () => {
    if (trick === "translated" && page === "Motiu") document.documentElement.className = "translated-ltr";
    if (trick === "check") document.body.append(el("iframe", { src: "/captcha-check", width: "200", height: "80" }));
    if (trick === "late list") document.querySelector("nav")!.append(el("a", { href: "#" }, t("Cites", "Citas")));
    if (page === "Cites") return trick === "late list" ? void wait(4_000).then(visits) : visits();
    if (page === "Confirmacio") return confirmed();
    if (page !== "Motiu") {
      if (trick === "blank") return;
      if (trick === "in between") return main.replaceChildren(el("h1", {}, `Benvingut/da, ${S.person}`), el("p", {}, `CIP ${S.cip}`), el("p", {}, "Tria un centre per continuar"), el("a", { href: "#", onclick: () => track("SITE CENTRE") }, S.centre!), el("button", { onclick: () => track("SITE NEXT") }, "Continuar"));
      // Longer than any other page may take to become the one wanted. It says something meanwhile, or nothing.
      if (trick === "late words") main.append(el("p", {}, "Un moment, si us plau"));
      return trick === "late words" ? void wait(5_200).then(first) : trick === "late first" ? void wait(7_000).then(first) : first();
    }
    if (trick === "questions") return main.replaceChildren(head(""), el("p", {}, "Tens febre?"), el("button", { onclick: () => track("SITE ANSWER") }, "Continuar"));
    if (trick === "other form") return main.replaceChildren(head(""), el("p", {}, "Pas 1: Tens febre?"), el("textarea"), el("button", {}, "Continuar"));
    return ["already", "no name already"].includes(trick) ? already() : form();
  };
  setInterval(() => void fetch(document.hidden ? "/alive" : `/alive?front=${screenX}`), 100);
  if (trick === "busy first") { draw(); return loader(true); }
  if (trick !== "slow") return draw();
  loader(true);
  void wait(1_500).then(() => { loader(false); draw(); });
}
