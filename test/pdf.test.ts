import assert from "node:assert/strict";
import { test } from "node:test";
import { SaniteError } from "../src/errors.ts";
import { readPdf } from "../src/pdf.ts";
import { at, type Extra, pdf, picture, row, TABLE } from "./pdfs.ts";

const read = (pages: string[], extra?: Extra) => readPdf(new Uint8Array(pdf(pages, extra)));
const refused = (code: string, data: Promise<unknown>) => assert.rejects(data, (e: unknown) => e instanceof SaniteError && e.code === code);

test("a table keeps each value beside its name, unit and range, exactly as written", async () => {
  const [page] = await read([TABLE]);
  assert.deepEqual(page!.lines, [
    "Informe d'anàlisi zimbrològica", "",
    "Prova                         Resultat    Unitats      Valors de referència",
    "Zimbrina                      * 7,35      mg/dL        4,10 - 6,20",
    "Fluxbanat total               < 0,5       mmol/L       < 1,0",
    "Quillofília                   120                      80 - 140", // No unit in the report, so none here.
    "Nyxòcits                      4,21        x10¹²/L      3,80 - 5,10",
  ]);
  assert.deepEqual([page!.width, page!.pictures, page!.sideways], [75, 0, []]);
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
  assert.deepEqual((await read([at(40, 100, "A") + at(90, 104, "1") + at(40, 116, "B")]))[0]!.lines, ["A   1", "B"]);
});

test("characters that the file does not name are never guessed", async () => {
  await refused("pdf_unclear", read([TABLE + at(40, 300, "\x001\x002", 10, "F2")]));
  await refused("pdf_unclear", read([TABLE + at(250, 180, "7", 10, "F3")]));
});

test("an accent of its own takes no place, and a character without a meaning is refused", async () => {
  /** A font whose file says which character each code stands for. The accent has no width. */
  const letters = [..." PRZabcdefilmnoprstuvz057,\u0301<"], hex = (n: number) => n.toString(16).padStart(4, "0");
  const page = (less: number, accent: string, jump = "") => {
    const map = `/CIDInit /ProcSet findresource begin begincmap 1 begincodespacerange <0000> <ffff> endcodespacerange ${letters.length} beginbfchar ${letters.map((c, i) => `<${hex(i + 3)}> <${c === "<" ? Buffer.from(String.fromCodePoint(less), "utf16le").swap16().toString("hex") : hex(c.charCodeAt(0))}>`).join(" ")} endbfchar endcmap end`;
    const font = `<</Type/Font/Subtype/Type0/BaseFont/Zimbre/Encoding/Identity-H/ToUnicode 8 0 R/DescendantFonts[<</Type/Font/Subtype/CIDFontType2/BaseFont/Zimbre/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/DW 500/W[${letters.indexOf("\u0301") + 3}[0]]>>]>>`;
    const put = (x: number, y: number, text: string) => `BT /Z 10 Tf ${x} ${842 - y} Td [<${[...text].map((c) => (c === "\u0301" ? jump : "") + hex(letters.indexOf(c) + 3)).join("")}>] TJ ET\n`;
    const body = [["Prova", "Resultat", "Pasat"], ["Zimbrina", "7,05", "5,70"], [`Ra${accent}pida zi${accent}mbrica espe${accent}rida cro${accent}nica to${accent}tal`, "", "<5"]].map((r, i) => r.map((text, k) => text && put([40, 250, 310][k]!, 60 + 16 * i, text)).join("")).join("");
    return read([body], { fonts: { Z: font }, objects: [`<</Length ${map.length}>>stream\n${map}\nendstream`] });
  };
  const plain = (await page(0x3c, ""))[0]!.lines, accented = (await page(0x3c, "\u0301"))[0]!.lines;
  assert.match(accented[2]!, /^Rápida zímbrica espérida crónica tótal {2,}<5$/);
  assert.deepEqual((await page(0x3c, "\u0301", "> 3 <"))[0]!.lines, accented); // Moved before each accent.
  assert.deepEqual(accented.map((l) => l.normalize("NFD").replaceAll("\u0301", "")), plain);
  for (const code of [0xe03c, 0xf003c, 0x378, 0xffff]) await refused("pdf_unclear", page(code, "")); // Drawn as "<", but the file says something without a meaning.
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
  assert.equal((await read([long], { squeeze: (d) => d }))[0]!.lines.at(-1), "Prova 29                      203,29      g/L");
  await refused("pdf_broken", read([long], { squeeze: (d) => d.subarray(0, 0.6 * d.length) }));
  // A corrected version was added at the end, and the end is missing.
  await refused("pdf_broken", readPdf(new Uint8Array(Buffer.concat([pdf([TABLE]), Buffer.from("\n7 0 o")]))));
  // That a later page is damaged says more than that an earlier one, or the whole, is not clear.
  let pages = 0;
  for (const first of [TABLE + at(250, 180, "7", 10, "F3"), picture(0, 0, 595, 842), TABLE + at(252, 132, "9,99")]) await refused("pdf_broken", read([first, TABLE, long], { squeeze: (d) => (pages++ % 3 === 2 ? d.subarray(0, 0.6 * d.length) : d) }));
  // A few kilobytes that unpack into millions of instructions would take gigabytes of memory.
  for (const many of ["0 0 5 5 re f\n", "BT /F1 9 Tf (a) Tj ET\n"]) await refused("pdf_broken", read([TABLE + many.repeat(200_000)], { squeeze: (d) => d }));
  await refused("pdf_broken", read([TABLE], { part: "99 0 R" })); // A page in two parts, one of them missing.
});

