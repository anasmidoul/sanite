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
