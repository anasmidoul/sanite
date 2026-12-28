import type { ItemScreen, Labels, LinkedPage, Screen } from "./labels.ts";

export type Query =
  | { op: "person.open"; despiteDialog?: boolean }
  | { op: "person.read" | "person.close" | "logout" | "logout.confirm" | "back" }
  | { op: "list"; screen: Screen }
  | { op: "open"; screen: ItemScreen; index: number; signature: string }
  | { op: "next"; page: number }
  | { op: "file"; index: number; signature: string }
  | { op: "since"; day: string }
  | { op: "detail"; screen: ItemScreen }
  | { op: "expand" | "unfold" }
  | { op: "follow"; to: LinkedPage }
  | { op: "booking" | "access" | "change" | "leave" }
  | { op: "send" | "drop"; shown: string }
  | { op: "reason"; index: number; signature: string }
  | { op: "week"; after: string }
  | { op: "day"; day: string }
  | { op: "hour" | "choose"; day: string; time: string }
  | { op: "still"; from?: string }
  | { op: "inspect.open"; screen: ItemScreen }
  | { op: "inspect"; menuOnly: boolean; labels: string[]; careLabels: string[]; tags: string[]; roles: string[] };

export interface Card {
  section: string; name: string; before: string[]; after: string[];
  /** Past visits only: the second heading. "before" then holds the kind of visit, and "after" the lines without a label. */
  titles?: string[];
  /** Waiting lists only: what is under the button of the card, once that is open. */
  rows?: Row[] | null;
}

export interface ListState {
  onPath: boolean; header: boolean; busy: boolean; titled: boolean; framed: boolean; captcha: boolean; expired: boolean; dialog: boolean;
  error: boolean; empty: boolean; odd: boolean; pager: boolean; notices: string[]; cards: Card[];
  /** LMS's page control under reports and notifications: the page shown, whether another follows, and how many there are. */
  page: { number: number; next: boolean; total: number | null } | null;
  /** Notifications only: how many LMS counts as unread, over all pages. */
  unread?: number | null;
}

export type Row = [label: string, value: string];

export interface DetailState {
  onPath: boolean; busy: boolean; expired: boolean; error: boolean; title: string; alerts: string[];
  /** Medication: the collapsible blocks, by key. */
  blocks: Record<string, { open: boolean; rows: Row[]; meals: Row[] }>;
  /** Appointment. */
  ready: boolean; /** Something is on it that "rows" does not hold. */ more: boolean; modality: string[]; rows: Row[]; contact: Row[];
}

/** Online booking: what is on screen, whichever of its pages it is. */
export interface BookingState {
  /** "unknown" is a booking page the tool must not touch. "elsewhere" is any other page of LMS. */
  where: keyof Labels["booking"]["paths"] | "unknown" | "elsewhere";
  header: boolean; busy: boolean; captcha: boolean; expired: boolean; dialog: boolean; title: string;
  /** A message, a question or a field that the tool does not know. */ strange: boolean;
  /** Something is missing, or in another shape. */ odd: boolean;
  /** The last button was pressed since the tool chose a reason, by the person or by the tool. */ pressed: boolean;
  /** LMS's messages by their name in labels.ts. "notices": the same in full, but for the one that holds the patient's phone number. */
  said: string[]; notices: string[];
  reasons: { section: string; title: string }[];
  /** LMS's older page of requests, with its button for the older booking site. */ opens: boolean;
  kind: "slot" | "request" | "document" | null; rows: Partial<Record<keyof Labels["booking"]["rows"] | "centre" | "modality", string>>;
  /** The Monday shown, the days that are not hidden, and the hours of the one chosen day. */
  week: string | null; days: { day: string; open: boolean; chosen: boolean }[]; hours: { time: string; chosen: boolean }[];
}

/** Whether any page is ready. "left" is whether the page it came from is gone. The size only serves to notice that it still changes. */
export interface Stillness { left: boolean; header: boolean; busy: boolean; captcha: boolean; expired: boolean; size: number }

/** [tag, role, label, own text, frame, children]: numbers only, so no page text can cross. -1 is absent, -2 is "something else". */
export type Shape = [number, number, number, number, number, Shape[]];

/**
 * Runs inside the page, in an isolated world, as one self-contained function.
 * It reads only what is displayed. It never touches cookies, storage, history entries, the referrer or full addresses.
 * Its only clicks are the ones in "press" below. It writes nothing in the page but marks of its own ("data-sanite"), to know whether the last button of a booking was pressed.
 */
