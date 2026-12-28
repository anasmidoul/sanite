import { createHash } from "node:crypto";
import { readFileSync, rmSync, statSync } from "node:fs";
import { type Chrome, ProtocolError } from "./chrome.ts";
import type { Options } from "./config.ts";
import { type ErrorCode, SaniteError } from "./errors.ts";
import { sessionDir } from "./files.ts";
import type { Lms, Person, Reader } from "./lms.ts";
import { type Control, type Look, page, type PageQuery, type PageWords, type Pressed } from "./page.ts";
import { plainWords, type Region, risk, riskyChoice, type Section } from "./regions.ts";
import { Window } from "./window.ts";

/** What the session process needs from whoever drives the window. */
export type Driver = Pick<Lms, "signedIn" | "findTab" | "person" | "unsent" | "sending" | "hideWindow" | "showWindow" | "showAnyway" | "release" | "cancel" | "cancelled" | "logOut">;

/** A page as the patient would see it. "yes" and "never": the numbers of the buttons that need a yes, and of those that the tool does not press. */
export interface PageView {
  readAt: string; stamp: string; title: string; lines: string[]; /** Of each button, in the order of their numbers. */ names: string[]; yes: number[]; never: number[];
  /** The part that was asked for. "missing": its entry was not found, so this is only the page that was open. */ section: Section | null; missing: boolean;
  /** It was still loading when the tool stopped waiting. */ loading: boolean; more: boolean; pictures: number; elsewhere: string[];
  /** A question of the browser itself. The page waits for it. */ question: boolean;
  /** The press opened another site in a tab of its own. */ away: boolean;
  /** A button that can change something was pressed just before. */ changed: boolean;
  /** The document can be the one of an earlier press: that was still on its way, or this is the same one again. */ late: boolean;
  /** The PDF that opened, in base64. "other": a file that is no PDF, or could not be read. */ pdf: string | "other" | null;
}

export type PortalCommand = { do: "open"; section: Section } | { do: "page" } | { do: "press"; number: number; stamp: string; yes: boolean } | { do: "fill"; number: number; stamp: string; value: string; yes: boolean };

