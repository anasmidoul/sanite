import type { Socket } from "node:net";
import type { Chrome } from "./chrome.ts";
import { SaniteError } from "./errors.ts";

/**
 * On a server nobody sees the Chrome window, so the person gets it as pictures, and what they tap and type goes back. One person looks at a time.
 * Nothing of it is kept or logged. The tool never sees it either: while it reads a page, the pictures rest.
 */

/** Where the person can type or choose, in the points of the picture, so that their phone knows when to open its keyboard. */
export interface Field { x: number; y: number; w: number; h: number; kind: "text" | "password" | "number" | "email" | "select" }
export type Shown =
  | { k: "frame"; data: string }
  /** "host": of the page that is open, as the browser itself says it. "pages": how many tabs there are. */
  | { k: "page"; host: string; safe: boolean; pages: number }
  | { k: "fields"; fields: Field[] }
  /** The entries of a list, or a question of the browser itself: a picture of the page does not show them. */
  | { k: "choose"; options: { text: string; off: boolean }[]; chosen: number }
  | { k: "ask"; type: string; message: string; value: string } | { k: "asked" }
  /** The tool reads now, and the pictures stand still. */
  | { k: "rest" }
  | { k: "end"; why: "in" | "over" };
const KEYS = { Enter: [13, "\r"], Tab: [9, ""], Backspace: [8, ""], Delete: [46, ""], Escape: [27, ""], ArrowLeft: [37, ""], ArrowUp: [38, ""], ArrowRight: [39, ""], ArrowDown: [40, ""], Home: [36, ""], End: [35, ""] } as const;
export type Done =
  | { k: "size"; w: number; h: number } | { k: "tap"; x: number; y: number } | { k: "wheel"; x: number; y: number; dx: number; dy: number }
  /** First so many characters back, then the text. */
  | { k: "type"; back: number; text: string } | { k: "key"; key: keyof typeof KEYS; shift: boolean }
  | { k: "pick"; index: number } | { k: "answer"; yes: boolean; text: string } | { k: "tab" } | { k: "shut" } | { k: "back" } | { k: "reload" };

/** What came from outside, if it is exactly one of those. */
export function doneOf(line: string): Done | undefined {
  let g: Record<string, unknown> | null;
  const number = (name: string, least: number, most: number) => { const n = g![name]; if (typeof n !== "number" || !(n >= least && n <= most)) throw new RangeError(); return Math.round(n); };
  const text = (name: string, most: number) => { const t = g![name]; if (typeof t !== "string" || t.length > most) throw new RangeError(); return t; };
  const flag = (name: string) => g![name] === true;
  try {
    g = JSON.parse(line);
    switch (g?.k) {
      case "size": return { k: "size", w: number("w", 240, 1600), h: number("h", 160, 1600) };
      case "tap": return { k: "tap", x: number("x", 0, 1600), y: number("y", 0, 1600) };
      case "wheel": return { k: "wheel", x: number("x", 0, 1600), y: number("y", 0, 1600), dx: number("dx", -5000, 5000), dy: number("dy", -5000, 5000) };
      case "type": return { k: "type", back: number("back", 0, 500), text: text("text", 2000) };
      case "key": return Object.hasOwn(KEYS, text("key", 20)) ? { k: "key", key: g.key as keyof typeof KEYS, shift: flag("shift") } : undefined;
      case "pick": return { k: "pick", index: number("index", -1, 100_000) };
      case "answer": return { k: "answer", yes: flag("yes"), text: text("text", 2000) };
      case "tab": case "shut": case "back": case "reload": return { k: g.k };
    }
  } catch { /* not one of them */ }
  return undefined;
}

type Query = { op: "fields" } | { op: "tap"; x: number; y: number } | { op: "pick"; index: number } | { op: "focus" };

