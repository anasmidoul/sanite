import { registerHooks } from "node:module";
import type { ErrorCode } from "./errors.ts";
import { SaludError } from "./errors.ts";

/**
 * Turns a PDF into lines of text laid out as on the page, so that a value stays beside its name, unit and range.
 * It never guesses: whatever cannot be placed or read for certain makes the whole document unreadable.
 */

/** One run of text on the page. "y" is the baseline and grows downwards; "h" is the font size. */
interface Piece { s: string; x: number; end: number; y: number; h: number; shift?: "up" | "down" }
/** "width" is how wide the terminal must be to keep the columns. */
export interface PdfPage { lines: string[]; width: number; sideways: string[]; pictures: number }

const PATCHES: Record<string, [string, string][]> = {
  // A PDF may leave out which character a shape stands for. pdf.js then guesses, and a guess can turn one digit into another.
  // These two changes make it say "unknown" instead, unless the PDF gives the character or a standard name for it.
  "pdf.worker.mjs": [
    ["    this.differences = properties.differences;", `    this.differences = properties.differences;
    const given = new Set(), names = getGlyphsUnicode(), base = properties.baseEncodingName ? getEncoding(properties.baseEncodingName) : file && !file.isEmpty ? [] : properties.defaultEncoding;
    if (properties.hasIncludedToUnicodeMap && !(properties.toUnicode instanceof IdentityToUnicodeMap)) properties.toUnicode.forEach((code) => given.add(code));
    this.isGiven = (code) => given.has(code) || (!properties.composite && names[properties.differences?.get(code) ?? base?.[code]] !== undefined);`],
    ["let unicode = this.toUnicode.get(charcode) || charcode;", `let unicode = this.isGiven(charcode) ? this.toUnicode.get(charcode) || charcode : "\\uFFFD";`],
  ],
  // An optional native library, only for drawing.
  "pdf.mjs": [[`      canvas = require("@napi-rs/canvas");`, ""]],
};

let loaded: Promise<typeof import("pdfjs-dist/legacy/build/pdf.mjs")> | undefined;
const pdfjs = () => (loaded ??= (async () => {
  const hooks = registerHooks({
    load(url, context, next) {
      const result = next(url, context);
      const patches = url.includes("/pdfjs-dist/legacy/build/") ? PATCHES[url.split("/").at(-1)!] : undefined;
      if (!patches) return result;
      let source = String(result.source instanceof Uint8Array ? Buffer.from(result.source) : result.source);
      for (const [from, to] of patches) {
        if (source.split(from).length !== 2) throw new SaludError("internal"); // Another version of pdf.js: it must not run unpatched.
        source = source.replace(from, () => to);
      }
      return { ...result, source };
    },
  });
  // Classes for drawing that Node lacks. Nothing is drawn here.
  Object.assign(globalThis, { DOMMatrix: globalThis.DOMMatrix ?? class {}, Path2D: globalThis.Path2D ?? class {} });
  try {
    await import("pdfjs-dist/legacy/build/pdf.worker.mjs" as string);
    return await import("pdfjs-dist/legacy/build/pdf.mjs");
  } finally { hooks.deregister(); }
})());

export async function readPdf(data: Uint8Array): Promise<PdfPage[]> {
  const { getDocument, OPS, Util } = await pdfjs();
  const task = getDocument({ data, verbosity: 0, stopAtErrors: true, disableFontFace: true, useSystemFonts: false, useWasm: false });
  const broken = <T>(promise: Promise<T>): Promise<T> => promise.catch(() => { throw new SaludError("pdf_broken"); });
  try {
    const doc = await broken(task.promise);
    const pages: PdfPage[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await broken(doc.getPage(n));
      const view = page.getViewport({ scale: 1 });
      const { fnArray, argsArray } = await broken(page.getOperatorList());
      const seen = drawn(fnArray, argsArray, OPS, view.transform, Util.transform, view.width * view.height);
      if (seen.hidden) throw new SaludError("pdf_unclear");
      for (const a of await broken(page.getAnnotations()))
        if (a.subtype === "FreeText" || (a.subtype === "Widget" && a.fieldType !== "Sig" && a.fieldType !== "Btn" && String(a.fieldValue ?? "").trim())) throw new SaludError("pdf_unclear");

      const pieces: Piece[] = [];
      const sideways: string[] = [];
      const unit = Math.hypot(view.transform[0]!, view.transform[1]!);
      const { items } = await broken(page.getTextContent({ disableNormalization: true }));
      for (const item of items) {
        if (!("str" in item) || !item.str.trim()) continue;
        // Unknown characters: marked by the change above, private ones, and leftovers of codes.
        // oxlint-disable-next-line no-control-regex
        if (/[\uFFFD\uE000-\uF8FF\x00-\x08\x0b-\x1f\x7f-\x9f]/.test(item.str)) throw new SaludError("pdf_unclear");
        const [a, b, c, d, x, y] = Util.transform(view.transform, item.transform) as number[] as [number, number, number, number, number, number];
        const h = Math.hypot(c, d);
        if (a > 0 && d < 0 && Math.abs(b) < 0.02 * a) pieces.push({ s: item.str, x, end: x + item.width * unit, y, h });
        else sideways.push(item.str);
      }
      // A page of its own kind: nothing but a picture, or letters drawn as shapes.
      if (seen.area > 0.3 || (!pieces.length && !sideways.length && seen.marks)) throw new SaludError("pdf_picture");
      pages.push({ ...layOut(pieces), sideways, pictures: seen.pictures });
    }
    if (!pages.some((p) => p.lines.length)) throw new SaludError(pages.some((p) => p.sideways.length) ? "pdf_unclear" : "pdf_picture");
    return pages;
  } finally { await task.destroy().catch(() => {}); }
}

