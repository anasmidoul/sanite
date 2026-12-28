import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { connect } from "node:net";
import { addAbortSignal } from "node:stream";
import type { Options } from "./config.ts";
import type { AiCommand, BookStep, Command, LoginMessage, PortalLine, Reply } from "./daemon.ts";
import { SaniteError } from "./errors.ts";
import { checkSocket, cleanLeftovers, sessionDir, socketPath } from "./files.ts";

/** Sends one command to the background process. */
export async function ask(name: Command | AiCommand | BookStep | PortalLine, options: Options, signal?: AbortSignal): Promise<unknown> {
  let answer: string | null = null;
  for (const end = Date.now() + 15_000; ; ) {
    await cleanLeftovers(options.base);
    if (!existsSync(sessionDir(options.base))) throw new SaniteError("not_logged_in");
    if (checkSocket(options.base)) answer = await talk(name, options, signal);
    if (signal?.aborted) throw new SaniteError("cancelled");
    if (answer !== null) break;
    // The session is just starting or closing. Say which only when it is settled.
    if (Date.now() > end) throw new SaniteError("busy");
    await new Promise((r) => { setTimeout(r, 200); });
  }
  if (!answer) throw new SaniteError("session_closed");
  const reply = JSON.parse(answer) as Reply;
  if (!reply.ok) throw new SaniteError(reply.error, reply.count, reply.seen);
  return reply.data;
}

/** Returns null if nobody answers at the socket. */
const talk = (name: Command | AiCommand | BookStep | PortalLine, options: Options, signal?: AbortSignal) =>
  new Promise<string | null>((resolve) => {
    let text = "";
    let connected = false;
    const socket = connect(socketPath(options.base), () => { connected = true; });
    if (signal) addAbortSignal(signal, socket); // The background process then stops the command too.
    socket.write(`${name}\n`);
    socket
      .setEncoding("utf8")
      .on("data", (chunk: string) => { text += chunk; })
      .on("error", () => {})
      .on("close", () => resolve(connected ? text : null));
  });

/** Starts the background process, which opens Chrome. It ends with its channel, until the login is settled. */
export function startDaemon(options: Options, region?: string): ChildProcess {
  // Only what Chrome needs: NODE_OPTIONS can open a debugging port, and SSLKEYLOGFILE makes Chrome write its keys to a file.
  const env = Object.fromEntries(["HOME", "USER", "LOGNAME", "PATH", "TMPDIR", "LANG"].map((name) => [name, process.env[name]]));
  return spawn(process.execPath, [...options.daemon, region ?? "", ...(options.remote ? ["serve"] : [])], { env, detached: true, stdio: ["ignore", "ignore", "ignore", "ipc"], cwd: "/" }).setMaxListeners(0);
}

/** Sends one message to the starting background process, if any, and waits for its answer. */
export function exchange(daemon: ChildProcess, message?: LoginMessage): Promise<unknown> {
  const answer = new Promise<unknown>((resolve, reject) => {
    daemon.once("message", (reply: Reply) => (reply.ok ? resolve(reply.data) : reject(new SaniteError(reply.error))));
    daemon.once("error", () => reject(new SaniteError("internal")));
    daemon.once("disconnect", () => reject(new SaniteError("session_closed")));
  });
  if (message) daemon.send(message);
  return answer;
}
