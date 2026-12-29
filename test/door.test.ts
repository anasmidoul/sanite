// How AI programs come in to "sanite serve", and what everybody else gets. Without Chrome.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { createServer, request } from "node:http";
import { type AddressInfo, createServer as createSocket } from "node:net";
import { tmpdir } from "node:os";
import { mock, test } from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { forServer, PRODUCTION } from "../src/config.ts";
import { type ErrorCode, ERRORS, SaniteError } from "../src/errors.ts";
import { claim, socketPath } from "../src/files.ts";
import { elsewhere, explain, sanite } from "../src/mcp.ts";
import { Door, hasKey, newKey } from "../src/oauth.ts";
import { isFar, openProxy } from "../src/proxy.ts";
import { serveCommand, serveHttp, WindowLink } from "../src/serve.ts";
import { fake, until } from "./harness.ts";

const CLAUDE = "https://claude.ai/api/mcp/auth_callback", ORIGIN = "https://mine.example";
const verifier = randomBytes(32).toString("base64url"), challenge = createHash("sha256").update(verifier).digest("base64url");
const folder = () => mkdtempSync(`${tmpdir()}/sanite-door-`);
const post = (path: string, body: Record<string, string> | string, type = "application/x-www-form-urlencoded") => new Request(`${ORIGIN}/${path}`, { method: "POST", headers: { "content-type": type }, body: typeof body === "string" ? body : new URLSearchParams(body).toString() });

/** One program and the steps of its login. */
function program(door: Door, key: string, redirect = CLAUDE) {
  const id = async (...addresses: string[]) => ((await (await door.register(post("register", JSON.stringify({ redirect_uris: addresses }), "application/json"))).json()) as { client_id: string }).client_id;
  const ask = async (more: Record<string, string> = {}, wrong: (failed: boolean) => boolean = () => false) => door.authorize(post("authorize", { client_id: await id(redirect), redirect_uri: redirect, response_type: "code", code_challenge: challenge, code_challenge_method: "S256", state: "s t&x", resource: `${ORIGIN}/mcp`, key, ...more }), "en", wrong);
  const code = async () => new URL((await ask()).headers.get("location")!).searchParams.get("code")!;
  const token = async (form: Record<string, string>) => { const r = await door.token(post("token", form)); return { status: r.status, ...((await r.json()) as { access_token?: string; refresh_token?: string; error?: string }) }; };
  const swap = async (c: string, more: Record<string, string> = {}) => token({ grant_type: "authorization_code", code: c, client_id: await id(redirect), redirect_uri: redirect, code_verifier: verifier, ...more });
  const refresh = (t: string) => token({ grant_type: "refresh_token", refresh_token: t });
  return { id, ask, code, swap, refresh, token };
}
const isIn = (door: Door, token: string) => door.verifyAccessToken(token).then(() => true, () => false);

test("a program comes in with the key, and with nothing else", async () => {
  const base = folder(), key = newKey(base), door = new Door(base, ORIGIN), p = program(door, key);
  try {
    const answer = await p.ask(), to = new URL(answer.headers.get("location")!);
    assert.equal(answer.status, 303);
    assert.equal(to.origin + to.pathname, CLAUDE);
    assert.deepEqual([to.searchParams.get("state"), to.searchParams.get("iss")], ["s t&x", ORIGIN]);
    const given = await p.swap(to.searchParams.get("code")!);
    assert.equal(given.status, 200);
    assert.ok(await isIn(door, given.access_token!));
    assert.ok(!(await isIn(door, given.refresh_token!)));
    // Only hashes are on the disk, for the owner alone.
    const files = [`${base}/key`, `${base}/programs.json`];
    for (const file of files) { assert.equal(statSync(file).mode & 0o777, 0o600); for (const secret of [key, given.access_token!, given.refresh_token!]) assert.ok(!readFileSync(file, "utf8").includes(secret)); }

    for (const wrong of ["", "x", `${key}0`, createHash("sha256").update(key).digest("hex")]) {
      const no = await p.ask({ key: wrong });
      assert.deepEqual([no.status, no.headers.get("location")], [403, null]);
      assert.doesNotMatch(await no.text(), /code=/);
    }
    assert.equal((await p.ask({}, () => true)).status, 429, "too many wrong keys: also the right one waits");
    assert.match((await p.ask({ no: "1" })).headers.get("location")!, /error=access_denied/);
  } finally { rmSync(base, { recursive: true }); }
});

