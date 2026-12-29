// With "sanite serve", no page that Chrome opens reaches this computer or what is near it.
import assert from "node:assert/strict";
import { createSocket } from "node:dgram";
import { createServer as createHttp } from "node:http";
import { type AddressInfo, createServer } from "node:net";
import { networkInterfaces } from "node:os";
import { test } from "node:test";
import { Chrome } from "../src/chrome.ts";
import type { Options } from "../src/config.ts";
import { sleep, until, World } from "./harness.ts";

/** Runs in the page: every way out that a page has. */
function tryAll(this: void, port: number, udp: number, hosts: string[]) {
  for (const host of hosts) {
    const url = `http://${host}:${port}/`;
    void fetch(`${url}fetch`, { mode: "no-cors" }).catch(() => {});
    new Image().src = `${url}image`;
    navigator.sendBeacon(`${url}beacon`, "x");
    try { new WebSocket(`ws://${host}:${port}/socket`); } catch { /* refused */ }
    new EventSource(`${url}events`);
    document.body.append(Object.assign(document.createElement("iframe"), { src: `${url}frame` }), Object.assign(document.createElement("script"), { src: `https://${host}:${port}/script` }));
    const peer = new RTCPeerConnection({ iceServers: [{ urls: `stun:${host}:${udp}` }, { urls: `turn:${host}:${port}?transport=tcp`, username: "x", credential: "x" }] });
    peer.createDataChannel("x");
    void peer.createOffer().then((o) => peer.setLocalDescription(o));
  }
  void fetch("/leads-there", { mode: "no-cors" }).catch(() => {});
  open("/leads-there");
}

for (const remote of [undefined, true]) test(remote ? "a page reaches nothing near this computer" : "without that protection it would, so the test sees it", { timeout: 60_000 }, async () => {
  const w = await World.create();
  const hits: string[] = [], canary = createServer((s) => { s.on("error", () => {}).on("data", (d) => { hits.push(String(d).split("\r\n")[0]!); s.destroy(); }); }), stun = createSocket("udp4", () => { hits.push("udp"); });
  await new Promise<void>((resolve) => { canary.listen(0, "::", resolve); }); // It hears IPv4 too.
  await new Promise<void>((resolve) => { stun.bind(0, "0.0.0.0", resolve); });
  const { port } = canary.address() as AddressInfo;
  const own = Object.values(networkInterfaces()).flat().find((a) => a && !a.internal && a.family === "IPv4")?.address;
  const hosts = ["127.0.0.1", "localhost", "x.localhost", "[::1]", "[::ffff:127.0.0.1]", "2130706433", "0.0.0.0", ...(own ? [own] : [])];
  const site = createHttp((request, response) => {
    if (request.url === "/leads-there") return void response.writeHead(302, { location: `http://127.0.0.1:${port}/led` }).end();
    response.setHeader("content-type", "text/html").end(`<body><script>(${tryAll.toString()})(${port},${stun.address().port},${JSON.stringify(hosts)})</script>`);
  });
  await new Promise<void>((resolve) => { site.listen(0, "127.0.0.1", resolve); });
  const at = (site.address() as AddressInfo).port;
  const options = { ...w.options, startUrl: `http://127.0.0.1:${at}/`, ...(remote ? { remote: { near: [`127.0.0.1:${at}`], far: true } } : {}) } as Options;
  const chrome = await Chrome.launch(options, `${w.root}/session`);
  try {
    if (!remote) { await until(() => ["fetch", "image", "socket", "frame", "led", "udp"].every((name) => hits.some((h) => h.includes(name))), 15_000, () => hits.join("\n")); return; }
    await sleep(6_000);
    // The page did run: the proxy let it through, and Chrome opened its second tab.
    assert.equal((await chrome.send("Target.getTargets")).targetInfos.filter((t: { type: string }) => t.type === "page").length, 2);
    assert.deepEqual(hits, []);
    // And if somebody types it there.
    await chrome.send("Target.createTarget", { url: `http://127.0.0.1:${port}/typed` });
    await chrome.send("Target.createTarget", { url: "file:///etc/hosts" });
    await sleep(1_000);
    assert.deepEqual(hits, []);
  } finally { await chrome.close(); for (const s of [canary, site]) s.close(); site.closeAllConnections(); stun.close(); await w.close(); }
});