test("close columns stay two columns", async () => {
  const head = row(100, "Prova") + at(198.4, 100, "Resultat") + at(260, 100, "Anterior") + at(320, 100, "Unitats");
  const value = row(132, "Zimbrina") + at(198.4, 132, "12") + at(260, 132, "14") + at(320, 132, "g/L");
  await refused("pdf_unclear", read([head + at(40, 116, "Anticossos antizimbrina IgG (CLIA)") + at(198.4, 116, "Negatiu") + value])); // Hardly a space after the name.
  const lines = (await read([head + at(40, 116, "Anticossos antizimbrina IgG") + at(198.4, 116, "Negatiu") + value]))[0]!.lines;
  const [lone] = await read([row(100, "Prova", "Resultat") + at(250, 116, "Negatiu, repetit i confirmat")]);
  assert.equal(lone!.width, lone!.lines[1]!.length); // So that the terminal is wide enough for it.
  assert.equal(lines[1]!.indexOf("Negatiu"), lines[0]!.indexOf("Resultat"), lines.join("\n"));
  for (const two of [at(200, 100, "12") + at(223, 100, "345"), "BT /F1 10 Tf 200 700 Td [(12) -1200 (345)] TJ ET\n"]) assert.match((await read([two]))[0]!.lines[0]!, /^12 {2,}345$/);
  await refused("pdf_unclear", read([at(200, 100, "12") + at(216, 100, "345")]));
  await refused("pdf_unclear", read([at(200, 100, "250") + at(220.9, 100, "000")])); // Hardly wider than a space: one number or two?
});

test("a table turned on its side keeps its rows", async () => {
  const side = (x: number, y: number, s: string) => `BT /F1 10 Tf 0 1 -1 0 ${y} ${x} Tm (${s}) Tj ET\n`;
  const [page] = await read([at(40, 60, "Pag 2") + side(40, 100, "Zimbrina") + side(250, 100, "7,35") + side(330, 100, "mg/dL") + side(40, 116, "Altra") + side(330, 116, "g/L")]);
  assert.deepEqual([page!.lines, page!.sideways], [["Pag 2"], ["Zimbrina                  7,35      mg/dL", "Altra                               g/L"]]);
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
  await refused("pdf_unclear", read([at(40, 116, "1") + at(45.3, 116, "10") + at(40, 132, "7")])); // It could be one number in two pieces.
});

test("raised and lowered signs keep their place, also after a space or each other", async () => {
  assert.deepEqual((await read([at(40, 100, "2,3 x 10") + at(79.5, 96.5, "5", 6)]))[0]!.lines, ["2,3 x 10⁵"]);
  assert.deepEqual((await read(["BT /F1 10 Tf 40 742 Td (Fluxba) Tj 28.3 0 Td (t) Tj ET\n" + at(71.2, 96.5, "2", 6)]))[0]!.lines, ["Fluxbat²"]); // It stands at the narrow "t", not at a distance from the "a".
  const other = at(54, 116, "7", 7); // Another row, close by.
  assert.deepEqual((await read([other + at(40, 100, "SO") + at(54.6, 102, "4", 7) + at(58.6, 96.5, "2-", 7)]))[0]!.lines[0], "SO₄²⁻");
  const [page] = await read([at(40, 100, "HCO") + at(62.3, 102, "3", 8.5) + at(67.1, 96.5, "-", 8.5) + at(40, 116, "SO") + at(54.5, 118, "4", 8.5) + at(59.3, 112.5, "2", 8.5)]);
  assert.deepEqual(page!.lines, ["HCO₃⁻", "SO₄²"]);
  await refused("pdf_unclear", read([at(40, 100, "6,043 x 10") + at(40, 111, "-4", 7)])); // On the next line it would be a result of its own.
  await refused("pdf_unclear", read([at(40, 100, "0,57") + at(59.5, 100, "x") + at(64.5, 100, "10") + at(40, 111, "-4", 7)])); // Also under the first part of the number.
  await refused("pdf_unclear", read([at(40, 100, "6,043 x ") + at(75.58, 100, "1") + at(81.14, 100, "0") + at(80, 111, "-", 7) + at(82.3, 111, "4", 7)])); // Written letter by letter.
});

