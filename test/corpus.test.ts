// Every value of a few hundred invented reports, compared with what the tool prints. More of them, and others: SANITE_CORPUS=1000 SANITE_CORPUS_FROM=300 node --test test/corpus.test.ts
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { test, type TestContext } from "node:test";
import { Chrome } from "../src/chrome.ts";
import { PRODUCTION } from "../src/config.ts";
import { SaniteError } from "../src/errors.ts";
import { readPdf } from "../src/pdf.ts";
import { byChrome, byHand, type Drawn, fault, type Part } from "./corpus.ts";

const MANY = Number(process.env.SANITE_CORPUS ?? 300);

/** The kinds of layout, and which part of each may be refused. */
const KINDS = ["one table", "tables below each other", "results in another size", "side by side", "words only set apart", "cells that nearly touch"] as const;
/** Somewhere in a row of a table there is less than 0.4 of the font size between two texts. */
const near = (parts: Part[]) => [...Map.groupBy(parts.filter((p) => p.table >= 0 && p.kind !== "text"), (p) => `${p.table} ${Math.round(p.y)}`).values()].some((line) => line.sort((a, b) => a.x - b.x).some((p, i) => i && p.x - line[i - 1]!.end < 0.4 * p.h));
type Most = Record<(typeof KINDS)[number], number>;

/** Reads each report. None may be wrong, and few of those with an ordinary layout may be refused. */
async function readAll(t: TestContext, reports: AsyncIterable<Drawn & { seed: number }>, most: Most) {
  let texts = 0;
  const counts = new Map(KINDS.map((kind) => [kind, { all: 0, refused: 0 }]));
  for await (const { seed, tags, ...report } of reports) {
    // Refused as a rule: columns with no more than a space between them, tables side by side whose rows are not level, and files without space characters.
    const kind = near(report.parts) ? KINDS[5] : tags.includes("spaces:left out") ? KINDS[4] : tags.includes("tables:beside") ? KINDS[3] : !tags.includes("results:1") ? KINDS[2] : tags.includes("tables:below") ? KINDS[1] : KINDS[0];
    const count = counts.get(kind)!;
    count.all++;
    try {
      const pages = (await readPdf(new Uint8Array(report.file))).map((p) => (tags.includes("lying:true") ? { lines: p.sideways, sideways: p.lines } : p));
      assert.equal(fault(pages, report), undefined, `report ${seed}: ${tags.join(" ")}\n${pages.flatMap((p) => p.lines).join("\n")}`);
      texts += report.parts.length;
    } catch (error) {
      if (!(error instanceof SaniteError)) throw error;
      assert.equal(error.code, "pdf_unclear", `report ${seed}`);
      count.refused++;
    }
  }
  t.diagnostic(`${texts} texts compared. Refused: ${[...counts].map(([kind, c]) => `${kind} ${c.refused} of ${c.all}`).join(", ")}`);
  // Two more, because a small run has only a few of some kinds.
  for (const [kind, { all, refused }] of counts) assert.ok(refused <= most[kind] * all + 2, `${kind}: ${refused} of ${all} refused`);
}

const SEEDS = Number(process.env.SANITE_CORPUS_FROM ?? 0);

test("reports written by hand are printed exactly, or refused", async (t) => {
  await readAll(t, (async function* () { for (let seed = SEEDS; seed < SEEDS + MANY; seed++) yield { seed, ...byHand(seed) }; })(), { "one table": 0.08, "tables below each other": 0.15, "results in another size": 0.15, "side by side": 0.8, "words only set apart": 1, "cells that nearly touch": 1 });
});

