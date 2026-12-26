import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { describe, test } from "node:test";
import { SECRET } from "./portal.ts";
import { fake, processes, sleep, until, World } from "./harness.ts";

const secrets = Object.values(SECRET);
const left = (w: World) => (existsSync(w.base) ? readdirSync(w.base) : []);
const daemons = (w: World) => processes(`daemon-entry.ts ${w.config}`);
async function gone(w: World) {
  await until(() => !w.chromes().length && !daemons(w).length && !left(w).length, 15_000, () => `left: ${left(w)} ${w.chromes()} ${daemons(w)}`);
}
const inWorld = (name: string, body: (w: World) => Promise<void>, options = {}, scenario = {}) =>
  test(name, async () => {
    const w = await World.create(scenario, options);
    try { await body(w); } finally { await w.close(); }
  });

describe("lifecycle", { concurrency: 3 }, () => {
  inWorld("no secret is written by the tool, and nothing is left after logout", async (w) => {
    // What a developer may have set opens no port and writes no keys.
    w.env = { ...process.env, NODE_OPTIONS: "--inspect=0", SSLKEYLOGFILE: `${w.root}/keys` };
    await w.login();
    w.env = process.env;
    assert.ok(!/SSLKEYLOGFILE|NODE_OPTIONS/.test(execFileSync("/bin/ps", ["-Eww", "-o", "command=", "-p", [...w.chromes(), ...daemons(w)].join(",")], { encoding: "utf8" })));
    for (const args of [["meds"], ["appointments"], ["inspect", "meds"]]) assert.equal((await w.run(...args)).code, 0);
    const session = `${w.base}/session`;
    assert.deepEqual(readdirSync(session).sort(), ["downloads", "owner.json", "profile", "socket"]);
    for (const [path, mode] of [[w.base, 0o700], [session, 0o700], [`${session}/profile`, 0o700], [`${session}/downloads`, 0o700], [`${session}/socket`, 0o600], [`${session}/owner.json`, 0o600]] as const) assert.equal(lstatSync(path).mode & 0o777, mode, path);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(`${session}/owner.json`, "utf8"))), ["tool", "pid", "started"]);
    const preferences = JSON.parse(readFileSync(`${session}/profile/Default/Preferences`, "utf8"));
    assert.equal(preferences.credentials_enable_service, false);
    assert.equal(preferences.profile.password_manager_enabled, false);
    assert.equal(preferences.translate.enabled, false); // Nobody else's words, and no page text for Google.
    assert.equal(preferences.download.default_directory, `${session}/downloads`);
    // Nobody but this test (the portal) listens on a port: no debugging port is open.
    const listening = execFileSync("/usr/sbin/lsof", ["-nP", "-a", "-iTCP", "-sTCP:LISTEN", "-t", "-p", [process.pid, ...w.chromes(), ...daemons(w)].join(",")], { encoding: "utf8" });
    assert.equal(listening.trim(), String(process.pid));
    for (const secret of [SECRET.token, SECRET.code, SECRET.password, SECRET.api, SECRET.attribute]) assert.ok(!w.printed.includes(secret));
    await w.run("logout");
    await gone(w);
    for (const secret of secrets) {
      const hits = execFileSync("/bin/sh", ["-c", 'grep -rlaF -- "$1" "$2" || true', "sh", secret, w.root], { encoding: "utf8" });
      assert.equal(hits, "", secret);
    }
  });

  inWorld("the background process is killed: Chrome exits by itself, the next command cleans up", async (w) => {
    await w.login();
    process.kill(w.owner().pid, "SIGKILL");
    await until(() => !w.chromes().length);
    assert.deepEqual(left(w), ["session"]);
    assert.equal((await w.run("status")).out, "No session is open.\n");
    await gone(w);
    assert.equal((await w.run("meds")).code, 3);
  });

  inWorld("a closed window ends the session, although Chrome goes on without one", async (w) => {
    const login = await w.openLogin();
    writeFileSync(`${w.root}/pipe.log.tabs`, JSON.stringify([`${w.options.origin}/v2/medicacio`]));
    await login.type("");
    await login.sees("Press Enter when you are logged in");
    assert.equal(daemons(w).length, 1);
    writeFileSync(`${w.root}/pipe.log.tabs`, "[]");
    const r = await login.done;
    assert.equal(r.code, 18, r.out + r.err);
    await gone(w);
  }, fake);

  inWorld("data that cannot be deleted is not called deleted", async (w) => {
    await w.login();
    const locked = `${w.base}/session/profile/locked`;
    mkdirSync(`${locked}/in`, { recursive: true });
    chmodSync(locked, 0o500);
    const r = await w.run("logout");
    assert.equal(r.code, 38, r.out);
    assert.match(r.err, /could not all be deleted[^]*can hold your login[^]*status/);
    assert.equal((await w.run("status")).code, 38);
    const rest = left(w)[0]!;
    chmodSync(`${w.base}/${rest}/profile/locked`, 0o700);
    assert.equal((await w.run("status")).out, "No session is open.\n");
    await gone(w);
  });

  inWorld("a session whose folder was deleted ends, and leaves a newer session alone", async (w) => {
    await w.login();
    const [old] = daemons(w);
    const held = [old!, ...w.chromes()];
    for (const pid of held) process.kill(pid, "SIGSTOP"); // It notices only once the new one is there, and its Chrome cannot put the folder back.
    rmSync(`${w.base}/session`, { recursive: true, force: true, maxRetries: 5 });
    await w.login();
    for (const pid of held) process.kill(pid, "SIGCONT");
    await until(() => !daemons(w).includes(old!));
    assert.equal((await w.run("meds")).code, 0);
    assert.equal(daemons(w).length, 1);
  }, { idleMs: 60_000 });

  inWorld("Chrome is killed: everything is removed", async (w) => {
    await w.login();
    execFileSync("/bin/kill", ["-9", ...w.chromes().map(String)]);
    await gone(w);
    assert.equal((await w.run("meds")).code, 3);
  });

  inWorld("the background process is told to stop: everything is removed", async (w) => {
    await w.login();
    process.kill(w.owner().pid, "SIGTERM");
    await gone(w);
  });

  inWorld("the login command is killed before the person is confirmed: everything is removed", async (w) => {
    const login = await w.openLogin();
    await w.userLogsIn();
    await login.type("");
    await login.sees("right person?");
    login.child.kill("SIGKILL");
    await gone(w);
  });

  inWorld("one session and one command at a time", async (w) => {
    w.portal.scenario.delay = 500;
    await w.login();
    const first = w.run("meds");
    await until(() => w.portal.clicks.length > 0);
    const [second, status, again] = await Promise.all([w.run("appointments"), w.run("status"), w.finish(w.spawn("login"))]);
    assert.equal(second.code, 11);
    assert.equal(status.code, 0);
    assert.equal(again.code, 13);
    assert.equal((await first).code, 0);
    assert.equal((await w.run("appointments")).code, 0);
  });

  inWorld("two logins at the same moment: exactly one opens", async (w) => {
    const [a, b] = [w.spawn("login"), w.spawn("login")];
    const texts = ["", ""];
    [a, b].forEach((c, i) => { c.stdout!.on("data", (d) => { texts[i] += d; }); c.stderr!.on("data", (d) => { texts[i] += d; }); });
    await until(() => texts.some((t) => t.includes("Press Enter")) && texts.some((t) => t.includes("already have a session open")), 15_000, () => texts.join("\n---\n"));
    a.kill(); b.kill();
    await gone(w);
  });

  inWorld("a command that is interrupted stops the read, and the next one works", async (w) => {
    w.portal.scenario.delay = 800;
    await w.login();
    const child = w.spawn("meds");
    const done = w.finish(child);
    await until(() => w.portal.clicks.length > 0);
    child.kill("SIGINT");
    assert.equal((await done).out, "");
    await sleep(1500);
    assert.ok(!w.portal.clicks.includes("card 2"));
    w.portal.scenario.delay = 50;
    assert.equal((await w.run("meds")).code, 0);
  });

  inWorld("logout stops a running read", async (w) => {
    w.portal.scenario.delay = 800;
    await w.login();
    const reading = w.run("meds");
    await until(() => w.portal.clicks.length > 0);
    assert.equal((await w.run("logout")).code, 0);
    const r = await reading;
    assert.ok([15, 18].includes(r.code!), String(r.code));
    assert.equal(r.out, "");
    await gone(w);
  });

  inWorld("a page that never answers ends as a temporary fault, and logout still works", async (w) => {
    await w.login();
    w.portal.scenario.stalled = true;
    const r = await w.run("meds");
    assert.equal(r.code, 10, r.err);
    assert.equal(r.out, "");
    const reading = w.run("appointments");
    await sleep(1500);
    assert.equal((await w.run("logout")).code, 0);
    assert.equal((await reading).out, "");
    await gone(w);
  });

  inWorld("a dead page cannot keep the session open", async (w) => {
    await w.login();
    for (const pid of w.chromes()) if (processes("--type=renderer").includes(pid)) process.kill(pid, "SIGSTOP");
    const r = await w.run("logout");
    assert.match(r.out, /could not be confirmed[^]*Chrome is closed/);
    await gone(w);
  });

  inWorld("a new login right after leaving the last one works, and no cleanup touches it", async (w) => {
    for (const pause of [0, 60, 120]) {
      const first = await w.openLogin();
      first.child.kill("SIGINT");
      await sleep(pause);
      await w.openLogin().then((l) => l.child.kill("SIGKILL"));
    }
    await gone(w);
    const login = await w.openLogin();
    process.kill(w.owner().pid, "SIGKILL");
    await login.done;
    const [, , next] = await Promise.all([w.run("status"), w.run("status"), sleep(40).then(() => w.openLogin()), w.run("status")]);
    await sleep(1500);
    assert.match((await w.run("status")).out, /waiting for you to finish/);
    next.child.kill("SIGINT");
    await gone(w);
  }, fake);

  inWorld("logout never says there is no session while one is closing", async (w) => {
    await w.login();
    const results = await Promise.all([w.run("logout"), w.run("logout"), sleep(300).then(() => w.run("status"))].map((p) => p.then((r) => ({ ...r, left: left(w).includes("session") }))));
    for (const r of results) assert.ok(!r.left || r.out.startsWith("A session is open"), r.out + r.err);
    // The second logout waited for the first, and both saw LMS close the session.
    for (const r of results.slice(0, 2)) assert.deepEqual([r.code, r.out], [0, "Chrome is closed and its temporary data is deleted.\n"]);
    assert.deepEqual(w.portal.clicks, ["logout", "logout yes"]);
    await gone(w);
  });

  inWorld("a socket open to others is refused", async (w) => {
    const login = await w.openLogin();
    chmodSync(`${w.base}/session/socket`, 0o666);
    assert.equal((await w.run("status")).code, 12);
    login.child.kill("SIGINT");
    await gone(w);
  }, fake);

  inWorld("an unfinished login closes by itself, and an unused session does not", async (w) => {
    await w.openLogin();
    await gone(w);
    await w.login();
    await sleep(12_000);
    assert.match((await w.run("status")).out, /^A session is open\. It stays open for 24 h at most\./);
  }, { idleMs: 9_000 });
  inWorld("a session closes at its total limit even if used", async (w) => {
    await w.login();
    w.portal.scenario.delay = 20_000;
    assert.equal((await w.run("meds")).code, 18); // Cut off by the limit, and told so.
    for (const end = Date.now() + 9_000; Date.now() < end && left(w).length; await sleep(300)) await w.run("status");
    await gone(w);
  }, { totalMs: 8_000, idleMs: 60_000, loadMs: 30_000 });

  inWorld("without Chrome, login says so and leaves nothing", async (w) => {
    assert.equal((await w.finish(w.spawn("login"))).code, 14);
    await gone(w);
  }, { chrome: ["/nonexistent/chrome"] });

  inWorld("wrong commands do nothing", async (w) => {
    for (const args of [["reports", "0"], ["reports", "3", "--json"], ["reports", "3", "window"], ["reports", "3", "4"], ["status", "--json"], ["meds", "--verbose"], ["inspect"], ["inspect", "home"], ["inspect", "page", "--json"], ["eval", "1"]]) assert.equal((await w.run(...args)).code, 2, args.join(" "));
    assert.match((await w.run()).out, /Unofficial/);
    assert.ok(!existsSync(w.base));
  });
});