test("nobody is sent to an address that is not Claude, ChatGPT or this computer", async () => {
  const base = folder(), key = newKey(base), door = new Door(base, ORIGIN), p = program(door, key);
  try {
    const bad = ["https://evil.example/cb", "http://claude.ai/api/mcp/auth_callback", "https://claude.ai.evil.example/api/mcp/auth_callback", "https://claude.ai/api/mcp/auth_callback/../x", "https://claude.ai/api/mcp/auth_callback?x=1", "https://chatgpt.com/connector/oauth/a/b", "http://localhost.evil.example/cb", "http://localhost@evil.example/", "http://127.0.0.1:80@evil.example/", "javascript:alert(1)"];
    for (const address of bad) {
      assert.equal((await door.register(post("register", JSON.stringify({ redirect_uris: [address] }), "application/json"))).status, 400, address);
      const made = `sanite.${Buffer.from(JSON.stringify([address])).toString("base64url")}`; // Somebody can write such an id by hand.
      const r = await p.ask({ client_id: made, redirect_uri: address });
      assert.deepEqual([r.status, r.headers.get("location")], [400, null], address);
    }
    assert.equal((await p.ask({ redirect_uri: "https://claude.com/api/mcp/auth_callback" })).status, 400, "another one than it registered");
    for (const good of ["https://chatgpt.com/connector/oauth/abc-1", "http://127.0.0.1:5123/cb", "http://localhost:1/callback", "http://[::1]:9/cb"]) assert.equal((await program(door, key, good).ask()).status, 303, good);
    // A program on this computer takes another port each time.
    assert.equal((await p.ask({ client_id: await p.id("http://localhost:1111/cb"), redirect_uri: "http://localhost:2222/cb" })).status, 303);
    assert.equal((await p.ask({ client_id: await p.id("http://localhost:1111/cb"), redirect_uri: "http://localhost:2222/other" })).status, 400);
  } finally { rmSync(base, { recursive: true }); }
});

test("a code: once, soon, for the same program, and with its secret", async () => {
  const base = folder(), door = new Door(base, ORIGIN), p = program(door, newKey(base));
  try {
    for (const [name, value] of [["code_challenge_method", "plain"], ["code_challenge", "short"], ["response_type", "token"], ["resource", "https://other.example/mcp"]] as const) {
      const to = new URL((await p.ask({ [name]: value })).headers.get("location")!);
      assert.ok(to.searchParams.has("error") && !to.searchParams.has("code") && to.searchParams.has("iss"), name);
    }
    for (const more of [{ code_verifier: "x".repeat(43) }, { code_verifier: "" }, { client_id: await p.id("https://claude.com/api/mcp/auth_callback") }, { redirect_uri: "https://claude.com/api/mcp/auth_callback" }, { resource: "https://other.example/mcp" }] as Record<string, string>[]) assert.equal((await p.swap(await p.code(), more)).status, 400, JSON.stringify(more));
    const code = await p.code(), first = await p.swap(code);
    assert.ok(await isIn(door, first.access_token!));
    assert.equal((await p.swap(code)).error, "invalid_grant");
    assert.ok(!(await isIn(door, first.access_token!)), "used twice: somebody copied it, so what it gave is worth nothing");
    assert.equal((await p.refresh(first.refresh_token!)).error, "invalid_grant");
    const late = await p.code();
    mock.timers.enable({ apis: ["Date"], now: Date.now() + 61_000 });
    assert.equal((await p.swap(late)).error, "invalid_grant");
  } finally { mock.timers.reset(); rmSync(base, { recursive: true }); }
});