/** Runs in the page's isolated world, as one self-contained function: the page cannot see it. It reads no value of any field. */
function glass(query: Query) {
  const world = globalThis as unknown as { chosen?: HTMLSelectElement };
  const inside = (frame: Element) => { try { return (frame as HTMLIFrameElement).contentDocument; } catch { return null; } };
  const isList = (e: Element): e is HTMLSelectElement => e.localName === "select" && !(e as HTMLSelectElement).multiple && (e as HTMLSelectElement).size < 2;
  if (query.op === "fields") {
    const found: { x: number; y: number; w: number; h: number; kind: string }[] = [];
    const walk = (root: Document | ShadowRoot, left: number, top: number) => {
      for (const e of root.querySelectorAll<HTMLElement>("*")) {
        if (e.shadowRoot) walk(e.shadowRoot, left, top);
        const frame = e.localName === "iframe" ? inside(e) : null;
        const list = isList(e), written = e.localName === "input" ? !/^(button|submit|reset|image|checkbox|radio|file|hidden|range|color)$/.test((e as HTMLInputElement).type) : e.localName === "textarea" || (e.isContentEditable && !e.parentElement?.isContentEditable);
        if (!frame && !list && !written) continue;
        const { x, y, width: w, height: h } = e.getBoundingClientRect();
        if (frame) { walk(frame, left + x + e.clientLeft, top + y + e.clientTop); continue; }
        if (w < 2 || h < 2 || found.length > 80 || !e.checkVisibility({ visibilityProperty: true })) continue;
        const { type, inputMode } = e as HTMLInputElement;
        found.push({ x: left + x, y: top + y, w, h, kind: list ? "select" : type === "password" ? "password" : /^(number|tel)$/.test(type) || /^(numeric|decimal|tel)$/.test(inputMode) ? "number" : type === "email" ? "email" : "text" });
      }
    };
    walk(document, 0, 0);
    return found;
  }
  if (query.op === "focus") {
    let e = document.activeElement;
    for (let next = e; next; next = next.shadowRoot?.activeElement ?? (next.localName === "iframe" ? inside(next)?.activeElement : null) ?? null) e = next;
    e?.scrollIntoView({ block: "nearest", behavior: "instant" });
    return true;
  }
  if (query.op === "tap") {
    let { x, y } = query, e = document.elementFromPoint(x, y);
    while (e) {
      const page: Document | null = e.localName === "iframe" ? inside(e) : null;
      if (page) { const at = e.getBoundingClientRect(); x -= at.x + e.clientLeft; y -= at.y + e.clientTop; }
      const next: Element | null | undefined = (page ?? e.shadowRoot)?.elementFromPoint(x, y);
      if (!next || next === e) break;
      e = next;
    }
    if (!e || !isList(e) || e.disabled) return false;
    e.focus();
    world.chosen = e;
    return { chosen: e.selectedIndex, options: [...e.options].map((o) => ({ text: o.label.slice(0, 200), off: o.disabled || (o.parentElement as HTMLOptGroupElement).disabled === true })) };
  }
  const list = world.chosen;
  delete world.chosen;
  if (!list?.isConnected || !list.options[query.index] || list.selectedIndex === query.index) return false;
  list.selectedIndex = query.index;
  for (const type of ["input", "change"]) list.dispatchEvent(new Event(type, { bubbles: true, composed: true }));
  return true;
}

interface Tab { url: string; ear?: string; ask?: Shown & { k: "ask" } }

export class Live {
  #chrome: Chrome;
  /** The person may look now: while they log in, and after that only when they are asked to. */
  #open = true;
  #resting = false;
  /** Until the person is in. */
  #login = true;
  /** The tool sent the person to the window while it was reading. */
  #called = false;
  #viewer: Socket | undefined;
  /**
   * Tabs, in the order in which they opened, with their address, which stays here. A page that asks something with a window of the browser stands still, and only a session
   * that heard the question can answer it. So each tab has one that stays and does nothing but listen ("ear"), whoever else comes and goes. "ask": the question that is open there.
   */
  #tabs = new Map<string, Tab>();
  /** How often a tab went to another page. */
  moves = 0;
  /** What the person did while the tool looked whether they are in. */
  #held: Done[] = [];
  #tab: string | undefined;
  #session: string | undefined;
  #world: number | undefined;
  /** What the page says of itself when it opens. It comes in the same order as the pictures. */
  #address = "";
  #size = { w: 390, h: 700 };
  #work: Promise<unknown> = Promise.resolve();
  // oxlint-disable-next-line no-unused-private-class-members -- it is used, by ??=
  #looking: NodeJS.Timeout | undefined;
  #last = "";
  #changed = 0;
  /** Somebody uses it, so the session is not idle. */
  onUse: () => void = () => {};

  constructor(chrome: Chrome) {
    this.#chrome = chrome;
    chrome.live = this;
    chrome.onEvent = (method, params, session) => this.#heard(method, params, session);
    void chrome.send("Target.setDiscoverTargets", { discover: true }).catch(() => {});
  }

