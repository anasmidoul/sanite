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
  const related = () => el("div", {}, el("h2", {}, t("Gestions relacionades", "Gestiones relacionadas")), el("ul", {}, el("li", {}, el("a", { href: "#", onclick: () => track("PREFERENCES") }, t("Preferències de notificacions", "Preferencias de notificaciones")))));

  /** 6 to a page, all of them loaded at once. The pager is in Catalan and the label of an item in Spanish, whatever the language. */
  async function notifications(root: HTMLElement) {
    const trick = s.noticeTrick;
    if (trick.startsWith("old")) {
      root.replaceChildren(el("iframe", { title: "notifications", src: `/group/cps/llistat-notificacions?token=${S.token}`, width: "600", height: "400" }));
      if (trick === "old page") return;
      await new Promise((r) => setTimeout(r, 1_000));
      if (!current()) return;
    }
    root.replaceChildren(spinner());
    await wait(s.laterDelay ?? s.delay);
    if (!current()) return;
    if (trick === "blank") return root.replaceChildren();
    if (trick === "false menu") {
      const profile = t("Obrir el menú de perfil", "Abrir el menú de perfil");
      document.querySelector(`header [aria-label="${profile}"]`)!.remove();
      setTimeout(() => root.querySelector("main")!.prepend(el("button", { "aria-label": profile, onclick: () => track("PRESSED IN LIST") })));
    }
    const failed = s.laterError;
    const total = failed || s.laterText !== null ? 0 : s.notifications;
    const isUnread = (i: number) => i < s.unread;
    const item = (i: number) => {
      const day = new Date(Date.UTC(2031, 11, 24 - i)).toISOString().slice(0, 10).split("-").reverse().join("/");
      let [title, body, link] = [!i && s.title ? s.title : nasty(`${S.notice} ${i + 1}`), nasty(S.noticeBody!), null as string | null];
      if (s.variety) {
        if (i === 1) title = "";
        if (i === 2) body = "";
        if (i === 3) body = "Ja ho saps. Leída. Fecha: 01/01/2030";
        if (i === 4) body = " Primera línia.\nSegona  línia. ";
        if (i === 5) link = nasty("Consulta la campanya");
        if (i === 6) link = t("Obrir enllaç extern", "Abrir enlace externo");
        if (i === 10) link = "";
        if (i === 7) title = t("No tens cap notificació.", "No tienes ninguna notificación.");
        if (i === 8) title = "S'han trobat un total de 99 resultats";
        if (i === 9) title = t("S’ha produït un error durant la càrrega de les notificacions. No s’ha pogut determinar si hi ha notificacions o no.", "Se ha producido un error durante la carga de las notificaciones. No se ha podido determinar si hay notificaciones o no.");
      }
      const word = trick === "strange state" && i === 1 ? "Pendiente" : isUnread(i) ? "No leída" : "Leída";
      const label = `Notificación: ${title}. ${trick === "other label" && i === 1 ? "Un altre text" : body}. ${word}. Fecha: ${day}`;
      const open = (how: string) => () => track(`${how} ${i + 1}`);
      const spans = [el("span", {}, trick === "no date" && i === 1 ? "" : day), ...(trick === "missing part" && i === 1 ? [] : [el("span", {}, title)]), el("span", { style: "white-space:pre-line" }, body)];
      const box = el("div", { role: "button", tabindex: "0", "aria-label": trick === "no date" && i === 1 ? label.replace(day, "") : label, onclick: open("MARK READ") },
        el("span", { "aria-hidden": "true" }, isUnread(i) ? "•" : ""), el("div", { "aria-hidden": "true" }, el("img", { alt: "" })), el("div", {}, ...spans, link === null ? null : el("div", {}, el("span", {}, link))), trick === "extra part" && i === 1 ? el("p", {}, "Caduca demà") : null, el("span", { "aria-hidden": "true" }));
      box.addEventListener("keydown", open("KEY"));
      return el("li", {}, trick === "strange item" && i === 1 ? el("p", {}, title) : box);
    };
    const button = (name: string, tracked: string, off: boolean, press: () => void) => { const b = el("button", { type: "button", "aria-label": name, onclick: () => { track(tracked); press(); } }, "»") as HTMLButtonElement; b.disabled = off; return b; };
    const last = Math.ceil(total / 6);
    const draw = (at: number, items = at) => {
      const later = at > 1;
      const all = total + Number(later && trick === "one more") + (trick === "wrong total" ? 5 : 0);
      const unread = Math.min(s.unread, s.notifications) + Number(trick === "wrong count" || (later && trick === "one more unread"));
      const markAll = el("button", { type: "button", onclick: () => track("MARK ALL READ") }, el("span", {}, `${t("Marcar totes com a llegides", "Marcar todas como leídas")}${unread ? ` (${unread} ${unread > 1 ? t("pendents de llegir", "pendientes de leer") : t("pendent de llegir", "pendiente de leer")})` : ""}`)) as HTMLButtonElement;
      markAll.disabled = !unread;
      const next = () => { if (trick !== "late items") return draw(at + 1); draw(at + 1, at); setTimeout(() => draw(at + 1), 1_100); };
      const content = failed ? [el("div", { role: "alert", "aria-live": "assertive" }, el("div", {}, el("p", {}, t("S’ha produït un error durant la càrrega de les notificacions. No s’ha pogut determinar si hi ha notificacions o no.", "Se ha producido un error durante la carga de las notificaciones. No se ha podido determinar si hay notificaciones o no."))))]
        : !total ? [el("div", {}, el("h3", {}, s.laterText ?? t("No tens cap notificació.", "No tienes ninguna notificación.")), el("p", {})), trick === "alert" ? el("div", { role: "alert" }, "Avís") : null]
        : [el("ul", {}, ...Array.from({ length: Math.min(6, total - (items - 1) * 6) }, (_, k) => item((items - 1) * 6 + k))),
          total > 6 ? el("div", {}, el("div", {}, button("Primera pàgina", "first", at === 1, () => draw(1)), button("Pàgina anterior", "previous", at === 1, () => draw(at - 1)), el("p", {}, String(at)), button(trick === "odd pager" ? "Endavant" : "Pàgina següent", "next page", at === last, next), button("Última pàgina", "last", at === last, () => draw(last))),
            s.uncounted ? null : el("p", {}, `(Mostrant ${Math.min(items * 6, total)} de ${all})`)) : null];
      const notice = (words: string) => el("div", { role: "status", "aria-live": "polite", "aria-atomic": "true" }, el("div", {}, el("p", {}, words)));
      root.replaceChildren(el("main", {}, el("div", {}, trick === "no h1" ? null : el("h1", {}, t("Notificacions", "Notificaciones"))),
        el("div", {}, notice(t("Aquest servei està en fase de prova i s'està implementant de manera progressiva a La Meva Salut.", "Este servicio está en fase de prueba y se está implementando de manera progresiva en La Meva Salut."))),
        el("section", { "aria-labelledby": "notifications-list-heading" }, trick === "no h2" ? null : el("h2", { id: "notifications-list-heading", tabindex: "-1" }, t("Llistat de notificacions", "Listado de notificaciones")),
          trick === "no button" ? null : markAll, trick === "stray button" ? el("div", { role: "button" }, "Nou") : null, el("output", { "aria-live": "polite" }), ...content,
          s.associated ? notice(t("Pots canviar de perfil per consultar les notificacions enviades a les persones a les quals tens accés autoritzat dins de La Meva Salut.", "Puedes cambiar de perfil para consultar las notificaciones enviadas a las personas a las cuales tienes acceso autorizado de La Meva Salut.")) : null),
        sessionStorage.ward ? null : related()));
      if (later) document.getElementById("notifications-list-heading")?.focus();
      if (s.expiredBanner) root.append(el("p", {}, t("Avís: la sessió ha caducat per inactivitat. Torna a identificar-te per continuar.", "Aviso: la sesión ha caducado por inactividad. Vuelve a identificarte para continuar.")));
      if (later && s.swapAtPage) sessionStorage.ward = "1";
    };
    draw(1);
  }

  /** LMS's own part of eConsulta: two buttons. Behind each is a frame that belongs to another application. */
  function eConsulta(root: HTMLElement) {
    const button = (label: string, to: string) => el("button", { type: "button", onclick: () => { track("OPEN MAILBOX"); go(to); } }, el("div", {}), el("div", {}, el("h1", {}, label)));
    root.replaceChildren(el("h1", {}, "eConsulta"), el("div", {}, button(t("eConsulta d'atenció primària", "eConsulta de atención primaria"), "/e-consulta/atencio-primaria"), button(t("eConsulta d'altres especialitats", "eConsulta de otras especialidades"), "/e-consulta/altres-especialitats")));
  }
  const mailbox = (root: HTMLElement) => root.replaceChildren(el("div", {}, el("iframe", { title: "eConsulta", src: `http://localhost:${location.port}/group/cps/missatges?stay&token=${S.token}`, width: "600", height: "400" })));

  async function previousMeds(root: HTMLElement) {
    root.replaceChildren(spinner());
    await wait(s.laterDelay ?? s.delay);
    if (!current()) return;
    // The third has no end date, the fourth no name.
    const cards = Array.from({ length: s.finished }, (_, i) => {
      const [name, end] = [i === 3 ? t("Prescripció sense nom", "Prescripción sin nombre") : nasty(i ? S.medB! : S.medA!), `${t("Finalitzat el", "Finalizado el")} ${i === 2 ? "" : `0${i + 1}/02/2030`}`];
      return el("button", { type: "button", "aria-label": `${name}. ${end}`, onclick: () => track(`finished ${i}`) }, el("div", {}, el("div", {}, el("h3", {}, name), el("p", {}, end), s.laterExtra ? el("p", {}, "Suspès") : null), el("div", { "aria-hidden": "true" }, "›")));
    });
    if (s.laterOdd) cards.push(el("button", {}, el("h3", {}, "SORPRESINA"), el("p", {}, "Vigència: sempre")));
    const link = (label: string) => el("li", {}, el("a", { onclick: () => track("START REQUEST") }, label));
    root.replaceChildren(back("/medicacio"), el("div", {},
      el("div", {}, el("h1", {}, t("Medicació anterior", "Medicación anterior")), el("p", {}, t("Consulta els medicaments que t'han prescrit en el passat, amb informació sobre la dosi, la freqüència i la durada del tractament.", "Consulta los medicamentos que te han prescrito en el pasado, con información sobre la dosis, la frecuencia y la duración del tratamiento."))),
      el("div", {}, ...(s.laterError ? [el("div", { role: "alert" }, el("div", {}), el("div", {}, el("p", {}, t("S'ha produït un error a l'hora de carregar la teva medicació. Si us plau, torna-ho a provar més tard.", "Se ha producido un error al cargar tu medicación. Por favor, inténtalo de nuevo más tarde."))))]
        : cards.length ? cards : [el("div", {}, el("h1", {}, s.laterText ?? t("Ara mateix no consta cap medicament ni producte sanitari prescrit en els darrers 3 anys que ja no sigui vigent. Si creus que n'hi hauria d'haver algun, contacta amb el teu professional de salut.", "Actualmente no consta ningún medicamento ni producto sanitario prescrito en los últimos 3 años que ya no esté vigente. Si crees que debería haber alguno, contacta con tu profesional de salud.")))]),
        s.pxm ? el("div", {}, el("div", {}), el("h2", {}, t("Accions relacionades", "Acciones relacionadas")), el("ul", {}, link(t("Dubtes sobre tractament o medicació", "Dudas sobre tratamiento o medicación")), link(t("Valoració de la renovació del pla de medicació", "Valoración de la renovación del plan de medicación")))) : null)));
  }

  async function pastVisits(root: HTMLElement) {
    root.replaceChildren(el("output", { "aria-live": "polite", "aria-busy": "true" }, el("span", {}, t("Carregant les dades de la cita", "Cargando los datos de la cita"))));
    await wait(s.laterDelay ?? s.delay);
    if (!current()) return;
    // [kind, title, service, place]. LMS leaves out what it does not have, and names none of them. A video visit has the professional instead of the service.
    const kinds = [["Presencial", S.visit!, "Servei de zimbre", S.centre!], [t("Telefònica", "Telefónica"), S.visit!, "Servei de zimbre", t("La visita es farà al telèfon que el centre té registrat.", "La visita se hará al teléfono que el centro tiene registrado.")],
      ["", S.visit!, "", S.centre!], ["videoConsulta", "", S.doctor!, ""]];
    const cards = Array.from({ length: s.past }, (_, i) => {
      const [kind, title, ...lines] = kinds[i]!.map((x) => x && (x === S.visit && s.title ? s.title : nasty(x)));
      return el("div", {}, el("ul", { "aria-label": "Lista de navegación" }, el("li", {}, el("button", { type: "button", onclick: () => track(`past visit ${i}`) }, el("div", {}, el("div", {}, el("div", {},
        el("h3", {}, `Dilluns ${i + 3} de març, 2030 · 09:30h`), kind ? el("div", {}, el("div", {}, el("p", {}, kind)), s.laterExtra ? el("p", {}, "Anul·lada") : null) : null, title ? el("h3", {}, title) : null, ...lines.filter(Boolean).map((x) => el("p", {}, x!))))), el("div", { "aria-hidden": "true" }, "›")))));
    });
    if (s.laterOdd) cards.push(el("button", {}, el("h3", {}, "SORPRESINA")));
    root.replaceChildren(back("/cites-agenda/agenda"), el("div", {}, el("div", {}, el("h1", {}, t("Cites anteriors", "Citas anteriores")), el("p", {}, t("Consulta la informació i els documents adjunts de les cites anteriors. Pot ser que no es mostrin totes les cites perquè alguns centres sanitaris encara s’estan incorporant a l’agenda.", "Consulta la información y los documentos adjuntos de las citas anteriores. Es posible que no se muestren todas las citas porque algunos centros sanitarios todavía se están incorporando a la agenda."))),
      ...(s.laterError ? [el("div", { role: "alert" }, el("div", {}), el("div", {}, el("p", {}, t("No s’han pogut carregar les cites per un error tècnic. La disponibilitat de cites no es pot confirmar en aquest moment.", "No se han podido cargar las citas por un error técnico. La disponibilidad de citas no se puede confirmar en este momento."))))]
        : cards.length ? [el("h2", { class: "sr" }, t("Llistat de cites anteriors", "Listado de citas anteriores")), el("div", {}, ...cards)] : [el("div", {}, el("p", {}, s.laterText ?? t("No consta cap cita registrada.", "No consta ninguna cita registrada.")))])));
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