test("tokens end, change with every use, and a copy throws its program out", async () => {
  const base = folder(), key = newKey(base), door = new Door(base, ORIGIN), p = program(door, key), now = Date.now();
  mock.timers.enable({ apis: ["Date"], now });
  try {
    const one = await p.swap(await p.code()), other = await p.swap(await p.code());
    mock.timers.setTime(now + 16 * 60_000);
    assert.ok(!(await isIn(door, one.access_token!)), "after a quarter of an hour");
    const two = await p.refresh(one.refresh_token!);
    assert.ok(await isIn(door, two.access_token!));
    assert.equal((await p.refresh(one.refresh_token!)).status, 200, "an answer can get lost");
    mock.timers.setTime(now + 17 * 60_000);
    assert.equal((await p.refresh(one.refresh_token!)).status, 400);
    assert.ok(!(await isIn(door, two.access_token!)));
    assert.equal((await p.refresh(two.refresh_token!)).status, 400);
    // The other program goes on, also after a restart.
    const again = new Door(base, ORIGIN), q = program(again, key), three = await q.refresh(other.refresh_token!);
    assert.equal(three.status, 200);
    mock.timers.setTime(now + 32 * 24 * 60 * 60_000);
    assert.equal((await q.refresh(three.refresh_token!)).status, 400, "after thirty days without use");
  } finally { mock.timers.reset(); rmSync(base, { recursive: true }); }
});

test("a new key throws everybody out at once", async () => {
  const base = folder(), key = newKey(base), door = new Door(base, ORIGIN), p = program(door, key);
  try {
    const given = await p.swap(await p.code()), waiting = await p.code();
    const next = newKey(base);
    assert.notEqual(next, key);
    assert.match(next, /^([0-9a-f]{8}-){4}[0-9a-f]{8}$/);
    assert.ok(!(await isIn(door, given.access_token!)));
    assert.equal((await p.refresh(given.refresh_token!)).status, 400);
    assert.equal((await p.swap(waiting)).status, 400);
    assert.equal((await p.ask()).status, 403, "the old key");
    assert.equal((await p.ask({ key: ` ${next.toUpperCase()} ` })).status, 303, "as a phone may write it");
    rmSync(`${base}/key`);
    assert.equal((await p.ask({ key: next })).status, 403, "without a key nobody comes in");
    assert.equal((await p.ask({ key: "" })).status, 403);
  } finally { rmSync(base, { recursive: true }); }
});

/** What the server says to one request, exactly as it is sent. */
const http = (port: number, path: string, { method = "GET", headers = {}, body }: { method?: string; headers?: Record<string, string>; body?: string } = {}) => new Promise<{ status: number; headers: Record<string, unknown>; text: string }>((resolve, reject) => {
  const out = request({ host: "127.0.0.1", port, path, method, headers: { host: "mine.example", ...headers } }, (answer) => { let text = ""; answer.setEncoding("utf8").on("data", (d) => { text += d; }).on("end", () => resolve({ status: answer.statusCode!, headers: answer.headers, text })); });
  out.on("error", reject).end(body);
});

