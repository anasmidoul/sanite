// The pages of a PDF as pictures, drawn by macOS itself, or by pdftoppm on Linux. SANITE_TEST_PDFTOPPM=<its path> tries that one on a Mac.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { after, describe, test } from "node:test";
import { crc32, inflateSync } from "node:zlib";
import { PRODUCTION } from "../src/config.ts";
import { drawPage } from "../src/pictures.ts";
import { sleep, until } from "./harness.ts";
import { at, type Extra, pdf, picture, TABLE } from "./pdfs.ts";

const poppler = PRODUCTION.pdftoppm ?? process.env.SANITE_TEST_PDFTOPPM, drawer = poppler || PRODUCTION.osascript;
const draw = (file: Buffer, page = 1, { by, ...more }: { by?: string; drawMs?: number } = {}, signal?: AbortSignal) => drawPage(file, page, { ...PRODUCTION, ...(poppler ? { pdftoppm: by ?? poppler } : { osascript: by ?? PRODUCTION.osascript }), ...more }, signal);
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
/** Whether two strips show the same. A Mac draws exactly the same dots, but pdftoppm rounds the edges of letters in another way if the page is turned. */
function alike(a: string[], b: string[], what?: string) {
  if (!poppler) return assert.deepEqual(a, b, what);
  assert.equal(a.length, b.length);
  for (const [i, strip] of a.entries()) { const [one, other] = [open(strip), open(b[i]!)]; assert.equal(one.width, other.width, what); assert.ok(Math.abs(one.height - other.height) < 4 && Math.abs(one.count(dark) / other.count(dark) - 1) < 0.05, `${what}: ${one.height} ${other.height} ${one.count(dark)} ${other.count(dark)}`); }
}
const dark = (r: number, g: number, b: number) => r + g + b < 300;

/** The same file with other facts of its pages. */
const facts = (file: Buffer, change: string) => Buffer.from(file.toString("latin1").replace("/Rotate 0", change), "latin1");
/** The table of the tests, as macOS locks it: "locked-open" needs no password to be read, and "locked" does. */
const locked = (name: string) => readFileSync(new URL(`${name}.pdf`, import.meta.url));

