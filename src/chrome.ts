import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import type { Readable, Writable } from "node:stream";
import type { Options } from "./config.ts";
import { type ErrorCode, SaludError } from "./errors.ts";

/** Waits until Chrome is the program in front, and then puts back the one that was there before. It needs no permission, and looks at nothing but which program is in front. */
const KEEP_KEYBOARD = `ObjC.import("AppKit");
function run([chrome]) {
  const front = () => $.NSWorkspace.sharedWorkspace.frontmostApplication;
  let before = front();
  $.NSFileHandle.fileHandleWithStandardOutput.writeData($("ready").dataUsingEncoding($.NSUTF8StringEncoding));
  for (const end = Date.now() + 10000; before.processIdentifier !== Number(chrome) && Date.now() < end;) {
    $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.05));
    if (front().processIdentifier === Number(chrome)) return before.activateWithOptions($.NSApplicationActivateIgnoringOtherApps);
    before = front(); // The person can have gone on somewhere else.
  }
}`;

/** A minimal Chrome DevTools Protocol client over --remote-debugging-pipe: NUL-separated JSON. */
export class Chrome {
  readonly process: ChildProcess;
  readonly exited: Promise<void>;
  #next = 1;
  #waiting = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  #buffer: Buffer[] = [];
  #limit: number;
  #keeper: ChildProcess | undefined;
  /** When each document last had no network request running. */
  readonly idle = new Map<string, number>();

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
    if (!binary) throw new SaludError("chrome_missing");
    const profile = `${session}/profile`;
    const downloads = `${session}/downloads`;
    mkdirSync(`${profile}/Default`, { recursive: true, mode: 0o700 });
    mkdirSync(downloads, { mode: 0o700 });
    writeFileSync(`${profile}/Default/Preferences`, JSON.stringify({
      credentials_enable_service: false,
      profile: { password_manager_enabled: false },
      autofill: { profile_enabled: false, credit_card_enabled: false },
      download: { default_directory: downloads, prompt_for_download: false },
      savefile: { default_directory: downloads },
      translate: { enabled: false },
    }), { mode: 0o600 });
    const child = spawn(binary, [
      `--user-data-dir=${profile}`,
      "--remote-debugging-pipe",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-backgrounding-occluded-windows", // The terminal often covers the window while a page loads.
      ...options.chromeArgs,
      options.startUrl,
    ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
    const chrome = new Chrome(child, options.loadMs);
    const early = await Promise.race([chrome.exited.then(() => true), new Promise<false>((r) => { setTimeout(r, 1000, false); }), new Promise<true>((r) => { child.once("error", () => r(true)); })]);
    if (early) throw new SaludError("chrome_missing");
    return chrome;
  }

  /** Chrome takes the keyboard when a page opens a tab and when a tab is called to the front. From now on, once and for 10 seconds, the program that has it now gets it back. */
  async keepKeyboard(): Promise<void> {
    this.letKeyboard();
    const keeper = this.#keeper = spawn("/usr/bin/osascript", ["-l", "JavaScript", "-e", KEEP_KEYBOARD, String(this.process.pid)], { stdio: ["ignore", "pipe", "ignore"] });
    // Without it only the keyboard is lost, so nothing waits for it for long.
    await new Promise<void>((resolve) => { keeper.once("error", () => resolve()).once("exit", () => resolve()); keeper.stdout!.once("data", () => resolve()); setTimeout(resolve, 2_000).unref(); });
  }

  letKeyboard(): void { this.#keeper?.kill(); }

  #drop(code: ErrorCode) {
    for (const { reject } of this.#waiting.values()) reject(new SaludError(code));
    this.#waiting.clear();
  }

  /** Stops waiting for every answer still due. */
  abort() { this.#drop("cancelled"); }

  /** Chrome may never answer: a stalled server holds up "navigate", a dead page holds up "evaluate". */
  send(method: string, params: object = {}, sessionId?: string): Promise<any> {
    if (this.process.exitCode !== null || this.process.signalCode !== null) return Promise.reject(new SaludError("session_closed"));
    const id = this.#next++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { if (this.#waiting.delete(id)) reject(new SaludError("temporary")); }, this.#limit);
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
      // Every other event is dropped unread: their addresses could hold login codes. This one carries no address.
      if (message.method === "Page.lifecycleEvent" && message.params.name === "networkIdle") this.idle.set(message.params.loaderId, Date.now());
      const waiter = this.#waiting.get(message.id);
      if (!waiter) continue;
      this.#waiting.delete(message.id);
      if (message.error) waiter.reject(new ProtocolError());
      else waiter.resolve(message.result);
    }
    if (from < chunk.length) this.#buffer.push(chunk.subarray(from));
  }

  /** Closing the pipe makes Chrome exit by itself. Signals are only the fallback. */
  async close(): Promise<void> {
    this.letKeyboard();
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