test("over http: what is refused before anything reads it", async () => {
  const base = folder(), key = newKey(base), { port, stop } = await serveHttp(forServer({ ...PRODUCTION, ...fake, serveBase: base }), { url: ORIGIN, host: "127.0.0.1", port: 0 });
  const redirect = encodeURIComponent(CLAUDE), id = `sanite.${Buffer.from(JSON.stringify([CLAUDE])).toString("base64url")}`;
  const form = (k: string) => `client_id=${id}&redirect_uri=${redirect}&response_type=code&code_challenge=${challenge}&code_challenge_method=S256&key=${k}`;
  const typed = (k: string, who: string) => http(port, "/authorize", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-forwarded-for": `9.9.9.9, ${who}` }, body: form(k) });
  try {
    assert.equal((await http(port, "/health")).text, "ok");
    for (const headers of [{ host: "evil.example" }, { host: `127.0.0.1:${port}` }, { origin: "https://evil.example" }, { origin: "null" }] as Record<string, string>[]) assert.equal((await http(port, "/mcp", { method: "POST", headers })).status, 403, JSON.stringify(headers));
    const call = await http(port, "/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    assert.equal(call.status, 401);
    assert.match(String(call.headers["www-authenticate"]), /resource_metadata="https:\/\/mine\.example\/\.well-known\/oauth-protected-resource\/mcp"/);
    assert.equal((await http(port, "/mcp", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: "{}" })).status, 401);
    assert.equal((await http(port, "/register", { method: "POST", body: "x".repeat(300_000) })).status, 413);
    for (const path of ["/", "/window/x", "/../../etc/passwd", "/window/%2e%2e", "//evil.example/x"]) assert.equal((await http(port, path)).status, 404, path);
    assert.equal((await http(port, `/window/${"a".repeat(43)}`)).status, 410);
    assert.equal((await http(port, `/window/${"a".repeat(43)}/live`)).status, 410);

    const page = await http(port, `/authorize?${form("")}&lang=ca&state=${encodeURIComponent('"><script>1</script>')}`);
    assert.match(page.text, /lang="ca"[^]*claude\.ai/);
    assert.doesNotMatch(page.text, /<script>/);
    for (const [name, value] of [["cache-control", /no-store/], ["content-security-policy", /default-src 'none'.*frame-ancestors 'none'/], ["x-frame-options", /DENY/], ["referrer-policy", /same-origin/], ["x-content-type-options", /nosniff/], ["strict-transport-security", /max-age/]] as const) assert.match(String(page.headers[name]), value, name);

    // Five wrong keys, and then not even the right one, but only for that address.
    for (let i = 0; i < 5; i++) assert.equal((await typed("wrong", "1.1.1.1")).status, 403);
    assert.equal((await typed("wrong", "1.1.1.1")).status, 403);
    assert.equal((await typed(key, "1.1.1.1")).status, 429);
    assert.equal((await typed(key, "2.2.2.2")).status, 303);
    // A stranger with many addresses does not lock the owner out.
    for (let i = 0; i < 101; i++) assert.equal((await typed("wrong", `2001:db8::${i}`)).status, 403);
    assert.equal((await typed(key, "2.2.2.2")).status, 303);
    // Who sends a stranger's link to the owner gets the same page, so it says so to every program, before the key.
    for (const [lang, words] of [["es", "Si alguien te ha enviado este enlace, cierra la página"], ["ca", "Si algú t'ha enviat aquest enllaç, tanca la pàgina"], ["en", "If somebody sent you this link, close the page"]] as const) {
      const { text } = await http(port, `/authorize?${form("")}&lang=${lang}`);
      assert.ok(text.includes(words) && text.indexOf(words) < text.indexOf('name="key"'), lang);
    }
    const seen = new Set<number>();
    for (let i = 0; i < 7; i++) for (const { status } of await Promise.all(Array.from({ length: 100 }, () => http(port, `/window/${"a".repeat(43)}/do`, { method: "POST", headers: { "x-forwarded-for": "3.3.3.3" } })))) seen.add(status);
    assert.deepEqual([...seen], [410, 429]);
  } finally { await stop(); rmSync(base, { recursive: true }); }
});

test("a link to the window: ten minutes, one browser, one link", async () => {
  mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.now() });
  try {
    const links = new WindowLink(forServer({ ...PRODUCTION, serveBase: "/nowhere" }), ORIGIN), token = (link?: string) => link!.split("/").at(-1)!;
    const ask = (link: string, method = "GET", cookie = "", what?: string) => links.answer(new Request(link, { method, headers: { cookie } }), token(link), what);
    const one = links.link(false)!;
    assert.equal(links.link(false), one, "the same, until somebody opens it");
    const two = links.link(true)!;
    assert.deepEqual([(await ask(one)).status, (await ask(two)).status], [410, 200]);
    const opened = await ask(two, "POST"), cookie = opened.headers.get("set-cookie")!.split(";")[0]!;
    assert.equal(opened.status, 303);
    assert.equal(links.link(false), undefined, "somebody looks");
    assert.deepEqual([(await ask(two)).status, (await ask(two, "POST")).status, (await ask(two, "GET", cookie)).status], [403, 403, 200]);
    mock.timers.tick(9.9 * 60_000);
    assert.equal((await ask(two, "GET", cookie)).status, 200);
    mock.timers.tick(0.2 * 60_000);
    for (const what of [undefined, "live", "do", "end"]) assert.equal((await ask(two, "GET", cookie, what)).status, 410);
    assert.notEqual(links.link(false), two);
  } finally { mock.timers.reset(); }
});

