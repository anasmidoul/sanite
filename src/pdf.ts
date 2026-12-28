import { registerHooks } from "node:module";
import { codeOf, SaniteError } from "./errors.ts";

/**
 * Turns a PDF into lines of text laid out as on the page, so that a value stays beside its name, unit and range.
 * It never guesses: whatever cannot be placed or read for certain makes the whole document unreadable.
 */

/** A text on page "page". "y" is the baseline and grows downwards; "h" is the font size. "after" is the piece from which only a written space divides it.
    The file writes it in one instruction ("op") of a block of them. */
interface Piece { s: string; x: number; end: number; y: number; h: number; font: string; page: number; op: number; block: number; after?: Piece; shift?: "up" | "down" }
/** How a file is written: with a space between words, or only a distance; several words in one go ("apart": so what is written apart is apart);
    letter by letter, that far from each other ("letter", in parts of the font size), or in whole words. */
interface Habit { spaces: boolean; apart: boolean; letters: boolean; letter: number }
/** A line, or the box of a filled shape or picture, from one corner to the other. */
interface Mark { x: number; y: number; toX: number; toY: number; box: boolean }
/** "width" is how wide the terminal must be to keep the columns. */
export interface PdfPage { lines: string[]; width: number; sideways: string[]; pictures: number }

/** "check" says which one stopped, and holds nothing of the report. A number keeps its meaning: a new check gets a new one. */
const unclear = (check: number): never => { throw new SaniteError("pdf_unclear", check); };

/** Instructions of one page. */
const MOST_STEPS = 300_000;

