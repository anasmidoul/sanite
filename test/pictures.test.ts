// The pages of a PDF as pictures, drawn by macOS itself.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { after, describe, test } from "node:test";
import { crc32, inflateSync } from "node:zlib";
import { PRODUCTION } from "../src/config.ts";
import { drawPage } from "../src/pictures.ts";
import { at, type Extra, pdf, picture, TABLE } from "./pdfs.ts";

const draw = (file: Buffer, page = 1, more: Partial<typeof PRODUCTION> = {}) => drawPage(file, page, { ...PRODUCTION, ...more });
const broken = { code: "pdf_broken" };

/** The colours of a PNG as the tool writes it, checked on the way. "count": how many dots are like that. */
function open(strip: string) {
  const file = Buffer.from(strip, "base64"), parts: Record<string, Buffer> = {};
  assert.equal(file.toString("latin1", 0, 8), "\x89PNG\r\n\x1a\n");
  for (let i = 8; i < file.length; ) { const n = file.readUInt32BE(i); assert.equal(file.readUInt32BE(i + 8 + n), crc32(file.subarray(i + 4, i + 8 + n))); parts[file.toString("latin1", i + 4, i + 8)] = file.subarray(i + 8, i + 8 + n); i += 12 + n; }
  const [width, height, bits] = [parts.IHDR!.readUInt32BE(0), parts.IHDR!.readUInt32BE(4), parts.IHDR![8]!];
  const rows = inflateSync(parts.IDAT!), line = Math.ceil((width * bits) / 8) + 1;
  assert.equal(rows.length, line * height);
  const dot = (x: number, y: number) => { const b = rows[line * y + 1 + (bits === 8 ? x : x >> 1)]!, i = bits === 8 ? b : x % 2 ? b & 15 : b >> 4; return [...parts.PLTE!.subarray(3 * i, 3 * i + 3)] as [number, number, number]; };
  const count = (like: (r: number, g: number, b: number) => boolean, fromY = 0, toY = height) => { let n = 0; for (let y = fromY; y < toY; y++) for (let x = 0; x < width; x++) if (like(...dot(x, y))) n++; return n; };
  return { width, height, dot, count };
}
const dark = (r: number, g: number, b: number) => r + g + b < 300;

/** The same file with other facts of its pages. */
const facts = (file: Buffer, change: string) => Buffer.from(file.toString("latin1").replace("/Rotate 0", change), "latin1");
const macos = (script: string, file: Buffer) => Buffer.from(execFileSync("/usr/bin/osascript", ["-l", "JavaScript", "-e", `ObjC.import("Quartz"); const doc = $.PDFDocument.alloc.initWithData($.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile); ${script}`], { input: file, encoding: "utf8" }), "base64");
const lock = (user: string) => macos(`doc.dataRepresentationWithOptions($({ PDFDocumentUserPasswordOption: "${user}", PDFDocumentOwnerPasswordOption: "zimbra" })).base64EncodedStringWithOptions(0).js`, pdf([TABLE]));

