import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { describe, test } from "node:test";
import { openQuestion } from "../src/files.ts";
import type { Scenario } from "./portal.ts";
import { Login, sleep, World } from "./harness.ts";

const REASON = "Type the number of what the visit is for, or press Enter to stop:";
const DAY = "Press Enter to go back:";
const LAST = "Type the whole word yes to book it, or no to stop:";
const STOPPED = "Stopped. This time the tool has booked nothing.";

/** One person at a real terminal: every question that is expected, with the answer to it, and the words that end it. */
async function talk(scenario: Partial<Scenario>, command: string, answers: [question: string, answer: string][], end: string, before: (w: World) => void = () => {}): Promise<{ text: string; code: number | null; w: World }> {
  const w = await World.create(scenario);
  try {
    await w.login();
    before(w);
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
    const { text, code, w } = await talk({ lang, booking: lang === "ca" }, "book", [[REASON, "99"], [REASON, "2"], [DAY, "5/1/2033"], [DAY, "9 i mitja"], [DAY, "9:30"], [DAY, "11.10"], [LAST, "y"], [LAST, "yes"]], "that was not there before.");
    assert.equal(code, 0, text);
    for (const said of ["This is not for emergencies.", "La Meva Salut will receive the reason you chose."]) assert.equal(text.split(said).length, 2, said); // Once.
    // What the person types is on screen once too, also at the later questions.
    for (const typed of ["5/1/2033", "9 i mitja", "11.10", "yes"]) { const twice = typed.replace(/./g, "$&$&"); assert.ok(text.includes(typed) && !text.includes(twice), twice); }
    assert.match(text, /STEP 1 OF 3: WHAT IS THE VISIT FOR\?\n[^]*\n {4}2\. (Febre|Fiebre)\n[^]*That number is not in the list\.\n[^]*STEP 2 OF 3: WHICH DAY AND HOUR\?\n[^]*\nReason 2: (Febre|Fiebre)\n[^]*\nFirst free slot\n[^]*\nFree hours on 2032-12-29\n {3}09:30 {2}10:15 {2}12:00\n[^]*one of these hours, like 09:30, to go on, or another day, like 2032-12-29, to see its hours\.[^]*\nFree hours on 2033-01-05\n {3}11:00 {2}11:10\n[^]*The tool did not understand that\. Type an hour of this list, for example 11:00, or a day from Monday to Friday, from today on, for example 2032-12-29\.\n[^]*09:30 is not one of the free hours in this list\.\n[^]*STEP 3 OF 3: IS THIS RIGHT\?\n[^]*Date +2033-01-05 [^]*Time +11:10\n[^]*NOTHING IS BOOKED YET\.\n[^]*\nBOOKED: your agenda in La Meva Salut now shows a visit on 2033-01-05 at 11:10/);
    assert.deepEqual([w.portal.scenario.booked, w.portal.clicks.filter((c) => c === "BOOK").length], [[["2033-01-05", "11:10"]], 1]);
  });

  for (const older of [false, true]) test(`"slots" only looks, and says how to book the hour that was typed, on the ${older ? "older" : "new"} booking page`, async () => {
    const [reason, day, hour] = older ? ["6", "2033-02-02", "16:45"] : ["2", "2033-01-05", "11:10"];
    const { text, code, w } = await talk({ older }, "slots", [[REASON, reason], [DAY, day], [DAY, hour], [DAY, "x"], [DAY, ""], [REASON, ""]], STOPPED);
    assert.equal(code, 0, text);
    assert.match(text, /Looking for free hours\. This books nothing\.\n[^]*STEP 1 OF 2: WHAT IS THE VISIT FOR\?\n[^]*STEP 2 OF 2: WHICH DAY\?\n[^]*did not understand that\. Type a day from Monday/);
    // The first free hour of a day, until one is typed.
    const lines = [...text.matchAll(/\nTo book (\S+) on (\S+), stop here and type the line below\.[^\n]*\n {3}node \S+ book (.+)\n/g)].map((m) => m.slice(1));
    const first = older ? "11:20" : "11:00";
    assert.deepEqual(lines.slice(1), [[first, day, `${reason} ${day} ${first}`], [hour, day, `${reason} ${day} ${hour}`], [first, day, `${reason} ${day} ${first}`]]);
    assert.equal(lines.length, 4);
    assert.doesNotMatch(text, /STEP 3|Type the whole word yes|Preparing the booking/);
    assert.deepEqual([w.portal.clicks.filter((c) => /BOOK|SEND/.test(c)), existsSync(`${w.base}/booking`)], [[], false]);
  });

  test("going back shows the reasons again, and a no books nothing", async () => {
    const { text, code, w } = await talk({}, "book", [[REASON, "2"], [DAY, ""], [REASON, "2"], [DAY, "10:15"], [LAST, "no"]], "NOT BOOKED.");
    assert.equal(code, 15, text);
    assert.equal(text.match(/STEP 1 OF 3: WHAT IS THE VISIT FOR\?\n[^]*?\n {4}1\. Símptomes gripals\n/g)?.length, 2);
    assert.equal(text.match(/\nNote: These are the reasons/g)?.length, 1); // The second time without its notes.
    assert.deepEqual([w.portal.scenario.booked, w.portal.clicks.includes("BOOK"), existsSync(`${w.base}/booking`)], [[], false, false]);
  });

  test("without slots another reason can be chosen, and what only the person can do ends it", async () => {
    const none = await talk({ proposal: "none" }, "slots", [[REASON, "2"], [REASON, ""]], STOPPED);
    assert.equal(none.code, 0, none.text);
    assert.match(none.text, /STEP 2 OF 2[^]*no appointments online for this reason[^]*STEP 1 OF 2[^]*\nFor number 2, no free slot was shown: see the answer above this list\. You can try another number\.\nType the number/);
    const other = await talk({}, "slots", [[REASON, "8"]], STOPPED);
    assert.equal(other.code, 0, other.text);
    assert.match(other.text, / 8\. Vacunes i altres immunitzacions {2}\[only in the window: opens another list\][^]*This reason opens another list of reasons, which this tool does not open[^]*go on there yourself/);
    assert.deepEqual(other.w.portal.clicks, ["request", "request"]); // Only the way to the list, twice.
    const left = await talk({}, "slots", [[REASON, "\x03"]], STOPPED); // Ctrl-C.
    assert.equal(left.code, 15, left.text);
    // While an earlier booking is open, that sentence would read like the answer about it.
    for (const key of ["", "\x03"]) {
      const open = await talk({}, "slots", [[REASON, key]], "Stopped.", (w) => openQuestion(w.options));
      assert.doesNotMatch(open.text, /booked nothing/);
    }
  });

  test("the older booking site asks the same three things, and for the reason in the patient's own words", async () => {
    const why = "on one line, or press Enter to stop:";
    const { text, code, w } = await talk({ older: true }, "book", [[REASON, "6"], [DAY, "2/2/2033"], [DAY, "16:45"], [why, "Tos i febre, ñ ç l·l"], [LAST, "yes"]], "that was not there before.");
    assert.equal(code, 0, text);
    assert.match(text, /STEP 1 OF 3[^]*\n {4}6\. Visita presencial amb el\/la metge\/ssa de família\n[^]*second tab, and closes that tab[^]*STEP 2 OF 3[^]*\nFree hours on 2033-01-04 \(Tuesday\)\n {3}09:30 {2}10:10\n[^]*another day, like 2033-01-07, to see its hours[^]*\nFree hours on 2033-02-02 \(Wednesday\)\n {3}11:20 {2}16:45\n[^]*STEP 3 OF 3[^]*NOTHING IS BOOKED YET\.\nYour centre's booking site asks why you want this visit\.[^]*\nYour centre will get this reason: Tos i febre, ñ ç l·l\n\nNOTHING IS BOOKED YET\.\n[^]*\nBOOKED: the booking site now lists a visit on 2033-02-02 at 16:45/);
    assert.deepEqual([w.portal.scenario.siteVisits.length, w.portal.words, w.portal.clicks.filter((c) => c.startsWith("SITE"))], [1, ["Tos i febre, ñ ç l·l"], ["SITE SEND"]]);
    for (const key of ["", "no", "\x03"]) {
      const none = await talk({ older: true }, "book", [[REASON, "6"], [DAY, "10:10"], [why, key]], "NOT BOOKED.");
      assert.equal(none.code, 15, none.text);
      assert.doesNotMatch(none.text, /will get this reason/);
      assert.deepEqual([none.w.portal.scenario.siteVisits, none.w.portal.clicks.filter((c) => c.startsWith("SITE")), existsSync(`${none.w.base}/booking`)], [[], [], false]);
    }
  });

  test("where the tool could not check a booking it still shows the hours, and does not ask for one", async () => {
    const { text, code, w } = await talk({ older: true, siteTrick: "no visits button" }, "book", [[REASON, "4"], [DAY, "10:10"], [DAY, "7/1/2033"], [DAY, "x"], [DAY, ""], [REASON, ""]], STOPPED);
    assert.equal(code, 0, text);
    assert.match(text, /\nFree hours on 2033-01-04 \(Tuesday\)\n {3}09:30 {2}10:10\n[^]*\nType another day, like 2033-01-07, to see its hours[^]*The tool did not find the list of your visits on your centre's older booking site\. So it books nothing there[^]*\nFree hours on 2033-01-07 \(Friday\)\n {3}12:00\n[^]*did not understand that\. Type a day from Monday to Friday/);
    assert.doesNotMatch(text, /one of these hours|STEP 3 OF 3/);
    assert.deepEqual([w.portal.clicks.filter((c) => /^SITE|visits/.test(c)), existsSync(`${w.base}/booking`)], [[], false]);
  });
});
