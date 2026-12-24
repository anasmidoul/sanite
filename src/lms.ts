import { agent, type Card, type DetailState, type ListState, type Query, type Row, type Shape } from "./agent.ts";
import { type Chrome, ProtocolError } from "./chrome.ts";
import type { Options } from "./config.ts";
import { SaludError } from "./errors.ts";
import { INSPECT_LABELS, INSPECT_ROLES, INSPECT_TAGS, LABELS, type Screen } from "./labels.ts";

export interface Person { account: string; name: string }

export interface Medication {
  name: string; asNeeded: boolean; activeIngredient: string | null; doseAndFrequency: string | null;
  mealDoses: { meal: string; dose: string }[]; route: string | null; duration: string | null; validity: string | null; comments: string | null;
  prescriber: { name: string | null; specialty: string | null; centre: string | null };
  lastDispensing: { product: string | null; date: string | null; place: string | null };
  availability: string | null; notices: string[]; notFound: string[];
}

export interface Appointment {
  date: string | null; time: string | null; type: string | null; modality: string | null; centre: string | null;
  place: { label: string; value: string } | null; service: string | null; professional: string | null; notes: string | null;
  notices: string[]; notFound: string[];
}

export interface ReadResult {
  screen: Screen; readAt: string; person: Person; items: (Medication | Appointment)[]; allPagesRead: boolean; lmsNotices: string[];
}

export interface Outline { menu: Shape | null; list: Shape; detail: Shape | null }

type Place = "lms" | "chooser" | "login" | "queue" | "other" | "closed";

const LOGIN_PATHS = /^\/v2(\/(ajuda\/entrar|logout|password-help|autoregistre|registra-t|acces-homologada|login)(\/.*)?)?\/?$/;
const REFUSED_PATHS = /^\/v2\/(unauthorized|invalid)(\/|$)/;

/** Reduces an address to a word at once, so the address itself (which can hold a login code) goes no further. */
export function placeOf(address: string, options: Pick<Options, "origin" | "loginHosts" | "queueHosts">): Place {
  let url: URL;
  try { url = new URL(address); } catch { return "other"; }
  if (options.queueHosts.some((h) => url.host === h || url.host.endsWith(`.${h}`))) return "queue";
  if (options.loginHosts.includes(url.host)) return "login";
  if (url.origin !== options.origin) return "other";
  if (LOGIN_PATHS.test(url.pathname) || url.pathname === "/") return "login";
  if (/^\/v2\/triar-perfil\/?$/.test(url.pathname)) return "chooser";
  return url.pathname.startsWith("/v2/") && !REFUSED_PATHS.test(url.pathname) ? "lms" : "other";
}

const sleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });
const same = (a: string, b: string) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();

/** Drives the one tab the user logged in with. */
export class Lms {
  #chrome: Chrome;
  #options: Options;
  #tab: string | undefined;
  #session: string | undefined;
  #world: number | undefined;
  /** Set to stop the running command at its next step. */
  cancelled = false;

  constructor(chrome: Chrome, options: Options) {
    this.#chrome = chrome;
    this.#options = options;
  }

