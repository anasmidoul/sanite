import assert from "node:assert/strict";
import { test } from "node:test";
import { SaludError } from "../src/errors.ts";
import { layOut, readPdf } from "../src/pdf.ts";
import { at, type Extra, pdf, picture, row, TABLE } from "./pdfs.ts";

const read = (pages: string[], extra?: Extra) => readPdf(new Uint8Array(pdf(pages, extra)));
const refused = (code: string, data: Promise<unknown>) => assert.rejects(data, (e: unknown) => e instanceof SaludError && e.code === code);

test("a table keeps each value beside its name, unit and range, exactly as written", async () => {
  const [page] = await read([TABLE]);
  assert.deepEqual(page!.lines, [
    "Informe d'anàlisi zimbrològica", "",
    "Prova            Resultat  Unitats  Valors de referència",
    "Zimbrina         * 7,35    mg/dL    4,10 - 6,20",
    "Fluxbanat total  < 0,5     mmol/L   < 1,0",
    "Quillofília      120                80 - 140", // No unit in the report, so none here.
    "Nyxòcits         4,21      x10¹²/L  3,80 - 5,10",
  ]);
  assert.deepEqual([page!.width, page!.pictures, page!.sideways], [56, 0, []]);
});

test("several pages, a logo, a turned page, text printed twice and text along the margin", async () => {
  const pages = await read([TABLE, at(40, 60, "Segona pàgina"), ""]);
  assert.deepEqual(pages.map((p) => p.lines.length), [7, 1, 0]);
  assert.equal((await read([TABLE + picture(400, 20, 100, 40)]))[0]!.pictures, 1);
  assert.equal((await read([TABLE + at(40.4, 116, "Zimbrina")]))[0]!.lines[3], pages[0]!.lines[3]);
  assert.deepEqual((await read([TABLE + "BT /F1 8 Tf 0 1 -1 0 20 300 Tm (Registre 44) Tj ET\n"]))[0]!.sideways, ["Registre 44"]);
  const turned = await read(["BT /F1 10 Tf 0 1 -1 0 100 50 Tm (Zimbrina 7,35) Tj ET\n"], { rotate: 90 });
  assert.deepEqual(turned[0]!.lines, ["Zimbrina 7,35"]);
});

test("a result never lands under the heading of another column", async () => {
  // Numbers set to the right, a long name, and an empty "Anterior".
  const [page] = await read([row(100, "Prova", "Resultat", "Anterior") + at(270, 116, "4,21") + row(116, "Nyxòcits") + row(132, "Un nom de prova inventat força llarg") + at(275, 132, "0,5") + at(350, 132, "1.120")]);
  const [head, first, second] = page!.lines;
  const before = head!.indexOf("Anterior");
  assert.ok(first!.length <= before && first!.endsWith("4,21"), page!.lines.join("\n"));
  assert.ok(second!.indexOf("0,5") + 3 < before && second!.indexOf("1.120") >= before, page!.lines.join("\n"));
});

test("a value between two rows, text over text, or hidden text makes the report unreadable", async () => {
  await refused("pdf_unclear", read([row(100, "Zimbrina de nom", "", "mg/dL") + row(112, "molt llarg") + at(250, 106, "7,35")]));
  await refused("pdf_unclear", read([row(100, "Zimbrina de nom", "", "mg/dL") + row(112, "molt llarg") + at(250, 104.3, "7,35")]));
  await refused("pdf_unclear", read([TABLE + at(252, 132, "9,99")]));
  await refused("pdf_unclear", read([TABLE + `3 Tr ${at(40, 300, "9,99")}`]));
  await refused("pdf_unclear", read([TABLE], { annotation: "<</Type/Annot/Subtype/Widget/FT/Tx/T(a)/V(7,35)/Rect[0 0 10 10]>>" }));
  // Slightly off its row, with no other row near: no doubt.
  assert.deepEqual(layOut([{ s: "A", x: 0, end: 5, y: 100, h: 10 }, { s: "1", x: 50, end: 55, y: 104, h: 10 }, { s: "B", x: 0, end: 5, y: 116, h: 10 }]).lines, ["A  1", "B"]);
});

test("characters that the file does not name are never guessed", async () => {
  await refused("pdf_unclear", read([TABLE + at(40, 300, "\x001\x002", 10, "F2")]));
  await refused("pdf_unclear", read([TABLE + at(250, 180, "7", 10, "F3")]));
});

