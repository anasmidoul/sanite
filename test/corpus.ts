// Invented laboratory reports whose content is known, drawn in many ways, and a reader that compares what was printed with that content.
// Nothing here uses the code of src/pdf.ts.
import { pdf } from "./pdfs.ts";

/** The same number always gives the same reports. */
export function chance(seed: number) {
  let a = Math.imul(seed + 1, 0x9e3779b1);
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
  const int = (from: number, to: number) => from + Math.floor(next() * (to - from + 1));
  return { next, int, between: (from: number, to: number) => from + next() * (to - from), pick: <T>(list: readonly T[]) => list[int(0, list.length - 1)]!, is: (share: number) => next() < share };
}
type Chance = ReturnType<typeof chance>;

/** A text at one place of the page, "y" at its baseline, growing downwards over all pages. "h" is the font size. Texts of the same "row" belong together. */
export interface Part { text: string; x: number; end: number; y: number; h: number; kind: "head" | "cell" | "text"; row: number; col: number; table: number; /** Its page, if known. */ sheet?: number }
export interface Drawn { file: Buffer; parts: Part[]; /** Texts written in another direction. */ aside: string[]; /** The headings come again on each page. */ again?: boolean; tags: string[] }

// ---- What the reports say ----

type Kind = "code" | "name" | "flag" | "result" | "unit" | "range" | "before" | "method" | "date" | "drug" | "least" | "sensitive";
const HEADS: Record<Kind, string[]> = {
  code: ["Codi", "Núm."], name: ["Prova", "Prueba", "Determinació", "Anàlisi", "Magnitud", "Paràmetre", "Descripció", "Concepte"], flag: ["", "*", "Alerta", "Av.", "Estat"], result: ["Resultat", "Resultado", "Valor", "Trobat", "%"], unit: ["Unitats", "Unidades", "Unitat", "Mesura"],
  range: ["Valors de referència", "Valores de referencia", "Interval de referència", "Rang", "V. ref.", "Normalitat", "Límits"], before: ["Anterior", "Resultat anterior", "12/03/2031", "Previo", "Gen 2030"], method: ["Mètode", "Método", "Mostra", "Tècnica"],
  date: ["12/03/2031", "1/12/30", "03/2031", "28/02/2031", "9-11-2030", "2031-03-12", "03.06.2031", "3 juny 31", "08:00", "14:00", "0'", "30'", "120 min", "1", "2", "3"], drug: ["Antibiòtic", "Antibiótico", ""], least: ["CMI", "CMI (mg/L)", ""], sensitive: ["Interpretació", "S/I/R", ""],
};
const SHAPES: Kind[][] = [
  ["name", "result", "range"], ["name", "result", "unit"], ["name", "result", "unit", "range"], ["name", "result", "unit", "range"], ["name", "result", "unit", "range"], ["name", "unit", "result", "range"], ["name", "flag", "result", "unit", "range"], ["name", "result", "flag", "unit", "range"],
  ["name", "result", "before", "unit", "range"], ["name", "before", "result", "unit", "range"], ["name", "flag", "result", "unit", "range", "before"], ["name", "result", "unit", "range", "before", "before"],
  ["name", "result", "unit", "range", "method", "before"], ["name", "result", "flag", "unit", "range", "method", "before"], ["name", "result", "unit", "name", "result", "unit"],
  ["name", "date", "date", "date", "date"], ["name", "result", "date", "date", "date", "unit"], ["name", "unit", "range", "date", "date", "date"], ["drug", "least", "sensitive"],
  ["code", "name", "result", "unit", "range"], ["result", "unit", "name", "range"],
];
const NAMES = ["Zimbrina", "Fluxbanat total", "Quillofília", "Nyxòcits", "Anticossos antizimbrina IgG (CLIA)", "25-OH-Zimbrol", "Trebolina Z12", "Proteïna-Z", "Índice de Quillón", "Ñandulina lliure", "Zimbrina/Creatil", "Factor inventat 1", "HCO_{3}^{-} zímbric",
  "Trebolina^{(1)}", "Velocitat de zimbració a la 1a hora", "pH", "Nyxòcits segmentats %", "Zimbrat d'amoni", "Relació quillo-zimbrat", "Temps de trebolina parcial activada (TTPA)", "Ac. zímbric", "Antígeno Z 19-9", "Quillona 3", "Fluxbanat^{2}", "SO_{4}^{2-}", "- Trebolina alfa", "Zimbrina (cadena β)", "Coeficient de fluxió", "Afinitat final Z"];
const UNITS = ["mg/dL", "mmol/L", "%", "g/L", "µg/L", "x10^{9}/L", "x10^{12}/L", "10^3/µL", "10^{3}/µL", "UI/mL", "mL/min/1,73 m^{2}", "U", "ng/mL", "fL", "mm/h", "mL/min/1,73 m²", "mEq/L", "/camp", "x 10^{6}/L", "ratio", "s"];
const WORDS = ["Negatiu", "Positiu", "Positiu (+)", "No detectat", "Indetectable", "No reactiu", "Pendent", "++", "Groc clar", "Escassos", "Negativo", "1/160", "1:80", "Traces", "A Rh+", "1 - 5"];
const LONG = ["Desitjable < 200 Límit 200 - 239 Alt > 240", "Homes: 13,0 - 17,5 Dones: 12,0 - 15,5", "Insuficiència: < 20 Suficiència: 30 - 100", "Adults 0,5 - 1,2 Infants 0,3 - 0,7"];
const DRUGS = ["Ampicil·lina", "Amoxicil·lina/Clavulànic", "Cefuroxima axetil", "Ciprofloxacino", "Fosfomicina", "Trimetoprim/Sulfametoxazol", "Gentamicina"];
const NOTES = ["Nota: mostra lleugerament hemolitzada, repetir en 7 dies si cal.", "Comentari: el valor 7,35 s'ha confirmat en una segona mostra.", "Observació: zimbrina per sobre de 3,5 mg/dL.", "Mostra: sèrum", "(1) Prova feta en un laboratori extern inventat.", "* Valor fora de l'interval de referència"];
const PARAGRAPH = "Corba feta amb sobrecàrrega oral de zimbrina segons el protocol del centre. Els resultats fan referència només a la mostra analitzada. Valors superiors a 200 mg/dL a les dues hores s'han de confirmar amb una segona prova en un dia diferent.";
const SECTIONS = ["ZIMBROLOGIA", "Hematologia inventada", "BIOQUÍMICA Z", "Sistemàtic de quillofília", "Serologia"];
const PEOPLE = ["Quirze Zimbra Trebol", "Fluxana Quillón Ñ.", "Nyx Trebolí"];

