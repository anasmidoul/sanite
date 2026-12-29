// The older booking site of primary care, "Programació per motius". La Meva Salut opens it in a new tab for centres that do not use its new booking yet.
// Written from its public manual (March 2022) and its public styles and scripts (December 2026), without having seen a page behind its login.
// So it goes by the words on the page and by jQuery UI's calendar, which looks the same everywhere, and it stops where something else is on screen.

/** "want": the title of a reason, the month on show, a day, "day hour", the patient's words, the whole slot that was prepared, the lines of the visit to cancel, or the words that may be told. "words": what the box must hold when it is sent, if the tool wrote it. */
export interface OlderQuery { op: "older" | "older.words" | "older.visits" | "older.reason" | "older.month" | "older.day" | "older.hour" | "older.write" | "older.send" | "older.drop" | "older.cancel" | "older.cancel.yes"; person: string; want?: string; words?: string }

/** "held": the page shows a day or an hour, so its words stay there. "words": rows of positions in the list given. "more": how many rows have other words. */
export interface OlderWords { held: boolean; words: number[][]; more: number; hidden: boolean }

export interface OlderState {
  busy: boolean; /** Its main part has no words yet. */ blank: boolean; /** An error, a question or something else lies over the page. */ popup: boolean; /** Part of it is in a frame, which the tool does not read. */ frame: boolean;
  /** Whether anything on the page has the words of such a reason and is no visit, and whether the way to the list of visits is there. */ known: boolean; link: boolean;
  /** Only on the first page: the reasons with a day and an hour that the tool knows. Two titles of the same "kind" mean the same reason. */
  reasons: { title: string; kind: number }[];
  /** What else can be pressed there, in its own words. The tool never presses it. */ others: string[];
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
  /** Whether the page speaks of visits, with nothing on it that can be one in a form that the tool cannot read, and those it lists with a day and an hour. */ onVisits: boolean; visits: { when: string; lines: string[] }[];
  /** All of them, also those by phone, which have no hour. "cancel": it has one button of its own for that. */ cards: { when: string; lines: string[]; cancel: boolean }[];
  /** How many buttons to cancel there are, of any visit. */ offers: number;
  /** How many lines anywhere on the page say that a visit was cancelled. One more after the press is the site's own word for it. */ done: number;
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
  const mains = all(document, 'main,[role="main"]');
  const main = mains.find((el) => said(el)) ?? mains[0] ?? document.body;
  /** The smallest elements that say something of this kind. */
  const saying = (test: (words: string) => boolean) => {
    const fits = (el: Element) => { const words = said(el); return words.length < 120 && test(fold(words)); };
    return all(main, "*").filter((el) => fits(el) && ![...el.children].some(fits));
  };

