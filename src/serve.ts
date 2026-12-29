import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomBytes } from "node:crypto";
import { connect, type Socket } from "node:net";
import { Readable, Transform } from "node:stream";
import { createMcpHandler, getOAuthProtectedResourceMetadataUrl, oauthMetadataResponse, requireBearerAuth } from "@modelcontextprotocol/server";
import { ask } from "./ask.ts";
import type { Options } from "./config.ts";
import { codeOf } from "./errors.ts";
import { checkSocket, cleanLeftovers, socketPath } from "./files.ts";
import { doneOf } from "./live.ts";
import { sanite } from "./mcp.ts";
import { Door, hasKey, newKey, same } from "./oauth.ts";
import { doorPage, langOf, messagePage, windowPage } from "./pages.ts";

/**
 * "sanite serve": the same tools at an https address, for one person who runs it on a computer of their own and uses it from a phone or from the web.
 * It speaks plain http on this computer only. The https in front of it is made by a tunnel or a web server of the owner.
 * Nothing about a request is logged: an address can hold the token of a window.
 */

const WINDOW_MS = 10 * 60_000;
const LARGEST_BODY = 256 << 10;

/** How often something may happen in a time, by who does it. */
function limiter(most: number, ms: number) {
  const seen = new Map<string, { many: number; until: number }>();
  return (who: string, counts = true): boolean => {
    const now = Date.now();
    if (seen.size > 5000) for (const [name, { until }] of seen) if (until < now) seen.delete(name);
    const found = seen.get(who), entry = found && found.until > now ? found : { many: 0, until: now + ms };
    if (counts) { entry.many++; seen.set(who, entry); }
    return entry.many > most;
  };
}

interface OneLink { token: string; until: number; cookie?: string; socket?: Socket | undefined; tell?: () => void; timer: NodeJS.Timeout }

/** The link to the window of Chrome. There is one at a time. The first browser that opens it gets a cookie, and only that one gets in. */
export class WindowLink {
  #options: Options;
  #origin: string;
  #link: OneLink | undefined;

