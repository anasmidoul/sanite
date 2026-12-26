import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { describe, test } from "node:test";
import type { Scenario } from "./portal.ts";
import { Login, sleep, World } from "./harness.ts";

const REASON = "Type the number of what the visit is for, or press Enter to stop:";
const DAY = "Press Enter to go back:";
const LAST = "Type the whole word yes to book it, or no to stop:";
const STOPPED = "Stopped. This time the tool has booked nothing.";

/** One person at a real terminal: every question that is expected, with the answer to it, and the words that end it. */
async function talk(scenario: Partial<Scenario>, command: string, answers: [question: string, answer: string][], end: string): Promise<{ text: string; code: number | null; w: World }> {
  const w = await World.create(scenario);
  try {
    await w.login();
    const person = new Login(w, w.inTerminal(command));
    for (const [question, answer] of answers) {
      await person.sees(question);
      person.child.stdin!.write(`${answer}\r`);
    }
    await person.sees(end);
    await sleep(300);
    person.child.stdin!.end(); // Without this, that terminal stays open.
    return { text: person.text.replaceAll("\r", ""), code: (await person.done).code, w };
  } finally { await w.close(); }
}

describe("booking step by step", { concurrency: 3 }, () => {
  for (const lang of ["ca", "es"] as const) test(`the reason, the day and the hour, and a yes book exactly that visit, in ${lang}`, async () => {
    const { text, code, w } = await talk({ lang, booking: lang === "ca" }, "slots", [[REASON, "99"], [REASON, "2"], [DAY, "5/1/2033"], [DAY, "9 i mitja"], [DAY, "9:30"], [DAY, "11.10"], [LAST, "y"], [LAST, "yes"]], "that was not there before.");
    assert.equal(code, 0, text);
    assert.match(text, /STEP 1 OF 3: WHAT IS THE VISIT FOR\?\n[^]*\n {4}2\. (Febre|Fiebre)\n[^]*That number is not in the list\.\n[^]*STEP 2 OF 3: WHICH DAY AND HOUR\?\n[^]*\nReason 2: (Febre|Fiebre)\n[^]*\nFirst free slot\n[^]*\nFree hours on 2032-12-29\n {3}09:30 {2}10:15 {2}12:00\n[^]*one of these hours, like 09:30, or another day, written like 2032-12-29\.[^]*\nFree hours on 2033-01-05\n {3}11:00 {2}11:10\n[^]*The tool did not understand that\. Type an hour of this list, for example 11:00, or a day from Monday to Friday, from today on, for example 2032-12-29\.\n[^]*09:30 is not one of the free hours in this list\.\n[^]*STEP 3 OF 3: IS THIS RIGHT\?\n[^]*Date +2033-01-05 [^]*Time +11:10\n[^]*NOTHING IS BOOKED YET\.\n[^]*\nBOOKED: your agenda in La Meva Salut now shows a visit on 2033-01-05 at 11:10/);
    assert.deepEqual([w.portal.scenario.booked, w.portal.clicks.filter((c) => c === "BOOK").length], [[["2033-01-05", "11:10"]], 1]);
  });

  test("going back shows the reasons again, and a no books nothing", async () => {
    // "salud book" alone does the same.
    const { text, code, w } = await talk({}, "book", [[REASON, "2"], [DAY, ""], [REASON, "2"], [DAY, "10:15"], [LAST, "no"]], "NOT BOOKED.");
    assert.equal(code, 15, text);
    assert.equal(text.match(/STEP 1 OF 3: WHAT IS THE VISIT FOR\?\n[^]*?\n {4}1\. Símptomes gripals\n/g)?.length, 2);
    assert.deepEqual([w.portal.scenario.booked, w.portal.clicks.includes("BOOK"), existsSync(`${w.base}/booking`)], [[], false, false]);
  });

  test("without slots another reason can be chosen, and what only the person can do ends it", async () => {
    const none = await talk({ proposal: "none" }, "slots", [[REASON, "2"], [REASON, ""]], STOPPED);
    assert.equal(none.code, 0, none.text);
    assert.match(none.text, /STEP 2 OF 3[^]*no appointments online for this reason[^]*STEP 1 OF 3[^]*\nFor number 2, no free slot was shown: see the answer above this list\. You can try another number\.\nType the number/);
    const other = await talk({}, "slots", [[REASON, "8"]], STOPPED);
    assert.equal(other.code, 0, other.text);
    assert.match(other.text, / 8\. Vacunes i altres immunitzacions {2}\[only in the window: opens another list\][^]*This reason opens another list of reasons, which this tool does not open[^]*go on there yourself/);
    assert.deepEqual(other.w.portal.clicks, ["request", "request"]); // Only the way to the list, twice.
    const left = await talk({}, "slots", [[REASON, "\x03"]], STOPPED); // Ctrl-C.
    assert.equal(left.code, 15, left.text);
  });

  test("an older account is told that its booking is on another site, and is asked nothing", async () => {
    const { text, code } = await talk({ older: true }, "slots", [], STOPPED);
    assert.equal(code, 0, text);
    assert.match(text, /old booking page now[^]*does NOT mean there are no slots/);
    assert.ok(!text.includes(REASON));
  });
});
