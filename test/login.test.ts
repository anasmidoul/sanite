import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { connect } from "node:net";
import { describe, test } from "node:test";
import { SECRET } from "./portal.ts";
import { fake, sleep, until, World } from "./harness.ts";

describe("login", { concurrency: 3 }, () => {
test("zero bytes reach Chrome before Enter, whatever else is run", async () => {
  const w = await World.create({}, fake);
  try {
    const login = await w.openLogin();
    const sent = () => readFileSync(`${w.root}/pipe.log`, "utf8");
    await login.type("inspect");
    await login.sees("login does not look finished");
    assert.match((await w.run("status")).out, /waiting for you to finish/);
    for (const args of [["meds"], ["appointments", "--json"], ["inspect", "meds"]]) {
      const r = await w.run(...args);
      assert.equal(r.code, 16);
      assert.equal(r.out, "");
    }
    await sleep(1500);
    assert.equal(sent(), "");
    await login.type("");
    await login.sees("a page that needs you");
    // Which tabs are open, and bring the window forward. Nothing is attached, because the only tab is not on LMS.
    assert.deepEqual(sent().split("\0").filter(Boolean).map((m) => JSON.parse(m).method), ["Target.getTargets", "Target.activateTarget"]);
    login.child.kill("SIGINT");
    await until(() => !w.chromes().length);
  } finally { await w.close(); }
});

test("logging out or giving up before Enter also sends nothing", async () => {
  const w = await World.create({}, fake);
  try {
    const login = await w.openLogin();
    const r = await w.run("logout");
    assert.equal(r.code, 0);
    assert.match(r.out, /temporary data is deleted/);
    assert.equal((await login.done).code, 18);
    assert.equal(readFileSync(`${w.root}/pipe.log`, "utf8"), "");
  } finally { await w.close(); }
});

test("an unfinished login, extra tabs and the person chooser are refused until fixed", async () => {
  const w = await World.create({ loginTab: true }, { loadMs: 25_000 }); // Chrome can be slow to answer right after it starts.
  try {
    const login = await w.openLogin();
    await login.type("");
    await login.sees("login does not look finished");
    await w.userLogsIn();
    await login.type("");
    await login.sees("More than one tab");
    assert.equal((await w.run("meds")).code, 16);
    assert.ok(!login.text.includes(SECRET.password) && !login.text.includes(SECRET.code));
  } finally { await w.close(); }
});

test("a hostile name cannot control the terminal, and a notice stops the login", async () => {
  const w = await World.create({ hostile: true, dialog: true });
  try {
    const login = await w.openLogin();
    await w.userLogsIn();
    await login.type("");
    await login.sees("a page that needs you");
    w.portal.scenario.dialog = false;
    await sleep(600);
    await login.type("");
    await login.sees("right person?");
    assert.ok(login.text.includes(`Record open: ${SECRET.person}[31m]0;pwned2J\n`));
    // oxlint-disable-next-line no-control-regex
    assert.doesNotMatch(login.text, /[\x00-\x09\x0b-\x1f\x7f-\x9f\u202e]/);
  } finally { await w.close(); }
});

test("two LMS tabs are refused", async () => {
  const w = await World.create({ secondTab: true });
  try {
    const login = await w.openLogin();
    await w.userLogsIn();
    await login.type("");
    await login.sees("More than one tab");
  } finally { await w.close(); }
});

test("the person chooser asks the user to choose", async () => {
  const w = await World.create({ chooser: true });
  try {
    const login = await w.openLogin();
    await w.userLogsIn();
    await login.type("");
    await login.sees("Could not tell whose record is open");
  } finally { await w.close(); }
});

test("another person's record is named as such, and 'no' does not open the session", async () => {
  const w = await World.create({ ward: true });
  try {
    const login = await w.openLogin();
    await w.userLogsIn();
    await login.type("");
    await login.sees("right person?");
    assert.ok(login.text.includes(`Record open: ${SECRET.child}`) && login.text.includes(`from the account of ${SECRET.person}`));
    await login.type("n");
    await login.sees("Press Enter when");
    assert.equal((await w.run("meds")).code, 5);
    await login.type("inspect");
    assert.equal((await login.done).code, 0);
    assert.match((await w.run("status")).out, /no person was confirmed/);
    assert.equal((await w.run("appointments")).code, 5);
    assert.equal((await w.run("inspect", "appointments")).code, 0);
  } finally { await w.close(); }
});

test("the socket understands only the named commands", async () => {
  const w = await World.create({}, fake);
  try {
    await w.openLogin();
    const ask = (text: string) => new Promise<string>((resolve) => {
      let out = "";
      const s = connect(`${w.base}/session/socket`);
      s.on("data", (d) => { out += d; }).on("close", () => resolve(out)).on("error", () => resolve(out));
      s.write(text);
    });
    assert.match(await ask("status\n"), /"ok":true/);
    for (const text of ["Runtime.evaluate\n", "attach\n", "confirm\n", '{"cmd":"status"}\n', "status\nlogout\n", "constructor\n", `${"x".repeat(5000)}`]) assert.equal(await ask(text), "", text.slice(0, 30));
    assert.match(await ask("status\n"), /waiting for login/);
    assert.equal(readFileSync(`${w.root}/pipe.log`, "utf8"), "");
  } finally { await w.close(); }
});
});
