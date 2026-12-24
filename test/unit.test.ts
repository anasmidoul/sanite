import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { after, test } from "node:test";
import { PRODUCTION } from "../src/config.ts";
import { ERRORS, SaludError } from "../src/errors.ts";
import { checkSocket, claim, cleanLeftovers, sessionDir, socketPath } from "../src/files.ts";
import { isShape, placeOf } from "../src/lms.ts";
import { clean, human, json, outline } from "../src/render.ts";
import { processes, until } from "./harness.ts";

const root = realpathSync(mkdtempSync(`${tmpdir()}/salud-unit-`));
after(() => rmSync(root, { recursive: true, force: true }));
let n = 0;
const fresh = () => `${root}/b${n++}`;
const fails = (code: string) => (e: unknown) => e instanceof SaludError && e.code === code;

test("only logged-in LMS pages count as LMS", () => {
  const at = (url: string) => placeOf(url, PRODUCTION);
  for (const path of ["home", "medicacio", "cites-agenda/agenda", "ajuda/faqs"]) assert.equal(at(`https://lamevasalut.gencat.cat/v2/${path}?x=1#y`), "lms");
  for (const path of ["", "v2", "v2/", "v2#code=abc", "v2/ajuda/entrar", "v2/acces-homologada/123", "v2/logout"]) assert.equal(at(`https://lamevasalut.gencat.cat/${path}`), "login", path);
  assert.equal(at("https://acces.lamevasalut.gencat.cat/v2/home"), "login");
  assert.equal(at("https://lamevasalut.gencat.cat/v2/triar-perfil"), "chooser");
  assert.equal(at("https://salut.queue-it.net/?c=salut"), "queue");
  for (const url of [
    "http://lamevasalut.gencat.cat/v2/home", "https://lamevasalut.gencat.cat.evil.example/v2/home", "https://evil.example/v2/home", "https://lamevasalut.gencat.cat:444/v2/home",
    "https://xlamevasalut.gencat.cat/v2/home", "https://notqueue-it.net/", "https://lamevasalut.gencat.cat/v2/unauthorized", "https://lamevasalut.gencat.cat/group/cps/x", "about:blank", "chrome-error://chromewebdata/", "",
  ]) assert.equal(at(url), "other", url);
});

test("terminal control characters never reach the terminal", () => {
  assert.equal(clean("a\u001b[31mb\u0007c\u009b2Jd\u202ee\u0000\u007f\rf\tg"), "a[31mbc2Jde\nf g");
  const nasty = "\u001b]0;x\u0007\n2. FAKE ITEM";
  const med = {
    name: nasty, asNeeded: false, activeIngredient: nasty, doseAndFrequency: nasty, mealDoses: [{ meal: nasty, dose: nasty }], route: null, duration: null, validity: null, comments: null,
    prescriber: { name: null, specialty: null, centre: null }, lastDispensing: { product: null, date: null, place: null }, availability: null, notices: [nasty], notFound: [],
  };
  const result = { screen: "meds" as const, readAt: new Date(0).toISOString(), person: { account: "a", name: nasty }, items: [med], allPagesRead: false, lmsNotices: [nasty] };
  for (const text of [human(result), json(result)]) {
    // oxlint-disable-next-line no-control-regex
    assert.doesNotMatch(text, /[\x00-\x09\x0b-\x1f\x7f-\x9f]/);
    assert.match(text, /PARTIAL/);
    assert.doesNotMatch(text, /^2\. FAKE/m);
  }
});

test("inspect accepts numbers only, and prints only its own words", () => {
  assert.ok(isShape([0, -1, -2, 3, 0, [[1, 2, -1, -1, 2, []]]]));
  for (const bad of ["x", [0, 0, 0, "Maria", 0, []], [0, 0, 0, 0, 0, ["Maria"]], [9999, 0, 0, 0, 0, []], [0, 0, 0, 0, 0.5, []], [0, 0, 0, 0, 0, [], "Maria"], [0, 0, 0, 0, 0]]) assert.ok(!isShape(bad), JSON.stringify(bad));
  assert.equal(outline([-2, -2, -2, -2, 1, []]), "other-element role=other label=(hidden) (text hidden) [frame, same site]");
});

test("every error has its own exit code, and none can be read as an empty list", () => {
  const codes = Object.values(ERRORS).map(([code]) => code as number);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(codes.every((c) => c > 0));
  for (const [, message] of Object.values(ERRORS)) assert.doesNotMatch(message, /shows no|no active|no upcoming/i);
});

test("a session folder that is open to others, a link, or not ours is refused", async () => {
  const base = fresh();
  assert.equal(checkSocket(base), false);
  claim(base);
  assert.equal(checkSocket(base), false);
  assert.throws(() => claim(base), fails("already_open"));
  const server = createServer().listen(socketPath(base));
  await new Promise((r) => { server.once("listening", r); });
  chmodSync(socketPath(base), 0o600);
  assert.equal(checkSocket(base), true);
  for (const [path, mode, good] of [[socketPath(base), 0o666, 0o600], [sessionDir(base), 0o755, 0o700], [base, 0o770, 0o700]] as const) {
    chmodSync(path, mode);
    assert.throws(() => checkSocket(base), fails("unsafe_session"), path);
    chmodSync(path, good);
  }
  const real = process.getuid!;
  process.getuid = () => real() + 1;
  try { assert.throws(() => checkSocket(base), fails("unsafe_session")); } finally { process.getuid = real; }
  server.close();

  const link = fresh();
  symlinkSync(base, link);
  assert.throws(() => checkSocket(link), fails("unsafe_session"));
  await assert.rejects(cleanLeftovers(link), fails("unsafe_session"));
  const file = fresh();
  claim(file);
  writeFileSync(socketPath(file), "", { mode: 0o600 });
  assert.throws(() => checkSocket(file), fails("unsafe_session"));
});

test("cleanup removes only folders this tool marked, whose process is gone", async () => {
  const base = fresh();
  mkdirSync(base, { mode: 0o700 });
  const make = (name: string, owner?: object) => {
    mkdirSync(`${base}/${name}/profile`, { recursive: true, mode: 0o700 });
    if (owner) writeFileSync(`${base}/${name}/owner.json`, JSON.stringify(owner), { mode: 0o600 });
  };
  const dead = { tool: "salud-cli", pid: 999_999, started: "Mon Jan  1 00:00:00 2001" };
  make("new-00000000-0000-0000-0000-000000000001", dead);
  make("new-00000000-0000-0000-0000-000000000002", { ...dead, tool: "other" });
  make("new-00000000-0000-0000-0000-000000000003");
  make("photos", dead);
  make("session", { ...dead, pid: process.pid }); // The number was reused by another process.
  spawn("/bin/sh", ["-c", "sleep 60; exit", `--user-data-dir=${base}/session/profile`]);
  await until(() => processes(`--user-data-dir=${base}/session/profile`).length > 0);
  await cleanLeftovers(base);
  assert.equal(processes(`--user-data-dir=${base}/session/profile`).length, 0);
  assert.ok(!existsSync(`${base}/session`));
  assert.ok(!existsSync(`${base}/new-00000000-0000-0000-0000-000000000001`));
  for (const kept of ["new-00000000-0000-0000-0000-000000000002", "new-00000000-0000-0000-0000-000000000003", "photos"]) assert.ok(existsSync(`${base}/${kept}/profile`), kept);

  make("session");
  await cleanLeftovers(base);
  assert.throws(() => claim(base), fails("unsafe_session"));
  assert.ok(existsSync(`${base}/session/profile`));
});
