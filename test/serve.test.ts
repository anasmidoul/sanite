import assert from "node:assert/strict";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { type AddressInfo, connect } from "node:net";
import { test } from "node:test";
import { socketPath } from "../src/files.ts";
import { read, sleep, until } from "./harness.ts";
import { SECRET } from "./portal.ts";
import { RegionWorld } from "./region.ts";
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
    assert.deepEqual([cookie.httpOnly, cookie.secure, cookie.sameSite, cookie.path], [true, true, "Lax", new URL(link).pathname]);
    const mine = (body: string) => fetch(`${link}/do`, { method: "POST", headers: { cookie: `${cookie.name}=${cookie.value}`, "content-type": "application/json" }, body });
    for (const body of ["", "{}", "[1]", '[{"k":"eval","text":"1"}]', '[{"k":"tap","x":-1,"y":5}]', `[${'{"k":"back"},'.repeat(60)}{"k":"back"}]`]) assert.equal((await mine(body)).status, 400, body);
    // More than strangers may send: a finger that scrolls does that.
    for (let i = 0; i < 28; i++) assert.deepEqual([...new Set((await Promise.all(Array.from({ length: 25 }, () => mine("[]")))).map((a) => a.status))], [204]);
    // The same browser may load it again, also by the link in the chat, which is another site.
    const chat = createServer((_, response) => { response.setHeader("content-type", "text/html").end(`<meta name="viewport" content="width=device-width"><a href="${link}" style="font-size:3rem">link</a>`); });
    await new Promise<void>((resolve) => { chat.listen(0, "127.0.0.1", resolve); });
    await phone.goto(`http://127.0.0.1:${(chat.address() as AddressInfo).port}/`);
    await phone.tap("a");
    await phone.sees("document.getElementById('screen')?.width > 300");
    chat.close();
    chat.closeAllConnections();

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
    await phone.tap("#shut");
    await until(() => Boolean(w.portal.where.kind));
    await phone.sees("document.getElementById('shut').hidden");

    // Back in the first one. The phone loses the page while the portal asks something.
    await phone.inside(w, "kind");
    await phone.sees("document.getElementById('ask').open");
    await phone.tap("#options button:nth-child(2)");
    await phone.inside(w, "number");
    await phone.type("124");
    for (let i = 0; i < 2; i++) await phone.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 });
    await phone.type("7");
    await phone.inside(w, "go");
    await phone.sees("document.getElementById('ask').open");
    await phone.goto(link);
    await phone.sees("document.getElementById('ask')?.open");
    await phone.tap("#yes");
    await phone.inside(w, "code");
    await phone.type("123456");
    await phone.inside(w, "enter");
    assert.equal(read(await ai.call("log_in")).outcome, "open");
    assert.deepEqual(w.portal.typed, [{ kind: "DNI", number: "17", code: "123456" }]);
    await phone.sees("!document.getElementById('end').hidden");
    assert.equal((await mine('[{"k":"back"}]')).status, 410, "the link ends with the login");
    await ai.close();
  } finally { await Promise.all([phone.close(), other.close()]); await r.close(); }
});

