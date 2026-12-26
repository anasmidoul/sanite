// The older booking site of primary care, "Programació per motius". La Meva Salut opens it in a new tab for centres that do not use its new booking yet.
// Written from its public manual (March 2022) and its public styles and scripts (December 2026), without having seen a page behind its login.
// So it goes by the words on the page and by jQuery UI's calendar, which looks the same everywhere, and it stops where something else is on screen.

/** "want": the title of a reason, the month on show, a day, "day hour", or the whole slot that was prepared. */
export interface OlderQuery { op: "older" | "older.visits" | "older.reason" | "older.month" | "older.day" | "older.hour" | "older.send" | "older.drop"; person: string; want?: string }

export interface OlderState {
  busy: boolean; /** An error, a question or something else lies over the page. */ popup: boolean;
  /** Only on the first page: the reasons with a day and an hour that the tool knows. Two titles of the same "kind" mean the same reason. */
  reasons: { title: string; kind: number }[];
  /** On the page of one reason. */ title: string | null; kind: number;
  /** Whether the name on it is the one asked for. Null: it shows none. The name itself never leaves the page. */ person: boolean | null;
  centre: string | null;
  /** The site's sentence about a visit of the same kind that the patient already has. */ already: string | null;
  /** The calendar: its month in words, whether it goes on, the days that can be chosen, and the one that is. */
  month: string | null; next: boolean; days: string[]; chosen: string | null;
  hours: string[]; hour: string | null;
  /** Some of these hours were already there when "older.day" chose a day. */ stale: boolean;
  /** No free hours that the tool can read, but a number where they belong. */ strange: boolean;
  /** The box for the patient's own words. */ text: "empty" | "written" | null;
  /** Its last button, which books. */ send: "on" | "off" | null;
  /** A field that the tool does not know. */ odd: boolean;
  /** Whether the last button was pressed since the tool went for an hour, by the person or by the tool. Null: on this page the tool did not. */ pressed: boolean | null;
  /** Whether the page speaks of visits at all, and those it lists with a day and an hour. */ onVisits: boolean; visits: { when: string; lines: string[] }[];
}