test("scanned pages, damaged files and other files are told apart from an empty report", async () => {
  await refused("pdf_picture", read([picture(0, 0, 595, 842)]));
  await refused("pdf_picture", read([TABLE, picture(0, 0, 595, 842)]));
  await refused("pdf_picture", read([TABLE + picture(0, 300, 595, 500)]));
  await refused("pdf_picture", read([Array.from({ length: 20 }, (_, i) => picture(0, i * 42, 595, 42)).join("")]));
  await refused("pdf_unclear", read([`${picture(0, 0, 595, 842)}3 Tr ${TABLE}`]));
  await refused("pdf_broken", readPdf(new Uint8Array(pdf([TABLE]).subarray(0, 900))));
  await refused("pdf_broken", readPdf(new Uint8Array(Buffer.from("hola"))));
});

test("a minus sign is never lost, and a raised number never joins the one before it", async () => {
  const map = "/CIDInit /ProcSet findresource begin begincmap 1 begincodespacerange <00> <ff> endcodespacerange 2 beginbfrange <20> <2c> <0020> <2e> <7e> <002e> endbfrange 1 beginbfchar <2d> <00ad> endbfchar endcmap end";
  const soft = { fonts: { F4: "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/ToUnicode 8 0 R>>" }, objects: [`<</Length ${map.length}>>stream\n${map}\nendstream`] };
  assert.deepEqual((await read([at(40, 100, "Exces -2,5 70-110", 10, "F4")], soft))[0]!.lines, ["Exces -2,5 70-110"]);
  for (const size of [6, 8.5, 9]) assert.deepEqual((await read([at(40, 100, "x10") + at(56.4, 96.5, "9", size) + at(56.6 + 0.556 * size, 100, "/L")]))[0]!.lines, ["x10⁹/L"]);
  await refused("pdf_unclear", read(["BT /F1 10 Tf 40 700 Td (x10) Tj 4 Ts (9) Tj 0 Ts (/L) Tj ET\n"]));
  await refused("pdf_unclear", read(["BT /F1 1 Tf 10 0 0 10 40 700 Tm (x10) Tj 10 0 0 10 56.7 702 Tm (9) Tj ET\n"]));
});

test("symbols that only look like letters to the file, and fonts that cannot be loaded, make it unreadable", async () => {
  for (const name of ["Symbol", "Wingdings"]) await refused("pdf_unclear", read([TABLE + at(330, 180, "m", 10, "F4")], { fonts: { F4: `<</Type/Font/Subtype/TrueType/BaseFont/${name}/Encoding/WinAnsiEncoding>>` } }));
  assert.deepEqual((await read([at(40, 100, "m", 10, "F4") + at(45.8, 100, "g/L")], { fonts: { F4: "<</Type/Font/Subtype/Type1/BaseFont/Symbol>>" } }))[0]!.lines, ["\u00b5g/L"]);
  await refused("pdf_unclear", read([TABLE + at(330, 180, "3", 10, "F4")], { fonts: { F4: "<</Type/Font/Subtype/Type1/BaseFont/Wingdings/Encoding/WinAnsiEncoding>>" } }));
  await refused("pdf_broken", read([TABLE + at(250, 180, "1,20", 10, "F9")]));
});

test("half a report is not a report", async () => {
  const long = TABLE.repeat(1) + Array.from({ length: 30 }, (_, i) => row(200 + 14 * i, `Prova ${i}`, `${i * 7},${i}`, "g/L")).join("");
  assert.equal((await read([long], { squeeze: (d) => d }))[0]!.lines.at(-1), "Prova 29         203,29    g/L");
  await refused("pdf_broken", read([long], { squeeze: (d) => d.subarray(0, 0.6 * d.length) }));
  // A corrected version was added at the end, and the end is missing.
  await refused("pdf_broken", readPdf(new Uint8Array(Buffer.concat([pdf([TABLE]), Buffer.from("\n7 0 o")]))));
  await refused("pdf_broken", read([TABLE], { part: "99 0 R" })); // A page in two parts, one of them missing.
});

