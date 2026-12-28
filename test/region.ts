import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { PRODUCTION } from "../src/config.ts";
import { type Region, REGIONS } from "../src/regions.ts";
import { Login, type Result, sleep, until, World } from "./harness.ts";

/** Pages by their path. A name ending in .pdf is sent as a PDF. */
export type Pages = Record<string, string | Buffer>;

/** The real facts of a region, tried on invented pages in this Mac. Only the names of its hosts are changed: the first one becomes portal.localhost, the next ones h1.localhost and so on. */
export class RegionWorld extends World {
  id!: string;
  region!: Region;
  loggedIn = false;
  hits: string[] = [];
  #server!: Server;
  #port!: number;
  protected override near() { return ["clave", "portal", "h1", "h2"].map((h) => `${h}.localhost:${this.#port}`); }

  /**
   * "home": the path where the login ends. "pages": more pages than the files in regions/<id>, by path without the first "/".
   * "at": which file is at which real path, such as { "aplicaciones/miscs/citas": "visits.html" }. "change": other facts, for regions that do not exist.
   */
  static async open(id: string, { home = "home.html", pages = {}, at = {}, change = {} }: { home?: string; pages?: Pages; at?: Record<string, string>; change?: Partial<Region> } = {}): Promise<RegionWorld> {
    const w = new RegionWorld();
    w.id = id;
    w.#server = createServer(async (request, response) => {
      const { pathname, searchParams } = new URL(request.url!, "http://x");
      w.hits.push(`${request.method} ${pathname}`);
      // A slow answer.
      await sleep(Number(searchParams.get("ms")));
      if (request.headers.host?.startsWith("clave.")) {
        if (w.loggedIn) return void response.writeHead(302, { location: `http://portal.localhost:${port}/${home}` }).end();
        return void response.writeHead(200, { "content-type": "text/html" }).end('<title>Login</title><input type="password"><script>setTimeout(() => location.reload(), 300)</script>');
      }
      const name = at[pathname.slice(1)] ?? pathname.slice(1);
      const file = fileURLToPath(new URL(`regions/${id}/${name}`, import.meta.url));
      const body = pages[name] ?? (existsSync(file) ? readFileSync(file) : undefined);
      if (body === undefined) return void response.writeHead(404, { "content-type": "text/html" }).end("<p>404</p>");
      const type = name.endsWith(".pdf") ? "application/pdf" : "text/html; charset=utf-8";
      response.writeHead(200, { "content-type": type, "cache-control": "no-store", ...(name.startsWith("save-") ? { "content-disposition": `attachment; filename="${name}"` } : {}) }).end(body);
    });
    await new Promise<void>((resolve) => { w.#server.listen(0, "127.0.0.1", resolve); });
    const { port } = w.#server.address() as AddressInfo;
    w.#port = port;
    const facts: Region = { name: id, portal: `Portal ${id}`, start: "", hosts: ["portal.test"], login: "^portal\\.test/login", sections: {}, notes: [], ...REGIONS[id], ...change };
    let text = JSON.stringify(facts);
    facts.hosts.forEach((host, i) => {
      const here = `${i ? `h${i}` : "portal"}.localhost:${port}`;
      text = text.replaceAll(`https://${host}/`, `http://${here}/`).replaceAll(`"${host}"`, `"${here}"`).replaceAll(`${host.replaceAll(".", "\\\\.")}/`, `${here.replaceAll(".", "\\\\.")}/`);
    });
    w.region = { ...(JSON.parse(text) as Region), start: `http://clave.localhost:${port}/`, http: true };
    w.options = {
      ...PRODUCTION, regions: { ...REGIONS, [id]: w.region }, base: w.base, serveBase: w.base, daemon: [fileURLToPath(new URL("daemon-entry.ts", import.meta.url)), w.config], loadMs: 8_000, detourMs: 1_500, quietMs: 600, slowMs: 5_000,
      chromeArgs: [...(process.env.SANITE_TEST_VISIBLE ? [] : ["--headless=new"]), "--use-mock-keychain", "--disable-popup-blocking", "--disable-gpu", "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--disable-sync"],
    };
    writeFileSync(w.config, JSON.stringify(w.options));
    return w;
  }

  override async login(ai?: string): Promise<void> {
    const login = new Login(this, this.spawn("login", this.id, ...(ai === undefined ? [] : ["--ai"])));
    await login.sees("Press Enter when you are logged in");
    await this.userLogsIn();
    await login.type("");
    if (ai !== undefined) { await login.sees("Type yes to allow it"); await login.type(ai); }
    const { code } = await login.done;
    if (code !== 0) throw new Error(`login failed: ${login.text}`);
  }

  override async userLogsIn(): Promise<void> {
    this.loggedIn = true;
    await until(() => this.hits.some((h) => !h.endsWith(" /")), 60_000);
    await sleep(400);
  }

  /** The page after one command, its numbers by the name of the button. */
  async page(...args: string[]): Promise<Result & { stamp: string; number: (name: string, nth?: number) => string }> {
    const raw = await this.run(...args);
    const result = { ...raw, out: raw.out.replace(/^ {2}/gm, "") };
    const stamp = /^Page ([0-9a-f]{16}|pdf)$/m.exec(result.out)?.[1] ?? "";
    const number = (name: string, nth = 1) => {
      const found = [...result.out.matchAll(/\[(\d+): ([^\]]*)\]/g)].filter((m) => m[2]!.replace(/^(write|choose) /, "").startsWith(name));
      if (!found[nth - 1]) throw new Error(`no button "${name}" in:\n${result.out}${result.err}`);
      return found[nth - 1]![1]!;
    };
    return { ...result, stamp, number };
  }

  /** Presses one button of that page. */
  press(on: Awaited<ReturnType<RegionWorld["page"]>>, name: string, { nth = 1, yes = false } = {}) { return this.page("press", on.number(name, nth), on.stamp, ...(yes ? ["yes"] : [])); }

  override async close(): Promise<void> {
    this.portal = { close: () => new Promise<void>((r) => { this.#server.closeAllConnections(); this.#server.close(() => r()); }) } as World["portal"];
    await super.close();
  }
}

/** The engine for the other regions, on small invented pages that hold one difficulty each. */
export async function small(pages: Pages, steps: (w: RegionWorld) => Promise<void>, change: Partial<Region> = {}, login = true, options: Partial<World["options"]> = {}) {
  const sections = Object.fromEntries((["appointments", "reports", "labs", "book", "meds", "cancel"] as const).filter((s) => pages[`${s}.html`]).map((s) => [s, { url: `https://portal.test/${s}.html` }]));
  const w = await RegionWorld.open("invented", { pages: { "home.html": "<h1>Inicio</h1><p>ANA INVENTADA</p>", ...pages }, change: { sections, ...change } });
  writeFileSync(w.config, JSON.stringify(Object.assign(w.options, options)));
  try { if (login) await w.login(); await steps(w); } finally { await w.close(); }
}
