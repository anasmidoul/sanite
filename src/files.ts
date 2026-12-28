import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, type Stats, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { dirname } from "node:path";
import type { Options } from "./config.ts";
import { SaludError } from "./errors.ts";

// Layout: <base>/session/{owner.json, socket, profile/, downloads/}, and sometimes <base>/booking. "session" is created by an atomic rename,
// so it always holds owner.json and there can only be one.
const OWNER = "owner.json";
export const sessionDir = (base: string) => `${base}/session`;
export const socketPath = (base: string) => `${sessionDir(base)}/socket`;

interface Owner { tool: "salud-cli"; pid: number; started: string }

const mine = (s: Stats) => s.uid === process.getuid!() && (s.mode & 0o077) === 0;
const stat = (path: string) => lstatSync(path, { throwIfNoEntry: false });

/** A private directory of this user, not a link. Anything else is refused. */
function checkDir(path: string): boolean {
  const s = stat(path);
  if (!s) return false;
  if (!s.isDirectory() || !mine(s)) throw new SaludError("unsafe_session");
  return true;
}

/** Whether there is a socket to talk to, after checking who owns it and the folders above it. */
export function checkSocket(base: string): boolean {
  if (!checkDir(base) || !checkDir(sessionDir(base))) return false;
  const s = stat(socketPath(base));
  if (!s) return false;
  if (!s.isSocket() || !mine(s)) throw new SaludError("unsafe_session");
  return true;
}

/**
 * An open question: the person may have sent a booking, and the agenda has not shown it yet. It lies beside the session, because it must
 * outlive it, and holds nothing but the time when it was prepared, whether it was on the older booking site, and until when it can have been sent.
 * "salud" and "salud serve" on one Mac share it, or each could book the same visit. A new one goes to the first of these places. Another one can still lie in the second.
 */
type Places = Pick<Options, "base" | "localBase" | "serveBase">;
const questions = ({ base, localBase, serveBase }: Places) => [...new Set([localBase ?? base, serveBase])].map((folder) => `${folder}/booking`);
const openOnes = (places: Places) => questions(places).filter((path) => stat(path));
export const hasQuestion = (places: Places) => openOnes(places).length > 0;
/** Returns its time, which tells it from any other. */
export function openQuestion(places: Places, older = false): string {
  const path = questions(places)[0]!, time = new Date().toISOString();
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  try { writeFileSync(path, `${time}${older ? " older" : ""}`, { mode: 0o600, flag: "wx" }); } catch (error) {
    throw (error as NodeJS.ErrnoException).code === "EEXIST" ? new SaludError("booking_open") : error; // The other one was faster.
  }
  return time;
}
export const readQuestion = (places: Places) => { const [time, ...more] = readFileSync(openOnes(places)[0]!, "utf8").split(" "); return { time: time!, older: more.includes("older"), sent: more.filter((m) => m !== "older").at(-1) }; };
/** It was sent now, or this is the last moment at which it can have been. The person's "no" counts only some minutes after that. */
export const noteSent = (places: Places) => { for (const path of openOnes(places)) appendFileSync(path, ` ${new Date().toISOString()}`); };
/** If there are two, the other one is asked next. "time": only that one. */
export const closeQuestion = (places: Places, time = "") => { const path = openOnes(places).find((p) => readFileSync(p, "utf8").startsWith(time)); if (path) rmSync(path, { force: true }); };

/** When a process started, to tell it from a later one that reuses its number. */
function startOf(pid: number): string | null {
  try {
    // On Linux, what "ps" says can change by a second. This is counted from the start of the computer, and which start that was.
    if (process.platform === "linux") return `${readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim()} ${readFileSync(`/proc/${pid}/stat`, "utf8").replace(/^.*\) /s, "").split(" ")[19]}`;
    return execFileSync("/bin/ps", ["-o", "lstart=", "-p", String(pid)], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: { LC_ALL: "C", TZ: "UTC" } }).trim() || null;
  } catch {
    return null;
  }
}