test("every kind of crossing-out makes the report unreadable, and table lines do not", async () => {
  const strikes = ["1 w 251 729 m 281 729 l 40 600 m 500 600 l S", "1 w 251 722 m 281 734 l S", "251 727.5 30 3 re f", "1 w 251 729 m 254 729 l S 256 729 m 259 729 l S", "q 30 0 0 1 251 728.5 cm /Im Do Q"];
  for (const s of strikes) await refused("pdf_unclear", read([`${TABLE}${s}\n`]));
  await refused("pdf_unclear", read([`${at(40, 100, "Zimbrina: 7,35 corregit 7,53 mg/dL")}1 w 86 745 m 106 745 l S\n`])); // One value inside a sentence.
  await refused("pdf_unclear", read([`BT /F1 10 Tf 0 1 -1 0 100 50 Tm (Zimbrina 7,35) Tj ET 1 w 97 50 m 97 130 l S\n${at(200, 100, "x")}`])); // Sideways.
  const grid = [106, 122, 138, 154, 170].map((y) => `36 ${842 - y} 480 .8 re f 36 ${842 - y} 480 -16 re S\n`).join("");
  assert.equal((await read([`.9 g 36 704 480 16 re f 0 g ${TABLE}${grid}`]))[0]!.lines.length, 7);
});

test("a heading of two lines is no reason to refuse", async () => {
  const head = at(40, 100, "Prova") + at(200, 100, "Resultat") + at(330, 94, "Valors de") + at(330, 106, "referència");
  assert.equal((await read([head + at(40, 130, "Zimbrina") + at(200, 130, "7,35")]))[0]!.lines.at(-1), "Zimbrina             7,35");
  await refused("pdf_unclear", read([at(40, 100, "Prova") + at(200, 106, "Negatiu")]));
});

test("writing that would lose its place in a terminal is refused", async () => {
  const map = (to: string) => { const s = `/CIDInit /ProcSet findresource begin begincmap 1 begincodespacerange <00> <ff> endcodespacerange 1 beginbfchar <41> <${to}> endbfchar endcmap end`; return { fonts: { F4: "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/ToUnicode 8 0 R>>" }, objects: [`<</Length ${s.length}>>stream\n${s}\nendstream`] }; };
  for (const to of ["5168", "05E9", ""]) await refused("pdf_unclear", read([at(40, 100, "A", 10, "F4")], map(to)));
  assert.deepEqual((await read([at(40, 100, "A", 10, "F4")], map("F0B7")))[0]!.lines, ["•"]);
  await refused("pdf_unclear", read([`${TABLE}/OC /M BDC ${at(250, 180, "9,99")}EMC\n`], { resources: "/Properties<</M 9 0 R>>", catalog: "/OCProperties<</OCGs[8 0 R]/D<</ON[8 0 R]/Order[8 0 R]>>>>", objects: ["<</Type/OCG/Name(x)>>", "<</Type/OCMD/OCGs 8 0 R/P/AllOff>>"] }));
});

test("a value at half height beside a name of two lines is shown only if it is certain that they are one row", async () => {
  const name = row(100, "Prova", "Resultat") + at(40, 130, "Zimbrina") + at(40, 142, "total") + at(250, 136, "Negatiu");
  const next = (y: number) => row(y, "Altra", "7,35");
  const shown = (...more: string[]) => ["Prova                     Resultat", "", "Zimbrina", "                          Negatiu", "total", "", ...more];
  assert.deepEqual((await read([name + next(158)]))[0]!.lines, shown("Altra                     7,35")); // Further away than the two lines from each other.
  assert.deepEqual((await read([row(100, "Zimbrina") + row(112, "lliure", "Negatiu") + row(124, "total") + row(136, "Altra", "7,35")]))[0]!.lines, ["Zimbrina", "lliure                      Negatiu", "total", "Altra                       7,35"]); // Whole lines need no space around them.
  await refused("pdf_unclear", read([name + next(154)])); // Three names at equal distances.
  const line = (y: number, to = 500) => `.5 w 36 ${842 - y} m ${to} ${842 - y} l S\n`;
  assert.deepEqual((await read([name + next(154) + line(120) + line(146)]))[0]!.lines, shown("Altra                     7,35")); // Table lines around the row.
  await refused("pdf_unclear", read([name + next(158) + row(118, "Altra", "7,35")])); // The same with a row above.
  await refused("pdf_unclear", read([name + next(158) + line(134, 240)])); // One between the two lines: two names beside one value.
  assert.equal((await read([name + next(158) + at(330, 134.8, "g/L")]))[0]!.lines[3], "                          Negatiu      g/L"); // Nearly level, and nearer to the value than to the name.
  await refused("pdf_unclear", read([name + next(158) + at(330, 130, "g/L")])); // The unit says that the row is higher.
  await refused("pdf_unclear", read([name + at(40, 155, "Altra") + at(40, 167, "total") + at(250, 161, "7,35")])); // Two rows that together are centred too.
});