function number(r: Chance): string {
  const whole = r.pick([r.int(0, 9), r.int(0, 99), r.int(100, 999)]);
  const part = (n: number) => String(r.int(0, 10 ** n - 1)).padStart(n, "0");
  return r.pick([`${whole}`, `${whole},${part(1)}`, `${whole},${part(2)}`, `${whole},${part(2)}`, `${whole},${part(3)}`, `${whole}.${part(2)}`, `${r.int(1, 99)}.${part(3)}`, `${r.int(1, 9)}.${part(3)},${part(1)}`, `-${whole},${part(1)}`, `\u2212${whole},${part(1)}`, `${r.int(1, 999)} ${part(3)}`]);
}
function result(r: Chance): string {
  if (r.is(0.55)) return number(r);
  const n = number(r);
  return r.pick([`< ${n}`, `<${n}`, `> ${n}`, `≥ ${n}`, `≤${n}`, `${n} ± ${number(r)}`, `* ${n}`, `${n} *`, `*${n}`, `${n} H`, `L ${n}`, `${n}^{(1)}`, `${n}^{*}`, `${n} x 10^{${r.int(2, 9)}}`, `${n}·10^{-${r.int(2, 9)}}`, `↑ ${n}`, `+${n}`, r.pick(WORDS), r.pick(WORDS)]);
}
function range(r: Chance): string {
  const [a, b] = [number(r), number(r)];
  return r.is(0.12) ? r.pick(LONG) : r.pick([`${a} - ${b}`, `${a} - ${b}`, `${a}-${b}`, `(${a} - ${b})`, `[${a} – ${b}]`, `${a}–${b}`, `< ${a}`, `≤ ${a}`, `>${a}`, `Homes: ${a} - ${b}`, "Negatiu", `fins a ${a}`, `${a} a ${b}`, `(${a}) - (${b})`]);
}
const CELL: Record<Kind, (r: Chance) => string> = {
  code: (r) => r.pick([`${r.int(1, 99)}`, `0${r.int(100, 999)}`, `Z${r.int(1, 999)}`]), name: (r) => r.pick(NAMES) + (r.is(0.15) ? ` ${r.pick(["(sèrum)", "2", "basal", "B", "120 min"])}` : ""), flag: (r) => (r.is(0.4) ? r.pick(["H", "L", "*", "**", "↑", "↓", "+"]) : ""), result: (r) => (r.is(0.06) ? "" : result(r)),
  unit: (r) => (r.is(0.12) ? "" : r.pick(UNITS)), range: (r) => (r.is(0.12) ? "" : range(r)), before: (r) => (r.is(0.35) ? "" : result(r)), method: (r) => (r.is(0.2) ? "" : r.pick(["CLIA", "ELISA Z", "Sèrum", "Orina 24 h", "PCR"])),
  date: (r) => (r.is(0.5) ? "" : r.is(0.85) ? number(r) : result(r)), drug: (r) => r.pick(DRUGS), least: (r) => r.pick([">= 32", "<= 1", "0,5", "4", "<= 16", "> 8/4", "2", "0,25"]), sensitive: (r) => r.pick(["S", "I", "R"]),
};
interface Row { cells?: string[]; /** A line of its own. */ text?: string; section?: boolean }
interface Table { kinds: Kind[]; heads: string[]; rows: Row[]; /** A line of its own before the headings. */ above?: string }
function table(r: Chance, kinds: Kind[], most: number): Table {
  const rows: Row[] = [];
  for (let n = r.is(0.1) ? 1 : r.int(2, most); n > 0; n--) {
    if (r.is(0.1)) rows.push({ text: r.pick(SECTIONS), section: true });
    rows.push({ cells: kinds.map((k) => CELL[k](r)) });
    if (r.is(0.08)) rows.push({ text: r.pick(NOTES) });
  }
  return { kinds, heads: kinds.map((k) => r.pick(HEADS[k])), rows, above: kinds[0] === "drug" ? r.pick(["Escherichia coli > 100.000 UFC/mL", "Aïllament: Quillona zimbrae 10.000 - 100.000 UFC/mL", "Zimbrella"]) : undefined };
}