  /** One thing after the other, or a quick finger would type before the tap arrived. What fails is only a tap that did nothing. */
  #then(job: () => Promise<unknown>): Promise<void> { return (this.#work = this.#work.then(job).catch(() => {})) as Promise<void>; }
  #tell(shown: Shown, then?: () => void) { if (this.#viewer) this.#viewer.write(`${JSON.stringify(shown)}\n`, then); else then?.(); }
  #send(method: string, params: object = {}) { return this.#chrome.send(method, params, this.#session); }
  /** Chrome sometimes answers one of these late or never, for example if the page gets another size in the middle of it, or asks something. What comes next does not wait for that. */
  async #input(method: string, params: object, ms = 400, then?: (answer: any) => void) { await Promise.race([this.#send(method, params).then(then), new Promise((r) => { setTimeout(r, ms).unref(); })]); }

  async #listen(targetId: string, tab: Tab) {
    tab.ear = (await this.#chrome.send("Target.attachToTarget", { targetId, flatten: true })).sessionId as string;
    await this.#chrome.send("Page.enable", {}, tab.ear);
  }

  #heard(method: string, params: any, session: string | undefined): boolean {
    const [id, heard] = [...this.#tabs].find(([, t]) => t.ear && t.ear === session) ?? [];
    if (method === "Target.targetCreated" || method === "Target.targetInfoChanged") {
      const { targetId, type, url } = params.targetInfo;
      if (type !== "page") return false;
      const known = this.#tabs.get(targetId), tab: Tab = known ?? { url };
      tab.url = url;
      if (known) return false;
      this.#tabs.set(targetId, tab);
      void this.#listen(targetId, tab).catch(() => {});
      this.#place();
      void this.#then(() => this.#watch(targetId)); // A login can open a tab of its own, and that is then the one to look at.
    } else if (method === "Target.targetDestroyed" && this.#tabs.delete(params.targetId)) {
      this.#place();
      if (params.targetId === this.#tab) void this.#then(() => this.#watch([...this.#tabs.keys()].at(-1)));
    } else if (heard) {
      if (method === "Page.frameNavigated" || method === "Page.navigatedWithinDocument") this.moves++;
      else if (method === "Page.javascriptDialogOpening") {
        heard.ask = { k: "ask", type: params.type, message: params.message, value: params.defaultPrompt ?? "" };
        if (id === this.#tab && !this.#resting) this.#tell(heard.ask);
      } else if (method === "Page.javascriptDialogClosed") {
        delete heard.ask;
        if (id === this.#tab) { this.#tell({ k: "asked" }); void this.#then(() => this.#watch(id)); this.#soon(); }
      }
      return true;
    } else if (session === undefined || session !== this.#session) return false;
    else if (method === "Page.screencastFrame") {
      const seen = () => void this.#send("Page.screencastFrameAck", { sessionId: params.sessionId }).catch(() => {});
      if (params.data === this.#last) return seen(), true; // Taking the sharp picture causes one too.
      // These are for what moves. They have half of the sharpness that a phone can show, so once the page stands still a better one is taken.
      const moves = Date.now() - this.#changed < 150;
      [this.#last, this.#changed] = [params.data, Date.now()];
      if (moves) this.#tell({ k: "frame", data: params.data }, seen); else seen(); // The next one comes when this one has left.
      this.#soon();
    } else if (method === "Page.frameNavigated" && !params.frame.parentId) {
      this.#world = undefined;
      this.#address = params.frame.url;
      this.#place();
    }
    return session !== undefined;
  }

  /** The question that is open in the tab that the person sees. */
  get #question() { return this.#tabs.get(this.#tab ?? "")?.ask; }

  /** Which page the person looks at. Only the name of the site leaves this process. */
  #place() {
    let host = "", safe = false;
    try { const url = new URL(this.#address); [host, safe] = [url.host, url.protocol === "https:"]; } catch { /* an empty tab */ }
    this.#tell({ k: "page", host, safe, pages: this.#tabs.size });
  }

  #soon() { this.#looking ??= setTimeout(() => { this.#looking = undefined; void this.#look().catch(() => {}); }, 120); }

  async #look(): Promise<void> {
    if (!this.#session || this.#question) return;
    if (this.#viewer?.writableNeedDrain) return this.#soon();
    // Not beside a tap: while Chrome takes it, it puts the finger at half of the distance.
    await this.#then(async () => {
      if (this.#session && !this.#question) await this.#input("Page.captureScreenshot", { format: "jpeg", quality: 70, optimizeForSpeed: true }, 2_000, ({ data }) => this.#tell({ k: "frame", data }));
    });
    this.#tell({ k: "fields", fields: (await this.#ask<Field[]>({ op: "fields" }).catch(() => undefined)) ?? [] });
  }

  async #ask<T>(query: Query): Promise<T | undefined> {
    this.#world ??= (await this.#send("Page.createIsolatedWorld", { frameId: this.#tab, worldName: "sanite-live" })).executionContextId as number;
    const { result, exceptionDetails } = await this.#send("Runtime.evaluate", { expression: `(${glass.toString()})(${JSON.stringify(query)})`, contextId: this.#world, returnByValue: true }).catch((error: unknown) => { this.#world = undefined; throw error; });
    return exceptionDetails ? undefined : result.value;
  }

  /** Lets go of the page, which is then as wide as its window again. */
  async #leave() {
    const sessionId = this.#session;
    this.#session = this.#world = undefined;
    if (sessionId) await this.#chrome.send("Target.detachFromTarget", { sessionId }).catch(() => {});
  }

  async #watch(tab: string | undefined) {
    if (tab !== this.#tab) { await this.#leave(); this.#tell({ k: "asked" }); } // What the other tab asks is told again there.
    this.#tab = tab;
    if (!tab || !this.#viewer || !this.#open || this.#resting || this.#session) return;
    await this.#chrome.send("Target.activateTarget", { targetId: tab }).catch(() => {});
    this.#address = this.#tabs.get(tab)?.url ?? "";
    this.#last = "";
    this.#place();
    if (this.#question) return this.#tell(this.#question); // Until that is answered the page says nothing to anybody. Then this comes again.
    this.#session = (await this.#chrome.send("Target.attachToTarget", { targetId: tab, flatten: true })).sessionId as string;
    await this.#send("Page.enable");
    await this.#send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await this.#send("Page.setInterceptFileChooserDialog", { enabled: true }); // That window would open where nobody sees it.
    await this.#shape();
  }

  /** The page gets the width of the phone, as a narrow window has it. It still says that it is the Chrome that it is. */
  async #shape() {
    const { w, h } = this.#size;
    await this.#send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: false });
    await this.#send("Page.startScreencast", { format: "jpeg", quality: 70, maxWidth: 2 * w, maxHeight: 2 * h });
  }

  /** The one who looks from now on. "first": what they already did. */
  connect(socket: Socket, first: string) {
    if (!this.#open) return void socket.destroy();
    this.#viewer?.destroy();
    this.#viewer = socket;
    let input = "";
    const take = (chunk: string) => {
      input += chunk;
      const lines = input.split("\n");
      input = lines.pop()!;
      if (input.length > 20_000) return socket.destroy();
      for (const line of lines) { const done = doneOf(line); if (done) { this.onUse(); this.#do(done); } }
    };
    socket.on("data", take).once("close", () => { if (this.#viewer === socket) { this.#viewer = undefined; void this.#then(() => this.#leave()); } });
    this.#place();
    if (this.#resting && !this.#login) this.#tell({ k: "rest" });
    void this.#then(async () => {
      await this.#leave();
      await this.#watch(this.#tab ?? [...this.#tabs.keys()].at(-1));
    });
    take(first);
  }

  #do(done: Done) {
    if (done.k === "answer") { // Everything else waits for this.
      const tab = this.#tabs.get(this.#tab ?? "");
      if (!tab?.ask || this.#resting) return;
      delete tab.ask;
      return void this.#chrome.send("Page.handleJavaScriptDialog", { accept: done.yes, promptText: done.text }, tab.ear).catch(() => {});
    }
    // Later, when they are in, the tool goes to other pages, and what was meant for one could do something else on the next.
    if (this.#resting && this.#login && done.k !== "size") return void this.#held.push(done);
    void this.#then(async () => {
      if (done.k === "size") { if (done.w === this.#size.w && done.h === this.#size.h) return; this.#size = { w: done.w, h: done.h }; if (this.#session) { await this.#shape(); await this.#ask({ op: "focus" }); } return; }
      if (done.k === "tab" || done.k === "shut") {
        const all = [...this.#tabs.keys()], next = all[(all.indexOf(this.#tab!) + 1) % all.length], old = this.#tab;
        if (all.length < 2) return;
        await this.#watch(next);
        if (done.k === "shut") await this.#chrome.send("Target.closeTarget", { targetId: old });
        return;
      }
      if (!this.#session) return;
      if (done.k === "tap") {
        const list = await this.#ask<{ options: { text: string; off: boolean }[]; chosen: number } | false>({ op: "tap", x: done.x, y: done.y });
        if (list) return this.#tell({ k: "choose", ...list });
        const at = { x: done.x, y: done.y, button: "left", clickCount: 1 };
        await this.#input("Input.dispatchMouseEvent", { ...at, type: "mouseMoved", button: "none" });
        await this.#input("Input.dispatchMouseEvent", { ...at, type: "mousePressed" });
        await this.#input("Input.dispatchMouseEvent", { ...at, type: "mouseReleased" });
      } else if (done.k === "wheel") await this.#input("Input.dispatchMouseEvent", { type: "mouseWheel", x: done.x, y: done.y, deltaX: done.dx, deltaY: done.dy });
      else if (done.k === "pick") await this.#ask({ op: "pick", index: done.index });
      else if (done.k === "key") await this.#press(done.key, done.shift);
      else if (done.k === "type") {
        for (let i = 0; i < done.back; i++) await this.#press("Backspace", false);
        // Key by key, because some pages listen to the keys. Something pasted comes in one piece.
        if (done.text.length > 60) await this.#send("Input.insertText", { text: done.text });
        else for (const c of done.text) await this.#stroke(c === "\n" ? { key: "Enter", text: "\r", windowsVirtualKeyCode: 13 } : { key: c, text: c, windowsVirtualKeyCode: /^[a-z0-9 ]$/i.test(c) ? c.toUpperCase().charCodeAt(0) : 0 });
      } else if (done.k === "reload") await this.#send("Page.reload");
      else if (done.k === "back") {
        const { currentIndex, entries } = await this.#send("Page.getNavigationHistory");
        if (currentIndex > 0) await this.#send("Page.navigateToHistoryEntry", { entryId: entries[currentIndex - 1].id });
      }
    });
  }

  #press(key: keyof typeof KEYS, shift: boolean) { const [windowsVirtualKeyCode, text] = KEYS[key]; return this.#stroke({ key, code: key, windowsVirtualKeyCode, modifiers: shift ? 8 : 0, ...(text ? { text } : {}) }); }
  async #stroke(key: { key: string; text?: string; [more: string]: unknown }) {
    await this.#input("Input.dispatchKeyEvent", { ...key, type: key.text ? "keyDown" : "rawKeyDown" });
    await this.#input("Input.dispatchKeyEvent", { ...key, text: undefined, type: "keyUp" });
  }

  /** From now on the person may look, at this tab. */
  async show(tab: string | undefined) {
    this.#open = this.#called = true;
    if (tab) await this.#then(() => this.#watch(tab));
  }

  /**
   * The tool reads: the page is as wide as it knows it, and nobody touches it meanwhile. "tab": where it goes in. If that page asks something, the person answers it
   * first, and not the tool. Undefined: the tool is in already, so it knows what the page asks.
   */
  async rest(tab?: string) {
    const asks = () => { if (tab && this.#tabs.get(tab)?.ask) throw new SaniteError("blocked"); };
    asks();
    if (this.#resting) return;
    this.#resting = true;
    this.#called = false;
    if (!this.#login) this.#tell({ k: "rest" }); // While they log in it is short, and what they type waits: a word would only close the keyboard of their phone.
    await this.#then(async () => {
      if (!this.#session) return;
      await this.#leave();
      await new Promise((r) => { setTimeout(r, 300); }); // The page takes its other form.
    });
    asks(); // Their last tap can have brought it.
  }
  /** If it read what it wanted, the person need not look any more, unless it called them. */
  async wake(read: boolean) {
    if (!this.#resting) return;
    if (read && !this.#called) return this.end();
    this.#resting = false;
    const back = this.#then(() => this.#watch(this.#tab));
    for (const done of this.#held.splice(0)) this.#do(done);
    await back;
  }

  /** The person is in, or is no longer needed. */
  async end() {
    this.#open = this.#resting = false;
    this.#tell({ k: "end", why: this.#login ? "in" : "over" });
    this.#login = false;
    this.#held = [];
    this.#viewer?.end();
    this.#viewer = undefined;
    await this.#then(() => this.#leave());
  }
}