test("in a typewriter's font a space is a space", async () => {
  const wide = { fonts: { F4: "<</Type/Font/Subtype/Type1/BaseFont/Courier/Encoding/WinAnsiEncoding>>" } };
  const cell = (x: number, y: number, s: string) => at(x, y, s, 10, "F4");
  const [page] = await read([cell(40, 100, "Zimbrina lliure") + cell(250, 100, "< 0,5") + cell(40, 116, "Flux de nit") + cell(250, 116, "7,35 H")], wide);
  assert.deepEqual(page!.lines, ["Zimbrina lliure          < 0,5", "Flux de nit              7,35 H"]);
});

test("a table that goes on without its headings keeps its columns", async () => {
  const pages = await read([row(100, "Prova", "Resultat", "Anterior", "Unitats") + row(116, "Zimbrina", "7,35", "7,10", "mg/dL"), row(60, "Flux", "", "4,21", "g/L")]);
  assert.equal(pages[1]!.lines[0]!.indexOf("4,21"), pages[0]!.lines[0]!.indexOf("Anterior"));
});

test("numbers set to the right are not cut at the space inside them", async () => {
  // Only the last part of "< 0,5" ends where the other numbers do.
  const cells = row(100, "Prova") + at(250, 100, "Resultat") + at(269, 116, "7,35") + at(258, 132, "<") + at(266.6, 132, "0,5") + row(116, "Zimbrina") + row(132, "Flux");
  assert.match((await read([cells]))[0]!.lines[2]!, /< 0,5$/);
});

/** How wide a text is at size 10. */
const WIDTHS: Record<string, number> = { " ": 2.78, "'": 1.91, "(": 3.33, ")": 3.33, "%": 8.89, "/": 2.78, ",": 2.78, ".": 2.78, ":": 2.78, "-": 3.33, B: 6.67, N: 7.22, P: 6.67, R: 7.22, U: 7.22, Z: 6.11, c: 5, f: 2.78, i: 2.22, l: 2.22, m: 8.33, r: 3.33, s: 5, t: 2.78, v: 5, z: 5 };
const wide = (text: string) => [...text].reduce((sum, c) => sum + (WIDTHS[c] ?? 5.56), 0);
/** Two texts, the second that far after the end of the first. */
const next = (x: number, y: number, first: string, gap: number, second: string, font?: string) => at(x, y, first) + at(+(x + wide(first) + gap).toFixed(2), y, second, 10, font);

test("a space that only fills up a cell does not join it to the next", async () => {
  const lines = async (...more: string[]) => (await read([TABLE + more.join("")]))[0]!.lines;
  const [name, rest] = [at(40, 220, "Zimbrina "), at(81.67, 220, "lliure")]; // Exactly after the space.
  assert.equal((await lines(name, rest)).at(-1), "Zimbrina lliure");
  await refused("pdf_unclear", lines(name, at(81.67, 220, "7,35")));
  await refused("pdf_unclear", lines(name, rest, at(250, 220, "7,35")));
  await refused("pdf_unclear", lines(at(40, 220, "Resultat "), at(79.46, 220, "Unitats"))); // Two headings.
  // Other rows of the same table have two cells there, but not those of another table.
  const two = (y: number) => at(40, y, "Flux") + at(81.67, y, "mg");
  await refused("pdf_unclear", lines(two(188), two(204), name, rest));
  assert.equal((await lines(two(188), two(204), row(212, "Prova", "Resultat"), at(40, 228, "Zimbrina "), at(81.67, 228, "lliure"))).at(-1), "Zimbrina lliure");
});

