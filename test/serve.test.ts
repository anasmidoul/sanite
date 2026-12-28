import assert from "node:assert/strict";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { read, until } from "./harness.ts";
import { SECRET } from "./portal.ts";
import { Phone, Remote } from "./remote.ts";

test("the whole way from a phone: connect with the key, log in through the link, read, a report, log out", { timeout: 240_000 }, async () => {
  const r = await Remote.create(), { w } = r, phone = await Phone.open(w);
  try {
    const ai = await r.connect(phone);
    const waiting = read(await ai.call("log_in"));
    assert.equal(waiting.outcome, "waiting");
    assert.match(waiting.link, new RegExp(`^${r.url}/window/[\\w-]{43}$`));
    await r.logIn(phone, waiting.link);
    const open = read(await ai.call("log_in"));
    assert.deepEqual([open.outcome, open.ownRecord], ["open", true]);
    assert.deepEqual(w.portal.typed, [{ kind: "Passaport", number: "Ñ-12345678", code: "123456" }]);
    await phone.sees("!document.getElementById('end').hidden");
    assert.equal(await phone.run("document.getElementById('screen').width"), 0, "the picture is gone");
    if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/end.png`, await phone.picture());

    const visits = read(await ai.call("list_appointments"));
    assert.equal(visits.items.length, 2);
    const reports = read(await ai.call("list_reports"));
    const report = read(await ai.call("read_report", { id: reports.items[0].id }));
    assert.match(JSON.stringify(report.items ?? report.pages), /Zimbrina|Hemoglob/i);
    assert.equal(read(await ai.call("log_out")).outcome, "closed");
    assert.deepEqual(w.chromes(), []);
    assert.ok(!existsSync(`${w.base}/session`), readdirSync(w.base).join(" "));
    for (const secret of [SECRET.person, SECRET.token, SECRET.code, SECRET.password, "12345678", "123456"]) assert.ok(!w.printed.includes(secret), secret);
    await ai.close();
  } finally { await phone.close(); await r.close(); }
});

test("the link: for the first browser alone, until there is another one; and a login with a second window, a wrong code and a cut line", { timeout: 240_000 }, async () => {
  const r = await Remote.create(), { w } = r, [phone, other] = await Promise.all([Phone.open(w), Phone.open(w, "other")]);
  try {
    const ai = await r.connect(phone), { link: first } = read(await ai.call("log_in"));
    // What only looks at links does not use one up.
    assert.equal((await fetch(first)).status, 200);
    const { link } = read(await ai.call("show_window"));
    assert.notEqual(link, first);
    assert.equal((await fetch(first)).status, 410);
    await phone.goto(link);
    await phone.tap("button.go");
    await phone.sees("document.getElementById('host')?.textContent.startsWith('localhost:')");

    await other.goto(link);
    assert.match(await other.text(), /navegador|browser/);
    assert.ok(!(await other.run("document.querySelector('canvas, button')")));
    for (const [path, method] of [["", "POST"], ["/live", "GET"], ["/do", "POST"], ["/end", "POST"]] as const) assert.equal((await fetch(link + path, { method, headers: { cookie: `__Secure-window=${"a".repeat(43)}` } })).status, 403, path);
    const cookie = (await phone.send("Network.getCookies", { urls: [link] })).cookies[0];
    assert.deepEqual([cookie.httpOnly, cookie.secure, cookie.sameSite, cookie.path], [true, true, "Strict", new URL(link).pathname]);
    const mine = (body: string) => fetch(`${link}/do`, { method: "POST", headers: { cookie: `${cookie.name}=${cookie.value}`, "content-type": "application/json" }, body });
    for (const body of ["", "{}", "[1]", '[{"k":"eval","text":"1"}]', '[{"k":"tap","x":-1,"y":5}]', `[${'{"k":"back"},'.repeat(60)}{"k":"back"}]`]) assert.equal((await mine(body)).status, 400, body);
    // The same browser may load it again.
    await phone.goto(link);
    await phone.sees("document.getElementById('screen')?.width > 300");

    // Far down on the page and back, with the finger.
    await until(() => w.portal.where.size?.x === 390);
    const drag = (from: number, to: number) => phone.send("Input.synthesizeScrollGesture", { x: 200, y: from, yDistance: to - from, speed: 2000, gestureSourceType: "touch" });
    await drag(650, 100);
    await drag(650, 100);
    await until(() => w.portal.where.low!.y < w.portal.where.size!.y, 15_000, () => JSON.stringify(w.portal.where));
    await phone.inside(w, "low");
    await until(() => w.portal.pressed.includes("low"));
    await drag(100, 650);
    await drag(100, 650);
    await until(() => w.portal.where.kind!.y > 100);

    // The login goes on in a window of its own, with a wrong code first. In between the phone has no signal.
    await phone.inside(w, "other");
    await until(() => Boolean(w.portal.where.code), 15_000, () => JSON.stringify(w.portal.where));
    await phone.sees("!document.getElementById('shut').hidden");
    await phone.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await phone.inside(w, "code");
    await phone.type("1");
    await phone.sees("document.getElementById('say').textContent");
    if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/lost.png`, await phone.picture());
    await phone.send("Network.emulateNetworkConditions", { offline: false, latency: 200, downloadThroughput: -1, uploadThroughput: -1 });
    await phone.goto(link);
    await phone.sees("document.getElementById('screen')?.width > 300");
    await phone.inside(w, "code");
    await phone.type("99");
    await phone.inside(w, "enter");
    await until(() => w.portal.pressed.includes("wrong code"));
    assert.deepEqual(w.portal.typed, []);
    await phone.inside(w, "code");
    for (let i = 0; i < 3; i++) await phone.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 });
    await phone.type("123456");
    await phone.inside(w, "enter");
    assert.equal(read(await ai.call("log_in")).outcome, "open");
    assert.deepEqual(w.portal.typed, [{ kind: "", number: "", code: "123456" }]);
    await phone.sees("!document.getElementById('end').hidden");
    assert.equal((await mine('[{"k":"back"}]')).status, 410, "the link ends with the login");
    await ai.close();
  } finally { await Promise.all([phone.close(), other.close()]); await r.close(); }
});
