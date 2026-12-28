import { execFile } from "node:child_process";
import { crc32, deflateSync } from "node:zlib";
import type { Options } from "./config.ts";
import { SaludError } from "./errors.ts";
import { turnOf } from "./pdf.ts";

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
/** Bytes of one picture. Above that it is no text on plain paper, and is drawn with fewer colours. */
const LARGE = 100_000;
const MOST_PIXELS = 40_000_000;

/** Writes "pages width height" and then the pixels, or nothing if the file is locked, damaged or has no such page. */
const DRAW = `ObjC.import("Quartz"); ObjC.import("CoreGraphics");
function run([page, turn, scale, narrowest, widest, most]) {
  const doc = $.PDFDocument.alloc.initWithData($.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile);
  if (doc.isNil() || doc.isLocked) return;
  const sheet = doc.pageAtIndex(page - 1), { width: w, height: h } = sheet.boundsForBox($.kPDFDisplayBoxCropBox).size;
  sheet.rotation = (+sheet.rotation + +turn) % 360;
  const [across, down] = sheet.rotation % 180 ? [h, w] : [w, h];
  const wide = Math.round(Math.min(widest, Math.max(narrowest, across * scale))), k = wide / across, high = Math.round(down * k);
  if (!(k >= 1 && wide * high > 0 && wide * high <= most)) return; // Too small to read, too large to hold, or no paper at all.
  const ctx = $.CGBitmapContextCreate(null, wide, high, 8, 4 * wide, $.CGColorSpaceCreateWithName($.kCGColorSpaceSRGB), $.kCGImageAlphaNoneSkipLast);
  $.CGContextSetRGBFillColor(ctx, 1, 1, 1, 1);
  $.CGContextFillRect(ctx, $.CGRectMake(0, 0, wide, high));
  $.CGContextScaleCTM(ctx, k, k);
  sheet.drawWithBoxToContext($.kPDFDisplayBoxCropBox, ctx);
  const out = $.NSFileHandle.fileHandleWithStandardOutput;
  out.writeData($([doc.pageCount, wide, high].join(" ") + "\\n").dataUsingEncoding($.NSUTF8StringEncoding));
  out.writeData($.NSData.dataWithBytesLength($.CGBitmapContextGetData(ctx), 4 * wide * high));
}`;

/** The strips of page "page" from top to bottom, as PNG files in base64, and how many pages there are. No strips: the page is white. "faint": a bad scan, for example, where an AI guesses digits. */
export async function drawPage(pdf: Uint8Array, page: number, { osascript, drawMs }: Pick<Options, "osascript" | "drawMs">): Promise<{ pages: number; strips: string[]; faint: boolean }> {
  const turn = await turnOf(pdf, page);
  const drawn = await new Promise<Buffer>((resolve, reject) => {
    // The error of a failed process holds its command and what it wrote, so only its name goes on.
    const child = execFile(osascript, ["-l", "JavaScript", "-e", DRAW, ...[page, turn, SCALE, NARROWEST, WIDEST, MOST_PIXELS].map(String)], { env: {}, cwd: "/", encoding: "buffer", timeout: drawMs, killSignal: "SIGKILL", maxBuffer: 4 * MOST_PIXELS + 100 }, (error, out) => (error ? reject(new SaludError("pdf_broken")) : resolve(out)));
    child.stdin!.on("error", () => {}).end(pdf); // It may end before it has read everything.
  });
  const start = drawn.indexOf("\n") + 1;
  const [pages, width, height] = drawn.toString("latin1", 0, start).split(" ").map(Number) as [number, number, number];
  if (!start || drawn.length !== start + 4 * width * height) throw new SaludError("pdf_broken");
  const pixels = drawn.subarray(start);
  let ink = 0, dark = 0;
  for (let i = 0; i < pixels.length; i += 4) { const light = pixels[i]! + pixels[i + 1]! + pixels[i + 2]!; if (light < 600) ink++; if (light < 390) dark++; }
  // Measured: a fifth lies between scans that Claude copies well (from 0.25 on) and washed-out ones where it guesses (up to 0.17).
  return { pages, faint: dark < 0.2 * ink, strips: cut(pixels, width, height).map(([from, to]) => png(pixels.subarray(4 * width * from, 4 * width * to), width).toString("base64")) };
}

/** Where each strip begins and ends. White paper above and below the text is left out. */
function cut(pixels: Buffer, width: number, height: number): [number, number][] {
  const white = (y: number) => { for (let i = 4 * width * y; i < 4 * width * (y + 1); i++) if (pixels[i]! < 248 && i % 4 !== 3) return false; return true; };
  let top = 0, end = height;
  while (top < end && white(top)) top++;
  if (top === end) return [];
  while (white(end - 1)) end--;
  [top, end] = [Math.max(0, top - SQUARE), Math.min(height, end + SQUARE)];
  const most = Math.floor(SQUARES / Math.ceil(width / SQUARE)) * SQUARE, shared = Math.round(SHARED * SCALE);
  const many = Math.max(1, Math.ceil((end - top - shared) / (most - shared)));
  const high = Math.ceil((end - top + (many - 1) * shared) / many);
  return Array.from({ length: many }, (_, i) => { const from = Math.min(top + i * (high - shared), Math.max(top, end - high)); return [from, Math.min(end, from + high)]; });
}

/** A PNG with few steps of each colour, several times smaller than with all of them. A photograph or a scan gets fewer steps, or loses its colours, but text never loses its contrast. */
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