test("a space after each cell does not join it to the next, however the row is written", async () => {
  const rows: [number, string][][] = [[[0, "Prova"], [150, "Basal"], [250, "60 min"], [350, "120 min"]], [[0, "Zimbrosa"], [150, "92"], [350, "141"]], [[0, "Nitrats"], [250, "7,2"], [350, "5,9"]]];
  const moves = rows.map((r, i) => `BT /F1 10 Tf 40 ${742 - 16 * i} Td ${r.map(([x, s], k) => `${k ? `${x - r[k - 1]![0]} 0 Td ` : ""}(${s} ) Tj`).join(" ")} ET\n`).join("");
  const single = rows.map((r, i) => `BT /F1 10 Tf 40 ${742 - 16 * i} Td [${r.map(([x, s], k) => `${k ? `${(-100 * (x - r[k - 1]![0] - wide(`${r[k - 1]![1]} `))).toFixed(0)} ` : ""}(${s} )`).join(" ")}] TJ ET\n`).join("");
  for (const table of [moves, single]) {
    const [head, first, second] = (await read([table]))[0]!.lines;
    assert.deepEqual([first!.indexOf("92"), first!.indexOf("141"), second!.indexOf("7,2"), second!.indexOf("5,9")], [head!.indexOf("Basal"), head!.indexOf("120 min"), head!.indexOf("60 min"), head!.indexOf("120 min")], [head, first, second].join("\n"));
  }
  // The spaces of a sentence can be spread over its line.
  assert.equal((await read([`${moves}BT /F1 10 Tf 40 600 Td [(Un ) -90 (nom ) -90 (de ) -90 (prova)] TJ ET\n`]))[0]!.lines.at(-1), "Un nom de prova");
  await refused("pdf_unclear", read([`${moves}BT /F1 10 Tf 190 600 Td [(Resultat ) 200 (Unitats)] TJ ET\n`])); // The next begins inside the space.
  for (const jump of [-50, 50]) await refused("pdf_unclear", read([`${single}BT /F1 10 Tf 40 600 Td [(Zimbrina ) -9000 (7,35 ) ${jump} (9,10)] TJ ET\n`])); // Hardly wider than a space, or narrower.
});

test("a smaller text in the next cell is never an exponent", async () => {
  const beside = (big: string, x: number, small: string, y: number) => at(40, 100, big, 14) + at(x, y, small, 8) + at(200, 100, "g/L", 8);
  for (const y of [95.7, 98, 101.5]) { // Level at the top, centred, and lower.
    for (const x of [64.35, 64.9, 66.4, 68.4]) await refused("pdf_unclear", read([beside("135", x, "12 - 16", y)]));
    await refused("pdf_unclear", read([beside("135", 67.4, "mg/dL", y)]));
    await refused("pdf_unclear", read([beside("Vitamina B", 111.7, "12", y)]));
  }
  await refused("pdf_unclear", read([beside("135", 64, "12", 98)])); // Hardly any space, and hardly higher.
  assert.equal((await read([`${beside("135", 68.4, "12 - 16", 98)}1 w 65.9 730 m 65.9 760 l S\n`]))[0]!.lines[0], "135  12 - 16            g/L"); // A table line between them.
  await refused("pdf_unclear", read([at(40, 100, "Zimbrina", 6) + at(200, 104.8, "7,35", 9)])); // Lower, and still beside it.
});

test("cells with a table line between them are two cells, however close", async () => {
  const line = (x: number) => `.5 w ${x} 752 m ${x} 722 l S\n`;
  assert.equal((await read([at(40, 100, "Vitamina B") + at(91.35, 100, "12") + at(130, 100, "pg/mL") + line(89.85)]))[0]!.lines[0], "Vitamina B  12   pg/mL");
  for (const x of [163.5, 164.9]) assert.equal((await read([at(40, 100, "Zimbrina B") + at(130, 100, "100,25") + at(x, 100, "99,10") + line(162)]))[0]!.lines[0], "Zimbrina B    100,25  99,10");
  await refused("pdf_unclear", read([at(40, 100, "Zimbrina") + at(130, 100, "100,25") + at(163.5, 100, "99,10") + line(40 - 2)]));
  await refused("pdf_unclear", read([at(40, 100, "Zimbrina") + at(130, 100, "100,2") + at(155.02, 100, "5") + line(155)])); // One number that runs over the line, or two?
  await refused("pdf_unclear", read([at(40, 100, "Zimbrina") + at(130, 100, "100,25 99,10") + line(162)])); // Written in one go.
  await refused("pdf_unclear", read([at(40, 100, "Zimbrina") + at(130, 100, "37x10") + at(157.24, 96.5, "-6", 6) + line(157.1)])); // An exponent of its own?
});

test("text cut off by the edge of the paper makes the report unreadable", async () => {
  for (const [x, text] of [[568, "1,25 x10^5"], [592, "7,35"], [-3, "Zimbrina total"], [700, "7,35"]] as const) await refused("pdf_unclear", read([TABLE + at(x, 200, text)]));
  for (const y of [-3, 845]) await refused("pdf_unclear", read([TABLE + at(40, y, "7,35")]));
  await refused("pdf_unclear", read([`${at(40, 100, "x")}BT /F1 10 Tf 0 1 -1 0 100 830 Tm (Zimbrina 7,35) Tj ET\n`])); // Sideways.
  assert.equal((await read([TABLE + at(575, 200, "7,35")]))[0]!.lines.at(-1)!.trim(), "7,35");
});

