import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { type AuthInfo, OAuthError, OAuthErrorCode } from "@modelcontextprotocol/server";
import { consentPage, type Lang, messagePage } from "./pages.ts";

/**
 * The login of the AI programs to this server, as the MCP specification asks for it (OAuth 2.1 with PKCE). There is one owner, who has one access key.
 * Of the key and of every token only a hash is kept, so nobody who reads the files can come in with them.
 */

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const random = () => randomBytes(32).toString("base64url");
export const same = (a: string, b: string) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));

const CODE_MS = 60_000, ACCESS_MS = 15 * 60_000, REFRESH_MS = 30 * 24 * 60 * 60_000;
/** An answer can get lost on its way, and a program can ask twice at once. After that, a second use means that somebody copied it. */
const AGAIN_MS = 30_000;

/**
 * Where a code may be sent: to Claude and ChatGPT, by their documentation, and to a program on the owner's own computer, such as Claude Code. Nobody else can register.
 * https://claude.com/docs/connectors/building/authentication and https://developers.openai.com/apps-sdk/build/auth
 */
const HOSTED = [/^https:\/\/claude\.(ai|com)\/api\/mcp\/auth_callback$/, /^https:\/\/chatgpt\.com\/(connector_platform_oauth_redirect|connector\/oauth\/[\w-]{1,100})$/];
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?(\/[\w\-./]*)?$/;
const isAllowed = (address: unknown): address is string => typeof address === "string" && address.length < 300 && (LOCAL.test(address) || HOSTED.some((h) => h.test(address)));
const noPort = (address: string) => (LOCAL.test(address) ? address.replace(/:\d+(?=\/|$)/, "") : address); // Such a program takes any free port each time.

/** The id of a program is the list of its own addresses, so nothing has to be remembered about who registered. Whoever makes one up gets no further than with /register. */
const nameOf = (addresses: string[]) => `salud.${Buffer.from(JSON.stringify(addresses)).toString("base64url")}`;
const addressesOf = (id: string | null): string[] => {
  try { const list: unknown = JSON.parse(Buffer.from(/^salud\.([\w-]{1,4000})$/.exec(id ?? "")![1]!, "base64url").toString()); return Array.isArray(list) && list.every(isAllowed) ? list : []; } catch { return []; }
};

/** One connected AI program. Its refresh tokens by their hash, also the used ones, to notice a copy. */
interface Program { refresh: Record<string, { until: number; used?: number }> }
interface Code { id: string; redirect: string; challenge: string; until: number; program?: string }

