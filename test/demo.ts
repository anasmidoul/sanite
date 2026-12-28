// "sanite serve" with the invented portal, to try the link on a phone before any real login. It cannot open a real portal: its Chrome reaches nothing else.
//   node test/demo.ts https://my-computer.example.ts.net [127.0.0.1:8787]
import { setDemo } from "../src/pages.ts";
import { newKey } from "../src/oauth.ts";
import { serveHttp } from "../src/serve.ts";
import { World } from "./harness.ts";

const url = new URL(process.argv[2] ?? "http://localhost:8787").origin, [, host, port] = /^(.+):(\d+)$/.exec(process.argv[3] ?? "127.0.0.1:8787")!;
setDemo();
const w = await World.create({ form: true, lang: "es", file: "hidden" }, { regions: {}, chromeArgs: ["--use-mock-keychain"] });
const { stop } = await serveHttp(w.serving(), { url, host: host!, port: Number(port) });
process.stdout.write(`A trial with an invented portal. Connector: ${url}/mcp\nAccess key: ${newKey(w.base)}\n`);
let asked = false;
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => {
  if (asked) return;
  asked = true;
  void stop().catch(() => {}).then(() => w.close()).then(() => process.exit(0));
});