test("where a file writes its spaces, a distance without one is never taken for one", async () => {
  const beside = (text: string, x: number) => read([TABLE + at(250, 180, text) + at(x, 180, "10,5")]);
  assert.match((await beside("mg/dL", 283))[0]!.lines.at(-1)!, /mg\/dL {2,}10,5$/);
  for (const x of [277.9, 280.6]) await refused("pdf_unclear", beside("mg/dL", x)); // Touching, and a space away.
  // One instruction can move between two cells, and inside a word.
  const one = (parts: string) => `BT /F1 10 Tf 40 700 Td [${parts}] TJ ET\n`;
  assert.match((await read([one("(Zim) 20 (brina total) -4000 (7,35)")]))[0]!.lines[0]!, /^Zimbrina total {2,}7,35$/);
  await refused("pdf_unclear", read([one("(Zim) 20 (brina total) -300 (7,35)")]));
  for (const jump of [-80, 80]) await refused("pdf_unclear", read([one(`(Flux) ${jump} (osa) -4000 (7,35)`)]));
  await refused("pdf_unclear", read([at(40, 100, "Flux total") + one("(Resultat) 45 (Unitats)")]));
  // Two spaces, a space far from the word before it, letters set far apart, and a line that is written from the right.
  assert.match((await read([TABLE + at(250, 180, "7,35  9,10")]))[0]!.lines.at(-1)!, /7,35 {2,}9,10$/);
  assert.match((await read([TABLE + at(40, 180, "Zimbrina") + at(100, 180, " ") + at(102.78, 180, "lliure")]))[0]!.lines.at(-1)!, /^Zimbrina {2,}lliure$/);
  assert.equal((await read([TABLE + "BT /F1 10 Tf 2.5 Tc 40 662 Td (7,35) Tj ET\n"]))[0]!.lines.at(-1), "7,35");
  assert.match((await read([TABLE + "BT /F1 10 Tf 250 662 Td (7,35) Tj -210 0 Td (Zimbrina) Tj ET\n"]))[0]!.lines.at(-1)!, /^Zimbrina {2,}7,35$/);
  // A jump alone moves the next text just that far, however far apart the letters are.
  const moved = async (text: string) => (await read([TABLE + text]))[0]!.lines.at(-1);
  assert.equal(await moved("BT /F1 10 Tf 20 Tc 250 662 Td [-1 -1 -1 (7)] TJ ET\n"), await moved(at(250, 180, "7")));
  // Without any space in the file: too far for one word, too near for two.
  await refused("pdf_unclear", read([at(40, 100, "Nyxa") + at(140, 100, "Zimbrat") + one("(38) -90 (H)")]));
  await refused("pdf_unclear", read([TABLE + at(250, 180, "x10") + at(267.1, 176.5, "9", 6) + at(270.5, 180, "5")])); // "10⁹" and a number, or "10⁹5"?
});

test("two cells that touch are never one text", async () => {
  const arrows = { fonts: { F8: "<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>", F9: "<</Type/Font/Subtype/Type1/BaseFont/Symbol/Encoding<</Type/Encoding/Differences[144/arrowup]>>/FirstChar 144/LastChar 144/Widths[600]>>" } };
  const last = async (more: string) => (await read([TABLE + at(40, 180, "Zimbrina total") + more], arrows))[0]!.lines.at(-1)!;
  assert.match(await last(next(250, 180, "7,35", 6, "\x90", "F9")), /7,35 {2,}↑$/);
  await refused("pdf_unclear", last(next(250, 180, "7,35", 0, "\x90", "F9")));
  await refused("pdf_unclear", last(next(250, 180, "7,35", 0, "99", "F8")));
  for (const [first, second] of [["Fluxosa:", "-72,2"], ["Fluxosa", "feb-31"], ["Fluxosa", "Nitrats"], ["7,3", "5"], ["7,3", "mg"]] as const) {
    await refused("pdf_unclear", last(next(250, 180, first, 0, second)));
    if (second !== "5") await refused("pdf_unclear", last(`BT /F1 10 Tf 250 662 Td [(${first}) 45 (${second})] TJ 0 -20 Td [(Flux) -9000 (7,35)] TJ ET\n`)); // In a file where one instruction writes several cells.
  }
});