test("close columns stay two columns", async () => {
  const head = row(100, "Prova") + at(198.4, 100, "Resultat") + at(260, 100, "Anterior") + at(320, 100, "Unitats");
  const lines = (await read([head + at(40, 116, "Anticossos antizimbrina IgG (CLIA)") + at(198.4, 116, "Negatiu") + row(132, "Zimbrina") + at(198.4, 132, "12") + at(260, 132, "14") + at(320, 132, "g/L")]))[0]!.lines;
  const [lone] = await read([row(100, "Prova", "Resultat") + at(250, 116, "Negatiu, repetit i confirmat")]);
  assert.equal(lone!.width, lone!.lines[1]!.length); // So that the terminal is wide enough for it.
  assert.equal(lines[1]!.indexOf("Negatiu"), lines[0]!.indexOf("Resultat"), lines.join("\n"));
  for (const two of [at(200, 100, "12") + at(216, 100, "345"), "BT /F1 10 Tf 200 700 Td [(12) -500 (345)] TJ ET\n"]) assert.match((await read([two]))[0]!.lines[0]!, /^12 {2,}345$/);
});

test("a table turned on its side keeps its rows", async () => {
  const side = (x: number, y: number, s: string) => `BT /F1 10 Tf 0 1 -1 0 ${y} ${x} Tm (${s}) Tj ET\n`;
  const [page] = await read([at(40, 60, "Pag 2") + side(40, 100, "Zimbrina") + side(250, 100, "7,35") + side(330, 100, "mg/dL") + side(40, 116, "Altra") + side(330, 116, "g/L")]);
  assert.deepEqual([page!.lines, page!.sideways], [["Pag 2"], ["Zimbrina  7,35  mg/dL", "Altra           g/L"]]);
});

test("what the reader sees must be what is printed", async () => {
  const mark = (kind: string) => ({ annotation: `<</Type/Annot/Subtype/${kind}/Rect[0 0 90 90]/Contents(ANULLAT)>>` });
  for (const kind of ["Stamp", "StrikeOut", "Ink", "FreeText", "Text"]) await refused("pdf_unclear", read([TABLE], mark(kind)));
  assert.equal((await read([TABLE], mark("Link")))[0]!.lines.length, 7);
  await refused("pdf_unclear", read([TABLE + "1 w 251 729 m 281 729 l S\n"])); // A line through 7,35.
  assert.equal((await read([TABLE + "1 w 40 722 m 500 722 l S\n"]))[0]!.lines.length, 7); // One under it.
  await refused("pdf_unclear", read([`${TABLE}/G gs ${at(250, 180, "9,99")}`], { resources: "/ExtGState<</G<</ca 0>>>>" }));
  await refused("pdf_unclear", read([`${TABLE}/OC /L BDC ${at(250, 180, "9,99")}EMC\n`], { resources: "/Properties<</L 8 0 R>>", catalog: "/OCProperties<</OCGs[8 0 R]/D<</OFF[8 0 R]/Order[8 0 R]>>>>", objects: ["<</Type/OCG/Name(x)>>"] }));
  await refused("pdf_picture", read([`${TABLE}/Pattern cs /P scn 0 0 595 600 re f\n`], { resources: "/Pattern<</P 8 0 R>>", objects: ["<</Type/Pattern/PatternType 1/PaintType 1/TilingType 1/BBox[0 0 9 9]/XStep 9/YStep 9/Resources<<>>/Length 11>>stream\n0 0 5 5 re f\nendstream"] }));
});

test("numbers of two cells never become one number", async () => {
  const head = row(100, "Prova", "Resultat", "Unitats", "Valors") + row(116, "Zimbrina", "9", "g/L", "1 - 5");
  await refused("pdf_unclear", read([head + at(174.4, 132, "Factor inventat 1") + at(250, 132, "12") + at(330, 132, "g/L")])); // A long name against its value.
  await refused("pdf_unclear", read([at(414.4, 116, "7") + at(420, 116, "1 - 9") + at(420, 132, "3 - 9") + at(408.9, 148, "12")])); // Right-aligned against left-aligned.
  const cells = at(414.4, 116, "7") + at(450, 116, "g/L") + at(40, 132, "Flux") + at(420, 132, "10");
  await refused("pdf_unclear", read([cells + at(408.9, 148, "12") + at(420, 148, "15")])); // The same with bare numbers.
  await refused("pdf_unclear", read([head + at(170, 132, "Factor inventat 1") + at(245.4, 132, "10") + at(239.84, 148, "120") + at(250.94, 164, "7")])); // Against a right-aligned value.
  await refused("pdf_unclear", read([`${at(40, 116, "7") + at(46, 116, "1 - 9")}1 w 45.8 720 m 45.8 735 l S\n`])); // Only a line between them.
  await refused("pdf_unclear", read([at(40, 116, "3,5") + at(54, 116, "1", 6)])); // A small note mark, not raised.
  assert.deepEqual((await read([at(40, 116, "1") + at(45.3, 116, "10") + at(40, 132, "7")]))[0]!.lines, ["110", "7"]); // One number in two pieces.
});

