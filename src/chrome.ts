import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import type { Readable, Writable } from "node:stream";
import type { Options } from "./config.ts";
import { type ErrorCode, SaniteError } from "./errors.ts";
import type { Live } from "./live.ts";
import { openProxy } from "./proxy.ts";

/** Hides Chrome, as Cmd-H does. With "next" it does so when Chrome comes back by itself, once and within 50 seconds: a page can take that long to open its tab. The program that had the keyboard gets it back. It needs no permission, and looks at nothing but which program is in front. */
const HIDE = `ObjC.import("AppKit");
function run([pid, next]) {
  const chrome = $.NSRunningApplication.runningApplicationWithProcessIdentifier(Number(pid));
  if (chrome.isNil()) return;
  const front = () => $.NSWorkspace.sharedWorkspace.frontmostApplication;
  const pause = () => $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.03));
  let before = front();
  if (next) $.NSFileHandle.fileHandleWithStandardOutput.writeData($("ready").dataUsingEncoding($.NSUTF8StringEncoding));
  for (let end = Date.now() + (next ? 50000 : 500), found = false; Date.now() < end; pause()) {
    const now = front();
    if (now.processIdentifier !== Number(pid)) before = now; // The person can have gone on somewhere else.
    if (chrome.hidden) { if (next) continue; return; }
    chrome.hide;
    if (before.processIdentifier !== Number(pid)) before.activateWithOptions($.NSApplicationActivateIgnoringOtherApps);
    if (next && !found) { found = true; end = Date.now() + 1000; } // It can come back in two steps.
  }
}`;

/** On a server. Everything goes through the tool's own door, also what Chrome would send to this computer directly. What Chrome does by itself, and no page asked for, is off. */
const REMOTE = ["--proxy-bypass-list=<-loopback>", "--disable-background-networking", "--disable-component-update", "--disable-sync", "--disable-breakpad", "--password-store=basic", "--window-position=0,0", "--window-size=1280,1000"];

/** A minimal Chrome DevTools Protocol client over --remote-debugging-pipe: NUL-separated JSON. */
export class Chrome {
  readonly process: ChildProcess;
  readonly exited: Promise<void>;
  #next = 1;
  #waiting = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  #buffer: Buffer[] = [];
  #limit: number;
  #hider: ChildProcess | undefined;
  /** When each document last had no network request running. */
  readonly idle = new Map<string, number>();
  /** The network requests now running, by the number that Chrome gives them, and since when nothing changed there. Only counted if somebody turned that on. */
  readonly running = new Map<string, number>();
  lastRequest = 0;
  /** The files that pages saved, by the number that Chrome gives them. Undefined: still on its way. Null: stopped. Chrome also saves files of its own in that folder, and they are not here. */
  readonly files = new Map<string, string | null | undefined>();
  /** A question of the browser itself, such as "Are you sure?", that a page waits for. */
  dialog: { type: string; message: string } | undefined;
  onDialog: (() => void) | undefined;
  /** On a server: what shows the window to the person, and what it hears. True: that was for the person, and the tool does not know it, as on a Mac. */
  live: Live | undefined;
  onEvent: ((method: string, params: any, session?: string) => boolean) | undefined;
  /** The documents that came as the answer to a form. Asked for again, their address gives something else. */
  readonly posted = new Set<string>();

  private constructor(process: ChildProcess, limit: number) {
    this.process = process;
    this.#limit = limit;
    this.exited = new Promise((resolve) => process.once("exit", () => resolve()));
    const gone = () => this.#drop("session_closed");
    process.once("exit", gone);
    process.on("error", gone);
    this.#out.on("error", gone);
    this.#in.on("error", gone).on("data", (chunk: Buffer) => this.#receive(chunk));
  }

  get #out() { return this.process.stdio[3] as Writable; }
  get #in() { return this.process.stdio[4] as Readable; }