/** A session process that only notes what it is told. */
async function session(base: string) {
  const told: string[] = [];
  claim(base);
  const server = createSocket((s) => { s.on("error", () => {}).on("data", (d) => { told.push(String(d)); if (String(d) === "logout\n") s.end('{"ok":true,"data":{"lmsLogout":null}}'); }); });
  await new Promise<void>((resolve) => { server.listen(socketPath(base), resolve); });
  chmodSync(socketPath(base), 0o600);
  return { told, close: () => server.close() };
}

test("what is typed while the line to the window is cut is not taken as done", async () => {
  const base = mkdtempSync("/tmp/sanite-"), { told, close } = await session(base);
  const links = new WindowLink(forServer({ ...PRODUCTION, serveBase: base }), ORIGIN), link = links.link(true)!, token = link.split("/").at(-1)!;
  try {
    const cookie = (await links.answer(new Request(link, { method: "POST" }), token, undefined)).headers.get("set-cookie")!.split(";")[0]!;
    const does = async () => (await links.answer(new Request(link, { method: "POST", headers: { cookie }, body: '[{"k":"type","back":0,"text":"x"}]' }), token, "do")).status;
    assert.equal(await does(), 409, "before there is one");
    const live = await links.answer(new Request(link, { headers: { cookie } }), token, "live");
    assert.equal(await does(), 204);
    await until(() => told.join("").includes('"x"'));
    await live.body!.cancel();
    await new Promise((r) => { setTimeout(r, 200); });
    assert.equal(await does(), 409);
  } finally { links.close(); close(); rmSync(base, { recursive: true }); }
});

test("a new key ends the window and the session too, although another process makes it", async () => {
  const base = mkdtempSync("/tmp/sanite-"), closed = mock.method(WindowLink.prototype, "close");
  newKey(base);
  const { stop } = await serveHttp(forServer({ ...PRODUCTION, ...fake, serveBase: base }), { url: ORIGIN, host: "127.0.0.1", port: 0 }), { told, close } = await session(base);
  try {
    await new Promise((r) => { setTimeout(r, 1_500); });
    assert.deepEqual([told, closed.mock.callCount()], [[], 0]);
    newKey(base);
    await until(() => told.includes("logout\n"), 5_000);
    assert.equal(closed.mock.callCount(), 1);
  } finally { closed.mock.restore(); await stop(); close(); rmSync(base, { recursive: true }); }
});

test("a site that answers with a strange number ends nothing", { timeout: 10_000 }, async () => {
  const odd = createSocket((s) => { s.on("error", () => {}).once("data", () => s.end("HTTP/1.1 099 x\r\nContent-Length: 0\r\n\r\n")); }), good = createServer((_, response) => { response.end("ok"); });
  await Promise.all([odd, good].map((s) => new Promise<void>((resolve) => { s.listen(0, "127.0.0.1", resolve); })));
  const at = [odd, good].map((s) => `127.0.0.1:${(s.address() as AddressInfo).port}`), proxy = await openProxy({ near: at, far: false });
  try { assert.deepEqual([(await http(proxy, `http://${at[0]}/`)).status, (await http(proxy, `http://${at[1]}/`)).text], [403, "ok"]); } finally { odd.close(); good.close(); good.closeAllConnections(); }
});

