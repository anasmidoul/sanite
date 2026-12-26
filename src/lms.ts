import { createHash, randomUUID } from "node:crypto";
import { agent, type BookingState, type Card, catchFile, type DetailState, type ListState, type Query, type Row, type Shape, type Stillness } from "./agent.ts";
import { type Chrome, ProtocolError } from "./chrome.ts";
import type { Options } from "./config.ts";
import { codeOf, NO_LOOK, SaludError } from "./errors.ts";
import { older, type OlderQuery, type OlderState, type OlderWords } from "./older.ts";
import { CARE_LABELS, INSPECT_LABELS, INSPECT_ROLES, INSPECT_TAGS, type Inspection, type ItemScreen, LABELS, type LinkedPage, OLDER_WORDS, PLAIN_LABELS, type Screen } from "./labels.ts";

/** Whose record is open. "representedBy" is the account holder when it is somebody else's record, as LMS marks it. */
export interface Person { name: string; representedBy: string | null }

export interface Medication {
  name: string; asNeeded: boolean; activeIngredient: string | null; doseAndFrequency: string | null;
  mealDoses: { meal: string; dose: string }[]; route: string | null; duration: string | null; validity: string | null; comments: string | null;
  prescriber: { name: string | null; specialty: string | null; centre: string | null };
  lastDispensing: { product: string | null; date: string | null; place: string | null };
  availability: string | null; /** LMS shows a block that the tool does not know. */ moreInWindow: boolean; notices: string[]; notFound: string[];
}

export interface Appointment {
  date: string | null; time: string | null; type: string | null; modality: string | null; centre: string | null;
  place: { label: string; value: string } | null; service: string | null; professional: string | null; notes: string | null;
  /** LMS shows something else on this visit, such as an attached document. */ moreInWindow: boolean;
  notices: string[]; notFound: string[];
}

/** A finished prescription, as its list shows it. */
export interface Finished { name: string | null; endDate: string | null; notFound: string[] }

export interface PastVisit {
  date: string | null; time: string | null; type: string | null; modality: string | null;
  /** Service and place, either of which can be missing. For a video visit, the professional instead of the service. LMS puts no label on them here. */
  lines: string[]; notFound: string[];
}

export interface Notification {
  date: string; title: string | null; body: string | null; unread: boolean;
  /** Only when LMS shows it. A link that stays inside LMS is not visible in the list. */
  linkText: string | null; notFound: string[];
}

export interface Report {
  number: number; date: string | null; title: string | null;
  /** LMS joins the two in one line, "centre - service", and nothing tells where one ends if a name has a dash too. */
  centreAndService: string | null;
  pdf: boolean; image: boolean; notFound: string[];
}

/** As its list shows it. "date": of an inactive one LMS writes "inactive since", but its page code puts the first day there. */
export interface Diagnosis { name: string | null; active: boolean; date: string | null; notFound: string[] }

/** A place on a waiting list for an operation. */
export interface Waiting {
  name: string | null; status: string | null; /** Only a guide, never an appointment. */ guideDate: string | null;
  /** The kind of list and the centre, either of which can be missing. LMS puts no label on them. */ about: string[];
  includedOn: string | null; intervention: string | null; longestWait: string | null; averageWait: string | null; sentFrom: string | null; notFound: string[];
}

/** Who asked. */
export type Reader = "person" | "ai";

/** What LMS's public code opens for a reason. Null: a reason the tool does not know. */
type ReasonKind = keyof typeof LABELS.booking.kinds | null;
export interface Reason { number: number; section: string; title: string; kind: ReasonKind }

/** A free appointment as LMS proposes it. "dateText" is the date in LMS's words, which are always Catalan here. */
interface Proposal {
  date: string; time: string; dateText: string; modality: string | null; professional: string | null; service: string | null; centre: string | null;
  place: string | null; notFound: string[];
}

/** "none": LMS says there are no hours. "closed": it does not let the day be chosen. It can show both also when its own request fails. Both are told as full all the same: the nearest free days stand beside it. "outside": the tool did not look. */
interface FreeDay { date: string; shown: "hours" | "none" | "closed" | "outside"; hours: string[] }

export type Outcome =
  | "reasons" | "slots" | "none_online" | "professional_unavailable" | "callback_or_request_only" | "document_request" | "too_many_pending"
  | "asks_questions_first" | "other_list" | "unknown_reason"
  /** Only on the older booking site, which takes one visit of each kind. */
  | "has_visit"
  /** The slot asked for is on screen, and only LMS's last button is left to press. */
  | "ready";

export interface Booking {
  readAt: string; person: Person; outcome: Outcome; reasons: Reason[]; reason: Reason | null; proposal: Proposal | null; day: FreeDay | null; lmsNotices: string[];
  /** Whether the tool left LMS's booking pages again. If not, the window still shows them. */
  left: boolean;
  /** With the reasons only: names this list, in this session. */
  list?: string;
  /** Only on the older booking site. "days": those of the month shown that can be chosen. "write": the patient must first write there why they want the visit. "others": what else its first page offers, in its own words. "link": whether the tool found the way to its list of visits, without which it books nothing. "seen": then, what to report. */
  older?: { days: string[]; write: boolean; others?: string[]; link?: boolean; seen?: string | undefined };
}

/** An answer of LMS that ends the search for a slot. It is not a failure. */
class Ended extends Error {
  readonly outcome: Outcome;
  readonly notices: string[];
  constructor(outcome: Outcome, notices: string[]) { super(outcome); this.outcome = outcome; this.notices = notices; }
}

export interface OpenedReport { readAt: string; person: Person; report: Report; /** The PDF in base64, or null if it was opened in the window. */ pdf: string | null }

export interface ReadResult {
  screen: Screen; readAt: string; person: Person; items: (Medication | Finished | Appointment | PastVisit | Report | Notification | Diagnosis | Waiting)[]; allPagesRead: boolean; lmsNotices: string[];
  /** Reports only: the dates LMS says it searched. */
  period?: { from: string; to: string } | null;
  /** Reports only: names this list, in this session. */
  list?: string;
}

/** "site": the visits on the older booking site's own list, if the booking in question was there. Empty: the tool found none, but does not know how that site says "none". */
export interface Agenda { person: Person; visits: string[][]; whole: boolean; site: string[][] | "unread" | null }

/** An upcoming visit, in the site's own lines. "cancel": the site has a button to cancel exactly that one. */
export interface Visit { number: number; lines: string[]; cancel: boolean }
/** "list": names this list, in this session. */
export interface Visits { readAt: string; person: Person; visits: Visit[]; list: string }
/** "gone": the site lists that visit no more, and still all the others. "listed": it still does. "asks": the site asks or says something that the tool does not answer. */
export type Cancelled = "gone" | "listed" | "asks";

/** Called before a slot is on screen, where the person could send it. "older": on the older booking site. What it returns takes that back, if nobody can have sent it. */
type Choosing = (older?: boolean) => () => void;

export interface Outline { menu: Shape | null; list: Shape; detail: Shape | null }

type Place = "moving" | "lms" | "site" | "site closed" | "chooser" | "login" | "signed out" | "logged out" | "queue" | "other" | "closed";

export const LOGIN_PATHS = /^\/v2(\/(ajuda\/entrar|logout|password-help|autoregistre|registra-t|acces-homologada|login)(\/.*)?)?\/?$/;
const REFUSED_PATHS = /^\/v2\/(unauthorized|invalid)(\/|$)/;
/** Pages of the older booking site for who is not logged in there, and the one for its errors. */
const SITE_OUT = "/(Access/Log(in|off)|ErrorHandler)\\b";

/** Reduces an address to a word at once, so the address itself (which can hold a login code) goes no further. */
export function placeOf(address: string, options: Pick<Options, "origin" | "loginHosts" | "queueHosts" | "bookingSite">): Place {
  if (!address) return "moving"; // Chrome has no address for a moment while a tab changes page.
  let url: URL;
  try { url = new URL(address); } catch { return "other"; }
  if (options.queueHosts.some((h) => url.host === h || url.host.endsWith(`.${h}`))) return "queue";
  if (options.loginHosts.includes(url.host)) return "login";
  if (`${url.origin}${url.pathname}/`.toLowerCase().startsWith(options.bookingSite.toLowerCase())) return new RegExp(SITE_OUT, "i").test(url.pathname) ? "site closed" : "site";
  if (url.origin !== options.origin) return "other";
  if (/^\/v2\/logout\/?$/.test(url.pathname)) return "logged out";
  if (LOGIN_PATHS.test(url.pathname) || url.pathname === "/") return "signed out";
  if (/^\/v2\/triar-perfil\/?$/.test(url.pathname)) return "chooser";
  return url.pathname.startsWith("/v2/") && !REFUSED_PATHS.test(url.pathname) ? "lms" : "other";
}

const sleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });
/** The title and every line of a proposed slot, to know it again. "send" in agent.ts compares the same. */
const shownOf = (s: BookingState) => JSON.stringify([s.title, s.rows]);
const same = (a: string, b: string) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();

/** Drives the one tab the user logged in with and, on accounts with the older booking site, the tab that LMS opens for it. */
export class Lms {
  #chrome: Chrome;
  #options: Options;
  #wentToLogin = false;
  /** The tab in use, LMS's own tab, and the one of the older booking site while there is one. */
  #tab: string | undefined;
  #home: string | undefined;
  #site: string | undefined;
  /** The booking of this account is on that site. */
  #older = false;
  #session: string | undefined;
  #world: number | undefined;
  /** The page last opened by this tool, and when its title was first seen. */
  #document = "";
  #opened: number | undefined;
  /** The reports in the order shown, so that a number keeps meaning the same report: the last list of the person, and every list of an AI by its name. */
  #shown = new Map<string, { cards: Card[]; total: number | null; from: string | undefined }>();
  #salt = randomUUID();
  #name(list: string) { return createHash("sha256").update(this.#salt + list).digest("hex").slice(0, 16); }
  /** The same for the reasons for a visit. */
  #reasons = new Map<string, string>();
  /** And for the visits that can be cancelled. */
  #visits = new Map<string, string>();
  /** The slot that "booking" left on screen, as the page shows it. Only that can be sent, and only once. */
  #ready: string | undefined;
  /** Where the window was before the tool moved it out of the way. Undefined: it is where the person has it. */
  #shownAt: { left: number; top: number } | undefined;
  #moving = Promise.resolve();
  cancelled = false;

  constructor(chrome: Chrome, options: Options) {
    this.#chrome = chrome;
    this.#options = options;
  }

  /** Stops the running command. */
  cancel(): void {
    this.cancelled = true;
    this.#chrome.abort();
  }

  /** Whether the person has been at a login page, and come back to LMS's own pages. Some of those are public. Asks only which tabs are open, and touches none. */
  async signedIn(): Promise<boolean> {
    const tabs = await this.#tabs();
    if (!tabs.length) throw new SaludError("session_closed");
    this.#wentToLogin ||= tabs.some((t) => t.place === "login" || t.place === "other");
    return this.#wentToLogin && tabs.some((t) => t.place === "lms");
  }

