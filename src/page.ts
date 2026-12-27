/** Everything the tool can ask of a page of a region's portal. */
export type PageQuery =
  | { op: "look" }
  /** Goes to the end of the page, because some lists only load what is in sight. */
  | { op: "scroll" }
  /** Opens the closed rows of a list. */
  | { op: "unfold"; what: string }
  /** "stamp": the page that the person saw. On any other one the same number can be another button. */
  | { op: "press"; stamp: string; number: number }
  | { op: "fill"; stamp: string; number: number; value: string }
  /** The PDF that this tab shows instead of a page. */
  | { op: "file" };

/**
 * "link": only leads to another page. "field": takes text. "choice": one of a list, or a box to tick. "outside": leads to a site that is not the portal. "barred": one of those that the region's facts forbid.
 * "under": the heading of its column, or the words beside it, for a button that says too little by itself.
 * "toggle": opens or closes a part of the page. "acts": its address speaks of cancelling, booking or the like. "opens": one of those that only show something, by the region's facts.
 */
export interface Control { number: number; name: string; kind: "link" | "button" | "field" | "choice" | "file"; off: boolean; toggle: boolean; outside: boolean; barred: boolean; under: string; acts: boolean; opens: boolean }
export interface Look {
  /** Names exactly this page as it is now. */
  stamp: string;
  title: string; lines: string[]; controls: Control[];
  /** It still says that it is loading. */ loading: boolean;
  /** There is a place for a password. Nothing else of such a page is read. */ login: boolean;
  /** A check that only a person can pass. */ captcha: boolean;
  /** This tab shows a PDF, or has one inside its page. */ pdf: boolean;
  /** Parts that the tool does not read, by the name of their site. */ elsewhere: string[];
  /** A drawing or a document inside the page. */ pictures: number;
  /** How many of the controls are in something that lies in front of the page, such as a question. Null: nothing does. */ front: number | null;
  /** There seem to be more pages of it, or it only holds what is in sight. */ more: boolean;
}
export type Pressed = { pressed: true } | { pressed: false; why: "changed" | "off" | "covered" | "missing" | "not a choice" | "refused" };

/** What a page can say about itself that Node must decide on: only words of these lists. */
export interface PageWords { /** Hosts of the portal. */ hosts: string[]; /** Login and public pages of the portal, as host and path. */ login: string; /** What only a login page has, for portals where the address does not say it. */ loginForm?: string; /** The same by words. */ loginWords?: string[]; /** Controls that are never pressed. */ barred?: string; /** Controls that only show something. */ opens?: string; /** The pages where that is so, by their path. */ opensOn?: string; /** More controls than the page itself shows. */ pressable?: string; /** Controls that are chosen, where only a colour shows it. */ chosen?: string; /** Names for controls whose own words do not say what they are. */ named?: [string, string][] }

/**
 * Runs inside a page of a region's portal, in a world of its own. It must not use anything from outside itself.
 * It reads what a person can see there, in the site's own words and order, and decides nothing about what it means.
 */