  /** First contact with the browser, only after the user pressed Enter. */
  async findTab(): Promise<void> {
    const { targetInfos } = await this.#chrome.send("Target.getTargets");
    const tabs = (targetInfos as { targetId: string; type: string; url: string }[]).filter((t) => t.type === "page").map((t) => ({ id: t.targetId, place: placeOf(t.url, this.#options) }));
    if (!tabs.length) throw new SaludError("session_closed");
    if (tabs.length > 1) throw new SaludError("several_tabs");
    const { id, place } = tabs[0]!;
    if (place !== "lms") {
      if (place === "queue" || place === "other") await this.showWindow(id);
      throw new SaludError(place === "queue" || place === "other" ? "blocked" : place === "chooser" ? "person_unclear" : "login_unfinished");
    }
    this.#tab = id;
  }

  async showWindow(tab = this.#tab): Promise<void> {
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

  /** Lets go of the tab. Between commands the tool is never attached. */
  async release(): Promise<void> {
    const sessionId = this.#session;
    this.#session = this.#world = undefined;
    if (sessionId) await this.#chrome.send("Target.detachFromTarget", { sessionId }).catch(() => {});
  }

  /** Runs one query in the page. Returns undefined if the page was moving. Call only when the tab is on LMS. */
  async #ask<T>(query: Query): Promise<T | undefined> {
    try {
      this.#session ??= (await this.#chrome.send("Target.attachToTarget", { targetId: this.#tab, flatten: true })).sessionId as string;
      this.#world ??= (await this.#chrome.send("Page.createIsolatedWorld", { frameId: this.#tab, worldName: "salud" }, this.#session)).executionContextId as number;
      const expression = `(${agent.toString()})(${JSON.stringify(query)},${JSON.stringify(LABELS)},${JSON.stringify(this.#options.origin)})`;
      const answer = await this.#chrome.send("Runtime.evaluate", { expression, contextId: this.#world, returnByValue: true }, this.#session);
      const value = answer.result?.value;
      if (!answer.exceptionDetails && value && !value.gone) return value as T;
    } catch (error) {
      if (!(error instanceof ProtocolError)) throw error;
    }
    this.#world = undefined;
    return undefined;
  }

  /** Repeats a query until "done" accepts the answer. Every step first checks where the tab is. */
  async #until<T>(query: Query, done: (state: T) => boolean, onTimeout: (last: T | undefined) => SaludError, limit = this.#options.loadMs): Promise<T> {
    const end = Date.now() + limit;
    let away: number | undefined;
    let last: T | undefined;
    for (;;) {
      if (this.cancelled) throw new SaludError("cancelled");
      const place = await this.#place();
      if (place === "closed") throw new SaludError("session_closed");
      if (place === "lms") {
        away = undefined;
        const state = await this.#ask<T>(query);
        if (state !== undefined) {
          last = state;
          if (done(state)) return state;
        }
      } else {
        await this.release();
        away ??= Date.now();
        if (place === "queue") throw new SaludError("blocked");
        // LMS may pass through its login host for a moment while it renews the session by itself.
        if (Date.now() - away > this.#options.detourMs) throw new SaludError(place === "login" ? "session_expired" : place === "chooser" ? "person_unclear" : "blocked");
      }
      if (Date.now() > end) throw onTimeout(last);
      await sleep(250);
    }
  }

  async #goTo(path: string): Promise<void> {
    await this.#until({ op: "person.read" }, () => true, () => new SaludError("temporary"));
    const { errorText } = await this.#chrome.send("Page.navigate", { url: `${this.#options.origin}/v2${path}` }, this.#session).catch((error: unknown) => {
      if (error instanceof ProtocolError) throw new SaludError("temporary");
      throw error;
    });
    this.#world = undefined;
    if (errorText) throw new SaludError("temporary");
  }

  async #press(query: Query, failure: "person_unclear" | "page_changed" | "temporary"): Promise<void> {
    await this.#until<{ pressed: boolean }>(query, (r) => r.pressed, () => new SaludError(failure), 10_000);
  }

  /** Whose record is open, as LMS's own profile menu says. */
  async person(): Promise<Person> {
    // A finished page without LMS's profile button is not a normal LMS page: a refusal, a notice or something new.
    await this.#until<{ pressed: boolean; loaded: boolean }>({ op: "person.open" }, (r) => r.pressed, (last) => new SaludError(last?.loaded ? "blocked" : "temporary"));
    const { names } = await this.#until<{ names: [string, string] | null }>({ op: "person.read" }, (r) => r.names !== null, () => new SaludError("person_unclear"), 10_000);
    await this.#press({ op: "person.close" }, "person_unclear");
    return { account: names![0], name: names![1] };
  }

