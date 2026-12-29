// What the tests of "sanite serve" need: the server, an AI program that comes in over https as Claude does, and a phone with a browser of its own.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { type AddressInfo, createServer as createSocket } from "node:net";
import { Client, type OAuthClientProvider, StreamableHTTPClientTransport, UnauthorizedError } from "@modelcontextprotocol/client";
import { Chrome } from "../src/chrome.ts";
import type { Options } from "../src/config.ts";
import { newKey } from "../src/oauth.ts";
import { serveHttp } from "../src/serve.ts";
import { type Answer, type Call, read, sleep, until, World } from "./harness.ts";
import type { Scenario } from "./portal.ts";

const freePort = () => new Promise<number>((resolve) => { const s = createSocket().listen(0, "127.0.0.1", () => { const { port } = s.address() as AddressInfo; s.close(() => resolve(port)); }); });

export interface Program { call: Call; client: Client; provider: Memory; close(): Promise<void> }

/** What an AI program remembers of its login. */
class Memory implements OAuthClientProvider {
  asked!: URL;
  saved: Record<string, any> = {};
  redirectUrl: string;
  constructor(redirectUrl: string) { this.redirectUrl = redirectUrl; }
  get clientMetadata() { return { client_name: "test", redirect_uris: [this.redirectUrl], token_endpoint_auth_method: "none" }; }
  state() { return "state-of-the-test"; }
  clientInformation() { return this.saved.client; }
  saveClientInformation(client: object) { this.saved.client = client; }
  tokens() { return this.saved.tokens; }
  saveTokens(tokens: object) { this.saved.tokens = tokens; }
  redirectToAuthorization(url: URL) { this.asked = url; }
  saveCodeVerifier(verifier: string) { this.saved.verifier = verifier; }
  codeVerifier() { return this.saved.verifier; }
}

/** A second Chrome, with the size and the finger of a phone. */
export class Phone {
  static async open(w: World, name = "phone"): Promise<Phone> {
    const chrome = await Chrome.launch({ ...w.options, remote: undefined as never, startUrl: "about:blank", chromeArgs: [...w.options.chromeArgs, "--headless=new"] }, `${w.root}/${name}`);
    const { targetInfos } = await chrome.send("Target.getTargets");
    const { sessionId } = await chrome.send("Target.attachToTarget", { targetId: targetInfos.find((t: { type: string }) => t.type === "page").targetId, flatten: true });
    const phone = new Phone(chrome, sessionId);
    await phone.send("Page.enable");
    await phone.send("Network.enable");
    await phone.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 780, deviceScaleFactor: 3, mobile: true });
    await phone.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    return phone;
  }
  chrome: Chrome;
  #session: string;
  private constructor(chrome: Chrome, session: string) { this.chrome = chrome; this.#session = session; }
  send(method: string, params: object = {}) { return this.chrome.send(method, params, this.#session).catch((error: unknown) => { throw new Error(`the phone: ${method}`, { cause: error }); }); }
  async run<T>(expression: string): Promise<T> {
    const { result, exceptionDetails } = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }
  async goto(url: string) { await this.send("Page.navigate", { url }); await this.sees("document.readyState === 'complete'"); }
  async sees(expression: string, limit = 20_000) {
    for (const end = Date.now() + limit; !(await this.run<boolean>(`Boolean(${expression})`).catch(() => false)); await sleep(50)) if (Date.now() > end) throw new Error(`the phone did not see ${expression}; it shows: ${await this.text()}`);
  }
  text() { return this.run<string>("document.body.innerText"); }
  async touch(x: number, y: number) {
    // Both at once: on a busy computer a pause between them makes a long press, which is no tap.
    await Promise.all([this.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }), this.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })]).catch(() => {}); // The tap can leave the page.
  }
  /** Touches an element of the page of this phone. */
  async tap(selector: string) {
    const { x, y } = await this.run<{ x: number; y: number }>(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: "center", inline: "center" }); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
    await this.touch(x, y);
  }
  /** As the keyboard of a phone writes. */
  async type(text: string) { for (const c of text) await this.send("Input.insertText", { text: c }); }
  /** Touches something in the picture of the portal, where the portal says that it is. */
  async inside(w: World, id: string) {
    await until(() => Boolean(w.portal.where[id]), 15_000, () => `${id} is not on the screen: ${JSON.stringify(w.portal.where)}`);
    await sleep(500); // The picture and the list of its fields come after the page.
    const { x, y } = w.portal.where[id]!, top = await this.run<number>("document.getElementById('stage').getBoundingClientRect().y");
    await this.touch(x, y + top);
  }
  async picture() { return Buffer.from((await this.send("Page.captureScreenshot", { format: "png" })).data, "base64"); }
  close() { return this.chrome.close(); }
}