describe("the pages of a report as pictures", { concurrency: 2 }, () => {
  const folder = mkdtempSync(`${tmpdir()}/sanite-pictures-`);
  after(() => rmSync(folder, { recursive: true }));
  /** A program in the place of the one that draws. */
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
    // Bars close to each other, each a little longer than the one before, so that every cut goes through one. On ordinary paper, on a till receipt, and on paper of two metres with print as large.
    for (const [wide, tall, big] of [[595, 842, 1], [120, 842, 1], [4500, 6000, 6000 / 842]] as const) {
      const bars = Array.from({ length: 80 }, (_, i) => `${0.067 * wide} ${tall - (30 + 9.5 * i) * big} ${(0.168 + 0.0084 * i) * wide} ${8 * big} re f\n`).join("");
      const { strips } = await draw(pdf([bars], { paper: [wide, tall] }));
      assert.ok(strips.length > 1);
      const seen = strips.flatMap((strip) => {
        const { width, height, dot } = open(strip), long: number[] = [], bar = (8 * big * width) / wide;
        for (let y = 0, from = -1; y < height; y++) {
          const black = dark(...dot(110, y)) || dark(...dot(Math.round(0.1 * width), y));
          if (black && from < 0) from = y;
          if (!black && from >= 0) { if (from > 0 && y - from > 0.88 * bar) { let n = 0; for (let x = 0; x < width; x++) if (dark(...dot(x, y - Math.round(bar / 3)))) n++; long.push(Math.round((n / width - 0.168) / 0.0084)); } from = -1; }
        }
        return long;
      });
      assert.deepEqual([...new Set(seen)], Array.from({ length: 80 }, (_, i) => i), `${wide}`);
      assert.ok(seen.length < 80 + (wide > 200 ? 4 : 9) * strips.length); // They share little.
    }
    const [one, ...others] = (await draw(pdf([at(40, 400, "Zimbrina")]))).strips;
    assert.ok(!others.length && open(one!).height < 100);
    assert.deepEqual((await draw(pdf([""]))).strips, []);
  });

  test("show the page as a reader does: turned, cut to its frame, with what lies on top, and upright", async () => {
    const [plain] = (await draw(pdf([TABLE]))).strips;
    const upright: Record<number, string> = { 90: "0 1 -1 0 595 0 cm\n", 180: "-1 0 0 -1 595 842 cm\n", 270: "0 -1 1 0 0 842 cm\n" };
    for (const rotate of [90, 180, 270]) alike((await draw(pdf([TABLE], { rotate }))).strips, [plain!], `${rotate}`); // Text that lies on its side for a reader is turned upright.
    // The table lies on its side on a page that is not turned.
    for (const [cm, paper] of [["0 1 -1 0 842 0 cm\n", [842, 595]], [upright[180]!, [595, 842]], ["0 -1 1 0 0 595 cm\n", [842, 595]]] as [string, [number, number]][]) {
      const { width, height } = open((await draw(pdf([cm + TABLE], { paper }))).strips[0]!);
      assert.ok(width === open(plain!).width && Math.abs(height - open(plain!).height) < 4, cm);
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
    const clean = open((await draw(pdf([TABLE]))).strips[0]!).count(dark);
    assert.ok(open(strips[0]!).count(dark) > 0.9 * clean);
  });

  test("say when the print is faint, also beside the black edge of a scan, and not when it is dark", async () => {
    for (const [what, black] of Object.entries({ nothing: "", edge: "0 0 12 842 re f ", "slanted edge": "0 0 m 14 0 l 2 842 l 0 842 l f ", logo: "300 600 200 60 re f ", table: `.5 w 40 640 500 100 re S 240 640 m 240 740 l S ${Array.from({ length: 9 }, (_, i) => `40 ${100 + 40 * i} m 555 ${100 + 40 * i} l S `).join("")}` })) {
      const found = await Promise.all([0, 0.4, 0.6, 0.7, 0.8, 0.9].map(async (grey) => (await draw(pdf([`0 g 0 G ${black}${grey} g ${TABLE}`]))).hard));
      assert.deepEqual(found, [undefined, undefined, "FAINT", "FAINT", "FAINT", "FAINT"], what);
    }
  });

  test("of paper of any size are drawn, and say so when the letters come out too small", async () => {
    const hard = async (page: string, paper: [number, number]) => (await draw(pdf([page], { paper }))).hard;
    assert.equal(await hard(TABLE, [5000, 3000]), "VERY SMALL");
    assert.equal(await hard(TABLE, [14400, 14400]), "VERY SMALL");
    assert.equal(await hard(`4 0 0 4 0 0 cm ${TABLE}`, [3200, 3400]), undefined); // As large as its paper.
    assert.equal(await hard("0 0 9 700 re f 0 0 700 9 re f\n", [3024, 4032]), "VERY SMALL"); // Letters drawn as shapes, of a size that nobody knows.
    // A photo of a phone, a point for each of its dots.
    const dots = Array.from({ length: 300 * 400 }, (_, i) => ((i * 7919) % 11 < 2 ? "\x20" : "\xe6")).join("");
    const photo = await draw(Buffer.from(pdf(["q 3024 0 0 4032 0 0 cm /Im Do Q\n"], { paper: [3024, 4032], objects: [`<</Type/XObject/Subtype/Image/Width 300/Height 400/ColorSpace/DeviceGray/BitsPerComponent 8/Length ${dots.length}>>stream\n${dots}\nendstream`] }).toString("latin1").replace("/Im 3 0 R", "/Im 8 0 R"), "latin1"));
    assert.deepEqual([photo.hard, photo.strips.length > 1, open(photo.strips[0]!).width], [undefined, true, 2576]);
  });

  test("need no password if a reader needs none, and say so if there is one, or no page", async () => {
    const [plain] = (await draw(pdf([TABLE]))).strips;
    const open = locked("locked-open");
    assert.ok(open.includes("/Encrypt"));
    assert.deepEqual((await draw(open)).strips, [plain]);
    for (const file of [locked("locked"), Buffer.from("%PDF-1.4 trencat"), Buffer.alloc(0), pdf([TABLE]).subarray(0, 1500), ...(poppler ? [] : [pdf([TABLE], { paper: [0, 0] })]), pdf([TABLE], { paper: [10, 14400] })]) // Poppler takes ordinary paper if there is none.
      await assert.rejects(draw(file), broken);
    await assert.rejects(draw(pdf([TABLE, TABLE], { paper: [10, 14400] })), { ...broken, count: 2 }); // Only this page, of so many.
    await assert.rejects(draw(pdf([TABLE]), 2), broken);
    assert.equal((await draw(pdf(Array.from({ length: 200 }, () => TABLE)), 200)).pages, 200);
  });

  test("write nothing to disk, and stop when macOS fails, hangs or stops halfway", async () => {
    // A process that tries to write to a file, or to reach the network, dies at once.
    const closed = program("closed", `exec /usr/bin/sandbox-exec -p '(version 1)(allow default)(deny network* (with send-signal SIGKILL))(deny file-write* (with send-signal SIGKILL))(allow file-write* (subpath "/dev"))' ${drawer} "$@"`);
    if (process.platform === "darwin") assert.deepEqual(await draw(pdf([TABLE + picture(0, 300, 200, 200)]), 1, { by: closed }), await draw(pdf([TABLE + picture(0, 300, 200, 200)])));
    const environment = program("environment", `[ "$(/usr/bin/env | grep -vcE '^(PWD|SHLVL|_)=')" = 0 ] || exit 1; exec ${drawer} "$@"`);
    process.env.SANITE_SECRET = "x";
    assert.equal((await draw(pdf([TABLE]), 1, { by: environment })).pages, 1);
    for (const [name, text] of [["fails", "echo Secret >&2; exit 1"], ["dies", "kill -9 $$"], ["silent", "cat >/dev/null"], ["half", 'cat >/dev/null; echo "1 1547 2189 2.6"; echo 123'], ["wrong", "cat >/dev/null; echo Secret"]])
      await assert.rejects(draw(pdf([TABLE]), 1, { by: program(name!, text!) }), (e: Error) => (assert.deepEqual({ ...e, message: e.message }, { code: "pdf_broken", count: 1, seen: undefined, message: "pdf_broken" }), true));
    await assert.rejects(draw(pdf([TABLE]), 1, { by: `${folder}/none` }), broken);
    const began = Date.now();
    await assert.rejects(draw(pdf([Array(400_000).fill("0 0 595 842 re f 1 1 594 841 re S").join("\n")]), 1, { drawMs: 1_500 }), broken);
    assert.ok(Date.now() - began < 10_000);
  });

  test("leave no process behind: not after a cancelled request, and not after this one was killed", async () => {
    const slow = `pdf(["0 0 595 842 re f 1 1 594 841 re S ".repeat(400_000)], { squeeze: (d) => d })`;
    const running = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
    const drawing = (parent: number) => execFileSync("/bin/ps", ["-axo", "pid=,ppid=,comm="], { encoding: "utf8" }).split("\n").map((l) => l.trim().split(/\s+/)).filter(([, of, name]) => Number(of) === parent && name!.endsWith(poppler ? "pdftoppm" : "osascript")).map(([pid]) => Number(pid));
    const hangs = program("hangs", "exec sleep 60"), stop = new AbortController(), began = Date.now();
    setTimeout(() => stop.abort(), 1_000);
    await assert.rejects(draw(pdf([TABLE]), 1, { by: hangs }, stop.signal), broken);
    assert.ok(Date.now() - began < 5_000);
    const code = `const { pdf } = await import(${JSON.stringify(new URL("pdfs.ts", import.meta.url).href)}); const { drawPage } = await import(${JSON.stringify(new URL("../src/pictures.ts", import.meta.url).href)}); await drawPage(${slow}, 1, { ${poppler ? "pdftoppm" : "osascript"}: ${JSON.stringify(drawer)}, drawMs: 3_000 });`;
    const server = spawn(process.execPath, ["--input-type=module-typescript", "-e", code], { stdio: "ignore" });
    let left: number[] = [];
    await until(() => (left = drawing(server.pid!)).length > 0, 20_000);
    await sleep(1_500); // It has read the file.
    server.kill("SIGKILL");
    await sleep(500);
    assert.ok(running(left[0]!), "it must still be drawing now, or this proves nothing");
    await until(() => !running(left[0]!), 12_000);
  });
});