test("raised and lowered signs keep their place, also after a space or each other", async () => {
  assert.deepEqual((await read([at(40, 100, "2,3 x 10") + at(79.5, 96.5, "5", 6)]))[0]!.lines, ["2,3 x 10⁵"]);
  const other = at(54, 116, "7", 7); // Another row, close by.
  assert.deepEqual((await read([other + at(40, 100, "SO") + at(54.6, 102, "4", 7) + at(58.6, 96.5, "2-", 7)]))[0]!.lines[0], "SO₄²⁻");
  const [page] = await read([at(40, 100, "HCO") + at(62.3, 102, "3", 8.5) + at(67.1, 96.5, "-", 8.5) + at(40, 116, "SO") + at(54.5, 118, "4", 8.5) + at(59.3, 112.5, "2", 8.5)]);
  assert.deepEqual(page!.lines, ["HCO₃⁻", "SO₄²"]);
});

test("every kind of crossing-out makes the report unreadable, and table lines do not", async () => {
  const strikes = ["1 w 251 729 m 281 729 l 40 600 m 500 600 l S", "1 w 251 722 m 281 734 l S", "251 727.5 30 3 re f", "1 w 251 729 m 254 729 l S 256 729 m 259 729 l S", "q 30 0 0 1 251 728.5 cm /Im Do Q"];
  for (const s of strikes) await refused("pdf_unclear", read([`${TABLE}${s}\n`]));
  await refused("pdf_unclear", read([`${at(40, 100, "Zimbrina: 7,35 corregit 7,53 mg/dL")}1 w 86 745 m 106 745 l S\n`])); // One value inside a sentence.
  await refused("pdf_unclear", read([`BT /F1 10 Tf 0 1 -1 0 100 50 Tm (Zimbrina 7,35) Tj ET 1 w 97 50 m 97 130 l S\n${at(200, 100, "x")}`])); // Sideways.
  const grid = [106, 122, 138, 154, 170].map((y) => `36 ${842 - y} 480 .8 re f 36 ${842 - y} 480 -16 re S\n`).join("");
  assert.equal((await read([`.9 g 36 704 480 16 re f 0 g ${TABLE}${grid}`]))[0]!.lines.length, 7);
});

test("a heading of two lines is no reason to refuse, a name of two lines is", async () => {
  const head = at(40, 100, "Prova") + at(200, 100, "Resultat") + at(330, 94, "Valors de") + at(330, 106, "referència");
  assert.equal((await read([head + at(40, 130, "Zimbrina") + at(200, 130, "7,35")]))[0]!.lines.at(-1), "Zimbrina  7,35");
  await refused("pdf_unclear", read([head + at(40, 130, "Zimbrina") + at(40, 142, "total") + at(200, 136, "Negatiu")]));
  await refused("pdf_unclear", read([at(40, 100, "Prova") + at(200, 106, "Negatiu")]));
});

test("writing that would lose its place in a terminal is refused", async () => {
  const map = (to: string) => { const s = `/CIDInit /ProcSet findresource begin begincmap 1 begincodespacerange <00> <ff> endcodespacerange 1 beginbfchar <41> <${to}> endbfchar endcmap end`; return { fonts: { F4: "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/ToUnicode 8 0 R>>" }, objects: [`<</Length ${s.length}>>stream\n${s}\nendstream`] }; };
  for (const to of ["5168", "05E9", ""]) await refused("pdf_unclear", read([at(40, 100, "A", 10, "F4")], map(to)));
  assert.deepEqual((await read([at(40, 100, "A", 10, "F4")], map("F0B7")))[0]!.lines, ["•"]);
  await refused("pdf_unclear", read([`${TABLE}/OC /M BDC ${at(250, 180, "9,99")}EMC\n`], { resources: "/Properties<</M 9 0 R>>", catalog: "/OCProperties<</OCGs[8 0 R]/D<</ON[8 0 R]/Order[8 0 R]>>>>", objects: ["<</Type/OCG/Name(x)>>", "<</Type/OCMD/OCGs 8 0 R/P/AllOff>>"] }));
});