test("two AI programs of one owner share the session: a booking with a yes, a cancelled call, show_window, the portal's own end, and a restart", { timeout: 240_000 }, async () => {
  const r = await Remote.create(), { w } = r, phone = await Phone.open(w);
  try {
    const claude = await r.connect(phone), other = await r.connect(phone, r.key, "auto");
    assert.notEqual(claude.client.getNegotiatedProtocolVersion(), other.client.getNegotiatedProtocolVersion(), "the older protocol and the newer one");
    await r.loggedIn(claude, phone);
    assert.equal(read(await other.call("log_in")).outcome, "open");

    const id = read(await other.call("list_visit_reasons")).items[0].id, slot = { id, day: "2032-12-31", time: "08:45" };
    assert.equal(read(await claude.call("prepare_booking", slot)).outcome, "ready");
    assert.deepEqual(w.portal.scenario.booked, []);
    assert.equal((await claude.call("send_booking", slot)).isError, true, "without the yes");
    assert.equal(read(await claude.call("send_booking", { ...slot, patientSaidYes: true })).outcome, "booked");
    assert.deepEqual(w.portal.scenario.booked, [["2032-12-31", "08:45"]]);

    // Each protocol has its own way to cancel. What is cancelled stops in Chrome too, so the next one is quick.
    for (const ai of [claude, other]) {
      w.portal.scenario.quiet = 5_000;
      const stop = new AbortController(), asked = ai.call("list_prescriptions", {}, { signal: stop.signal });
      setTimeout(() => stop.abort(), 1_500);
      await assert.rejects(asked);
      w.portal.scenario.quiet = 0;
      const began = Date.now();
      assert.equal(read(await other.call("session_status")).state, "open");
      assert.ok(Date.now() - began < 3_000, `${Date.now() - began} ms`);
    }

    // The link again, to look at something, until the tool has read what it wanted.
    const { link } = read(await claude.call("show_window"));
    await phone.goto(link);
    await phone.tap("button.go");
    await phone.sees("document.getElementById('screen')?.width > 300");
    assert.equal(await phone.run("document.getElementById('host').textContent.split(' ')[0]"), new URL(w.portal.origin).host);
    read(await other.call("list_prescriptions"));
    await phone.sees("!document.getElementById('end').hidden");
    assert.equal((await fetch(link)).status, 410);

    w.portal.scenario.expireAt = 0;
    w.portal.scenario.loggedIn = false;
    const ended = await claude.call("list_reports");
    assert.ok(ended.isError);
    assert.match(ended.content[0]!.text, /Call log_in now/);
    assert.deepEqual(w.chromes(), []);

    // A restart: the programs are still connected, a login that waited is gone, and nothing of it stays.
    w.portal.scenario.expireAt = null;
    const { link: waiting } = read(await claude.call("log_in"));
    await r.stop();
    assert.deepEqual(w.chromes(), []);
    assert.ok(!existsSync(`${w.base}/session`));
    await r.start();
    assert.equal((await fetch(waiting)).status, 410);
    const again = await r.again(claude.provider);
    assert.equal(read(await again.call("session_status")).state, "closed");
    await Promise.all([claude, other, again].map((p) => p.close()));
  } finally { await phone.close(); await r.close(); }
});

test("another region: the patient says that they are in, and a login that the portal asks for again is done through a new link", { timeout: 240_000 }, async () => {
  const w = await RegionWorld.open("invented", { pages: { "home.html": "<h1>Inicio</h1><p>ANA INVENTADA</p>", "appointments.html": "<h1>Citas</h1><p>02/02/2033 Medicina de familia</p>", "login/x.html": '<h1>Entrar</h1><input type="password">', "reports.html": '<script>location="/login/x.html"</script>' }, change: { name: "Invented", login: "^portal\\.test/login", sections: { appointments: { url: "https://portal.test/appointments.html" }, reports: { url: "https://portal.test/reports.html" } } } });
  const r = await Remote.on(w), phone = await Phone.open(w);
  try {
    const ai = await r.connect(phone), first = read(await ai.call("log_in", { region: "invented" }));
    assert.match(first.next, /ready true/);
    await phone.goto(first.link);
    await phone.tap("button.go");
    await phone.sees("document.getElementById('host')?.textContent.startsWith('clave.localhost:')");
    w.loggedIn = true;
    await phone.sees("document.getElementById('host').textContent.startsWith('portal.localhost:')");
    assert.equal(read(await ai.call("log_in", { region: "invented", ready: true })).outcome, "open");
    await phone.sees("!document.getElementById('end').hidden");
    assert.match(JSON.stringify(read(await ai.call("open_part", { part: "appointments" }))), /02\/02\/2033 Medicina/);

    const asked = await ai.call("open_part", { part: "reports" });
    assert.ok(asked.isError);
    assert.match(asked.content[0]!.text, /^The portal asks for a login there, which only the patient can do\. Call show_window, give them its link/);
    const { link } = read(await ai.call("show_window"));
    await phone.goto(link);
    await phone.tap("button.go");
    await phone.sees("document.getElementById('host')?.textContent.startsWith('portal.localhost:') && document.getElementById('screen').width > 300");
    assert.equal(read(await ai.call("show_window", { away: true })).outcome, "hidden");
    await phone.sees("!document.getElementById('end').hidden");
    await ai.close();
  } finally { await phone.close(); await r.close(); }
});