export function page(q: PageQuery, words: PageWords): unknown {
  // Must stay first: this code can only ever look at a page of the portal that is not a login page.
  // A tab that a page filled itself has no address, and belongs to that page.
  const host = location.protocol === "blob:" || location.href === "about:blank" ? URL.parse(origin)?.host ?? "" : location.host;
  if (!words.hosts.includes(host) || new RegExp(words.login, "i").test(host + location.pathname + location.hash)) return { gone: true };
  if (/\btranslated-(ltr|rtl)\b/.test(document.documentElement.className)) return { translated: true };
  const empty = { stamp: "", title: "", lines: [], controls: [], loading: false, login: false, captcha: false, pdf: false, elsewhere: [], pictures: 0, front: null, more: false } satisfies Look;
  if (document.contentType === "application/pdf" && q.op !== "file") return { ...empty, stamp: "pdf", pdf: true };
  if (!document.body) return { ...empty, loading: true };

  // Elements of a frame belong to another document, where "instanceof" does not work.
  type El = HTMLElement & HTMLInputElement;
  const style = (el: Element) => el.ownerDocument.defaultView!.getComputedStyle(el);
  const tidy = (s: string) => s.replace(/[\s\u200b\ufeff]+/g, " ").trim();
  const area = (el: Element) => { const r = el.getBoundingClientRect(); return r.width * r.height; };
  // Only the first font of the list: many pages name one with signs as the last resort for their normal text.
  const isIcons = (fonts: string) => /icon|awesome|symbol/i.test(fonts.split(",")[0]!);
  /** What a person can see. A box of one pixel is text for screen readers only. */
  const seen = (el: Element) => {
    if (!el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })) return false;
    const r = el.getBoundingClientRect();
    return !((r.width <= 1 || r.height <= 1) && style(el).overflow !== "visible" && style(el).display !== "inline") && !(r.right < -999 || r.left > 99_999);
  };
  /** The parts inside, also those that a component of the page keeps to itself. */
  const inside = (el: Element): Node[] => {
    if (el.tagName === "SLOT") { const given = (el as HTMLSlotElement).assignedNodes({ flatten: true }); return given.length ? given : [...el.childNodes]; }
    return [...(el.shadowRoot ?? el).childNodes];
  };
  const frameOf = (el: Element): Document | null => { try { return (el as HTMLIFrameElement).contentDocument; } catch { return null; } };
  /** Documents that stand in sight inside the page, made there or by the same host. */
  const papers = [...document.querySelectorAll("iframe,embed,object")].filter((e) => seen(e) && area(e) > 10_000).map((e) => (e as HTMLIFrameElement).src || (e as HTMLObjectElement).data || "").filter((at, i, list) => list.indexOf(at) === i && (at.startsWith("blob:") || (at.startsWith(`${origin}/`) && /\.pdf$/i.test(new URL(at).pathname))));
  if (q.op === "file") {
    const at = document.contentType === "application/pdf" ? location.href : papers.length === 1 ? papers[0]! : undefined;
    if (!at) return { file: null };
    return fetch(at, { cache: "force-cache" }).then((r) => r.arrayBuffer()).then((buffer) => {
      const bytes = new Uint8Array(buffer);
      let text = "";
      // Asked for again, the address of an answer to a form gives another page.
      if (bytes.length > 20 << 20 || !String.fromCharCode(...bytes.subarray(0, 1024)).includes("%PDF")) return { file: null };
      for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return { file: btoa(text) };
    }, () => ({ file: null }));
  }
  /** Every element, also in frames of the portal and in components. */
  const all = (root: Node, found: Element[] = []): Element[] => {
    for (const node of root.nodeType === 1 ? inside(root as Element) : [...root.childNodes]) {
      if (node.nodeType !== 1) continue;
      const el = node as Element;
      found.push(el);
      const frame = /^I?FRAME$/.test(el.tagName) ? frameOf(el)?.body : null;
      all(frame ?? el, found);
    }
    return found;
  };

  const elements = all(document.body);
  if (q.op === "scroll") {
    for (const el of [document.scrollingElement, ...elements]) if (el && el.scrollHeight > el.clientHeight + 40 && (el === document.scrollingElement || /auto|scroll/.test(style(el).overflowY))) el.scrollTop = el.scrollHeight;
    return { size: elements.length };
  }

  if (elements.some((el) => el.matches(words.loginForm ? `input[type="password"],${words.loginForm}` : 'input[type="password"]') && seen(el))) return { ...empty, stamp: "login", login: true };
  const captcha = elements.some((el) => el.matches('iframe[src*="captcha" i],iframe[src*="turnstile" i],iframe[src*="challenges." i]') && !el.closest(".grecaptcha-badge") && seen(el) && area(el) > 2_500);

  const WAITING = /^(esta (acci[oó]n|consulta|operaci[oó]n) (puede|podr[ií]a) (llevar|tardar)|cargando|cargant|carregant|carregando|kargatzen|itxaron|espere|esperando|agarde|espereu|un momento|procesando|buscando|recuperando)\b[^\d]{0,60}$/i;
  const SPINNER = /(^|[-_\s])(loading|spinner|loader|cargando|blockui)([-_\s]|$)/i;
  const loading = (document.readyState !== "complete" && location.href !== "about:blank") || elements.some((el) => {
    const cls = el.getAttribute("class") ?? "";
    const sign = el.matches('[aria-busy="true"],[role="progressbar"]:not([aria-valuenow]),ion-loading,ion-spinner,mat-spinner,mat-progress-bar[mode="indeterminate"]') || (SPINNER.test(cls) && (el.textContent ?? "").trim().length < 60);
    return (sign || (!el.childElementCount && WAITING.test(tidy(el.textContent ?? "")))) && !/^(BODY|HTML)$/.test(el.tagName) && seen(el) && area(el) > 0;
  });

  /** Controls in the order of the page. Their place in this list is their number. */
  const controls: (Control & { el: El })[] = [];
  const elsewhere = new Set<string>();
  let pictures = 0;
  const CONTROL = 'a[href],button,summary,select,textarea,input:not([type="hidden"]),[role="button"],[role="link"],[role="tab"],[role="menuitem"],[role="option"],[role="checkbox"],[role="radio"],[role="switch"],[role="combobox"],[contenteditable="true"],[onclick],ion-button,ion-select,ion-checkbox,ion-radio,ion-tab-button,ion-segment-button,ion-datetime-button';
  const boxOf = (el: Element) => (el.tagName === "LABEL" ? ((el as HTMLLabelElement).control as El | null) : null);
  const isBox = (el: Element) => el.matches('input[type="checkbox"],input[type="radio"]');
  const isControl = (el: Element) => {
    if (el.matches(CONTROL) || (words.pressable && el.matches(words.pressable))) return true;
    // The drawn box of a tick is often only its label. The real one is out of sight.
    const box = boxOf(el);
    if (box && isBox(box)) return !seen(box);
    // A page can make anything a button. What shows it to a person is the hand.
    if (style(el).cursor !== "pointer" || (el.parentElement && style(el.parentElement).cursor === "pointer")) return false;
    return el.tagName !== "LABEL" && !all(el).some((inner) => inner.matches(CONTROL) && seen(inner));
  };

  /** Whether the second is in the first as a person sees it, also where a component of the page places it. */
  const holds = (outer: Node, node: Node | null): boolean => { for (let n = node; n; n = (n as Element).assignedSlot ?? n.parentNode ?? (n as ShadowRoot).host ?? null) if (n === outer) return true; return false; };

  let lines: string[] = [];
  let line = "";
  const flush = () => { const text = tidy(line); if (text) lines.push(text); line = ""; };
  /** The text of one part on its own, its lines joined. */
  const alone = (nodes: Node[], free = false) => {
    const before = [lines, line] as const;
    [lines, line] = [[], ""];
    for (const node of nodes) walk(node, free);
    flush();
    const text = lines.join(" / ");
    [lines, line] = before;
    return text;
  };
  const labelOf = (el: Element) => {
    const named = (el.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean).map((id) => (el.getRootNode() as Document).getElementById(id)?.textContent ?? "").join(" ");
    return tidy(el.getAttribute("aria-label") || named || "");
  };
  /** A sign without words, by the name that the page gives it. */
  const signOf = (el: Element) => tidy(el.getAttribute("alt") || labelOf(el) || el.getAttribute("title") || el.querySelector("title")?.textContent || el.querySelector("[title]")?.getAttribute("title") || "");
  /** Some pages say with a colour alone which days are free. */
  const colour = (el: Element) => {
    for (let e: Element | null = el, i = 0; e && i < 3; e = e.parentElement, i++) {
      const [r = 0, g = 0, b = 0, a = 1] = (/^rgba?\(([^)]+)\)/.exec(style(e).backgroundColor)?.[1] ?? "0,0,0,0").split(/[,/ ]+/).map(Number);
      if (a < 0.2) continue;
      return g > r + 25 && g > b + 25 ? " (green)" : r > g + 60 && r > b + 60 ? " (red)" : "";
    }
    return "";
  };

  /** The heading of the column, or else the closest words around it that are not its own. */
  const beside = (el: Element) => {
    const cell = el.closest("td");
    const column = cell && document.getElementById(cell.getAttribute("aria-describedby") ?? "");
    if (column && tidy(column.textContent ?? "")) return tidy(column.textContent ?? "");
    if (cell && tidy(cell.textContent ?? "") === tidy(el.textContent ?? "")) {
      const above = [...(cell.closest("table")?.rows ?? [])].slice(0, (cell.parentElement as HTMLTableRowElement).rowIndex).filter((r) => r.cells.length > 1);
      // A row of headings, or else the first row. The one that stands over this cell, because cells can span several columns.
      const middle = (r: DOMRect) => r.left + r.width / 2;
      const head = tidy([...((above.findLast((r) => [...r.cells].every((c) => c.tagName === "TH")) ?? above[0])?.cells ?? [])].find((c) => { const r = c.getBoundingClientRect(); return r.left <= middle(cell.getBoundingClientRect()) && middle(cell.getBoundingClientRect()) < r.right; })?.textContent ?? "");
      if (head) return head.slice(0, 120);
    }
    const own = tidy(el.textContent ?? "");
    for (let e = el.parentElement, i = 0; e && i < 5 && !/^(BODY|TR|TABLE)$/.test(e.tagName); e = e.parentElement, i++) {
      const text = tidy(e.innerText ?? "").replace(own, "").trim();
      if (text) return text.slice(0, 120);
    }
    return "";
  };

  const ACTS = /(anul|crear|cancel|elimin|borra|delete|remove|baja|confirm|reserv|solicit|logout|salir|desconect)/i;
  const FORM = 'input,select,textarea,[contenteditable="true"]';
  function control(el: El): void {
    const box = boxOf(el);
    const real = box ?? el;
    const type = real.tagName === "INPUT" ? real.type : "";
    const children = isBox(real) || /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) ? "" : alone(inside(el), true);
    const label = labelOf(el);
    const isField = real.matches(FORM) && !["button", "submit", "reset", "image"].includes(type);
    const labels = isField ? tidy([...(real.labels ?? [])].map((l) => alone(inside(l), true)).join(" ")) : "";
    let name = isField ? label || labels || real.getAttribute("placeholder") || real.getAttribute("title") || "" : children || (/^(button|submit|reset)$/.test(type) ? real.value : "") || label || signOf(el);
    if (box) name = children || alone(inside(el), true) || name;
    // A day of a calendar: "12" on screen, and the whole date for who cannot see it.
    if (!isField && label && children && label.toLowerCase() !== children.toLowerCase() && children.length < 8) name = `${children} (${label})`;
    // Two months side by side have the same numbers.
    else if (/^\d{1,2}$/.test(children) && /^\d{4}-\d\d-\d\d$/.test(el.getAttribute("data-date") ?? "")) name = `${children} (${el.getAttribute("data-date")})`;
    const under = beside(el);
    // A sign drawn by the page's style has no words. Its class often tells what it is.
    const drawn = [el, el.parentElement, el.firstElementChild].flatMap((e) => (e?.getAttribute("class") ?? "").split(/\s+/)).find((c) => /anul|elimin|cancel|borr|modific|edit|descarg|download|print|imprim|detal|ver|info|search|busc|close|cerrar|next|prev|menu|delete|trash|remove|log-?out|sign-?out/i.test(c));
    const given = words.named?.find(([at]) => el.matches(at))?.[1];
    name = given ? `${given}${tidy(name) ? `: ${tidy(name)}` : ""}` : tidy(name) || `no words${drawn ? `, sign "${drawn.replace(/[-_]+/g, " ")}"` : ""}${under ? `, under "${under}"` : ""}`;
    // Words of the page must not look like a number of the tool.
    name = name.replace(/\[(?=\d+:)/g, "(");
    const href = el.tagName === "A" ? (el as unknown as HTMLAnchorElement) : null;
    const plain = href && /^https?:$/.test(href.protocol) && !el.hasAttribute("onclick") && !href.href.endsWith("#") ? href : null;
    const off = real.disabled || el.getAttribute("aria-disabled") === "true" || /(^|[-_\s])disabled([-_\s]|$)/.test(el.getAttribute("class") ?? "");
    const choice = isBox(real) || real.tagName === "SELECT" || /^(checkbox|radio|option)$/.test(el.getAttribute("role") ?? "") || /^ION-(CHECKBOX|RADIO)$/.test(el.tagName);
    const expanded = el.getAttribute("aria-expanded");
    const number = controls.push({
      el, number: controls.length + 1, name: name.slice(0, 300), off,
      kind: type === "file" ? "file" : choice ? "choice" : isField ? "field" : plain ? "link" : "button",
      toggle: el.tagName === "SUMMARY" || el.getAttribute("role") === "tab" || (expanded !== null && !isField),
      outside: Boolean(href && /^https?:$/.test(href.protocol) && !words.hosts.includes(href.host)), barred: Boolean(words.barred && el.closest(words.barred)), under,
      acts: Boolean(href && ACTS.test(decodeURI(href.protocol === "javascript:" ? href.href : href.pathname + href.search + href.hash))), opens: Boolean(words.opens && (!words.opensOn || new RegExp(words.opensOn).test(location.pathname)) && el.matches(words.opens)),
    });
    const on = isBox(real) ? real.checked : Boolean(words.chosen && el.matches(words.chosen)) || (el.getAttribute("aria-checked") ?? el.getAttribute("aria-selected") ?? el.getAttribute("aria-pressed")) === "true";
    const state = `${on ? " (chosen)" : type === "checkbox" ? " (not chosen)" : ""}${expanded === "false" ? " (closed)" : ""}${off ? " (off)" : ""}${/^\d{1,2}([:.]\d{2})?( |$)/.test(name) ? colour(el) : ""}`;
    if (el.tagName === "TR") line += `[${number}: open this row${state}]`;
    else if (real.tagName === "SELECT") {
      const options = [...(real as unknown as HTMLSelectElement).options].filter((o) => !o.disabled).map((o) => tidy(o.text)).filter(Boolean);
      const chosen = (real as unknown as HTMLSelectElement).selectedOptions[0];
      line += ` [${number}: choose ${name} = ${tidy(chosen?.text ?? "") || "nothing yet"}${state}. It can be: ${options.slice(0, 60).join(" | ")}${options.length > 60 ? ` | and ${options.length - 60} more` : ""}] `;
    } else if (isField && !choice) {
      const value = tidy(real.value ?? real.textContent ?? "");
      line += ` [${number}: write ${name}${value ? ` = ${value}` : ""}${state}] `;
    } else if (children.length > 120 || (children.includes(" / ") && !/^(BUTTON|A)$/.test(el.tagName))) {
      // A whole card that can be pressed: its text is read like any other.
      flush();
      lines.push(`[${number}: press to open this${state}]`);
      for (const node of inside(el)) walk(node, true);
      flush();
    } else line += ` [${number}: ${name}${state}] `;
  }

  function cells(row: Element): Element[] { return [...row.children].filter((c) => /^T[HD]$/.test(c.tagName)); }
  /** A table, one line for each row. A cell that is empty stays empty, so that no value moves under another heading. */
  function table(el: HTMLTableElement, free: boolean): void {
    if (el.caption && seen(el.caption)) { walk(el.caption, free); flush(); }
    // What is taken out of the page has no place in it. What is only invisible keeps its place.
    const placed = (e: Element) => style(e).display !== "none";
    const rows = [...el.rows].filter((r) => r.closest("table") === el && placed(r));
    const nested = (cell: Element) => cell.querySelector("table") !== null;
    const read = (cell: Element) => alone([cell], free).replaceAll("|", "¦") || (all(cell).some((e) => e.matches("img,svg,i,canvas") && seen(e) && area(e) > 20) ? "(a sign without words)" : "");
    // One with a row of headings, or whose cells name theirs, holds values. Another one is mostly there to place things on the page.
    const values = el.getAttribute("role") === "grid" || rows.some((r) => cells(r).length > 1 && (cells(r).every((c) => c.tagName === "TH" && !nested(c)) || cells(r).every((c) => c.hasAttribute("aria-describedby"))));
    if (!values && rows.some((r) => cells(r).some(nested))) {
      for (const row of rows.filter(seen)) {
        const own = cells(row).filter(placed);
        if (own.length > 1 && !own.some(nested)) lines.push(own.map((c) => (seen(c) ? read(c) : "")).join(" | "));
        else for (const cell of own) { const from = lines.length; if (seen(cell)) walk(cell, free); flush(); if (lines.length === from && own.length > 2) lines.push("(empty)"); }
      }
      return;
    }
    const grid: (string | null)[][] = rows.map(() => []);
    /** Where each column is on the page, by the first cell seen there. */
    const at: DOMRect[] = [];
    let certain = true;
    rows.forEach((row, y) => {
      // A row that can be pressed as a whole gets a number of its own.
      let mark = "";
      if (!free && seen(row) && cells(row).some((c) => c.tagName === "TD") && isControl(row)) { control(row as unknown as El); mark = `${tidy(line)} `; line = ""; }
      const rest = rows.slice(y).filter((r) => r.parentElement === row.parentElement).length;
      let x = 0;
      for (const cell of cells(row).filter(placed) as HTMLTableCellElement[]) {
        while (grid[y]![x] !== undefined) x++;
        const text = seen(row) && seen(cell) ? mark + read(cell) : null;
        if (text !== null) mark = "";
        const down = Math.min(cell.rowSpan || rest, rest);
        for (let dy = 0; dy < down; dy++) for (let dx = 0; dx < cell.colSpan; dx++) grid[y + dy]![x + dx] = text === null ? null : !dy && !dx ? text : dy ? (dx ? "" : `${text} (same)`) : "";
        if (text !== null && cell.colSpan === 1) {
          const box = cell.getBoundingClientRect();
          const middle = box.left + box.width / 2;
          at[x] ??= box;
          if (middle < at[x]!.left - 1 || middle > at[x]!.right + 1) certain = false;
        }
        x += cell.colSpan;
      }
    });
    const width = Math.max(0, ...grid.map((r) => r.length));
    const columns = [...Array(width).keys()].filter((x) => grid.some((r) => typeof r[x] === "string"));
    if (!certain) lines.push("(the tool is not certain which heading each value of the next table belongs to: look at it in the Chrome window)");
    grid.forEach((row, y) => {
      if (!seen(rows[y]!) || !columns.some((x) => row[x])) return;
      lines.push(columns.length === 1 ? row[columns[0]!]! : columns.map((x) => row[x] ?? "").join(certain ? " | " : " / "));
    });
  }

  /** The parts of a row that is no table: one of several with the same number of short parts side by side. */
  const inLine = (el: Element): Element[] => {
    const kids = [...el.children];
    if (kids.length < 3 || !/flex|grid/.test(style(el).display)) return [];
    const alike = [...(el.parentElement?.children ?? [])].filter((e) => e.className === el.className && e.children.length === kids.length).length > 1;
    return alike && kids.every((k) => !/\n/.test(((k as HTMLElement).innerText ?? "").trim()) && (k.textContent ?? "").length < 120) && kids.every((k) => k.getBoundingClientRect().top < kids[0]!.getBoundingClientRect().bottom) ? kids : [];
  };

  const front = elements.filter((el) => el.matches('dialog[open],[role="dialog"],[role="alertdialog"],[aria-modal="true"],.modal.show,.modal.in,.ui-dialog,.swal2-popup,ion-modal,ion-alert,ion-popover') && seen(el) && area(el) > 0 ||
    // Some pages open a question without calling it one: a box that stays in place, with a button, and that is no bar along an edge.
    (style(el).position === "fixed" && seen(el) && area(el) > 20_000 && el.getBoundingClientRect().top > 0 && el.getBoundingClientRect().width < innerWidth * 0.95 && all(el).some((e) => e.matches("button,a,input") && seen(e))));
  const inFront = front.filter((el) => !front.some((other) => other !== el && other.contains(el)));
  let reading: Element | undefined;

  function pseudo(el: Element, which: "::before" | "::after"): void {
    const style = el.ownerDocument.defaultView!.getComputedStyle(el, which);
    const content = style.content;
    if (!/[\p{L}\p{N}]/u.test(content) || content === "none" || content === "normal" || isIcons(style.fontFamily)) return;
    const text = content.replace(/attr\(([\w-]+)\)/g, (_all, name: string) => JSON.stringify(el.getAttribute(name) ?? "")).match(/"((?:[^"\\]|\\.)*)"/g)?.map((s) => s.slice(1, -1)).join("");
    if (text && /[\p{L}\p{N}]/u.test(text)) line += ` ${text} `;
  }

  /** Where the text before this one ends. */
  let last: DOMRect | undefined;
  /** "free": inside a control, where nothing else gets a number. */
  function walk(node: Node, free = false): void {
    if (node.nodeType === 3) {
      const text = node.nodeValue!.replace(/\[(?=\s*\d+\s*:)/g, "(");
      if (text.trim()) {
        const range = node.ownerDocument!.createRange();
        range.selectNodeContents(node);
        const boxes = range.getClientRects();
        // Two texts that a person sees apart are no single word or number, also where the page has no space between them.
        if (/\S$/.test(line) && /^\S/.test(text) && last && boxes[0] && (boxes[0].left - last.right > 1.5 || boxes[0].top > last.bottom - 1)) line += " ";
        last = boxes[boxes.length - 1];
      }
      line += text;
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as El;
    if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HEAD|LINK|META|OPTION|DATALIST)$/.test(el.tagName)) return;
    if (el.tagName === "BR") return flush();
    if (el !== reading && inFront.includes(el)) return;
    if (el.tagName !== "SLOT" && style(el).display !== "contents" && !seen(el)) return;
    const css = style(el);
    if (el.matches("img,svg,canvas,video,object,embed")) {
      const sign = signOf(el);
      if (sign) line += ` (${sign}) `;
      const words = [...el.querySelectorAll("text")].map((t) => t.textContent).join(" ");
      if (words && !sign) line += ` ${words} `;
      if ((/^(CANVAS|OBJECT|EMBED|VIDEO)$/i.test(el.tagName) || !sign) && area(el) > 20_000) { pictures++; flush(); lines.push("(here the page shows a picture or a document that the tool does not read)"); }
      return;
    }
    if (/^I?FRAME$/.test(el.tagName)) {
      const frame = frameOf(el);
      flush();
      if (papers.includes((el as unknown as HTMLIFrameElement).src)) lines.push("(here the page shows a document)");
      else if (frame?.body && frame.contentType !== "application/pdf") walk(frame.body, free);
      else if (area(el) > 10_000) {
        const src = (el as unknown as HTMLIFrameElement).src;
        if (frame) pictures++; else elsewhere.add(/^https?:/.test(src) ? new URL(src).host : "another site");
        lines.push("(here the page shows a part that the tool does not read)");
      }
      return flush();
    }
    // The letters of a font of signs are only the name of a picture.
    if (isIcons(css.fontFamily) && !el.childElementCount) { const sign = labelOf(el) || tidy(el.getAttribute("title") ?? ""); if (sign) line += ` (${sign}) `; return; }
    if (!free && isControl(el)) { const block = !css.display.startsWith("inline"); if (block) flush(); control(el); if (block) flush(); return; }
    if (el.tagName === "TABLE" && (el as unknown as HTMLTableElement).rows.length) { flush(); table(el as unknown as HTMLTableElement, free); return; }
    // Rows made of other elements. A place without a value must be seen as empty, or the next value moves into it.
    const parts = (el.getAttribute("role") === "row" ? all(el).filter((c) => /^(cell|gridcell|columnheader|rowheader)$/.test(c.getAttribute("role") ?? "")) : inLine(el)).filter((c) => style(c).display !== "none");
    if (parts.length > 1) { flush(); lines.push(parts.map((c) => (seen(c) ? alone([c], free).replaceAll("|", "¦") : "")).join(" | ")); return; }
    if (el.tagName === "DETAILS" && !(el as unknown as HTMLDetailsElement).open) { for (const child of el.children) if (child.tagName === "SUMMARY") { flush(); walk(child, free); flush(); } return; }
    // The words of a field are already its name.
    const own = el.tagName === "LABEL" && !free ? (el as unknown as HTMLLabelElement).control : null;
    if (own?.matches(FORM) && seen(own) && !labelOf(own)) { if (el.contains(own)) walk(own); return; }
    const block = !/^(inline|contents)/.test(css.display) || /^(LI|DT|DD)$/.test(el.tagName);
    if (block) flush();
    const heading = /^H[1-6]$/.test(el.tagName) || el.getAttribute("role") === "heading";
    const from = lines.length;
    const struck = css.textDecorationLine.includes("line-through") && tidy(el.textContent ?? "") !== "";
    if (struck) line += " (struck out: ";
    // x10 with a raised 9 is not x109.
    if ((el.tagName === "SUP" || css.verticalAlign === "super") && /\S$/.test(line)) line += "^";
    pseudo(el, "::before");
    for (const child of inside(el)) walk(child, free);
    pseudo(el, "::after");
    if (struck) line += ") ";
    if (block) flush(); else line += /^(TD|TH)$/.test(el.tagName) ? " " : "";
    if (heading && !free && lines.length === from + 1) lines[from] = `# ${lines[from]}`;
  }

  for (const part of inFront) { lines.push("== In front of the page =="); reading = part; walk(part); flush(); }
  const inFrontOf = controls.length;
  if (inFront.length) lines.push("== The page behind it ==");
  reading = undefined;
  walk(document.body);
  flush();

  const plain = (s: string) => tidy(s).toLowerCase();
  const out = (words.loginWords ?? []).map(plain);
  if (controls.some((c) => out.includes(plain(c.name))) || lines.some((l) => out.some((o) => o.includes(" ") && plain(l).includes(o)) || /\b(tu|su|la|teva|seva|vostra) sess?i[oó]n? (ha|s'ha) (caduca|expira)[dt]/i.test(l))) return { ...empty, stamp: "login", login: true };

  // Two lists of the same names on two days must not have the same stamp, but a clock must not change it.
  // Only a line that is nothing but a clock of now, or the time left of a session.
  const now = Date.now();
  const isClock = (l: string) => {
    if (l.includes("|") || /\[\d+: /.test(l) || l.length > 90) return false;
    const [, h, m] = /^\D{0,30}(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\D{1,5})?(\d{1,2}):(\d{2}):\d{2}\D{0,10}$/.exec(l) ?? [];
    if (h) return Math.abs(new Date(now).setHours(Number(h), Number(m)) - now) < 120_000;
    return /(sesi[oó]n?|sessi[oó]).{0,40}(caduca|expira|termina|finaliza|cierra|cerrar|tancar|queda|resta)|tiempo (restante|de sesi[oó]n)/i.test(l);
  };
  const steady = lines.filter((l) => !isClock(l)).join("\n");
  let [h1, h2] = [0xdeadbeef, 0x41c6ce57];
  for (const char of `${location.pathname}${location.hash}\n${steady}`) { const c = char.codePointAt(0)!; h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  const stamp = [h1, h2].map((h) => (h >>> 0).toString(16).padStart(8, "0")).join("");

  if (q.op === "unfold") {
    const shut = elements.filter((el) => el.matches(q.what) && seen(el) && (el.getAttribute("aria-expanded") ?? "false") === "false" && !(words.barred && el.closest(words.barred)));
    for (const el of shut) (el as El).click();
    return { size: shut.length };
  }

  if (q.op === "look") {
    const PAGER = /^(siguiente|següent|seguinte|hurrengoa|next|[›»>]+|p[aá]gina (siguiente|\d+)|mostrar m[aá]s|ver m[aá]s|cargar m[aá]s|m[aá]s resultados)$/i;
    const more = controls.some((c) => !c.off && (PAGER.test(c.name) || /pag(ina|ing|er)/i.test(c.el.closest("[class*='pagin' i]")?.className?.toString() ?? "") && /^\d+$/.test(c.name))) ||
      elements.some((el) => el.matches("cdk-virtual-scroll-viewport,ion-infinite-scroll:not([disabled]),.v-virtual-scroll") && seen(el));
    return { stamp, title: tidy(document.title), lines, controls: controls.map((c) => ({ ...c, el: undefined })), loading, login: false, captcha, pdf: papers.length > 0, elsewhere: [...elsewhere], pictures, front: inFront.length ? inFrontOf : null, more } satisfies Look;
  }

  // From here on something is pressed or written, once, and only on the very page that the person saw.
  if (stamp !== q.stamp) return { pressed: false, why: "changed" } satisfies Pressed;
  const chosen = controls[q.number - 1];
  if (!chosen) return { pressed: false, why: "missing" } satisfies Pressed;
  if (chosen.off) return { pressed: false, why: "off" } satisfies Pressed;
  if (chosen.outside || chosen.barred || chosen.kind === "file") return { pressed: false, why: "refused" } satisfies Pressed;
  const { el } = chosen;
  el.scrollIntoView({ block: "center", behavior: "instant" });
  const rect = el.getClientRects()[0] ?? el.getBoundingClientRect();
  const [clientX, clientY] = [rect.left + rect.width / 2, rect.top + rect.height / 2];
  // A person could not press what lies under something else.
  const top = (el.getRootNode() as Document).elementFromPoint(clientX, clientY);
  if (!top || !(holds(el, top) || holds(top, el))) return { pressed: false, why: "covered" } satisfies Pressed;
  const view = el.ownerDocument.defaultView as unknown as typeof globalThis;
  const real = boxOf(el) ?? el;

  if (q.op === "fill") {
    const norm = (s: string) => tidy(s).toLowerCase();
    if (real.tagName === "SELECT") {
      const list = real as unknown as HTMLSelectElement;
      const at = [...list.options].findIndex((o) => !o.disabled && norm(o.text) === norm(q.value));
      if (at === -1) return { pressed: false, why: "not a choice" } satisfies Pressed;
      list.selectedIndex = at;
    } else if (chosen.kind === "field") {
      el.focus();
      if (el.isContentEditable) el.textContent = q.value;
      // A page made with a framework notices only a value that is set the way the browser itself does.
      else Object.getOwnPropertyDescriptor((el.tagName === "TEXTAREA" ? view.HTMLTextAreaElement : view.HTMLInputElement).prototype, "value")!.set!.call(el, q.value);
    } else return { pressed: false, why: "not a choice" } satisfies Pressed;
    for (const name of ["input", "change"]) real.dispatchEvent(new view.Event(name, { bubbles: true, composed: true }));
    if (chosen.kind === "field") el.blur();
    return { pressed: true } satisfies Pressed;
  }
  // The same steps as a real press: some pages listen to the first, others to the last.
  const event = { bubbles: true, cancelable: true, composed: true, clientX, clientY, view: el.ownerDocument.defaultView, button: 0 };
  const target = (holds(el, top) ? top : el) as El;
  target.dispatchEvent(new view.PointerEvent("pointerdown", { ...event, isPrimary: true, pointerType: "mouse" }));
  target.dispatchEvent(new view.MouseEvent("mousedown", event));
  target.dispatchEvent(new view.PointerEvent("pointerup", { ...event, isPrimary: true, pointerType: "mouse" }));
  target.dispatchEvent(new view.MouseEvent("mouseup", event));
  el.click();
  return { pressed: true } satisfies Pressed;
}
