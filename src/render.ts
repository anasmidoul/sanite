import type { Shape } from "./agent.ts";
import { INSPECT_LABELS, INSPECT_ROLES, INSPECT_TAGS, type Screen } from "./labels.ts";
import type { Appointment, Booking, Finished, Medication, Notification, OpenedReport, Outcome, PastVisit, Person, ReadResult, Reason, Report } from "./lms.ts";
import type { PdfPage } from "./pdf.ts";

/** Page text is untrusted: drops terminal control characters, and characters that reorder or hide text. Keeps line breaks. */
export const clean = (s: string) =>
  // oxlint-disable-next-line no-control-regex
  s.replace(/\r\n?|[\u2028\u2029]/g, "\n").replace(/\t/g, " ").replace(/(?!\xad)[\x00-\x09\x0b-\x1f\x7f-\x9f\ufff9-\ufffb\p{Default_Ignorable_Code_Point}]/gu, "");

export const deepClean = (value: unknown): unknown =>
  typeof value === "string" ? clean(value) : Array.isArray(value) ? value.map(deepClean) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deepClean(v)])) : value;

const HOSPITAL = "Medicines dispensed by a hospital are not shown in La Meva Salut.";
const SOURCE = "Some appointments may be missing without any warning: La Meva Salut hides a source that fails to load. If your health centre (CAP) does not use its new booking system, visits there can be missing too.";
const TITLE = "La Meva Salut picks some titles itself, and a title can name another speciality than the visit has. Trust the service more.";
// Facts about LMS itself, from its public pages and code, that a list on its own would not reveal.
const LIMITS: Record<Screen, string[]> = {
  meds: [HOSPITAL, "A \"-\" or a missing last dispensing can also mean that La Meva Salut could not load it.",
    "Not read here: the format, type of treatment and number of a prescription, and the group and code of the professional. See the Chrome window."],
  "previous-meds": [
    "These prescriptions are finished. Only their name and end date are shown here.",
    "Older ones may be missing. When La Meva Salut has none to show, it speaks of the last 3 years only. With a list, it names no period.",
    HOSPITAL,
  ],
  appointments: [SOURCE, TITLE, "A \"-\", a field that was not found, or no word about an attached document can also mean that La Meva Salut could not load it, or not in time.",
    "Not read here: how to contact the centre, and what can be done with a visit, such as changing it. See the Chrome window."],
  "past-appointments": [SOURCE, TITLE, "Not in this list: a visit from earlier today, which is still among the upcoming ones, an eConsulta, and a video visit of more than a year ago."],
  reports: ["OLDER REPORTS MAY BE MISSING. La Meva Salut lists only the period above. For older ones, ask for an earlier first day, for example: reports --from 2020-01-31"],
  notifications: ["The tool opened no notification. As far as La Meva Salut's public page code shows, listing them marks none as read. Some may have a link that the list does not show."],
};
const KINDS: Record<Screen, [json: string, words: string]> = {
  meds: ["activePrescriptions", "active prescriptions"], "previous-meds": ["previousPrescriptions", "finished prescriptions"],
  appointments: ["upcomingAppointments", "upcoming appointments"], "past-appointments": ["pastAppointments", "past appointments"], reports: ["reports", "reports"],
  notifications: ["notifications", "notifications"],
};
const MORE = "Where moreInWindow is true, La Meva Salut shows more on that item than is given here, for example an attached document or further notes. It can matter, such as how to prepare for a visit. See it in the Chrome window.";
const EMPTY = "If you expected something here, look at the Chrome window before you rely on this.";
/** Without past visits, LMS's agenda leaves out their section. It gives no reason. */
const NO_PAST = "La Meva Salut shows the same when they did not load, or when all of them were by video.";
const ifEmpty = (screen: Screen) => (screen === "past-appointments" ? [NO_PAST, EMPTY] : [EMPTY]);
const PARTIAL = "This list has more pages than the tool can read. It is PARTIAL. See the rest in the Chrome window.";
const MISCOUNT = "The number of items read does not match La Meva Salut's own count, or it gave none. This list may be PARTIAL. Check it in the Chrome window.";
const partial = (screen: Screen) => (screen === "reports" || screen === "notifications" ? MISCOUNT : PARTIAL);