const RAISED = new Map([..."0123456789+-()"].map((c, i) => [c, [..."⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁽⁾"][i]!]));
const LOWERED = new Map([..."0123456789+-()"].map((c, i) => [c, [..."₀₁₂₃₄₅₆₇₈₉₊₋₍₎"][i]!]));
/** "x10^{9}" in pieces: plain, raised and lowered. */
const pieces = (s: string) => s.split(/([\^_]\{[^}]*\})/).filter(Boolean).map((t) => (/^[\^_]\{/.test(t) ? { s: t.slice(2, -1), shift: t[0] as "^" | "_" } : { s: t, shift: "" as const }));
/** How a terminal shows it: "x10⁹". What has no small sign of its own gets a "^". */
export const shown = (s: string) => pieces(s).map((p) => { const small = p.shift && [...p.s].map((c) => (p.shift === "^" ? RAISED : LOWERED).get(c)); return !small ? p.s : small.every(Boolean) ? small.join("") : p.shift === "^" ? `^${p.s}` : p.s; }).join("");

// ---- The reader ----

/**
 * Reads the printed lines as a person does, and says what is wrong first, if anything.
 * Two cells with a single space between them are always wrong: nobody could see there that they are two.
 */
export function fault(pages: { lines: string[]; sideways: string[] }[], { parts, aside, again }: Pick<Drawn, "parts" | "aside" | "again">): string | undefined {
  const other = pages.flatMap((p) => p.sideways.filter((l) => l.trim()));
  if ([...other].sort().join("\n") !== [...aside].sort().join("\n")) return `aside: ${JSON.stringify(other)}`;
  let left = [...parts].sort((a, b) => a.y - b.y || a.x - b.x);
  type Placed = Part & { from: number; to: number; page: number; line: number };
  const placed: Placed[] = [];
  for (const [page, { lines }] of pages.entries()) {
    let first = true;
    for (const [at, line] of lines.entries()) {
      const cells = [...line.matchAll(/\S+(?: \S+)*/g)].map((m) => ({ text: m[0], from: m.index, to: m.index + m[0].length }));
      if (!cells.length) continue;
      if (again && first && page && left.length && left[0]!.kind !== "head" && left[0]!.table >= 0) {
        const heads = parts.filter((p) => p.kind === "head" && p.table === left[0]!.table).sort((a, b) => a.y - b.y || a.x - b.x);
        left = [...heads.map((p) => ({ ...p, y: p.y - Math.max(...heads.map((q) => q.y)) + left[0]!.y - 3 * p.h })), ...left];
      }
      first = false;
      const top = left[0];
      if (!top) return `not in the report: ${line}`;
      const found: Placed[] = [];
      for (let cell = cells.shift(); cell; cell = cells.shift()) {
        const { text, from, to } = cell;
        const next = left.filter((p) => Math.abs(p.y - top.y) <= 0.6 * p.h && p.x > (found.at(-1)?.x ?? -Infinity)).sort((a, b) => a.x - b.x);
        // Of two cells with the same words nearly at one height, the higher one, then the first.
        const same = next.filter((p) => p.text === text).sort((a, b) => (Math.abs(a.y - b.y) > 0.5 * a.h ? a.y - b.y : 0))[0];
        if (!same) {
          // A sentence may have wider spaces than it had.
          const more = cells[0];
          if (more && next.some((p) => p.kind === "text" && p.text.startsWith(`${text} ${more.text}`))) { cells[0] = { text: `${text} ${more.text}`, from, to: more.to }; continue; }
          return `not on this line of the report: "${text}" at "${top.text}" in: ${line}`;
        }
        if ((same.sheet ?? page) !== page) return `on the wrong page: "${same.text}"`;
        found.push({ ...same, from, to, page, line: at });
        left.splice(left.indexOf(same), 1);
      }
      if (left.includes(top)) return `missing or in the wrong order: "${top.text}" at: ${line}`;
      for (const p of found) {
        if (found.some((q) => q.table === p.table && q.row !== p.row)) return `two rows in one: ${line}`;
        const single = (row: number) => !parts.some((a) => a.row === row && parts.some((b) => b !== a && b.row === row && b.col === a.col));
        const lost = left.find((q) => q.row === p.row && q.kind === p.kind && (Math.abs(q.y - p.y) < 0.15 * p.h || (p.kind === "cell" && single(p.row))));
        if (lost) return `not beside its row: "${lost.text}" at: ${line}`;
      }
      placed.push(...found);
    }
  }
  if (left.length) return `missing: "${left[0]!.text}"`;

  // A row with a text at half height beside another stands between blank lines, the only sign of which lines belong together.
  // Everywhere else a blank line means that the page has a space there too.
  const several = new Set<string>();
  for (const row of Map.groupBy(placed.filter((p) => p.kind !== "text"), (p) => p.row).values()) {
    const within = (part: number) => row.some((p) => row.some((q) => q.line !== p.line && Math.abs(q.y - p.y) < part * Math.min(p.h, q.h)));
    if (within(0.9)) for (const p of row) several.add(`${p.page} ${p.line}`); // Between the two sizes both are right, and Chrome moves a line by up to half a pixel.
    if (!within(0.65) || row[0]!.kind === "head") continue;
    const { lines } = pages[row[0]!.page]!, [from, to] = [Math.min(...row.map((p) => p.line)), Math.max(...row.map((p) => p.line))];
    if (lines[from - 1] || lines[to + 1] || lines.slice(from, to).includes("")) return `not between blank lines: "${row[0]!.text}"`;
  }
  const first = placed.filter((p, i) => p.line !== placed[i - 1]?.line || p.page !== placed[i - 1]?.page);
  for (const [i, q] of first.entries()) {
    const p = first[i - 1];
    if (p?.page === q.page && q.line > p.line + 1 && q.y - p.y < 1.5 * Math.min(p.h, q.h) && !several.has(`${p.page} ${p.line}`) && !several.has(`${q.page} ${q.line}`)) return `a blank line before "${q.text}" that the page does not have`;
  }

  // Under its own heading and the rest of its column, and never under or nearer to another, unless the page itself has it so.
  // A place in a terminal is about half a letter off, so less than that says nothing.
  const far = (a: number, b: number, c: number, d: number) => Math.max(0, c - b, a - d);
  for (const p of placed) if (p.kind === "cell") {
    const last = placed.findLast((s) => s.kind === "head" && s.table === p.table && s.page <= p.page)?.page;
    const others = placed.filter((q) => q.table === p.table && q.row !== p.row && q.page === (q.kind === "head" ? last : p.page));
    const heads = (mine: boolean) => { const all = others.filter((q) => q.kind === "head" && (q.col === p.col) === mine); return { page: Math.min(...all.map((q) => far(p.x, p.end, q.x, q.end))), line: Math.min(...all.map((q) => far(p.from, p.to, q.from, q.to))) }; };
    const [its, wrong] = [heads(true), heads(false)];
    if ((wrong.page - its.page > 0.5 * p.h && its.line > wrong.line) || (wrong.page - its.page > p.h && its.line === wrong.line)) return `nearer to a wrong heading: "${p.text}" ${JSON.stringify([its, wrong])}`;
    if (others.some((q) => q.col === p.col && q.from === p.from)) continue; // Begins where its column does, and may be long.
    for (const q of others) if (q.kind === "head" && q.col !== p.col && q.from < p.to && q.to > p.from && far(p.x, p.end, q.x, q.end) > 0) return `under the wrong heading: "${p.text}" under "${q.text}"`;
    // One column is never over another, in any two rows.
    for (const q of placed) if (q.page === p.page && q.table === p.table && q.kind === "cell" && q.col > p.col && q.x > p.end && q.from < p.to) return `columns mixed: "${p.text}" and "${q.text}"`;
  }
  return undefined;
}

// ---- Written by hand ----

const LETTERS = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ..."àèéíòóúüïçñÀÈÉÍÒÓÚÇÑªº·µ±²³°–−≤≥↑↓•β×"];
const PLACES = new Map(LETTERS.map((c, i) => [c, i + 3]));
/** Characters outside the usual encoding, by the names a PDF gives them. */
const NAMED: Record<string, [number, string]> = { "≤": [129, "lessequal"], "≥": [141, "greaterequal"], "\u2212": [143, "minus"], "↑": [144, "arrowup"], "↓": [157, "arrowdown"], "β": [158, "beta"], "–": [150, "endash"], "•": [149, "bullet"] };
const wide = (c: string, bold: boolean, mono: boolean) => (mono ? 600 : /[ijlíï.,:;'|!·]/.test(c) ? 240 : /[ frt()[\]\-/I]/.test(c) ? 300 : /[MWmw%]/.test(c) ? 850 : /[A-ZÀ-Ú≤≥\u2212±×+<>=]/.test(c) ? 660 : 556) + (bold && !mono ? 30 : 0);

/** One table, two side by side, or some below each other, each with its own columns. */
const TABLES = ["one", "one", "one", "one", "one", "one", "beside", "below", "below", "below"] as const;
/** The size of the results, in parts of the size of the rest. */
const SIZES = [1, 1, 1, 1, 1, 1, 1, 0.8, 1.25, 1.5];

/** How wide a form makes its columns, in parts of the font size. */
const FORM: Record<Kind, [number, number]> = { code: [3, 6], name: [10, 20], flag: [1.2, 2.5], result: [4, 8], unit: [4, 8], range: [6, 12], before: [4, 8], method: [4, 7], date: [4, 7], drug: [9, 16], least: [3, 6], sensitive: [2, 7] };

/** One report on one or more pages, drawn with random habits of the programs that write PDFs. */
export function byHand(seed: number): Drawn {
  const r = chance(seed);
  const tags: string[] = [];
  const tag = <T extends string | number | boolean>(name: string, value: T): T => { tags.push(`${name}:${value}`); return value; };
  const how = tag("written", r.pick(["cell", "cell", "padded", "word", "moved", "letter", "kerned", "line"] as const));
  const spaces = tag("spaces", how === "word" || how === "moved" || how === "letter" ? r.pick(["written", "left out"] as const) : "written"); // Between words: a character of its own, or only a distance.
  const font = tag("font", how === "kerned" ? "named" : r.pick(["named", "mapped", "mono"] as const));
  const mono = font === "mono";
  const size = r.pick([6.5, 8, 9, 10, 11]);
  const spaced = !mono && how !== "line" && how !== "kerned" && r.is(0.12) ? r.between(-0.03, 0.03) * size : 0;
  const lead = tag("pitch", r.pick([1.15, 1.2, 1.35, 1.6, 2.1])) * size;
  const room = tag("gap", r.pick(["wide", "wide", "normal", "normal", "tight", "close"] as const));
  const gap = (how === "padded" && r.is(0.3) ? wide(" ", false, mono) / 1000 : { wide: r.between(2, 5), normal: r.between(1, 2), tight: r.between(0.4, 1), close: r.pick([0, r.between(0, 0.4), r.between(0, 0.4)]) }[room]) * size; // Or as wide as a space that fills up the cell.
  const doubled = r.is(0.06);
  const laid = tag("tables", r.pick(TABLES)), halves = laid === "beside";
  const width = (s: string, h = size, bold = false) => pieces(s).reduce((sum, p) => { const k = p.shift ? 0.62 : 1; return sum + [...p.s].reduce((w, c) => w + (wide(c, bold, mono) * h * k) / 1000 + spaced, 0); }, 0);

  // Words that do not fit their column go on in the next line.
  const wrap = (s: string, most: number, h = size, bold = false) => {
    const lines: string[] = [];
    for (const w of s.split(" ")) { const longer = `${lines.at(-1)} ${w}`; if (lines.length && width(longer, h, bold) <= most) lines[lines.length - 1] = longer; else lines.push(w); }
    return lines;
  };
  const parts: Part[] = [], aside: string[] = [];
  interface Ink { x: number; y: number; s: string; h: number; bold: boolean; page: number }
  const ink: Ink[] = [];
  const under: string[][] = [[]];
  let row = 0, page = 0, deep = 0;
  const HIGH = 10_000; // Between pages, in "parts".
  const put = (s: string, x: number, y: number, kind: Part["kind"], col: number, tableN: number, h = size, bold = false) => {
    ink.push({ x, y, s, h, bold, page });
    parts.push({ text: shown(s), x, end: x + width(s, h, bold), y: y + page * HIGH, h, kind, row, col, table: tableN, sheet: page });
  };
  const boldHead = r.is(0.6), wrapHead = r.is(0.25), shade = r.is(0.25), rules = r.pick(["", "", "row", "grid"]);
  const level = tag("cells", r.pick(["top", "top", "top", "bottom", "middle"] as const));
  const SIDES = ["left", "right", "centre", "comma"] as const;
  const side = tag("numbers", r.pick([...SIDES, "mixed"] as const)); // Mixed: every column in its own way.
  const headSide = tag("headings", r.pick(["same", "same", "left", "centre", "right"] as const));
  const columns = tag("columns", r.pick(["fitted", "fitted", "fixed"] as const)); // As wide as their texts, or as a form has them.
  const long = tag("long", columns === "fixed" ? r.pick(["wrapped", "cut", "over the edge"] as const) : "none");
  const folded = r.is(0.3);
  const big = tag("results", r.pick(SIZES)) * size, higher = r.pick([0, 0, 0.35, 0.72]) * (big - size); // Results in another size: on one line with the rest, centred or level at the top.

  let y = 40 + size, toX = 0;
  put(r.pick(["Informe d'anàlisi zimbrològica", "Informe de resultados inventado"]), 40, y, "text", 0, -1, size * 1.3, true);
  y += 2.2 * lead; row++;
  if (r.is(0.7)) {
    const name = r.pick(PEOPLE);
    put(`Nom: ${name}`, 40, y, "text", 0, -1);
    if (r.is(0.4)) { ink.pop(); ink.push({ x: 40, y, s: "Nom:", h: size, bold: false, page }, { x: 40 + width("Nom: "), y, s: name, h: size, bold: r.is(0.5), page }); } // Written on its own, and often bold.
    put(`Data: ${r.int(1, 28)}/03/2031`, 300, y, "text", 1, -1); y += lead; row++;
    put(`Petició: ${r.int(1e6, 9e6)}`, 40, y, "text", 0, -1); y += 2 * lead; row++;
    if (seed % 3 === 0) { // Dates right above the table look like headings.
      for (const [i, cell] of ["Data naix.:", "01/02/1960", "Data:", "06/05/2031"].entries()) put(cell, 40 + 11 * i * size, y, "text", i, -1);
      y += 1.5 * lead; row++;
    }
  }
  const start = y;
  let x0 = 40;
  for (let n = 0, most = laid === "one" ? 1 : halves ? 2 : r.int(2, 3); n < most; n++) {
    const t = table(r, halves ? SHAPES[r.int(0, 1)]! : r.pick(SHAPES), laid === "one" ? 24 : halves ? 8 : 10);
    if (laid === "below" && n) {
      y += 1.5 * lead;
      if (y > 700) { page++; under.push([]); y = 40 + size; }
      if (r.is(0.5)) { put(r.pick(SECTIONS), 40, y, "text", 0, -1, size, true); row++; y += 1.5 * lead; }
    }
    if (t.above) { put(t.above, x0, y, "text", 0, n); row++; y += lead; }
    const cols = t.kinds.map((kind, i) => {
      const [least, wide] = FORM[kind];
      const fixed = columns === "fixed" ? r.between(least, wide) * size : 0;
      const most = fixed ? (long === "wrapped" ? fixed : 1e3) : folded && kind === "name" ? 11 * size : folded && kind === "range" ? 9 * size : 1e3;
      const head = wrapHead ? t.heads[i]!.split(" ") : [t.heads[i]!];
      const high = kind === "result" ? big : size;
      const cut = (s: string) => { while (long === "cut" && width(s, high) > fixed) s = s.replace(/([\^_]\{[^}]*\}|.)$/, ""); return s.trimEnd(); };
      const cells = t.rows.map((q) => (q.cells?.[i] ? wrap(q.cells[i]!, most, high).map(cut).filter(Boolean) : []));
      const mixed = side === "mixed" && kind !== "name" && kind !== "drug";
      const across = mixed ? r.pick(SIDES) : side !== "mixed" && /result|before|date|least/.test(kind) ? side : kind === "flag" || kind === "unit" || kind === "sensitive" ? r.pick(["left", "left", "centre"] as const) : "left";
      const before = (s: string) => width(s.split(",")[0]!, high);
      const point = Math.max(0, ...cells.flat().map(before));
      return { kind, head, cells, across, before, point, high, x: 0, w: fixed || Math.max(...head.map((s) => width(s, size, boldHead)), ...cells.flat().map((s) => (across === "comma" ? point - before(s) : 0) + width(s, high))) };
    });
    let x = x0;
    for (const c of cols) { c.x = x; x += c.w + gap; }
    const end = x - gap;
    const heads = () => {
      const high = Math.max(...cols.map((c) => c.head.length));
      const upper = r.is(0.5);
      for (const [i, c] of cols.entries()) for (const [k, s] of c.head.entries()) if (s) {
        const w = width(s, size, boldHead);
        const across = headSide === "same" || !i ? c.across : headSide;
        put(s, c.x + (across === "right" || across === "comma" ? c.w - w : across === "centre" ? (c.w - w) / 2 : 0), y + (k + (upper ? 0 : high - c.head.length)) * lead, "head", i, n, size, boldHead);
      }
      row++;
      y += high * lead + 0.3 * size;
    };
    heads();
    for (const [k, q] of t.rows.entries()) {
      const high = Math.max(big / size, ...cols.map((c) => c.cells[k]!.length));
      if (!halves && y + high * lead > 780) { page++; under.push([]); y = 40 + size; if (r.is(0.8)) heads(); }
      if (q.text) { if (q.section) y += 0.4 * lead; put(q.text, x0, y, "text", 0, n, q.section ? size * r.pick([1, 1.15]) : size, q.section); row++; y += lead * (q.section ? 1.2 : 1); continue; }
      if (shade && k % 2) under[page]!.push(`.92 g ${x0 - 2} ${y - 0.9 * lead} ${end - x0 + 4} ${high * lead} re f 0 g`);
      if (rules) under[page]!.push(`.5 w ${x0 - 2} ${y + (high - 1) * lead + 0.28 * size} ${end - x0 + 4} 0 l S`);
      if (rules === "grid" && long !== "over the edge") for (const c of cols.slice(1)) under[page]!.push(`.5 w ${c.x - gap / 2} ${y - 0.85 * size} 0 ${high * lead} l S`);
      for (const [i, c] of cols.entries()) for (const [j, s] of c.cells[k]!.entries()) {
        const spare = high - c.cells[k]!.length;
        const w = width(s, c.high);
        const x = c.x + (c.across === "right" ? c.w - w : c.across === "centre" ? (c.w - w) / 2 : c.across === "comma" ? Math.min(c.point - c.before(s), Math.max(0, c.w - w)) : 0);
        put(s, x, y + (j + (level === "top" ? 0 : level === "bottom" ? spare : spare / 2)) * lead + (c.kind === "result" ? higher : 0), "cell", i, n, c.high);
      }
      row++;
      y += high * lead;
    }
    toX = Math.max(toX, end);
    deep = Math.max(deep, y);
    if (halves) x0 = Math.max(end, ...parts.filter((p) => p.table === n).map((p) => p.end)) + 3 * size;
    if (halves) y = start + (r.is(0.5) ? 0 : 0.5 * lead);
  }
  if (r.is(0.35)) { y = deep + 1.5 * lead; for (const s of wrap(PARAGRAPH, 515)) { put(s, 40, y, "text", 0, -1); row++; y += lead; } deep = y; } // Lines much longer than the columns above.
  const [w, h] = [Math.max(595, toX + 40, ...ink.map((i) => i.x + width(i.s, i.h, i.bold) + 10)), Math.max(842, deep + 60)];
  for (page = 0; page < under.length; page++) if (r.is(0.5)) { put(`Pàgina ${page + 1} de ${under.length}`, 40, h - 25, "text", 0, -1); row++; }

  // From here on: how the page is written, with "y" growing upwards.
  const code = (c: string) => (font === "mapped" ? PLACES.get(c)!.toString(16).padStart(4, "0") : (NAMED[c]?.[0] ?? c.charCodeAt(0)).toString(16).padStart(2, "0"));
  const hex = (s: string) => `<${[...s].map(code).join("")}>`;
  const scaled = r.is(0.3);
  const tail = tag("tail", how === "line" && r.is(0.5)) ? " " : "", moves = how === "line" && r.is(0.5); // A space after each cell. An instruction for each cell, or one for all.
  const show = (s: string, x: number, up: number, size: number, bold: boolean, body?: string) => `BT /${bold ? "B" : "Z"} ${scaled ? 1 : size} Tf ${spaced ? `${scaled ? spaced / size : spaced} Tc ` : ""}${scaled ? `${size} 0 0 ${size}` : "1 0 0 1"} ${x.toFixed(3)} ${up.toFixed(3)} Tm ${body ?? `${hex(s)} Tj`} ET\n`;
  const text = (i: Ink) => {
    let x = i.x, out = "";
    for (const p of pieces(i.s)) {
      const k = p.shift ? 0.62 : 1;
      const up = h - i.y + (p.shift === "^" ? 0.35 : p.shift === "_" ? -0.15 : 0) * i.h;
      const units = how === "word" || how === "moved" ? p.s.split(spaces === "written" ? /(?<= )/ : /(?<= )|(?= )/) : how === "letter" ? [...p.s] : [p.s + (how === "padded" && x + width(p.s, i.h * k, i.bold) > i.x + width(i.s, i.h, i.bold) - 0.01 ? " ".repeat(r.int(0, 3)) : "")];
      if (how === "moved") { // Word after word in one block.
        out += show("", x, up, i.h * k, i.bold, units.map((u) => { const by = width(u, i.h * k, i.bold); x += by; return `${u.trim() || spaces === "written" ? `${hex(u)} Tj ` : ""}${(by / (scaled ? i.h * k : 1)).toFixed(4)} 0 Td`; }).join(" "));
        continue;
      }
      for (const u of units) {
        const kerned = how === "kerned" ? `[${[...u].map((c, n) => `${hex(c)} ${n % 2 ? 20 : -20}`).join(" ")}] TJ` : undefined;
        if (u.trim() || spaces === "written") out += show(u, x, up, i.h * k, i.bold, kerned);
        x += width(u, i.h * k, i.bold);
      }
    }
    return out;
  };
  const pages = under.map((marks, n) => {
    let mine = ink.filter((i) => i.page === n);
    if (r.is(0.3)) mine.sort((a, b) => a.x - b.x || a.y - b.y); // Column by column.
    let out = "";
    if (how === "line") {
      // A whole line in one go, with jumps between its cells.
      const plain = mine.filter((i) => !/[\^_]\{/.test(i.s));
      mine = mine.filter((i) => !plain.includes(i));
      for (const line of Map.groupBy(plain, (i) => `${i.y} ${i.h} ${i.bold}`).values()) {
        line.sort((a, b) => a.x - b.x);
        /** Not before a cell exactly one space away: that would be the same as one text, also on the page. */
        const after = (i: Ink, k: number) => i.s + (line[k + 1] && Math.abs(line[k + 1]!.x - i.x - width(`${i.s} `, i.h, i.bold)) < 0.01 * i.h ? "" : tail);
        out += show("", line[0]!.x, h - line[0]!.y, line[0]!.h, line[0]!.bold, moves
          ? line.map((i, k) => (k ? `${((i.x - line[k - 1]!.x) / (scaled ? i.h : 1)).toFixed(4)} 0 Td ` : "") + `${hex(after(i, k))} Tj`).join(" ")
          : `[${line.map((i, k) => (k ? `${((-(i.x - line[k - 1]!.x - width(after(line[k - 1]!, k - 1), i.h, i.bold)) / i.h) * 1000).toFixed(1).replace(/^-?0\.0$/, "0.1")} ` : "") + hex(after(i, k))).join("")}] TJ`);
      }
    }
    out += mine.map((i) => text(i) + (doubled ? text({ ...i, x: i.x + 0.03 * i.h }) : "")).join("");
    const lines = marks.map((m) => m.replace(/(\S+) (\S+) (\S+) (\S+) (re f|l S)/, (_, x, y, w, d, op) => (op === "l S" ? `${x} ${h - y} m ${+x + +w} ${h - y - d} l S` : `${x} ${h - y - d} ${w} ${d} re f`))).join("\n");
    return `${lines}\n${out}`;
  });
  const extras = r.pick(["none", "none", "none", "logo", "margin", "watermark", "signature"] as const);
  tag("extra", extras);
  if (extras === "logo") pages[0] += `q 90 0 0 30 ${w - 130} ${h - 38} cm /Im Do Q\n`;
  if (extras === "margin") { pages[0] += `BT 0 Tc /Z 7 Tf 0 1 -1 0 18 300 Tm ${hex("Registre inventat 44-Z")} Tj ET\n`; aside.push("Registre inventat 44-Z"); }
  if (extras === "watermark") { pages[0] = `.9 g BT /B 70 Tf .707 .707 -.707 .707 150 250 Tm ${hex("ESBORRANY")} Tj ET 0 g\n${pages[0]}`; aside.push("ESBORRANY"); }

  // The page may be stored turned, and is shown upright all the same; or the table lies on its side for the reader too.
  const turn = tag("turned", r.pick([0, 0, 0, 0, 90, 180, 270]));
  const lying = turn === 90 || turn === 270 ? tag("lying", aside.length === 0 && r.is(0.4)) : false;
  const cm = { 0: "", 90: `0 1 -1 0 ${h} 0 cm\n`, 180: `-1 0 0 -1 ${w} ${h} cm\n`, 270: `0 -1 1 0 0 ${w} cm\n` }[turn]!;
  const alphabet = LETTERS.map((c) => `<${code(c)}> <${c.codePointAt(0)!.toString(16).padStart(4, "0")}>`);
  const cmap = `/CIDInit /ProcSet findresource begin begincmap 1 begincodespacerange <0000> <ffff> endcodespacerange ${alphabet.length} beginbfchar ${alphabet.join(" ")} endbfchar endcmap end`;
  const about = "/FontDescriptor<</Type/FontDescriptor/FontName/Zimbre/Flags 32/FontBBox[0 -200 1000 900]/ItalicAngle 0/Ascent 800/Descent -200/CapHeight 700/StemV 80>>";
  const zimbre = (bold: boolean) => (font === "mapped"
    ? `<</Type/Font/Subtype/Type0/BaseFont/Zimbre/Encoding/Identity-H/ToUnicode ${6 + 2 * pages.length} 0 R/DescendantFonts[<</Type/Font/Subtype/CIDFontType2/BaseFont/Zimbre/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/W[3[${LETTERS.map((c) => wide(c, bold, mono)).join(" ")}]]${about}>>]>>`
    : `<</Type/Font/Subtype/Type1/BaseFont/Zimbre/FirstChar 32/LastChar 255/Widths[${Array.from({ length: 224 }, (_, i) => wide(Object.entries(NAMED).find(([, [n]]) => n === i + 32)?.[0] ?? String.fromCharCode(i + 32), bold, mono)).join(" ")}]/Encoding<</Type/Encoding/BaseEncoding/WinAnsiEncoding/Differences[${Object.values(NAMED).map(([n, name]) => `${n}/${name}`).join(" ")}]>>${about}>>`);
  const file = pdf(pages.map((p) => cm + p), {
    rotate: lying ? 0 : turn, paper: turn % 180 ? [h, w] : [w, h], fonts: { Z: zimbre(false), B: zimbre(true) }, objects: [`<</Length ${cmap.length}>>stream\n${cmap}\nendstream`],
    squeeze: r.is(0.5) ? (d) => d : undefined, packed: tag("packed", r.is(0.2)), annotation: extras === "signature" ? `<</Type/Annot/Subtype/Widget/FT/Sig/T(s)/Rect[400 20 500 60]/AP<</N 3 0 R>>>>` : undefined,
  });
  return { file, parts, aside, tags };
}

// ---- Printed by Chrome ----

const html = (s: string) => pieces(s).map((p) => { const t = p.s.replaceAll("&", "&amp;").replaceAll("<", "&lt;"); return p.shift ? `<su${p.shift === "^" ? "p" : "b"}>${t}</su${p.shift === "^" ? "p" : "b"}>` : t; }).join("");

/** The same kind of report as a web page. Every text that must come out carries its place in the report. */
export function asHtml(seed: number): { page: string; aside: string[]; again: boolean; landscape: boolean; lying: boolean; tags: string[] } {
  const r = chance(seed);
  const tags: string[] = [];
  const tag = <T extends string | number | boolean>(name: string, value: T): T => { tags.push(`${name}:${value}`); return value; };
  const size = r.pick([8, 9, 10, 11, 12, 13.33]);
  const font = tag("font", r.pick(["Arial", "Helvetica", "Times New Roman", "Verdana", "Courier New", "Georgia", "Trebuchet MS", "Tahoma", "Menlo", "system-ui"]));
  const built = tag("built", r.pick(["table", "table", "table", "grid", "flex"] as const));
  const own = tag("style", built === "table" ? r.pick(["own", "own", "own", "own", "none", "1 px", "0 px"] as const) : "own"); // A table without any style of the page has 1 px around each text, and 2 px between the cells.
  const room = tag("gap", own === "own" ? r.pick(["wide", "wide", "normal", "normal", "tight", "close"] as const) : "close");
  const gap = { wide: r.between(1, 2.5), normal: r.between(0.5, 1), tight: r.between(0.2, 0.5), close: r.between(0, 0.2) }[room] * size; // On both sides of a cell.
  const upDown = tag("padding", r.pick([0, 1, 2, 4, 7]));
  const level = tag("cells", r.pick(["top", "middle", "middle", "bottom", "baseline"] as const));
  const side = tag("numbers", r.pick(["left", "right", "center", "mixed"] as const)), headSide = tag("headings", r.pick(["same", "same", "left", "center", "right"] as const));
  const width = r.pick(["auto", "100%", "100%"]);
  const rules = tag("rules", r.pick(["none", "row", "grid", "stripes"] as const));
  const laid = tag("tables", r.pick(TABLES)), halves = laid === "beside", landscape = tag("landscape", r.is(0.2)), lying = tag("lying", !halves && r.is(0.08)), watermark = tag("watermark", !lying && r.is(0.1));
  const folded = tag("narrow", r.is(0.4)); // Names and ranges go on in the next line.
  let row = 0;
  const cell = (s: string, kind: Part["kind"], col: number, n: number, name: string, more = "") => `<${name} data-at="${kind} ${row} ${col} ${n}" ${more}>${html(s)}</${name}>`;
  const one = (n: number) => {
    const t = table(r, halves ? SHAPES[r.int(0, 1)]! : r.pick(SHAPES), halves || lying ? 8 : laid === "below" ? 12 : r.pick([10, 24, 60]));
    const across = t.kinds.map((k) => (/name|drug/.test(k) ? "left" : side === "mixed" ? r.pick(["left", "right", "center"]) : /result|before|date|least/.test(k) ? side : /flag|unit|sensitive/.test(k) ? r.pick(["left", "left", "center"]) : "left"));
    const style = (i: number, head = false) => `style="text-align:${head && i && headSide !== "same" ? headSide : across[i]}${folded && /name|range/.test(t.kinds[i]!) ? `;max-width:${(t.kinds[i] === "name" ? 11 : 9) * size}px` : ""}"`;
    const real = built === "table";
    const [line, box] = real ? ["tr", "td"] : ["div", "div"];
    const tracks = `grid-template-columns:${t.kinds.map((k) => (k === "name" ? "3fr" : k === "range" ? "2.5fr" : k === "flag" ? ".6fr" : "1.6fr")).join(" ")}`;
    const open = (more = "") => `<${line} class="line ${more}" ${built === "grid" ? `style="${tracks}"` : ""}>`;
    const rows = t.rows.map((q) => {
      row++;
      if (q.text) return real ? `<tr class="line">${cell(q.text, "text", 0, n, "td", `colspan="${t.kinds.length}" class="${q.section ? "section" : "note"}"`)}</tr>` : cell(q.text, "text", 0, n, "div", `class="${q.section ? "section" : "note"}"`);
      return `${open()}${q.cells!.map((s, i) => cell(s, "cell", i, n, box, `class="${t.kinds[i]}" ${style(i)}`)).join("")}</${line}>`;
    });
    row++;
    const head = `${open("head")}${t.heads.map((s, i) => cell(s, "head", i, n, real ? "th" : "div", `class="${t.kinds[i]}" ${style(i, true)}`)).join("")}</${line}>`;
    row++;
    const above = t.above ? cell(t.above, "text", 0, n, "div") : "";
    return above + (real ? `<table><thead>${head}</thead><tbody>${rows.join("")}</tbody></table>` : `<div class="all">${head}${rows.join("")}</div>`);
  };
  const text = (s: string, name: string, more = "") => { row++; return cell(s, "text", 0, -1, name, more); };
  const table1 = `table { border-collapse: ${r.pick(["collapse", "separate; border-spacing: 0"])}; width: ${width} } td, th { padding: ${upDown}px ${gap}px }`;
  const plain = { own: table1, none: `table { width: ${width} }`, "1 px": `table { border-collapse: collapse; width: ${width} } td, th { padding: 1px }`, "0 px": `table { border-collapse: collapse; width: ${width} } td, th { padding: 0 }` }[own];
  const wide = landscape !== lying ? 1040 : 710;
  const page = `<!DOCTYPE html><meta charset="utf-8"><style>
@page { margin: 0 } * { box-sizing: border-box } body { margin: 0; padding: 40px; width: ${wide + 80}px; font: ${size}px "${font}"; line-height: ${r.pick(["normal", "1.15", "1.4", "1.7"])}; letter-spacing: ${r.is(0.12) ? 0.02 : 0}em; ${r.is(0.2) ? "font-variant-numeric: tabular-nums;" : ""} }
.lying { transform-origin: 0 0; transform: translateX(${landscape ? 710 + 40 : 1040}px) rotate(90deg) } h1 { font-size: 1.5em; margin: 0 0 1em }
${plain} .line { break-inside: avoid } .line > div { padding: ${upDown}px ${gap}px } td, th, .line > div { vertical-align: ${level}; overflow-wrap: break-word } .line { ${rules === "row" ? "border-bottom: 1px solid #999" : ""} }
${built === "table" ? "" : `.line { display: ${built}; align-items: ${level === "middle" ? "center" : level === "bottom" ? "end" : level === "top" ? "start" : "baseline"} } .line > div { flex: 1.6; min-width: 0 } .line > .name { flex: 3 } .line > .range { flex: 2.5 } .line > .flag { flex: .6 }`}
${rules === "grid" ? "td, th, .line > div { border: 1px solid #bbb }" : rules === "stripes" ? ".line:nth-child(even) { background: #e8eef4 }" : ""} th, .head { font-weight: ${r.pick(["bold", "normal"])}; ${r.is(0.2) ? `font-size: .85em;` : ""} }
.section { font-weight: bold; padding: .5em ${gap}px } .note { font-style: italic; padding: 0 ${gap}px } sup, sub { white-space: nowrap; font-size: ${r.pick(["smaller", "60%", "75%"])} } .result { font-weight: ${r.pick(["normal", "normal", "bold"])} } td.result, .line:not(.head) > .result { font-size: ${tag("results", r.pick(SIZES))}em }
.all, table { margin-bottom: 1.5em }
.two { display: flex; gap: 30px } .two > * { flex: 1; min-width: 0 } .mark { position: absolute; left: 180px; top: 400px; font-size: 90px; transform: rotate(-40deg); color: rgba(0,0,0,.1) }</style>
<body><div class="paper">${text("Informe d'anàlisi zimbrològica", "h1")}<p>${text(`Pacient: ${r.pick(PEOPLE)}`, "span")}</p>${halves ? `<div class="two">${one(0)}${one(1)}</div>` : laid === "below" && !lying ? one(0) + one(1) + one(2) : one(0)}${lying ? "" : `<p>${text(PARAGRAPH, "span")}</p>`}<p>${text("Validat per la Dra. Zimbra Quillón", "span")}</p></div>${watermark ? "<div class=mark>ESBORRANY</div>" : ""}`;
  return { page, aside: watermark ? ["ESBORRANY"] : [], again: built === "table", landscape, lying, tags };
}

/** Runs in the page: where each line of each text stands. */
const MEASURE = `(() => {
  const found = [], pen = document.createElement("canvas").getContext("2d");
  for (const el of document.querySelectorAll("[data-at]")) {
    const [kind, row, col, table] = el.dataset.at.split(" ");
    const css = getComputedStyle(el), h = parseFloat(css.fontSize);
    pen.font = css.fontWeight + " " + css.fontSize + " " + css.fontFamily;
    const deep = pen.measureText("x").fontBoundingBoxDescent;
    const walk = document.createTreeWalker(el, 4);
    let line, shift = "";
    for (let node; (node = walk.nextNode());) {
      const small = node.parentElement.localName === "sup" ? "^" : node.parentElement.localName === "sub" ? "_" : "";
      for (let i = 0; i < node.length; i++) {
        const range = document.createRange();
        range.setStart(node, i); range.setEnd(node, i + 1);
        const box = [...range.getClientRects()].filter((b) => b.width).at(-1);
        if (!box) continue;
        if (!line || box.left < line.end - h || box.top + scrollY > line.y - (small ? 0 : 0.2 * h)) { if (shift) line.text += "}"; shift = ""; line = { text: "", x: box.left, y: box.bottom + scrollY - deep, h, kind, row: +row, col: +col, table: +table }; found.push(line); }
        if (small !== shift) { line.text += (shift ? "}" : "") + (small ? small + "{" : ""); shift = small; }
        line.text += node.data[i];
        if (node.data[i].trim()) line.end = box.right;
        if (!small) line.y = box.bottom + scrollY - deep;
      }
    }
    if (shift) line.text += "}";
  }
  for (const line of found) if (/^\\^\\{[(*][^}]*\\}$/.test(line.text)) line.text = line.text.slice(2, -1); // A mark such as (1) or *, raised but alone on its line.
  return found;
})()`;

/** Prints one report. "send" speaks to one tab of Chrome. */
export async function byChrome(seed: number, send: (method: string, params?: object) => Promise<any>): Promise<Drawn> {
  const { page, aside, again, landscape, lying, tags } = asHtml(seed);
  const { frameTree } = await send("Page.getFrameTree");
  await send("Page.setDocumentContent", { frameId: frameTree.frame.id, html: page });
  const { result, exceptionDetails } = await send("Runtime.evaluate", { expression: MEASURE, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception.description);
  if (lying) await send("Runtime.evaluate", { expression: `document.querySelector(".paper").className = "lying"` });
  const { data } = await send("Page.printToPDF", { landscape, printBackground: true, preferCSSPageSize: false, paperWidth: 8.27, paperHeight: 11.69, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
  return { file: Buffer.from(data, "base64"), parts: (result.value as Part[]).map((p) => ({ ...p, text: shown(p.text.trim()) })), aside, again, tags };
}
