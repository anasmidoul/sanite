// More invented pages: notifications, eConsulta, previous medication, past appointments and booking.
// Their markup follows LMS's public code (24 December 2026).

export interface Tools {
  S: Record<string, string>; s: any; t(ca: string, es: string): string; nasty(name: string): string;
  el(tag: string, props?: Record<string, any>, ...kids: (Node | string | null)[]): HTMLElement;
  wait(ms: number): Promise<unknown>; go(to: string, state?: unknown): void; track(name: string): void;
  /** Whether the page is still the one that was asked for. */
  current(): boolean;
}

/** Runs in the browser. */
export function screens({ S, s, t, nasty, el, wait, go, track, current }: Tools): Record<string, (root: HTMLElement) => Promise<void> | void> {
  const spinner = () => el("div", { role: "progressbar", "aria-label": t("Carregant el contingut", "Cargando el contenido") });
  const back = (to: string) => el("button", { onclick: () => go(to) }, t("Tornar", "Volver"));
  const related = () => el("div", {}, el("h2", {}, t("Gestions relacionades", "Gestiones relacionadas")), el("ul", {}, el("li", {}, el("a", { href: "#" }, t("Preferències de notificacions", "Preferencias de notificaciones")))));

  async function notifications(root: HTMLElement) {
    root.replaceChildren(el("main", {}, el("h1", {}, t("Notificacions", "Notificaciones")), spinner()));
    await wait(s.delay);
    if (!current()) return;
    const items = Array.from({ length: s.notifications }, (_, i) => {
      const [date, title, body] = [`0${i + 1}/12/2031`, !i && s.title ? s.title : nasty(`${S.notice} ${i + 1}`), S.noticeBody!];
      return el("li", {}, el("div", { role: "button", tabindex: "0", "aria-label": `Notificación: ${title}. ${body}. ${i ? "Leída" : "No leída"}. Fecha: ${date}`, onclick: () => track("MARK READ") },
        el("span", { "aria-hidden": "true" }, i ? "" : "•"), el("div", {}, el("span", {}, date), el("span", {}, title), el("span", {}, body)), el("span", { "aria-hidden": "true" })));
    });
    root.replaceChildren(el("main", {}, el("h1", {}, t("Notificacions", "Notificaciones")),
      el("section", { "aria-labelledby": "notifications-list-heading" }, el("h2", { id: "notifications-list-heading", tabindex: "-1" }, t("Llistat de notificacions", "Listado de notificaciones")),
        el("button", { type: "button", onclick: () => track("MARK ALL READ") }, el("span", {}, `${t("Marcar totes com a llegides", "Marcar todas como leídas")} (1 ${t("pendent de llegir", "pendiente de leer")})`)),
        items.length ? el("ul", {}, ...items) : el("div", {}, el("h3", {}, t("No tens cap notificació.", "No tienes ninguna notificación.")), el("p", {}))), related()));
  }

  /** LMS's own part of eConsulta: two buttons. Behind each is a frame that belongs to another application. */
  function eConsulta(root: HTMLElement) {
    const button = (label: string, to: string) => el("button", { type: "button", onclick: () => { track("OPEN MAILBOX"); go(to); } }, el("div", {}), el("div", {}, el("h1", {}, label)));
    root.replaceChildren(el("h1", {}, "eConsulta"), el("div", {}, button(t("eConsulta d'atenció primària", "eConsulta de atención primaria"), "/e-consulta/atencio-primaria"), button(t("eConsulta d'altres especialitats", "eConsulta de otras especialidades"), "/e-consulta/altres-especialitats")));
  }
  const mailbox = (root: HTMLElement) => root.replaceChildren(el("div", {}, el("iframe", { title: "eConsulta", src: `http://localhost:${location.port}/group/cps/missatges?stay&token=${S.token}`, width: "600", height: "400" })));

  async function previousMeds(root: HTMLElement) {
    root.replaceChildren(spinner());
    await wait(s.delay);
    if (!current()) return;
    const cards = Array.from({ length: s.finished }, (_, i) => {
      const [name, end] = [nasty(i ? S.medB! : S.medA!), `${t("Finalitzat el", "Finalizado el")} 0${i + 1}/02/2030`];
      return el("button", { type: "button", "aria-label": `${name}. ${end}`, onclick: () => track(`finished ${i}`) }, el("div", {}, el("div", {}, el("h3", {}, name), el("p", {}, end)), el("div", { "aria-hidden": "true" }, "›")));
    });
    root.replaceChildren(back("/medicacio"), el("div", {}, el("div", {}, el("h1", {}, t("Medicació anterior", "Medicación anterior")), el("p", {}, "x")), el("div", {}, ...cards)));
  }

  async function pastVisits(root: HTMLElement) {
    root.replaceChildren(el("output", { "aria-live": "polite", "aria-busy": "true" }, el("span", {}, t("Carregant les dades de la cita", "Cargando los datos de la cita"))));
    await wait(s.delay);
    if (!current()) return;
    const cards = Array.from({ length: s.past }, (_, i) => el("div", {}, el("ul", { "aria-label": "Lista de navegación" }, el("li", {}, el("button", { type: "button", onclick: () => track(`past visit ${i}`) },
      el("div", {}, el("h3", {}, `Dilluns ${i + 3} de març, 2030 · 09:30h`), el("div", {}, el("p", {}, "Presencial")), el("h3", {}, s.title ?? nasty(S.visit!)), el("p", {}, S.centre!)))))));
    root.replaceChildren(back("/cites-agenda/agenda"), el("div", {}, el("div", {}, el("h1", {}, t("Cites anteriors", "Citas anteriores")), el("p", {}, "x")),
      ...(cards.length ? [el("h2", { class: "sr" }, t("Llistat de cites anteriors", "Listado de citas anteriores")), el("div", {}, ...cards)] : [el("div", {}, el("p", {}, t("No consta cap cita registrada.", "No consta ninguna cita registrada.")))])));
  }

  const reason = (title: string, to: string) => el("div", { role: "link", tabindex: "0", "aria-label": `${t("Enllaç a", "Enlace a")} ${title}`, onclick: () => { track("CHOOSE REASON"); go(to, { title }); } }, el("p", {}, title), el("p", {}, "Acceder"));
  async function reasons(root: HTMLElement) {
    root.replaceChildren(spinner());
    await wait(s.delay);
    if (!current()) return;
    root.replaceChildren(el("h1", {}, t("Sol·licitud de cites d'atenció primària", "Solicitud de citas de atención primaria")), el("div", { role: "status" }, el("p", {}, "Recorda que aquest canal no és per a urgències.")),
      el("h2", {}, t("Símptomes i cures", "Síntomas y curas")), el("div", {}, reason(S.reason!, "/cites-agenda/solicitud/proposta")));
  }
  /** Without the header's profile button, to be sure that "inspect page" does not need it. */
  function proposal(root: HTMLElement) {
    document.querySelector("header")?.remove();
    const line = (label: string, id: string, value: string) => [el("p", {}, label), el("p", { id }, value)];
    root.replaceChildren(el("button", { "aria-label": t("Botó, Sortir", "Botón, Salir") }, t("Sortir", "Salir")), el("p", { id: "page-type-heading" }, "Sol·licitud de cita per a visita mèdica presencial"), el("h1", { id: "page-title" }, S.reason!),
      el("section", { "aria-labelledby": "proposal-section-title" }, el("h2", { id: "proposal-section-title" }, t("Proposta de cita", "Propuesta de cita")), el("p", { id: "proposal-badge" }, "presencial"),
        ...line(t("Data", "Fecha"), "proposal-date-value", "Dimarts 13 de gener, 2032"), ...line("Hora", "proposal-time-value", "09:30h"),
        el("button", { id: "proposal-change-link", "aria-label": t("Canviar la data i hora de la proposta de cita", "Cambiar la fecha y hora de la propuesta de cita"), onclick: () => go("/cites-agenda/solicitud/proposta/modificar-data") }, t("Canviar la data i l'hora", "Cambiar la fecha y la hora")),
        ...line(t("Lloc", "Lugar"), "proposal-place-value", S.address!), ...line("Professional", "proposal-professional-value", S.professional!)),
      el("h2", {}, t("Comentaris addicionals", "Comentarios adicionales")), el("textarea", { id: "comments-textarea" }, S.comment!), el("button", { id: "submit-button", onclick: () => track("BOOK") }, t("Enviar sol·licitud", "Enviar solicitud")));
  }
  /** No slot: only a request. LMS shows this for very few reasons, so its structure alone tells which. */
  function requestOnly(root: HTMLElement) {
    root.replaceChildren(el("h1", {}, S.reason!), el("section", {}, el("h2", {}, t("Destinatari de la sol·licitud", "Destinatario de la solicitud"))), el("button", { onclick: () => track("BOOK") }, t("Enviar sol·licitud", "Enviar solicitud")));
  }
  function steps(root: HTMLElement) {
    root.replaceChildren(el("h1", {}, S.reason!), el("div", {}, ...["A", "B", "C"].map((c) => el("label", {}, c))), el("button", {}, "Continuar"));
  }
  function calendar(root: HTMLElement) {
    const day = (n: number) => el("td", { role: "gridcell", "data-ymd": `2032-01-${n}`, "aria-label": `Dimarts, ${n} de gener de 2032` }, String(n));
    root.replaceChildren(el("button", {}, t("Tornar", "Volver")), el("h1", {}, s.title ?? S.reason!),
      el("div", { role: "group", "aria-label": t("Navegació de la setmana", "Navegación de la semana") }, el("button", { "aria-label": t("Setmana anterior", "Semana anterior") }), el("div", { "aria-live": "polite" }, "Setmana del 12/01 al 18/01")),
      el("table", { role: "grid" }, el("tbody", {}, el("tr", { role: "row" }, ...[12, 13, 14, 15, 16, 17, 18].map(day)))),
      el("div", { role: "radiogroup", "aria-label": "Seleccionar Hora" }, ...["09:30", "10:15"].map((h) => el("button", { role: "radio", "aria-checked": "false" }, h))), el("button", { onclick: () => track("CHOOSE SLOT") }, "Seleccionar"));
  }

  return {
    "/llistat-notificacions": notifications, "/e-consulta": eConsulta, "/e-consulta/atencio-primaria": mailbox, "/medicacio/historial": previousMeds,
    "/cites-agenda/agenda/cites-anteriors": pastVisits, "/cites-agenda/solicitud": reasons, "/cites-agenda/solicitud/proposta": s.booking ? proposal : requestOnly, "/cites-agenda/solicitud/refinament-verola-mico": steps, "/pxm/cites/refinament-verola-mico": steps, "/gestions-tramits/baixa-medica": steps, "/cites-agenda/solicitud/proposta/modificar-data": calendar,
  };
}