/** Everything but the person's name. */
export const envelope = ({ screen, readAt, items, allPagesRead, lmsNotices, period }: Omit<ReadResult, "person">) =>
  deepClean({
    schemaVersion: 1,
    source: "La Meva Salut",
    kind: KINDS[screen][0],
    readAt,
    status: items.length ? "ok" : "empty",
    ...(period === undefined ? {} : { period }),
    allPagesRead,
    lmsNotices,
    limits: [...(allPagesRead ? [] : [partial(screen)]), ...(items.length ? [] : ifEmpty(screen)), ...(items.some((item) => "moreInWindow" in item && item.moreInWindow) ? [MORE] : []), ...LIMITS[screen]],
    items,
  }) as { limits: string[]; items: object[]; [key: string]: unknown };

export function json(result: ReadResult): string {
  const { items, ...rest } = envelope(result);
  const { name, representedBy } = result.person;
  return JSON.stringify({ ...rest, ...(deepClean({ person: name, representedBy }) as object), items }, null, 2);
}

export function human(result: ReadResult): string {
  const { screen, person, items, allPagesRead, lmsNotices, period } = result;
  const out = [heading(person, result.readAt)];
  if (period !== undefined) out.push(`Period: ${period ? `${period.from} to ${period.to}` : "(not found on the page)"}`);
  out.push("");
  const what = KINDS[screen][1];
  if (!allPagesRead) out.push(`WARNING: ${partial(screen)}`, "");
  out.push(items.length ? `${items.length} ${items.length === 1 ? what.slice(0, -1) : what}` : `La Meva Salut shows no ${what}${period ? ` between ${period.from} and ${period.to}` : ""}.`, "");
  for (const [i, item] of items.entries()) out.push(...("asNeeded" in item ? medication(item, i + 1) : "number" in item ? report(item) : "endDate" in item ? finished(item, i + 1) : "lines" in item ? pastVisit(item, i + 1) : "unread" in item ? notification(item, i + 1) : appointment(item, i + 1)), "");
  for (const notice of lmsNotices) out.push(`La Meva Salut says: ${block(notice, 4)}`);
  for (const limit of [...(items.length ? [] : ifEmpty(screen)), ...LIMITS[screen]]) out.push(`Note: ${limit}`);
  return out.join("\n");
}

export const heading = (person: Person, readAt?: string) =>
  `Person: ${line(person.name)}${person.representedBy === null ? "" : ` (opened from the account of ${line(person.representedBy)})`}${readAt ? `\nRead:   ${new Date(readAt).toLocaleString("en-GB")}` : ""}`;

export const inWindow = ({ person, readAt, report: r }: OpenedReport) => [
  heading(person, readAt), "", ...report(r), "",
  "This report is open in a new tab of the Chrome window. Close that tab when you finish. The tool saves no file.",
  "It also closes when the session does: after 15 minutes without a command.",
].join("\n");

/** Breaks a line that starts at the margin and has no columns to keep, so that the terminal does not break it at its own first column. */
const fold = (text: string, columns: number) => (/^ |\S {2}/.test(text) ? [text] : text.match(new RegExp(`.{1,${Math.max(20, columns - 3)}}(?= |$)|.{${Math.max(20, columns - 3)}}`, "gu")) ?? [text]).map((l) => `   ${l.trimEnd()}`.trimEnd());

export const REPORT_NOTES = [
  "this is the text of the report as it is written. Colours, drawings and marks are not shown. Text that is hidden on the page, for example white on white, is printed too.",
  "before you rely on a value, compare it with the original: repeat the command with --window at the end.", "only a health professional can interpret the results.",
];

/** The text of one report. Every line of the page is set in, so it can never look like a line of this tool. */
export function opened({ person, readAt, report: r }: OpenedReport, pages: PdfPage[], columns: number): string {
  const out = [heading(person, readAt), "", ...report(r), ""];
  const width = Math.max(...pages.map((p) => p.width)) + 3;
  if (width > columns) out.push(`WARNING: make this window at least ${width} characters wide. In a narrower one, lines break and a value can end up under the wrong name.`, "");
  for (const [i, page] of pages.entries()) {
    out.push(`--- Page ${i + 1} of ${pages.length} ---`, ...(page.lines.length ? page.lines : ["(no text)"]).flatMap((l) => fold(line(l), columns)));
    if (page.sideways.length) out.push("--- Written sideways on this page ---", ...page.sideways.flatMap((l) => fold(line(l), columns)));
    if (page.pictures) out.push(`Note: this page also has ${page.pictures} picture(s). What they show is not printed here.`);
    out.push("");
  }
  out.push(...REPORT_NOTES.map((n) => `Note: ${n}`));
  return out.join("\n");
}