test("a session on a server never lasts longer than the portals keep one, and has a folder of its own", () => {
  const { totalMs, idleMs, base, remote, localBase } = forServer(PRODUCTION);
  assert.equal(localBase, process.platform === "darwin" ? PRODUCTION.base : base); // Where both remember a booking.
  assert.deepEqual([totalMs, idleMs, remote], [60 * 60_000, 15 * 60_000, { near: [], far: true }]);
  assert.notEqual(base, PRODUCTION.base);
});

test("which addresses are out in the world", () => {
  for (const a of ["127.0.0.1", "127.9.9.9", "0.0.0.0", "10.1.2.3", "172.16.0.1", "172.31.255.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "100.100.100.200", "224.0.0.1", "255.255.255.255", "168.63.129.16", "198.18.0.1", "::1", "::", "::ffff:127.0.0.1", "::ffff:a9fe:a9fe", "fe80::1", "fc00::1", "fd00:ec2::254", "ff02::1", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:0:1::", "localhost", ""]) assert.equal(isFar(a), false, a);
  for (const a of ["8.8.8.8", "172.32.0.1", "100.128.0.1", "2a00:1450:4003::1"]) assert.equal(isFar(a), true, a);
});

test("the AI is never told of a terminal, a Mac or a window in front, if the patient is somewhere else", async () => {
  const [near, far] = InMemoryTransport.createLinkedPair(), ai = new Client({ name: "test", version: "1" });
  await Promise.all([sanite(forServer(PRODUCTION), { link: () => undefined, close() {} })().connect(near), ai.connect(far)]);
  const { tools } = await ai.listTools();
  const texts = [ai.getInstructions()!, ...tools.map((t) => JSON.stringify(t)), ...Object.keys(ERRORS).filter((c) => !["no_region", "unsupported"].includes(c)).map((code) => explain(new SaniteError(code as ErrorCode, 3), true))];
  await ai.close();
  // The answers that stand in the code, but for the lines that already have two versions.
  const code = readFileSync(new URL("../src/mcp.ts", import.meta.url), "utf8").split("export function sanite(")[1]!.split("\n").filter((l) => !/away \?|links \?/.test(l) && !/ownRecord === undefined\) return|unseen\) return/.test(l)).join("\n");
  texts.push(...[...code.matchAll(/(?:next|meaning): (?:"((?:[^"\\]|\\.)*)"|`([^`]*)`)/g)].map((m) => elsewhere(m[1] ?? m[2]!)));
  assert.ok(texts.length > 60);
  for (const text of texts) {
    assert.doesNotMatch(text, /terminal|\bsanite (login|logout|window|book|cancel|mcp|status|inspect)\b|\bMac\b|macOS|in front now|in front"|Library\/|Press Enter|for a day|up to a day|browser window is/i, text);
  }
});

test("sanite serve says what it needs, and never puts the key into a log", async () => {
  const base = folder(), options = forServer({ ...PRODUCTION, ...fake, serveBase: `${base}/s` }), out: string[] = [];
  const [say, err] = [process.stdout, process.stderr].map((s) => mock.method(s, "write", (t: string) => { if (typeof t === "string") out.push(t); return true; }));
  try {
    for (const args of [["ftp://x"], ["http://mine.example"], ["https://mine.example/path"], ["https://mine.example", "--listen"], ["https://mine.example", "--listen", "nowhere"], ["key", "x"]]) assert.equal(await serveCommand(args, options), 2, args.join(" "));
    assert.equal(await serveCommand([], options), 0);
    assert.ok(!hasKey(options.base));
    const was = process.stdout.isTTY;
    process.stdout.isTTY = false;
    try { assert.equal(await serveCommand(["https://mine.example"], options), 2); } finally { process.stdout.isTTY = was; }
    assert.ok(!hasKey(options.base));
    assert.equal(await serveCommand(["key"], options), 0);
    assert.ok(hasKey(options.base));
  } finally { say!.mock.restore(); err!.mock.restore(); rmSync(base, { recursive: true }); }
  assert.match(out.join(""), /sanite serve key/);
});
