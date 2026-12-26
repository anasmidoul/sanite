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
    if (s.older || trick.startsWith("old")) {
      root.replaceChildren(el("iframe", { title: "notifications", src: `/group/cps/llistat-notificacions?token=${S.token}`, width: "600", height: "400" }));
      if (trick !== "old page first") return;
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

  /** All of them come at once, and the page shows 10. Their number at the end is always in Catalan. */
  const diagnoses = (past: boolean) => async (root: HTMLElement) => {
    const trick = s.recordTrick;
    root.replaceChildren(el("div", { role: "status", "aria-busy": "true" }));
    if (s.laterSwap) sessionStorage.ward = "1";
    await wait(s.delay);
    if (!current()) return;
    const [total, others] = past ? [s.pastDiagnoses, 0] : [s.diagnoses, trick === "past failed" ? 0 : s.pastDiagnoses];
    const last = Math.ceil(total / 10);
    const text = (ca: string, es: string) => t(ca, es);
    const card = (i: number) => {
      const name = trick === "no name" && i === 1 ? "" : nasty(`${past ? "Antiga " : ""}${S.illness} ${i + 1}`);
      const since = `${past ? text("Inactiu des de", "Inactivo desde") : text("Actiu des de", "Activo desde")} ${i === 1 ? "" : `${String(28 - (i % 28)).padStart(2, "0")}-03-2030`}`;
      const badge = trick === "no mark" && i === 1 ? null : el("div", { id: "binary-card-badge" }, el("div", { "aria-hidden": "true" }), el("p", {}, trick === "other mark" && i === 1 ? "En estudi" : since));
      return el("button", { type: "button", "aria-label": `${since}. ${name}`, onclick: () => track(`OPEN DIAGNOSIS ${i + 1}`) }, badge,
        el("div", {}, el("div", {}, el("h3", {}, name), trick === "two names" && i === 1 ? el("h3", {}, "Una altra") : null, trick === "more text" && i === 1 ? el("p", {}, "Greu") : null), el("div", { "aria-hidden": "true" }, el("span", {}))));
    };
    const draw = (at: number) => {
      const go10 = (label: string, tracked: string, to: number, off: boolean) => { const b = el("button", { type: "button", "aria-label": label, onclick: () => { track(tracked); draw(to); } }) as HTMLButtonElement; b.disabled = off; return b; };
      const failed = s.error || (past && trick === "past failed");
      const none = text(past || others ? "Actualment no consta cap diagnòstic. Si creus que n’hi hauria d’haver algun, contacta amb el teu centre." : "No consta cap diagnòstic, ni actiu ni inactiu, a la teva història clínica.",
        past || others ? "Actualmente no consta ningún diagnóstico. Si crees que debería haber alguno, contacta con tu centro." : "No consta ningún diagnóstico, ni activo ni inactivo, en tu historia clínica.");
      const content = failed ? [el("div", { role: "alert", "aria-label": "error" }, el("div", {}, el("p", {}, text("S’ha produït un error en carregar els teus diagnòstics. Si us plau, torna-ho a provar més tard.", "Se ha producido un error al cargar tus diagnósticos. Por favor, inténtalo de nuevo más tarde."))))]
        : !total ? [el("div", {}, el("h3", {}, s.emptyText ?? none), el("p", {}))]
        : [el("div", {}, ...Array.from({ length: Math.min(10, total - (at - 1) * 10) + Number(trick === "one more" && at > 1) }, (_, k) => card((at - 1) * 10 + k))),
          last > 1 ? el("div", {}, el("div", {}, go10("Primera pàgina", "first", 1, at === 1), go10("Pàgina anterior", "previous", at - 1, at === 1), el("p", {}, String(at)), go10("Pàgina següent", "next page", at + 1, at === last), go10("Última pàgina", "last", last, at === last)),
            s.uncounted ? null : el("p", {}, `(Mostrant ${Math.min(at * 10, total)} de ${total})`)) : null];
      const inactive = text("Diagnòstics inactius", "Diagnósticos inactivos");
      root.replaceChildren(el("div", {}, past ? el("div", {}, back("/informacio-clinica/diagnostics")) : null,
        el("div", {}, el("h1", {}, s.brokenTitle ? "Una altra cosa" : past ? inactive : text("Diagnòstics", "Diagnósticos")), el("p", {}, text("Consulta els diagnòstics.", "Consulta los diagnósticos."))),
        el("section", {}, past ? null : el("h2", {}, trick === "other heading" ? "Diagnòstics en estudi" : text("Diagnòstics actius", "Diagnósticos activos")), ...content),
        others ? el("section", {}, el("h2", {}, inactive), el("p", {}, text("Consulta els teus diagnòstics inactius.", "Consulta tus diagnósticos inactivos.")), el("button", { type: "button", "aria-label": text("Veure diagnòstics inactius", "Ver diagnósticos inactivos"), onclick: () => track("TO INACTIVE") }, text("Veure diagnòstics inactius", "Ver diagnósticos inactivos"))) : null,
        s.pxm ? el("div", {}, el("h2", {}, text("Accions relacionades", "Acciones relacionadas")), el("a", { onclick: () => track("START REQUEST") }, text("Sol·licitar una cita sobre proves o resultats pendents", "Solicitar una cita sobre pruebas o resultados pendientes"))) : null));
    };
    draw(1);
  };

  /** Waiting lists. What is under a card is on the page from the start, but hidden. */
  async function waitingLists(root: HTMLElement) {
    const trick = s.recordTrick;
    root.replaceChildren(el("div", { role: "status", "aria-busy": "true" }));
    if (s.laterSwap) sessionStorage.ward = "1";
    await wait(s.delay);
    if (!current()) return;
    const alert = (role: string, ...words: (string | Node)[]) => el("div", { role }, el("div", {}, el("p", {}, ...words)));
    const cards = Array.from({ length: s.waiting }, (_, i) => {
      const odd = i === 1;
      const pair = (label: string, value: string) => el("div", {}, el("p", {}, label), el("p", {}, value));
      const days = (n: number) => trick === "gaps" ? (odd ? "NaN dies" : "dies") : `${odd ? "undefined" : n} ${t("dies", "días")}`;
      const body = el("div", { id: `body-${i}` }, el("div", {}, el("div", { role: "separator" }), el("div", {},
        odd ? pair(t("Derivat del centre", "Derivado del centro"), trick === "gaps" ? "" : S.centre!) : null, pair(t("Inclusió en llista", "Inclusión en lista"), "03/02/2031"),
        pair(t("Informació de referència", "Información de referencia"), t("Els terminis de referència s'apliquen en funció de la priorització.", "Los plazos de referencia se aplican en función de la priorización.")),
        pair(t("Tipus d'intervenció", "Tipo de intervención"), nasty(S.operation!)), pair(t("Temps màxim d'espera establert pel CatSalut", "Tiempo máximo de espera establecido por el CatSalut"), days(180)), pair(t("Temps mitjà d'espera en aquest centre", "Tiempo medio de espera en este centro"), days(95)),
        trick === "other row" ? pair("Risc", "Alt") : null, trick === "row twice" ? pair(t("Inclusió en llista", "Inclusión en lista"), "04/02/2031") : null, trick === "odd row" ? el("div", {}, el("p", {}, "Avís")) : null)));
      body.hidden = true;
      const button = el("button", { type: "button", "aria-labelledby": `list-${i}`, "aria-controls": `body-${i}`, "aria-expanded": "false" }, "›");
      const head = el("div", { role: "none", onclick: () => { track("fold"); if (trick === "deaf button") return; body.hidden = !body.hidden; button.setAttribute("aria-expanded", String(!body.hidden)); } }, el("div", {},
        el("div", {}, el("div", { "aria-hidden": "true" }), el("p", {}, trick === "gaps" ? "Estat {DD/MM/AAAA}" : t(odd ? "En derivació" : "En espera", odd ? "En derivación" : "En espera"))), odd ? null : el("p", {}, `${t("Data orientativa", "Fecha orientativa")}: 20/06/2031`), trick === "new state" ? el("p", {}, "Suspesa") : null,
        el("h2", { id: `list-${i}` }, nasty(`${S.operation} ${i + 1}`)), el("p", {}, t("Intervenció quirúrgica", "Intervención quirúrgica")), el("p", {}, odd ? el("span", {}, `${S.pharmacy} - ${t("Centre de destinació", "Centro de destino")}`) : trick === "gaps" ? null : S.centre!), trick === "three lines" ? el("p", {}, "Una altra") : null), button);
      return el("div", {}, head, body);
    });
    const link = (label: string) => el("a", { href: "#", onclick: () => track("OUTSIDE") }, label);
    root.replaceChildren(el("div", {}, el("div", {}, el("h1", {}, s.brokenTitle ? "Una altra cosa" : t("Llistes d'espera", "Listas de espera")), el("p", {}, t("Consulta la informació.", "Consulta la información."))),
      ...(s.error ? [alert("alert", t("Error de comunicació amb el sistema.", "Error de comunicación con el sistema."))] : [
        alert("alert", ...(s.lang === "ca" ? ["Per a ", el("strong", {}, "més informació"), " sobre la teva intervenció, posa't en contacte amb el centre sanitari assignat. Troba les dades al ", link("cercador de centres"), "."]
          : ["Para ", el("strong", {}, "más información"), " sobre tu intervención, ponte en contacto con el centro sanitario asignado. Encuentra los datos en el ", link("buscador de centros"), "."])),
        ...(cards.length ? [...cards, trick === "other heading" ? el("h2", {}, "Proves en espera") : null, alert("status", t("En cas que es superi el temps de garantia establert per a una intervenció quirúrgica, es pot fer una ", "En caso de que se supere el tiempo de garantía establecido para una intervención quirúrgica, se puede hacer una "), link(t("reclamació", "reclamación")), ".")]
          : [el("div", {}, el("h3", {}, s.emptyText ?? t("No s’han trobat dades.", "No se han encontrado datos.")), el("p", {}, t("Si en algun moment ets inclòs/a dins d'una llista d'espera, aquí trobaràs la informació relacionada.", "Si en algún momento estás incluido/a en una lista de espera, aquí encontrarás la información relacionada.")))])])));
  }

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

  // Booking. Every control records its press, so that a test can list all of them.
  const BOOKING = "/cites-agenda/solicitud";
  const pressing = (name: string, then: () => void = () => {}) => () => { track(name); then(); };
  const button = (name: string, then?: () => void, props = {}) => el("button", { type: "button", onclick: pressing(name, then), ...props }, name);
  const alert = (role: "alert" | "status", ...words: string[]) => el("div", { role }, el("div", {}, ...words.map((w) => el("p", {}, w))), el("button", { "aria-label": "Tancar missatge" }, "×"));
  const status = (words: string) => el("div", { role: "status" }, el("div", {}, el("p", {}, words)));
  /** Takes the place of the page now shown, as LMS does after its calendar. */
  const replace = (to: string, state: object) => { history.replaceState(state, "", `/v2${to}`); dispatchEvent(new PopStateEvent("popstate")); };
  function ask(title: string, ...buttons: HTMLElement[]) {
    const dialog = el("div", { role: "dialog", "aria-modal": "true" }, el("h2", {}, title), el("p", {}, "Es perdrà la selecció."), ...buttons);
    for (const b of buttons) b.addEventListener("click", () => dialog.remove());
    document.body.append(dialog);
  }
  const exit = () => button(t("Sortir", "Salir"), () => s.bookingTrick !== "no way out" && ask(t("Segur que vols sortir?", "¿Seguro que quieres salir?"), button(t("Cancel·lar", "Cancelar")), button(t("Sortir", "Salir"), () => history.back())), { "aria-label": t("Botó, Sortir", "Botón, Salir") });
  const failure = () => t("S'ha produït un error en processar la teva sol·licitud. Si el problema continua, torna a intentar-ho més tard o posa't en contacte amb el centre d'atenció primària.", "Se ha producido un error al procesar tu solicitud. Si el problema continúa, vuelve a intentarlo más tarde o ponte en contacto con el centro de atención primaria.");

  /** Section, then [Catalan, Spanish, where it leads]. */
  const PROPOSAL = `${BOOKING}/proposta`;
  const REASONS: [string, string, [string, string, string][]][] = [
    ["Destacats", "Destacados", s.campaign ? [["Vacunació de la grip i/o COVID-19", "Vacunación contra la gripe y/o COVID-19", `${BOOKING}/refinament`]] : []],
    ["Símptomes i cures", "Síntomas y curas", [["Símptomes gripals", "Síntomas gripales", PROPOSAL], ["Febre", "Fiebre", PROPOSAL], ["Cura d'una ferida o nafra", "Cura de una herida o llaga", PROPOSAL], ["Dolor o molèsties a l'orella", "Dolor o molestias en la oreja", PROPOSAL], ["Tos", "Tos", PROPOSAL], ["Erupció cutània i/o picor", "Erupciones cutáneas y/o picazón", PROPOSAL], ["Mal de queixal", "Dolor de muelas", PROPOSAL]]],
    ["Medicació i vacunes", "Medicación y vacunas", [["Vacunes i altres immunitzacions", "Vacunas y otras inmunizaciones", `${BOOKING}/submotiu`], ["Administració de medicació injectable", "Administración de medicación inyectable", PROPOSAL], ["Dubtes sobre tractament o medicació", "Dudas sobre tratamiento o medicación", `${BOOKING}/submotiu`]]],
    ["Seguiment i control", "Seguimiento y control", [["Seguiment d'un problema de salut crònic", "Seguimiento de un problema de salud crónico", PROPOSAL], ["Cita per a la renovació de la baixa mèdica", "Cita para la renovación de la baja médica", PROPOSAL], ["Seguiment posterior a una visita d'urgència", "Seguimiento posterior a una visita de urgencia", PROPOSAL]]],
    ["Altres consultes de salut", "Otras consultas de salud", [["Resultats d'una prova", "Resultados de una prueba", `${BOOKING}/submotiu`], ["Atenció de la salut sexual i reproductiva", "Atención de la salud sexual y reproductiva", PROPOSAL], ...(s.assistant ? [["Assistent digital", "Asistente digital", `${BOOKING}/assistent-digital`]] as [string, string, string][] : [["Altres motius", "Otras opciones", `${BOOKING}/altres-opcions`]] as [string, string, string][])]],
  ];
  /** Neither a link nor a button. A script writes the label a moment after the item is there. */
  function item(title: string, to: string) {
    const node = el("div", { role: "link", tabindex: "0", onclick: pressing(`reason ${title}`, () => go(to, { title })) }, el("div", {}, el("p", {}, title), title === t("Altres motius", "Otras opciones") ? el("p", {}, t("Explica què necessites o demana cita presencial.", "Explica qué necesitas o pide cita presencial.")) : null), el("div", {}, el("p", {}, "Acceder")));
    setTimeout(() => node.setAttribute("aria-label", `${t("Enllaç a", "Enlace a")} ${s.bookingTrick === "other label" && title === "Tos" ? "Febre" : title}`), 200);
    return node;
  }
  /** LMS's own page for visits and agenda. Its cards say more than their title. */
  function section(root: HTMLElement) {
    const card = (title: string, words: string, press: () => void) => el("div", { role: "link", tabindex: "0", onclick: press }, el("img", { alt: "" }), el("div", {}, el("h2", {}, title), el("p", {}, words)));
    const ask = s.older ? t("Sol·licitud de cites i consultes", "Solicitud de citas y consultas") : t("Sol·licitud de cites d’atenció primària", "Solicitud de citas de atención primaria");
    root.replaceChildren(el("h1", {}, t("Cites i agenda", "Citas y agenda")), el("div", {}, card("Agenda", t("Consulta les teves cites.", "Consulta tus citas."), () => go("/cites-agenda/agenda")),
      s.bookingTrick === "no card" ? "" : card(ask, t("Demana una visita al teu centre.", "Pide una visita en tu centro."), () => { track("request"); go(BOOKING); })));
  }
  async function reasons(root: HTMLElement) {
    const trick = s.bookingTrick;
    root.replaceChildren(spinner());
    await wait(s.laterDelay ?? s.delay);
    if (!current()) return;
    if (s.swapAtBooking === "list") sessionStorage.ward = "1";
    if (s.older || trick === "old page") {
      // Opens the other site in a new tab, with a key in its address that works once. LMS does that in one of two ways.
      let used = "";
      const open = async () => {
        const { siteTrick, siteLook } = await (await fetch("/scenario")).json(); // This page can be older than what the test wants now.
        if (/own tab/.test(siteTrick)) {
          // Two that the invented person opens in the same moment: one from LMS, and from that one another site.
          const own = window.open("/v2/medicacio")!;
          await wait(500);
          const other = own.open(`http://altre.localhost:${location.port}/`)!;
          setInterval(() => void track(own.closed || other.closed ? "own tab closed" : "own tabs open"), 200);
          if (siteTrick === "only own tab") return;
        }
        const tab = siteLook === 2 && siteTrick !== "no tab" ? window.open("about:blank") : null;
        await wait(s.delay);
        const address = `/v2/acces-homologada/PPM?lang=${s.lang}&who=${sessionStorage.ward ? "child" : ""}&used=${used}&autoexec=1&returnTo=/v2${BOOKING}#token=${S.token}`;
        used = "yes";
        if (tab) return void (tab.location.href = address);
        if (siteTrick !== "no tab") el("a", { href: address, target: "_blank", rel: "noopener" }).click();
      };
      const app = el("li", {}, el("h2", {}, "Cites i consultes d'atenció primària"), el("img", { alt: "" }), button(t("Accedir", "Acceder"), () => void open()));
      const apps = el("ul", {}, ...(["no app", "app error", "late app"].includes(s.siteTrick) ? [] : [app]));
      if (s.siteTrick === "late app") setTimeout(() => apps.append(app), 1_200);
      return root.replaceChildren(el("h1", {}, t("Sol·licitud de cites i consultes", "Solicitud de citas y consultas")), el("p", {}, "x"), ...(s.siteTrick === "app error" ? [alert("alert", t("Error en carregar les aplicacions.", "Error al cargar las aplicaciones."))] : []), apps);
    }
    const head = [el("h1", {}, trick === "other h1" ? "Una altra cosa" : t("Sol·licitud de cites d'atenció primària", "Solicitud de citas de atención primaria"))];
    if (trick === "no list") return root.replaceChildren(...head, alert("alert", failure()));
    const named = (title: string) => (trick === "renamed" && title === "Febre" ? "Febre alta" : title);
    const sections = REASONS.filter(([, , items]) => items.length).flatMap(([ca, es, items], i) => [el(s.assistant ? "h3" : "h2", {}, trick === "other section" && i === 1 ? "Un altre apartat" : t(ca, es)), el("div", {}, ...(trick === "bare section" && i === 1 ? [] : items.map(([a, b, to]) => item(named(t(a, b)), to))))]);
    root.replaceChildren(...head, status(t("Recorda que aquest canal no és per a urgències. Si necessites atenció immediata, truca al 061 Salut Respon o adreça’t al teu Centre d’Atenció Primària.", "Recuerda que este canal no es para urgencias. Si necesitas atención inmediata, llama al 061 Salut Respon o dirígete a tu Centro de Atención Primaria.")),
      ...(s.assistant ? [el("h2", {}, t("Cerca assistida", "Búsqueda asistida")), el("p", {}, "x"), el("input", { "aria-label": t("Motiu de la cita o gestió", "Motivo de la cita o gestión") }), button(t("Sol·licitar cita o gestió", "Solicitar cita o gestión")), el("h2", {}, t("Cerca directa", "Búsqueda directa")), el("p", {}, "x")] : []),
      ...sections, el("h2", {}, t("Accions relacionades", "Acciones relacionadas")), el("div", {}, item(t("Consultar les cites programades a l'agenda", "Consultar las citas programadas en la agenda"), "/cites-agenda/agenda")));
  }

  const MONTHS = ["de gener", "de febrer", "de març", "d'abril", "de maig", "de juny", "de juliol", "d'agost", "de setembre", "d'octubre", "de novembre", "de desembre"];
  const WEEKDAYS = ["Diumenge", "Dilluns", "Dimarts", "Dimecres", "Dijous", "Divendres", "Dissabte"];
  const plus = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const words = (day: string, comma = ",") => { const d = new Date(`${day}T00:00:00Z`); return `${WEEKDAYS[d.getUTCDay()]}${comma === "," ? "" : ","} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${comma} ${d.getUTCFullYear()}`; };

  async function proposal(root: HTMLElement) {
    // Without the header's profile button, to be sure that "inspect page" does not need it.
    if (s.byHand) document.querySelector("header")?.remove();
    const trick = s.bookingTrick;
    const { title = S.reason!, chosen } = history.state ?? {};
    root.replaceChildren(spinner(), button(t("Sortir", "Salir"), () => ask(t("Sol·licitud en procés", "Solicitud en proceso"), button(t("Sortir igualment", "Salir igualmente")), button("Esperar"))));
    await wait(s.proposalDelay ?? s.delay);
    if (!current()) return;
    if (s.swapAtBooking === (chosen ? "chosen" : "proposal")) sessionStorage.ward = "1";
    if (trick === "expired") return root.replaceChildren(el("div", { role: "alert" }, el("p", {}, t("Avís: la sessió ha caducat per inactivitat. Torna a identificar-te per continuar.", "Aviso: la sesión ha caducado por inactividad. Vuelve a identificarte para continuar."))));
    if (trick === "check") document.body.append(el("iframe", { src: "/captcha-check", width: "200", height: "80" }));
    if (trick === "leaves") return go(`${BOOKING}/refinament-verola-mico`, { title });
    if (s.proposal === "too many") return replace(`${BOOKING}/error-solicitud`, {});
    if (s.proposal === "too many later") setTimeout(() => current() && replace(`${BOOKING}/error-solicitud`, {}), 700);
    const phone = s.proposal === "phone";
    const kind = phone ? t("telefònica", "telefónica") : s.proposal === "home" ? t("domiciliària", "domiciliaria") : "presencial";
    const row = (label: string, id: string, value: string) => [el("p", {}, label), el("p", trick === "no ids" ? {} : { id: `proposal-${id}-value` }, value)];
    const type = s.proposal === "document" ? t("Sol·licitud de document mèdic", "Solicitud de documento médico") : `${t("Sol·licitud de cita per a visita", "Solicitud de cita para visita")} ${phone ? "" : t("mèdica ", "médica ")}${kind}`;
    const head = [exit(), el("p", { id: "page-type-heading" }, type), el("h1", { id: "page-title" }, trick === "wrong title" ? t("Seguiment d'un problema de salut crònic", "Seguimiento de un problema de salud crónico") : title)];
    const send = (required = false) => [el("h2", {}, required ? t("Motiu (Obligatori)", "Motivo (Obligatorio)") : t("Comentaris addicionals", "Comentarios adicionales")), el("p", {}, "x"), el("textarea", { id: "comments-textarea" }, S.comment!), button(t("Enviar sol·licitud", "Enviar solicitud"), () => { if (!byUser) track("BOOK"); if (trick !== "send dead") void submit(`sent by the ${byUser ? "user" : "tool"}`); }, { id: "submit-button", ...(trick === "send off" ? { disabled: "" } : {}) })];
    let slotSent = "";
    let byUser = false;
    async function submit(by: string) {
      if (trick === "send asks") return void document.body.append(el("div", { role: "dialog" }, el("h2", {}, "Ja tens una altra cita. Vols continuar?"), button("Continuar")));
      if (trick === "slot stays") document.querySelector("h1")!.replaceWith(el("h1", { id: "page-title" }, title));
      else if (trick !== "late error") root.replaceChildren(trick === "silent sending" ? el("p", {}, "...") : spinner());
      await wait(s.sendDelay);
      if (trick === "send error") return root.replaceChildren(...head, alert("alert", failure()));
      if (trick === "late error") return root.prepend(alert("alert", failure()));
      if (trick !== "send refused") await fetch(`/book?${slotSent}`);
      track(by);
      if (current()) go(`${BOOKING}/${trick === "send refused" ? "error-solicitud" : "confirmada"}`);
    }
    if (s.proposal === "error") return root.replaceChildren(...head, alert("alert", failure()));
    if (s.proposal === "unavailable") return root.replaceChildren(...head, alert("alert", t("No es pot tramitar la sol·licitud de cita en línia perquè el teu metge/ssa no está disponible.", "No se puede tramitar la solicitud de cita en línea porque tu médico/a no está disponible.")));
    if (s.proposal === "none") return root.replaceChildren(...head, alert("alert", t("Ara mateix no hi ha cites disponibles en línia per a aquest motiu de consulta amb el teu  Metge/essa.", "Ahora mismo no hay citas disponibles en línea para este motivo de consulta con tu Médico/a.")),
      el("p", {}, t("Posa't en contacte amb el teu centre d'", "Ponte en contacto con tu centro de "), el("strong", {}, t("atenció primària", "atención primaria")), t(" perquè t'ajudin a trobar l'opció més adequada.", " para que te ayuden a encontrar la opción más adecuada.")), el("a", { href: "#", onclick: pressing("CENTRE") }, t("Veure dades del centre", "Ver datos del centro")));
    const [day, time] = chosen ? (trick === "other hour" ? [chosen[0], "18:45"] : trick === "other day" ? ["2033-01-12", chosen[1]] : chosen) : s.first.split(" ");
    slotSent = `day=${day}&time=${time}`;
    const slot = !["document", "request"].includes(s.proposal);
    const messages = [
      title === t("Cita per a la renovació de la baixa mèdica", "Cita para la renovación de la baja médica") ? alert("status", t("La baixa laboral no es pot sol·licitar per aquest canal, cal adreçar-se al centre d'atenció primària (CAP).", "La baja laboral no se puede solicitar por este canal; es necesario dirigirse al centro de atención primaria (CAP).")) : null,
      chosen ? alert("status", t("La teva cita s’ha actualitzat correctament.", "Tu cita se ha actualizado correctamente.")) : null,
      trick === "strange message" ? alert("status", "Pel que descrius, necessites atenció mèdica immediata. Truca al 112.") : null,
      trick === "question" ? el("fieldset", {}, el("legend", {}, "Tens febre?"), el("input", { type: "radio" }), el("input", { type: "radio" })) : null,
    ];
    const missing = (value: string) => (s.missingRow ? "Sense informació" : value);
    root.replaceChildren(...head, el("div", {}, ...messages), el("section", { "aria-labelledby": "proposal-section-title" },
      el("h2", { id: "proposal-section-title" }, slot ? t("Proposta de cita", "Propuesta de cita") : t("Destinatari de la sol·licitud", "Destinatario de la solicitud")), slot ? el("div", { id: "proposal-badge" }, el("p", {}, kind)) : null,
      ...(slot ? [
        ...row(t("Data", "Fecha"), "date", trick === "no date" ? "Sense informació" : words(day)), ...row("Hora", "time", `${time}h`),
        button(t("Canviar la data i l'hora", "Cambiar la fecha y la hora"), () => go(`${PROPOSAL}/modificar-data`, { title }), { id: "proposal-change-link", "aria-label": t("Canviar la data i hora de la proposta de cita", "Cambiar la fecha y hora de la propuesta de cita") }),
        ...(kind === "presencial" ? row(t("Lloc", "Lugar"), "place", missing(nasty(S.address!))) : [])] : []),
      ...row(t("Servei", "Servicio"), "service", missing(t("Medicina de família", "Medicina de familia"))), trick === "no centre" ? null : el("p", {}, nasty(S.centre!)), ...row(t("Professional", "Profesional"), "professional", missing(`${nasty(S.professional!)} - ${t("Metge/essa", "Médico/a")}`)),
      phone ? status(`${t("Aquesta visita es farà per telèfon al número", "Esta visita se hará por teléfono al número")} ${S.phone}. ${t("Si necessites modificar alguna dada, posa’t en contacte amb el teu centre.", "Si necesitas modificar algún dato, ponte en contacto con tu centro.")}`) : null),
      ...send(s.proposal === "request" || trick === "must write"));
    // The invented user sends it by hand. The tool's own press leaves "BOOK" behind.
    const timer = setInterval(async () => {
      if (!current()) return clearInterval(timer);
      const { userSends } = await (await fetch("/scenario")).json();
      if (!userSends || !current()) return;
      if (userSends === "swaps") return void (sessionStorage.ward = "1");
      clearInterval(timer);
      if (userSends === "changes") return go(`${BOOKING}/proposta/modificar-data`);
      if (userSends === "leaves") return go(BOOKING);
      if (userSends === "in another tab") return void fetch(`/book?${slotSent}`).then(() => open("/v2/home"));
      const press = () => { byUser = true; document.getElementById("submit-button")!.click(); byUser = false; };
      if (userSends === true) return press();
      new MutationObserver((_, watch) => {
        const menu = document.querySelector<HTMLElement>("dialog.menu header");
        if (!menu) return;
        watch.disconnect();
        press();
        if (userSends === "during the check") return;
        menu.style.visibility = "hidden";
        setTimeout(() => { menu.style.visibility = ""; }, 2_500);
      }).observe(document.body, { childList: true });
    }, 100);
    if (trick === "dialog") document.body.append(el("div", { role: "dialog" }, el("h2", {}, "Avís nou"), button("Acceptar")));
  }
  const confirmed = (root: HTMLElement) => root.replaceChildren(el("h1", {}, "Cita confirmada"), button(t("Veure cita a l'agenda", "Ver cita en la agenda")), button(t("Sortir", "Salir"), () => go(BOOKING)));
  /** LMS comes here by itself when 7 appointments are waiting. */
  function refused(root: HTMLElement) {
    root.replaceChildren(el("p", { "aria-hidden": "true" }, "Sol·licitud de cita"), el("h1", { "aria-hidden": "true" }, "x"), s.bookingTrick === "other failure" ? alert("alert", failure()) : alert("alert", t("Es podrà crear una nova sol·licitud quan les actuals s’hagin gestionat.", "Se podrá crear una nueva solicitud cuando las actuales se hayan gestionado."), t("Per més informació, posa't en contacte amb el teu centre d'atenció primària (CAP)", "Para más información, ponte en contacto con tu centro de atención primaria (CAP)")),
      button(t("Sortir", "Salir"), () => go(BOOKING)));
  }
  function steps(root: HTMLElement) {
    root.replaceChildren(el("h1", {}, S.reason!), el("div", {}, ...["A", "B", "C"].map((c) => el("label", {}, c))), el("button", {}, "Continuar"));
  }
  /** One week at a time. LMS asks for each day by itself, and shows a request that failed exactly like a day without hours. */
  async function calendar(root: HTMLElement) {
    const trick = s.bookingTrick;
    const { title } = history.state ?? {};
    const [first] = s.first.split(" ");
    const free = (day: string): string[] => s.free[day] ?? [];
    const isWeekend = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() % 6 === 0;
    let monday = plus(first, -((new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7));
    let [day, hour] = ["", ""];
    let turn = 0;
    const full = new Set<string>();
    const body = el("tbody", {});
    const range = el("div", { "aria-live": "polite" });
    const slots = el("div", {});
    const choose = button("Seleccionar", () => {
      if (trick === "late slot") return ask(t("Cita fora del període recomanat", "Cita fuera del período recomendado"), button(t("Cancel·lar", "Cancelar")), button("Continuar"));
      replace(PROPOSAL, { title, chosen: [day, hour] });
    }) as HTMLButtonElement;
    const slashed = (d: string) => d.slice(5).split("-").reverse().join("/");
    const draw = () => {
      range.textContent = `${t("Setmana del", "Semana del")} ${slashed(monday)} al ${slashed(plus(monday, 6))}`;
      choose.disabled = !day || !hour;
      body.replaceChildren(el("tr", { role: "row" }, ...Array.from({ length: trick === "short week" ? 6 : 7 }, (_, i) => {
        const d = plus(monday, i);
        const off = isWeekend(d) || d < first || d > plus(first, 60) || full.has(d);
        return el("td", { role: "gridcell", "data-ymd": d, "aria-selected": String(d === day), "aria-disabled": String(off), "aria-label": `${words(d, " de")}${d === day ? ", seleccionat" : ""}${off ? ", deshabilitat" : ""}`,
          onclick: pressing(`${off ? "DISABLED " : ""}day ${d}`, () => { if (!off && trick !== "deaf day") void show(d); }) }, String(Number(d.slice(8))));
      })));
    };
    async function show(d: string) {
      const me = ++turn;
      [day, hour] = [d, ""];
      draw();
      slots.replaceChildren(el("div", { "aria-label": "Carregant franjas horàries" }, "◌"));
      await wait(s.hourDelay);
      if (!current() || me !== turn) return;
      const hours = trick === "bad hour" ? ["9 i mitja"] : free(d);
      hour = hours[0] ?? "";
      const pick = (h: string) => { hour = h; for (const b of slots.querySelectorAll("[role=radio]")) b.setAttribute("aria-checked", String(b.textContent === h)); };
      slots.replaceChildren(trick === "hours error" ? alert("alert", t("No s’han pogut carregar les hores disponibles per al dia seleccionat. Torna-ho a intentar més tard.", "No se han podido cargar las horas disponibles para el día seleccionado. Vuelve a intentarlo más tarde.")) : hours.length ? el("div", { role: "radiogroup", "aria-label": "Seleccionar Hora" }, ...hours.map((h) => button(h, () => { if (trick !== "deaf hour") pick(h); }, { role: "radio", "aria-checked": String(h === hour) })))
        : alert("alert", t("No hi ha hores disponibles per al dia seleccionat. Si us plau, tria un altre dia.", "No hay horas disponibles para el día seleccionado. Por favor, escoge otro día.")));
      draw();
      if (trick === "calendar message") root.append(alert("alert", "Pel que descrius, necessites atenció mèdica immediata. Truca al 112."));
    }
    /** Nothing on the page tells that this is still going on: until its answer comes, a day looks free. */
    async function check() {
      const me = turn;
      for (let i = 0; i < 5; i++) {
        const d = plus(monday, i);
        await wait(s.weekDelay);
        if (!current() || me !== turn) return false;
        if (!free(d).length) { full.add(d); draw(); }
      }
      return true;
    }
    const move = (weeks: number) => async () => {
      monday = plus(monday, 7 * weeks);
      turn++;
      day = "";
      draw(); // The hours of the day chosen before stay where they are.
      if (!(await check())) return;
      const next = [0, 1, 2, 3, 4].map((i) => plus(monday, i)).find((d) => d >= first && free(d).length);
      if (next) void show(next);
    };
    const back = () => ask(t("Segur que vols tornar?", "¿Seguro que quieres volver?"), button(t("Continuar editant", "Continuar editando")), button(t("Tornar sense desar", "Volver sin guardar"), () => replace(PROPOSAL, { title })));
    root.replaceChildren(button(t("Tornar", "Volver"), back), el("h1", {}, s.title ?? title ?? S.reason!), el("p", {}, t("Consulta el calendari per escollir un altre dia i hora disponibles.", "Consulta el calendario para escoger otro día y hora disponibles.")),
      el("div", { role: "group", "aria-label": t("Navegació de la setmana", "Navegación de la semana") }, button(t("Setmana anterior", "Semana anterior"), move(-1)), range, button(t("Setmana següent", "Semana siguiente"), move(1))),
      el("table", { role: "grid" }, body), slots, choose);
    if (trick === "calendar error") { for (let i = 0; i < 7; i++) full.add(plus(monday, i)); draw(); return void root.append(alert("alert", failure())); }
    if (s.swapAtBooking === "calendar") sessionStorage.ward = "1";
    await show(first);
    if (current()) void check();
  }

  return {
    "/llistat-notificacions": notifications, "/e-consulta": eConsulta, "/e-consulta/atencio-primaria": mailbox, "/medicacio/historial": previousMeds,
    "/informacio-clinica/diagnostics": diagnoses(false), "/informacio-clinica/diagnostics-inactius": diagnoses(true), "/cites-agenda/llistes-espera": waitingLists,
    "/cites-agenda/agenda/cites-anteriors": pastVisits, "/cites-agenda": section, "/cites-agenda/solicitud": reasons, "/cites-agenda/solicitud/proposta": proposal, "/cites-agenda/solicitud/error-solicitud": refused, "/cites-agenda/solicitud/confirmada": confirmed, "/cites-agenda/solicitud/refinament-verola-mico": steps, "/pxm/cites/refinament-verola-mico": steps, "/gestions-tramits/baixa-medica": steps, "/cites-agenda/solicitud/proposta/modificar-data": calendar,
  };
}