/** Why the tool cannot look for hours. Only a reason without such a word can be asked for. */
const REASON_KINDS: Record<NonNullable<Reason["kind"]>, string> = {
  slots: "", asks_questions_first: "asks you questions first", request_only: "a written request, no hours", other_list: "opens another list",
};
const BY_HAND = "The tool pressed nothing. The Chrome window shows the list: go on there yourself.";
const SAID_OR_FAILED = "La Meva Salut shows the same when something fails on its side, so this is not certain.";
/** One sentence for each answer, so that none can be taken for another. */
const OUTCOMES: Record<Outcome, string> = {
  reasons: "Reasons for a primary care visit that La Meva Salut lists",
  slots: "La Meva Salut proposes a free slot. Nothing is reserved or booked.",
  none_online: `La Meva Salut says it has no appointments online for this reason now. Your centre may still have some: call it. ${SAID_OR_FAILED}`,
  professional_unavailable: `La Meva Salut says that your professional is not available, so it proposes nothing online. ${SAID_OR_FAILED} Try later, or call your centre.`,
  callback_or_request_only: "There are no slots to choose for this reason. La Meva Salut only takes a written request, and your centre then contacts you. The tool writes and sends nothing: go on in the Chrome window yourself.",
  document_request: "This reason is a request for a document, not an appointment. The tool sends nothing: go on in the Chrome window yourself.",
  too_many_pending: "La Meva Salut takes no new request now, because you already have too many appointments or requests waiting. Its page code sets the limit at 7.",
  not_available_here: "La Meva Salut is showing its old booking page now, which opens another application that this tool cannot read. This does NOT mean there are no slots. Look in the Chrome window, or call your centre.",
  asks_questions_first: `La Meva Salut asks you questions before it proposes anything for this reason, and the tool never answers for you. ${BY_HAND}`,
  other_list: `This reason opens another list of reasons, which this tool does not open. ${BY_HAND}`,
  ready: "Nothing is booked yet.",
  unknown_reason: `The tool does not know what this reason opens. ${BY_HAND}`,
};
export const EMERGENCY = "This is not for emergencies. If you need help now, call 112, or 061 Salut Respon.";
const REASON_NOTES = [
  "These are the reasons that La Meva Salut's page lists, not what your centre offers. Only asking for one reason shows whether it has a free slot.",
  "Asking for one sends the reason to La Meva Salut, which may record it. What is marked \"only in the window\" you must do yourself in the Chrome window. The tool never opens La Meva Salut's AI assistant, which can book by itself.",
];
const SLOT_NOTES = [
  "A slot shown here is not reserved. It can be gone a minute later.",
  "Some hours may be later than professionals recommend for this reason. La Meva Salut marks them only after you choose one, so the tool cannot tell which.",
];
const DAY = {
  hours: "",
  none: `La Meva Salut shows no hours for this day. ${SAID_OR_FAILED}`,
  closed: `La Meva Salut does not let this day be chosen. This does NOT mean that it is full. ${SAID_OR_FAILED}`,
  outside: "The tool did not look at this day. It looks from the first day that La Meva Salut proposes up to four weeks after that week. For other days, use the Chrome window.",
};

const bookingLimits = ({ outcome, left }: Pick<Booking, "outcome" | "left">) => {
  const goesOn = ["callback_or_request_only", "document_request", "asks_questions_first", "other_list", "unknown_reason"].includes(outcome);
  return [EMERGENCY, ...(outcome === "reasons" ? REASON_NOTES : []), ...(outcome === "slots" ? SLOT_NOTES : []), ...(left || goesOn || outcome === "ready" ? [] : ["The tool could not leave the booking page by itself. It sent nothing. Leave it in the Chrome window with \"Sortir\" or \"Salir\"."])];
};

/** What became of the tool's press when the agenda does not show the visit. */
export const PAGES = {
  confirmed: "La Meva Salut opened its page for a confirmed visit, so do not send it again. Only the agenda is still missing it.",
  refused: "La Meva Salut opened its error page after the booking was sent.",
  other: "The tool did NOT press the last button: the prepared slot is no longer on screen as it was, or something else is there with it. Look at the Chrome window. If nobody pressed that button, nothing was sent.",
};

/** Everything about free slots but the person. */
export const bookingData = ({ readAt, outcome, reasons, reason, proposal, day, lmsNotices, left }: Omit<Booking, "person">) =>
  deepClean({
    schemaVersion: 1, source: "La Meva Salut", kind: outcome === "reasons" ? "bookingReasons" : "freeSlots", readAt, outcome, meaning: OUTCOMES[outcome], lmsNotices, limits: bookingLimits({ outcome, left }),
    ...(outcome === "reasons" ? { items: reasons } : { reason, proposal, day: day && { ...day, ...(DAY[day.shown] ? { meaning: DAY[day.shown] } : {}) } }),
  }) as { items?: Reason[] };

