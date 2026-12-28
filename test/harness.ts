import assert from "node:assert/strict";
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { forServer, type Options, PRODUCTION } from "../src/config.ts";
import { socketPath } from "../src/files.ts";
import { NORMAL, type Portal, type Scenario, SECRET, startPortal } from "./portal.ts";

const here = (name: string) => fileURLToPath(new URL(name, import.meta.url));
/** Options for tests that need no real page. */
export const fake = { chrome: [here("fake-chrome.mjs")] };
/** What page text must never bring into a terminal. */
// oxlint-disable-next-line no-control-regex
export const CONTROL = /[\x00-\x09\x0b-\x1f\x7f-\x9f\u202e]/;
export interface Result { code: number | null; out: string; err: string }

/** One invented portal, one private folder, and the real command line driving real Chrome. */
export class World {
  root = realpathSync(mkdtempSync(`${tmpdir()}/sanite-test-`));
  base = `${this.root}/base`;
  config = `${this.root}/options.json`;
  portal!: Portal;
  options!: Options;
  /** Everything any command printed, to search for secrets. */
  printed = "";
  env = process.env;

  static async create(scenario: Partial<Scenario> = {}, options: Partial<Options> = {}): Promise<World> {
    const world = new World();
    world.portal = await startPortal(scenario);
    const { port, origin } = world.portal;
    world.options = {
      ...PRODUCTION, origin, startUrl: `http://localhost:${port}/login`, loginHosts: [`localhost:${port}`], queueHosts: [`queue.localhost:${port}`], bookingSite: `http://citasalut.localhost:${port}/PPM/`,
      base: world.base, serveBase: world.base, daemon: [here("daemon-entry.ts"), world.config], loadMs: 6_000, agendaMs: scenario.older ? 12_000 : 6_000, detourMs: 1_500, settleMs: 1_500, emptyMs: { meds: 2_500, "previous-meds": 800, appointments: 800, "past-appointments": 800, reports: 800, notifications: 800, diagnoses: 800, "past-diagnoses": 800, "waiting-lists": 800 },
      chromeArgs: [...(process.env.SANITE_TEST_VISIBLE ? [] : ["--headless=new"]), "--use-mock-keychain", "--disable-popup-blocking", "--disable-gpu", "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--disable-sync"], ...options,
    };
    writeFileSync(world.config, JSON.stringify(world.options));
    return world;
  }

  protected near() { return ["127.0.0.1", "localhost", "queue.localhost", "citasalut.localhost"].map((h) => `${h}:${this.portal.port}`); }
  /** What "sanite serve" works with here: a Chrome that reaches nothing but the invented portal. */
  serving(): Options {
    this.options.remote = { near: this.near(), far: false };
    writeFileSync(this.config, JSON.stringify(this.options));
    return forServer(this.options);
  }

  spawn(...args: string[]): ChildProcess {
    return spawn(process.execPath, [here("cli-entry.ts"), this.config, ...args], { stdio: ["pipe", "pipe", "pipe"], env: this.env });
  }

  /** The same in a real terminal, which keeps back what is typed until Enter. It ends with its input. */
  inTerminal(...args: string[]): ChildProcess {
    return spawn("/bin/sh", ["-c", 'cat | script -q /dev/null "$@"', "sh", process.execPath, here("cli-entry.ts"), this.config, ...args], { stdio: ["pipe", "pipe", "pipe"], env: this.env });
  }

  async run(...args: string[]): Promise<Result> {
    const child = this.spawn(...args);
    child.stdin!.end();
    return this.finish(child);
  }

  finish(child: ChildProcess): Promise<Result> {
    const result: Result = { code: null, out: "", err: "" };
    child.stdout!.on("data", (d) => { result.out += d; this.printed += d; });
    child.stderr!.on("data", (d) => { result.err += d; this.printed += d; });
    // A command that hangs must fail its test, not stop the whole run.
    const limit = setTimeout(() => { result.err += "HUNG"; child.kill("SIGKILL"); }, 90_000);
    return new Promise((resolve) => { child.on("close", (code) => { clearTimeout(limit); resolve({ ...result, code }); }); });
  }

  /** Starts "sanite login" and leaves it at its first question. */
  async openLogin(...more: string[]): Promise<Login> {
    this.portal.ready = 0; // A new window: the tabs of an earlier login do not count.
    const login = new Login(this, this.spawn("login", ...more));
    await login.sees("Press Enter when you are logged in");
    return login;
  }

  /** A complete login by an invented person. */
  async login(ai?: string): Promise<void> {
    const login = await this.openLogin(...(ai === undefined ? [] : ["--ai"]));
    await this.userLogsIn();
    await login.type("");
    await login.sees("right person?");
    await login.type("y");
    if (ai !== undefined) { await login.sees("Type yes to allow it"); if (!/a report, diagnoses, waiting lists and notifications\.\nIt can also look for free slots, [^]*- Everything it reads goes to the company that runs that AI[^]*- THE AI CAN REALLY BOOK A VISIT FOR YOU/.test(login.text)) throw new Error("no notice"); await login.type(ai); }
    const { code } = await login.done;
    if (code !== 0) throw new Error(`login failed: ${login.text}`);
  }