describe("the pages of a report as pictures", { concurrency: 2 }, () => {
  const folder = mkdtempSync(`${tmpdir()}/salud-pictures-`);
  after(() => rmSync(folder, { recursive: true }));
  /** A program in the place of osascript. */
  const program = (name: string, text: string) => { const path = `${folder}/${name}`; writeFileSync(path, `#!/bin/sh\n${text}\n`); chmodSync(path, 0o700); return path; };

  test("are white paper with the text of the page, small enough that no AI shrinks them", async () => {
    for (const paper of [[595, 842], [842, 595], [400, 500], [1200, 1700]] as [number, number][]) {
      const lines = Array.from({ length: 40 }, (_, i) => `BT /F1 6 Tf 20 ${20 + ((paper[1] - 40) * i) / 39} Td (Zimbrina 7,35) Tj ET\n`).join("");
      const { pages, strips } = await draw(pdf([lines], { paper }));
      assert.equal(pages, 1);
      for (const strip of strips) {
        const { width, height, dot, count } = open(strip);
        assert.ok(width >= 1540 && width <= 2576 && Math.ceil(width / 28) * Math.ceil(height / 28) <= 1568, `${paper}: ${width} x ${height}`);
        assert.deepEqual(dot(0, 0), [255, 255, 255]);
        assert.ok(count(dark) > 500);
      }
    }
  });

  test("lose no line where they are cut, and leave out only white paper", async () => {
    // Bars close to each other, each a little longer than the one before, so that every cut goes through one.
    const bars = Array.from({ length: 80 }, (_, i) => `40 ${842 - 30 - 9.5 * i} ${100 + 5 * i} 8 re f\n`).join("");
    const { strips } = await draw(pdf([bars]));
    assert.ok(strips.length > 1);
    const seen = strips.flatMap((strip) => {
      const { width, height, dot } = open(strip), long: number[] = [];
      for (let y = 0, from = -1; y < height; y++) {
        const black = dark(...dot(110, y));
        if (black && from < 0) from = y;
        if (!black && from >= 0) { if (from > 0 && y - from > 18) { let n = 0; for (let x = 0; x < width; x++) if (dark(...dot(x, y - 6))) n++; long.push(Math.round((n / width) * 119 - 20)); } from = -1; }
      }
      return long;
    });
    assert.deepEqual([...new Set(seen)], Array.from({ length: 80 }, (_, i) => i));
    assert.ok(seen.length < 80 + 4 * strips.length); // They share little.
    const [one, ...others] = (await draw(pdf([at(40, 400, "Zimbrina")]))).strips;
    assert.ok(!others.length && open(one!).height < 100);
    assert.deepEqual((await draw(pdf([""]))).strips, []);
  });

  test("show the page as a reader does: turned, cut to its frame, with what lies on top, and upright", async () => {
    const [plain] = (await draw(pdf([TABLE]))).strips;
    const upright: Record<number, string> = { 90: "0 1 -1 0 595 0 cm\n", 180: "-1 0 0 -1 595 842 cm\n", 270: "0 -1 1 0 0 842 cm\n" };
    for (const rotate of [90, 180, 270]) assert.deepEqual((await draw(pdf([TABLE], { rotate }))).strips, [plain], `${rotate}`); // Text that lies on its side for a reader is turned upright.
    // The table lies on its side on a page that is not turned.
    for (const [cm, paper] of [["0 1 -1 0 842 0 cm\n", [842, 595]], [upright[180]!, [595, 842]], ["0 -1 1 0 0 595 cm\n", [842, 595]]] as [string, [number, number]][]) {
      const { width, height } = open((await draw(pdf([cm + TABLE], { paper }))).strips[0]!);
      assert.deepEqual([width, height], [open(plain!).width, open(plain!).height], cm);
    }
    const framed = open((await draw(facts(pdf([TABLE]), "/CropBox[0 737 300 842]"))).strips[0]!);
    assert.ok(framed.width === 1540 && framed.height < 560 && framed.count(dark, framed.height - 10) === 0, `${framed.width} x ${framed.height}`);
    const onTop: Extra[] = [
      { annotation: "<</Type/Annot/Subtype/FreeText/Contents(Corregit: 8,35)/DA(/Helv 12 Tf 1 0 0 rg)/Rect[40 500 300 520]/F 4>>" },
      { annotation: "<</Type/Annot/Subtype/Widget/FT/Tx/T(a)/V(12,75 mg/dL)/DA(/Helv 10 Tf 1 0 0 rg)/Rect[40 500 300 520]/F 4>>", catalog: "/AcroForm<</Fields[4 0 R]/NeedAppearances true/DR<</Font<</Helv<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>/DA(/Helv 0 Tf 0 g)>>" },
    ];
    for (const extra of onTop) assert.ok((await draw(pdf([TABLE], extra))).strips.some((s) => open(s).count((r, g) => r > 200 && g < 100) > 100), extra.annotation);
  });

  test("keep the text dark on a scan full of noise, in a file that an answer can hold", async () => {
    let seed = 7;
    const noise = Buffer.from(Array.from({ length: 3 * 600 * 800 }, () => { seed = (seed * 1103515245 + 12345) % 2 ** 31; return 200 + (seed >> 16) % 56; })).toString("latin1");
    const file = pdf([`q 595 0 0 842 0 0 cm /Scan Do Q\n${TABLE}`], { objects: [`<</Type/XObject/Subtype/Image/Width 600/Height 800/ColorSpace/DeviceRGB/BitsPerComponent 8/Length ${noise.length}>>stream\n${noise}\nendstream`] });
    const { strips } = await draw(Buffer.from(file.toString("latin1").replace("/Im 3 0 R", "/Im 3 0 R/Scan 8 0 R").replace(/startxref[^]*/, ""), "latin1"));
    assert.equal(strips.length, 3);
    assert.ok(strips.join("").length < 1_000_000, `${strips.join("").length}`);
    const plain = await draw(pdf([TABLE])), clean = open(plain.strips[0]!).count(dark);
    assert.deepEqual([plain.faint, (await draw(pdf([`.7 g ${TABLE}`]))).faint], [false, true]);
    assert.ok(open(strips[0]!).count(dark) > 0.9 * clean);
  });

  test("need no password if a reader needs none, and say so if there is one, or no page", async () => {
    const [plain] = (await draw(pdf([TABLE]))).strips;
    const open = lock("");
    assert.ok(open.includes("/Encrypt"));
    assert.deepEqual((await draw(open)).strips, [plain]);
    for (const file of [lock("secret"), Buffer.from("%PDF-1.4 trencat"), Buffer.alloc(0), pdf([TABLE]).subarray(0, 1500), pdf([TABLE], { paper: [0, 0] }), pdf([TABLE], { paper: [10, 14400] }), pdf([TABLE], { paper: [14400, 14400] })]) await assert.rejects(draw(file), broken);
    await assert.rejects(draw(pdf([TABLE]), 2), broken);
    assert.equal((await draw(pdf(Array.from({ length: 200 }, () => TABLE)), 200)).pages, 200);
  });

  test("write nothing to disk, and stop when macOS fails, hangs or stops halfway", async () => {
    // A process that tries to write to a file, or to reach the network, dies at once.
    const closed = program("closed", `exec /usr/bin/sandbox-exec -p '(version 1)(allow default)(deny network* (with send-signal SIGKILL))(deny file-write* (with send-signal SIGKILL))(allow file-write* (subpath "/dev"))' /usr/bin/osascript "$@"`);
    assert.deepEqual(await draw(pdf([TABLE + picture(0, 300, 200, 200)]), 1, { osascript: closed }), await draw(pdf([TABLE + picture(0, 300, 200, 200)])));
    const environment = program("environment", `[ "$(/usr/bin/env | /usr/bin/grep -vcE '^(PWD|SHLVL|_)=')" = 0 ] || exit 1; exec /usr/bin/osascript "$@"`);
    process.env.SALUD_SECRET = "x";
    assert.equal((await draw(pdf([TABLE]), 1, { osascript: environment })).pages, 1);
    for (const [name, text] of [["fails", "echo Secret >&2; exit 1"], ["dies", "kill -9 $$"], ["silent", "cat >/dev/null"], ["half", 'cat >/dev/null; echo "1 1547 2189"; echo 123'], ["wrong", "cat >/dev/null; echo Secret"]])
      await assert.rejects(draw(pdf([TABLE]), 1, { osascript: program(name!, text!) }), (e: Error) => (assert.deepEqual({ ...e, message: e.message }, { code: "pdf_broken", count: undefined, seen: undefined, message: "pdf_broken" }), true));
    await assert.rejects(draw(pdf([TABLE]), 1, { osascript: `${folder}/none` }), broken);
    const began = Date.now();
    await assert.rejects(draw(pdf([Array(400_000).fill("0 0 595 842 re f 1 1 594 841 re S").join("\n")]), 1, { drawMs: 1_500 }), broken);
    assert.ok(Date.now() - began < 10_000);
  });
});