/** What the page draws besides plain text: pictures and how much of the page they cover, and text that is there but not visible. */
function drawn(codes: number[], args: any[], OPS: Record<string, number>, start: number[], combine: (a: number[], b: number[]) => number[], size: number) {
  let state = { at: start, mode: 0 };
  const stack: (typeof state)[] = [];
  const result = { pictures: 0, area: 0, hidden: false, marks: false };
  const add = (at: number[], times = 1) => { result.pictures += times; result.area += (times * Math.abs(at[0]! * at[3]! - at[1]! * at[2]!)) / size; };
  const names = Object.fromEntries(Object.entries(OPS).map(([k, v]) => [v, k]));
  for (const [i, code] of codes.entries()) {
    const name = names[code] ?? "";
    const a = args[i];
    if (name === "save" || name === "paintFormXObjectBegin") stack.push({ ...state });
    if (name === "restore" || name === "paintFormXObjectEnd") state = stack.pop() ?? state;
    if (name === "transform") state.at = combine(state.at, a);
    if (name === "paintFormXObjectBegin" && a[0]) state.at = combine(state.at, [...a[0]]);
    if (name === "setTextRenderingMode") state.mode = a[0];
    if (/^show(Spaced)?Text$/.test(name) && (state.mode === 3 || state.mode === 7)) result.hidden = true;
    if (/^(constructPath|shadingFill)$/.test(name)) result.marks = true;
    if (!/^paint.*(Image|Solid)/.test(name)) continue;
    result.marks = true;
    if (name.endsWith("Repeat")) {
      const [, sx, second, third, fourth] = a; // Pictures have (sx, sy, places), masks (sx, skew, skew, sy, places).
      const [sy, places] = typeof third === "number" ? [fourth, a[5]] : [second, third];
      add(combine(state.at, [sx, 0, 0, sy, 0, 0]), places.length / 2);
    } else if (name.endsWith("Group")) for (const { transform } of a.at(-1) as { transform: number[] }[]) add(combine(state.at, transform));
    else add(state.at);
  }
  return result;
}

const UP = Object.fromEntries([..."0123456789+-()"].map((c, i) => [c, [..."⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁽⁾"][i]!]));
const DOWN = Object.fromEntries([..."0123456789+-()"].map((c, i) => [c, [..."₀₁₂₃₄₅₆₇₈₉₊₋₍₎"][i]!]));
/** "10" with a small raised "9" must never come out as "109". */
function written({ s, shift }: Piece): string {
  if (!shift) return s;
  const small = [...s.replaceAll("\u2212", "-")].map((c) => (shift === "up" ? UP : DOWN)[c]);
  return small.every(Boolean) ? small.join("") : shift === "up" ? `^${s}` : s;
}

const unclear = (): never => { throw new SaludError("pdf_unclear" satisfies ErrorCode); };