test("in a file written letter by letter, cells that touch make the report unreadable", async () => {
  const letters = (x: number, y: number, text: string, size = 10) => [...text].map((c) => { const it = at(+x.toFixed(2), y, c, size); x += (wide(c) * size) / 10; return it; }).join("");
  const line = (y: number, ...cells: string[]) => cells.map((c, i) => letters(40 + 80 * i, y, c)).join("");
  const body = line(116, "Zimbrina", "7,35", "g/l") + line(132, "Nitrats", "12,5", "g/l");
  assert.deepEqual((await read([line(100, "Prova", "Resultat", "Unitats") + body]))[0]!.lines, ["Prova        Resultat     Unitats", "Zimbrina     7,35         g/l", "Nitrats      12,5         g/l"]);
  await refused("pdf_unclear", read([line(100, "Prova", "Resultat", "Unitats") + body + letters(40, 148, "Zimbrinatotalennitrat") + letters(131.14, 148, "3,5")]));
  const after = (first: string, gap: number, second: string, size?: number) => read([line(100, "Prova", "Resultat", "Unitats") + body + letters(40, 148, "Zim") + letters(120, 148, first) + letters(120 + wide(first) + gap, 148, second, size)]);
  assert.match((await after("7,3", 0, "5"))[0]!.lines.at(-1)!, /^Zim {2,}7,35$/);
  await refused("pdf_unclear", after("Zimbrat", 0.6, "mostra"));
  await refused("pdf_unclear", after("7,3", -0.6, "5"));
  await refused("pdf_unclear", after("7,3", 0, "5", 9));
  // A raised 9 of the same size, and a text over the end of another.
  await refused("pdf_unclear", read([[["Prova", 40, 60], ["Resultat", 200, 60], ["Unitats", 300, 60], ["Zimbrina", 40, 76], ["7,35", 200, 76], ["x10", 300, 76], ["9", 318, 73], ["/L", 324, 76], ["Fluxbanat", 40, 92], ["4,20", 200, 92], ["mg/dL", 300, 92]].map(([s, x, y]) => [...String(s)].map((c, i) => at(Number(x) + 6 * i, Number(y), c, 10, "Z")).join("")).join("")], { fonts: { Z: "<</Type/Font/Subtype/Type1/BaseFont/Courier/Encoding/WinAnsiEncoding>>" } }));
  await refused("pdf_unclear", read([TABLE + at(250, 180, "120 <") + at(268, 180, "7,35")]));
  // One other row with two texts there is enough if it is a heading, or if this is one.
  const title = letters(40, 60, "Zimbrina lliure");
  await refused("pdf_unclear", read([title + letters(40, 100, "Prova") + letters(120, 100, "Resultat") + letters(162, 100, "Unitats") + letters(40, 116, "Zimbrina") + letters(120, 116, "127,35(mg/l)")]));
  await refused("pdf_unclear", read([title + letters(40, 100, "Prova") + letters(120, 100, "Rang(%)") + letters(40, 116, "Zimbrina") + letters(120, 116, "7,35") + letters(146, 116, "g/l") + line(132, "Nitrats", "12,5") + line(148, "Zimbrat", "0,5")]));
  for (const two of ["ResultatUnitats", "03/20319-11-2030", "203/2031", "PRBResultat"]) await refused("pdf_unclear", read([letters(40, 100, "Prova") + letters(120, 100, two)])); // Two headings.
});

