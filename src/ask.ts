import { existsSync } from "node:fs";
import { connect } from "node:net";
import { addAbortSignal } from "node:stream";
import type { Options } from "./config.ts";
import type { AiCommand, BookStep, Command, Reply } from "./daemon.ts";
import { SaludError } from "./errors.ts";
import { checkSocket, cleanLeftovers, sessionDir, socketPath } from "./files.ts";

/** Sends one command to the background process. */
export async function ask(name: Command | AiCommand | BookStep, options: Options, signal?: AbortSignal): Promise<unknown> {
  let answer: string | null = null;
  for (const end = Date.now() + 15_000; answer === null; ) {
    await cleanLeftovers(options.base);
    if (!existsSync(sessionDir(options.base))) throw new SaludError("not_logged_in");
    if (checkSocket(options.base)) answer = await talk(name, options, signal);
    if (signal?.aborted) throw new SaludError("cancelled");
    if (answer !== null) break;
    // The session is just starting or closing. Say which only when it is settled.
    if (Date.now() > end) throw new SaludError("busy");
    await new Promise((r) => { setTimeout(r, 200); });
  }
  if (!answer) throw new SaludError("session_closed");
  const reply = JSON.parse(answer) as Reply;
  if (!reply.ok) throw new SaludError(reply.error, reply.count);
  return reply.data;
}

/** Returns null if nobody answers at the socket. */
const talk = (name: Command | AiCommand | BookStep, options: Options, signal?: AbortSignal) =>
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
