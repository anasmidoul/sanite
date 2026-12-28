import { execFile } from "node:child_process";
import { crc32, deflateSync } from "node:zlib";
import type { Options } from "./config.ts";
import { SaludError } from "./errors.ts";
import { sheetOf } from "./pdf.ts";

/**
 * Draws one page of a PDF as it is printed, for an AI that reads pictures, if its text cannot be read for certain.
 * PDFKit of macOS does it, in a process of its own: no window, and nothing on disk.
 */

/** Pixels for each point of the paper, so that a comma in 6 point type can be told from a full stop. */
const SCALE = 2.6;
/** The AI makes a picture smaller if it takes more than so many squares of 28 pixels, or (newer models) if a side is longer than WIDEST. So a page is cut into strips that stay within that. */
const SQUARE = 28, SQUARES = 1568, NARROWEST = 55 * SQUARE, WIDEST = 92 * SQUARE;
/** Two strips share so many points of the page, so that no line is only there cut in half. */
const SHARED = 30;
/** Pixels. Measured: Claude misreads letters of 6 or 7, and copied those from 8 on without a mistake. */
const LEAST = 9;
/** Pixels. No stroke of a letter is as long, but a table line, the black edge of a scan or a logo is. */
const LONG = 80;
/** Bytes of one picture. Above that it is no text on plain paper, and is drawn with fewer colours. */
const LARGE = 100_000;
const MOST_PIXELS = 40_000_000;

/** Writes "pages width height scale" and then the pixels, or nothing if the file is locked, damaged or has no such page. It ends by itself, also if nobody is left to stop it. */
const DRAW = `ObjC.import("Quartz"); ObjC.import("CoreGraphics");
function run([page, turn, scale, narrowest, widest, most, seconds]) {
  ObjC.bindFunction("alarm", ["unsigned int", ["unsigned int"]]); $.alarm(+seconds);
  const doc = $.PDFDocument.alloc.initWithData($.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile);
  if (doc.isNil() || doc.isLocked) return;
  const sheet = doc.pageAtIndex(page - 1), { width: w, height: h } = sheet.boundsForBox($.kPDFDisplayBoxCropBox).size;
  sheet.rotation = (+sheet.rotation + +turn) % 360;
  const [across, down] = sheet.rotation % 180 ? [h, w] : [w, h];
  const wide = Math.round(Math.min(widest, Math.max(narrowest, across * scale))), k = wide / across, high = Math.round(down * k);
  if (!(wide * high > 0 && wide * high <= most)) return; // No paper at all, or too large to hold.
  const ctx = $.CGBitmapContextCreate(null, wide, high, 8, 4 * wide, $.CGColorSpaceCreateWithName($.kCGColorSpaceSRGB), $.kCGImageAlphaNoneSkipLast);
  $.CGContextSetRGBFillColor(ctx, 1, 1, 1, 1);
  $.CGContextFillRect(ctx, $.CGRectMake(0, 0, wide, high));
  $.CGContextScaleCTM(ctx, k, k);
  sheet.drawWithBoxToContext($.kPDFDisplayBoxCropBox, ctx);
  const out = $.NSFileHandle.fileHandleWithStandardOutput;
  out.writeData($([doc.pageCount, wide, high, k].join(" ") + "\\n").dataUsingEncoding($.NSUTF8StringEncoding));
  out.writeData($.NSData.dataWithBytesLength($.CGBitmapContextGetData(ctx), 4 * wide * high));
}`;

/**
 * The strips of page "page" from top to bottom, as PNG files in base64, and how many pages there are. No strips: the page is white.
 * "hard": what makes an AI guess digits there, a bad scan for example. An error with a count: only this page cannot be drawn, of so many.
 */
export async function drawPage(pdf: Uint8Array, page: number, { osascript, drawMs }: Pick<Options, "osascript" | "drawMs">, signal?: AbortSignal): Promise<{ pages: number; strips: string[]; hard?: "FAINT" | "VERY SMALL" }> {
  const sheet = await sheetOf(pdf, page), failed = () => new SaludError("pdf_broken", sheet.pages || undefined);
  const drawn = await new Promise<Buffer>((resolve, reject) => {
    // The error of a failed process holds its command and what it wrote, so only its name goes on.
    const child = execFile(osascript, ["-l", "JavaScript", "-e", DRAW, ...[page, sheet.turn, SCALE, NARROWEST, WIDEST, MOST_PIXELS, Math.ceil(drawMs / 1000) + 5].map(String)], { env: {}, cwd: "/", encoding: "buffer", timeout: drawMs, killSignal: "SIGKILL", maxBuffer: 4 * MOST_PIXELS + 100, signal }, (error, out) => (error ? reject(failed()) : resolve(out)));
    child.stdin?.on("error", () => {}).end(pdf); // It may end before it has read everything.
  });
  const start = drawn.indexOf("\n") + 1;
  const [pages, width, height, k] = drawn.toString("latin1", 0, start).split(" ").map(Number) as [number, number, number, number];
  if (!start || drawn.length !== start + 4 * width * height) throw failed();
  const pixels = drawn.subarray(start);
  // A page without words can hold drawn ones, of a size that nobody knows. A photo has its own size, whatever its paper is.
  const small = sheet.letters ? sheet.letters * k < LEAST : k < 1 && !sheet.photo;
  // A photo on paper of two metres is still a page of some 60 lines.
  const strips = cut(pixels, width, height, k < 1 ? width / 20 : SHARED * k).map(([from, to]) => png(pixels.subarray(4 * width * from, 4 * width * to), width).toString("base64"));
  return { pages, strips, ...(small ? { hard: "VERY SMALL" } : strips.length && isFaint(pixels, width, height) ? { hard: "FAINT" } : {}) };
}