const LOG_OUT = /^(cerrar|pechar|tancar|finalizar|terminar)( la| mi| tu)? sess?ion?$|^(descon+ectar(se)?|descon+exi(on|o)|salir|sair|sortir|itxi saioa|saioa itxi|amaitu saioa|irten)$/;
const ACTS = /(anul|crear|cancel|elimin|borra|delete|remove|confirm|reserv|solicit)/i;
const LARGEST = 20 << 20;
/** The page itself said that nothing was pressed. */
const NOT_SENT: ErrorCode[] = ["view_changed", "never_pressed", "not_pressed"];
/** Its words must not look like a number of the tool. */
const said = (message: string) => message.split("\n").filter(Boolean).map((l) => l.replace(/\[(?=\s*\d+\s*:)/g, "("));
const sleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

type Place = "moving" | "in" | "inside" | "login" | "away";

/** Drives the window of one region's portal. It knows nothing about medicines or visits: it opens parts, reads what is on screen, and presses what the patient chose. */
export class Portal implements Driver {
  #chrome: Chrome;
  #options: Options;
  #region: Region;
  #window: Window;
  #downloads: string;
  /** The tab where the patient logged in, the one in use, and the ones that a press of the tool opened. */
  #home: string | undefined;
  #tab: string | undefined;
  #opened: string[] = [];
  #session: string | undefined;
  #world: number | undefined;
  /** What was pressed after a yes, and on which page, since the visits were last looked at. */
  #pressed = new Set<string>();
  /** The last press after a yes, if the page did not finish after it. */
  #running: { name: string; lines: string[]; names: string } | undefined;
  /** Whether a question of this page was answered since its part was opened. */
  #asked = false;
  /** Something that a press asked for was still on its way when the tool stopped waiting. */
  #late = false;
  /** The same when this command began, and the last document that was shown. */
  #lateBefore = false;
  #paper = "";
  /** The last press opened another site. */
  #away = false;
  /** When the tool came to a new tab: what that tab asked for before is not counted. */
  #fresh = 0;
  cancelled = false;

  constructor(chrome: Chrome, options: Options) {
    this.#chrome = chrome;
    this.#options = options;
    this.#region = options.region!;
    this.#window = new Window(chrome);
    this.#downloads = `${sessionDir(options.base)}/downloads`;
  }

  cancel(): void {
    this.cancelled = true;
    this.#chrome.abort();
  }

  /** "in": a page of the portal that is not a login page. The address itself goes no further. */
  #placeOf(address: string): Place {
    if (!address || address === "about:blank") return "moving";
    let url: URL;
    try { url = new URL(address.replace(/^blob:/, "")); } catch { return "away"; }
    const where = url.host + url.pathname + url.hash;
    if (!this.#region.hosts.includes(url.host) || (url.protocol !== "https:" && !this.#region.http)) return "away";
    if (new RegExp(this.#region.login, "i").test(where)) return "login";
    return this.#region.inside && new RegExp(this.#region.inside, "i").test(where) ? "inside" : "in";
  }

  async #tabs(): Promise<{ id: string; place: Place; opener: string | undefined }[]> {
    const { targetInfos } = await this.#chrome.send("Target.getTargets");
    return (targetInfos as { targetId: string; type: string; url: string; openerId?: string }[]).filter((t) => t.type === "page").map((t) => ({ id: t.targetId, place: this.#placeOf(t.url), opener: t.openerId }));
  }

  /** Asks only which tabs are open, and touches none. */
  async signedIn(): Promise<boolean> {
    const tabs = await this.#tabs();
    if (!tabs.length) throw new SaniteError("session_closed");
    // Of any other page only the patient can say that they are logged in.
    return tabs.some((t) => t.place === "inside");
  }

  /** First contact with a page: after the patient pressed Enter, or said that they are in, or once a page is there that only who is logged in sees. */
  async findTab(): Promise<void> {
    let tabs = await this.#tabs();
    for (let i = 0; i < 20 && tabs.some((t) => t.place === "moving"); i++) { await sleep(100); tabs = await this.#tabs(); }
    if (!tabs.length) throw new SaniteError("session_closed");
    const inside = tabs.filter((t) => t.place === "inside");
    const found = inside.length ? inside : tabs.filter((t) => t.place === "in");
    if (found.length > 1) throw new SaniteError("several_tabs");
    if (!found.length) throw new SaniteError("login_unfinished");
    this.#tab = this.#home = found[0]!.id;
  }

  /** Nobody can tell from every portal whose page it is, so the patient looks at it. This only makes sure that a page is there. */
  async person(): Promise<Person> {
    try {
      const look = await this.#stand();
      if (look.captcha) throw new SaniteError("blocked");
    } catch (error) {
      throw error instanceof SaniteError && error.code === "portal_login" ? new SaniteError("login_unfinished") : error;
    }
    return { name: "", representedBy: null };
  }

  unsent() { return Promise.resolve(false); }
  sending() { return Promise.resolve(false); }
  hideWindow(): Promise<void> { return this.#window.hide(this.#home); }
  showWindow(tab = this.#tab): Promise<void> { return this.#window.show(this.#home, tab); }
  showAnyway(): Promise<void> { return this.showWindow(); }

  /** Between commands the tool is not attached, unless the browser itself asks something: then the page stands still, and only who is attached can answer. */
  async release(): Promise<void> { if (!this.#chrome.dialog) await this.#detach(); }

  async #detach(): Promise<void> {
    const sessionId = this.#session;
    this.#session = this.#world = undefined;
    this.#late ||= this.#chrome.running.size > 0;
    this.#chrome.running.clear();
    if (sessionId) await this.#chrome.send("Target.detachFromTarget", { sessionId }).catch(() => {});
  }

  async #use(tab: string | undefined): Promise<void> {
    if (tab === this.#tab) return;
    await this.#detach();
    this.#tab = tab;
    this.#fresh = tab === this.#home ? 0 : Date.now();
  }

  async #attach(): Promise<void> {
    await this.#chrome.live?.rest(this.#session ? undefined : this.#tab);
    if (this.#session) return;
    this.#session = (await this.#chrome.send("Target.attachToTarget", { targetId: this.#tab, flatten: true })).sessionId as string;
    await this.#chrome.send("Emulation.setFocusEmulationEnabled", { enabled: true }, this.#session);
    await this.#chrome.send("Page.enable", {}, this.#session);
    await this.#chrome.send("Network.enable", { maxTotalBufferSize: 0, maxResourceBufferSize: 0 }, this.#session);
    await this.#chrome.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: this.#downloads, eventsEnabled: true });
  }

  async #place() {
    try {
      const { targetInfo } = await this.#chrome.send("Target.getTargetInfo", { targetId: this.#tab });
      return this.#placeOf(targetInfo.url);
    } catch (error) {
      if (error instanceof ProtocolError) return "closed" as const;
      throw error;
    }
  }

  /** Runs one query in the page. Undefined: the page was moving, or the browser itself asks something. Call only when the tab is where it belongs. */
  async #ask<T>(query: PageQuery): Promise<T | undefined> {
    try {
      await this.#attach();
      this.#world ??= (await this.#chrome.send("Page.createIsolatedWorld", { frameId: this.#tab, worldName: "sanite" }, this.#session)).executionContextId as number;
      const { hosts, login, loginForm, loginWords, neverAt, opensAt, opensOn, pressable, chosenAt, named } = this.#region;
      const words: PageWords = { hosts, login, loginForm, loginWords, barred: neverAt, opens: opensAt, opensOn, pressable, chosen: chosenAt, named };
      const expression = `(${page.toString()})(${JSON.stringify(query)},${JSON.stringify(words)})`;
      const asked = new Promise<undefined>((resolve) => { this.#chrome.onDialog = () => resolve(undefined); });
      const run = this.#chrome.send("Runtime.evaluate", { expression, contextId: this.#world, returnByValue: true, awaitPromise: true, userGesture: query.op === "press" }, this.#session);
      run.catch(() => {});
      const answer = await Promise.race([run, asked]);
      if (!answer) return undefined;
      const value = answer.result?.value;
      if (value?.translated) throw new SaniteError("blocked");
      if (!answer.exceptionDetails && value && !value.gone) return value as T;
    } catch (error) {
      if (!(error instanceof ProtocolError)) throw error;
    }
    this.#world = undefined;
    return undefined;
  }

  /** What the browser itself asks, as a small page of its own. A mere notice is confirmed, and its words are kept. */
  #question(): Look | undefined {
    const { dialog } = this.#chrome;
    if (!dialog) return undefined;
    const button = (number: number, name: string): Control => ({ number, name, hint: "", kind: "button", off: false, toggle: false, outside: false, barred: false, under: "", acts: false, opens: false });
    return {
      stamp: createHash("sha256").update(dialog.message).digest("hex").slice(0, 16), title: "", lines: ["The site asks:", ...said(dialog.message), "[1: OK]", "[2: Cancel]"],
      controls: [button(1, "OK"), button(2, "Cancel")], loading: false, login: false, captcha: false, pdf: false, elsewhere: [], pictures: 0, front: 2, more: false,
    };
  }

  async #answer(accept: boolean): Promise<void> {
    this.#chrome.dialog = undefined;
    await this.#chrome.send("Page.handleJavaScriptDialog", { accept }, this.#session).catch((error: unknown) => { if (!(error instanceof ProtocolError)) throw error; });
  }

  /** What the site said in a notice of the browser itself, since the last answer. */
  #notices: string[] = [];

  /**
   * Waits until the page has stood still for a while, with nothing running on the network and no sign of loading. Then it goes to the end of the page, for lists that load only what is in sight.
   * If a page never stands still, the answer says so: what is not there may still come.
   */
  async #settle(most = this.#options.loadMs, came = () => false): Promise<Look | undefined> {
    const end = Date.now() + most;
    let last: Look | undefined;
    let since = 0;
    let scrolled = 0;
    let lost: number | undefined;
    for (;;) {
      if (this.cancelled) throw new SaniteError("cancelled");
      if (came()) return last;
      const { dialog } = this.#chrome;
      if (dialog?.type === "alert" || dialog?.type === "beforeunload") {
        if (dialog.type === "alert") this.#notices.push(...said(dialog.message));
        await this.#answer(true);
        continue;
      }
      const question = this.#question();
      if (question) return question;
      const place = await this.#place();
      if (place === "closed") {
        if (this.#tab === this.#home) throw new SaniteError("session_closed");
        await this.#use(this.#home); // A page can close a tab that it opened.
        continue;
      }
      // A tab that a page of the portal opened can stay without an address, and is filled from there.
      const blank = place === "moving" && this.#tab !== this.#home;
      if (place === "in" || place === "inside" || blank) {
        lost = undefined;
        let look = await this.#ask<Look>({ op: "look" });
        if (blank && !look?.lines.length && !look?.pdf) look = undefined;
        if (look?.login) throw new SaniteError("portal_login");
        if (look) {
          if (look.stamp !== last?.stamp) since = Date.now();
          last = look;
          // One that has been running for long can be a line that the page keeps open, or an answer that is slow. The page is then shown as not finished.
          const running = [...this.#chrome.running.values()];
          const quiet = Math.min(Date.now() - since, Date.now() - this.#chrome.lastRequest);
          const enough = this.#fresh && !look.pdf ? this.#options.quietMs * 4 : this.#options.quietMs;
          if (!look.loading && running.every((at) => Date.now() - at > this.#options.slowMs) && quiet > enough) {
            this.#fresh = 0;
            if (running.length) return { ...look, loading: true };
            if (look.pdf || look.captcha || scrolled === look.lines.length || !(await this.#ask({ op: "scroll" }))) return look;
            scrolled = look.lines.length;
            since = Date.now();
          }
        }
      } else if (place !== "moving") {
        await this.#detach();
        lost ??= Date.now();
        // A portal can pass through its login host for a moment.
        if (Date.now() - lost > this.#options.detourMs) throw new SaniteError("portal_login");
      }
      if (Date.now() > end) {
        if (last) return { ...last, loading: true };
        throw new SaniteError("temporary");
      }
      await sleep(200);
    }
  }

  /** The same, where nothing cuts the wait short. */
  async #stand(most?: number): Promise<Look> { return (await this.#settle(most))!; }

  #risk(control: Control) { return this.#chrome.dialog ? (control.number === 1 ? "yes" : "free") : risk(control, this.#region); }

  async #view(section: Section | null = null, { missing = false, changed = false, pdf = null as PageView["pdf"], pressed = false } = {}): Promise<PageView> {
    const look = await this.#stand();
    if (look.captcha) throw new SaniteError("blocked");
    // Only another page shows that the last press is over: what this one still sends cannot be seen by a later command.
    if (!pressed && !look.loading && !this.#still(look)) this.#running = undefined;
    // Such a tab shows the answer to a form, which cannot be asked for again.
    const answered = look.stamp === "pdf" && this.#chrome.posted.has(this.#tab!);
    const file = pdf ?? (answered ? "other" : look.pdf ? ((await this.#ask<{ file: string | null }>({ op: "file" }))?.file ?? "other") : null);
    let late = false;
    if (file && file !== "other") {
      const paper = createHash("sha256").update(file).digest("hex");
      late = this.#lateBefore || (pressed && paper === this.#paper);
      this.#paper = paper;
      this.#late = false;
    }
    const away = this.#away;
    this.#away = false;
    const notices = this.#notices.splice(0);
    const of = (level: string) => look.controls.filter((c) => this.#risk(c) === level).map((c) => c.number);
    return {
      readAt: new Date().toISOString(), stamp: look.stamp, title: look.title, lines: [...(notices.length ? ["== The site said ==", ...notices, "== The page =="] : []), ...look.lines],
      names: look.controls.map((c) => c.name + c.hint), yes: of("yes"), never: of("never"), section, missing, loading: look.loading, more: look.more, pictures: look.pictures, elsewhere: look.elsewhere, question: Boolean(this.#chrome.dialog), away, changed, pdf: file, late,
    };
  }

  async run(command: PortalCommand, reader: Reader): Promise<PageView> {
    this.#lateBefore = this.#late;
    this.#away = false;
    if (command.do === "open") return this.#open(command.section);
    if (command.do === "page") return this.#view();
    const { number, stamp } = command;
    const look = await this.#stand();
    if (look.stamp !== stamp) throw new SaniteError("view_changed");
    const control = look.controls[number - 1];
    if (!control) throw new SaniteError("not_pressed");
    const level = this.#risk(control);
    if (level === "never") throw new SaniteError("never_pressed");
    if (command.do === "fill") {
      if (!["field", "choice"].includes(control.kind)) throw new SaniteError("not_pressed");
      const sure = level === "yes" || (control.kind === "choice" && riskyChoice(command.value));
      if (sure && !command.yes) throw new SaniteError("needs_yes");
      const once = `${stamp} ${number} ${command.value}`;
      if (sure && reader === "ai" && this.#pressed.has(once)) throw new SaniteError("pressed_before");
      const before = this.#pressed.has(once);
      if (sure) this.#pressed.add(once);
      return this.#sent(sure, async () => {
        this.#pressedOr(await this.#ask<Pressed>({ op: "fill", stamp, number, value: command.value }));
        return this.#view(null, { changed: sure });
      }).catch((error: unknown) => {
        if (!before && error instanceof SaniteError && NOT_SENT.includes(error.code)) this.#pressed.delete(once);
        throw error;
      });
    }
    if (level === "yes" && !command.yes) throw new SaniteError("needs_yes");
    // On some pages a question that was closed still answers together with the next one, for another visit.
    const behind = look.front === null || number > look.front;
    if (level === "yes" && this.#region.oneQuestion && behind && (this.#asked || look.front !== null)) throw new SaniteError("view_changed");
    const once = `${stamp} ${number}`;
    if (level === "yes" && reader === "ai" && (this.#running?.name === control.name && this.#still(look) || this.#pressed.has(once))) throw new SaniteError("pressed_before");
    // Noted before it is sent: a page can hang and still have sent it.
    const [asked, before] = [this.#asked, this.#pressed.has(once)];
    this.#asked ||= !behind;
    if (level === "yes") this.#pressed.add(once);
    return this.#sent(level === "yes", async () => {
      if (level === "yes") this.#running = { name: control.name, lines: look.lines, names: look.controls.map((c) => c.name).join() };
      const pdf = await this.#press(stamp, number);
      const view = await this.#view(null, { changed: level === "yes", pdf, pressed: true });
      if (!view.loading) this.#running = undefined;
      return view;
    }).catch((error: unknown) => {
      if (error instanceof SaniteError && NOT_SENT.includes(error.code)) { this.#asked = asked; if (!before) this.#pressed.delete(once); this.#running = undefined; }
      throw error;
    });
  }

  /** The page of the last press, which only added a word such as "Sending" or counts down. A next step with other buttons is another page, unless what was pressed can book or cancel. */
  #still(look: Look): boolean {
    if (!this.#running) return false;
    const { name, lines, names } = this.#running;
    const now = new Set(look.lines.map((l) => l.replace(/\d+/g, "#")));
    return lines.filter((l) => now.has(l.replace(/\d+/g, "#"))).length >= lines.length * 0.8 && (riskyChoice(name) || names === look.controls.map((c) => c.name).join());
  }

  /** Whatever goes wrong after such a press, the answer must say that it was pressed. */
  async #sent(sure: boolean, press: () => Promise<PageView>): Promise<PageView> {
    try { return await press(); } catch (error) {
      throw sure && !(error instanceof SaniteError && NOT_SENT.includes(error.code)) ? new SaniteError("pressed_unknown") : error;
    }
  }

  /** No answer means that the page moved on at once, which a press can do. */
  #pressedOr(result: Pressed | undefined): void {
    if (!result || result.pressed) return;
    throw new SaniteError(result.why === "changed" ? "view_changed" : result.why === "refused" ? "never_pressed" : "not_pressed");
  }

  /** Presses once. What it opens, a tab or a file, is followed. */
  async #press(stamp: string, number: number): Promise<PageView["pdf"]> {
    const files = new Set(this.#chrome.files.keys());
    const came = () => [...this.#chrome.files.keys()].some((id) => !files.has(id));
    const tabs = new Set((await this.#tabs()).map((t) => t.id));
    if (this.#chrome.dialog) await this.#answer(number === 1);
    else this.#pressedOr(await this.#ask<Pressed>({ op: "press", stamp, number }));
    this.#chrome.lastRequest = Date.now();
    // A file or a tab can take a moment to appear.
    for (const end = Date.now() + this.#options.quietMs; Date.now() < end && !this.#chrome.dialog; await sleep(100)) if (came()) break;
    if (this.#chrome.dialog) return null;
    const settled = () => (came() ? Promise.resolve() : this.#settle(undefined, came).catch((error: unknown) => { if (!(error instanceof SaniteError) || error.code !== "portal_login") throw error; }));
    await settled();
    if (this.#chrome.dialog) return null;
    const added = (await this.#tabs()).filter((t) => !tabs.has(t.id));
    this.#opened.push(...added.map((t) => t.id));
    const file = await this.#file(files);
    if (file || !added.length) return file;
    const from = this.#tab;
    await this.#use(added.at(-1)!.id);
    await settled();
    // Another site in a tab of its own is for the patient. The portal is still there.
    if (!came() && (await this.#place()) === "away") { this.#away = true; await this.#use(from); }
    return this.#file(files);
  }

  /** A file that the page saved. It is in the session's private folder, and is deleted from there as soon as it is read. */
  async #file(before: Set<string>): Promise<PageView["pdf"]> {
    const id = [...this.#chrome.files.keys()].find((i) => !before.has(i));
    if (id === undefined) return null;
    for (const end = Date.now() + this.#options.loadMs; this.#chrome.files.get(id) === undefined; await sleep(200)) {
      if (this.cancelled) throw new SaniteError("cancelled");
      if (Date.now() > end) return "other";
    }
    const path = this.#chrome.files.get(id);
    if (!path) return "other";
    if (statSync(path).size > LARGEST) return "other";
    const bytes = readFileSync(path);
    if (bytes.subarray(0, 1024).indexOf("%PDF") === -1) return "other"; // It stays there for the patient until the session ends.
    rmSync(path);
    return bytes.toString("base64");
  }

  async #navigate(url: string): Promise<void> {
    await this.#attach();
    try {
      const { errorText } = await this.#chrome.send("Page.navigate", { url }, this.#session);
      // The other error is a file that opens nothing.
      if (errorText && errorText !== "net::ERR_ABORTED") throw new SaniteError("temporary");
    } catch (error) {
      throw error instanceof ProtocolError ? new SaniteError("temporary") : error;
    }
    this.#world = undefined;
    this.#chrome.lastRequest = Date.now();
  }

  /** Goes to one part of the portal, by its address or by its entries in the menu. */
  async #open(section: Section): Promise<PageView> {
    const way = this.#region.sections[section];
    if (!way) throw new SaniteError("no_section");
    if (this.#chrome.dialog) await this.#answer(false);
    await this.#use(this.#home);
    for (const targetId of this.#opened.splice(0)) await this.#chrome.send("Target.closeTarget", { targetId }).catch(() => {});
    if (section === "appointments") this.#pressed.clear();
    this.#asked = false;
    this.#running = undefined;
    if (!way.url) await this.#leavePaper();
    if (way.url) {
      const place = await this.#place();
      if (place === "closed") throw new SaniteError("session_closed");
      if (place === "login" || place === "away") throw new SaniteError("portal_login");
      await this.#navigate(way.url);
    }
    let pdf: PageView["pdf"] = null;
    let before: string[] | undefined;
    for (const names of way.path ?? []) {
      let found = await this.#wayTo((look) => this.#entry(look, names));
      // The entry before this one can close a part of the menu that was still open.
      const again = !found && before ? await this.#wayTo((look) => this.#entry(look, before!)) : undefined;
      if (again) {
        await this.#press(again.stamp, again.number);
        found = await this.#wayTo((look) => this.#entry(look, names));
      }
      before = names;
      if (!found) return this.#view(section, { missing: true });
      pdf = await this.#press(found.stamp, found.number);
    }
    if (way.unfold) {
      await this.#settle();
      await this.#ask({ op: "unfold", what: way.unfold });
    }
    const view = await this.#view(section, { pdf });
    // Some portals leave the list of another part on the page if this one does not load.
    return { ...view, missing: Boolean(way.title && !view.pdf && !view.lines.flatMap((l) => l.split(" | ")).some((l) => way.title!.some((t) => plainWords(t) === plainWords(l)))) };
  }

  /** A document that opened in the tab of the portal itself is not the answer to the next question. */
  async #leavePaper(): Promise<void> {
    if (!["in", "inside"].includes(await this.#place())) return;
    const look = await this.#ask<Look>({ op: "look" });
    if (!look?.pdf || look.lines.length) return;
    const { currentIndex, entries } = await this.#chrome.send("Page.getNavigationHistory", {}, this.#session);
    // Some pages act as soon as they are opened, and going back can open them again.
    if (currentIndex < 1 || ACTS.test(entries[currentIndex - 1].url)) return;
    await this.#chrome.send("Page.navigateToHistoryEntry", { entryId: entries[currentIndex - 1].id }, this.#session);
    this.#world = undefined;
    for (const end = Date.now() + this.#options.loadMs; Date.now() < end && (await this.#ask<Look>({ op: "look" }))?.pdf; await sleep(200)) this.#world = undefined;
  }

  /** Looks for something on the page and, if it is not in sight, behind each entry of the menu that could hold it. */
  async #wayTo(find: (look: Look) => Control | undefined, most?: number): Promise<{ stamp: string; number: number } | undefined> {
    for (const menu of [undefined, ...(this.#region.menu ?? [])]) {
      if (menu !== undefined) {
        const look = await this.#stand(most);
        const opener = this.#entry(look, [menu]);
        if (!opener) continue;
        await this.#press(look.stamp, opener.number);
      }
      const look = await this.#stand(most);
      const found = find(look);
      if (found) return { stamp: look.stamp, number: found.number };
    }
    return undefined;
  }

  /** A control with exactly one of these names, or whose name begins with it. "A > B": the one named B that has A beside it. */
  #entry(look: Look, names: string[], leaving = false): Control | undefined {
    const wanted = names.map((n) => n.split(" > ").map(plainWords) as [string, string?]);
    const usable = look.controls.filter((c) => !c.off && !["field", "file"].includes(c.kind) && !c.barred && !c.outside && (leaving || this.#risk(c) !== "never"));
    const is = (c: Control, [a, b]: [string, string?], fits: (name: string, w: string) => boolean) => (b === undefined ? fits(plainWords(c.name), a) : fits(plainWords(c.name), b) && plainWords(c.under).includes(a));
    // The first of the names comes first, wherever on the page it stands.
    for (const w of wanted) { const c = usable.find((c) => is(c, w, (name, w) => name === w)); if (c) return c; }
    return usable.find((c) => wanted.some((wants) => is(c, wants, (name, w) => name.startsWith(`${w} `) && (this.#risk(c) === "free" || /^[\d ]+$/.test(name.slice(w.length))))));
  }

  /** Presses the portal's own button for it. True: a page for who is not logged in came after it. */
  async logOut(): Promise<boolean> {
    if (this.#chrome.dialog) await this.#answer(false);
    await this.#use(this.#home);
    // A page that never finishes must not take all the time that the logout has.
    const soon = this.#options.loadMs / 4;
    const [words, back] = this.#region.release ?? [];
    if (words && back) {
      let look = await this.#stand(soon);
      // First the question itself, then the form under it.
      for (let i = 0, held = look.lines.some((l) => l.includes(words)); held && i < 3; i++, look = await this.#stand(soon)) {
        const button = this.#entry(look, [back]);
        if (!button) break;
        await this.#ask({ op: "press", stamp: look.stamp, number: button.number });
      }
    }
    if (this.#region.logOutAt && ["in", "inside"].includes(await this.#place())) await this.#navigate(this.#region.logOutAt);
    for (const name of this.#region.logOut ?? [""]) {
      const button = await this.#wayTo((look) => (name ? this.#entry(look, [name], true) : look.controls.find((c) => !c.off && LOG_OUT.test(plainWords(c.name)))), soon);
      if (!button) return false;
      await this.#ask({ op: "press", ...button });
    }
    for (const end = Date.now() + 8_000; Date.now() < end; await sleep(200)) {
      if (this.#chrome.dialog) await this.#answer(true);
      const place = await this.#place();
      if (place === "login" || place === "away") return true;
      if (place === "in" && (await this.#ask<Look>({ op: "look" }))?.login) return true;
    }
    return false;
  }
}