  /** Opens a visible window at the start page. Nothing is written to the pipe here. */
  static async launch(options: Options, session: string): Promise<Chrome> {
    const binary = options.chrome.find(existsSync);
    if (!binary) throw new SaniteError("chrome_missing");
    const profile = `${session}/profile`;
    const downloads = `${session}/downloads`;
    mkdirSync(`${profile}/Default`, { recursive: true, mode: 0o700 });
    mkdirSync(downloads, { mode: 0o700 });
    writeFileSync(`${profile}/Default/Preferences`, JSON.stringify({
      credentials_enable_service: false,
      // Without the second one Chrome asks before a third document, in a window that is out of sight.
      profile: { password_manager_enabled: false, default_content_setting_values: { automatic_downloads: 1 } },
      autofill: { profile_enabled: false, credit_card_enabled: false },
      download: { default_directory: downloads, prompt_for_download: false },
      savefile: { default_directory: downloads },
      translate: { enabled: false },
      ...(options.remote ? { webrtc: { ip_handling_policy: "disable_non_proxied_udp" } } : {}), // Video calls go around a proxy.
    }), { mode: 0o600 });
    const screen = options.remote && process.platform === "linux" ? await Chrome.#screen(`${session}/screen`) : undefined;
    const child = spawn(binary, [
      `--user-data-dir=${profile}`,
      "--remote-debugging-pipe",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-backgrounding-occluded-windows", // The terminal often covers the window while a page loads.
      ...(options.remote ? [`--proxy-server=http://127.0.0.1:${await openProxy(options.remote)}`, ...REMOTE] : []),
      ...options.chromeArgs,
      options.startUrl,
    ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], ...(screen ? { env: { ...process.env, HOME: session, DISPLAY: screen.name, XAUTHORITY: `${session}/screen` } } : {}) });
    if (screen) child.once("exit", () => screen.process.kill()).once("error", () => screen.process.kill());
    const chrome = new Chrome(child, options.loadMs);
    const early = await Promise.race([chrome.exited.then(() => true), new Promise<false>((r) => { setTimeout(r, 1000, false); }), new Promise<true>((r) => { child.once("error", () => r(true)); })]);
    if (early) throw new SaniteError("chrome_missing");
    return chrome;
  }

  /**
   * A server has no screen, so Chrome gets one of its own that exists only in memory. Without a window it would call itself "HeadlessChrome", and it should not have to say anything else than what it is. It ends with Chrome, also after a crash.
   * Only who can read "file" gets in: whoever reaches a screen sees it and can type on it. The file is one entry of Xauthority, for any address and any number: 65535, no address, no number, the name, the secret, each after its length.
   */
  static async #screen(file: string): Promise<{ name: string; process: ChildProcess }> {
    try { mkdirSync("/tmp/.X11-unix", { mode: 0o1777 }); } catch { /* it is there */ }
    const part = (bytes: Buffer) => Buffer.concat([Buffer.from([bytes.length >> 8, bytes.length & 255]), bytes]);
    writeFileSync(file, Buffer.concat([Buffer.from([255, 255, 0, 0, 0, 0]), part(Buffer.from("MIT-MAGIC-COOKIE-1")), part(randomBytes(16))]), { mode: 0o600 });
    const process = spawn("/usr/bin/Xvfb", ["-displayfd", "3", "-screen", "0", "1400x1100x24", "-nolisten", "tcp", "-nolisten", "local", "-auth", file, "-terminate"], { stdio: ["ignore", "ignore", "ignore", "pipe"] });
    const number = await new Promise<string>((resolve) => { let text = ""; process.once("error", () => resolve("")).once("exit", () => resolve("")); (process.stdio[3] as Readable).on("data", (d: Buffer) => { text += d; if (text.endsWith("\n")) resolve(text.trim()); }); });
    if (!number) throw new SaniteError("chrome_missing");
    return { name: `:${number}`, process };
  }

  /** Takes Chrome out of sight. "next": it is hidden now, and what follows can bring it back, such as a page that opens a tab. */
  async hide(next = false): Promise<void> {
    this.stopHiding();
    const hider = this.#hider = spawn("/usr/bin/osascript", ["-l", "JavaScript", "-e", HIDE, String(this.process.pid), ...(next ? ["next"] : [])], { stdio: ["ignore", "pipe", "ignore"] });
    // Without it Chrome is only in sight, so nothing waits for it for long.
    await new Promise<void>((resolve) => { hider.once("error", () => resolve()).once("exit", () => resolve()); hider.stdout!.once("data", () => resolve()); setTimeout(resolve, 2_000).unref(); });
  }

  stopHiding(): void { this.#hider?.kill(); }

  #drop(code: ErrorCode) {
    for (const { reject } of this.#waiting.values()) reject(new SaniteError(code));
    this.#waiting.clear();
  }

  /** Stops waiting for every answer still due. */
  abort() { this.#drop("cancelled"); }

  /** Chrome may never answer: a stalled server holds up "navigate", a dead page holds up "evaluate". */
  send(method: string, params: object = {}, sessionId?: string): Promise<any> {
    if (this.process.exitCode !== null || this.process.signalCode !== null) return Promise.reject(new SaniteError("session_closed"));
    const id = this.#next++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { if (this.#waiting.delete(id)) reject(new SaniteError("temporary")); }, this.#limit);
      this.#waiting.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); } });
      this.#out.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
    });
  }

  #receive(chunk: Buffer) {
    let from = 0;
    for (let end = chunk.indexOf(0); end !== -1; end = chunk.indexOf(0, from)) {
      const message = JSON.parse(Buffer.concat([...this.#buffer, chunk.subarray(from, end)]).toString());
      this.#buffer = [];
      from = end + 1;
      // Events are dropped, because their addresses could hold login codes. This one carries no address, and of the ones in #note only numbers, a time, whether a form was sent and the browser's own question are kept.
      if (message.method === "Page.lifecycleEvent" && message.params.name === "networkIdle") this.idle.set(message.params.loaderId, Date.now());
      if (message.method && !this.onEvent?.(message.method, message.params, message.sessionId)) this.#note(message.method, message.params);
      const waiter = this.#waiting.get(message.id);
      if (!waiter) continue;
      this.#waiting.delete(message.id);
      if (message.error) waiter.reject(new ProtocolError());
      else waiter.resolve(message.result);
    }
    if (from < chunk.length) this.#buffer.push(chunk.subarray(from));
  }

  #note(method: string | undefined, params: any) {
    if (method === "Network.requestWillBeSent" && /^(EventSource|WebSocket|Ping)$/.test(params.type)) return; // Lines that a page keeps open.
    if (method === "Network.requestWillBeSent" && params.type === "Document") { if (params.request.method === "POST") this.posted.add(params.frameId); else this.posted.delete(params.frameId); }
    if (method === "Network.requestWillBeSent") this.running.set(params.requestId, Date.now());
    else if (method === "Network.loadingFinished" || method === "Network.loadingFailed") this.running.delete(params.requestId);
    else if (method === "Browser.downloadWillBegin") { this.running.set(params.guid, Date.now()); this.files.set(params.guid, undefined); }
    else if (method === "Browser.downloadProgress") {
      if (params.state === "inProgress") return;
      this.running.delete(params.guid);
      this.files.set(params.guid, params.state === "completed" ? params.filePath : null);
    }
    else if (method === "Page.javascriptDialogOpening") {
      this.dialog = { type: params.type, message: params.message };
      this.onDialog?.();
      return;
    } else {
      if (method === "Page.javascriptDialogClosed") this.dialog = undefined;
      return;
    }
    this.lastRequest = Date.now();
  }

  /** Closing the pipe makes Chrome exit by itself. Signals are only the fallback. */
  async close(): Promise<void> {
    this.stopHiding();
    this.#out.destroy();
    this.#in.destroy();
    for (const signal of ["SIGTERM", "SIGKILL"] as const) {
      const done = await Promise.race([this.exited.then(() => true), new Promise<false>((r) => { setTimeout(r, 4000, false).unref(); })]);
      if (done) return;
      this.process.kill(signal);
    }
    await this.exited;
  }
}

/** Chrome refused a command, usually because the page moved on. Its own text is dropped: it could quote the page. */
export class ProtocolError extends Error {}
