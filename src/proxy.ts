import { lookup } from "node:dns";
import { createServer, request as forward } from "node:http";
import { type AddressInfo, BlockList, connect, isIP, type LookupFunction } from "node:net";
import { networkInterfaces } from "node:os";

/**
 * On a server, Chrome reaches the world only through this, so that no page can reach what is near the server: the server itself, the other sessions,
 * the network around it, or the address where a cloud keeps its keys. The name is looked up here, once, and the connection goes to exactly that address.
 */

const near = new BlockList(), global6 = new BlockList(), special6 = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3], ["168.63.129.16", 32]] as const) near.addSubnet(net, bits);
global6.addSubnet("2000::", 3, "ipv6");
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) special6.addSubnet(net, bits, "ipv6"); // Some of them carry an older address inside.

/** Whether an address is out in the world, and not one of this machine. */
export function isFar(address: string): boolean {
  if (Object.values(networkInterfaces()).some((all) => all?.some((own) => own.address === address))) return false;
  return isIP(address) === 4 ? !near.check(address) : isIP(address) === 6 && global6.check(address, "ipv6") && !special6.check(address, "ipv6");
}

/** Only the addresses of a name that are far. A name can have both kinds. */
const farOnly: LookupFunction = (name, options, done) => lookup(name, { ...options, all: true }, (error, all) => {
  const far = (all ?? []).filter((a) => isFar(a.address));
  if (error || !far.length) return done(error ?? Object.assign(new Error("near"), { code: "ENOTFOUND" }), "", 4);
  if (options.all) return done(null, far); // Node tries them one after the other.
  done(null, far[0]!.address, far[0]!.family);
});

/** "allowed": hosts with their port that may be near. Without "far", they are the only ones. */
export async function openProxy({ near: allowed, far }: { near: string[]; far: boolean }): Promise<number> {
  const way = (host: string, port: number) => {
    const name = host.replace(/^\[|\]$/g, "");
    if (allowed.includes(`${host}:${port}`)) return { host: name.endsWith("localhost") ? "127.0.0.1" : name, port };
    if (!far || !(port === 80 || port === 443 || (port >= 1024 && port <= 65535)) || (isIP(name) && !isFar(name))) return undefined;
    return { host: name, port, lookup: farOnly };
  };
  const server = createServer((request, response) => { // http, without the s
    const refuse = () => { if (response.headersSent) response.destroy(); else response.writeHead(403).end(); };
    let url: URL;
    try { url = new URL(request.url!); } catch { return refuse(); }
    const to = url.protocol === "http:" && way(url.hostname, Number(url.port || 80));
    if (!to) return refuse();
    const { "proxy-connection": _, ...headers } = request.headers;
    const out = forward({ ...to, method: request.method, path: url.pathname + url.search, headers }, (answer) => {
      try { response.writeHead(answer.statusCode!, answer.rawHeaders); } catch { return answer.destroy(), refuse(); } // A site can answer with a number that is none.
      answer.pipe(response).on("error", () => answer.destroy());
    });
    out.on("error", refuse);
    response.on("close", () => out.destroy());
    request.pipe(out);
  });
  server.on("connect", (request, socket, head) => {
    const [, host, port] = /^(.+):(\d+)$/.exec(request.url!) ?? [];
    const to = host && way(host, Number(port));
    if (!to) return void socket.on("error", () => {}).end("HTTP/1.1 403 Forbidden\r\n\r\n");
    const out = connect({ ...to, autoSelectFamily: true }, () => { socket.write("HTTP/1.1 200 OK\r\n\r\n"); out.write(head); socket.pipe(out).pipe(socket); });
    for (const [one, other] of [[socket, out], [out, socket]] as const) one.on("error", () => other.destroy()).on("close", () => other.destroy());
  });
  await new Promise<void>((resolve, reject) => { server.once("error", reject).listen(0, "127.0.0.1", resolve).unref(); });
  return (server.address() as AddressInfo).port;
}