export function readOwner(dir: string): Owner | null {
  try {
    const s = lstatSync(`${dir}/${OWNER}`);
    if (!s.isFile() || !mine(s)) return null;
    const owner = JSON.parse(readFileSync(`${dir}/${OWNER}`, "utf8")) as Owner;
    return owner.tool === "salud-cli" && Number.isInteger(owner.pid) && owner.pid > 0 && typeof owner.started === "string" ? owner : null;
  } catch {
    return null;
  }
}

/** Creates the session folder, or fails if there is one already. */
export function claim(base: string): string {
  mkdirSync(base, { recursive: true, mode: 0o700 });
  checkDir(base);
  const draft = `${base}/new-${randomUUID()}`;
  mkdirSync(draft, { mode: 0o700 });
  const owner: Owner = { tool: "salud-cli", pid: process.pid, started: startOf(process.pid) ?? "" };
  writeFileSync(`${draft}/${OWNER}`, JSON.stringify(owner), { mode: 0o600 });
  try {
    renameSync(draft, sessionDir(base));
  } catch {
    rmSync(draft, { recursive: true, force: true });
    throw new SaludError(readOwner(sessionDir(base)) ? "already_open" : "unsafe_session");
  }
  return sessionDir(base);
}

/** Chrome processes still using a profile inside this folder. */
function browsersOf(dir: string): number[] {
  const list = execFileSync("/bin/ps", ["-axww", "-o", "pid=,command="], { encoding: "utf8", maxBuffer: 64 << 20 });
  return list.split("\n").filter((line) => line.includes(`=${dir}/profile`)).map((line) => Number.parseInt(line, 10)).filter((pid) => pid > 0 && pid !== process.pid);
}

/**
 * Ends any browser left on the profile, then deletes the folder. It is first renamed, in one step, so that a new
 * login can take the name "session" at once and this cleanup can never touch it. Only on a full disk it must delete first.
 */
export async function destroy(dir: string, owner = readOwner(dir)): Promise<void> {
  // Somebody else may have cleaned up meanwhile, and the name may already belong to a new session.
  const replaced = () => JSON.stringify(readOwner(dir)) !== JSON.stringify(owner);
  for (let i = 0; ; i++) {
    const pids = browsersOf(dir);
    if (replaced()) return;
    if (!pids.length) break;
    if (i === 50) throw new SaludError("not_deleted");
    for (const pid of pids) {
      try { process.kill(pid, i < 15 ? "SIGTERM" : "SIGKILL"); } catch { /* already gone */ }
    }
    await new Promise((r) => { setTimeout(r, 200); });
  }
  const doomed = `${dirname(dir)}/new-${randomUUID()}`;
  try {
    // The marker goes last: if this process dies halfway, the next start can still tell that the rest is ours.
    const options = { recursive: true, force: true, maxRetries: 5, retryDelay: 100 };
    try {
      renameSync(dir, doomed);
    } catch (error) {
      // A full disk refuses to rename, but still deletes. That also makes room for the rename.
      if ((error as NodeJS.ErrnoException).code !== "ENOSPC") throw error;
      for (const name of ["profile", "downloads"]) {
        await rm(`${dir}/${name}`, options);
        if (replaced()) return;
      }
      renameSync(dir, doomed);
    }
    for (const name of readdirSync(doomed)) if (name !== OWNER) await rm(`${doomed}/${name}`, options);
    await rm(doomed, options);
  } catch {
    if (existsSync(doomed) || JSON.stringify(readOwner(dir)) === JSON.stringify(owner ?? "none")) throw new SaludError("not_deleted");
  }
}

/** Removes what a killed session left behind. Touches only folders that this tool marked and whose process is gone. */
export async function cleanLeftovers(base: string): Promise<void> {
  if (!checkDir(base)) return;
  for (const name of readdirSync(base)) {
    if (name !== "session" && !/^new-[0-9a-f-]{36}$/.test(name)) continue;
    const dir = `${base}/${name}`;
    checkDir(dir);
    const owner = readOwner(dir);
    if (owner && startOf(owner.pid) !== owner.started) await destroy(dir, owner);
    // A crash between two system calls can leave an empty draft. A recent one may be another login starting right now.
    else if (!owner && (stat(dir)?.mtimeMs ?? Infinity) < Date.now() - 60_000) try { rmdirSync(dir); } catch { /* not empty: not provably ours, so it stays */ }
  }
}