  async #check(expected: Person): Promise<void> {
    const now = await this.person();
    if (now.account !== expected.account || now.name !== expected.name) throw new SaludError("person_changed");
  }

  /** Waits until the list has settled into cards or LMS's own empty message. Everything else is an error. */
  async #list(screen: Screen): Promise<ListState> {
    let held = "";
    let since = 0;
    const needed = (s: ListState) => (s.cards.length ? 600 : s.empty ? this.#options.emptyMs[screen] : 3_000);
    const state = await this.#until<ListState>({ op: "list", screen }, (s) => {
      if (s.expired) throw new SaludError("session_expired");
      if (s.captcha) throw new SaludError("blocked");
      const now = JSON.stringify(s);
      if (now !== held) { held = now; since = Date.now(); }
      if (!s.onPath || s.busy || !(s.error || s.odd || s.empty || s.cards.length || s.framed)) return false;
      return Date.now() - since >= needed(s);
    }, (last) => {
      if (!last || last.busy) return new SaludError("temporary");
      return new SaludError(!last.header || last.dialog ? "blocked" : "page_changed");
    }, this.#options.loadMs + this.#options.emptyMs[screen]);
    if (state.error) throw new SaludError("temporary");
    if (state.framed) throw new SaludError(state.cards.length || state.empty ? "page_changed" : "old_screen");
    if (state.odd || !state.titled) throw new SaludError("page_changed");
    return state;
  }

  async read(screen: Screen, expected: Person): Promise<ReadResult> {
    await this.#goTo(LABELS[screen].path);
    await this.#check(expected);
    const list = await this.#list(screen);
    const signature = JSON.stringify(list.cards);
    const items: ReadResult["items"] = [];
    for (const [index, card] of list.cards.entries()) {
      await this.#press({ op: "open", screen, index, signature }, "page_changed");
      items.push(screen === "meds" ? await this.#medication(card) : await this.#appointment(card));
      await this.#ask({ op: "back" });
      if (JSON.stringify((await this.#list(screen)).cards) !== signature) throw new SaludError("temporary");
    }
    await this.#check(expected);
    return { screen, readAt: new Date().toISOString(), person: expected, items, allPagesRead: !list.pager, lmsNotices: list.notices };
  }

  async #detail(screen: Screen, ready: (state: DetailState) => boolean): Promise<DetailState> {
    return this.#until<DetailState>({ op: "detail", screen }, (s) => {
      if (s.expired) throw new SaludError("session_expired");
      if (s.error) throw new SaludError("temporary");
      return s.onPath && !s.busy && ready(s);
    }, (last) => new SaludError(!last || last.busy ? "temporary" : "page_changed"));
  }

  async #medication(card: Card): Promise<Medication> {
    const has = (s: DetailState) => Boolean(s.blocks.what && s.blocks.how && s.blocks.prescriber);
    // Opening a block is the only thing pressed on this page.
    let state = await this.#detail("meds", has);
    for (let i = 0; Object.values(state.blocks).some((b) => !b.open) && i < 12; i++) {
      await this.#ask({ op: "expand" });
      await sleep(150);
      state = await this.#detail("meds", has);
    }
    if (Object.values(state.blocks).some((b) => !b.rows.length)) throw new SaludError("page_changed");
    const unnamed = LABELS.meds.unnamed.some((l) => same(l, card.name));
    if (!unnamed && !same(state.title, card.name)) throw new SaludError("page_changed");

    const notFound: string[] = [];
    const get = (field: string, block: string, labels: string[]) => pick(state.blocks[block]?.rows ?? [], labels, field, notFound);
    const R = LABELS.medRows;
    const [availability] = card.before;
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
      availability: availability ?? null,
      notices: state.alerts,
      notFound,
    };
  }

  async #appointment(card: Card): Promise<Appointment> {
    const R = LABELS.appointmentRows;
    const state = await this.#detail("appointments", (s) => s.ready && [R.date, R.time].every((labels) => s.rows.some(([label]) => labels.some((l) => sameLabel(l, label)))));
    const notFound: string[] = [];
    const get = (field: string, labels: string[], rows = state.rows) => pick(rows, labels, field, notFound);
    const date = get("date", R.date);
    const time = get("time", R.time);
    // The card reads "date · time". If the opened visit does not agree, it is not the visit we asked for.
    if (card.name && !(same(card.name, `${date} · ${time}`) || card.name.startsWith(`${date} · ${time?.split(" ")[0]}`))) throw new SaludError("page_changed");
    const place = state.rows.find(([label]) => LABELS.appointmentPlace.some((l) => sameLabel(l, label)));
    if (!place) notFound.push("place");
    const modality = state.modality.join(" ") || null;
    if (!modality) notFound.push("modality");
    if (!state.title) notFound.push("type");
    return {
      date, time, type: state.title || null, modality,
      centre: get("centre", LABELS.appointmentCentre, state.contact),
      place: place ? { label: place[0], value: place[1] } : null,
      service: get("service", R.service),
      professional: get("professional", R.professional),
      notes: get("notes", R.notes),
      notices: state.alerts,
      notFound,
    };
  }

  /** Structure only. See "shape" in agent.ts: nothing but list positions ever leaves the page. */
  async inspect(screen: Screen): Promise<Outline> {
    const shape = async (menuOnly = false) => {
      const value = await this.#ask<unknown>({ op: "inspect", menuOnly, labels: INSPECT_LABELS, tags: INSPECT_TAGS, roles: INSPECT_ROLES });
      if (!isShape(value)) throw new SaludError("temporary");
      return value;
    };
    await this.#goTo(LABELS[screen].path);
    const settled = () => this.#settle(screen);
    await settled();
    let menu: Shape | null = null;
    if ((await this.#ask<{ pressed: boolean }>({ op: "person.open" }))?.pressed) {
      await sleep(500);
      menu = await shape(true);
      await this.#ask({ op: "person.close" });
      await sleep(500);
    }
    const list = await shape();
    const opened = await this.#ask<{ pressed: boolean }>({ op: "inspect.open", screen });
    if (!opened?.pressed) return { menu, list, detail: null };
    await settled();
    if (screen === "meds") for (let i = 0; i < 4; i++) { await this.#ask({ op: "expand" }); await sleep(300); }
    return { menu, list, detail: await shape() };
  }

  /** For inspect, which must also work on pages nobody has described yet: wait until the page stops changing. */
  async #settle(screen: Screen): Promise<void> {
    let held = "";
    let since = Date.now();
    await this.#until<ListState>({ op: "list", screen }, (s) => {
      const now = JSON.stringify(s);
      if (now !== held) { held = now; since = Date.now(); }
      return s.header && !s.busy && Date.now() - since > this.#options.settleMs;
    }, (last) => new SaludError(last && !last.header ? "blocked" : "temporary"));
  }

  /** Presses LMS's own logout. Returns whether LMS then left the logged-in pages. */
  async logOut(): Promise<boolean> {
    try {
      await this.#press({ op: "person.open" }, "person_unclear");
      await this.#press({ op: "logout" }, "page_changed");
      await this.release();
      for (const end = Date.now() + this.#options.detourMs; Date.now() < end; ) {
        if (["login", "other"].includes(await this.#place())) return true;
        await sleep(250);
      }
    } catch { /* Chrome is closed next in any case. */ }
    return false;
  }
}

const sameLabel = (a: string, b: string) => {
  const norm = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
  return norm(a) === norm(b);
};

/** The value beside a label. Missing or repeated labels are reported as not found, never guessed. */
function pick(rows: Row[], labels: string[], field?: string, notFound?: string[]): string | null {
  const hits = rows.filter(([label]) => labels.some((l) => sameLabel(l, label)));
  if (hits.length === 1 && hits[0]![1]) return hits[0]![1];
  if (field) notFound?.push(field);
  return null;
}

/** Refuses anything that is not purely numbers in the expected ranges. */
export function isShape(value: unknown): value is Shape {
  if (!Array.isArray(value) || value.length !== 6) return false;
  const [tag, role, label, text, frame, kids] = value;
  const index = (n: unknown, size: number) => Number.isInteger(n) && (n as number) >= -2 && (n as number) < size;
  return index(tag, INSPECT_TAGS.length) && index(role, INSPECT_ROLES.length) && index(label, INSPECT_LABELS.length) && index(text, INSPECT_LABELS.length) &&
    index(frame, 3) && Array.isArray(kids) && kids.every(isShape);
}