/** Places the text of one page on a grid of characters. */
export function layOut(input: Piece[]): Pick<PdfPage, "lines" | "width"> {
  const pieces: Piece[] = [];
  // Some programs print the same text twice, a hair apart, to make it bold.
  for (const p of input) if (!pieces.some((q) => q.s === p.s && Math.abs(q.x - p.x) < 0.12 * p.h && Math.abs(q.y - p.y) < 0.12 * p.h)) pieces.push({ ...p });

  // Small raised or lowered text belongs to the text it touches.
  pieces.sort((a, b) => a.x - b.x);
  for (const p of pieces) {
    const beside = pieces.filter((q) => q !== p && (Math.abs(p.x - q.end) < 0.25 * q.h || Math.abs(q.x - p.end) < 0.25 * q.h));
    const big = beside.find((q) => !q.shift && p.h <= 0.85 * q.h && Math.abs(q.y - p.y) >= 0.1 * q.h && q.y - p.y <= 0.7 * q.h && p.y - q.y <= 0.4 * q.h);
    if (big) { p.shift = p.y < big.y ? "up" : "down"; p.y = big.y; }
    else {
      const before = beside.find((q) => q.shift && q.x < p.x && Math.abs(q.h - p.h) < 0.05 * p.h);
      // Its neighbour moved to the line it belongs to, and this one was level with it.
      if (before && Math.abs(before.y - p.y) > 0.07 * p.h && Math.abs(before.y - p.y) < p.h) { p.shift = before.shift; p.y = before.y; }
    }
  }

  const lines: Piece[][] = [];
  for (const p of [...pieces].sort((a, b) => a.y - b.y)) {
    const line = lines.at(-1);
    if (line && line.every((q) => Math.abs(q.y - p.y) <= 0.5 * Math.min(p.h, q.h))) line.push(p);
    else lines.push([p]);
  }
  // Two texts neither level nor clearly on separate lines: nobody can say which row a value belongs to.
  // The less level a line is, the further away the others must be.
  const top = (line: Piece[]) => Math.min(...line.map((p) => p.y));
  const bottom = (line: Piece[]) => Math.max(...line.map((p) => p.y));
  const uneven = (line: Piece[]) => { const spread = bottom(line) - top(line); return spread > 0.3 * Math.min(...line.map((p) => p.h)) ? 2 * spread : 0; };
  for (const [i, line] of lines.entries())
    for (const other of lines.slice(i + 1)) {
      if (top(other) - bottom(line) < Math.max(uneven(line), uneven(other))) unclear();
      for (const p of line) for (const q of other) if (Math.abs(q.y - p.y) < 0.75 * Math.min(p.h, q.h)) unclear();
    }

  /** Words with an ordinary space between them, as one run. */
  const rows = lines.map((line) => {
    const runs: { text: string; x: number; end: number }[] = [];
    let last: Piece | undefined;
    for (const p of line.sort((a, b) => a.x - b.x)) {
      const h = last ? Math.min(last.h, p.h) : 0;
      const gap = last ? p.x - last.end : 0;
      if (last && gap < -0.25 * h) unclear(); // Printed over each other.
      const run = runs.at(-1);
      if (run && gap < 0.8 * h) { run.text += (gap < 0.12 * h || p.shift ? "" : " ") + written(p); run.end = p.end; }
      else runs.push({ text: written(p), x: p.x, end: p.end });
      last = p;
    }
    return { runs, y: line[0]!.y, h: Math.max(...line.map((p) => p.h)) };
  });

  // What stands apart on the page stays apart here, also between rows: a value never lands under the heading beside its own.
  // Where two texts share a stretch of the page, the later one keeps its place along the other. A long line of its own holds nobody up.
  const column = new Map<object, number>();
  const wide = 0.3 * (Math.max(...pieces.map((p) => p.end)) - Math.min(...pieces.map((p) => p.x)));
  const all = rows.flatMap((row) => row.runs.map((run) => ({ run, row, length: [...run.text].length }))).sort((a, b) => a.run.x - b.run.x);
  for (const { run, row } of all) {
    let at = 0;
    for (const a of all) {
      if (a.run.x >= run.x) break;
      if (a.row.runs.length === 1 && a.row !== row && a.run.end - a.run.x > wide) continue;
      const along = (run.x - a.run.x) / (a.run.end - a.run.x);
      at = Math.max(at, column.get(a.run)! + (along >= 1 ? a.length + 2 : Math.round(along * a.length)));
    }
    column.set(run, at);
  }

  const text: string[] = [];
  let width = 0;
  for (const [i, row] of rows.entries()) {
    const above = rows[i - 1];
    if (above && row.y - above.y > 1.9 * Math.max(row.h, above.h)) text.push("");
    const line = row.runs.reduce((done, run) => done + " ".repeat(column.get(run)! - [...done].length) + run.text, "");
    if (row.runs.length > 1) width = Math.max(width, [...line].length);
    text.push(line);
  }
  return { lines: text, width };
}