  /** First contact with a page, only after the user pressed Enter or, for an AI, once LMS's own pages are there. */
  async findTab(): Promise<void> {
    let tabs = await this.#tabs();
    for (let i = 0; i < 20 && tabs.some((t) => t.place === "moving"); i++) { await sleep(100); tabs = await this.#tabs(); }
    if (!tabs.length) throw new SaludError("session_closed");
    if (tabs.length > 1) throw new SaludError("several_tabs");
    const { id, place } = tabs[0]!;
    if (place !== "lms") {
      if (place === "queue" || place === "other") await this.showWindow(id);
      throw new SaludError(place === "queue" || place === "other" ? "blocked" : place === "chooser" ? "person_unclear" : "login_unfinished");
    }
    this.#tab = this.#home = id;
  }

  /** Every tab of that window. "opener": the tab whose page opened it. The person's own new tabs have none. */
  async #tabs(): Promise<{ id: string; place: Place; opener: string | undefined }[]> {
    const { targetInfos } = await this.#chrome.send("Target.getTargets");
    return (targetInfos as { targetId: string; type: string; url: string; openerId?: string }[]).filter((t) => t.type === "page").map((t) => ({ id: t.targetId, place: placeOf(t.url, this.#options), opener: t.openerId }));
  }

  /**
   * Hides Chrome. First the window goes to the corner of the screen, so that hardly anything flashes up when a page opens a tab: that brings Chrome back for a moment.
   * macOS does not let a window leave the screen altogether. Without all this the tool works too, so nothing here is an error.
   */
  hideWindow(): Promise<void> {
    return this.#move(async () => {
      const { windowId, bounds } = await this.#chrome.send("Browser.getWindowForTarget", { targetId: this.#home });
      const set = (to: object) => this.#chrome.send("Browser.setWindowBounds", { windowId, bounds: to });
      if (bounds.windowState !== "normal") {
        await set({ windowState: "normal" });
        await sleep(1_500); // Leaving the full screen takes a moment, and until then it cannot be moved.
      }
      this.#shownAt ??= { left: bounds.left, top: bounds.top };
      await set({ left: 9_000, top: 9_000 });
      await this.#chrome.hide();
    });
  }

  /** One move after the other, or the corner could be taken for the place where the person had it. If it fails, the window stays where it is. */
  #move(job: () => Promise<unknown>): Promise<void> { return (this.#moving = this.#moving.then(job).then(() => {}, () => {})); }

  /** For the person: where it was before, and in front of everything. */
  async showWindow(tab = this.#tab): Promise<void> {
    await this.#move(async () => {
      if (!this.#shownAt) return;
      const { windowId, bounds } = await this.#chrome.send("Browser.getWindowForTarget", { targetId: this.#home });
      const set = (to: object) => this.#chrome.send("Browser.setWindowBounds", { windowId, bounds: to });
      if (bounds.windowState !== "normal") await set({ windowState: "normal" }); // Minimised by the person: until then it cannot be moved.
      await set(this.#shownAt);
      this.#shownAt = undefined;
    });
    this.#chrome.stopHiding();
    if (tab) await this.#chrome.send("Target.activateTarget", { targetId: tab }).catch(() => {});
  }

  async #place(): Promise<Place> {
    try {
      const { targetInfo } = await this.#chrome.send("Target.getTargetInfo", { targetId: this.#tab });
      return placeOf(targetInfo.url, this.#options);
    } catch (error) {
      if (error instanceof ProtocolError) return "closed";
      throw error;
    }
  }

  /** For the person who asks for the window: the booking that waits there comes before La Meva Salut's own tab. */
  async showAnyway(): Promise<void> {
    const open = (await this.#tabs()).some((t) => t.id === this.#site);
    await this.showWindow(open ? this.#site : this.#home);
  }

  /** Lets go of the tab. Between commands the tool is never attached. */
  async release(): Promise<void> {
    await this.#detach();
    this.#tab = this.#home;
  }

  /** Goes on in another tab. It does not call the window to the front: the person may be typing in the terminal by now. */
  async #use(tab: string | undefined): Promise<void> {
    await this.#detach();
    this.#tab = tab;
  }

  /** Whether the tab in use is where it belongs. */
  #at(place: Place) { return place === (this.#tab === this.#home ? "lms" : "site"); }

  async #detach(): Promise<void> {
    const sessionId = this.#session;
    this.#session = this.#world = undefined;
    if (sessionId) await this.#chrome.send("Target.detachFromTarget", { sessionId }).catch(() => {});
  }

  /** While the tool is attached, a page behind another tab or in a hidden window goes on as if it were in sight. Otherwise Chrome would nearly stop it. */
  async #attach(): Promise<void> {
    if (this.#session) return;
    this.#session = (await this.#chrome.send("Target.attachToTarget", { targetId: this.#tab, flatten: true })).sessionId as string;
    await this.#chrome.send("Emulation.setFocusEmulationEnabled", { enabled: true }, this.#session);
  }

  /** Runs one query in the page. Returns undefined if the page was moving. Call only when the tab is where it belongs. */
  async #ask<T>(query: Query | OlderQuery): Promise<T | undefined> {
    try {
      await this.#attach();
      this.#world ??= (await this.#chrome.send("Page.createIsolatedWorld", { frameId: this.#tab, worldName: "salud" }, this.#session)).executionContextId as number;
      const here = this.#tab === this.#home ? [this.#options.origin, LOGIN_PATHS.source] : [new URL(this.#options.bookingSite).origin, SITE_OUT];
      const [code, ...given] = "person" in query ? [older, query, ...here] : [agent, query, LABELS, ...here];
      const expression = `(${code.toString()})(${given.map((g) => JSON.stringify(g)).join()})`;
      // Without the person's gesture Chrome would not let LMS open its tab.
      const answer = await this.#chrome.send("Runtime.evaluate", { expression, contextId: this.#world, returnByValue: true, userGesture: query.op === "access" }, this.#session);
      const value = answer.result?.value;
      if (value?.translated) throw new SaludError("blocked");
      if (!answer.exceptionDetails && value && !value.gone) return value as T;
    } catch (error) {
      if (!(error instanceof ProtocolError)) throw error;
    }
    this.#world = undefined;
    return undefined;
  }

  /** Runs one query a single time, for presses that must not be repeated blindly. */
  async #once<T>(query: Query | OlderQuery): Promise<T | undefined> {
    let place = await this.#place();
    for (let i = 0; i < 20 && place === "moving"; i++) { await sleep(100); place = await this.#place(); }
    if (this.#at(place)) return this.#ask<T>(query);
    await this.#detach();
    return undefined;
  }

  /** Repeats a query until "done" accepts the answer. Every step first checks where the tab is. */
  async #until<T>(query: Query | OlderQuery, done: (state: T) => boolean, onTimeout: (last: T | undefined) => SaludError, limit = this.#options.loadMs): Promise<T> {
    const end = Date.now() + limit;
    let away: number | undefined;
    let last: T | undefined;
    for (;;) {
      if (this.cancelled) throw new SaludError("cancelled");
      const place = await this.#place();
      const home = this.#tab === this.#home;
      if (place === "closed") throw home ? new SaludError("session_closed") : new SaludError("temporary", 49);
      if (this.#at(place)) {
        away = undefined;
        const state = await this.#ask<T>(query);
        if (state !== undefined) {
          last = state;
          if (done(state)) return state;
        }
      } else if (place !== "moving") {
        await this.#detach();
        away ??= Date.now();
        if (place === "queue") throw new SaludError("blocked");
        // LMS may pass through its login host for a moment while it renews the session by itself.
        if (Date.now() - away > this.#options.detourMs) throw !home ? new SaludError("temporary", 50) : new SaludError(["login", "signed out", "logged out"].includes(place) ? "session_expired" : place === "chooser" ? "person_unclear" : "blocked");
      }
      if (Date.now() > end && away === undefined) throw onTimeout(last); // Away from LMS, the limit above decides what happened.
      await sleep(250);
    }
  }

  async #goTo(path: string): Promise<void> {
    await this.#until({ op: "person.read" }, () => true, () => new SaludError("temporary"));
    try {
      // Only to learn when the page has stopped loading. Ends when the tab is released.
      await this.#chrome.send("Page.enable", {}, this.#session);
      await this.#chrome.send("Page.setLifecycleEventsEnabled", { enabled: true }, this.#session);
      this.#chrome.idle.clear();
      const { errorText, loaderId } = await this.#chrome.send("Page.navigate", { url: `${this.#options.origin}/v2${path}` }, this.#session);
      if (errorText) throw new SaludError("temporary");
      this.#document = loaderId;
    } catch (error) {
      throw error instanceof ProtocolError ? new SaludError("temporary") : error;
    }
    this.#world = undefined;
    this.#opened = undefined;
  }

  /** Notes the moment the page appears. If it does not, the steps that follow say why. */
  async #watch(screen: Screen): Promise<void> {
    await this.#until<ListState>({ op: "list", screen }, (s) => this.#appeared(s), () => new SaludError("temporary"), this.#options.detourMs).catch(() => {});
  }