test("a value stays nearest to the heading that is nearest on the page", async () => {
  /** Rows of texts and their places. The value is the last text, and nearer to "its" than to "other", which stand in one of the rows above. */
  const nearest = async (its: string, other: string, ...rows: [string, number][][]) => {
    const lines = (await read([rows.map((r, i) => r.map(([text, x]) => at(x, 100 + 14 * i, text)).join("")).join("")]))[0]!.lines;
    const from = lines.at(-1)!.lastIndexOf("  ") + 2, to = lines.at(-1)!.length;
    const away = (text: string) => { const x = lines.find((l) => l.includes(text))!.indexOf(text); return Math.max(0, x - to, from - x - text.length); };
    assert.ok(away(its) < away(other), lines.join("\n"));
  };
  const narrow: [string, number][] = [["Fil.litil.lil illif.lill", 40]]; // Many letters in little room move the value away.
  await nearest("Resultat", "Unitats", [["Prova", 40], ["Resultat", 230], ["Unitats", 304]], [["Zimbrina total", 40], ["7,35", 270]]);
  await nearest("Concepte", "Trobat", [["Concepte", 40], ["Trobat", 172], ["Mesura", 252], ["Normalitat", 313]], narrow, [["Zimbrina", 40], ["7,35", 102]]); // Headings that are not known here.
  await nearest("Prova", "1r control", [["Prova", 58], ["1r control", 188], ["2n control", 255], ["Resultat", 328]], narrow, [["Zimbrina", 40], ["7,35", 103]]);
  await nearest("Valor ", "Gen", [["Valors", 283]], [["Gen", 162], ["de", 347]], [["Prova", 40], ["Valor", 80], ["2030", 252], ["Anterior", 300]], narrow, [["Zimbrina", 40], ["7,35", 112]]); // Of three lines.
  await nearest("Resultat", "referencia", [["Resultat", 145], ["Valors", 300]], [["Zimbrat", 93], ["1,5", 175], ["referencia", 253]], [["Zimbrina", 40], ["12,5 mg", 192]]); // Beside another table.
  await nearest("Rang", "Unitats", [["Prova", 40], ["Resultat", 90], ["Unitats", 151], ["Valors", 245]], [["Zimbrat", 40], ["1,5", 86]], [["Rang", 256], ["Interval", 361]], narrow, [["Zimbrina", 40], ["Negatiu", 206]]); // Of a table that begins lower.
  // Times and plain numbers as headings, over a sentence that is longer than the table.
  await nearest("60'", "30'", [["Un text explicatiu sota la taula que ocupa tota la linia i acaba entre la capçalera i el seu valor, com aquest", 33]], [["Prova", 40], ["30'", 465], ["60'", 549]], [["Glucosa", 40], ["105,25", 531]]);
  for (const [a, b] of [["08:00", "14:00"], ["2025-06-03", "2025-01-21"], ["1", "2"], ["3 juny 25", "4 juny 25"]] as const) for (const first of ["Prova", "Examen"]) await nearest(a, b, [[first, 40], [a, 200], [b, 200 + wide(a) + 40]], narrow, [["Glucosa", 40], ["43,4", 200 + wide(a) + 6]]);
  for (const [a, b] of [["30 min.", "60 min."], ["30 minuts", "60 minuts"], ["08:00 h", "14:00 h"], ["8.00 h", "14.00 h"], ["-15 min", "30 min"], ["0''", "30''"], ["12/09/2024 9:00:00", "01/09/2024 8:00:00"], ["3 de juny 2025", "4 de juny 2025"], ["3 d'abril de 2025", "4 d'abril de 2025"], ["50 g", "75 g"], ["< 10 anys", "10-18 anys"]] as const) for (const first of ["Prova", "Glucosa"]) await nearest(a, b, [[first, 40], [a, 200], [b, 200 + wide(a) + 40]], narrow, [["Zimbrosa", 40], ["43,4", 200 + wide(a) + 6]]);
  await nearest("2020-04-19", "2023-02-06", [["Data naix.:", 40], ["01/02/1960", 110], ["Data:", 230], ["06/05/2020", 320]], [["Prova", 40], ["2023-02-06", 185], ["2020-04-19", 280]], narrow, [["Zimbrosa", 40], ["4,4", 256]]); // Dates of the patient right above.
  await nearest("%", "g/L", [["Fracció", 40], ["%", 200], ["g/L", 250]], narrow, [["Zimbrosa", 40], ["43,4", 215]]);
  for (const unit of ["10³/µL", "10^9/L", "10*3/µL"]) await nearest("%", unit, [["Leucos", 40], ["%", 120], [unit, 160]], narrow, [["Zimbrosa", 40], ["55,3", 132]]);
  // Headings on two levels: also the nearest of the upper ones.
  await nearest("Proteus", "Escherichia", [["Escherichia", 200], ["Proteus", 330]], [["Valor", 190], ["Unitats", 240], ["Valor", 300], ["Unitats", 400]], [["Nyx", 40], ["65,6", 301]]);
  await nearest("Codi", "Prova", [["Codi", 75], ["Prova", 165], ["Resultat", 266]], [["Nota:", 44], ["amb", 84], ["resultat", 120], ["mostra", 192], ["12", 293]], narrow, [["Zimbrina", 40], ["Negatiu", 105]]); // After a sentence.
});

test("a long table that begins with dates is read, and quickly", async () => {
  const page = row(100, "Data", "INR", "Dosi") + Array.from({ length: 45 }, (_, i) => row(114 + 14 * i, `${String(i % 28 + 1).padStart(2, "0")}/0${1 + Math.floor(i / 28)}/2031`, `2,${i + 10}`, "4 mg")).join("");
  const { lines } = (await read([page]))[0]!;
  assert.equal(lines.length, 46);
  assert.match(lines.at(-1)!, /^17\/02\/2031 +2,54 +4 mg$/);
});

test("two texts right below each other are no row of several heights", async () => {
  const text = (y: number, ...cells: string[]) => cells.map((c, i) => at(40 + 50 * i, y, c)).join("");
  const { lines } = (await read([text(100, "0,19", "Zimbrina") + at(52, 107.8, "Es recomana repetir la prova en 3 mesos.", 7) + text(125, "0,82", "Zimbrat")]))[0]!;
  assert.equal(lines.length, 3, lines.join("\n")); // No blank line that would set them apart.
});