export class Remote {
  w!: World;
  options!: Options;
  url!: string;
  key!: string;
  #port!: number;
  #stop: (() => Promise<void>) | undefined;

  static async create(scenario: Partial<Scenario> = {}, options: Partial<Options> = {}): Promise<Remote> { return Remote.on(await World.create({ form: true, ...scenario }, options)); }
  static async on(w: World): Promise<Remote> {
    const r = new Remote();
    r.w = w;
    r.options = r.w.serving();
    r.#port = await freePort();
    r.url = `http://localhost:${r.#port}`;
    r.key = newKey(r.options.base);
    await r.start();
    return r;
  }
  async start() { this.#stop = (await serveHttp(this.options, { url: this.url, host: "127.0.0.1", port: this.#port })).stop; }
  async stop() { await this.#stop?.(); this.#stop = undefined; }
  async close() { await this.stop().catch(() => {}); await this.w.close(); }

  /** An AI program that connects for the first time: it is sent to the page that asks for the key. */
  async connect(phone: Phone, key = this.key, mode?: "auto"): Promise<Program> {
    let came: URL | undefined;
    const callback = createServer((request, response) => { if (request.url!.startsWith("/callback")) came = new URL(request.url!, "http://localhost"); response.end("back"); });
    await new Promise<void>((resolve) => { callback.listen(0, "127.0.0.1", resolve); });
    const provider = new Memory(`http://localhost:${(callback.address() as AddressInfo).port}/callback`);
    try {
      const first = new StreamableHTTPClientTransport(new URL(`${this.url}/mcp`), { authProvider: provider });
      await assert.rejects(new Client({ name: "test", version: "1" }).connect(first), UnauthorizedError);
      await phone.goto(provider.asked.href);
      await phone.tap("#key");
      await phone.type(key);
      await phone.tap("button.go");
      await until(() => came !== undefined, 15_000, () => "nobody came back with a code");
      await first.finishAuth(came!.searchParams);
    } finally { callback.close(); callback.closeAllConnections(); }
    return this.again(provider, mode);
  }
  /** The same program, with what it remembers. */
  async again(provider: Memory, mode?: "auto"): Promise<Program> {
    const client = new Client({ name: "test", version: "1" }, mode && { versionNegotiation: { mode } });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${this.url}/mcp`), { authProvider: provider }));
    const call: Call = async (name, input = {}, options = {}) => {
      const answer = (await client.callTool({ name, arguments: input }, { timeout: 90_000, ...options })) as Answer;
      this.w.printed += JSON.stringify(answer);
      return answer;
    };
    return { client, provider, call, close: () => client.close() };
  }

  /** Opens the link and fills in the login of the invented portal, as somebody on a phone does. */
  async logIn(phone: Phone, link: string, number = "Ñ-12345678") {
    const { w } = this;
    w.portal.where = {};
    await phone.goto(link);
    await phone.tap("button.go");
    await phone.sees("document.getElementById('host')?.textContent.startsWith('localhost:')");
    await until(() => w.portal.where.size?.x === 390, 15_000, () => `the page did not get the width of the phone: ${JSON.stringify(w.portal.where.size)}`);
    await phone.inside(w, "kind");
    await phone.sees("document.querySelectorAll('#options button').length === 5");
    await phone.tap("#options button:nth-child(5)");
    await phone.inside(w, "number");
    await phone.sees("document.activeElement.id === 'typed'");
    await phone.type(number);
    await phone.inside(w, "go");
    await phone.sees("document.getElementById('ask').open");
    assert.match(await phone.run("document.getElementById('question').textContent"), /codi: 123456/);
    await phone.tap("#yes");
    await phone.inside(w, "code");
    await phone.type("123456");
    await phone.inside(w, "enter");
  }
  /** The whole login, from the tool to the open session. */
  async loggedIn(ai: Program, phone: Phone) {
    const { link } = read(await ai.call("log_in"));
    await this.logIn(phone, link);
    const answer = read(await ai.call("log_in"));
    assert.equal(answer.outcome, "open", JSON.stringify(answer));
    return answer;
  }
}
