import { registerHooks } from "node:module";
import { SaludError } from "./errors.ts";

/**
 * Turns a PDF into lines of text laid out as on the page, so that a value stays beside its name, unit and range.
 * It never guesses: whatever cannot be placed or read for certain makes the whole document unreadable.
 */

/** One run of text on the page. "y" is the baseline and grows downwards; "h" is the font size. */
interface Piece { s: string; x: number; end: number; y: number; h: number; shift?: "up" | "down" }
/** "width" is how wide the terminal must be to keep the columns. */
export interface PdfPage { lines: string[]; width: number; sideways: string[]; pictures: number }

const unclear = (): never => { throw new SaludError("pdf_unclear"); };

// pdf.js is made to show something at any price. These changes make it stop, or say "unknown", where it would guess or skip.
const PATCHES: Record<string, [string, string][]> = {
  "pdf.worker.mjs": [
    // A PDF may leave out which character a shape stands for, and a guess can turn one digit into another. A character counts as given if
    // the PDF names it. The names say nothing in fonts of symbols, where "m" draws a "µ".
    ["    this.differences = properties.differences;", `    this.differences = properties.differences;
    const given = new Set(), names = getGlyphsUnicode(), base = properties.baseEncodingName ? getEncoding(properties.baseEncodingName) : file && !file.isEmpty ? [] : properties.defaultEncoding;
    if (properties.hasIncludedToUnicodeMap && !(properties.toUnicode instanceof IdentityToUnicodeMap)) properties.toUnicode.forEach((code) => given.add(code));
    this.isGiven = (code) => given.has(code) || (!properties.composite && !(properties.type === "TrueType" && (properties.flags & 4 || /symbol/i.test(properties.name))) && !/dings/i.test(properties.name) && names[properties.differences?.get(code) ?? base?.[code]] !== undefined);`],
    ["let unicode = this.toUnicode.get(charcode) || charcode;", `let unicode = this.isGiven(charcode) ? this.toUnicode.get(charcode) || charcode : "\\uFFFD";
    if (unicode === "\\u00AD") unicode = "-"; else if (width && /\\p{Cf}/u.test(String(unicode))) unicode = "\\uFFFD";`], // Drawn hyphens that would be dropped as invisible.
    // Text in a font that cannot be loaded, the rest of a damaged page, and a missing part of a page.
    ["  charsToGlyphs() {\n    return [];", "  charsToGlyphs() {\n    throw new Error();"],
    ["      info(ex.message);\n      this.eof = true;", "      throw ex;"],
    ["    streams = streams.filter(s => s instanceof BaseStream && !s.isImageStream);", "    if (!streams.every(s => s instanceof BaseStream && !s.isImageStream)) throw new Error();"],
    // Every piece of text comes out on its own, with its own place, and is never joined to the next over a wide gap.
    ["        currentTextState ||= textState.clone();", "        currentTextState ||= textState.clone();\n        flushTextContentItem();"],
    ["const SPACE_IN_FLOW_MAX_FACTOR = 0.6;", "const SPACE_IN_FLOW_MAX_FACTOR = 0.4;"],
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
  // The end is missing: what is left could be an older version of the report, before a correction.
  const tail = Buffer.from(data).toString("latin1").split("%%EOF");
  if (tail.length < 2 || tail.at(-1)!.length > 1024 || /obj|xref/.test(tail.at(-1)!)) throw new SaludError("pdf_broken");
  const task = getDocument({ data, verbosity: 0, stopAtErrors: true, disableFontFace: true, useSystemFonts: false, useWasm: false });
  const broken = <T>(promise: Promise<T>): Promise<T> => promise.catch(() => { throw new SaludError("pdf_broken"); });
  try {
    const doc = await broken(task.promise);
    for (const [, layer] of (await broken(doc.getOptionalContentConfig())) as unknown as Iterable<[string, { visible: boolean }]>) if (!layer.visible) unclear();
    const pages: PdfPage[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await broken(doc.getPage(n));
      const view = page.getViewport({ scale: 1 });
      const { fnArray, argsArray } = await broken(page.getOperatorList());
      const seen = drawn(fnArray, argsArray, OPS, view.transform, Util.transform, view.width * view.height);
      if (seen.hidden) unclear();
      // Stamps, crossings-out, notes and filled-in fields lie on top of the page and are not part of its text.
      for (const a of await broken(page.getAnnotations({ intent: "any" }))) {
        if (a.subtype === "Widget" && a.fieldType === "Sig") seen.pictures += a.hasAppearance ? 1 : 0;
        else if (a.subtype !== "Link" && a.subtype !== "Popup" && !(a.subtype === "Widget" && a.fieldType === "Btn" && (a.pushButton || !a.fieldValue || a.fieldValue === "Off"))) unclear();
      }

      /** By direction of writing, in degrees. */
      const turned = new Map<number, Piece[]>([[0, []]]);
      const unit = Math.hypot(view.transform[0]!, view.transform[1]!);
      const { items } = await broken(page.getTextContent({ disableNormalization: true }));
      for (const item of items) {
        if (!("str" in item) || !item.str.trim()) continue;
        // Unknown characters: marked by the change above, private ones, and leftovers of codes.
        // oxlint-disable-next-line no-control-regex
        if (/[\uFFFD\uE000-\uF8FF\x00-\x08\x0b-\x1f\x7f-\x9f]/.test(item.str)) unclear();
        const [a, b, c, d, x, y] = Util.transform(view.transform, item.transform) as number[] as [number, number, number, number, number, number];
        const h = Math.hypot(c, d);
        if (!h || !(a * d - b * c < 0)) unclear(); // Mirrored.
        const w = Math.hypot(a, b);
        const along = (x * a + y * b) / w;
        const angle = Math.round((Math.atan2(b, a) * 180) / Math.PI);
        if (!turned.has(angle)) turned.set(angle, []);
        turned.get(angle)!.push({ s: item.str, x: along, end: along + item.width * unit, y: (y * a - x * b) / w, h });
      }
      const pieces = turned.get(0)!;
      turned.delete(0);
      for (const { x, end, y } of seen.rules) // Crossed out.
        for (const p of pieces) if (Math.min(end, p.end) - Math.max(x, p.x) > 0.5 * (p.end - p.x) && y > p.y - 0.45 * p.h && y < p.y - 0.12 * p.h) unclear();
      // A page of its own kind: nothing but a picture, or letters drawn as shapes.
      if (seen.area > 0.3 || (!pieces.length && !turned.size && seen.marks)) throw new SaludError("pdf_picture");
      const aside = [...turned.values()].map((p) => layOut(p));
      const { lines, width } = layOut(pieces);
      pages.push({ lines, width: Math.max(width, ...aside.map((l) => l.width)), sideways: aside.flatMap((l) => l.lines), pictures: seen.pictures });
    }
    if (!pages.some((p) => p.lines.length || p.sideways.length)) throw new SaludError("pdf_picture");
    return pages;
  } finally { await task.destroy().catch(() => {}); }
}

/** What the page draws besides plain text: pictures and how much of the page they cover, and text that is there but not visible. */
function drawn(codes: number[], args: any[], OPS: Record<string, number>, start: number[], combine: (a: number[], b: number[]) => number[], size: number) {
  let state = { at: start, mode: 0, alpha: 1 };
  const stack: (typeof state)[] = [];
  const result = { pictures: 0, area: 0, hidden: false, marks: false, rules: [] as { x: number; end: number; y: number }[] };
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
    if (name === "setGState") for (const [key, value] of a[0]) if (key === "ca") state.alpha = value;
    if (/^show(Spaced)?Text$/.test(name) && (state.mode === 3 || state.mode === 7 || !state.alpha)) result.hidden = true;
    if (/^set(Fill|Stroke)ColorN$/.test(name) && a[0] === "TilingPattern") result.area = 1; // It can hold a whole scanned page.
    if (/^(constructPath|shadingFill)$/.test(name)) result.marks = true;
    if (name === "constructPath" && a[0] !== OPS.endPath && a[2]) {
      const [x0, y0, x1, y1] = a[2];
      const [[left, top], [right, bottom]] = [[x0, y0], [x1, y1]].map(([x, y]) => [0, 1].map((i) => state.at[i]! * x + state.at[i + 2]! * y + state.at[i + 4]!)) as [[number, number], [number, number]];
      if (Math.abs(bottom - top) < 2) result.rules.push({ x: Math.min(left, right), end: Math.max(left, right), y: (top + bottom) / 2 });
    }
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

/** Places the text of one page on a grid of characters. */
export function layOut(input: Piece[]): Pick<PdfPage, "lines" | "width"> {
  const pieces: Piece[] = [];
  // Some programs print the same text twice, a hair apart, to make it bold.
  for (const p of input) if (!pieces.some((q) => q.s === p.s && Math.abs(q.x - p.x) < 0.12 * p.h && Math.abs(q.y - p.y) < 0.12 * p.h)) pieces.push({ ...p });

  // Small raised or lowered text belongs to the text it touches.
  pieces.sort((a, b) => a.x - b.x);
  for (const p of pieces) {
    const beside = pieces.filter((q) => q !== p && (Math.abs(p.x - q.end) < 0.25 * q.h || Math.abs(q.x - p.end) < 0.25 * q.h));
    const big = beside.find((q) => !q.shift && p.h <= 0.95 * q.h && Math.abs(q.y - p.y) >= 0.1 * q.h && q.y - p.y <= 0.7 * q.h && p.y - q.y <= 0.4 * q.h);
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

  /** Words with an ordinary space between them, as one run. A cut is a place where a new piece follows after such a space. */
  interface Run { text: string; x: number; end: number; cuts: { at: number; x: number; end: number }[] }
  const rows = lines.map((line) => {
    const runs: Run[] = [];
    let last: Piece | undefined;
    for (const p of line.sort((a, b) => a.x - b.x)) {
      const h = last ? Math.min(last.h, p.h) : 0;
      const gap = last ? p.x - last.end : 0;
      if (last && gap < -0.25 * h) unclear(); // Printed over each other.
      if (last && gap < 0.25 * h && !p.shift && !last.shift && Math.abs(p.y - last.y) > 0.1 * h) unclear(); // A raised number of the same size?
      const run = runs.at(-1);
      if (run && gap < 0.4 * h) {
        const space = gap >= 0.12 * h && !p.shift;
        if (space) run.cuts.push({ at: run.text.length, x: p.x, end: last!.end });
        run.text += (space ? " " : "") + written(p);
        run.end = p.end;
      } else runs.push({ text: written(p), x: p.x, end: p.end, cuts: [] });
      last = p;
    }
    return { runs, y: line[0]!.y, h: Math.max(...line.map((p) => p.h)) };
  });

  // A long name can end so close to its value that they look like one run. Where the end of a run lines up with a column of other rows, it is cut.
  const columns = rows.flatMap((row) => row.runs.slice(1).map((run) => ({ row, x: run.x, end: run.end })));
  for (const row of rows) row.runs = row.runs.flatMap((run) => {
    const cut = run.cuts.length > 8 ? undefined : run.cuts.findLast((c) => columns.some((o) => o.row !== row && (Math.abs(o.x - c.x) < 1 || Math.abs(o.end - run.end) < 1 || Math.abs(o.x + o.end - c.x - run.end) < 2)));
    return cut ? [{ ...run, text: run.text.slice(0, cut.at), end: cut.end }, { text: run.text.slice(cut.at + 1), x: cut.x, end: run.end, cuts: [] }] : [run];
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