  /** The reasons with a day and an hour. The others send a request at once or ask something first, so the tool leaves them to the person. The words of the manual, and others for the same visits. */
  const kindOf = (words: string) => {
    const visit = /^(demanar? |pedir |pide )?((visita|cita|consulta) presencial|(visita|cita) (amb|con))\b/.test(words) ? words : "";
    return /no presencial|telef|en lin[ie]a|video|corr(eu|eo)\b|econsulta|informe|trucad|llamad|virtual|distancia|\b(xat|chat)\b/.test(words) ? -1 : [
      /\b(metg|medic[ao]?\b|medicina\b)/.test(visit), /infermer|enfermer/.test(visit), /pediatr/.test(visit), /\bsocial\b/.test(visit), /odont|dentist/.test(visit),
      /^(seguiment|seguimiento)\b.*cronic/.test(words), words.startsWith("cura d"), /^administracion? de .*(injectable|inyectable)/.test(words),
    ].indexOf(true);
  };
  const reasons = saying((words) => kindOf(words) !== -1).map((el) => ({ el, title: said(el), kind: kindOf(fold(said(el))) }));
  const CONTROLS = 'a,button,input[type="submit"],input[type="button"],[role="button"],[role="link"],[onclick]';
  const pressable = (el: Element) => el.closest(CONTROLS) !== null || getComputedStyle(el).cursor === "pointer";
  /** The only words with "cancel" that may be pressed: they open the list, and each visit there has a button of its own to cancel it. */
  const SEE_OR_CANCEL = /^consultar? [oiy] an[ul]+.?lar? (les (teves|meves)|tus|mis) cit[ae]s$/;
  // The way to the list of visits, in these forms only: behind any other button a page without visits could pass for that list. The pictures of the manual have it as "Veure las teves cites" and "Verure las teves cites".
  const ways = saying((words) => /^((ve\w*r\w*|consultar?|gestionar?|gestion? de|mostrar?|ll?ista(t|do)? de|agenda de) )?((les|las|tus|mis|sus|teves|meves|seves|totes|todas|properes|proxim[ea]s) )*cit[ae]s( (programad[ea]s|pendents|pendientes|properes|proxim[ea]s))?$/.test(words) || SEE_OR_CANCEL.test(words));
  const usual = ways.find((el) => /^ve/i.test(said(el)) || SEE_OR_CANCEL.test(fold(said(el))));
  const [way, ...moreWays] = ways.filter(pressable);
  const visitsLink = usual ?? (moreWays.length ? undefined : way);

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
  // The day and the hour can each be in a part of its own.
  const timed = saying((words) => DATE.test(words) && words.includes(":"));
  const dates = [...timed, ...saying((words) => DATE.test(words)).filter((el) => !timed.some((t) => t.contains(el)))];
  const cancels = (el: Element) => /^(an[ul]+.?l?|cancel.?l?)ar( (la|aquesta|esta))?( (cita|visita|consulta|sol.?licitud|solicitud))?$/.test(fold(said(el)));
  const PRESSED = 'a,button,input[type="submit"],input[type="button"],[role="button"]';
  const linesOf = (el: HTMLElement) => el.innerText.split(/[\n\t]/).map((l) => l.trim()).filter(Boolean);
  /** What it offers to press, such as "Anul·lar cita", says nothing about the visit. */
  const buttonsOf = (el: Element) => all(el, 'a,button,input,[role="button"]').map(said).filter(Boolean);
  const wordsOf = (el: HTMLElement) => { const buttons = buttonsOf(el); return linesOf(el).filter((l) => buttons.reduce((rest, b) => rest.replace(b, ""), l).trim()); };
  /** Says that this visit was cancelled, as the manual shows it: "Cita anul·lada", "La teva cita programada per al ... s'ha anul·lat". Any other sentence with such a word can be a general one, and then the visit counts as still there. */
  const over = (el: HTMLElement) => linesOf(el).map((l) => fold(l).replace(/[.!]$/, "")).some((l) => /^((cita|visita|consulta) )?(anul|cancel).?l?ad[ao]( pel centre| por el centro)?$/.test(l)
    || (/^(la teva|la seva|tu|su|la|aquesta|esta) (cita|visita)\b.* (s'ha|se ha|ha estat|ha sido) (anul|cancel).?l?(at|ad[ao])\b/.test(l) && !/\b(no|si|quan|cuando)\b.*\b(anul|cancel)/.test(l) && !buttonsOf(el).some((b) => /^(anul|cancel)/.test(fold(b)))));
  /** Who the patient is, which the list of the visits never tells. */
  const ofPerson = (words: string, enough: number) => /\bCIP\b|\b[a-z]{4} ?\d ?\d{6} ?\d{2} ?\d\b/i.test(words) || (asked.length > 1 && new Set(nameOf(words).filter((w) => asked.includes(w))).size >= enough);
  const isTitle = (line: string) => kindOf(fold(line)) !== -1 || /^(visita|cita|consulta)\b.* (amb|con) /.test(fold(line));
  const isKind = (line: string) => /^(cita|visita|consulta) (presencial|no presencial|telef\w+|virtual|en linia|en linea)$/.test(fold(line));
  const isCentre = (line: string) => /^centr[eo]\b/.test(fold(line));
  const cancelling = (el: Element) => all(el, PRESSED).filter(cancels).length;
  const complete = (el: HTMLElement) => cancelling(el) > 0 && linesOf(el).some(isCentre);
  /**
   * Whether this is one visit as the manual shows it, whole and with nothing else: what it is for, how, the day, who, "Centre: ...", its phone, and then its own button.
   * Only then may the button be pressed. In any other form it could be that of another visit, one whose day the tool does not find.
   */
  const whole = (el: HTMLElement, day: HTMLElement) => {
    const lines = wordsOf(el);
    const at = lines.findIndex((l) => said(day).startsWith(l) || l.startsWith(said(day)));
    const centre = lines.findIndex(isCentre);
    const own = lines.slice(at + 1, centre).filter((l) => !said(day).endsWith(l)); // The hour can be in a line of its own.
    return at > 0 && at < 3 && !/[.!?]$/.test(lines[0]!) && centre > at && own.length < 3 && lines.filter(isCentre).length === 1 && lines.filter(isKind).length < 2 && lines.filter(isTitle).length < 2 && !own.some((l) => isKind(l) || isTitle(l))
      && lines.slice(centre + 1).every((l) => /\d/.test(l)) && cancelling(el) === 1 && Boolean(day.compareDocumentPosition(all(el, PRESSED).find(cancels)!) & 4);
  };
  const listed = dates.flatMap((el) => {
    let card = el;
    for (let up = card.parentElement; up && up !== main && main.contains(up) && dates.filter((d) => up!.contains(d)).length === 1 && !ofPerson(up.innerText, new Set(asked).size) && linesOf(up).filter(isTitle).length < 2; up = up.parentElement) {
      // With its button this is all of it, but for the title above. With one visit alone, everything around it would seem to belong to it too.
      const first = linesOf(card)[0]!;
      if (complete(card) && !((isKind(first) || said(el).startsWith(first)) && linesOf(up).length <= linesOf(card).length + 2)) break;
      card = up;
    }
    const when = said(el);
    // A professional can share a word with the patient's name, and is then left out too. Never the day: "abril" can be a name.
    const lines = wordsOf(card).filter((l) => l.includes(when) || when.includes(l) || !(ofPerson(l, 1) || (nameOf(l).some((w) => asked.includes(w)) && !isTitle(l))));
    return over(card) ? [] : [{ el, card, when, lines, ways: whole(card, el) ? all(card, PRESSED).filter((b) => cancels(b) && !off(b)) : [] }];
  });
  const visits = listed.filter((v) => timed.includes(v.el));
  /** The words of a visit, which can be a link too: the smallest part around them with a day in it has no reason of another kind. */
  const ofVisit = (el: Element) => {
    let part = el;
    while (part !== main && !dates.some((d) => part.contains(d))) part = part.parentElement!;
    return part !== main && new Set(reasons.filter((r) => part.contains(r.el)).map((r) => r.kind)).size === 1;
  };
  const rest = reasons.filter((r) => !ofVisit(r.el));
  // The list of the visits can have the words of the link to it as its title, and the same reasons on it.
  const sure = !onReason && rest.length > 0 && (dates.length ? usual !== undefined && pressable(usual) : visitsLink !== undefined);
  // Without that link several reasons can be the first page too, or a list of visits that the tool does not understand. With days on it they must be something to press: in such a list they are only words.
  const links = dates.length ? rest.filter((r) => pressable(r.el)) : rest;
  const first = sure || (!onReason && new Set(links.map((r) => r.kind)).size > 1);
  const offered = links.length ? links : rest;
  const blank = !said(main);
  const MONTH = "(gen(er)?|ene(ro)?|febr?(ero?)?|mar([cz]o?)?|abr(il)?|maig|mayo?|jun(y|io)?|jul(iol?)?|ag(o|osto?)?|set(embre)?|sep(t|tiembre)?|oct(ubre)?|nov(i?embre)?|des(embre|(?! de\\b))|dic(iembre)?)";
  /** A day in any form, such as "4/1/2033", "24/12", "4 gen." or "Gener 4". "24-48 h", "Pas 1/3" and "33 des de les 8" are none. */
  const DAY = new RegExp(`\\b\\d{1,4}([/.-])\\d{1,2}\\1\\d{1,4}\\b|(?<!paso? )\\b[0-3]?\\d/(0?[1-9]|1[0-2])\\b|\\b\\d{1,2} ?(de |d')?${MONTH}\\b|\\b${MONTH}\\.? \\d{1,2}\\b`);
  /** An hour, but not those of a centre or a phone, such as "8:00 - 20:00 h" and "des de les 8 h", nor "fins a 2 hores abans". */
  const hasHour = (l: string) => /(?<![\d:.,/])(?<!(des de|desde|fins a|hasta|partir de) (l[ea]s )?)([01]?\d|2[0-3])([:.h]\d\d(?!\.?\d)| ?h(ores|oras)?\b)/.test(l.replace(/\d{1,2}:\d\d( ?h)? ?(-|\u2013|a|i|y)( l[ea]s)? ?\d{1,2}:\d\d/g, ""));
  /** What can be a visit that the tool has not read: the page without the days above, and without longer sentences, such as a notice, unless they have a day and an hour. */
  const lines = dates.reduce((text, el) => text.replace(el.innerText, ""), page).split(/[\n\t]/).map((l) => fold(l).trim()).filter((l) => l && (l.split(/\s+/).length < 12 || (DAY.test(l) && hasHour(l))));
  // Also in two lines, such as "5" above "GEN".
  const showsDay = lines.some((l, i) => DAY.test(l) || DAY.test(`${l} ${lines[i + 1] ?? ""}`));
  const showsHour = lines.some(hasHour);
  /** An hour beside a day, a visit without one or a reason that is of no visit above, or a day beside such a reason. Alone, each can be an address, a phone's hours or what the site offers. */
  const unread = showsHour ? showsDay || dates.length > timed.length || rest.length > 0 : showsDay && rest.length > 0;
  /** What can be pressed there and is neither a reason above nor that link. The words can stand next to it, in its row. */
  const more = () => all(main, CONTROLS).filter((el) => !el.parentElement!.closest(CONTROLS) && !el.closest('header,footer,nav,[role="navigation"]')).map((el) => {
    let row = el;
    while (!said(row) && row !== main) row = row.parentElement!;
    return row;
  }).filter((row) => row !== main && said(row).length < 200 && ![visitsLink, ...reasons.map((r) => r.el)].some((el) => el && (row.contains(el) || el.contains(row)))).map(said);

  const mark = document.documentElement.dataset;
  const state: OlderState = {
    busy: document.readyState !== "complete" || all(document, '.loader-container,[aria-busy="true"],[role="progressbar"]').length > 0, blank,
    // Every page has an empty layer ready for that, without size or words.
    popup: all(document, '#errorDiv,#overlay-back,.popup,[class*="popup-"],.modal,dialog,[role="dialog"],[role="alertdialog"],iframe[src*="captcha" i],iframe[src*="challenges." i]').some((el) => el.offsetHeight > 0 || said(el)),
    frame: all(document, "iframe,frame,object,embed").some((el) => el.offsetHeight > 50), known: rest.length > 0, link: visitsLink !== undefined,
    reasons: first ? offered.filter((r, i) => offered.findIndex((o) => o.title === r.title) === i).map(({ title, kind }) => ({ title, kind })) : [],
    others: first ? [...new Set(more())] : [],
    title: onReason ? (reasons[0]?.title ?? null) : null, kind: onReason ? (reasons[0]?.kind ?? -1) : -1,
    person: same || (differs ? false : null),
    centre: /\n\s*(?:centre|centro)\b[\s:]*([^\n]+)/i.exec(page.slice(page.search(/\bCIP\b/)))?.[1]?.trim() ?? null,
    already, month: calendar ? said(calendar.querySelector(".ui-datepicker-title")) : null, next: next !== undefined, days: free.map(dayOf),
    chosen: all(calendar, "td.ui-datepicker-current-day[data-month][data-year]").map(dayOf)[0] ?? null,
    hours: [...new Set(hours.map((el) => hourOf(el)!))], hour: chosenHours.size === 1 ? [...chosenHours][0]! : null, stale: hours.some((el) => el.dataset.sanite === hourOf(el)),
    strange: !hours.length && numbers,
    text: boxes[0] ? (boxes[0].value.trim() ? "written" : "empty") : null, send: last && !moreLast.length ? (off(last) || getComputedStyle(last).pointerEvents === "none" ? "off" : "on") : null,
    odd: fields.length > boxes.length || boxes.length > 1, pressed: mark.sanite === "pressed" ? true : mark.sanite === "not pressed" ? false : null,
    onVisits: !blank && !sure && !onReason && /\bcit(a|es|as)\b/.test(fold(page)) && !unread, visits: visits.map(({ when, lines }) => ({ when, lines })),
    cards: listed.map(({ when, lines, ways }) => ({ when, lines, cancel: ways.length === 1 })),
    offers: all(main, PRESSED).filter(cancels).length,
    done: document.body.innerText.split("\n").map(fold).filter((l) => /\bcita\b.*\b(s'ha|se ha|ha estat|ha sido) (an[ul]+|cancel).?l?(at|ad[ao])\b/.test(l) && !/^\s*si |\bno\b/.test(l)).length,
  };

  /** Whatever finds a control: only "older.send" may press what sends, only the two for that may press what cancels a visit, and nothing here may press what saves or ends something. */
  const FINAL = /submit|envia|confirm|accept|acept|an[ul]+.?l?a(r|\b)|cancel|descarreg|descarg|descon|sortir|salir|esborr|elimin|borrar/;
  /** Those words, if the way to the list has them. */
  const opensList = q.op === "older.visits" && SEE_OR_CANCEL.exec(fold(said(visitsLink)))?.[0];
  const isFinal = (el: Element): boolean => {
    const around = el.parentElement?.closest('a,button,label,[role="button"],[role="link"],[role="option"],[role="menuitem"]');
    return [el, ...el.querySelectorAll("*")].some((e) => {
      const part = opensList && e !== el && e !== visitsLink && visitsLink!.contains(e) && opensList.includes(fold(said(e))); // Such as "anul·la" in bold. Never what is pressed itself.
      const full = fold([part ? "" : said(e), e.getAttribute("aria-label"), e.getAttribute("title")].join(" "));
      const words = opensList ? full.replaceAll(opensList, "") : full;
      const id = words !== full || (opensList && /consult/i.test(e.id)) ? "" : e.id.toLowerCase(); // The id of what opens that list can speak of cancelling too.
      return FINAL.test(`${words} ${id}`) || /sol.?licit|solicit/.test(words); // In an id, "solicitar" can stand for any part of asking for a visit.
    }) || (around ? isFinal(around) : false);
  };
  const press = (el: HTMLElement | undefined) => {
    if (!el || state.busy || state.popup || (!["older.send", "older.cancel", "older.cancel.yes"].includes(q.op) && isFinal(el))) return { pressed: false };
    el.click();
    return { pressed: true };
  };

  /** What to press for these words: themselves, or the one link that stands next to them, in a row that says nothing else. */
  const linkOf = (text: HTMLElement | undefined) => {
    if (!text || text.closest("a,button")) return text;
    let row = text;
    while (row.parentElement && row.parentElement !== main && said(row.parentElement) === said(text)) row = row.parentElement;
    const links = all(row, 'a,button,input[type="submit"],input[type="button"]');
    return links.length === 1 ? links[0] : text;
  };

  /** Notes in the page that its last button was pressed, also by the person. */
  function watchLastButton() {
    if (mark.sanite) return;
    mark.sanite = "not pressed";
    const note = (event: Event) => {
      if (event.type === "click" && !lastButtons(document).some((b) => b.contains(event.target as Node))) return; // As the page is by then: the site can draw it anew.
      if (mark.sanite === "dropped") return event.preventDefault(), event.stopImmediatePropagation();
      mark.sanite = "pressed";
    };
    addEventListener("click", note, true);
    addEventListener("submit", note, true);
  }

  /** What asks "are you sure?" after that button, and nothing else: its words are one of a few plain questions, about this visit. Anything more, such as all the visits of a series or a wait before the next one, is for the patient to read. */
  const question = () => {
    const [layer, ...moreLayers] = all(document, '[class*="popup-"],.popup,.modal,dialog,[role="dialog"],[role="alertdialog"]').filter((el) => el.offsetHeight > 0 && said(el)).filter((el, _, layers) => !layers.some((other) => other !== el && other.contains(el)));
    const visit = fold(q.want!);
    const [day, hour] = [/\d{1,2} d(e |')[a-z]+ del? \d{4}/.exec(visit)?.[0], /\d{1,2}:\d{2}/.exec(visit)?.[0]];
    const buttons = all(layer, PRESSED);
    // Its words without those of its buttons, then without the day and the hour of this very visit. Any other number stays, and then it is no plain question.
    const texts: string[] = [];
    for (const walk = document.createTreeWalker(layer ?? document.createElement("p"), NodeFilter.SHOW_TEXT); walk.nextNode();) {
      const around = walk.currentNode.parentElement!;
      if (seen(around) && !buttons.some((b) => b.contains(around))) texts.push(walk.currentNode.nodeValue!);
    }
    let words = fold(texts.join(" ")).replace(/[¿?¡!.,;×]/g, (c) => (c === "." ? c : " ")).replace(/\s+/g, " ");
    if (day) words = words.replace(new RegExp(`( (del?|el|per al?|para( el)?|programad[ao]))*( dia)?( (di[lmjvsu][a-z]+|lunes|martes|miercoles|jueves|viernes|sabado|domingo))? ${day}`), "");
    if (hour) words = words.replace(new RegExp(` (a|de) l[ea]s ${hour}( ?h)?\\b`), "");
    words = words.replace(/\.(?!l)/g, " ").replace(/\s+/g, " ").trim();
    const plain = /^(an[ul]+.?l?(ar|acion?)( de)?( la)? cita )?((estas |esta )?segur[oa]? (de )?que )?(vols|voleu|vol|desitges|desitja|quieres|quiere|deseas|desea) an[ul]+.?l?ar (la|aquesta|esta|la teva|la seva|tu|su) (cita|visita)( seleccionada| programada)?( (aquesta accio no es pot desfer|esta accion no se puede deshacer))?$/.test(words);
    const yes = buttons.filter((b) => (/^(acceptar|aceptar|confirmar|si|d'acord|de acuerdo)$/.test(fold(said(b))) || (cancels(b) && !fold(said(b)).startsWith("cancel"))) && !/cancel/i.test(b.className) && !off(b));
    // A link or another button can say more, such as what else is cancelled with it.
    const known = buttons.every((b) => yes.includes(b) || /^(no|tornar|volver|enrere|atras|tancar|cerrar|cancel.?l?ar|[x\u00d7]?)$/.test(fold(said(b))));
    const right = plain && known && !moreLayers.length && !all(layer, 'select,textarea,input:not([type="submit"],[type="button"])').length && !all(document, "#errorDiv").length;
    return right && yes.length === 1 ? yes[0] : undefined;
  };

  switch (q.op) {
    case "older":
      return state;
    case "older.words": {
      // For whoever mends this tool. "hidden": a reason that the tool knows is there, but not on screen, or not in the main part.
      const hidden = [...document.querySelectorAll("body *")].some((el) => !(seen(el) && main.contains(el)) && kindOf(fold(el.textContent!.replace(/\s+/g, " ").trim())) !== -1);
      // A day or an hour can be that of a visit, and the words around it would tell what it is for.
      if (onReason || dates.length || showsDay || showsHour) return { held: true, words: [], more: 0, hidden };
      // Only places in the given list leave the page. What has any other word is only counted: "cita amb la ..." would already tell of the midwife, whom the site does not offer to everybody.
      const list = q.want!.split(" ").map(fold);
      const rows = saying((words) => /\p{L}/u.test(words) && words.split(" ").length < 15).map((el) => fold(said(el)).split(/[^\p{L}\p{N}\u00b7]+/u).filter(Boolean).map((word) => list.indexOf(word)));
      const whole = rows.filter((row) => !row.includes(-1));
      return { held: false, words: whole.slice(0, 60), more: rows.length - whole.length, hidden };
    }
    case "older.visits":
      return press(linkOf(state.reasons.length ? visitsLink : undefined));
    case "older.reason":
      return press(linkOf(state.reasons.length ? offered.find((r) => r.title === q.want)?.el : undefined));
    case "older.month":
      return press(state.month === q.want ? next : undefined); // Pressing twice must not skip a month.
    case "older.day":
      for (const el of hours) el.dataset.sanite = hourOf(el)!; // They stay on screen until the site has those of the new day.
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
    case "older.write": {
      // The patient's own words, as they gave them, whole or not at all. What somebody else wrote there stays. Only "older.send" says what became of it.
      const [box] = boxes;
      if (box && state.pressed === false && !state.busy && !state.popup && !state.odd && state.person === true && !off(box) && !box.readOnly && box.value !== q.want
        && (!box.value.trim() || box.value === box.dataset.sanite) && !(box.maxLength >= 0 && q.want!.length > box.maxLength)) {
        box.value = q.want!;
        // What Chrome itself tells the page after somebody wrote there. Nobody knows which of them this site waits for.
        for (const name of ["input", "keyup", "change"]) box.dispatchEvent(new Event(name, { bubbles: true }));
        box.dataset.sanite = box.value; // The site can have cut it. shortcut: only at once, a later cut is taken for the patient's own change, until the real site shows whether it cuts at all.
      }
      return { pressed: false };
    }
    case "older.cancel": {
      // Under exactly the visit that the patient saw. It is marked before the press: the question that follows is only answered if it comes from this one.
      const [visit, ...twins] = listed.filter((v) => JSON.stringify(v.lines) === q.want);
      if (!visit || twins.length || visit.ways.length !== 1 || !state.onVisits || state.person === false || state.busy || state.popup || mark.saniteCancels) return { pressed: false };
      mark.saniteCancels = "asked";
      return press(visit.ways[0]);
    }
    case "older.cancel.yes": {
      const yes = question();
      if (!yes || state.busy || state.person === false || mark.saniteCancels !== "asked") return { pressed: false };
      mark.saniteCancels = "yes";
      yes.click();
      return { pressed: true };
    }
    case "older.send":
    case "older.drop": {
      // "older.send" is the one press here that changes something: the last button, under exactly the slot that was prepared, with nothing else open.
      if (state.pressed) return { pressed: true }; // By the person, a moment ago. Never twice.
      const unsent = state.pressed === false && !state.busy && !state.popup && !state.odd && state.person === true && state.send !== null;
      const right = unsent && (q.want === undefined || JSON.stringify([state.title, state.chosen, state.hour, state.hours, state.centre]) === q.want);
      if (q.op === "older.drop") {
        const dropped = right && (q.want === undefined || !boxes[0]?.value.trim() || boxes[0].value === boxes[0].dataset.sanite); // An AI throws away nothing that the patient wrote.
        if (dropped) mark.sanite = "dropped"; // From this moment on that button does nothing.
        return { pressed: false, dropped };
      }
      // Only the patient knows why they want the visit, and the button is off until that is written.
      return right && (state.text === "empty" || state.send === "off" || boxes[0]?.value !== q.words) ? { pressed: false, waits: true } : press(right ? last : undefined);
    }
  }
}