test("the patient logs in between two calls: the AI goes on without another log_in, and show_window still opens the window", { timeout: 120_000 }, async () => {
  const r = await Remote.create(), { w } = r, phone = await Phone.open(w);
  try {
    const ai = await r.connect(phone), { link } = read(await ai.call("log_in"));
    // What somebody does at once can reach the session process in one piece with the line that opens the window.
    const quick = connect(socketPath(w.base), () => { quick.write('live\n{"k":"size","w":500,"h":700}\n'); }).on("error", () => {});
    await until(() => w.portal.where.size?.x === 500, 10_000, () => JSON.stringify(w.portal.where));
    quick.destroy();
    await r.logIn(phone, link);
    await phone.sees("!document.getElementById('end').hidden");
    assert.equal(read(await ai.call("list_appointments")).items.length, 2);
    await phone.goto(read(await ai.call("show_window")).link);
    await phone.tap("button.go");
    await phone.sees("document.getElementById('screen')?.width > 300");
    assert.equal(read(await ai.call("show_window", { away: true })).outcome, "hidden");
    await phone.sees("!document.getElementById('end').hidden");
    await ai.close();
  } finally { await phone.close(); await r.close(); }
});

test("a portal that shows its login at an address of its own: the tool does not take the page away from who types, and sees when they are in", { timeout: 120_000 }, async () => {
  const login = `<body onresize="fetch('/wide-'+innerWidth)"><h1>Entrar</h1><input type="password" style="position:fixed;top:0;left:0;width:100%;height:80px" oninput="fetch('/typed-'+this.value)" onchange="location='/home-in.html'">`;
  const w = await RegionWorld.open("invented", { pages: { "home.html": login, "home-in.html": "<h1>Inicio</h1><p>ANA INVENTADA</p>" }, change: { name: "Invented", inside: "^portal\\.test/home" } });
  const r = await Remote.on(w), phone = await Phone.open(w);
  try {
    const ai = await r.connect(phone);
    await phone.goto(read(await ai.call("log_in", { region: "invented" })).link);
    await phone.tap("button.go");
    await phone.sees("document.getElementById('host')?.textContent.startsWith('clave.localhost:')");
    w.loggedIn = true;
    await phone.sees("document.getElementById('host').textContent.startsWith('portal.localhost:')");
    // It looks once. For that the page is as wide as the window.
    const looks = () => w.hits.filter((h) => h.includes("wide-") && !h.endsWith("wide-390")).length;
    await until(() => looks() > 0);
    await phone.sees("document.getElementById('say').textContent === ''");
    await phone.touch(300, (await phone.run<number>("document.getElementById('stage').getBoundingClientRect().y")) + 50);
    await phone.sees("document.activeElement.id === 'typed'");
    for (const c of "012345678901") { await phone.type(c); await sleep(300); } // Longer than the time between two looks.
    await until(() => w.hits.some((h) => h.endsWith("typed-012345678901")), 5_000, () => w.hits.at(-1)!);
    assert.equal(looks(), 1);
    await phone.tap("#enter");
    assert.equal(read(await ai.call("log_in", { region: "invented" })).outcome, "open");
    await ai.close();
  } finally { await phone.close(); await r.close(); }
});

test("an open session that nobody uses ends by itself", { timeout: 120_000 }, async () => {
  const r = await Remote.create({}, { idleMs: 9_000 }), { w } = r, phone = await Phone.open(w);
  try {
    const ai = await r.connect(phone);
    await r.loggedIn(ai, phone);
    await sleep(5_000);
    read(await ai.call("list_prescriptions")); // That counts as use.
    await sleep(5_000);
    assert.notDeepEqual(w.chromes(), []);
    await until(() => !w.chromes().length && !existsSync(`${w.base}/session`), 30_000);
    assert.match((await ai.call("list_prescriptions")).content[0]!.text, /No session is open/);
    await ai.close();
  } finally { await phone.close(); await r.close(); }
});
