import type { Shape } from "./agent.ts";
import { INSPECT_LABELS, INSPECT_ROLES, INSPECT_TAGS } from "./labels.ts";
import type { Appointment, Medication, ReadResult } from "./lms.ts";

/** Page text is untrusted: drops terminal control characters and characters that reorder text. Keeps line breaks. */
export const clean = (s: string) =>
  // oxlint-disable-next-line no-control-regex
  s.replace(/\r\n?|[\u2028\u2029]/g, "\n").replace(/\t/g, " ").replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f\u200e\u200f\u202a-\u202e\u2066-\u2069\u061c]/g, "");

const deepClean = (value: unknown): unknown =>
  typeof value === "string" ? clean(value) : Array.isArray(value) ? value.map(deepClean) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deepClean(v)])) : value;

// Facts about LMS itself, from its public pages and code, that a list on its own would not reveal.
const LIMITS = {
  meds: ["Medicines dispensed by a hospital are not shown in La Meva Salut."],
  appointments: ["La Meva Salut may leave out visits: some centres are not connected yet, and it hides a source that fails to load."],
};
const EMPTY = "If you expected something here, look at the Chrome window before you rely on this.";
const PARTIAL = "This list has more pages than the tool can read. It is PARTIAL. See the rest in the Chrome window.";

export function json(result: ReadResult): string {
  const { screen, readAt, person, items, allPagesRead, lmsNotices } = result;
  return JSON.stringify(deepClean({
    schemaVersion: 1,
    source: "La Meva Salut",
    kind: screen === "meds" ? "activePrescriptions" : "upcomingAppointments",
    readAt,
    person: person.name,
    representedBy: person.representedBy,
    status: items.length ? "ok" : "empty",
    allPagesRead,
    lmsNotices,
    limits: [...(allPagesRead ? [] : [PARTIAL]), ...(items.length ? [] : [EMPTY]), ...LIMITS[screen]],
    items,
  }), null, 2);
}

export function human(result: ReadResult): string {
  const { screen, person, items, allPagesRead, lmsNotices } = result;
  const out: string[] = [`Person: ${line(person.name)}${person.representedBy === null ? "" : ` (opened from the account of ${line(person.representedBy)})`}`, `Read:   ${new Date(result.readAt).toLocaleString("en-GB")}`, ""];
  const what = screen === "meds" ? "active prescriptions" : "upcoming appointments";
  if (!allPagesRead) out.push(`WARNING: ${PARTIAL}`, "");
  out.push(items.length ? `${items.length} ${items.length === 1 ? what.slice(0, -1) : what}` : `La Meva Salut shows no ${what}.`, "");
  for (const [i, item] of items.entries()) out.push(...("asNeeded" in item ? medication(item, i + 1) : appointment(item, i + 1)), "");
  for (const notice of lmsNotices) out.push(`La Meva Salut says: ${block(notice, 4)}`);
  for (const limit of [...(items.length ? [] : [EMPTY]), ...LIMITS[screen]]) out.push(`Note: ${limit}`);
  return out.join("\n");
}

const line = (s: string) => clean(s).replace(/\s*\n\s*/g, " ");
/** Indents every extra line, so page text can never look like a new field or item. */
const block = (s: string, indent: number) => clean(s).split("\n").join(`\n${" ".repeat(indent)}`);
const WIDTH = 24;
const field = (name: string, value: string | null) => `   ${name.padEnd(WIDTH - 4)} ${value === null ? "(not found on the page)" : block(value, WIDTH)}`;

function medication(m: Medication, n: number): string[] {
  const { prescriber: p, lastDispensing: d } = m;
  const nothing = d.product === null && d.date === null && d.place === null;
  return [
    `${n}. ${line(m.name)}${m.asNeeded ? "  [only if needed]" : ""}`,
    field("Active ingredient", m.activeIngredient),
    field("Dose and frequency", m.doseAndFrequency),
    ...m.mealDoses.map((x) => field(`  ${line(x.meal)}`, x.dose)),
    field("Route", m.route),
    field("Duration", m.duration),
    field("Valid", m.validity),
    field("Comments", m.comments),
    field("Prescriber", p.name),
    field("  Specialty", p.specialty),
    field("  Centre", p.centre),
    ...(nothing ? [field("Last dispensing", null)] : [field("Last dispensing", d.date), field("  Product", d.product), field("  Place", d.place)]),
    field("Availability", m.availability),
    ...m.notices.map((x) => field("LMS warning", x)),
  ];
}

function appointment(a: Appointment, n: number): string[] {
  return [
    `${n}. ${line(a.date ?? "(date not found on the page)")}, ${line(a.time ?? "(time not found on the page)")}`,
    field("Type", a.type),
    field("How", a.modality),
    field("Centre", a.centre),
    field(a.place ? line(a.place.label) : "Place", a.place?.value ?? null),
    field("Service", a.service),
    field("Professional", a.professional),
    field("Notes", a.notes),
    ...a.notices.map((x) => field("LMS warning", x)),
  ];
}

/** Every word printed here comes from this tool's own lists. The page only supplies positions in them. */
export function outline(shape: Shape): string {
  const out: string[] = [];
  const word = (list: string[], i: number, other: string) => (i === -1 ? null : i === -2 ? other : list[i]!);
  const walk = ([tag, role, label, text, frame, kids]: Shape, depth: number, times: number) => {
    const parts = [word(INSPECT_TAGS, tag, "other-element")];
    if (role !== -1) parts.push(`role=${word(INSPECT_ROLES, role, "other")}`);
    if (label !== -1) parts.push(label === -2 ? "label=(hidden)" : `label="${INSPECT_LABELS[label]}"`);
    if (text !== -1) parts.push(text === -2 ? "(text hidden)" : `"${INSPECT_LABELS[text]}"`);
    if (frame) parts.push(frame === 1 ? "[frame, same site]" : "[frame, other site, not readable]");
    if (times > 1) parts.push(`x${times}`);
    out.push(`${"  ".repeat(depth)}${parts.join(" ")}`);
    for (let i = 0; i < kids.length; ) {
      let same = 1;
      while (i + same < kids.length && JSON.stringify(kids[i + same]) === JSON.stringify(kids[i])) same++;
      walk(kids[i]!, depth + 1, same);
      i += same;
    }
  };
  walk(shape, 0, 1);
  return out.join("\n");
}