// pdf.js is made to show something at any price. These changes make it stop, or say "unknown", where it would guess or skip.
const PATCHES: Record<string, [string, string][]> = {
  "pdf.worker.mjs": [
    // A PDF may leave out which character a shape stands for, and a guess can turn one digit into another. A character counts as given if
    // the PDF names it. The names say nothing in fonts of symbols, where "m" draws a "µ".
    ["    this.differences = properties.differences;", `    this.differences = properties.differences;
    const given = new Set(), names = getGlyphsUnicode(), base = properties.baseEncodingName ? getEncoding(properties.baseEncodingName) : file && !file.isEmpty ? [] : properties.defaultEncoding;
    if (properties.hasIncludedToUnicodeMap && !(properties.toUnicode instanceof IdentityToUnicodeMap)) properties.toUnicode.forEach((code) => given.add(code));
    this.isGiven = (code) => given.has(code) || (!properties.composite && !(properties.type === "TrueType" && (properties.flags & 4 || /symbol/i.test(properties.name))) && !/dings/i.test(properties.name) && names[properties.differences?.get(code) ?? base?.[code]] !== undefined);`],
    ["let unicode = this.toUnicode.get(charcode) || charcode;", `let unicode = this.isGiven(charcode) ? this.toUnicode.get(charcode) || "\\uFFFD" : "\\uFFFD";
    if (unicode === "\\u00AD") unicode = "-"; else if (width && /\\p{Cf}/u.test(String(unicode))) unicode = "\\uFFFD";`], // Drawn hyphens that would be dropped as invisible.
    // Text in a font that cannot be loaded, the rest of a damaged page, and a missing part of a page.
    ["  charsToGlyphs() {\n    return [];", "  charsToGlyphs() {\n    throw new Error();"],
    ["      info(ex.message);\n      this.eof = true;", "      throw ex;"],
    ["    streams = streams.filter(s => s instanceof BaseStream && !s.isImageStream);", "    if (!streams.every(s => s instanceof BaseStream && !s.isImageStream)) throw new Error();"],
    // Every word and every space comes out on its own, with its own place, and the numbers of the instruction and of the block that write it.
    ["        currentTextState ||= textState.clone();", `        currentTextState ||= textState.clone();
        flushTextContentItem();
        textContentItem.op = PartialEvaluator.op = (PartialEvaluator.op ?? 0) + 1;
        textContentItem.block = PartialEvaluator.block = (PartialEvaluator.block ?? 0) + (operation.fn === OPS.beginText ? 1 : 0);`],
    ["        hasEOL: textChunk.hasEOL", "        hasEOL: textChunk.hasEOL, op: textChunk.op, block: textChunk.block"],
    ["      const scale = textState.fontMatrix[0] * textState.fontSize;", "      flushTextContentItem();\n      const scale = textState.fontMatrix[0] * textState.fontSize;"], // One instruction can move between its texts.
    ["    keepWhiteSpace = false,", "    keepWhiteSpace = true,"],
    ["        const textChunk = ensureTextContentItem();", "        if (category.isWhitespace || textContentItem.str.at(-1)?.trim() === \"\") flushTextContentItem();\n        const textChunk = ensureTextContentItem();"],
    ["        str: \" \",", "        str: \"\","], // A wide gap is not a space.
    ["const SPACE_IN_FLOW_MAX_FACTOR = 0.6;", "const SPACE_IN_FLOW_MAX_FACTOR = 0;"],
    ["        const charSpacing = baseCharSpacing + extraSpacing;", "        const charSpacing = extraSpacing;"], // A jump alone has no letter to space out.
    // Letters past the edge of the paper would be left out without a word.
    ["posX + glyphWidth < viewBox[0] || posX > viewBox[2] || posY < viewBox[1] || posY > viewBox[3]", "false"],
    // A small file can unpack into millions of instructions, which take gigabytes of memory. The densest pages of the tests have about 5,000.
    ...["null", "args"].map((args): [string, string] => [`operation.args = ${args};\n        if (!preprocessor.read(operation)) {`, `operation.args = ${args};\n        if ((self.steps = (self.steps ?? 0) + 1) > ${MOST_STEPS}) throw new Error();\n        if (!preprocessor.read(operation)) {`]),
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
        if (source.split(from).length !== 2) throw new SaniteError("internal"); // Another version of pdf.js: it must not run unpatched.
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
  if (tail.length < 2 || tail.at(-1)!.length > 1024 || /^\s*\d|obj|xref/.test(tail.at(-1)!)) throw new SaniteError("pdf_broken");
  const task = getDocument({ data, verbosity: 0, stopAtErrors: true, disableFontFace: true, useSystemFonts: false, useWasm: false });
  const broken = <T>(promise: Promise<T>): Promise<T> => promise.catch(() => { throw new SaniteError("pdf_broken"); });
  /** Everything that is read of a page, or an error if a part of it is damaged. */
  const parts = async (n: number) => {
    const page = await broken((await task.promise).getPage(n));
    const [{ fnArray, argsArray }, notes, { items }] = [await broken(page.getOperatorList()), await broken(page.getAnnotations({ intent: "any" })), await broken(page.getTextContent({ disableNormalization: true }))];
    page.cleanup(); // The instructions of all pages together can take much memory.
    return { page, fnArray, argsArray, notes, items };
  };
  let n = 1;
  try {
    const doc = await broken(task.promise);
    const layers = await broken(doc.getOptionalContentConfig());
    const pages: PdfPage[] = [];
    /** By direction of writing and width of the page: the rows of each page. */
    const flows = new Map<string, { page: PdfPage; into: string[]; words: Piece[]; marks: Mark[] }[]>();
    for (; n <= doc.numPages; n++) {
      const { page, fnArray, argsArray, notes, items } = await parts(n);
      const view = page.getViewport({ scale: 1 });
      const seen = drawn(fnArray, argsArray, OPS, view.transform, Util.transform, view.width * view.height, (layer) => layers.isVisible(layer));
      if (seen.hidden) unclear(1);
      // Stamps, crossings-out, notes and filled-in fields lie on top of the page and are not part of its text.
      for (const a of notes) {
        if (a.subtype === "Widget" && a.fieldType === "Sig") seen.pictures += a.hasAppearance ? 1 : 0;
        else if (a.subtype !== "Link" && a.subtype !== "Popup" && !(a.subtype === "Widget" && a.fieldType === "Btn" && (a.pushButton || !a.fieldValue || a.fieldValue === "Off"))) unclear(2);
      }

      const unit = Math.hypot(view.transform[0]!, view.transform[1]!);
      const mine: (Piece & { angle: number })[] = [];
      for (const item of items) {
        if (!("str" in item) || !item.str) continue;
        // Unknown characters: marked by the change above, private ones, and leftovers of codes.
        if (item.str === "\uF0B7") item.str = "•"; // The bullet of Word.
        // An accent on its own takes no place in a terminal. "fi" can be drawn as one shape.
        item.str = item.str.normalize("NFC").replace(/[\uFB00-\uFB04]/g, (c) => c.normalize("NFKD"));
        // Right-to-left writing and letters two places wide would not keep their place in the terminal.
        if (/[\u0590-\u08FF\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7FF\uF900-\uFAFF\uFB1D-\uFDFF\uFE30-\uFFEF\u{1F000}-\u{3FFFF}]/u.test(item.str)) unclear(3);
        // oxlint-disable-next-line no-control-regex
        if (/[\uFFFD\p{Co}\p{Cn}\x00-\x08\x0b-\x1f\x7f-\x9f]/u.test(item.str)) unclear(4);
        const [a, b, c, d, x, y] = Util.transform(view.transform, item.transform) as number[] as [number, number, number, number, number, number];
        const h = Math.hypot(c, d);
        if (!h || !(a * d - b * c < 0)) unclear(5); // Mirrored.
        const w = Math.hypot(a, b);
        const [toX, toY] = [x + (item.width * unit * a) / w, y + (item.width * unit * b) / w];
        const along = (x * a + y * b) / w, end = along + item.width * unit, up = (y * a - x * b) / w;
        const angle = Math.round((Math.atan2(b, a) * 180) / Math.PI);
        const { op, block } = item as unknown as { op: number; block: number };
        mine.push({ angle, s: item.str, x: along, end, y: up, h, font: item.fontName, page: n, op, block });
        if (!item.str.trim()) continue;
        if (Math.min(x, y, toX, toY) < -1 || Math.max(x, toX) > view.width + 1 || Math.max(y, toY) > view.height + 1) unclear(6); // Cut off by the edge of the paper.
      }
      const angles = new Set(mine.filter((w) => w.s.trim()).map((w) => w.angle));
      // A page of its own kind: nothing but a picture, or letters drawn as shapes.
      if (seen.area > 0.3 || (!angles.size && seen.marks)) throw new SaniteError("pdf_picture");
      const it: PdfPage = { lines: [], width: 0, sideways: [], pictures: seen.pictures };
      pages.push(it);
      for (const angle of angles) {
        const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
        // A table line that meets slanted writing, such as a watermark, does not cross it out.
        const marks = angle % 90 ? [] : seen.drawings.map((m) => ({ x: m.x * cos + m.y * sin, y: m.y * cos - m.x * sin, toX: m.toX * cos + m.toY * sin, toY: m.toY * cos - m.toX * sin, box: m.box }));
        const flow = `${angle} ${Math.round(view.width)}`;
        if (!flows.has(flow)) flows.set(flow, []);
        flows.get(flow)!.push({ page: it, into: angle ? it.sideways : it.lines, words: mine.filter((w) => w.angle === angle), marks });
      }
    }
    // A table can go on over several pages with its headings only on the first, so all pages share their columns.
    for (const flow of flows.values()) {
      const { pieces, habit } = whole(flow.flatMap((f) => f.words));
      for (const [i, { lines, width }] of onGrid(flow.map((f) => rowsOf(pieces.filter((p) => p.page === f.words[0]!.page), f.marks, habit))).entries()) {
        const { page, into } = flow[i]!;
        into.push(...lines);
        page.width = Math.max(page.width, width);
      }
    }
    if (!pages.some((p) => p.lines.length || p.sideways.length)) throw new SaniteError("pdf_picture");
    return pages;
  } catch (error) {
    // A refused page can be drawn instead, but a damaged one after it would lose rows there without a word.
    if (codeOf(error) !== "pdf_broken") for (const { numPages } = await task.promise; ++n <= numPages;) await parts(n);
    throw error;
  } finally { await task.destroy().catch(() => {}); }
}

/**
 * What must be known of page "n" to draw it. "turn": how far, clockwise, until most of its text stands upright, because an AI misreads small text that lies on its side.
 * "letters": the size of its smallest words, 0 without any. "photo": it has no words, and is mostly one picture. No pages: the file does not open.
 */
export async function sheetOf(data: Uint8Array, n: number): Promise<{ pages: number; /** What a reader sees, in points, once it is turned as the file says. */ across: number; down: number; turn: number; letters: number; photo: boolean }> {
  const { getDocument, OPS, Util } = await pdfjs();
  const task = getDocument({ data: new Uint8Array(data), verbosity: 0, disableFontFace: true, useSystemFonts: false, useWasm: false });
  const sheet = { pages: 0, across: 0, down: 0, turn: 0, letters: 0, photo: false };
  try {
    const doc = await task.promise;
    sheet.pages = doc.numPages;
    const page = await doc.getPage(n), view = page.getViewport({ scale: 1 }), ways = [0, 0, 0, 0], sizes: number[] = [];
    [sheet.across, sheet.down] = [view.width, view.height];
    for (const item of (await page.getTextContent()).items) if ("str" in item) {
      const [a, b] = Util.transform(view.transform, item.transform) as [number, number], many = item.str.trim().length;
      ways[(Math.round((Math.atan2(b, a) * 2) / Math.PI) + 4) % 4]! += many;
      if (many > 3) sizes.push(Math.hypot(item.transform[2], item.transform[3])); // Not the "9" of a power, nor a mark.
    }
    sheet.turn = (360 - 90 * ways.indexOf(Math.max(...ways))) % 360;
    sheet.letters = sizes.length ? sizes.reduce((a, b) => Math.min(a, b)) : 0;
    if (!sizes.length) { const { fnArray, argsArray } = await page.getOperatorList(); sheet.photo = drawn(fnArray, argsArray, OPS, view.transform, Util.transform, view.width * view.height, () => true).area > 0.5; }
  } catch {} finally { await task.destroy().catch(() => {}); }
  return sheet;
}

/** What the page draws besides plain text: pictures and how much of the page they cover, lines, and whether some of its text is not visible. */
function drawn(codes: number[], args: any[], OPS: Record<string, number>, start: number[], combine: (a: number[], b: number[]) => number[], size: number, visible: (layer: unknown) => boolean) {
  let state = { at: start, mode: 0, alpha: 1 };
  const stack: (typeof state)[] = [];
  const result = { pictures: 0, area: 0, hidden: false, marks: false, drawings: [] as Mark[] };
  const place = (at: number[], x: number, y: number) => [at[0]! * x + at[2]! * y + at[4]!, at[1]! * x + at[3]! * y + at[5]!] as [number, number];
  const box = (points: [number, number][]) => {
    const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
    result.drawings.push({ x: Math.min(...xs), y: Math.min(...ys), toX: Math.max(...xs), toY: Math.max(...ys), box: true });
  };
  const add = (at: number[], times = 1) => {
    box([place(at, 0, 0), place(at, 1, 0), place(at, 0, 1), place(at, 1, 1)]); result.pictures += times; result.area += (times * Math.abs(at[0]! * at[3]! - at[1]! * at[2]!)) / size; };
  const names = Object.fromEntries(Object.entries(OPS).map(([k, v]) => [v, k]));
  for (const [i, code] of codes.entries()) {
    const name = names[code] ?? "";
    const a = args[i];
    if (name === "save" || name === "paintFormXObjectBegin") stack.push({ ...state });
    if (name === "restore" || name === "paintFormXObjectEnd") state = stack.pop() ?? state;
    if (name === "transform") state.at = combine(state.at, a);
    if (name === "paintFormXObjectBegin" && a[0]) state.at = combine(state.at, [...a[0]]);
    if (name === "beginMarkedContentProps" && a[0] === "OC" && !visible(a[1])) result.hidden = true;
    if (name === "setTextRenderingMode") state.mode = a[0];
    if (name === "setGState") for (const [key, value] of a[0]) if (key === "ca") state.alpha = value;
    if (/^show(Spaced)?Text$/.test(name) && (state.mode === 3 || state.mode === 7 || !state.alpha)) result.hidden = true;
    if (/^set(Fill|Stroke)ColorN$/.test(name) && a[0] === "TilingPattern") result.area = 1; // It can hold a whole scanned page.
    if (/^(constructPath|shadingFill)$/.test(name)) result.marks = true;
    if (name === "constructPath" && a[0] !== OPS.endPath && a[1][0]) {
      const parts: [number, number][][] = [];
      const path: number[] = a[1][0];
      for (let k = 0; k < path.length;) {
        const step = path[k]!; // Move, line, two kinds of curve, close.
        const long = [2, 2, 6, 4, 0][step];
        if (long === undefined) throw new SaniteError("internal");
        if (step === 0) parts.push([]);
        const part = parts.at(-1);
        if (long) part?.push(place(state.at, path[k + long - 1]!, path[k + long]!));
        else if (part?.length) part.push(part[0]!);
        k += long + 1;
      }
      for (const part of parts) {
        if (/fill/i.test(names[a[0]]!) && part.length > 1) box(part);
        if (/stroke/i.test(names[a[0]]!)) for (const [k, [toX, toY]] of part.entries()) if (k) result.drawings.push({ x: part[k - 1]![0], y: part[k - 1]![1], toX, toY, box: false });
      }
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

/** How much of a line runs through the middle of a text, sideways. */
function through({ x, y, toX, toY, box }: Mark, p: Piece): number {
  if (box) {
    if (Math.abs(toY - y) > 0.6 * p.h) return 0; // A shaded row or cell.
    y = toY = (y + toY) / 2;
  }
  let [from, to] = [0, 1];
  for (const [start, end, low, high] of [[x, toX, p.x, p.end], [y, toY, p.y - 0.55 * p.h, p.y - 0.1 * p.h]] as const) {
    if (start === end) { if (start < low || start > high) return 0; continue; }
    const [a, b] = [(low - start) / (end - start), (high - start) / (end - start)];
    from = Math.max(from, Math.min(a, b));
    to = Math.min(to, Math.max(a, b));
  }
  return Math.max(0, to - from) * Math.abs(toX - x);
}

/** Every word is one that heads a column, never a result. */
const isHead = (text: string) => text.trim().split(/\s+/).every((w) => /^(prov(a|es)|pruebas?|determinaci|par[àá]metr|magnitud|an[àá]lisi|fracci[óo]|descripci|concept[eo]|component|resulta[td]|uni(ta|da)[td]|valors?$|valores$|v\.$|ref\.$|refer[èe]nci|rang|interval|anterior|previ|actual|m[èé]tod|mostra$|muestra$|biol[òó]gi|normal(s|es)$|alerta$|av\.$|antibi[òó]tic|cmi$|s\/i\/r$|interpretaci|\(mg\/l\)$|\d{1,2}[/-]\d{1,2}[/-](\d{2,4})?$|(19|20)\d\d$|\d\d\/\d{4}$|de$|del$|i$|y$)/i.test(w));

/** Words with an ordinary space between them, as one run. */
interface Run { text: string; x: number; end: number }
/** Most of its texts head a column. */
const isHeading = ({ runs }: Row) => runs.filter((r) => isHead(r.text)).length > 0.5 * runs.length;
/** "08:00", "30 min", "0'", "2025-06-03", "3 juny 25": when a sample was taken. */
const WHEN = /^[+\-\u2212]?\d{1,3}([.,]\d\d?)? ?(['′´:]\d*'?( ?h\.?)?|min\.?|minuts?|minutos?|h\.?|hores|horas|hora)$|^\d{1,4}[-./ ](de |d')?(\d\d?|\p{L}{3,}\.?)[-./ ](de(l)? )?\d{2,4}( \d\d?:\d\d(:\d\d)?)?$/u;
/** Not a number: it could be a heading that is not known here. */
const isWord = ({ text }: Run) => isHead(text) || WHEN.test(text) || /^10([⁰¹²³⁴⁵⁶⁷⁸⁹]|[*^]\d)/.test(text) || !/^[<>≤≥+\-\u2212]|^\d[\d.,]*([^\d.,\p{L}]|$)/u.test(text);
const isPlain = ({ runs }: Row) => runs.length > 1 && runs.every(isWord);
/** "apart": it begins or follows a row of several lines at different heights, which must be seen to belong together. */
interface Row { runs: Run[]; y: number; h: number; apart: boolean }

/** From here on, in parts of the font size, a gap is more than a space between words. */
const WIDE = 0.4;

/** Two headings that touch, "ResultatUnitats". */
const GLUED = /(\p{Ll}{2}|[.)%\d])\p{Lu}\p{Ll}/u;

/** Puts the words of each text together, as far as the file itself says that they are one, and finds out how it is written. */
function whole(words: Piece[]): { pieces: Piece[]; habit: Habit } {
  const steps: { w: Piece; last?: Piece; blanks: Piece[] }[] = [];
  for (let i = 0, last: Piece | undefined, blanks: Piece[] = []; i < words.length; i++) {
    const w = words[i]!;
    if (!w.s.trim()) { blanks.push(w); continue; }
    steps.push({ w, last: last?.page === w.page && Math.abs(last.y - w.y) < Math.max(last.h, w.h) ? last : undefined, blanks });
    last = w; blanks = [];
  }
  let unit: "block" | "op" | undefined;
  const same = ({ w, last }: (typeof steps)[number]) => !!unit && last?.[unit] === w[unit];
  /** Exactly one space, right after the word before and right before this one. In one text the space can be wider: it is spread over the line. */
  const written = (step: (typeof steps)[number]) => {
    const { w, last, blanks: [blank, more] } = step;
    return !!last && !!blank && !more && Math.abs(blank.x - last.end) < 0.1 * w.h && w.x - blank.end > -0.1 * w.h && (w.x - blank.end < 0.1 * w.h || (same(step) && w.x - last.end < WIDE * w.h));
  };
  const spaces = steps.some(written);
  // A block of instructions, or else a single one, holds one text if none in the whole file goes on after a jump. Letters can be set apart.
  unit = (["block", "op"] as const).find((unit) => steps.every(({ w, last, blanks }, i) => steps[i - 1]?.w[unit] !== w[unit] || (last && w.x - last.end > -0.25 * w.h && (blanks.length ? w.x - blanks.at(-1)!.end < WIDE * w.h : w.x - last.end < (spaces && w.s.length + last.s.length > 2 ? 0.12 : 0.4) * w.h))));
  const pieces: Piece[] = [];
  /** A whole row in one block, with a space after each cell. Then only what follows without any jump is the same text for certain. */
  const cells = steps.some(({ w, last, blanks }) => last?.block === w.block && blanks.length > 0 && w.x - blanks.at(-1)!.end >= WIDE * w.h);
  /** Some instructions write several words, so what two of them write is two texts. */
  let apart = cells;
  for (const step of steps) {
    const { w, last, blanks } = step, before = pieces.at(-1)!, space = written(step);
    if (((space && (unit ? same(step) : !cells || (last!.op === w.op && Math.abs(w.x - blanks[0]!.end) < 0.01 * w.h))) || (same(step) && !blanks.length)) && Math.abs(w.y - last!.y) < 0.01 * w.h && Math.abs(w.h - last!.h) < 0.01 * w.h) {
      const set = !spaces && w.x - last!.end >= 0.12 * w.h;
      if (!spaces && !set && w.x - last!.end > 0.05 * w.h) unclear(7);
      if (space || set) apart = true;
      else if (GLUED.test(before.s.slice(-2) + w.s.slice(0, 2))) unclear(8);
      before.s += (space || set ? " " : "") + w.s;
      Object.assign(before, { end: w.end, font: w.font });
    } else pieces.push({ ...w, after: space ? before : undefined });
  }
  const gaps = pieces.flatMap((p, i) => { const last = pieces[i - 1]; return last?.page === p.page && Math.abs(last.y - p.y) < 0.01 * p.h ? [{ ops: last.op !== p.op, gap: Math.round((50 * (p.x - last.end)) / p.h) / 50, letters: /(^|\P{L})\p{L}$/u.test(last.s) && /^\p{Ll}(?!\p{L})/u.test(p.s) }] : []; });
  const letter = [...Map.groupBy(gaps.filter((g) => Math.abs(g.gap) < 0.12), (g) => g.gap)].sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? 0;
  return { pieces, habit: { spaces, apart, letters: gaps.filter((g) => g.letters && g.ops && Math.abs(g.gap) < 0.12).length > 0.2 * pieces.length, letter } };
}

/** The text of one page in rows, from the top. */
function rowsOf(input: Piece[], drawings: Mark[], habit: Habit): Row[] {
  /** A table line crosses the height of a text between two places. */
  const upright = (p: Piece, from: number, to: number) => drawings.some((m) => Math.abs(m.toX - m.x) < 2 && Math.min(m.x, m.toX) > from && Math.max(m.x, m.toX) < to && Math.min(m.y, m.toY) < p.y - 0.3 * p.h && Math.max(m.y, m.toY) > p.y - 0.3 * p.h);
  /** One stands between two texts, the first of them on the left. */
  const ruled = (a: Piece, b: Piece) => upright(b, a.end - 1, b.x + 1);
  for (const p of input) {
    if (drawings.reduce((sum, m) => sum + through(m, p), 0) > 0.25 * p.h) unclear(9); // Crossed out.
    if (upright(p, p.x + 1, p.end - 1)) unclear(10); // Two cells written in one go.
  }
  const pieces: Piece[] = [];
  // Some programs print the same text twice, a hair apart, to make it bold.
  for (const p of input) if (!pieces.some((q) => q.s === p.s && Math.abs(q.x - p.x) < 0.12 * p.h && Math.abs(q.y - p.y) < 0.12 * p.h)) pieces.push(p);

  // Small raised or lowered text belongs to the text it touches.
  pieces.sort((a, b) => a.x - b.x);
  for (const p of pieces) {
    const space = (q: Piece) => Math.max(p.x - q.end, q.x - p.end);
    const beside = pieces.filter((q) => q !== p && (Math.abs(p.x - q.end) < 0.4 * q.h ? !ruled(q, p) : Math.abs(q.x - p.end) < 0.4 * q.h && !ruled(p, q))).sort((a, b) => space(a) - space(b));
    // Beside larger text, or beside a small one that has moved to the line it belongs to.
    const base = beside.find((q) => !q.shift && p.h <= 0.95 * q.h && Math.abs(q.y - p.y) >= 0.1 * q.h && q.y - p.y <= 0.7 * q.h && p.y - q.y <= 0.4 * q.h)
      ?? beside.find((q) => q.shift && q.x < p.x && Math.abs(q.h - p.h) < 0.05 * p.h && Math.abs(q.y - p.y) > 0.07 * p.h && Math.abs(q.y - p.y) < p.h);
    if (!base) {
      // An exponent with a table line right between it and its number.
      if (pieces.some((q) => q !== p && p.h <= 0.95 * q.h && q.y - p.y >= 0.1 * q.h && q.y - p.y <= 0.7 * q.h && Math.abs(p.x - q.end) < 0.1 * q.h)) unclear(11);
      continue;
    }
    // A little higher, with a space before it, or with a number such as "12 - 16" or "1,5", it can be a cell of its own: a result after a name,
    // a range after a result. Only a power of ten has a place after a space.
    const higher = base.y - p.y;
    const gap = Math.min(...pieces.filter((q) => q === base || (q.shift && q.y === base.y)).map(space));
    if (higher > 0 && higher < 0.2 * base.h) unclear(12);
    if (/[\s.,]\d|\p{L}{2}|%/u.test(p.s)) unclear(13);
    if (gap > 0.1 * base.h && !(/[x×·]\s*10$/.test(base.s) && /^[-+\u2212]?\d+$/.test(p.s))) unclear(14);
    p.shift = higher > 0 ? "up" : "down";
    p.y = base.y;
  }

  // The power of a ten that went on to the next line looks like a result there.
  const before = (q: Piece) => pieces.find((o) => o.x < q.x && Math.abs(o.end - q.x) < 0.4 * q.h && Math.abs(o.y - q.y) < 0.1 * q.h);
  const begin = (q: Piece): number => { const o = before(q); return o ? begin(o) : q.x; };
  for (const p of pieces) if (!p.shift && /^[-+\u2212]?\d+$/.test(p.s) && pieces.some((q) => p.h < 0.9 * q.h && p.y > q.y && p.y - q.y < 2.5 * q.h && p.x < q.end && p.end > begin(q) && `${before(q)?.s}${q.s}`.endsWith("10"))) unclear(15);

  const top = (line: Piece[]) => Math.min(...line.map((p) => p.y));
  const bottom = (line: Piece[]) => Math.max(...line.map((p) => p.y));
  // Texts at one height make a line. Then the two nearest lines become one, as long as they are nearly level.
  const levels = [...Map.groupBy(pieces.filter((p) => !p.shift), (p) => Math.round(p.y * 20)).values()]
    .map((all) => ({ all, top: top(all), bottom: bottom(all), h: Math.min(...all.map((p) => p.h)) })).sort((a, b) => a.top - b.top);
  for (;;) {
    const near = levels.map((l, i) => ({ i, next: levels[i + 1]!, space: (levels[i + 1]?.top ?? Infinity) - l.bottom }))
      .filter(({ i, next }) => next && next.bottom - levels[i]!.top <= 0.5 * Math.min(levels[i]!.h, next.h)).sort((a, b) => a.space - b.space)[0];
    if (!near) break;
    const { all, top, h } = levels[near.i]!;
    levels.splice(near.i, 2, { all: [...all, ...near.next.all], top, bottom: near.next.bottom, h: Math.min(h, near.next.h) });
  }
  const lines = levels.map((l) => l.all);
  // Raised and lowered text never leaves the text it belongs to.
  for (const p of pieces) if (p.shift) (lines.find((l) => l.some((q) => !q.shift && q.y === p.y)) ?? unclear(16)).push(p);
  for (const line of lines) line.sort((a, b) => a.x - b.x);
  // Two texts neither level nor clearly on separate lines: nobody can say which row a value belongs to.
  // The less level a line is, the further away the others must be.
  const uneven = (line: Piece[]) => { const spread = bottom(line) - top(line); return spread > 0.3 * Math.min(...line.map((p) => p.h)) ? 2 * spread : 0; };
  // Except in one row of a table whose texts have different numbers of lines, all centred on one height: a value at half height between the two
  // lines of its name. That is certain if what is above and below is further away than the lines of one text, or behind a table line.
  const edges = drawings.flatMap((m) => (m.box ? [m.y, m.toY] : Math.abs(m.toY - m.y) < 1 ? [m.y] : []).map((y) => ({ y, x: Math.min(m.x, m.toX), toX: Math.max(m.x, m.toX) })));
  const centred = (from: number, to: number) => {
    const block = lines.slice(from, to + 1).flat().sort((a, b) => a.x - b.x);
    const [above, below] = [lines[from - 1], lines[to + 1]];
    const h = Math.max(...block.map((p) => p.h));
    const columns: { end: number; ys: number[] }[] = [];
    for (const p of block) {
      const column = columns.at(-1);
      if (!column || p.x - column.end >= WIDE * p.h) columns.push({ end: p.end, ys: [p.y] });
      else { column.end = Math.max(column.end, p.end); if (!column.ys.some((y) => Math.abs(y - p.y) < 0.2 * h)) column.ys.push(p.y); }
    }
    const middle = (ys: number[]) => (Math.min(...ys) + Math.max(...ys)) / 2;
    if (!columns.every(({ ys }) => Math.abs(middle(ys) - middle(columns[0]!.ys)) < 0.2 * h)) return false;
    const steps = columns.flatMap(({ ys }) => ys.sort((a, b) => a - b).slice(1).map((y, i) => y - ys[i]!));
    const ruled = (start: number, end: number) => block.filter((p) => edges.some((e) => e.y > start && e.y < end && e.x < p.x + 1 && e.toX > p.end - 1)).length;
    if (columns.every(({ ys }) => ys.length === columns[0]!.ys.length) || Math.max(...steps) - Math.min(...steps) > 0.2 * h || ruled(top(block), bottom(block) - 0.5 * h)) return false;
    const far = (other: Piece[] | undefined, space: number, start: number, end: number) => !other || space > Math.max(...steps) + 0.2 * h || ruled(start, end) === block.length;
    return far(above, above ? top(block) - bottom(above) : 0, above ? bottom(above) : 0, top(block) - 0.5 * h) && far(below, below ? top(below) - bottom(block) : 0, bottom(block), below ? top(below) - 0.5 * h : 0);
  };
  const blocks = new Map<Piece[], number>();
  for (let i = 0; i < lines.length - 1; i++) {
    if (top(lines[i + 1]!) - bottom(lines[i]!) > 0.8 * lines[i]![0]!.h) continue;
    for (let to = i + 1; to < Math.min(lines.length, i + 10); to++) if (centred(i, to)) { for (const line of lines.slice(i, to + 1)) blocks.set(line, i); i = to; break; }
  }
  for (const [i, line] of lines.entries())
    for (const other of lines.slice(i + 1)) {
      if ([line, other].every((l) => isHead(l.map((p, k) => (k && p.x - l[k - 1]!.end < 0.12 * p.h ? "" : " ") + p.s).join("")))) continue; // A heading of two lines beside others of one.
      if (blocks.has(line) && blocks.get(line) === blocks.get(other)) continue;
      if (top(other) - bottom(line) < Math.max(uneven(line), uneven(other))) unclear(17);
      for (const p of line) for (const q of other) if (Math.abs(q.y - p.y) < 0.75 * q.h) unclear(18); // The lower one reaches up beside the other.
    }

  /** Where a run goes on although the file does not say that it is one text. "tight": a number right after a letter. "filled": the space could be the end of a cell filled up with spaces. */
  const doubts: { run: Run; row: number; at: number; tight?: boolean; filled?: boolean }[] = [];
  const rows: Row[] = lines.map((line, row) => {
    const runs: Run[] = [];
    let last: Piece | undefined;
    for (const p of line) {
      const h = last ? (p.shift || last.shift ? Math.max : Math.min)(last.h, p.h) : 0;
      const gap = last ? p.x - last.end : 0;
      if (last && gap < -0.25 * h) unclear(19); // Printed over each other.
      if (last && gap < 0.25 * h && !p.shift && !last.shift && Math.abs(p.y - last.y) > 0.1 * h) unclear(20); // A raised number of the same size?
      if (last && gap < 0.12 * h && ruled(last, p)) unclear(21); // Two cells, or one text that runs over the line.
      const run = runs.at(-1);
      /** Not just a sign that the font of the rest lacks. */
      const own = last && (last.font === p.font || ![last, p].some((q) => /^[^ -~\p{Script=Latin}]+$/u.test(q.s)));
      const near = last && (gap < WIDE * h || p.after === last) && !ruled(last, p);
      if (near && p.after !== last && !p.shift && !(last!.s.endsWith(":") && gap >= 0.12 * h) && !(/[<>≤≥=±]$/.test(last!.s) && /^[-+\u2212]?\d/.test(p.s)) && !p.s.startsWith("±")) {
        if (gap >= 0.12 * h) unclear(22); // Without a space that the file writes, two words of one cell look like two cells.
        // No cell but a date begins with a small letter right after another letter, and none in the middle of "7,35".
        const inside = (/^\S*\d/.test(p.s) ? /\d[.,]\d?$/ : /\p{L}\p{Ll}$/u).test(run!.text.slice(-2) + p.s[0]);
        const off = gap / h - habit.letter;
        if (last!.shift) {
          if (!(last!.shift === "up" ? /^[/)\],.;:]/ : /^[\p{L}/)\],.;:]/u).test(p.s)) unclear(23); // "10⁹/L", but never "10⁹5".
        } else if (habit.letters ? off > 0.03 || off < (/^\d/.test(p.s) ? -0.03 : -0.12) || Math.abs(p.h - last!.h) > 0.05 * h : last!.op === p.op ? !inside || Math.abs(gap) > (/\p{Lu}$/u.test(last!.s) ? 0.12 : 0.06) * h : own || /^[≤≥↑↓]/.test(p.s)) unclear(habit.letters ? 24 : last!.op === p.op ? 25 : 26);
        if (!inside) doubts.push({ run: run!, row, at: p.x, tight: /\p{L}$/u.test(last!.s) && /^\d/.test(p.s) });
      }
      if (near && p.after === last && habit.apart) {
        const filled = own && !last!.shift && !last!.s.endsWith(":");
        if (filled && /\d/.test(p.s)) unclear(27);
        doubts.push({ run: run!, row, at: p.x, filled });
      }
      if (last && !near && !habit.spaces && gap < h && !ruled(last, p)) unclear(28); // As wide as a space can be.
      if (near) {
        const space = gap >= 0.12 * h && !p.shift;
        run!.text += (space ? " " : "") + written(p);
        run!.end = p.end;
      } else runs.push({ text: written(p), x: p.x, end: p.end });
      last = p;
    }
    for (const r of runs) r.text = r.text.normalize("NFC");
    return { runs, y: line[0]!.y, h: Math.max(...line.map((p) => p.h)), apart: row > 0 && blocks.get(line) !== blocks.get(lines[row - 1]!) };
  });

  // Nobody can say that a run is one text where two other rows of the table have two texts there, or its headings alone.
  const tops = rows.map((_, row) => rows.findLastIndex((r, i) => i <= row && r.runs.length > 1 && isHeading(r)));
  for (const { run, row, at, tight, filled } of doubts) {
    if (filled && (rows[row]!.runs.length > 1 || isHead(run.text))) unclear(29);
    const alone = rows[row]!.runs.length === 1 && !tight; // A sentence can run over several columns.
    // Where another table has its columns says nothing about this one.
    const two = rows.map((_, i) => i).filter((i) => i !== row && tops[i] === tops[row] && rows[i]!.runs.some((q, k, { [k + 1]: v }) => v && q.end > run.x + 0.3 * rows[row]!.h && v.x < run.end - 0.3 * rows[row]!.h && q.x < at && v.end > at && (!alone || Math.abs(v.x - at) < 0.5 || Math.abs(v.end - run.end) < 0.5)));
    if (two.length > (isHeading(rows[row]!) || isPlain(rows[row]!) ? 0 : 1) || two.includes(tops[row]!)) unclear(30);
    if (GLUED.test(run.text) || /\d\p{Lu}|\/\d{5}|\d-\d\d?-\d{5}|\d{3}\/(19|20)\d\d|\p{Lu}{3}\p{Ll}{2}/u.test(run.text)) unclear(31);
  }
  return rows;
}

/** Places the rows of some pages on one grid of characters. */
function onGrid(pages: Row[][]): Pick<PdfPage, "lines" | "width">[] {
  interface Cell { run: Run; row: Row; length: number; at: number; /** The rows of headings that hold for it, known or possible ones. */ heads: Cell[][] }
  const cells = new Map<Row, Cell[]>();
  let heads: Cell[][] = [], last: Cell[] = [], place: Cell[] = [], block: Cell[] = [];
  for (const row of pages.flat()) {
    const mine = row.runs.map((run): Cell => ({ run, row, length: [...run.text].length, at: 0, heads: [] }));
    cells.set(row, mine);
    // Beside the rows of another table only some are headings.
    const known = mine.filter((c) => c.length > 3 && isHead(c.run.text));
    // After a word, numbers can be headings too: "1", "2", "120".
    const counted = mine.length > 1 && isWord(mine[0]!.run) && mine.every((c) => isWord(c.run) || /^([<>≤≥] ?)?\d{1,3}(-\d{1,3})?( \p{L}+\.?)?$/u.test(c.run.text));
    const words = mine.filter((c) => counted || (known.length && known[0] === mine[0]) || isWord(c.run));
    const titles = isHeading(row) ? mine : known.length > 1 || (mine.length > 2 && known.length && known[0] === mine[0]) ? words : [];
    const over = titles.length && !last.length ? block : [];
    // The lines right above headings can be theirs too: "Valors", "de", "referència".
    block = titles.length || isPlain(row) ? [...block, ...(titles.length ? titles : mine)] : [];
    if (titles.length) {
      last = [...last, ...titles]; // A heading can have several lines.
      place = [...place, ...(titles === mine ? mine : known)];
      const [from, to] = [Math.min(...place.map((c) => c.run.x)), Math.max(...place.map((c) => c.run.end))];
      // They take over from others at the same place. A sentence with two known words must not, so when only some are known both count.
      heads = [...(titles !== mine ? heads : []), ...heads.map((h) => { const rest = h.filter((c) => c.run.end < from || c.run.x > to); return rest.length && rest.length < h.length ? [...rest, ...last] : rest; }), last, titles, block, over];
    } else {
      last = place = [];
      if (known.length) heads = [...heads, [...(heads.at(-1) ?? []), ...words]];
      if (counted || known.length) heads = [...heads, words];
    }
    heads = heads.filter((h) => h.length);
    if (heads.length > 40) heads.splice(20, heads.length - 40); // A long report must not take minutes. Headings are among the first, or near.
    for (const c of mine) if (!titles.includes(c) || !isHead(c.run.text)) c.heads = heads; // Two tables can begin at different heights.
    if (mine.some((c) => c.run.text.endsWith(":"))) last = place = block = []; // "Data: 06/05/2031" is about the patient, no upper line of the headings below.
  }
  const all = [...cells.values()].flat().sort((a, b) => a.run.x - b.run.x);
  const long = 0.3 * (Math.max(...all.map((a) => a.run.end)) - all[0]!.run.x);
  const alone = (a: Cell) => a.row.runs.length === 1 && a.run.end - a.run.x > long;
  /** How wide a letter is, on average. */
  const letter = all.reduce((n, a) => n + a.run.end - a.run.x, 0) / all.reduce((n, a) => n + a.length, 0);
  /** What stands apart on the page stays apart here, also between rows: a value never lands under the heading beside its own.
      Where two texts share a stretch of the page, the later one keeps its place along the other. A sentence that runs over several columns holds nobody up. */
  const narrow = (part: number) => {
    for (const p of all) {
      p.at = 0;
      for (const a of all) {
        if (a.run.x >= p.run.x) break;
        const along = (p.run.x - a.run.x) / (a.run.end - a.run.x);
        const after = a.row === p.row || along >= 1;
        if (a.row !== p.row && alone(a)) continue;
        p.at = Math.max(p.at, a.at + (after ? a.length + Math.max(2, Math.round((part * (p.run.x - a.run.end)) / letter)) : Math.round(along * a.length)));
      }
    }
  };
  /** Every text in the middle of its place on the page. The columns are less straight. */
  const wide = (part: number) => {
    for (const p of all) p.at = Math.round((part * (p.run.x + p.run.end)) / 2 / letter - p.length / 2);
    const first = Math.min(...all.map((p) => p.at));
    for (const p of all) p.at -= first;
  };
  // As narrow as possible, while the heading that is nearest to a text on the page is the nearest here too.
  if (![narrow, wide].flatMap((place) => Array.from({ length: 13 }, (_, i) => [place, (i + 4) / 8] as const)).some(([place, part]) => {
    place(part);
    return all.every((a) => a.heads.every((heads) => {
      const far = heads.filter((b) => b !== a).map((b) => ({ page: Math.max(0, b.run.x - a.run.end, a.run.x - b.run.end), here: Math.max(0, b.at - a.at - a.length, a.at - b.at - b.length) }));
      const near = Math.min(...far.map((f) => f.page)), here = Math.min(...far.filter((f) => f.page < near + 0.01).map((f) => f.here));
      return far.every((f) => here < f.here || f.page - near < 0.6 * letter);
    })) && all.every((a) => all.every((b) => (b.row === a.row ? b.run.x <= a.run.x || b.at >= a.at + a.length + 2 : b.run.x <= a.run.end || alone(a) || alone(b) || b.at >= a.at + a.length)));
  })) unclear(32);

  return pages.map((page) => {
    const lines: string[] = [];
    let width = 0;
    for (const [i, row] of page.entries()) {
      const above = page[i - 1];
      if (above && (row.apart || row.y - above.y > 1.9 * Math.max(row.h, above.h))) lines.push("");
      const line = cells.get(row)!.reduce((done, { run, at }) => done + " ".repeat(at - [...done].length) + run.text, "");
      if (row.runs.length > 1 || cells.get(row)![0]!.at) width = Math.max(width, [...line].length);
      lines.push(line);
    }
    return { lines, width };
  });
}