  /** What the person does in the window, seen from the portal. */
  async userLogsIn(): Promise<void> {
    this.portal.scenario.loggedIn = true;
    const tabs = 1 + Number(this.portal.scenario.loginTab);
    await until(() => this.portal.ready >= tabs, 90_000, () => `the portal did not open; it was asked for: ${this.portal.hits.join(" ") || "nothing"}`);
    await sleep(300);
  }

  owner(): { pid: number } { return JSON.parse(readFileSync(`${this.base}/session/owner.json`, "utf8")); }
  chromes(): number[] { return processes(`--user-data-dir=${this.base}/`); }

  async close(): Promise<void> {
    if (process.env.SANITE_TEST_KEEP) return;
    for (const pid of [...processes(this.config), ...this.chromes()]) try { process.kill(pid, "SIGKILL"); } catch { /* gone */ }
    await until(() => !this.chromes().length);
    await this.portal.close();
    await sleep(100);
    rmSync(this.root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

export class Login {
  text = "";
  child: ChildProcess;
  done: Promise<Result>;
  #from = 0;
  constructor(world: World, child: ChildProcess) {
    this.child = child;
    child.stdout!.on("data", (d) => { this.text += d; });
    child.stderr!.on("data", (d) => { this.text += d; });
    this.done = world.finish(child);
  }
  async sees(words: string): Promise<void> {
    await until(() => this.text.includes(words, this.#from), 90_000, () => `did not see "${words}" in:\n${this.text}`);
    this.#from = this.text.length;
  }
  async type(line: string): Promise<void> { this.child.stdin!.write(`${line}\n`); }
}

/** What the session answers to one line. Empty means that it hung up. */
export const raw = (w: World, line: string) => new Promise<string>((resolve) => {
  let text = "";
  connect(socketPath(w.base)).setEncoding("utf8").on("data", (d: string) => { text += d; }).on("error", () => {}).on("close", () => resolve(text)).write(`${line}\n`);
});

export const sleep = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

export async function until(test: () => boolean, limit = 15_000, why = () => `timed out: ${test}`): Promise<void> {
  for (const end = Date.now() + limit; !test(); await sleep(50)) if (Date.now() > end) throw new Error(why());
}

export function processes(words: string): number[] {
  return execFileSync("/bin/ps", ["-axww", "-o", "pid=,command="], { encoding: "utf8", maxBuffer: 64 << 20 })
    .split("\n").filter((l) => l.includes(words) && !l.includes("/bin/ps")).map((l) => Number.parseInt(l, 10)).filter((p) => p !== process.pid);
}

/** Runs several situations inside one login. Each starts from the normal portal. */
export async function session(steps: (go: (change: Partial<Scenario>, ...args: string[]) => ReturnType<World["run"]>, w: World) => Promise<void>, first: Partial<Scenario> = {}) {
  const w = await World.create(first);
  try {
    await w.login();
    await steps((change, ...args) => {
      w.portal.scenario = { ...NORMAL, ...first, loggedIn: true, ...change };
      w.portal.clicks.length = 0;
      return w.run(...args);
    }, w);
  } finally { await w.close(); }
}

/** A failed read: its own exit code, a clear message, and nothing that looks like a list. */
export function failed(r: { code: number | null; out: string; err: string }, code: number) {
  assert.equal(r.code, code, r.err + r.out);
  assert.equal(r.out, "");
  assert.match(r.err, /^sanite: /m);
  assert.doesNotMatch(r.err, /shows no /);
  for (const secret of Object.values(SECRET)) assert.ok(!r.err.includes(secret));
}

export type Answer = { isError?: boolean; content: { type: string; text: string; /** Of a picture. */ data?: string }[] };
export type Call = (name: string, input?: Record<string, unknown>, options?: { signal?: AbortSignal }) => Promise<Answer>;

/** A real MCP client that starts "sanite mcp" as an AI program does. */
export async function client(w: World, steps: (call: Call, client: Client) => Promise<void>, mode: "auto" | undefined = undefined) {
  const ai = new Client({ name: "test", version: "1.0.0" }, mode && { versionNegotiation: { mode } });
  await ai.connect(new StdioClientTransport({ command: process.execPath, args: [here("cli-entry.ts"), w.config, "mcp"] }));
  try {
    await steps(async (name, input = {}, options = {}) => {
      const answer = (await ai.callTool({ name, arguments: input }, { timeout: 90_000, ...options })) as Answer;
      w.printed += JSON.stringify(answer);
      return answer;
    }, ai);
  } finally { await ai.close(); }
}

/** The answer as the AI reads it. */
export const read = (answer: Answer) => {
  assert.ok(!answer.isError, answer.content[0]!.text);
  return JSON.parse(answer.content[0]!.text);
};