export function booking(result: Booking, asJson: boolean): string {
  const { readAt, person, outcome, reasons, reason, proposal, day, lmsNotices } = result;
  if (asJson) return JSON.stringify({ ...bookingData(result), ...(deepClean({ person: person.name, representedBy: person.representedBy }) as object) }, null, 2);
  const out = [heading(person, readAt), ""];
  if (reason) out.push(`Reason ${reason.number}: ${line(reason.title)}`, "");
  out.push(OUTCOMES[outcome], "");
  let section = "";
  for (const r of reasons) {
    if (r.section !== section) out.push(line(section = r.section));
    const why = r.kind ? REASON_KINDS[r.kind] : "not known to this tool";
    out.push(`   ${String(r.number).padStart(2)}. ${line(r.title)}${why && `  [only in the window: ${why}]`}`);
  }
  if (reasons.length) out.push("");
  if (proposal) {
    out.push(
      outcome === "ready" ? "Ready in the Chrome window" : "First free slot", field("Date", `${proposal.date} (${line(proposal.dateText)})`), field("Time", proposal.time), field("How", proposal.modality), field("Professional", proposal.professional),
      field("Service", proposal.service), field("Centre", proposal.centre), ...(proposal.place || proposal.notFound.includes("place") ? [field("Place", proposal.place)] : []), "",
    );
  }
  if (day) out.push(`${day.hours.length ? "Free hours" : "Hours"} on ${day.date}`, `   ${day.hours.length ? day.hours.map(line).join("  ") : DAY[day.shown]}`, "");
  for (const notice of lmsNotices) out.push(`La Meva Salut says: ${block(notice, 4)}`);
  for (const limit of bookingLimits(result).slice(1)) out.push(`Note: ${limit}`);
  return out.join("\n");
}

/** Text of the page on one line. */
export const line = (s: string) => clean(s).replace(/\s*\n\s*/g, " ");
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
    ...(m.moreInWindow ? [field("NOT SHOWN HERE", "La Meva Salut shows more on this prescription. See the Chrome window.")] : []),
    ...m.notices.map((x) => field("LMS warning", x)),
  ];
}

const finished = (m: Finished, n: number) => [`${n}. ${line(m.name ?? "(name not found on the page)")}`, field("Finished on", m.endDate)];

const when = (a: { date: string | null; time: string | null }, n: number) => `${n}. ${line(a.date ?? "(date not found on the page)")}, ${line(a.time ?? "(time not found on the page)")}`;

const pastVisit = (a: PastVisit, n: number) => [when(a, n), field("Type", a.type), field("How", a.modality), ...(a.lines.length ? a.lines : [null]).map((l, i) => field(i ? "" : "Also shown", l))];

const notification = (m: Notification, n: number) => [
  `${n}. ${line(m.date)}  ${line(m.title ?? "(title not found on the page)")}`,
  field("Unread", m.unread ? "yes" : "no"),
  field("Text", m.body),
  ...(m.linkText === null && !m.notFound.includes("linkText") ? [] : [field("Link shown as", m.linkText)]),
];

function appointment(a: Appointment, n: number): string[] {
  return [
    when(a, n),
    field("Type", a.type),
    field("How", a.modality),
    field("Centre", a.centre),
    field(a.place ? line(a.place.label) : "Place", a.place?.value ?? null),
    field("Service", a.service),
    field("Professional", a.professional),
    field("Notes", a.notes),
    ...(a.moreInWindow ? [field("NOT SHOWN HERE", "La Meva Salut shows more on this visit, for example an attached document. See the Chrome window.")] : []),
    ...a.notices.map((x) => field("LMS warning", x)),
  ];
}

function report(r: Report): string[] {
  return [
    `${r.number}. ${line(r.date ?? "(date not found on the page)")}  ${line(r.title ?? "(title not found on the page)")}`,
    field("Centre - service", r.centreAndService),
    field("Files", [r.pdf && "PDF", r.image && "image"].filter(Boolean).join(", ") || "none"),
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
    if (frame) parts.push(["", "[frame, same site]", "[frame, other site, not readable]", "[frame, still empty]", "[frame, same site, not shown]"][frame]!);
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