export function agent(q: Query, L: Labels, origin: string, loginPaths: string): unknown {
  // Must stay first: this code can only ever look at a page on the exact LMS origin that is not a login page.
  if (location.origin !== origin || new RegExp(loginPaths).test(location.pathname)) return { gone: true };
  // Chrome marks a page that Google has rewritten so. Its words are no longer those of LMS.
  if (/\btranslated-(ltr|rtl)\b/.test(document.documentElement.className)) return { translated: true };

  const norm = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim().replace(/\s*:$/, "").toLowerCase();
  const is = (s: string | null, labels: string[]) => s !== null && labels.some((l) => norm(l) === norm(s));
  const seen = (el: Element) => el.checkVisibility({ checkVisibilityCSS: true }) && !el.closest('[aria-hidden="true"],[inert]');
  const text = (el: Element | null | undefined) => (el instanceof HTMLElement ? el.innerText.trim() : "");
  const all = (root: ParentNode | null, selector: string) => (root ? [...root.querySelectorAll(selector)].filter(seen) : []);
  const header = () => all(document, "[aria-label]").some((el) => is(el.getAttribute("aria-label"), L.profileButton));
  const captcha = () => all(document, 'iframe[src*="captcha" i],iframe[src*="turnstile" i],iframe[src*="challenges." i]').length > 0;
  const labelled = (el: Element, labels: string[]) => is(el.getAttribute("aria-label"), labels) || is(text(el), labels);
  const onPath = (path: string) => location.pathname.replace(/\/$/, "") === `/v2${path}`;

  const press = (el: Element | undefined, sends = false) => {
    if (!(el instanceof HTMLElement)) return { pressed: false };
    if (sends) return el.click(), { pressed: true };
    // Pressing a notification, or "mark all as read", cannot be undone. In that page only the next button may ever be pressed.
    if (onPath(L.notifications.path) && main?.contains(el) && el !== nextPage()) return { pressed: false };
    if (forbidden(el) || (bookingPage && !menu?.contains(el) && [main, ...dialogs].some((part) => part?.contains(el)) && !bookingControls().includes(el))) return { pressed: false };
    el.click();
    return { pressed: true };
  };

  /** Whether pressing it could send, book, cancel, mark as read or upload something, because of what it is, what is in it, or what it is in. */
  function forbidden(el: Element) {
    const letters = (s: string) => s.normalize("NFKD").replace(/\(.*/s, "").replace(/[^a-z]/gi, "").toLowerCase();
    const never = L.never.names.flatMap((name) => ["", ...L.never.before].map((b) => letters(b + name)));
    const family = [...el.querySelectorAll("*")];
    for (let e: Element | null = el; e; e = e.parentElement) family.push(e);
    return family.some((e) => {
      const label = e.getAttribute("aria-label") ?? "";
      return L.never.ids.includes(e.id) || e.matches('input[type="file"]') || (e instanceof HTMLLabelElement && e.control !== null && e.control !== el) || L.never.notification.some((n) => label.startsWith(n)) ||
        [label, e.getAttribute("title") ?? "", e.getAttribute("value") ?? "", text(e), e.textContent ?? ""].some((name) => never.includes(letters(name)));
    });
  }

  const main = all(document, '[role="region"],main').find((el) => is(el.getAttribute("aria-label"), L.main)) ?? null;
  const dialogs = all(document, 'dialog,[role="dialog"],[role="alertdialog"]');
  const menu = dialogs.find((d) => all(d, "h1,h2,h3").some((h) => is(text(h), L.profileMenu)));
  const otherDialog = () => dialogs.some((d) => d !== menu);
  const busy = () => all(main, '[role="progressbar"],[aria-busy="true"]').length > 0;
  const alerts = () => all(main, '[role="alert"]').map(text).filter(Boolean);
  const expired = () => all(document, '[role="alert"],[role="status"],p').some((el) => is(text(el), L.expired));

  /** Elements that directly hold text. */
  const leaves = (root: Element) =>
    all(root, "*").filter((el) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.nodeValue!.trim()));

  function person() {
    const header = menu?.querySelector("header");
    if (!header) return { found: null };
    const words = leaves(header).map(text).filter((t) => !is(t, L.profileMenu) && !is(t, L.changeProfile));
    if (words.some((w) => !w)) return { found: null };
    const at = words.findIndex((w) => is(w, L.consulting));
    // Either [account] or [account, "Consultant", person]. Anything else is unclear.
    if (at === -1) return { found: words.length === 1 ? { name: words[0], representedBy: null } : null };
    return { found: words.length === 3 && at === 1 ? { name: words[2], representedBy: words[0] } : null };
  }

  const isPager = (el: Element) => labelled(el, L.pager) || /^\d{1,3}$/.test(text(el));

  /** Reports have no heading or link of their own: a date, a title and a line with centre and service, in that order, and nothing else. */
  function reports() {
    const found = all(main, "span").flatMap((date) => {
      const box = date.parentElement!;
      const [first, title, place, ...rest] = [...box.children];
      if (first !== date || title?.tagName !== "P" || place?.tagName !== "P" || rest.length) return [];
      const files = all(box.parentElement, "a,button");
      const file = (labels: string[]) => files.find((b) => labels.some((l) => norm(b.getAttribute("aria-label") ?? "").startsWith(`${norm(l)} -`)));
      const pdf = file(L.reportDocument);
      const after = [text(place), ...(pdf ? ["pdf"] : []), ...(file(L.reportImage) ? ["image"] : [])];
      return [{ el: pdf, card: { section: "", name: text(title), before: [text(date)], after } }];
    });
    return { found, odd: false };
  }

  /** A date, a title and a text, in that order and each in its place even if empty. Then LMS's words for a link, if it leads outside. */
  function notifications() {
    const section = all(main, "h2").find((h) => is(text(h), L.notifications.heading))?.closest("section") ?? null;
    const flat = (s: string | null) => (s ?? "").replace(/\s+/g, "").toLowerCase();
    const items = all(section, "li");
    const found = items.flatMap((li) => {
      const el = li.firstElementChild!;
      const [box, ...others] = [...(el?.children ?? [])].filter(seen);
      const parts = [...(box?.children ?? [])];
      if (li.children.length !== 1 || !el.matches('[role="button"]') || others.length || !/^SPAN SPAN SPAN( DIV)?$/.test(parts.map((p) => p.tagName).join(" "))) return [];
      const [date, title, body, ...link] = parts.map(text) as [string, string, string, ...string[]];
      // Only this label says whether it is read. LMS writes it in Spanish in every language. A text could say "Leída" too, so all of it must match.
      const state = ["Leída", "No leída"].find((word) => flat(el.getAttribute("aria-label")) === flat(`Notificación: ${title}. ${body}. ${word}. Fecha: ${date}`));
      return state ? [{ el, card: { section: state === "Leída" ? "read" : "unread", name: title, before: [date], after: [body, ...link] } }] : [];
    });
    const { markAll, pending } = L.notifications;
    const count = all(section, "button").map((b) => /^(.+?)(?: \((\d+) (.+)\))?$/.exec(text(b))).find((m) => m && is(m[1]!, markAll) && (!m[3] || is(m[3], pending)));
    return { found, odd: found.length !== items.length || all(section, '[role="button"]').length !== items.length, unread: count ? Number(count[2] ?? 0) : null };
  }

  /** A state, a guide date, a title and two lines, and a button that shows the rest: each a label and its value. */
  function waitingLists() {
    let odd = false;
    const buttons = all(main, "button[aria-controls][aria-expanded]");
    const found = buttons.map((el) => {
      const lines = all(el.parentElement, "p,h2");
      const at = lines.findIndex((l) => l.tagName === "H2");
      const body = document.getElementById(el.getAttribute("aria-controls")!);
      const words = [...new Set(all(body, "p").map((p) => p.parentElement!))].map((box) => [...box.children]);
      if (at === -1 || !body || lines.filter((l) => l.tagName === "H2").length > 1 || words.some((w) => w.length !== 2 || w.some((p) => p.tagName !== "P"))) odd = true;
      const card: Card = { section: "", name: text(lines[at]), before: lines.slice(0, at).map(text), after: lines.slice(at + 1).map(text), rows: el.getAttribute("aria-expanded") === "true" ? words.map(([label, value]): Row => [text(label), text(value)]) : null };
      return { el, card };
    });
    return { found, odd: odd || all(main, "h2").length !== found.length };
  }

  const nextPage = () => all(main, "button").find((b) => labelled(b, L.nextPage)) as HTMLButtonElement | undefined;

  function page(): ListState["page"] {
    const next = nextPage();
    const number = all(next?.parentElement ?? null, "p").map(text).find((t) => /^\d+$/.test(t));
    if (!next || !number) return null;
    const total = all(main, "p").map((p) => /^\(Mostran[dt]o? \d+ de (\d+)\)$/.exec(text(p))?.[1]).find(Boolean);
    return { number: Number(number), next: !next.disabled, total: total ? Number(total) : null };
  }

  function cards(screen: Exclude<Screen, "reports" | "notifications" | "waiting-lists">) {
    const S = L[screen];
    let section: string | null = null;
    const found: { el: Element; card: Card }[] = [];
    const filled = new Set<string>();
    let odd = false;
    let strange = false; // Under a heading that the tool does not know.
    const known = Object.entries(S.sections) as [string, string[]][];
    for (const el of all(main, "h1,h2,h3,li,article,tr,button,[role=button],a")) {
      const button = el.closest('button,[role="button"],a');
      if (button && button !== el) continue;
      if (/^H[12]$/.test(el.tagName)) {
        section = known.find(([, labels]) => is(text(el), labels))?.[0] ?? (is(text(el), S.otherSections) ? "" : null);
        if (section) filled.delete(section);
        strange = section === null && el.tagName === "H2" && text(el) !== "";
        continue;
      }
      const heading = button ? all(el, "h3") : [];
      if (heading.length) {
        if (section === "" || is(text(heading[0]), S.otherSections)) continue;
        const name = text(heading[0]);
        const lines = all(el, "h3,p");
        const at = lines.indexOf(heading[0]!);
        const before = lines.slice(0, at).map(text);
        const after = lines.slice(at + 1).map(text);
        // Only what carries the mark of a real card may ever be pressed: "Vigència: ..." or "date · time".
        // LMS leaves that line empty for a visit without a date.
        const dated = "dated" in S ? S.dated : null;
        const mark = dated ?? (screen === "meds" ? L.meds.validity : screen === "previous-meds" ? L["previous-meds"].ended : null);
        const marked = mark ? (dated ? before : after).some((t) => mark.some((v) => norm(t).startsWith(norm(v)))) : /\S · \S/.test(name) || (!name && heading.length > 1);
        if (section === null || !marked) { odd = true; continue; }
        filled.add(section);
        // The kind and the title of a visit can each be missing. Only their place in the card tells which is which.
        const [beside, inside] = [true, false].map((b) => all(el, "p").filter((p) => (p.parentElement === heading[0]!.parentElement) === b).map(text));
        found.push({ el, card: screen === "past-appointments" ? { section, name, before: inside!, after: beside!, titles: heading.slice(1).map(text) } : { section, name, before, after } });
      } else if (section && el.tagName === "H3" && is(text(el), S.empty)) {
        filled.add(section);
      } else if ((section || (strange && !button)) && (el.tagName === "H3" || (button && !isPager(el)) || (/^(LI|ARTICLE|TR)$/.test(el.tagName) && !all(el, "button h3,a h3,[role=button] h3").length))) {
        odd = true; // Something is listed that is not a card we understand.
      }
    }
    // A list heading with nothing readable under it is not an empty list.
    for (const [key, labels] of known) if (all(main, "h2").some((h) => is(text(h), labels)) && !filled.has(key)) odd = true;
    return { found, odd };
  }

  function list(screen: Screen): ListState {
    const S = L[screen];
    const { found, odd, unread } = screen === "reports" ? { ...reports(), unread: undefined } : screen === "notifications" ? notifications() : screen === "waiting-lists" ? { ...waitingLists(), unread: undefined } : { ...cards(screen), unread: undefined };
    // The text of an item is never LMS's word about the list.
    const outside = (el: Element) => !el.closest('button,a,[role="button"]');
    const blocks = all(main, "h1,h2,h3,p,span,div").filter(outside);
    const said = (labels: string[]) => blocks.filter((el) => is(text(el), labels));
    const shown = alerts().filter((a) => !is(a, S.notices)); // Some of what it always says is in the form of an alert.
    const starting = (labels: string[]) => leaves(main ?? document.createElement("div")).filter(outside).map(text).filter((t) => labels.some((l) => norm(t).startsWith(norm(l))));
    const counters = starting(L.counter);
    // LMS says "none" also for an answer without content. Its bell can tell that this is not so.
    const lost = screen === "notifications" && !found.length && said(S.empty).length > 0 && all(document, "[aria-label]").some((el) => is(el.getAttribute("aria-label"), L.notifications.bell));
    const error = said(S.errors).length > 0 || lost;
    return {
      onPath: onPath(S.path),
      header: header(),
      busy: busy(),
      titled: all(main, "h1").some((h) => is(text(h), S.title)),
      framed: all(main, "iframe").length > 0,
      captcha: captcha(),
      expired: expired(),
      dialog: otherDialog(),
      error,
      empty: !error && !odd && !found.length && !shown.length && said(S.empty).length > 0,
      odd,
      pager:
        counters.length > 0 ||
        all(main, 'button,a,[role="button"],[role="link"]').some(isPager) ||
        all(main, "[aria-label]").some((el) => is(el.getAttribute("aria-label"), L.pagerRegion)),
      notices: [...new Set([...said(S.notices).map(text), ...counters, ...starting(L.filter), ...shown])],
      cards: found.map((f) => f.card),
      page: page(),
      unread,
    };
  }

  const bookingPage = /^\/v2\/(cites-agenda\/solicitud|gestions-tramits|pxm)\b/.test(location.pathname);
  const bookingAt = (page: keyof Labels["booking"]["paths"]) => onPath(L.booking.paths[page]);

  /** The reasons under LMS's own section headings. Below them are links to other pages, which are not reasons. */
  function reasons() {
    const B = L.booking;
    let section: string | null = null;
    let odd = false;
    const bare = new Set<string>();
    const found: { el: Element; reason: BookingState["reasons"][number] }[] = [];
    for (const el of bookingAt("list") ? all(main, 'h1,h2,h3,h4,[role="link"]') : []) {
      if (el.parentElement!.closest('[role="link"]')) continue;
      if (el.getAttribute("role") !== "link") {
        section = is(text(el), B.sections) ? text(el) : is(text(el), B.otherSections) ? "" : null;
        if (section) bare.add(section);
        continue;
      }
      if (section === "") continue;
      const title = leaves(el).map(text).filter((t) => !is(t, B.linkAction))[0];
      const label = el.getAttribute("aria-label");
      if (title && is(title, B.assistant)) continue;
      if (!section || !title || (label !== null && !is(label, B.linkTo.map((l) => `${l} ${title}`)))) { odd = true; continue; }
      bare.delete(section);
      found.push({ el, reason: { section, title } });
    }
    return { found, odd: odd || bare.size > 0 };
  }

  const cells = () => (bookingAt("calendar") ? ([...(main?.querySelectorAll('td[role="gridcell"][data-ymd]') ?? [])] as HTMLElement[]) : []);
  const isChosen = (cell: Element) => cell.getAttribute("aria-selected") === "true";
  const openDay = (cell: Element) => seen(cell) && cell.getAttribute("aria-disabled") !== "true";
  const hourGroup = () => (bookingAt("calendar") ? all(main, '[role="radiogroup"]').find((g) => is(g.getAttribute("aria-label"), L.booking.hours)) : undefined);
  const hourButtons = () => all(hourGroup() ?? null, '[role="radio"]');
  const chooseButton = () => (bookingAt("calendar") ? (all(main, "button") as HTMLButtonElement[]).find((b) => labelled(b, L.booking.choose) && !b.disabled) : undefined);
  const changeLink = () => (bookingAt("proposal") ? all(main, "button").find((b) => labelled(b, L.booking.change)) : undefined);
  const nextWeek = () => (bookingAt("calendar") ? all(main, "button").find((b) => labelled(b, L.booking.nextWeek)) : undefined);

  /** The next step out of these pages: LMS's own button, or its answer to a question the tool knows. */
  function wayOut() {
    const asked = dialogs.find((d) => d !== menu);
    if (!asked) return all(main, "button").find((b) => labelled(b, bookingAt("calendar") ? L.booking.back : L.booking.leave));
    const question = L.booking.questions.find(({ ask }) => leaves(asked).some((el) => is(text(el), ask)));
    return question && all(asked, "button").find((b) => labelled(b, question.answer));
  }

  /** On LMS's older page of requests: opens the older booking site in a new tab. */
  function accessButton() {
    const places = bookingAt("list") ? all(main, "li").filter((li) => all(li, "h2").some((h) => is(text(h), L.booking.oldSite))) : [];
    const buttons = places.flatMap((li) => all(li, "button").filter((b) => labelled(b, L.booking.access)));
    return buttons.length === 1 ? buttons[0] : undefined;
  }

  /** The only things that may ever be pressed inside LMS's booking pages, or in a window over them. */
  function bookingControls(): (Element | undefined)[] {
    const loggingOut = dialogs.find((d) => leaves(d).some((el) => is(text(el), L.logoutQuestion)));
    return [...reasons().found.map((f) => f.el), accessButton(), changeLink(), nextWeek(), ...cells().filter(openDay), ...hourButtons(), chooseButton(), wayOut(), ...all(loggingOut ?? null, "button").filter((b) => is(text(b), L.logoutAccept))];
  }

  /** What labels.ts calls one of LMS's messages in its booking pages. */
  const nameOf = (message: string) => Object.entries(L.booking.messages).find(([, starts]) => starts.some((s) => norm(message).startsWith(norm(s))))?.[0];
  /** Where LMS says that it could not do what was asked, but for what "watchLastButton" has put aside. */
  const failures = (root: ParentNode | null) => (all(root, '[role="alert"],[role="status"]') as HTMLElement[]).filter((el) => nameOf(text(el)) === "error" && !el.dataset.sanite);

  /** Notes in the page, for the commands that follow, that its last button was pressed: also by the person, and also when LMS shows no sign of sending. */
  function watchLastButton() {
    const mark = document.documentElement.dataset;
    mark.sanite = "not pressed";
    addEventListener("click", (event) => {
      const { target } = event;
      if (!(target instanceof Element) || !L.never.ids.some((id) => target.closest(`#${id}`))) return;
      if (mark.sanite === "dropped") return event.preventDefault(), event.stopImmediatePropagation();
      mark.sanite = "pressed";
      for (const el of failures(document)) el.dataset.sanite = "old"; // It says nothing about this press.
    }, true);
    // Once it has sent, LMS goes on to another page. A slot that comes after that is another one.
    navigation.addEventListener("currententrychange", () => { if (mark.sanite === "pressed" && !bookingAt("proposal")) mark.sanite = "gone on"; });
  }

  function booking(): BookingState {
    const B = L.booking;
    const where = (Object.keys(B.paths) as (keyof typeof B.paths)[]).find(bookingAt) ?? (bookingPage ? "unknown" : "elsewhere");
    const { found, odd } = reasons();
    const messages = all(main, '[role="alert"],[role="status"]').flatMap((el) => (all(el, "p").length ? all(el, "p") : [el])).map(text).filter(Boolean);
    const named = messages.map(nameOf);
    const group = hourGroup();
    // A field may only be the optional comment, or the hours.
    const fields = all(main, 'input,select,textarea,fieldset,iframe,[role="radiogroup"],[role="radio"],[role="checkbox"],[role="combobox"],[contenteditable]')
      .filter((f) => !(group?.contains(f) || (where === "proposal" && f.tagName === "TEXTAREA")));

    const heading = all(main, "h2").find((h) => is(text(h), B.slot));
    const kind = where !== "proposal" ? null : all(main, "p").some((p) => is(text(p), B.document)) ? "document" : all(main, "h2").some((h) => is(text(h), B.request)) ? "request" : heading ? "slot" : null;
    const rows: BookingState["rows"] = {};
    if (kind === "slot") {
      const box = heading!.closest("section");
      const lines = all(box, "p");
      const isLabel = (el: Element | undefined) => is(text(el), Object.values(B.rows).flat());
      for (const [name, labels] of Object.entries(B.rows)) {
        const [at, ...more] = lines.flatMap((p, i) => (is(text(p), labels) ? [i] : []));
        // Its place and its id must both say that this is the value of that label.
        if (at !== undefined && !more.length && lines[at + 1]?.id === `proposal-${name}-value`) rows[name as keyof typeof rows] = text(lines[at + 1]);
      }
      // The centre has no label: it is the line between the service and the professional.
      const service = lines.findIndex((p) => p.id === "proposal-service-value");
      const centre = lines[service + 1];
      if (service !== -1 && centre && !centre.id && !isLabel(centre) && isLabel(lines[service + 2])) rows.centre = text(centre);
      const kinds = leaves(box ?? heading!).map(text).filter((t) => is(t, B.visitKinds));
      if (kinds.length === 1) rows.modality = kinds[0]!;
    }

    const week = cells();
    const chosen = week.filter((c) => seen(c) && isChosen(c));
    // LMS can leave the hours of a day of another week on screen. Hours belong to the one day chosen in this week, or to none.
    const hours = chosen.length === 1 ? hourButtons().map((r) => ({ time: text(r), chosen: r.getAttribute("aria-checked") === "true" })) : [];
    const mark = document.documentElement.dataset.sanite;
    return {
      where, header: header(), captcha: captcha(), expired: expired(), dialog: otherDialog(), pressed: mark === "pressed" || mark === "gone on",
      busy: busy() || (mark === "pressed" && !failures(main).length) || all(main, "[aria-label]").some((el) => is(el.getAttribute("aria-label"), B.hoursLoading)),
      title: text(all(main, "h1")[0]),
      strange: where !== "list" && (named.includes(undefined) || fields.length > 0 || (kind === "slot" && leaves(main!).some((el) => is(text(el), B.mustWrite)))),
      odd: odd || hours.some((h) => !/^\d{2}:\d{2}$/.test(h.time)) || (where === "calendar" && week.length > 0 && (week.length !== 7 || chosen.length > 1)),
      said: named.filter((n) => n !== undefined), notices: [...new Set(messages.filter((_, i) => named[i] !== "phone" && named[i] !== "updated" && (named[i] || where === "list")))],
      reasons: found.map((f) => f.reason), opens: accessButton() !== undefined, kind, rows,
      week: week[0]?.dataset.ymd ?? null, days: week.filter(seen).map((c) => ({ day: c.dataset.ymd!, open: openDay(c), chosen: isChosen(c) })), hours,
    };
  }

  /** The block around one accordion button: the largest ancestor that holds no other accordion button. */
  function blockOf(button: Element) {
    let el = button;
    while (el.parentElement && el.parentElement !== main && el.parentElement.querySelectorAll("button[aria-expanded]").length === 1) el = el.parentElement;
    return el;
  }

  const accordions = () =>
    all(main, "button[aria-expanded]").flatMap((button) => {
      const key = Object.entries(L.medDetail).find(([, labels]) => is(text(button.querySelector("h1,h2,h3")) || text(button), labels))?.[0];
      return key ? [{ key, button }] : [];
    });

  function detail(screen: ItemScreen): DetailState {
    const S = L[screen];
    const state: DetailState = {
      onPath: onPath(S.detailPath), busy: busy(), expired: expired(), error: all(main, "p").some((p) => is(text(p), S.errors)),
      title: text(all(main, "h1").find((h) => !h.closest("button"))), alerts: alerts(), blocks: {}, ready: false, more: false, modality: [], rows: [], contact: [],
    };
    if (screen === "meds") {
      const known = [...Object.values(L.medRows).flat(), ...L.medOtherRows];
      for (const { key, button } of accordions()) {
        const items = all(blockOf(button), "li");
        // Every row must be a meal and its dose, or a label the tool knows and its value. Nothing else may stand in the block.
        state.more ||= leaves(blockOf(button)).some((el) => !button.contains(el) && !el.closest("li")) ||
          items.some((li) => !["SPAN SPAN", "P P"].includes([...li.children].filter((c) => c.tagName !== "IMG").map((c) => c.tagName).join(" ")) || (li.querySelector(":scope > p") !== null && !is(text(li.querySelector(":scope > p")), known)));
        const pairs = (tag: string) =>
          items.map((li) => [...li.children].filter((c) => c.tagName === tag)).filter((c) => c.length === 2).map((c): Row => [text(c[0]), text(c[1])]);
        state.blocks[key] = { open: button.getAttribute("aria-expanded") === "true", rows: pairs("P"), meals: pairs("SPAN") };
      }
      state.more ||= all(main, "button[aria-expanded]").length > accordions().length;
      return state;
    }
    const parts = all(main, "h2,h3,p");
    const start = parts.findIndex((el) => el.tagName === "H2" && is(text(el), L.appointmentInfo));
    state.ready = start !== -1;
    const first = parts.findIndex((el, i) => i > start && el.tagName === "H3");
    if (state.ready && first !== -1) state.modality = parts.slice(start + 1, first).map(text).filter(Boolean);
    const end = parts.findIndex((el, i) => i > start && el.tagName === "H2");
    const known = [...Object.values(L.appointmentRows).flat(), ...L.appointmentPlace];
    // A heading is followed by one text and nothing else until the next heading.
    state.more = first !== -1 && parts.slice(first, end === -1 ? undefined : end).some((el) => {
      if (el.tagName !== "H3") return false;
      const next = el.nextElementSibling;
      const after = next?.tagName === "P" ? next.nextElementSibling : next;
      return !is(text(el), known) || Boolean(after && after.tagName !== "H3" && seen(after) && (text(after) || after.querySelector("button,a")));
    });
    // Before the first h2 only the title, and between the first heading and the next h2 only headings, each with its one text.
    const near = (el: Element, at: Element, side: number) => Boolean(at.compareDocumentPosition(el) & side);
    state.more ||= state.ready && first !== -1 && leaves(main!).some((el) => !el.closest('h1,button,a,[role="alert"]') && !is(text(el), L.appointmentUntitled) &&
      (near(el, parts[start]!, Node.DOCUMENT_POSITION_PRECEDING) || (!el.closest("h2,h3,p") && near(el, parts[start]!, Node.DOCUMENT_POSITION_FOLLOWING) && near(el, parts[first]!, Node.DOCUMENT_POSITION_PRECEDING)) || (!el.closest("h3") && near(el, parts[first]!, Node.DOCUMENT_POSITION_FOLLOWING) && (end === -1 || near(el, parts[end]!, Node.DOCUMENT_POSITION_PRECEDING)) && el.closest("p")?.previousElementSibling?.tagName !== "H3")));
    state.more ||= state.ready && parts.slice(start + 1).some((el) => el.tagName === "H2" && text(el) && !is(text(el), L.appointmentActions));
    for (const el of parts) {
      const next = el.nextElementSibling;
      if (next?.tagName !== "P") continue;
      if (el.tagName === "H3") state.rows.push([text(el), text(next)]);
      else if (el.tagName === "P" && is(text(el), L.appointmentCentre)) state.contact.push([text(el), text(next)]);
    }
    return state;
  }

  /** Booking pages whose mere structure gives away the reason for the visit or its kind. Only the calendar looks the same for every reason. */
  function telling() {
    const step = /^\/v2\/(?:cites-agenda\/solicitud|gestions-tramits|pxm)\/(.+?)\/?$/.exec(location.pathname)?.[1];
    return step !== undefined && step !== "proposta/modificar-data";
  }
  // Pages whose title names a medicine, a visit or the reason for one.
  const personalTitle = [L.meds.detailPath, L.appointments.detailPath, "/cites-agenda/solicitud/proposta/modificar-data"].some(onPath);
  // The older versions of these pages, in a frame, could show the same things that are kept back outside it.
  const hiddenFrames = /^\/v2\/(cites-agenda\/solicitud|gestions-tramits)\b/.test(location.pathname);

  /** "labels" is what may be printed here; positions count in this list. */
  function shape(el: Element, labels: string[], tags: string[], roles: string[]): Shape {
    const find = (values: string[], value: string | null) => (value === null || !value.trim() ? -1 : ((i) => (i < 0 ? -2 : i))(values.findIndex((v) => norm(v) === norm(value))));
    const own = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.nodeValue!).join(" ");
    let frame = 0;
    let kids: Element[] = el.tagName.toLowerCase() === "svg" ? [] : [...el.children, ...(el.shadowRoot?.children ?? [])];
    if (el instanceof HTMLIFrameElement) {
      // Pages from any other site stay unreadable here: the browser itself returns nothing for them.
      const body = el.contentDocument?.body;
      frame = !body ? 2 : el.contentDocument!.URL === "about:blank" ? 3 : hiddenFrames ? 4 : 1;
      kids = body && frame !== 4 ? [body] : [];
    }
    // The older booking site has no such labels. There its public ids and classes say what a block is.
    const label = el.getAttribute("aria-label") ?? [`#${el.id}`, ...[...el.classList].map((c) => `.${c}`)].find((n) => labels.includes(n)) ?? null;
    // A name or title can happen to equal a label. Inside a card, or a page in a frame, nothing is printed.
    const card = el.matches('button,a,[role="button"],[role="link"]') && (text(el).includes("\n") || (el.hasAttribute("aria-label") && !is(el.getAttribute("aria-label"), labels)));
    const inside = card || frame || (personalTitle && el.tagName === "H1" && !el.closest("button")) ? [] : labels;
    // A mark in the bell, or an icon in a card, can tell whether something is unread.
    if (is(el.getAttribute("aria-label"), L.links.notifications.link)) kids = [];
    kids = kids.filter((k) => !/^(script|style|noscript|template|link|meta)$/i.test(k.tagName) && k.checkVisibility({ checkVisibilityCSS: true }) && !(!inside.length && k.getAttribute("aria-hidden") === "true"));
    // What follows a label is its value, also when it reads like another label.
    let value = false;
    return [find(tags, el.tagName), find(roles, el.getAttribute("role")), find(labels, label), find(inside, own), frame, kids.map((k) => {
      const kid = shape(k, value ? [] : inside, tags, roles);
      value = !value && /^(H3|P)$/.test(k.tagName) && is(text(k), labels);
      return kid;
    })];
  }

  switch (q.op) {
    case "person.open":
      // A notice may be waiting for an answer that only the user can give.
      if (otherDialog() && !q.despiteDialog) return { pressed: false, dialog: true };
      if (menu) return { pressed: true };
      return { ...press(all(document, "button,a,[role=button]").find((el) => is(el.getAttribute("aria-label"), L.profileButton))), loaded: document.readyState === "complete" };
    case "person.read":
      return { ...person(), old: all(menu ?? null, "a,button,[role=button]").some((el) => labelled(el, L.links["old-notifications"].link)) };
    case "person.close":
      return menu ? press(all(menu, "button,a,[role=button]").find((el) => labelled(el, L.profileMenuClose))) : { pressed: true };
    case "logout":
      return press(menu && all(menu, "button,a,[role=button]").find((el) => labelled(el, L.logout)));
    case "logout.confirm": {
      // Only the button in the window that asks exactly this question.
      const question = dialogs.find((d) => leaves(d).some((el) => is(text(el), L.logoutQuestion)));
      return press(question && all(question, "button").find((el) => is(text(el), L.logoutAccept)));
    }
    case "list":
      return list(q.screen);
    case "open": {
      const { found } = cards(q.screen);
      return JSON.stringify(found.map((f) => f.card)) === q.signature ? press(found[q.index]?.el) : { pressed: false };
    }
    case "next":
      // Pressing twice must not skip a page.
      return press(page()?.number === q.page && !otherDialog() ? nextPage() : undefined);
    case "file": {
      const { found } = reports();
      return press(!otherDialog() && JSON.stringify(found.map((f) => f.card)) === q.signature ? found[q.index]?.el : undefined);
    }
    case "follow": {
      const { under, link } = L.links[q.to];
      const heading = under?.length ? all(main, "h2").find((h) => is(text(h), under)) : undefined;
      const place = under === null ? main : under.length ? heading?.parentElement : document;
      if (otherDialog()) return { pressed: false, dialog: true };
      // A card can say more than its title, so there the title itself is pressed.
      const controls = 'a,button,[role="button"],[role="link"]';
      const found = q.to === "request" && main ? leaves(main) : all(place ?? null, controls);
      // LMS leaves out the section of past visits when it has loaded none. A heading that is not known here could be that section under another name, and a message can say that something did not load.
      const A = L.appointments;
      const headings = all(main, "h1,h2").map(text);
      const missing = onPath(A.path) && !heading && !alerts().length && !all(main, controls).some((el) => labelled(el, link)) && headings.some((h) => is(h, A.title)) && headings.every((h) => is(h, [...A.title, ...A.sections.upcoming, ...A.otherSections]));
      return { ...press(found.find((el) => labelled(el, link))), missing };
    }
    case "booking":
      return booking();
    case "access":
      return press(otherDialog() ? undefined : accessButton());
    case "reason": {
      const { found } = reasons();
      const reason = !otherDialog() && JSON.stringify(found.map((f) => f.reason)) === q.signature ? found[q.index]?.el : undefined;
      if (reason) watchLastButton();
      return press(reason);
    }
    case "change":
      return press(otherDialog() ? undefined : changeLink());
    case "week":
      // Pressing twice must not skip a week.
      return press(!otherDialog() && cells()[0]?.dataset.ymd === q.after ? nextWeek() : undefined);
    case "day":
      return press(otherDialog() ? undefined : cells().find((c) => c.dataset.ymd === q.day && openDay(c)));
    case "hour":
    case "choose": {
      const { days, hours, dialog } = booking();
      if (dialog || !days.some((d) => d.chosen && d.day === q.day)) return { pressed: false };
      const chosen = hours.filter((h) => h.chosen).map((h) => h.time).join();
      if (q.op === "choose") return press(chosen === q.time ? chooseButton() : undefined);
      return chosen === q.time ? { pressed: true } : press(hourButtons().find((b) => text(b) === q.time));
    }
    case "leave":
      return press(booking().pressed ? undefined : wayOut()); // LMS may be sending what is on screen.
    case "send":
    case "drop": {
      // "send" is the one press that changes something. Only LMS's own last button, under exactly the slot that was prepared, with nothing else open or asked.
      const s = booking();
      if (s.pressed) return { pressed: true }; // By the person, a moment ago. LMS can have gone on already. Never twice.
      const mark = document.documentElement.dataset;
      const buttons = (all(main, "button") as HTMLButtonElement[]).filter((b) => L.never.ids.includes(b.id) && labelled(b, L.booking.send) && !b.disabled);
      const button = mark.sanite === "not pressed" && buttons.length === 1 && s.kind === "slot" && !s.busy && !s.dialog && !s.strange && !s.odd && !s.captcha && !s.expired && !s.said.includes("error") && JSON.stringify([s.title, s.rows]) === q.shown ? buttons[0] : undefined;
      if (q.op === "send") return press(button, true);
      // Nobody has pressed it, and from this moment on it does nothing.
      if (button) mark.sanite = "dropped";
      return { pressed: false, dropped: button !== undefined };
    }
    case "since": {
      // The field cannot be typed in. This takes one step towards the wanted day, from whatever is on screen now.
      const field = (all(main, "input") as HTMLInputElement[]).find((i) => i.readOnly && i.getAttribute("aria-haspopup") === "dialog" && [...(i.labels ?? [])].some((l) => is(text(l), L.reportSince)));
      const calendar = dialogs.find((d) => is(d.getAttribute("aria-label"), L.reportSince));
      if (dialogs.some((d) => d !== menu && d !== calendar)) return { pressed: false, dialog: true };
      if (!calendar) return field?.value === q.day.split("-").reverse().join("/") ? { pressed: false, set: true } : press(field);
      const days = (all(calendar, "td[data-ymd]") as HTMLElement[]).filter((d) => !d.hasAttribute("data-outside-month"));
      const month = days[0]?.dataset.ymd!.slice(0, 7);
      // LMS also accepts a press on a day of the month before or after, so only the month on show counts.
      if (month === q.day.slice(0, 7)) return press(days.find((d) => d.dataset.ymd === q.day && d.getAttribute("aria-disabled") === "false"));
      return { ...press(all(calendar, "button").find((b) => month && is(b.getAttribute("aria-label"), month > q.day ? L.monthBefore : L.monthAfter))), month: true };
    }
    case "still":
      return { left: !q.from || !onPath(q.from), header: header(), busy: all(document, '[role="progressbar"],[aria-busy="true"]').length > 0, captcha: captcha(), expired: expired(), size: document.body.innerText.length + document.querySelectorAll("*").length };
    case "inspect.open":
      return press(otherDialog() ? undefined : cards(q.screen).found[0]?.el);
    case "detail":
      return detail(q.screen);
    case "expand": {
      const closed = accordions().find((a) => a.button.getAttribute("aria-expanded") === "false");
      return press(closed?.button);
    }
    case "unfold": {
      // Shows what is under each card. It is on the page already, so nothing is asked for.
      const closed = onPath(L["waiting-lists"].path) && !otherDialog() ? waitingLists().found.filter((f) => !f.card.rows) : [];
      return { ...press(closed[0]?.el), closed: closed.length };
    }
    case "back":
      history.back();
      return { pressed: true };
    case "inspect":
      if (telling()) return { telling: true };
      if (!/^\/v2\b/.test(location.pathname)) {
        // The older booking site. The first step of a form gives away the reason, so of a form only the other steps are shown.
        const steps = all(document, L.booking.olderSteps.join());
        if (!steps.length && /^\s*(pas|paso) 1\b/im.test(document.body.innerText)) return { telling: true };
        const [tag, role, , , , kids] = shape(document.body, q.labels, q.tags, q.roles);
        return [tag, role, -1, -1, 0, steps.length ? steps.map((s) => shape(s, q.labels, q.tags, q.roles)) : kids];
      }
      return shape((q.menuOnly && menu) || document.body, /^\/v2\/(e-consulta|cites-agenda\/solicitud)\b/.test(location.pathname) ? [...q.labels, ...q.careLabels] : q.labels, q.tags, q.roles);
  }
}