/** Runs inside a page of that site, in an isolated world, as one self-contained function. It reads only what is displayed, and presses only what "press" is given below. */
export function older(q: OlderQuery, origin: string, out: string): unknown {
  // Must stay first: this code can only ever look at a page of that site, and never at its login.
  if (location.origin !== origin || new RegExp(out, "i").test(location.pathname)) return { gone: true };
  if (/\btranslated-(ltr|rtl)\b/.test(document.documentElement.className)) return { translated: true };

  const seen = (el: Element) => el.checkVisibility({ checkVisibilityCSS: true });
  const all = (root: ParentNode | null | undefined, selector: string) => (root ? ([...root.querySelectorAll(selector)] as HTMLElement[]).filter(seen) : []);
  /** What it says, on one line. */
  const said = (el: Element | null | undefined) => (el instanceof HTMLInputElement ? el.value : el instanceof HTMLElement ? el.innerText : "").replace(/\s+/g, " ").trim();
  const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'").toLowerCase();
  /** Also when the sign is on what is around it, such as its row or the whole field. */
  const off = (el: Element) => el.closest(':disabled,.disabled,[aria-disabled="true"]') !== null;
  const main = all(document, 'main,[role="main"]')[0] ?? document.body;
  /** The smallest elements that say something of this kind. */
  const saying = (test: (words: string) => boolean) => {
    const fits = (el: Element) => { const words = said(el); return words.length < 120 && test(fold(words)); };
    return all(main, "*").filter((el) => fits(el) && ![...el.children].some(fits));
  };

  /** The reasons with a day and an hour. The others send a request at once or ask something first, so the tool leaves them to the person. */
  const kindOf = (words: string) => (/no presencial|telef|en lin[ie]a/.test(words) ? -1 : [
    /^(visita|cita) presencial\b.*\b(metg|medic)/, /^(visita|cita) presencial\b.*(infermer|enfermer)/, /^(visita|cita) presencial\b.*pediatr/,
    /^cita (amb|con)\b.*(treballador|trabajador).* social/, /^cita (amb|con)\b.*odont/, /^(seguiment|seguimiento)\b.*cronic/, /^cura d/, /^administracion? de .*(injectable|inyectable)/,
  ].findIndex((kind) => kind.test(words)));
  const reasons = saying((words) => kindOf(words) !== -1).map((el) => ({ el, title: said(el), kind: kindOf(fold(said(el))) }));
  // The pictures of the manual have it as "Veure las teves cites" and "Verure las teves cites".
  const visitsLink = saying((words) => /^ve\w*r\w*( \S+){0,3} cit[ae]s$/.test(words))[0];

  const calendar = all(main, ".ui-datepicker")[0];
  const dayOf = (cell: HTMLElement) => `${cell.dataset.year}-${String(Number(cell.dataset.month) + 1).padStart(2, "0")}-${said(cell).padStart(2, "0")}`;
  const cells = all(calendar, 'td[data-handler="selectDay"][data-month][data-year]');
  // Green days are free and red ones are not, also where a red one can be pressed.
  const green = cells.filter((cell) => cell.classList.contains("dateAvailable"));
  const free = green.length ? green : cells.filter((cell) => !cell.classList.contains("dateNotAvailable"));
  const next = all(calendar, ".ui-datepicker-next").find((el) => !el.classList.contains("ui-state-disabled"));

  const timeOf = (words: string) => { const [, h, m] = /^(\d{1,2})[:.](\d{2})( ?h\.?)?$/.exec(words.trim()) ?? []; return h && m ? `${h.padStart(2, "0")}:${m}` : null; };
  const own = (el: Element) => [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.nodeValue).join(" ");
  const hourOf = (el: HTMLElement) => timeOf(el instanceof HTMLOptionElement ? el.text : own(el));
  const select = (all(main, "select") as HTMLSelectElement[]).find((s) => [...s.options].some((o) => timeOf(o.text)));
  // Without such a field the hours are in a menu, hidden as long as it is closed, and the chosen one is on its button. Or all of them are on screen, and the chosen one is marked.
  const times = select || !calendar ? [] : ([...main.querySelectorAll("*")] as HTMLElement[]).filter((el) => timeOf(own(el)) && !calendar.contains(el) && !el.closest("select"));
  const shut = times.filter((el) => !seen(el));
  const open = times.filter(seen);
  const marked = (el: Element) => [el, el.parentElement!].some((e) => e.matches('.active,.selected,.ui-state-active,[aria-selected="true"],[aria-checked="true"],[aria-pressed="true"]'));
  const list: HTMLElement[] = select ? [...select.options].filter((o) => timeOf(o.text)) : shut.length ? shut : open;
  const hours = list.filter((el) => !off(el)); // One that is off is not free.
  const chosenHours = new Set(select ? [timeOf(select.selectedOptions[0]?.text ?? "")] : (shut.length && open.length ? open : list.filter(marked)).map(hourOf));

  const fields = (all(main, 'input,select,textarea,[contenteditable],[role="radio"],[role="checkbox"],[role="combobox"]') as HTMLInputElement[])
    // The field for the hours can be there before a day is chosen, with nothing in it but its own name.
    .filter((f) => !["submit", "button", "file"].includes(f.type) && !(f instanceof HTMLSelectElement && ((f as HTMLSelectElement) === select || f.options.length < 2)));
  const boxes = fields.filter((f) => f.matches('textarea,input[type="text"],input:not([type])'));
  const lastButtons = (root: ParentNode) => all(root, 'button,a,[role="button"],input[type="submit"],input[type="button"]').filter((el) => /^(sol.licitar|solicitar)$/.test(fold(said(el))));
  const [last, ...moreLast] = lastButtons(main);

  // The hours are after the calendar and before the last button. Only the steps have numbers there too, as in "Pas 3" and "Pas 1/3".
  const numbers = calendar !== undefined && [...main.querySelectorAll('*:not(script,style,[type="hidden"])')].some((el) => calendar.compareDocumentPosition(el) === 4 && (!last || last.compareDocumentPosition(el) & 2)
    && /\d/.test((el instanceof HTMLInputElement ? el.value : own(el)).replace(/\bpaso? \d(\/\d)?/i, "")));

  const page = main.innerText;
  const [, name] = /(?:^|\n)\s*(?:nom i cognoms|nombre y apellidos|nom|nombre)\b[\s:]*([^]{0,100}?)\s*\bCIP\b/i.exec(page) ?? [];
  /** The words of a name, the first name first, without those that only join it, such as "i" and "de la". "Mª" is "Maria", and so is "M." in a name long enough to have another first name: alone it can be "Marc". "l·l" is written in many ways. No other short form counts. */
  const nameOf = (s: string) => fold(s.replace(/\bm\.?ª/gi, "maria ").replace(/^([^,]*),(.*)/, "$2 $1")).replace(/l[^a-z\s]l/g, "ll").split(/[^a-z]+/).filter((w) => w && !/^([iydl]|de|dels?|la|l[aeo]s|els)$/.test(w)).map((w, _, { length }) => (length > 3 && /^ma?$/.test(w) ? "maria" : w));
  const [shown, asked] = [nameOf(name ?? ""), nameOf(q.person)];
  // One of the two can leave out surnames at its end, or have all of them first without a comma. The order counts: a brother of "Maria Josep" can be called "Josep Maria".
  const begins = (a: string[], b: string[]) => a.length > 1 && a.every((w, i) => w === b[i]);
  const same = begins(shown, asked) || begins(asked, shown) || (shown.length === asked.length && asked.some((_, i) => begins(shown, [...asked.slice(i), ...asked.slice(0, i)])));
  const differs = shown.some((w) => !asked.includes(w)) && asked.some((w) => !shown.includes(w));
  const already = page.split("\n").find((l) => /^\s*(ja tens|ya tienes) una cita\b/.test(fold(l)))?.trim() ?? null;
  const onReason = Boolean(calendar || already);

  // A visit without an hour, such as one by phone, still ends the lines of the one before it.
  const DATE = /^[a-z]+,? \d{1,2} d(e |')[a-z]+ del? \d{4}(,? a (les|la|las) \d{1,2}:\d{2}( ?h\.?)?)?$/;
  const dates = saying((words) => DATE.test(words));
  const visits = dates.filter((el) => /:/.test(said(el))).flatMap((el) => {
    let card = el;
    for (let up = card.parentElement; up && up !== main && main.contains(up) && dates.filter((d) => up!.contains(d)).length === 1; up = up.parentElement) card = up;
    // What it offers to press, such as "Anul·lar cita", says nothing about the visit.
    const buttons = all(card, 'a,button,input,[role="button"]').map(said).filter(Boolean);
    const lines = card.innerText.split("\n").map((l) => l.trim());
    // A long sentence that speaks of a cancelled visit can stand next to one that still has its own button for that.
    const cancelled = lines.filter((l) => /\b(anul|cancel)(.?l)?(ad[ao]|at)\b/.test(fold(l)) && (l.split(" ").length < 6 || !buttons.some((b) => /^(anul|cancel)/.test(fold(b)))));
    return cancelled.length ? [] : [{ when: said(el), lines: lines.filter((l) => buttons.reduce((rest, b) => rest.replace(b, ""), l).trim()) }];
  });
  // The list of the visits can have the words of the link to it as its title, and the same reasons on it.
  const pressable = (el: Element) => el.closest('a,button,input,[role="button"],[role="link"],[onclick]') !== null || getComputedStyle(el).cursor === "pointer";
  const first = visitsLink !== undefined && !onReason && reasons.length > 0 && (!dates.length || pressable(visitsLink));

  const mark = document.documentElement.dataset;
  const state: OlderState = {
    busy: document.readyState !== "complete" || all(document, '.loader-container,[aria-busy="true"],[role="progressbar"]').length > 0,
    // Every page has an empty layer ready for that, without size or words.
    popup: all(document, '#errorDiv,#overlay-back,.popup,[class*="popup-"],.modal,dialog,[role="dialog"],[role="alertdialog"],iframe[src*="captcha" i],iframe[src*="challenges." i]').some((el) => el.offsetHeight > 0 || said(el)),
    reasons: first ? reasons.filter((r, i) => reasons.findIndex((o) => o.title === r.title) === i).map(({ title, kind }) => ({ title, kind })) : [],
    title: onReason ? (reasons[0]?.title ?? null) : null, kind: onReason ? (reasons[0]?.kind ?? -1) : -1,
    person: same || (differs ? false : null),
    centre: /\n\s*(?:centre|centro)\b[\s:]*([^\n]+)/i.exec(page.slice(page.search(/\bCIP\b/)))?.[1]?.trim() ?? null,
    already, month: calendar ? said(calendar.querySelector(".ui-datepicker-title")) : null, next: next !== undefined, days: free.map(dayOf),
    chosen: all(calendar, "td.ui-datepicker-current-day[data-month][data-year]").map(dayOf)[0] ?? null,
    hours: [...new Set(hours.map((el) => hourOf(el)!))], hour: chosenHours.size === 1 ? [...chosenHours][0]! : null, stale: hours.some((el) => el.dataset.salud === hourOf(el)),
    strange: !hours.length && numbers,
    text: boxes[0] ? (boxes[0].value.trim() ? "written" : "empty") : null, send: last && !moreLast.length ? (off(last) || getComputedStyle(last).pointerEvents === "none" ? "off" : "on") : null,
    odd: fields.length > boxes.length || boxes.length > 1, pressed: mark.salud ? mark.salud === "pressed" : null,
    onVisits: !first && !onReason && /\bcit(a|es|as)\b/.test(fold(page)), visits,
  };

  /** Whatever finds a control: only "older.send" may press what sends, and nothing here may press what cancels, saves or ends something. */
  const FINAL = /submit|envia|confirm|accept|acept|an[ul]+.?l?ar|cancel|descarreg|descarg|descon|sortir|salir|esborr|elimin|borrar/;
  const isFinal = (el: Element): boolean => {
    const around = el.parentElement?.closest('a,button,label,[role="button"],[role="link"],[role="option"],[role="menuitem"]');
    return [el, ...el.querySelectorAll("*")].some((e) => {
      const words = fold([said(e), e.getAttribute("aria-label"), e.getAttribute("title")].join(" "));
      return FINAL.test(`${words} ${e.id.toLowerCase()}`) || /sol.?licit|solicit/.test(words); // In an id, "solicitar" can stand for any part of asking for a visit.
    }) || (around ? isFinal(around) : false);
  };
  const press = (el: HTMLElement | undefined) => {
    if (!el || state.busy || state.popup || (q.op !== "older.send" && isFinal(el))) return { pressed: false };
    el.click();
    return { pressed: true };
  };

  /** Notes in the page that its last button was pressed, also by the person. */
  function watchLastButton() {
    if (mark.salud) return;
    mark.salud = "not pressed";
    const note = (event: Event) => {
      if (event.type === "click" && !lastButtons(document).some((b) => b.contains(event.target as Node))) return; // As the page is by then: the site can draw it anew.
      if (mark.salud === "dropped") return event.preventDefault(), event.stopImmediatePropagation();
      mark.salud = "pressed";
    };
    addEventListener("click", note, true);
    addEventListener("submit", note, true);
  }

  switch (q.op) {
    case "older":
      return state;
    case "older.visits":
      return press(state.reasons.length ? visitsLink : undefined);
    case "older.reason": {
      const text = state.reasons.length ? reasons.find((r) => r.title === q.want)?.el : undefined;
      if (!text || text.closest("a,button")) return press(text);
      // The link can stand next to the words, in a row that says nothing else.
      let row = text;
      while (row.parentElement && row.parentElement !== main && said(row.parentElement) === q.want) row = row.parentElement;
      const links = all(row, 'a,button,input[type="submit"],input[type="button"]');
      return press(links.length === 1 ? links[0] : text);
    }
    case "older.month":
      return press(state.month === q.want ? next : undefined); // Pressing twice must not skip a month.
    case "older.day":
      for (const el of hours) el.dataset.salud = hourOf(el)!; // They stay on screen until the site has those of the new day.
      return press(free.find((cell) => dayOf(cell) === q.want)?.querySelector("a") ?? undefined);
    case "older.hour": {
      watchLastButton(); // With an hour chosen, the person can press it at any moment.
      const [day, time] = q.want!.split(" ");
      const wanted = hours.filter((el) => hourOf(el) === time);
      if (state.busy || state.popup || state.odd || state.chosen !== day || wanted.length !== 1) return { pressed: false };
      if (state.hour === time) return { pressed: true };
      if (!select) return press(wanted[0]);
      (wanted[0] as HTMLOptionElement).selected = true;
      select.dispatchEvent(new Event("change", { bubbles: true })); // What Chrome itself tells the page when a person chooses there.
      return { pressed: true };
    }
    case "older.send":
    case "older.drop": {
      // "older.send" is the one press here that changes something: the last button, under exactly the slot that was prepared, with nothing else open.
      if (state.pressed) return { pressed: true }; // By the person, a moment ago. Never twice.
      const unsent = mark.salud === "not pressed" && !state.busy && !state.popup && !state.odd && state.person === true && state.send !== null;
      if (q.op === "older.drop") {
        if (unsent) mark.salud = "dropped"; // From this moment on that button does nothing.
        return { pressed: false, dropped: unsent };
      }
      const right = unsent && JSON.stringify([state.title, state.chosen, state.hour, state.hours, state.centre]) === q.want;
      // Only the patient can write why they want the visit, and the button is off until then.
      return right && (state.text === "empty" || state.send === "off") ? { pressed: false, waits: true } : press(right ? last : undefined);
    }
  }
}