test("reports printed by Chrome are printed exactly, or refused", async (t) => {
  const folder = mkdtempSync(`${tmpdir()}/sanite-corpus-`);
  const chrome = await Chrome.launch({ ...PRODUCTION, startUrl: "about:blank", chromeArgs: ["--headless=new", "--use-mock-keychain", "--disable-gpu", "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--disable-sync"] }, folder);
  try {
    const { targetInfos } = await chrome.send("Target.getTargets");
    const { sessionId } = await chrome.send("Target.attachToTarget", { targetId: targetInfos.find((i: { type: string }) => i.type === "page").targetId, flatten: true });
    const send = (method: string, params?: object) => chrome.send(method, params, sessionId);
    await readAll(t, (async function* () { for (let seed = SEEDS; seed < SEEDS + MANY / 4; seed++) yield { seed, ...(await byChrome(seed, send)) }; })(), { "one table": 0.12, "tables below each other": 0.2, "results in another size": 0.5, "side by side": 0.8, "words only set apart": 1, "cells that nearly touch": 1 });
  } finally {
    await chrome.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test("the comparison finds every kind of damage", async () => {
  /** Ways to spoil the lines of a page, given the line to spoil, its cells and where they begin. */
  const spoil: Record<string, (lines: string[], at: number, cells: RegExpExecArray[]) => void> = {
    "a line lost": (lines, at) => { lines.splice(at, 1); },
    "a line twice": (lines, at) => { lines.splice(at, 0, lines[at]!); },
    "two lines in the other order": (lines, at) => { lines.splice(at, 2, lines[at + 1]!, lines[at]!); },
    "a digit changed": (lines, at) => { lines[at] = lines[at]!.replace(/\d(?=\D*$)/, (d) => String((Number(d) + 1) % 10)); },
    "a comma lost": (lines, at) => { lines[at] = lines[at]!.replace(/(\d),(\d)/, "$1$2"); },
    "a sign lost": (lines, at) => { lines[at] = lines[at]!.replace(/[-\u2212<>≤≥±*]/, ""); },
    "a raised number lowered": (lines, at) => { lines[at] = lines[at]!.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/, (c) => String("⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c))); },
    "two cells joined": (lines, at, cells) => { const [a, b] = cells.slice(-2); lines[at] = `${lines[at]!.slice(0, a!.index)}${a![0]} ${b![0]}`; },
    "two cells in the other order": (lines, at, cells) => { const [a, b] = cells.slice(-2); lines[at] = `${lines[at]!.slice(0, a!.index)}${b![0]}  ${a![0]}`; },
    "a cell lost": (lines, at, cells) => { lines[at] = lines[at]!.slice(0, cells.at(-1)!.index).trimEnd(); },
    "a cell under the heading before": (lines, at, cells) => { const last = cells.at(-1)!; lines[at] = `${lines[at]!.slice(0, last.index).trimEnd()}  ${last[0]}`; },
    "a space inside a cell widened": (lines, at) => { lines[at] = lines[at]!.replace(/(\d) (?=\d{3}\b)/, "$1  "); },
    "a blank line too many": (lines, at) => { lines.splice(at + 1, 0, ""); },
    "a value beside the next name": (lines, at, cells) => { const last = cells.at(-1)!; lines[at] = lines[at]!.slice(0, last.index).trimEnd(); lines[at + 1] = lines[at + 1]!.padEnd(last.index) + last[0]; },
  };
  const found: Record<string, number> = {};
  const damaged = (name: string, pages: { lines: string[]; sideways: string[] }[], report: Omit<Drawn, "tags">, seed: number, what = "") => {
    assert.notEqual(fault(pages, report), undefined, `${name}, report ${seed}:\n${what}`);
    found[name] = (found[name] ?? 0) + 1;
  };
  for (let seed = 0; seed < 2000; seed++) {
    const { tags, ...report } = byHand(seed);
    if (near(report.parts) || tags.includes("lying:true")) continue;
    // A row of several heights: a text of it has another of the same row less than a line away.
    const high = report.parts.some((p) => p.kind === "cell" && p.sheet === 0 && report.parts.some((q) => q.row === p.row && q.kind === "cell" && q.y - p.y > 0.55 * Math.min(p.h, q.h) && q.y - p.y < 0.65 * Math.min(p.h, q.h)));
    const every = seed < 180 && tags.includes("gap:wide");
    if (!every && !high && !report.parts.some((p) => p.sheet)) continue;
    const pages = await readPdf(new Uint8Array(report.file)).catch(() => []);
    const withLines = (n: number, lines: string[]) => pages.map((p, i) => (i === n ? { ...p, lines } : p));
    const [one, two] = [pages[0]?.lines ?? [], pages[1]?.lines ?? []];
    if (one.length && two.length) {
      damaged("a line on the page after", withLines(0, one.slice(0, -1)).map((p, i) => (i === 1 ? { ...p, lines: [one.at(-1)!, ...two] } : p)), report, seed);
      damaged("a line on the page before", withLines(1, two.slice(1)).map((p, i) => (i ? p : { ...p, lines: [...one, two[0]!] })), report, seed);
    }
    if (one.length && high) damaged("no blank lines around a row of several heights", withLines(0, one.filter(Boolean)), report, seed);
    if (one.length && high) damaged("a blank line inside a row of several heights", withLines(0, one.flatMap((l) => (l ? [l, ""] : [l]))), report, seed);
    if (!every) continue;
    for (const [name, change] of Object.entries(spoil)) for (const [at, line] of (pages[0]?.lines ?? []).entries()) {
      const cells = [...line.matchAll(/\S+(?: \S+)*/g)];
      if (cells.length < 4 || !pages[0]!.lines[at + 1]) continue;
      const heading = report.parts.some((p) => p.kind !== "cell" && p.text === cells[0]![0]);
      const lines = [...pages[0]!.lines];
      change(lines, at, cells);
      // Some changes change nothing here: a line without the sign, a value that stands no further left than others of its column.
      if (lines.join("\n") === pages[0]!.lines.join("\n")) continue;
      if (name === "two cells in the other order" && cells.at(-1)![0] === cells.at(-2)![0]) continue;
      if (name === "a cell under the heading before" && (line.length - lines[at]!.length < 14 || tags.includes("numbers:comma") || heading)) continue;
      if (name === "a blank line too many" && (heading || !(/\S {2,}\S/.test(lines[at + 2]!) && tags.some((t) => /^pitch:1\.(15|2)$/.test(t)) && tags.includes("results:1") && !tags.includes("cells:middle")))) continue; // The page may have as much space there.
      damaged(name, withLines(0, lines), report, seed, `${line}\n${lines[at]}`);
    }
  }
  for (const name of [...Object.keys(spoil), "a line on the page after", "a line on the page before", "no blank lines around a row of several heights", "a blank line inside a row of several heights"]) assert.ok(found[name]! > 10, `${name}: ${found[name]}`);
});
