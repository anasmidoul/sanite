import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import type { Readable, Writable } from "node:stream";
import type { Options } from "./config.ts";
import { type ErrorCode, SaludError } from "./errors.ts";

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

  /** Takes Chrome out of sight. "next": it is hidden now, and what follows can bring it back, such as a page that opens a tab. */
  async hide(next = false): Promise<void> {
    this.stopHiding();
    const hider = this.#hider = spawn("/usr/bin/osascript", ["-l", "JavaScript", "-e", HIDE, String(this.process.pid), ...(next ? ["next"] : [])], { stdio: ["ignore", "pipe", "ignore"] });
    // Without it Chrome is only in sight, so nothing waits for it for long.
    await new Promise<void>((resolve) => { hider.once("error", () => resolve()).once("exit", () => resolve()); hider.stdout!.once("data", () => resolve()); setTimeout(resolve, 2_000).unref(); });
  }

  stopHiding(): void { this.#hider?.kill(); }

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