  #appeared(s: ListState): boolean {
    if (s.onPath && s.titled) this.#opened ??= Date.now();
    return this.#opened !== undefined;
  }

  async #press(query: Query | OlderQuery, failure: "person_unclear" | "page_changed" | "temporary", check?: number): Promise<void> {
    await this.#until<{ pressed: boolean }>(query, (r) => r.pressed, () => new SaludError(failure, check), 10_000);
  }

  /** Opens LMS's own profile menu, which says whose record is open. "old": it also leads to the older page of notifications. */
  async #menu(): Promise<{ found: Person; old: boolean }> {
    // A finished page without LMS's profile button is not a normal LMS page: a refusal, a notice or something new.
    let notice: number | undefined;
    await this.#until<{ pressed: boolean; loaded?: boolean; dialog?: boolean }>({ op: "person.open" }, (r) => {
      notice = r.dialog ? (notice ?? Date.now()) : undefined;
      if (notice && Date.now() - notice > 1500) throw new SaludError("blocked");
      return r.pressed;
    }, (last) => new SaludError(last?.loaded || last?.dialog ? "blocked" : "temporary"));
    const { found, old } = await this.#until<{ found: Person | null; old: boolean }>({ op: "person.read" }, (r) => r.found !== null, () => new SaludError("person_unclear"), 10_000);
    return { found: found!, old };
  }

  async person(): Promise<Person> {
    const { found } = await this.#menu();
    await this.#press({ op: "person.close" }, "person_unclear");
    return found;
  }

  async #check(expected: Person): Promise<void> {
    const now = await this.person();
    if (now.name !== expected.name || now.representedBy !== expected.representedBy) throw new SaludError("person_changed");
  }

  /** For an error that says something about the record: only if it is still the right one. */
  async #refuse(expected: Person, error: SaludError): Promise<never> {
    await this.#check(expected);
    throw error;
  }

  /**
   * Waits until the list has settled into cards or LMS's own empty message. Everything else is an error.
   * "page" and "old": the page wanted, and the items on the one before it.
   * "passing": only a link on this page is wanted, not its list. "after": the first day was changed. The list must be the one that begins at "day", and "old" is the one before it.
   */
  async #list(screen: Screen, { page = 1, old, passing = false, after }: { page?: number; old?: Card[]; passing?: boolean; after?: { day: string; old: string } } = {}): Promise<ListState> {
    const unchanged = steady();
    // These come all at once, after a loading sign.
    const paged = !["meds", "previous-meds", "appointments", "past-appointments"].includes(screen);
    // LMS shows the medication title once its requests are on their way. No request running after that means they all ended.
    const loaded = () => (this.#chrome.idle.get(this.#document) ?? 0) > (this.#opened ?? Infinity);
    const needed = (s: ListState) => {
      // LMS changes the period on screen before it has the new list. The old one under it can look just like the new one.
      if (after && sameList(s) === after.old) return this.#options.settleMs;
      if (old && JSON.stringify(s.cards) === JSON.stringify(old)) return this.#options.settleMs; // Hardly a new page.
      return s.cards.length ? (paged || loaded() ? 600 : this.#options.settleMs) : s.empty && !passing ? this.#options.emptyMs[screen] : 3_000;
    };
    const state = await this.#until<ListState>({ op: "list", screen }, (s) => {
      if (s.expired) throw new SaludError("session_expired");
      if (s.captcha) throw new SaludError("blocked");
      const still = unchanged(s);
      this.#appeared(s);
      // LMS's medication page says "nothing prescribed" while the list is still on its way. Believe it only
      // once the page is loaded. Time alone would turn a slow list into an empty one. Its agenda shows a loading
      // sign and no title until every answer is in, so there the signal can come too early and is not needed.
      if (s.empty && screen === "meds" && !passing && !loaded()) return false;
      if (paged && s.page && s.page.number !== page) return false;
      if (after && periodOf(s)?.from !== after.day) return false;
      if (!s.onPath || s.busy || !(s.error || s.odd || s.empty || s.cards.length || s.framed)) return false;
      return still >= needed(s);
    }, (last) => {
      if (!last || last.busy || last.empty) return new SaludError("temporary");
      return new SaludError(!last.header || last.dialog ? "blocked" : "page_changed", 1);
    }, (screen === "appointments" || screen === "past-appointments" ? this.#options.agendaMs : this.#options.loadMs) + this.#options.emptyMs[screen]);
    if (state.dialog) throw new SaludError("blocked");
    if (state.error) throw new SaludError("temporary");
    if (state.framed) throw state.cards.length || state.empty ? new SaludError("page_changed", 2) : new SaludError("old_screen");
    if (!passing && (state.odd || !state.titled)) throw new SaludError("page_changed", 3);
    return state;
  }

  async #visit(screen: Screen, expected: Person): Promise<void> {
    await this.#goTo(LABELS[screen].path);
    await this.#watch(screen);
    await this.#check(expected);
  }

  async read(screen: Screen, expected: Person, reader: Reader, from?: string): Promise<ReadResult> {
    if (screen === "reports") return this.#reports(expected, reader, from);
    if (screen === "notifications") return this.#notifications(expected);
    if (screen === "diagnoses" || screen === "past-diagnoses") return this.#diagnoses(screen, expected);
    let list: ListState;
    let items: ReadResult["items"] = [];
    if (screen === "previous-meds" || screen === "past-appointments") {
      // Through LMS's own link: see "links" in labels.ts. The items are not opened: LMS would fetch the document of a past visit by itself.
      const parent = LABELS.links[screen].from;
      await this.#visit(parent, expected);
      list = { ...(await this.#list(parent, { passing: true })), cards: [], pager: false };
      if (await this.#follow(screen)) {
        this.#opened = undefined;
        list = await this.#list(screen);
      }
      items = list.cards.map((card) => (screen === "previous-meds" ? toFinished(card) : toPastVisit(card)));
    } else if (screen === "waiting-lists") {
      await this.#visit(screen, expected);
      list = await this.#list(screen);
      if (list.cards.length) {
        await this.#until<{ closed: number }>({ op: "unfold" }, (r) => !r.closed, () => new SaludError("page_changed", 57), 10_000);
        list = await this.#list(screen);
      }
      items = list.cards.map(toWaiting);
    } else {
      await this.#visit(screen, expected);
      list = await this.#list(screen);
      const signature = JSON.stringify(list.cards);
      for (const [index, card] of list.cards.entries()) {
        await this.#press({ op: "open", screen, index, signature }, "page_changed", 4);
        items.push(screen === "meds" ? await this.#medication(card) : await this.#appointment(card));
        await this.#once({ op: "back" });
        if (JSON.stringify((await this.#list(screen)).cards) !== signature) throw new SaludError("temporary");
      }
    }
    await this.#check(expected);
    return { screen, readAt: new Date().toISOString(), person: expected, items, allPagesRead: !list.pager, lmsNotices: list.notices };
  }

  /** Presses LMS's own link to another page. False only for the past visits, if LMS leaves out that section because it has loaded none. */
  async #follow(to: LinkedPage): Promise<boolean> {
    const unchanged = steady();
    const { pressed, dialog } = await this.#until<{ pressed: boolean; dialog?: boolean; missing?: boolean }>({ op: "follow", to },
      (r) => r.pressed || r.dialog === true || (to === "past-appointments" && r.missing === true && unchanged(r) >= this.#options.emptyMs[to]),
      (last) => new SaludError(last ? "no_link" : "temporary"), to === "request" ? this.#options.loadMs : this.#options.detourMs); // That one is on a page that is only just opening.
    if (dialog) throw new SaludError("blocked");
    return pressed;
  }

  /** Where LMS lets people ask for a visit. The agenda has a button for it only on accounts with its new booking. */
  async #toBooking(): Promise<void> {
    try {
      await this.#follow("booking");
    } catch (error) {
      if (codeOf(error) !== "no_link") throw error;
      await this.#follow("visits");
      await this.#follow("request");
    }
  }

  /** By the bell, never by address: that can load LMS's older page. Nobody knows what that one marks as read, so it is only opened if the person asks for it. */
  async #toNotifications(alsoOld = false): Promise<void> {
    try {
      await this.#follow("notifications");
    } catch (error) {
      if (codeOf(error) !== "no_link") throw error;
      const { old } = await this.#menu();
      if (old && alsoOld) return void (await this.#follow("old-notifications"));
      await this.#press({ op: "person.close" }, "person_unclear");
      throw old ? new SaludError("old_screen") : error;
    }
  }

  /** Opens LMS's page of notifications for the person to read in the window. */
  async showNotifications(expected: Person): Promise<void> {
    await this.#visit(LABELS.links.notifications.from, expected);
    await this.#toNotifications(true);
    await this.#settle({ from: LABELS.appointments.path });
    const { onPath, error } = await this.#until<ListState>({ op: "list", screen: "notifications" }, () => true, () => new SaludError("temporary"));
    if (!onPath || error) throw new SaludError(error ? "temporary" : "page_changed", 5);
    await this.#check(expected);
    await this.showWindow();
  }

  /** The list has the whole text, so none is opened: that would mark it as read. */
  async #notifications(expected: Person): Promise<ReadResult> {
    // The page with the bell may still be loading, or may fail.
    await this.#visit(LABELS.links.notifications.from, expected);
    await this.#toNotifications();
    const first = await this.#list("notifications");
    const cards: Card[] = [];
    for await (const page of this.#pages("notifications", first)) cards.push(...page);
    const items = cards.map(toNotification);
    if (first.unread !== items.filter((n) => n.unread).length) throw new SaludError("page_changed", 6);
    await this.#check(expected);
    return { screen: "notifications", readAt: new Date().toISOString(), person: expected, items, allPagesRead: !first.pager || first.page?.total === items.length, lmsNotices: first.notices };
  }

  /** None is opened: the list has the name and one date. */
  async #diagnoses(screen: "diagnoses" | "past-diagnoses", expected: Person): Promise<ReadResult> {
    await this.#visit(screen, expected);
    const first = await this.#list(screen);
    const cards: Card[] = [];
    for await (const page of this.#pages(screen, first)) cards.push(...page);
    await this.#check(expected);
    return { screen, readAt: new Date().toISOString(), person: expected, items: cards.map((card) => toDiagnosis(card, screen)), allPagesRead: !first.pager || first.page?.total === cards.length, lmsNotices: first.notices };
  }

  /** The first page of reports, from LMS's own first day or from the day asked for. */
  async #firstReports(expected: Person, from: string | undefined): Promise<ListState> {
    await this.#visit("reports", expected);
    const usual = await this.#list("reports");
    if (!from) return usual;
    const day = weekday(from);
    // One press at a time, each from what is on screen by then. So a press that came too soon is made good by the next one.
    for (let i = 0; ; i++) {
      const step = await this.#until<{ pressed: boolean; set?: boolean; month?: boolean; dialog?: boolean }>({ op: "since", day }, (r) => r.set || r.pressed, (last) => new SaludError(last?.dialog ? "blocked" : "page_changed", 7), 10_000);
      if (step.set) break;
      if (i > 1000) throw new SaludError("page_changed", 8);
      if (!step.month) await sleep(250);
    }
    return this.#list("reports", { after: { day: day.split("-").reverse().join("/"), old: sameList(usual) } });
  }

  /** Every page of a list. Only while a page is in use is it also the one on screen. */
  async *#pages(screen: Screen, first: ListState): AsyncGenerator<Card[]> {
    yield first.cards;
    for (let list = first; list.page?.next; ) {
      const { number, total } = list.page;
      await this.#press({ op: "next", page: number }, "page_changed", 9);
      const period = JSON.stringify(periodOf(list));
      list = await this.#list(screen, { page: number + 1, old: list.cards });
      // A list that grew or shrank meanwhile would show an item twice, or not at all.
      if (!list.page || list.page.total !== total || list.unread !== first.unread || !list.cards.length || JSON.stringify(periodOf(list)) !== period) throw new SaludError("temporary");
      yield list.cards;
    }
  }

  /** Everything LMS shows about a report is on the list itself. No report is opened. */
  async #reports(expected: Person, reader: Reader, from?: string): Promise<ReadResult> {
    const first = await this.#firstReports(expected, from);
    const cards: Card[] = [];
    for await (const page of this.#pages("reports", first)) cards.push(...page);
    await this.#check(expected);
    const shown = { cards, total: first.page?.total ?? null, from };
    const list = this.#name(JSON.stringify(shown));
    this.#shown.set(reader === "ai" ? list : reader, shown);
    return {
      screen: "reports", readAt: new Date().toISOString(), person: expected, items: cards.map((card, i) => toReport(card, i + 1)),
      period: periodOf(first), list,
      allPagesRead: !cards.length || first.page?.total === cards.length,
      lmsNotices: first.notices.filter((s) => !isFilter(s)),
    };
  }

  /** Opens one report by its number. The PDF stays in memory: it is returned, or shown in a new tab of the window. */
  async openReport(number: number, inWindow: boolean, expected: Person, list = "person"): Promise<OpenedReport> {
    const shown = this.#shown.get(list);
    if (!shown && list !== "person") throw new SaludError("list_changed");
    const first = await this.#firstReports(expected, shown?.from);
    const read: Card[] = [];
    for await (const cards of this.#pages("reports", first)) {
      const index = number - 1 - read.length;
      const card = cards[index];
      read.push(...cards);
      // The whole list up to here, because two reports can have the same date, title and place.
      if (shown && (shown.total !== (first.page?.total ?? null) || JSON.stringify(shown.cards.slice(0, read.length)) !== JSON.stringify(read))) throw new SaludError("list_changed");
      if (!card) continue;
      const report = toReport(card, number);
      if (!report.pdf) return this.#refuse(expected, new SaludError("no_pdf"));
      const file = await this.#file(index, JSON.stringify(cards));
      await this.#check(expected);
      const on = (body: string, more: object) => this.#chrome.send("Runtime.callFunctionOn", { objectId: file, functionDeclaration: `function(){${body}}`, returnByValue: true, ...more }, this.#session);
      let pdf: string | null = null;
      try {
        if (inWindow) {
          const known = (await this.#tabs()).map((t) => t.id);
          if (!(await on("return Boolean(open(URL.createObjectURL(this)))", { userGesture: true })).result.value) throw new SaludError("temporary");
          let tab: string | undefined;
          for (let i = 0; i < 20 && !tab; i++) { tab = (await this.#tabs()).find((t) => !known.includes(t.id))?.id; if (!tab) await sleep(100); }
          await this.showWindow(tab);
        } else {
          pdf = (await on(`return new Promise((done)=>{const r=new FileReader();r.onload=()=>done(String(r.result).split(",")[1]||"");r.onerror=()=>done("");this.size>${MAX_PDF}?done(""):r.readAsDataURL(this)})`, { awaitPromise: true })).result.value;
          if (!pdf) throw new SaludError("pdf_broken");
        }
      } catch (error) {
        throw error instanceof ProtocolError ? new SaludError("temporary") : error;
      }
      return { readAt: new Date().toISOString(), person: expected, report, pdf };
    }
    return this.#refuse(expected, new SaludError("no_report", read.length));
  }

  /** Presses LMS's "Descarregar" and catches the file before it is saved. Returns Chrome's handle for it. */
  async #file(index: number, signature: string): Promise<string> {
    try {
      // The second lock: from here on this Chrome saves no file at all, whoever asks for it.
      await this.#chrome.send("Browser.setDownloadBehavior", { behavior: "deny" });
      if ((await this.#place()) !== "lms") throw new SaludError("temporary");
      const expression = `(${catchFile.toString()})(${JSON.stringify(this.#options.origin)},${JSON.stringify(LOGIN_PATHS.source)},${0.8 * this.#options.loadMs})`;
      const { result } = await this.#chrome.send("Runtime.evaluate", { expression }, this.#session);
      if (!result.objectId) throw new SaludError("temporary");
      if (!(await this.#once<{ pressed: boolean }>({ op: "file", index, signature }))?.pressed) throw new SaludError("page_changed", 10);
      const file = this.#chrome.send("Runtime.awaitPromise", { promiseObjectId: result.objectId }, this.#session);
      file.catch(() => {});
      // LMS may end the session meanwhile. The tool must not stay attached to a login page.
      for (let place: Place = "lms"; place === "lms" || place === "moving"; place = await this.#place()) {
        const answer = await Promise.race([file, sleep(250)]);
        if (answer) {
          if (answer.result?.objectId) return answer.result.objectId;
          break;
        }
      }
    } catch (error) {
      if (!(error instanceof ProtocolError)) throw error;
    }
    // LMS says nothing on screen when it cannot fetch a report. If it ended the session, this says so.
    await this.#until({ op: "person.read" }, () => true, () => new SaludError("temporary"));
    throw new SaludError("temporary");
  }

  /**
   * The reasons for a visit or, with a number other than 0, the first free slot for that reason and the free hours of one day.
   * With an hour too, it leaves exactly that slot on screen, ready to be sent.
   * One search and no second try. Nothing here reserves a slot: see "forbidden" and "bookingControls" in agent.ts for what can never be pressed.
   */
  async booking({ number, day, time }: { number: number; day: string | undefined; time?: string | undefined }, expected: Person, reader: Reader, listed = "person", choosing: Choosing = () => () => {}): Promise<Booking> {
    this.#ready = undefined;
    if (number && !this.#reasons.has(listed)) throw new SaludError("list_changed");
    if (this.#older) return this.#olderBooking({ number, day, time }, expected, reader, listed, choosing);
    // Always through the agenda and the list of reasons: LMS's other booking pages could still hold the record of the person seen before.
    await this.#visit("appointments", expected);
    const agenda = await this.#list("appointments", { passing: !time });
    if (time) {
      if (agenda.pager) throw new SaludError("page_changed", 11);
      if (agenda.cards.some((card) => visitTime(card.name) === `${day} ${time}`)) return this.#refuse(expected, new SaludError("visit_exists"));
    }
    await this.#toBooking();
    const list = await this.#bookingPage("list", (s) => s.reasons.length > 0 || s.said.includes("error") || isOld(s));
    await this.#check(expected);
    const result = (outcome: Outcome, more: Partial<Booking> = {}): Booking =>
      ({ readAt: new Date().toISOString(), person: expected, outcome, reasons: [], reason: null, proposal: null, day: null, lmsNotices: list.notices, left: true, ...more });
    this.#older = isOld(list);
    if (this.#older) return this.#olderBooking({ number, day, time }, expected, reader, listed, choosing);
    if (!list.reasons.length) throw new SaludError("temporary");
    if (!LABELS.booking.title.some((l) => same(l, list.title))) throw new SaludError("page_changed", 12);

    const reasons = list.reasons.map((r, i): Reason => ({ number: i + 1, ...r, kind: (Object.keys(LABELS.booking.kinds) as NonNullable<ReasonKind>[]).find((k) => LABELS.booking.kinds[k].some((l) => sameLabel(l, r.title))) ?? null }));
    const signature = JSON.stringify(list.reasons);
    if (!number) {
      const name = this.#name(signature);
      this.#reasons.set(reader === "ai" ? name : reader, signature);
      return result("reasons", { reasons, list: name });
    }
    if (this.#reasons.get(listed) !== signature) throw new SaludError("list_changed");
    const reason = reasons[number - 1];
    if (!reason) throw new SaludError("no_reason", reasons.length);
    if (reason.kind !== "slots") {
      await this.showWindow();
      return result(reason.kind === "request_only" ? "callback_or_request_only" : (reason.kind ?? "unknown_reason"), { reason, left: false });
    }
    try {
      await this.#press({ op: "reason", index: number - 1, signature }, "page_changed", 13);
      const { proposal, notices } = await this.#proposal(reason);
      const free = await this.#freeDay(day ?? proposal.date, proposal.date);
      await this.#check(expected);
      if (time) {
        const chosen = free.hours.includes(time) ? await this.#choose(reason, free.date, time, choosing) : null;
        // The person, once more: this page goes to them now.
        await this.#check(expected);
        this.#ready = chosen?.shown;
        if (chosen) return result("ready", { reason, proposal: chosen.proposal, lmsNotices: [...list.notices, ...chosen.notices], left: false });
        // If it stays on that page, a slot that nobody asked for could be sent from there.
        throw new SaludError((await this.#leave()) ? "slot_gone" : "blocked");
      }
      return result("slots", { reason, proposal, day: free, lmsNotices: [...list.notices, ...notices], left: await this.#leave() });
    } catch (error) {
      if (!(error instanceof Ended)) {
        // A slot that nobody asked for can be on screen, ready to send.
        if (codeOf(error) !== "slot_gone") await this.#away(error);
        throw error;
      }
      await this.#check(expected);
      // These two go on with a text that only the patient can write, on the page that is now open.
      const goesOn = error.outcome === "callback_or_request_only" || error.outcome === "document_request";
      if (goesOn) await this.showWindow();
      return result(error.outcome, { reason, lmsNotices: [...list.notices, ...error.notices], left: !goesOn && (await this.#leave()) });
    }
  }

  /** Opens the older booking site as LMS does, in a new tab and for the person whose record is open, and waits for its first page. */
  async #enter(expected: Person): Promise<OlderState> {
    await this.#leaveSite();
    // By its address, which is where the booking site goes back to by itself, and anew each time: what this page opens that site with may not last.
    await this.#goTo(LABELS.booking.paths.list);
    // Its title can be there before its button. Without that site for this patient it stays empty and says nothing.
    const unchanged = steady();
    const page = await this.#bookingPage("list", (s) => isOld(s) && (s.opens || unchanged(s) >= this.#options.settleMs));
    if (!page.opens) throw page.notices.length ? new SaludError("temporary", 51) : new SaludError("no_link");
    await this.#check(expected);
    const known = (await this.#tabs()).map((t) => t.id);
    if (this.#shownAt) await this.#chrome.hide(true);
    // Asked a single time: no answer is no "no".
    if (!(await this.#once<{ pressed: boolean }>({ op: "access" }))?.pressed) throw new SaludError("temporary", 52);
    for (const end = Date.now() + this.#options.loadMs; ; await sleep(250)) {
      const opened = (await this.#tabs()).filter((t) => t.opener === this.#home && !known.includes(t.id));
      // The person can open tabs too, also from LMS. One that shows LMS itself or any other site is never used or closed.
      const tab = opened.find((t) => t.place === "site") ?? opened.find((t) => !["lms", "queue", "other"].includes(t.place));
      this.#site = tab?.id;
      if (tab?.place === "site") break;
      if (this.cancelled) throw new SaludError("cancelled");
      if (Date.now() < end) continue;
      const strange = opened.find((t) => t.place === "queue" || t.place === "other");
      if (!strange) throw new SaludError("temporary", 53);
      await this.#use(strange.id); // Only to show it, also after this.
      await this.showWindow();
      throw new SaludError(strange.place === "queue" ? "blocked" : "other_site");
    }
    await this.#use(this.#site);
    // The site first asks the centre's own system who this is, which can take long.
    return this.#olderPage(expected, 14, (s) => (s.reasons.length ? 1_000 : false), this.#options.loadMs);
  }

  /** What that site shows, for whoever mends this tool: yes and no and, of its first page, words of a fixed list. Nothing about the patient. */
  async #seen(check: number, expected: Person): Promise<string | undefined> {
    const s = await this.#once<OlderState>({ op: "older", person: expected.name }).catch(() => undefined);
    const words = [14, 15, 54].includes(check) ? await this.#once<OlderWords>({ op: "older.words", person: "", want: OLDER_WORDS.join(" ") }).catch(() => undefined) : undefined;
    return s && seenOf(s, check, words);
  }

  /** Closes the tab of the older site. Never while that site may still be sending something. */
  async #leaveSite(): Promise<void> {
    if (!this.#site) return;
    await this.#use(this.#site);
    const s = await this.#once<OlderState>({ op: "older", person: "" }).catch((error: unknown) => {
      // No answer at all: a question of the browser itself, such as "OK" or "Cancel", can be open. Or Chrome has translated the page, and then nothing on it counts.
      if (["temporary", "blocked"].includes(codeOf(error))) throw new SaludError("still_sending");
    });
    if (s?.busy || (s?.pressed && (s.month !== null || s.popup))) throw new SaludError("still_sending");
    await this.#chrome.send("Target.closeTarget", { targetId: this.#site }).catch(() => {});
    this.#site = undefined;
    await this.#use(this.#home);
  }

  /** Waits for a page of the older site. "ready" says for how long it must have stayed the same, or false if it is not the page wanted. After "patience" it will not become that any more. */
  async #olderPage(expected: Person, check: number, ready: (s: OlderState) => number | false, patience = 3 * this.#options.settleMs): Promise<OlderState> {
    const unchanged = steady();
    return this.#until<OlderState>({ op: "older", person: expected.name }, (s) => {
      const still = unchanged({ ...s, others: [] }); // Such a button can change its words all the time, like a clock.
      if (s.busy) return false;
      if (s.popup && still > 1_500) throw new SaludError("blocked", check);
      const quiet = !s.popup && ready(s);
      // Its first page can stay on screen until its server has the next one, and an empty one is still on its way. Any other page that stays is not the one wanted.
      if (quiet === false && !s.popup && !s.reasons.length && !s.blank && still > patience) throw new SaludError("page_changed", check);
      return quiet !== false && still >= quiet;
    }, (last) => new SaludError(last && !last.busy && !last.blank ? "page_changed" : "temporary", check), this.#options.agendaMs);
  }

  /** The visits with an hour that the older site lists. "first": its first page, which is on screen and can stay there for a while after the press. */
  async #olderVisits(expected: Person, first: OlderState): Promise<{ at: string | null; lines: string[] }[]> {
    return (await this.#olderList(expected, first)).visits.map(({ when, lines }) => ({ at: olderTime(when), lines }));
  }

  async #olderList(expected: Person, first: OlderState): Promise<OlderState> {
    await this.#press({ op: "older.visits", person: expected.name }, "page_changed", 15);
    const list = await this.#olderPage(expected, 16, (s) => (s.onVisits && JSON.stringify(s.reasons) !== JSON.stringify(first.reasons) ? this.#options.settleMs : false));
    if (list.person === false) throw new SaludError("person_changed"); // It may show no name.
    return list;
  }

  /** Whether this centre uses the older booking site. Only LMS's page for a new visit tells. */
  async #onOlder(expected: Person): Promise<boolean> {
    if (this.#older) return true;
    await this.#visit("appointments", expected);
    await this.#toBooking();
    const page = await this.#bookingPage("list", (s) => s.reasons.length > 0 || s.said.includes("error") || isOld(s));
    return (this.#older = isOld(page));
  }

  /** The upcoming visits, with whether the site offers to cancel each. Presses none of that. */
  async visits(expected: Person): Promise<Visits> {
    if (!(await this.#onOlder(expected))) throw new SaludError("cancel_elsewhere"); // shortcut: only the older site, until an account with LMS's new pages can try it. Their whole flow is known from their public code.
    try {
      const { cards } = await this.#olderList(expected, await this.#enter(expected));
      const signature = JSON.stringify(cards);
      const list = this.#name(signature);
      this.#visits.set(list, signature);
      return { readAt: new Date().toISOString(), person: expected, visits: cards.map(({ lines, cancel }, i) => ({ number: i + 1, lines, cancel })), list };
    } finally { await this.#leaveSite().catch(() => {}); }
  }

  /** Cancels one visit of that list. "pressed" is told right before the first press that could do it. Never tries twice. */
  async cancelVisit(number: number, expected: Person, listed: string, pressed: (yes: boolean) => void): Promise<Cancelled> {
    const signature = this.#visits.get(listed);
    if (!signature) throw new SaludError("list_changed");
    const visit = (JSON.parse(signature) as OlderState["cards"])[number - 1];
    if (!visit?.cancel) throw new SaludError("no_cancel");
    const became = await this.#olderCancel(expected, visit, pressed);
    await (became === "asks" ? this.showWindow() : this.#leaveSite());
    return became;
  }

  /** Cancels this visit on the older site: its own button, the yes to the site's own question, and then a look at the list in a new tab. "pressed" is told before the first press, and again if the page says that there was none. */
  async #olderCancel(expected: Person, { lines, when }: OlderState["cards"][number], pressed: (yes: boolean) => void): Promise<Cancelled> {
    const ask = { person: expected.name, want: JSON.stringify(lines) };
    // By day and hour. The site can change any other line, of this visit and of the others.
    const days = (s: OlderState) => s.cards.map((c) => c.when).sort();
    const before = await this.#olderList(expected, await this.#enter(expected));
    if (before.cards.filter((c) => JSON.stringify(c.lines) === ask.want).length !== 1) throw new SaludError("list_changed");
    pressed(true);
    // Each a single time: no answer is no "no".
    if ((await this.#once<{ pressed: boolean }>({ op: "older.cancel", ...ask }))?.pressed === false) {
      pressed(false);
      throw new SaludError("page_changed", 55);
    }
    const quiet = () => { const unchanged = steady(); return this.#until<OlderState>({ op: "older", person: expected.name }, (s) => !s.busy && unchanged(s) >= this.#options.settleMs, () => new SaludError("still_sending"), this.#options.agendaMs); };
    let page = await quiet();
    if (page.popup && page.done <= before.done) {
      if ((await this.#once<{ pressed: boolean }>({ op: "older.cancel.yes", ...ask }))?.pressed === false) return "asks";
      page = await quiet();
    }
    const after = await this.#olderList(expected, await this.#enter(expected));
    const left = days(before);
    left.splice(left.indexOf(when), 1);
    const same = (s: OlderState) => days(s).filter((d) => d === when).length;
    const fewer = after.offers < before.offers;
    // Still there, and so is every other button: nothing was cancelled. One button less without this visit missing can be another visit that went, one without a day.
    if (same(after) >= same(before) && !fewer) return "listed";
    // One visit less, and that one. A list without any can also be one that failed: then only the site's own word counts.
    if (JSON.stringify(days(after)) !== JSON.stringify(left) || after.offers !== before.offers - 1 || (!left.length && page.done <= before.done)) throw new SaludError("page_changed", 56);
    return "gone";
  }

  /**
   * What "booking" does, on the older booking site. The site's own way back ends its session, so each part begins in a new tab, and the tool closes it at the end.
   * It stays open with a slot that is ready to be sent, and with a page that the tool does not understand: the person can go on there.
   */
  async #olderBooking({ number, day, time }: { number: number; day: string | undefined; time?: string | undefined }, expected: Person, reader: Reader, listed: string, choosing: Choosing): Promise<Booking> {
    const person = expected.name;
    const result = (outcome: Outcome, more: Partial<Booking> = {}): Booking =>
      ({ readAt: new Date().toISOString(), person: expected, outcome, reasons: [], reason: null, proposal: null, day: null, lmsNotices: [], left: true, older: { days: [], write: false }, ...more });
    let stays = false;
    let forget: (() => void) | undefined;
    try {
      if (time) {
        // Without that list nobody could tell whether the visit is booked.
        const start = await this.#enter(expected);
        if (!start.link) throw new SaludError("no_list", 54);
        if ((await this.#olderVisits(expected, start)).some((v) => v.at === `${day} ${time}`)) throw new SaludError("visit_exists");
      }
      const { reasons: found, others, link } = await this.#enter(expected);
      const reasons = found.map(({ title }, i): Reason => ({ number: i + 1, section: "", title, kind: "slots" }));
      const signature = JSON.stringify(found);
      if (!number) {
        const name = this.#name(signature);
        this.#reasons.set(reader === "ai" ? name : reader, signature);
        return result("reasons", { reasons, list: name, older: { days: [], write: false, others, link, seen: link ? undefined : await this.#seen(54, expected) } });
      }
      if (this.#reasons.get(listed) !== signature) throw new SaludError("list_changed");
      const reason = reasons[number - 1];
      if (!reason) throw new SaludError("no_reason", reasons.length);

      const { kind } = found[number - 1]!;
      const alone = found.filter((r) => r.kind === kind).length === 1;
      /** It never goes on under another reason, for another person, or past a question. A reason can have a second title on its own page, but not that of another one in the list. */
      const right = (s: OlderState) => {
        if (s.person === false) throw new SaludError("person_changed");
        if (!s.person || s.kind !== kind || !(alone || s.title === reason.title) || s.odd) throw new SaludError("page_changed", 17);
        return s;
      };
      await this.#press({ op: "older.reason", person, want: reason.title }, "page_changed", 18);
      /**
       * Hours can be on their way without any sign of it, and then come under another day. So nothing is chosen, and no hours count, before the page has stayed the same for this long.
       * shortcut: if the site needs even longer for them and shows no sign of it, the wrong ones could still be taken. Then its requests must be watched.
       */
      const quiet = 3 * this.#options.settleMs;
      let s = right(await this.#olderPage(expected, 19, (now) => (now.already ? 1_000 : now.month === null ? false : quiet)));
      if (s.already) return result("has_visit", { reason, lmsNotices: [s.already] });
      /** The site opens with its first free day chosen, and with the hours of that one. */
      const first = s.hours.length ? s.chosen : null;
      for (let i = 0; i < OLDER_MONTHS_AHEAD && s.next && (day ? monthOf(s) < day.slice(0, 7) : !weekdays(s).length); i++) {
        const { month } = s;
        await this.#press({ op: "older.month", person, want: month! }, "page_changed", 20);
        s = right(await this.#olderPage(expected, 21, (now) => (now.month === null || now.month === month ? false : quiet)));
      }
      const days = weekdays(s);
      const date = day ?? days[0];
      if (!date) return result("none_online", { reason });
      const open = days.includes(date);
      if (open && date !== first) {
        await this.#press({ op: "older.day", person, want: date }, "page_changed", 22);
        s = right(await this.#olderPage(expected, 23, (now) => (now.chosen !== date || now.stale ? false : quiet)));
      }
      const { centre } = s;
      const slot = (at: string): Proposal => ({ date, time: at, dateText: "", modality: null, professional: null, service: null, centre, place: null, notFound: centre ? [] : ["centre"] });
      const hours = open ? s.hours : [];
      if (open && s.strange) throw new SaludError("page_changed", 24); // Hours in a form that the tool does not know must not pass for none.
      if (!time) return result("slots", { reason, proposal: slot(hours[0] ?? ""), day: { date, shown: hours.length ? "hours" : open ? "none" : monthOf(s) === date.slice(0, 7) ? "closed" : "outside", hours }, older: { days, write: false, link } });

      if (!hours.includes(time)) throw new SaludError("slot_gone");
      forget = choosing(true);
      await this.#press({ op: "older.hour", person, want: `${date} ${time}` }, "page_changed", 25);
      s = right(await this.#olderPage(expected, 26, (now) => (now.chosen === date && now.hour === time ? 1_000 : false)));
      if (!s.send) throw new SaludError("page_changed", 27);
      stays = true;
      if (s.pressed) throw new SaludError("booking_unknown");
      this.#ready = JSON.stringify([s.title, s.chosen, s.hour, s.hours, s.centre]);
      return result("ready", { reason, proposal: slot(time), left: false, older: { days: [], write: s.text !== null } });
    } catch (error) {
      stays ||= ["blocked", "page_changed", "no_list"].includes(codeOf(error));
      // Only the page itself can tell that nobody has sent it.
      if (forget && (await this.#once<OlderState>({ op: "older", person }).catch(() => undefined))?.pressed === false) forget();
      const seen = error instanceof SaludError && error.count && ["page_changed", "blocked", "temporary", "no_list"].includes(error.code) && this.#site && this.#tab === this.#site && (await this.#seen(error.count, expected));
      throw seen ? new SaludError(error.code, error.count, seen) : error;
    } finally {
      if (!stays) await this.#leaveSite().catch(() => {}); // What came before is what to tell.
    }
  }

  /** Waits until one of LMS's booking pages is ready and has not changed for "quiet" ms. A question or a message that the tool does not know stops it. */
  async #bookingPage(where: BookingState["where"], ready: (s: BookingState) => boolean, quiet = 600): Promise<BookingState> {
    const unchanged = steady();
    return this.#until<BookingState>({ op: "booking" }, (s) => {
      if (s.expired) throw new SaludError("session_expired");
      if (s.captcha) throw new SaludError("blocked");
      const still = unchanged(s);
      const odd = s.odd && !isOld(s); // On its older page nothing is read but one button.
      if (s.busy) return false;
      if (s.where === "unknown" || s.strange || s.dialog) {
        if (still > 1_500) throw new SaludError("blocked");
        return false;
      }
      if (still < quiet) return false;
      // LMS comes here by itself, from any of these pages, once it has counted the appointments that are still to come.
      if (s.where === "refused" && s.said.length) throw s.said.includes("pending") ? new Ended("too_many_pending", s.notices) : new SaludError("temporary");
      if (s.where !== where || !(odd || ready(s))) return false;
      if (odd) throw new SaludError("page_changed", 28);
      return true;
    }, (last) => new SaludError(!last || last.busy ? "temporary" : last.header ? "page_changed" : "blocked", 29), this.#options.agendaMs);
  }

  /** What LMS proposes for the reason. Everything but a day and an hour ends the search. */
  async #proposal(reason: Reason): Promise<{ proposal: Proposal; notices: string[]; shown: string }> {
    const ends = { none: "none_online", unavailable: "professional_unavailable" } as const;
    const s = await this.#bookingPage("proposal", (now) => now.kind !== null || ["error", ...Object.keys(ends)].some((m) => now.said.includes(m)), this.#options.settleMs);
    // LMS falls back to another reason when it loses the one chosen.
    if (!sameLabel(s.title, reason.title)) throw new SaludError("page_changed", 30);
    if (s.said.includes("error")) throw new SaludError("temporary");
    for (const [message, outcome] of Object.entries(ends)) if (s.said.includes(message)) throw new Ended(outcome, s.notices);
    if (s.kind !== "slot") throw new Ended(s.kind === "document" ? "document_request" : "callback_or_request_only", s.notices);
    const notFound: string[] = [];
    const get = (field: keyof BookingState["rows"]) => {
      const value = s.rows[field];
      if (value && !LABELS.booking.notGiven.some((l) => sameLabel(l, value))) return value;
      notFound.push(field);
      return null;
    };
    const [dateText, date, time] = [s.rows.date ?? "", toDay(s.rows.date ?? ""), /^(\d{2}:\d{2})h?$/.exec(s.rows.time ?? "")?.[1]];
    if (!date || !time) throw new SaludError("page_changed", 31);
    const modality = get("modality");
    // LMS shows a place only for a visit in person.
    const place = modality && !sameLabel(modality, LABELS.booking.visitKinds[0]!) ? (s.rows.place ?? null) : get("place");
    return { proposal: { date, time, dateText, modality, professional: get("professional"), service: get("service"), centre: get("centre"), place, notFound }, notices: s.notices, shown: shownOf(s) };
  }

  /** The hours LMS shows for one day. "first" is the day it proposes: its calendar opens there and does not go back. */
  async #freeDay(day: string, first: string): Promise<FreeDay> {
    const last = addDays(mondayOf(first), 7 * WEEKS_AHEAD);
    // Every week makes LMS ask its server for each day.
    if (day < first || mondayOf(day) > last) return { date: day, shown: "outside", hours: [] };
    await this.#press({ op: "change" }, "page_changed", 32);
    const ready = (s: BookingState) => !s.days.some((d) => d.chosen) || s.hours.length > 0 || s.said.includes("noHours") || s.said.includes("hoursError");
    // Nothing on the page tells when LMS has asked for every day, so only a long quiet time counts.
    const settled = (week: string) => this.#bookingPage("calendar", (s) => s.week === week && ready(s), this.#options.settleMs);
    let week = mondayOf(first);
    let state = await settled(week);
    for (; week < mondayOf(day); state = await settled(week)) {
      await this.#press({ op: "week", after: week }, "page_changed", 33);
      week = addDays(week, 7);
    }
    const cell = () => state.days.find((d) => d.day === day);
    if (cell()?.open && !cell()!.chosen) {
      await this.#press({ op: "day", day }, "page_changed", 34);
      state = await settled(week);
      if (cell()?.open && !cell()!.chosen) throw new SaludError("page_changed", 35);
    }
    const now = cell();
    if (!now) throw new SaludError("page_changed", 36);
    if (state.said.includes("error") || state.said.includes("hoursError")) throw new SaludError("temporary");
    const hours = now.chosen ? state.hours.map((h) => h.time) : [];
    return { date: day, shown: hours.length ? "hours" : now.chosen ? "none" : "closed", hours };
  }

  /** Takes one hour of the day chosen in the calendar back to the proposal. This sends nothing. Null if LMS then proposes another slot. */
  async #choose(reason: Reason, day: string, time: string, choosing: Choosing): Promise<{ proposal: Proposal; notices: string[]; shown: string } | null> {
    await this.#press({ op: "hour", day, time }, "page_changed", 37);
    await this.#bookingPage("calendar", (s) => s.days.some((d) => d.chosen && d.day === day) && s.hours.filter((h) => h.chosen).map((h) => h.time).join() === time);
    choosing();
    await this.#press({ op: "choose", day, time }, "page_changed", 38);
    const chosen = await this.#proposal(reason);
    return chosen.proposal.date === day && chosen.proposal.time === time ? chosen : null;
  }

  /**
   * Presses LMS's last button, once, under exactly the slot that "booking" left on screen, and waits until LMS has gone on. Only the agenda tells whether the visit is booked.
   * "other": it did not press, because something else is on screen. That is the person's, and stays. Null: LMS did not say how it ended.
   * On the older site, "waits": it did not press, because the patient must still write why they want the visit. "asks": the site shows a question or a message, or still the same page.
   * "words": why the patient wants the visit, for the box of the older site.
   * Calls "pressed" as soon as the button was pressed or may have been. An error can come before that and after it.
   */
  async send(expected: Person, pressed: () => void, words?: string): Promise<"confirmed" | "refused" | "other" | "waits" | "no box" | "asks" | null> {
    const shown = this.#ready;
    this.#ready = undefined;
    let gone = false;
    const note = () => { gone = true; pressed(); };
    try {
      if (!(await this.#alone())) return "other"; // That tab can have sent it already.
      return await (this.#site ? this.#olderSend(expected, shown, note, words) : this.#newSend(expected, shown, note, words));
    } finally {
      if (!gone) this.#ready = shown; // It is still there, so it can still be sent or dropped.
    }
  }

  /** The same slot can have been sent from another tab of LMS. A report that the tool opened there is no page of LMS. */
  async #alone(): Promise<boolean> {
    return (await this.#tabs()).every((t) => [this.#home, this.#site].includes(t.id) || t.place === "other");
  }

  async #newSend(expected: Person, shown: string | undefined, pressed: () => void, words: string | undefined): Promise<"confirmed" | "refused" | "other" | "no box" | null> {
    try {
      const now = await this.#once<BookingState>({ op: "booking" });
      if (!shown || !now || shownOf(now) !== shown) return "other";
      if (words !== undefined) return now.pressed ? "other" : "no box";
      await this.#check(expected);
      if (this.cancelled) throw new SaludError("cancelled");
    } catch (error) {
      if (await this.#away(error)) pressed();
      throw error;
    }
    // No answer is no "no".
    if ((await this.#once<{ pressed: boolean }>({ op: "send", shown }).catch(() => undefined))?.pressed === false) return "other";
    pressed();
    const unchanged = steady();
    const { where } = await this.#until<BookingState>({ op: "booking" }, (s) => {
      const still = unchanged(s);
      if (s.captcha || (s.dialog && still > 1_500)) throw new SaludError("blocked");
      return !s.busy && !s.dialog && still >= this.#options.settleMs && (s.where !== "proposal" || s.said.includes("error"));
    }, () => new SaludError("still_sending"), this.#options.agendaMs);
    return where === "confirmed" || where === "refused" ? where : null;
  }

  async #olderSend(expected: Person, shown: string | undefined, pressed: () => void, words: string | undefined): Promise<"refused" | "other" | "waits" | "no box" | "asks" | null> {
    const person = expected.name;
    await this.#use(this.#site);
    const now = await this.#once<OlderState>({ op: "older", person });
    if (!shown || !now) return "other";
    if (this.cancelled) throw new SaludError("cancelled");
    if (words !== undefined) {
      await this.#once({ op: "older.write", person, want: words });
      // The site can need a moment to turn its last button on. "older.send" says whether it did, and whether the box holds exactly these words.
      await this.#until<OlderState>({ op: "older", person }, (s) => s.send === "on" && !s.busy, () => new SaludError("temporary"), this.#options.settleMs).catch((error: unknown) => { if (codeOf(error) !== "temporary") throw error; });
    }
    const sent = await this.#once<{ pressed: boolean; waits?: boolean }>({ op: "older.send", person, want: shown, ...(words === undefined ? {} : { words }) }).catch(() => undefined);
    // Not everything unpressed is surely unsent: the person can have sent it, and that site shows its next page. Only "waits" is sure.
    if (sent?.pressed === false) return !sent.waits ? "other" : words !== undefined && now.text === null ? "no box" : "waits";
    pressed(); // Or perhaps: no answer is no "no".
    const unchanged = steady();
    try {
      const s = await this.#until<OlderState>({ op: "older", person }, (now) => !now.busy && unchanged(now) >= this.#options.settleMs, () => new SaludError("still_sending"), this.#options.agendaMs);
      return s.popup || s.month !== null ? "asks" : null;
    } catch (error) {
      if (codeOf(error) === "temporary" && (await this.#place()) === "site closed") return "refused";
      throw error;
    }
  }

  /** The person decided against the slot that "booking" left on screen. True only if nobody has pressed LMS's last button. Then nobody can any more, and the page is left. "exactly": only if the page still shows that slot, and nothing that the person wrote. */
  async drop(expected: Person, exactly: boolean): Promise<boolean> {
    const shown = this.#ready;
    const alone = await this.#alone();
    if (this.#site) {
      await this.#use(this.#site);
      const left = alone && shown !== undefined && (await this.#once<{ dropped?: boolean }>({ op: "older.drop", person: expected.name, ...(exactly ? { want: shown } : {}) }))?.dropped === true;
      if (left) await this.#leaveSite();
      return left;
    }
    const dropped = alone && shown !== undefined && (await this.#once<{ dropped?: boolean }>({ op: "drop", shown }))?.dropped === true;
    if (dropped) await this.#away(undefined);
    return dropped;
  }

  /** What the agenda shows at that day and hour, after the person had the window. Null: nothing, which does not mean that nothing is booked. */
  async visitAt(day: string, time: string, expected: Person): Promise<string[] | null> {
    if (this.#older) {
      // LMS's agenda can leave out these visits. The site's own list has them.
      const found = (await this.#olderVisits(expected, await this.#enter(expected))).find((v) => v.at === `${day} ${time}`);
      await (found ? this.#leaveSite() : this.showWindow()); // The person looks for it in that list.
      return found?.lines ?? null;
    }
    return (await this.agenda(expected, false, "person")).visits.find((v) => visitTime(v[0]!) === `${day} ${time}`) ?? null;
  }

  /** The upcoming visits as the list shows them. None is opened, so one that is not understood does not hide the others. "older": also those on the older booking site. */
  async agenda(expected: Person, older: boolean, reader: Reader): Promise<Agenda> {
    await this.#visit("appointments", expected);
    const { cards, pager } = await this.#list("appointments");
    await this.#check(expected);
    const result = { person: expected, visits: cards.map((c) => [c.name, ...[...c.before, ...c.after].filter(Boolean)]), whole: !pager };
    if (!older) return { ...result, site: null };
    try {
      const site = await this.#olderVisits(expected, await this.#enter(expected));
      await (site.length || reader === "ai" ? this.#leaveSite() : this.showWindow()); // The person looks at that list.
      return { ...result, site: site.map((v) => v.lines) };
    } catch (error) {
      if (NO_LOOK.includes(codeOf(error)) && codeOf(error) !== "still_sending") throw error;
      // Whatever else that site shows, or if the centre has left it by now: the person must still be able to say what became of the visit.
      await this.showWindow();
      return { ...result, site: "unread" };
    }
  }

  /** Whether the older booking site still sends a visit, or asks something about it. */
  async sending(): Promise<boolean> {
    if (!this.#site) return false;
    await this.#use(this.#site);
    const s = await this.#once<OlderState>({ op: "older", person: "" }).catch(() => undefined);
    return Boolean(s?.pressed && (s.busy || s.popup || s.month !== null));
  }

  /** Whether a slot or a request is on screen that nobody has sent. Only the person may take it away. While LMS may be sending one, this waits. */
  async unsent(): Promise<boolean> {
    if (this.#site) {
      this.#tab = this.#site;
      const s = await this.#once<OlderState>({ op: "older", person: "" }).catch(() => undefined);
      if ((await this.#place()) === "closed") this.#site = undefined;
      await this.release();
      // Where the tool prepared a visit, also while the hours of another day load. On any other page only what the person chose or wrote.
      return Boolean(s && !s.pressed && ((s.pressed === false && this.#ready !== undefined) || (s.month !== null && s.hour !== null) || s.text === "written"));
    }
    const unchanged = steady();
    const ended = (s: BookingState) => ["error", "none", "unavailable"].some((m) => s.said.includes(m));
    const { where, kind } = await this.#until<BookingState>({ op: "booking" }, (s) => !["proposal", "calendar", "confirmed", "unknown"].includes(s.where)
      || (!s.busy && (s.where !== "proposal" || s.kind !== null || ended(s)) && unchanged(s) >= this.#options.settleMs), (last) => new SaludError(last?.pressed ? "still_sending" : "temporary"), this.#options.agendaMs);
    return where === "calendar" || kind !== null;
  }

  /**
   * After an error, takes a booking page off the screen, also if the command was cancelled, so without any wait that would stop for that.
   * What blocks stays: the person must see it. What the person has sent meanwhile stays too, and then this returns true.
   */
  async #away(error: unknown): Promise<boolean> {
    try {
      const now = await Promise.race([this.#once<BookingState>({ op: "booking" }).catch(() => undefined), sleep(2_000).then(() => undefined)]);
      if (now?.pressed) return true;
      if (codeOf(error) === "blocked" || (await this.#place()) !== "lms") return false;
      await this.#attach();
      await this.#chrome.send("Page.navigate", { url: "about:blank" }, this.#session); // Leaves at once, also when LMS does not answer.
      await this.#chrome.send("Page.navigate", { url: `${this.#options.origin}/v2${LABELS.appointments.path}` }, this.#session);
      this.#world = undefined;
    } catch { /* The error that brought it here is the one to tell. */ }
    return false;
  }

  /** Goes back to the list of reasons with LMS's own buttons. What was read stays true if this fails, so it only says so. */
  async #leave(): Promise<boolean> {
    try {
      for (let i = 0; i < 8; i++) {
        const unchanged = steady();
        const { where, dialog, pressed } = await this.#until<BookingState>({ op: "booking" }, (s) => unchanged(s) >= 600 && !s.busy, () => new SaludError("temporary"), this.#options.agendaMs);
        if (pressed) break; // The person has sent what was on screen.
        if (where === "list" && !dialog) return true;
        if (!(await this.#once<{ pressed: boolean }>({ op: "leave" }))?.pressed) break;
      }
    } catch (error) {
      if (this.cancelled) throw error;
    }
    await this.showWindow();
    return false;
  }

  /** "whole": everything that LMS asks for separately is there. The rest may still be on its way, so until then the page must stay the same for longer. */
  async #detail(screen: ItemScreen, ready: (state: DetailState) => boolean, whole?: (state: DetailState) => boolean): Promise<DetailState> {
    const unchanged = steady();
    return this.#until<DetailState>({ op: "detail", screen }, (s) => {
      if (s.expired) throw new SaludError("session_expired");
      if (s.error) throw new SaludError("temporary");
      const still = unchanged(s);
      return s.onPath && !s.busy && ready(s) && (!whole || still >= (whole(s) ? 600 : this.#options.settleMs));
    }, (last) => new SaludError(!last || last.busy ? "temporary" : "page_changed", 39));
  }

  async #medication(card: Card): Promise<Medication> {
    const has = (s: DetailState) => Boolean(s.blocks.what && s.blocks.how && s.blocks.prescriber);
    // Opening a block is the only thing pressed on this page.
    let state = await this.#detail("meds", has);
    const closed = () => Object.values(state.blocks).some((b) => !b.open);
    for (let i = 0; i < 12; i++) {
      if (!closed()) state = await this.#detail("meds", has, (s) => Boolean(s.blocks.dispensing));
      if (!closed()) break;
      await this.#once({ op: "expand" });
      await sleep(150);
      state = await this.#detail("meds", has);
    }
    if (Object.values(state.blocks).some((b) => !b.rows.length)) throw new SaludError("page_changed", 40);
    const unnamed = LABELS.meds.unnamed.some((l) => same(l, card.name));
    if (!unnamed && !same(state.title, card.name)) throw new SaludError("page_changed", 41);

    const notFound: string[] = [];
    const get = (field: string, block: string, labels: string[]) => pick(state.blocks[block]?.rows ?? [], labels, field, notFound);
    const R = LABELS.medRows;
    // The badge above the name. Its words come from the health service, so there is no list to compare them with.
    const availability = card.before.length === 1 ? card.before[0] : null;
    if (!availability) notFound.push("availability");
    return {
      name: card.name,
      asNeeded: card.section === "asNeeded",
      activeIngredient: get("activeIngredient", "what", R.activeIngredient),
      doseAndFrequency: get("doseAndFrequency", "how", R.doseAndFrequency),
      mealDoses: (state.blocks.how?.meals ?? []).map(([meal, dose]) => ({ meal, dose })),
      route: get("route", "how", R.route),
      duration: get("duration", "what", R.duration),
      validity: get("validity", "what", R.validity),
      comments: get("comments", "how", R.comments),
      prescriber: {
        name: get("prescriber.name", "prescriber", R.prescriberName),
        specialty: get("prescriber.specialty", "prescriber", R.prescriberSpecialty),
        centre: get("prescriber.centre", "prescriber", R.prescriberCentre),
      },
      lastDispensing: {
        product: get("lastDispensing.product", "dispensing", R.dispensedProduct),
        date: get("lastDispensing.date", "dispensing", R.dispensedDate),
        place: get("lastDispensing.place", "dispensing", R.dispensedPlace),
      },
      availability: availability || null,
      moreInWindow: state.more || card.after.length > 1, // The card has one line under the name, its validity.
      notices: state.alerts,
      notFound,
    };
  }

  async #appointment(card: Card): Promise<Appointment> {
    const R = LABELS.appointmentRows;
    const state = await this.#detail("appointments", (s) => s.ready && [R.date, R.time].every((labels) => s.rows.some(([label]) => labels.some((l) => sameLabel(l, label)))),
      () => false); // LMS asks for the address and the document separately, and nothing tells when both have ended.
    const notFound: string[] = [];
    const get = (field: string, labels: string[], rows = state.rows) => pick(rows, labels, field, notFound);
    const date = get("date", R.date);
    const time = get("time", R.time);
    // The card reads "date · time". If the opened visit does not agree, it is not the visit we asked for.
    if (card.name ? !(same(card.name, `${date} · ${time}`) || card.name.startsWith(`${date} · ${time?.split(" ")[0]}`)) : date) throw new SaludError("page_changed", 42);
    const places = state.rows.filter(([label]) => LABELS.appointmentPlace.some((l) => sameLabel(l, label)));
    const place = places.length === 1 ? places[0]! : null;
    if (!place) notFound.push("place");
    const modality = state.modality.join(" ") || null;
    if (!modality) notFound.push("modality");
    const type = LABELS.appointmentUntitled.some((l) => sameLabel(l, state.title)) ? null : state.title || null;
    if (!type) notFound.push("type");
    // Of the lines on the card, only its place can read differently on the opened visit.
    const service = get("service", R.service);
    const professional = get("professional", R.professional);
    const unseen = [...card.before, ...card.after].filter((l) => l && ![modality, state.title, service, professional].some((v) => v && same(v, l)));
    return {
      date, time, type, modality,
      centre: get("centre", LABELS.appointmentCentre, state.contact),
      place: place ? { label: place[0], value: place[1] } : null,
      service, professional,
      notes: get("notes", R.notes),
      moreInWindow: state.more || unseen.length > ((place && place[1] !== "-") || unseen.some((l) => /^La visita (es farà|se hará) /.test(l)) ? 1 : 0),
      notices: state.alerts,
      notFound,
    };
  }

  /** Structure only. See "shape" in agent.ts: nothing but list positions ever leaves the page. */
  async inspect(what: Inspection): Promise<Outline> {
    const shape = async (menuOnly = false) => {
      return (await this.#until<unknown>({ op: "inspect", menuOnly, labels: this.#tab === this.#home ? PLAIN_LABELS : INSPECT_LABELS, careLabels: CARE_LABELS, tags: INSPECT_TAGS, roles: INSPECT_ROLES }, (s) => {
        if ((s as { telling?: boolean }).telling) throw new SaludError("telling_page");
        return isShape(s);
      }, () => new SaludError("temporary"))) as Shape;
    };
    if (what === "page") {
      const [site, ...more] = (await this.#tabs()).filter((t) => t.place === "site");
      if (site && !more.length) await this.#use(site.id);
      else await this.findTab(); // The user may have moved to another tab and closed the first.
      await this.#settle({ needsHeader: false });
      return { menu: null, list: await shape(), detail: null }; // Nothing is pressed here, not even the profile menu.
    }
    const linked = what in LABELS.links ? (what as LinkedPage) : null;
    const { path } = LABELS[linked ? LABELS.links[linked].from : (what as Exclude<typeof what, LinkedPage>)];
    await this.#goTo(path);
    await this.#settle();
    if (linked) {
      if (linked === "booking") await this.#toBooking();
      else if (linked === "notifications") await this.#toNotifications();
      else if (!(await this.#follow(linked))) throw new SaludError("no_link");
      await this.#settle({ from: path });
    }
    // The new screens are shown as they open. Pressing a notification would mark it as read.
    if (what !== "meds" && what !== "appointments" && what !== "reports") return { menu: null, list: await shape(), detail: null };
    let menu: Shape | null = null;
    if ((await this.#once<{ pressed: boolean }>({ op: "person.open" }))?.pressed) {
      await sleep(500);
      menu = await shape(true);
      await this.#once({ op: "person.close" });
      await sleep(500);
    }
    const list = await shape();
    if (what === "reports") return { menu, list, detail: null }; // Its only buttons save a file.
    const opened = await this.#once<{ pressed: boolean }>({ op: "inspect.open", screen: what });
    if (!opened?.pressed) return { menu, list, detail: null };
    await this.#settle();
    if (what === "meds") for (let i = 0; i < 4; i++) { await this.#once({ op: "expand" }); await sleep(300); }
    return { menu, list, detail: await shape() };
  }

  /** For inspect, which must also work on pages nobody has described yet: wait until the page stops changing. */
  async #settle({ needsHeader = true, from }: { needsHeader?: boolean; from?: string } = {}): Promise<void> {
    const unchanged = steady();
    await this.#until<Stillness>({ op: "still", from }, (s) => {
      if (s.expired) throw new SaludError("session_expired");
      if (s.captcha) throw new SaludError("blocked");
      const still = unchanged(s);
      return s.left && (s.header || !needsHeader) && !s.busy && still > this.#options.settleMs;
    }, (last) => new SaludError(needsHeader && last && !last.header ? "blocked" : "temporary"), 2 * this.#options.loadMs); // Past appointments alone can take over 30 seconds.
  }

  /** Presses LMS's own logout and accepts its question. Returns whether LMS then said the session is closed. */
  async logOut(): Promise<boolean> {
    try {
      await this.#press({ op: "person.open", despiteDialog: true }, "person_unclear");
      await this.#press({ op: "logout" }, "page_changed", 43);
      let accepted = false;
      let atLogin = false;
      for (const end = Date.now() + 2 * this.#options.detourMs; Date.now() < end && !this.cancelled; await sleep(100)) {
        // LMS's login host ends the session and only then sends the browser back. Without that, a signed-out
        // page may only mean that LMS forgot the login on this side.
        const place = await this.#place();
        if (place === "logged out" || (atLogin && place === "signed out")) return true;
        atLogin ||= place === "login";
        if (accepted) continue;
        accepted = (await this.#once<{ pressed: boolean }>({ op: "logout.confirm" }))?.pressed ?? false;
        if (accepted) await this.release();
      }
    } catch { /* Chrome is closed next in any case. */ }
    return false;
  }
}

const MAX_PDF = 20_000_000;
/** How far after the week LMS opens its calendar with a given day may be. */
const WEEKS_AHEAD = 4;
/** The same for the older site, which opens its calendar at the month of the first free day and has slots for about 30 days. */
const OLDER_MONTHS_AHEAD = 2;
const isOld = (s: BookingState) => s.where === "list" && LABELS.booking.oldTitle.some((l) => same(l, s.title));

/** Tells how long the answers have been the same. */
function steady(): (state: object) => number {
  let held = "";
  let since = 0;
  return (state) => {
    const now = JSON.stringify(state);
    if (now !== held) { held = now; since = Date.now(); }
    return Date.now() - since;
  };
}

const MONTHS = [
  ["gener", "enero"], ["febrer", "febrero"], ["març", "marzo"], ["abril"], ["maig", "mayo"], ["juny", "junio"], ["juliol", "julio"], ["agost", "agosto"],
  ["setembre", "septiembre"], ["octubre"], ["novembre", "noviembre"], ["desembre", "diciembre"],
];
/** A page of the older site for whoever mends this tool. It gives no word of that page but those of the tool's own list. It must not tell that the patient has a visit, nor for what: so less of the list of visits, and of the first page behind a reason, which can say that there is one already. Nor which reason was chosen: so nothing of the box, which some of them do not have. */
export function seenOf(s: OlderState, check: number, found?: OlderWords): string {
  const facts: (keyof OlderState)[] = check === 16 ? ["busy", "blank", "popup", "frame", "link"] : check === 17 ? ["person", "title", "odd"] : check === 19 ? ["busy", "blank", "popup", "frame", "odd"]
    : ["busy", "blank", "popup", "frame", "known", "link", "reasons", "person", "centre", "month", "next", "days", "chosen", "hours", "hour", "stale", "strange", "send", "odd"];
  const yes = (v: unknown) => (v === null || v === false || (Array.isArray(v) && !v.length) ? "no" : "yes");
  const rows = [...new Set(found?.words.map((row) => `[${row.map((at) => OLDER_WORDS[at] ?? "…").join(" ")}]`))].join(" ") || "none";
  return `check ${check}: ${facts.map((name) => `${name} ${yes(s[name])}`).join(", ")}${found ? `, hidden ${yes(found.hidden)}\nwords: ${found.held ? "left out, because a day or an hour is on that page" : `${rows}; lines with other words: ${!found.more ? "none" : found.more > 5 ? "more than 5" : "1 to 5"}`}` : ""}`;
}

/** "Dimecres 13 de gener, 2027" as 2027-01-13. Null if it is anything else, or a day that does not exist. */
export function toDay(text: string): string | null {
  const [, day, month, year] = /^\p{L}+ (\d{1,2}) (?:de |d['\u2019])(\p{L}+), (\d{4})$/u.exec(text.trim()) ?? [];
  const at = MONTHS.findIndex((names) => names.includes(month?.toLowerCase() ?? ""));
  if (at === -1) return null;
  const iso = `${year}-${String(at + 1).padStart(2, "0")}-${day!.padStart(2, "0")}`;
  return addDays(iso, 0) === iso ? iso : null;
}
/** "gener 2027", the title of the older site's calendar, as "2027-01". */
function monthOf({ month }: OlderState): string {
  const first = toDay(`x 1 de ${month?.replace(/ (\d{4})$/, ", $1")}`);
  if (!first) throw new SaludError("page_changed", 44);
  return first.slice(0, 7);
}
/** The commands take no day of a weekend. */
const weekdays = ({ days }: OlderState) => days.filter((day) => new Date(day).getUTCDay() % 6);
/** "Dimecres, 22 de setembre de 2021 a les 11:30 h", as the older site writes it, as "2021-09-22 11:30". */
export function olderTime(text: string): string | null {
  const [, day, month, year, hour, minute] = /^\p{L}+,? (\d{1,2}) (?:de |d['\u2019])(\p{L}+) del? (\d{4}),? a (?:les|la|las) (\d{1,2}):(\d{2})/iu.exec(text) ?? [];
  const date = hour && toDay(`x ${day} de ${month}, ${year}`);
  return date ? `${date} ${hour.padStart(2, "0")}:${minute}` : null;
}
/** "Dilluns 5 de maig, 2031 · 08:15h" as "2031-05-05 08:15". Null for a visit without a date or an hour. */
function visitTime(name: string): string | null {
  const [date, time] = name.split(" · ");
  if (!date) return null;
  const day = toDay(date);
  if (!day) throw new SaludError("page_changed", 45);
  const hour = /^\d{2}:\d{2}/.exec(time ?? "")?.[0];
  return hour ? `${day} ${hour}` : null;
}
const addDays = (day: string, days: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
};
const mondayOf = (day: string) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

const isFilter = (s: string) => LABELS.filter.some((l) => s.startsWith(l));

/** The dates LMS says it searched. */
function periodOf(list: ListState): { from: string; to: string } | null {
  const dates = list.notices.find(isFilter)?.match(/\d{2}\/\d{2}\/\d{4}/g) ?? [];
  return dates.length === 2 ? { from: dates[0]!, to: dates[1]! } : null;
}

const sameList = (s: ListState) => JSON.stringify([s.cards, s.page]);

/** LMS's calendar has no weekends. The Friday before loses nothing. */
function weekday(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  while (date.getUTCDay() % 6 === 0) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function toFinished(card: Card): Finished {
  const mark = LABELS["previous-meds"].ended.find((l) => card.after[0]?.startsWith(l));
  if (!mark || card.after.length !== 1 || card.before.length) throw new SaludError("page_changed", 46);
  const endDate = card.after[0]!.slice(mark.length).trim() || null;
  return { name: card.name || null, endDate, notFound: [...(card.name ? [] : ["name"]), ...(endDate ? [] : ["endDate"])] };
}

function toPastVisit(card: Card): PastVisit {
  const [date, time, ...more] = card.name.split(" · ");
  if (more.length || card.before.length > 1 || card.titles!.length > 1) throw new SaludError("page_changed", 47);
  const visit = { date: date || null, time: time || null, type: card.titles![0] || null, modality: card.before[0] || null, lines: card.after.filter(Boolean) };
  return { ...visit, notFound: Object.entries(visit).flatMap(([field, value]) => (value?.length ? [] : [field])) };
}

function toDiagnosis(card: Card, screen: "diagnoses" | "past-diagnoses"): Diagnosis {
  const mark = LABELS[screen].dated.find((l) => card.before[0]?.startsWith(l));
  if (!mark || card.before.length !== 1 || card.after.length) throw new SaludError("page_changed", 58);
  const date = card.before[0]!.slice(mark.length).trim() || null;
  return { name: card.name || null, active: screen === "diagnoses", date, notFound: [...(card.name ? [] : ["name"]), ...(date ? [] : ["date"])] };
}

function toWaiting(card: Card): Waiting {
  const L = LABELS["waiting-lists"];
  const guide = card.before.flatMap((l) => L.guideDate.filter((g) => l.startsWith(`${g}:`)).map((g) => l.slice(g.length + 1).trim()));
  const others = card.before.filter((l) => !L.guideDate.some((g) => l.startsWith(`${g}:`)));
  const rows = (card.rows ?? []).filter(([label]) => !L.otherRows.some((l) => same(l, label)));
  const keys = Object.keys(L.rows) as (keyof typeof L.rows)[];
  const found = rows.map(([label, value]) => [keys.find((key) => L.rows[key].some((l) => same(l, label.replace(/[‘’]/g, "'")))), value] as const);
  if (!card.rows || guide.length > 1 || others.length > 1 || card.after.length > 2 || found.some(([key]) => !key) || new Set(found.map(([key]) => key)).size !== found.length) throw new SaludError("page_changed", 59);
  const value = (key: keyof typeof L.rows) => found.find(([k]) => k === key)?.[1] || null;
  // For a number or a state that it does not have, LMS's page writes "undefined dies", "NaN dies", "dies" or "Estat {DD/MM/AAAA}".
  const counted = (key: keyof typeof L.rows) => { const text = value(key); return text && /^\d/.test(text) ? text : null; };
  const waiting = { name: card.name || null, status: others[0]?.includes("{") ? null : others[0] || null, guideDate: guide[0] || null, about: card.after.filter(Boolean), includedOn: counted("includedOn"), intervention: value("intervention"), longestWait: counted("longestWait"), averageWait: counted("averageWait"), sentFrom: value("sentFrom") };
  // Most lists have no guide date, and most people are not sent on from another centre: then there is no such row at all. Of the kind and the centre, LMS leaves out the one that it does not have.
  return { ...waiting, notFound: Object.entries(waiting).flatMap(([field, v]) => ((field === "about" ? v?.length === 2 : v) || field === "guideDate" || (field === "sentFrom" && !found.some(([key]) => key === "sentFrom")) ? [] : [field])) };
}

function toNotification(card: Card): Notification {
  const [date] = card.before as [string];
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(date)) throw new SaludError("page_changed", 48);
  const [body, link] = card.after as [string, string?];
  const notFound = Object.entries({ title: card.name, body, linkText: link }).flatMap(([field, value]) => (value === "" ? [field] : []));
  return { date, title: card.name || null, body: body || null, unread: card.section === "unread", linkText: link || null, notFound };
}

function toReport(card: Card, number: number): Report {
  const notFound: string[] = [];
  const get = (field: string, value: string | undefined) => value || (notFound.push(field), null);
  const [place, ...files] = card.after;
  return { number, date: get("date", card.before[0]), title: get("title", card.name), centreAndService: get("centreAndService", place), pdf: files.includes("pdf"), image: files.includes("image"), notFound };
}

const sameLabel = (a: string, b: string) => {
  const norm = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
  return norm(a) === norm(b);
};

/** The value beside a label. Missing or repeated labels are reported as not found, never guessed. */
function pick(rows: Row[], labels: string[], field: string, notFound: string[]): string | null {
  const hits = rows.filter(([label]) => labels.some((l) => sameLabel(l, label)));
  if (hits.length === 1 && hits[0]![1]) return hits[0]![1];
  notFound.push(field);
  return null;
}

/** Refuses anything that is not purely numbers in the expected ranges. */
export function isShape(value: unknown): value is Shape {
  if (!Array.isArray(value) || value.length !== 6) return false;
  const [tag, role, label, text, frame, kids] = value;
  const index = (n: unknown, size: number) => Number.isInteger(n) && (n as number) >= -2 && (n as number) < size;
  return index(tag, INSPECT_TAGS.length) && index(role, INSPECT_ROLES.length) && index(label, INSPECT_LABELS.length) && index(text, INSPECT_LABELS.length) &&
    index(frame, 5) && Array.isArray(kids) && kids.every(isShape);
}