  constructor(options: Options, origin: string) { this.#options = options; this.#origin = origin; }

  /** "fresh": another one, and the last one is over. Otherwise the one that nobody has opened yet, or nothing if somebody is looking. */
  link(fresh: boolean): string | undefined {
    if (fresh) this.close();
    if (!this.#link) {
      const link: OneLink = { token: randomBytes(32).toString("base64url"), until: Date.now() + WINDOW_MS, timer: setTimeout(() => { if (this.#link === link) { link.tell?.(); this.close(); } }, WINDOW_MS).unref() };
      this.#link = link;
    }
    return this.#link.cookie ? undefined : `${this.#origin}/window/${this.#link.token}`;
  }

  close() {
    clearTimeout(this.#link?.timer);
    this.#link?.socket?.destroy();
    this.#link = undefined;
  }

  /** Whether this comes from the browser that opened the link. */
  isMine(request: Request, token: string): boolean {
    const cookie = /(?:^|; )__Secure-window=([\w-]+)/.exec(request.headers.get("cookie") ?? "")?.[1], link = this.#link;
    return Boolean(link?.cookie && cookie && same(token, link.token) && same(cookie, link.cookie));
  }

  async answer(request: Request, token: string, what: string | undefined): Promise<Response> {
    const lang = langOf(request), link = this.#link;
    if (!link || !same(token, link.token) || link.until < Date.now()) return what ? new Response(null, { status: 410 }) : messagePage(lang, "gone", 410);
    const mine = this.isMine(request, token);
    if (!what && request.method === "POST" && !link.cookie) {
      link.cookie = randomBytes(32).toString("base64url");
      // Not "Strict": then the link in the chat, tapped once more, would come without it. A page of another site can still send nothing with it.
      return new Response(null, { status: 303, headers: { location: `/window/${token}`, "set-cookie": `__Secure-window=${link.cookie}; Path=/window/${token}; Max-Age=${WINDOW_MS / 1000}; HttpOnly; Secure; SameSite=Lax` } });
    }
    if (!what) return mine ? windowPage(lang) : link.cookie ? messagePage(lang, "taken", 403) : doorPage(lang);
    if (!mine) return new Response(null, { status: 403 });
    if (what === "live" && request.method === "GET") return this.#live(link);
    if (what === "end" && request.method === "POST") { this.close(); return new Response(null, { status: 204 }); }
    if (what !== "do" || request.method !== "POST") return new Response(null, { status: 405 });
    const given: unknown = await request.json().catch(() => null);
    if (!Array.isArray(given) || given.length > 50 || !link.socket || link.socket.destroyed) return new Response(null, { status: link.socket?.destroyed === false ? 400 : 409 });
    const done = given.map((g) => doneOf(JSON.stringify(g)));
    if (done.includes(undefined)) return new Response(null, { status: 400 });
    link.socket.write(done.map((d) => `${JSON.stringify(d)}\n`).join(""));
    return new Response(null, { status: 204 });
  }

  /** What the session process shows, as it comes, for the browser of the owner. If that is slow, everything before it waits too. */
  #live(link: OneLink): Response {
    link.socket?.destroy();
    let rest = "", over = false;
    const event = (line: string) => `data: ${line}\n\n`;
    const out = new Transform({
      transform(chunk: Buffer | string, _, next) {
        const lines = (rest + chunk).split("\n");
        rest = lines.pop()!;
        for (const line of lines) if (line.startsWith('{"k":"end"')) over = true;
        next(null, lines.map(event).join(""));
      },
      flush(next) { if (!over) this.push(event('{"k":"end","why":"gone"}')); next(); },
    });
    const beat = setInterval(() => { if (!out.writableNeedDrain && !out.writableEnded) out.push(": \n\n"); }, 15_000).unref(); // Some tunnels cut a line that is quiet.
    let socket: Socket | undefined;
    try { if (checkSocket(this.#options.base)) socket = connect(socketPath(this.#options.base)).setEncoding("utf8"); } catch { /* as if there were none */ }
    link.socket = socket;
    link.tell = () => { over = true; out.push(event('{"k":"end","why":"late"}')); };
    if (!socket) out.end(); else {
      socket.write("live\n");
      socket.on("error", () => {}).once("close", () => {
        out.end();
        if (over && this.#link === link) this.close(); // The login is done.
      }).pipe(out, { end: false });
    }
    out.once("close", () => { clearInterval(beat); socket?.destroy(); });
    return new Response(Readable.toWeb(out) as ReadableStream, { headers: { "content-type": "text/event-stream", "x-accel-buffering": "no" } });
  }
}

/** The body, if it is not too large. */
async function bodyOf(request: IncomingMessage): Promise<Buffer | undefined> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request as AsyncIterable<Buffer>) { size += part.length; if (size > LARGEST_BODY) return undefined; parts.push(part); }
  return Buffer.concat(parts);
}

/** Behind a tunnel or a web server on this computer, or beside its container, the last name in the list is the one that it saw. */
const whoIs = (request: IncomingMessage) => {
  const address = request.socket.remoteAddress ?? "", nearby = /^(::ffff:)?(127\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)|^::1$/.test(address);
  return (nearby && String(request.headers["x-forwarded-for"] ?? "").split(",").at(-1)?.trim()) || address;
};

export interface Serve { url: string; host: string; port: number }

/** Returns when it listens. "stop" logs out, and ends when everything is deleted. */
export async function serveHttp(options: Options, { url, host, port }: Serve): Promise<{ port: number; stop: () => Promise<void> }> {
  await cleanLeftovers(options.base); // Of a session that was killed.
  const { origin, host: name } = new URL(url), resource = new URL(`${origin}/mcp`);
  const door = new Door(options.base, origin), link = new WindowLink(options, origin);
  const metadata = { oauthMetadata: door.metadata, resourceServerUrl: resource, resourceName: "sanite", scopesSupported: ["sanite"] };
  const gate = requireBearerAuth({ verifier: door, requiredScopes: ["sanite"], expectedResource: resource, resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(resource) });
  // An answer can take minutes, and some tunnels cut a line that is quiet for so long: so it is always a stream, with a sign of life.
  const mcp = createMcpHandler(sanite(options, link), { responseMode: "sse", keepAliveMs: 15_000, maxRequestBodySize: LARGEST_BODY, onerror: () => {}, logger: { debug() {}, warn() {} } });
  const all = limiter(600, 60_000), wrongKeys = limiter(5, 15 * 60_000);
  /** The calls that run, so that a program of the older protocol can cancel one: it says so in another request. */
  const running = new Map<string, AbortController>();

  const serveMcp = async (request: Request, gone: AbortController): Promise<Response> => {
    const auth = await gate(request);
    if (auth instanceof Response) return auth;
    if (request.method !== "POST") return mcp.fetch(request, { authInfo: auth });
    let body: any;
    try { body = JSON.parse(await request.clone().text()); } catch { return mcp.fetch(request, { authInfo: auth }); }
    // Every program counts its requests from the start, so they are told apart by a name that each one gets. It opens nothing.
    const session = request.headers.get("mcp-session-id") ?? auth.clientId, key = (id: unknown) => JSON.stringify([auth.clientId, session, id]);
    if (body?.method === "notifications/cancelled") running.get(key(body.params?.requestId))?.abort();
    const mine = body?.id === undefined ? undefined : key(body.id);
    if (mine) { running.set(mine, gone); gone.signal.addEventListener("abort", () => { if (running.get(mine) === gone) running.delete(mine); }, { once: true }); }
    const answer = await mcp.fetch(request, { authInfo: auth, parsedBody: body });
    if (body?.method === "initialize") answer.headers.set("mcp-session-id", randomBytes(16).toString("hex"));
    return answer;
  };

  const route = async (request: Request, who: string, gone: AbortController): Promise<Response> => {
    const { pathname } = new URL(request.url), post = request.method === "POST";
    if (pathname === "/mcp") return serveMcp(request, gone);
    const [, token, what] = /^\/window\/([\w-]{43})(?:\/(live|do|end))?$/.exec(pathname) ?? [];
    // A finger that scrolls sends more than any limit for strangers allows.
    if (!(token && link.isMine(request, token)) && all(who)) return new Response(null, { status: 429, headers: { "retry-after": "60" } });
    const known = oauthMetadataResponse(request, metadata);
    if (known) return known;
    if (pathname === "/register" && post) return door.register(request);
    if (pathname === "/token" && post) return door.token(request);
    if (pathname === "/authorize" && ["GET", "POST"].includes(request.method)) return door.authorize(request, langOf(request), (failed) => wrongKeys(who, failed));
    if (token && ["GET", "POST"].includes(request.method)) return link.answer(request, token, what);
    return messagePage(langOf(request), "nothing", 404);
  };

  const server = createServer({ headersTimeout: 15_000, requestTimeout: 30_000, maxHeaderSize: 32 << 10 }, async (incoming: IncomingMessage, response: ServerResponse) => {
    const gone = new AbortController();
    response.once("close", () => gone.abort());
    try {
      if (incoming.url === "/health") return void response.writeHead(200, { "content-type": "text/plain" }).end("ok");
      // Another name can be a page in somebody's browser that points to this computer. And a page of another site has nothing to do here.
      const from = incoming.headers.origin;
      if (incoming.headers.host?.toLowerCase() !== name || (from !== undefined && from !== origin)) return void response.writeHead(403).end();
      const body = ["GET", "HEAD"].includes(incoming.method!) ? undefined : await bodyOf(incoming);
      if (!["GET", "HEAD"].includes(incoming.method!) && !body) return void response.writeHead(413, { connection: "close" }).end();
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) if (value !== undefined) headers.set(name, String(value));
      const answer = await route(new Request(new URL(incoming.url!, origin), { method: incoming.method!, headers, body: body?.length ? new Uint8Array(body) : null, signal: gone.signal }), whoIs(incoming), gone);
      for (const [name, value] of Object.entries({ "cache-control": "no-store", "referrer-policy": "same-origin", "x-content-type-options": "nosniff", "x-frame-options": "DENY", "cross-origin-opener-policy": "same-origin", "x-robots-tag": "noindex", "permissions-policy": "camera=(), microphone=(), geolocation=()", ...(origin.startsWith("https:") ? { "strict-transport-security": "max-age=31536000" } : {}), ...Object.fromEntries(answer.headers) })) response.setHeader(name, value);
      response.writeHead(answer.status);
      if (!answer.body || incoming.method === "HEAD") return void response.end();
      response.flushHeaders();
      const stream = Readable.fromWeb(answer.body as Parameters<typeof Readable.fromWeb>[0]);
      response.once("close", () => stream.destroy());
      stream.on("error", () => response.destroy()).pipe(response);
    } catch { // Its message could quote the request.
      if (response.headersSent) response.destroy(); else response.writeHead(500).end();
    }
  });
  server.maxConnections = 200;
  // "sanite serve key" is another process. Whoever saw the old key must not keep the window or the session either.
  door.onNewKey = () => { link.close(); void ask("logout", options).catch(() => {}); };
  const looks = setInterval(() => door.look(), 1_000).unref();
  await new Promise<void>((resolve, reject) => { server.once("error", reject).listen(port, host, resolve); });
  return {
    port: (server.address() as { port: number }).port,
    async stop() {
      clearInterval(looks);
      link.close();
      await ask("logout", options).catch(() => {}); // Also a login that still waits.
      server.closeAllConnections();
      server.close();
    },
  };
}

const HELP = `sanite serve: use sanite from your phone or from the web, on this computer of yours.

  sanite serve key
      Makes your access key and shows it once. Write it down. Any older key stops working.
  sanite serve https://my-computer.example.ts.net
      Starts. That is the https address that leads to this computer, from a tunnel or a web server of yours.
      It listens at 127.0.0.1:8787. For another place, put it at the end, for example: --listen 127.0.0.1:9000
      Press Ctrl-C to log out and stop.

It is for you alone: do not give the address and the key to anybody else. Read this first:
https://github.com/anasmidoul/sanite/blob/main/docs/server.md`;

/** What was typed after "sanite serve". */
export async function serveCommand(args: string[], options: Options): Promise<number> {
  const say = (text: string) => process.stdout.write(`${text}\n`);
  const showKey = () => say(`Your access key, shown only now:\n\n   ${newKey(options.base)}\n\nWrite it down. An AI program that you connect asks for it once. For another one: sanite serve key`);
  if (args.length === 1 && args[0] === "key") return showKey(), 0;
  const [typed, flag, listen = "127.0.0.1:8787"] = args, [, host, port] = /^\[?([\w.:]+?)\]?:(\d{1,5})$/.exec(listen) ?? [];
  let url: URL | undefined;
  try { url = new URL(typed!); } catch { /* not an address */ }
  const local = url?.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  if (!url || url.href !== `${url.origin}/` || !(url.protocol === "https:" || local) || (flag !== undefined && flag !== "--listen") || args.length > 3 || args.length === 2 || !host) return say(HELP), typed ? 2 : 0;
  if (!hasKey(options.base)) {
    // What a service prints goes to a log that stays.
    if (!process.stdout.isTTY) return process.stderr.write("sanite: there is no access key yet. Run this once in a terminal: sanite serve key\n"), 2;
    showKey();
  }
  const { stop } = await serveHttp(options, { url: url.origin, host, port: Number(port) }).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE") throw error;
    process.stderr.write(`sanite: something already listens at ${listen}. Is sanite serve running twice?\n`);
    return { stop: undefined };
  });
  if (!stop) return 2;
  say(`Ready. Add this address to your AI program as a connector:\n\n   ${url.origin}/mcp\n\nPress Ctrl-C to log out and stop.`);
  return new Promise((resolve) => {
    let asked = false;
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => {
      if (asked) return process.exit(1);
      asked = true;
      say("Logging out and deleting the session...");
      void stop().catch((error: unknown) => { process.stderr.write(`sanite: ${codeOf(error)}\n`); }).then(() => resolve(0));
    });
  });
}
