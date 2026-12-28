// What a page asks with a window of the browser, and what somebody types while the tool looks: straight at the window of "sanite serve".
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo, Socket } from "node:net";
import { Duplex } from "node:stream";
import { test } from "node:test";
import { Chrome } from "../src/chrome.ts";
import { Live } from "../src/live.ts";
import { sleep, until, World } from "./harness.ts";

/** Somebody who looks, and the lines that they get. */
function viewer(live: Live, first = "") {
  const shown: { k: string; message?: string }[] = [];
  const socket = new Duplex({ read() {}, write(chunk, _, next) { for (const line of String(chunk).split("\n")) if (line) shown.push(JSON.parse(line)); next(); } }).setEncoding("utf8");
  live.connect(socket as unknown as Socket, first);
  return { shown, leaves: () => socket.destroy(), does: (done: object) => socket.push(`${JSON.stringify(done)}\n`), sees: (k: string) => until(() => shown.some((s) => s.k === k), 10_000, () => `no ${k} in ${JSON.stringify(shown.map((s) => s.k))}`) };
}

async function page(html: string, steps: (it: { chrome: Chrome; live: Live; tab: string; hits: string[] }) => Promise<void>) {
  const w = await World.create(), hits: string[] = [];
  const site = createServer((request, response) => { if (request.url === "/") response.setHeader("content-type", "text/html").end(html); else { hits.push(request.url!); response.end(); } });
  await new Promise<void>((resolve) => { site.listen(0, "127.0.0.1", resolve); });
  const near = `127.0.0.1:${(site.address() as AddressInfo).port}`;
  const chrome = await Chrome.launch({ ...w.options, startUrl: `http://${near}/`, remote: { near: [near], far: false } }, `${w.root}/session`);
  try {
    const live = new Live(chrome);
    await until(() => hits.includes("/ready"), 15_000);
    await steps({ chrome, live, hits, tab: (await chrome.send("Target.getTargets")).targetInfos.find((t: { type: string }) => t.type === "page").targetId });
  } finally { await chrome.close(); site.close(); site.closeAllConnections(); await w.close(); }
}
const ASKS = `<button style="position:fixed;inset:0;width:100%" onclick="fetch('/said-'+confirm('Cancel the visit?'))">go</button><script>onload=()=>fetch("/ready")</script>`;
const asks = (hits: string[]) => hits.filter((h) => h.startsWith("/said"));

test("a question that the person brought up stays theirs: the tool neither answers it nor takes it away", { timeout: 60_000 }, () => page(ASKS, async ({ chrome, live, tab, hits }) => {
  const one = viewer(live, `${JSON.stringify({ k: "tap", x: 100, y: 100 })}\n`); // The first tap can come together with the first line.
  await one.sees("ask");
  assert.equal(chrome.dialog, undefined, "as on a Mac, the tool does not know it");
  await assert.rejects(live.rest(tab), { code: "blocked" });
  await live.wake(false);
  // The phone loads the page again.
  one.leaves();
  const two = viewer(live);
  await two.sees("ask");
  assert.deepEqual(asks(hits), []);
  two.does({ k: "answer", yes: true, text: "" });
  await until(() => asks(hits).length > 0);
  assert.deepEqual(asks(hits), ["/said-true"]);
  await two.sees("frame"); // The page goes on, and so can the tool.
  await live.rest(tab);
}));

test("a question that the tool's own press brought up can be answered by the person", { timeout: 60_000 }, () => page(ASKS, async ({ chrome, live, tab, hits }) => {
  await live.rest(tab);
  const { sessionId } = await chrome.send("Target.attachToTarget", { targetId: tab, flatten: true });
  await chrome.send("Page.enable", {}, sessionId);
  chrome.send("Runtime.evaluate", { expression: "document.querySelector('button').click()", userGesture: true }, sessionId).catch(() => {});
  await until(() => chrome.dialog !== undefined);
  await live.rest(); // It is in already, and may go on.
  await live.show(tab);
  await live.wake(false);
  const person = viewer(live);
  await person.sees("ask");
  assert.equal(person.shown.find((s) => s.k === "ask")!.message, "Cancel the visit?");
  person.does({ k: "answer", yes: false, text: "" });
  await until(() => asks(hits).length > 0);
  assert.deepEqual(asks(hits), ["/said-false"]);
  await until(() => chrome.dialog === undefined);
}));

test("what is typed while the tool looks for the login arrives after it, whole and in its order", { timeout: 60_000 }, () => page(`<input autofocus style="position:fixed;inset:0" oninput="fetch('/typed-'+this.value)"><script>onload=()=>fetch("/ready")</script>`, async ({ live, tab, hits }) => {
  const person = viewer(live);
  await person.sees("frame");
  for (let i = 0; i < 30; i++) {
    person.does({ k: "type", back: 0, text: String(i % 10) });
    if (i % 10 === 3) void live.rest(tab);
    if (i % 10 === 7) void live.wake(false);
    await sleep(60);
  }
  const all = "0123456789".repeat(3);
  await until(() => hits.includes(`/typed-${all}`), 10_000, () => hits.at(-1)!);
  assert.ok(!person.shown.some((s) => s.k === "rest"), "that would close the keyboard of the phone");
}));
