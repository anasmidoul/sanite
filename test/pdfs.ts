// Invented reports as real PDF files, written by hand so that each one has exactly the fault it is meant to have.

/** Text at a place on an A4 page. "y" counts from the top. */
export const at = (x: number, y: number, text: string, size = 10, font = "F1") => `BT /${font} ${size} Tf ${x} ${842 - y} Td (${text.replace(/[\\()]/g, "\\$&")}) Tj ET\n`;
/** A picture. */
export const picture = (x: number, y: number, w: number, h: number) => `q ${w} 0 0 ${h} ${x} ${842 - y - h} cm /Im Do Q\n`;

const FONTS = {
  F1: "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>",
  /** No word on which character a code stands for. */
  F2: "<</Type/Font/Subtype/Type0/BaseFont/AAAAAA+Zimbre/Encoding/Identity-H/DescendantFonts[<</Type/Font/Subtype/CIDFontType2/BaseFont/AAAAAA+Zimbre/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/DW 600>>]>>",
  /** The same, one byte to a code: code "1" draws a shape that the file calls "x7". */
  F3: "<</Type/Font/Subtype/Type3/FontBBox[0 0 600 700]/FontMatrix[.001 0 0 .001 0 0]/FirstChar 48/LastChar 57/Widths[600 600 600 600 600 600 600 600 600 600]/CharProcs<</x7 5 0 R>>/Encoding<</Differences[48/x7/x7/x7/x7/x7/x7/x7/x7/x7/x7]>>/Resources<<>>>>",
};

export interface Extra { rotate?: number; annotation?: string }

export function pdf(pages: string[], { rotate = 0, annotation }: Extra = {}): Buffer {
  const kids = pages.map((_, i) => 6 + 2 * i);
  const stream = (dict: string, data: string) => `<<${dict}/Length ${data.length}>>stream\n${data}\nendstream`;
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    `<</Type/Pages/Count ${pages.length}/Kids[${kids.map((k) => `${k} 0 R`).join(" ")}]/MediaBox[0 0 595 842]/Rotate ${rotate}/Resources<</Font<<${Object.entries(FONTS).map(([k, v]) => `/${k} ${v}`).join("")}>>/XObject<</Im 3 0 R>>>>>>`,
    stream("/Type/XObject/Subtype/Image/Width 2/Height 2/ColorSpace/DeviceGray/BitsPerComponent 8", "\x10\x90\x50\xf0"),
    annotation ?? "null",
    stream("", "600 0 0 0 600 700 d1 0 0 500 700 re f"),
    ...pages.flatMap((content, i) => [`<</Type/Page/Parent 2 0 R/Contents ${kids[i]! + 1} 0 R${annotation ? "/Annots[4 0 R]" : ""}>>`, stream("", content)]),
  ];
  let file = "%PDF-1.4\n";
  const places = objects.map((o, i) => { const place = file.length; file += `${i + 1} 0 obj\n${o}\nendobj\n`; return place; });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${places.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(file, "latin1");
}

const COLUMNS = [40, 250, 330, 420] as const;
export const row = (y: number, ...cells: string[]) => cells.map((c, i) => (c ? at(COLUMNS[i]!, y, c) : "")).join("");

/** An invented laboratory report. */
export const TABLE = at(40, 60, "Informe d'anàlisi zimbrològica", 14) + row(100, "Prova", "Resultat", "Unitats", "Valors de referència")
  + row(116, "Zimbrina", "* 7,35", "mg/dL", "4,10 - 6,20") + row(132, "Fluxbanat total", "< 0,5", "mmol/L", "< 1,0") + row(148, "Quillofília", "120", "", "80 - 140")
  + row(164, "Nyxòcits", "4,21", "x10") + at(COLUMNS[2] + 17.3, 160, "12", 6) + at(COLUMNS[2] + 24, 164, "/L") + at(COLUMNS[3], 164, "3,80 - 5,10");