/**
 * Runs in the page's own world while one report is fetched, usually for a few seconds. LMS's button makes a file in memory
 * and saves it to disk. This takes the file from memory and stops the saving. It puts everything back when it ends. Null means no file came.
 */
export function catchFile(origin: string, loginPaths: string, ms: number): Promise<Blob | null> | null {
  if (location.origin !== origin || new RegExp(loginPaths).test(location.pathname)) return null;
  const make = URL.createObjectURL;
  const made = new Map<string, Blob>();
  return new Promise((resolve) => {
    const end = (file: Blob | null) => {
      URL.createObjectURL = make;
      removeEventListener("click", stop, true);
      clearInterval(timer);
      resolve(file);
    };
    const stop = (event: Event) => {
      const link = event.target;
      if (!(link instanceof HTMLAnchorElement) || !link.hasAttribute("download")) return;
      event.preventDefault();
      const file = made.get(link.href);
      if (file) end(file);
    };
    const until = Date.now() + ms;
    const timer = setInterval(() => { if (Date.now() > until || new RegExp(loginPaths).test(location.pathname)) end(null); }, 100);
    URL.createObjectURL = (object) => {
      const address = make.call(URL, object);
      if (object instanceof Blob) made.set(address, object);
      return address;
    };
    addEventListener("click", stop, true);
  });
}
