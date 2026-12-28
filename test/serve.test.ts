import assert from "node:assert/strict";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { read } from "./harness.ts";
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