const json = (body: object, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const no = (error: string, description: string, status = 400) => json({ error, error_description: description }, status);

const keyFile = (base: string) => `${base}/key`;
const keyOf = (base: string) => { try { return readFileSync(keyFile(base), "utf8"); } catch { return undefined; } };
export const hasKey = (base: string) => keyOf(base) !== undefined;
const put = (file: string, text: string) => { writeFileSync(`${file}.new`, text, { mode: 0o600 }); renameSync(`${file}.new`, file); };

/** A new access key. The old one, and every program that came in with it, is out at once. */
export function newKey(base: string): string {
  mkdirSync(base, { recursive: true, mode: 0o700 });
  const key = randomBytes(20).toString("hex").replace(/.{8}(?=.)/g, "$&-");
  put(keyFile(base), hash(key));
  return key;
}

export class Door {
  #base: string;
  #origin: string;
  #resource: string;
  #programs: Record<string, Program> = {};
  /** The hash of the key that these programs came in with. */
  #key: string | undefined;
  #codes = new Map<string, Code>();
  #access = new Map<string, { program: string; until: number }>();

  /** "wrong": counts a wrong key, and says whether there were too many. */
  constructor(base: string, origin: string) {
    this.#base = base;
    this.#origin = origin;
    this.#resource = `${origin}/mcp`;
    try {
      const { key, programs } = JSON.parse(readFileSync(`${base}/programs.json`, "utf8")) as { key: string; programs: Record<string, Program> };
      [this.#key, this.#programs] = [key, programs];
    } catch { /* the first start */ }
    this.#sameKey();
  }

  /** Looks at the file each time, because "salud serve key" can have changed it. */
  #sameKey(): string | undefined {
    const key = keyOf(this.#base);
    if (key !== this.#key) {
      this.#key = key;
      this.#programs = {};
      this.#codes.clear();
      this.#access.clear();
    }
    return key;
  }

  #save() {
    const now = Date.now();
    for (const [name, { refresh }] of Object.entries(this.#programs)) {
      for (const [token, { until }] of Object.entries(refresh)) if (until < now) delete refresh[token];
      if (!Object.keys(refresh).length) delete this.#programs[name];
    }
    for (const list of [this.#codes, this.#access]) for (const [name, { until }] of list) if (until < now) (list as Map<string, unknown>).delete(name);
    put(`${this.#base}/programs.json`, JSON.stringify({ key: this.#key, programs: this.#programs }));
  }

  get metadata() {
    const at = (path: string) => `${this.#origin}/${path}`;
    return {
      issuer: this.#origin, authorization_endpoint: at("authorize"), token_endpoint: at("token"), registration_endpoint: at("register"),
      response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"], authorization_response_iss_parameter_supported: true, scopes_supported: ["salud"],
    };
  }

  async verifyAccessToken(token: string): Promise<AuthInfo> {
    this.#sameKey();
    const found = this.#access.get(hash(token));
    if (!found || found.until < Date.now()) throw new OAuthError(OAuthErrorCode.InvalidToken, "This token is not valid, or not any more.");
    return { token, clientId: found.program, scopes: ["salud"], expiresAt: Math.floor(found.until / 1000), resource: new URL(this.#resource) };
  }

  /** RFC 7591. */
  async register(request: Request): Promise<Response> {
    const given = (await request.json().catch(() => null)) as { redirect_uris?: unknown; client_name?: unknown } | null;
    const list = given?.redirect_uris;
    if (!Array.isArray(list) || !list.length || list.length > 10) return no("invalid_client_metadata", "redirect_uris is missing.");
    if (!list.every(isAllowed)) return no("invalid_redirect_uri", "This server only sends its owner back to Claude, to ChatGPT or to a program on their own computer.");
    return json({ client_id: nameOf(list), client_id_issued_at: Math.floor(Date.now() / 1000), redirect_uris: list, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], ...(typeof given!.client_name === "string" ? { client_name: given!.client_name.slice(0, 100) } : {}) }, 201);
  }

  /** The page that asks for the access key (GET), and its answer (POST). "wrong" counts a wrong key and says whether that was one too many. */
  async authorize(request: Request, lang: Lang, wrong: (failed: boolean) => boolean): Promise<Response> {
    const form = request.method === "POST" ? new URLSearchParams(await request.text()) : undefined;
    const asked = form ?? new URL(request.url).searchParams, get = (name: string) => asked.get(name) ?? "";
    const redirect = get("redirect_uri");
    // Nobody is sent to an address that is not known.
    if (!isAllowed(redirect) || !addressesOf(asked.get("client_id")).some((a) => noPort(a) === noPort(redirect))) return messagePage(lang, "stranger", 400);
    const back = (answer: Record<string, string>) => {
      const to = new URL(redirect);
      for (const [name, value] of Object.entries({ ...answer, ...(asked.has("state") ? { state: get("state") } : {}), iss: this.#origin })) to.searchParams.set(name, value);
      return new Response(null, { status: 303, headers: { location: to.href, "cache-control": "no-store" } });
    };
    if (get("response_type") !== "code") return back({ error: "unsupported_response_type" });
    if (get("code_challenge_method") !== "S256" || !/^[\w-]{43}$/.test(get("code_challenge"))) return back({ error: "invalid_request", error_description: "PKCE with S256 is needed." });
    if (!this.#isOurs(asked)) return back({ error: "invalid_target" });
    const page = (problem?: "key" | "many", status = 200) => consentPage(lang, { site: new URL(redirect).host, local: LOCAL.test(redirect), problem, fields: Object.fromEntries(["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "state", "resource", "scope"].filter((n) => asked.has(n)).map((n) => [n, get(n)])) }, status);
    if (!form) return page();
    if (form.has("no")) return back({ error: "access_denied" });
    if (wrong(false)) return page("many", 429);
    const key = this.#sameKey();
    // The key is compared as hashes of the same length, in the same time whatever is wrong with it.
    if (!key || !same(hash(get("key").trim().toLowerCase()), key)) return page(wrong(true) ? "many" : "key", 403);
    const code = random();
    this.#codes.set(hash(code), { id: get("client_id"), redirect, challenge: get("code_challenge"), until: Date.now() + CODE_MS });
    return back({ code });
  }

  /** The token is only for this server. A program that names none means the same. */
  #isOurs(asked: URLSearchParams) { return asked.getAll("resource").every((r) => r.replace(/\/$/, "") === this.#resource); }

  async token(request: Request): Promise<Response> {
    this.#sameKey();
    const form = new URLSearchParams(await request.text()), get = (name: string) => form.get(name) ?? "";
    if (!this.#isOurs(form)) return no("invalid_target", "This server gives tokens only for itself.");
    if (get("grant_type") === "authorization_code") {
      const code = this.#codes.get(hash(get("code")));
      if (code?.program) { this.#out(code.program); return no("invalid_grant", "This code was used before."); }
      if (!code || code.until < Date.now() || code.id !== get("client_id") || code.redirect !== get("redirect_uri") || !same(createHash("sha256").update(get("code_verifier")).digest("base64url"), code.challenge)) return no("invalid_grant", "This code is not valid, or not any more.");
      code.program = randomBytes(8).toString("hex");
      this.#programs[code.program] = { refresh: {} };
      return this.#give(code.program);
    }
    if (get("grant_type") === "refresh_token") {
      const token = hash(get("refresh_token"));
      const [name, program] = Object.entries(this.#programs).find(([, p]) => Object.hasOwn(p.refresh, token)) ?? [];
      const kept = program?.refresh[token];
      if (!name || !kept || kept.until < Date.now()) return no("invalid_grant", "This token is not valid, or not any more.");
      if (kept.used && Date.now() - kept.used > AGAIN_MS) { this.#out(name); return no("invalid_grant", "This token was used before."); }
      kept.used ??= Date.now();
      return this.#give(name);
    }
    return no("unsupported_grant_type", "Only authorization_code and refresh_token.");
  }

  #give(program: string): Response {
    const [access, refresh] = [random(), random()];
    this.#access.set(hash(access), { program, until: Date.now() + ACCESS_MS });
    this.#programs[program]!.refresh[hash(refresh)] = { until: Date.now() + REFRESH_MS };
    this.#save();
    return json({ access_token: access, token_type: "Bearer", expires_in: ACCESS_MS / 1000, refresh_token: refresh, scope: "salud" });
  }

  /** Somebody has a copy of what only one program should have, so that program must ask for the key again. */
  #out(program: string) {
    delete this.#programs[program];
    for (const [token, { program: of }] of this.#access) if (of === program) this.#access.delete(token);
    this.#save();
  }
}