/** Measured: a fifth of dark dots lies between scans that Claude copies well (from 0.25 on) and washed-out ones where it guesses (up to 0.17). Only the dots of letters count. */
function isFaint(pixels: Buffer, width: number, height: number): boolean {
  const many = width * height, light = new Uint16Array(many);
  for (let i = 0; i < many; i++) light[i] = pixels[4 * i]! + pixels[4 * i + 1]! + pixels[4 * i + 2]!;
  /** How many dots are darker than "limit", without those in a long row or column of such dots, or at its ragged side. */
  const count = (limit: number) => {
    const letters = new Uint8Array(many);
    for (let i = 0; i < many; i++) if (light[i]! < limit) letters[i] = 1;
    const leave = (first: number, step: number, end: number, aside: number) => { for (let i = 0, run = 0; i <= end; i++) if (i < end && light[first + i * step]! < limit) run++; else { if (run >= LONG) for (let k = i - run; k < i; k++) for (let side = -2; side <= 2; side++) letters[first + k * step + side * aside] = 0; run = 0; } };
    for (let y = 0; y < height; y++) leave(y * width, 1, width, width);
    for (let x = 0; x < width; x++) leave(x, width, height, 1);
    return letters.reduce((sum, one) => sum + one, 0);
  };
  const dark = count(390);
  return !dark || dark < 0.2 * count(600);
}

/** Where each strip begins and ends. White paper above and below the text is left out. */
function cut(pixels: Buffer, width: number, height: number, overlap: number): [number, number][] {
  const white = (y: number) => { for (let i = 4 * width * y; i < 4 * width * (y + 1); i++) if (pixels[i]! < 248 && i % 4 !== 3) return false; return true; };
  let top = 0, end = height;
  while (top < end && white(top)) top++;
  if (top === end) return [];
  while (white(end - 1)) end--;
  [top, end] = [Math.max(0, top - SQUARE), Math.min(height, end + SQUARE)];
  const most = Math.floor(SQUARES / Math.ceil(width / SQUARE)) * SQUARE, shared = Math.round(Math.min(overlap, most / 2));
  const many = Math.max(1, Math.ceil((end - top - shared) / (most - shared)));
  const high = Math.ceil((end - top + (many - 1) * shared) / many);
  return Array.from({ length: many }, (_, i) => { const from = Math.min(top + i * (high - shared), Math.max(top, end - high)); return [from, Math.min(end, from + high)]; });
}

/** A PNG with few steps of each colour, several times smaller than with all of them. A photograph or a scan gets fewer steps, or loses its colours: then black text keeps its contrast, but text of one colour on another can vanish. */
function png(pixels: Buffer, width: number): Buffer {
  let file: Buffer | undefined;
  for (const [steps, grey] of [[16, false], [6, false], [16, true]] as const) {
    const step = Uint8Array.from({ length: 256 }, (_, v) => Math.round((v * (steps - 1)) / 255));
    const places = new Int16Array(4096).fill(-1), palette: number[] = [], dots = new Uint8Array(pixels.length / 4);
    for (let i = 0; i < pixels.length && palette.length <= 768; i += 4) {
      let [r, g, b] = [step[pixels[i]!]!, step[pixels[i + 1]!]!, step[pixels[i + 2]!]!];
      if (grey) r = g = b = step[Math.round(0.3 * pixels[i]! + 0.59 * pixels[i + 1]! + 0.11 * pixels[i + 2]!)]!;
      const colour = (r << 8) | (g << 4) | b;
      if (places[colour] === -1) { places[colour] = palette.length / 3; palette.push(...[r, g, b].map((v) => (v * 255) / (steps - 1))); }
      dots[i / 4] = places[colour]!;
    }
    if (palette.length > 768) continue; // More than the 256 colours of a palette.
    const bits = palette.length > 48 ? 8 : 4, line = Math.ceil((width * bits) / 8) + 1, rows = Buffer.alloc((line * dots.length) / width);
    for (let i = 0; i < dots.length; i++) { const x = i % width; rows[line * Math.floor(i / width) + 1 + (bits === 8 ? x : x >> 1)]! |= bits === 8 || x % 2 ? dots[i]! : dots[i]! << 4; }
    const head = Buffer.alloc(13);
    head.writeUInt32BE(width);
    head.writeUInt32BE(dots.length / width, 4);
    head.set([bits, 3], 8);
    file = Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), chunk("IHDR", head), chunk("PLTE", Buffer.from(palette)), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
    if (file.length < LARGE) break;
  }
  return file!;
}

function chunk(name: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(name), data]), [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(data.length);
  sum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, sum]);
}
