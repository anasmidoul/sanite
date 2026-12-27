import type { Shape } from "./agent.ts";
import { INSPECT_LABELS, INSPECT_ROLES, INSPECT_TAGS, type Screen } from "./labels.ts";
import type { Appointment, Booking, Diagnosis, Finished, Medication, Notification, OpenedReport, Outcome, PastVisit, Person, ReadResult, Reason, Report, Waiting } from "./lms.ts";
import type { PdfPage } from "./pdf.ts";
import type { PageView } from "./portal.ts";
import { plainWords, type Region, SECTIONS } from "./regions.ts";

/** Page text is untrusted: drops terminal control characters, and characters that reorder or hide text. Keeps line breaks. */
export const clean = (s: string) =>
  // oxlint-disable-next-line no-control-regex
  s.replace(/\r\n?|[\u2028\u2029]/g, "\n").replace(/\t/g, " ").replace(/(?!\xad)[\x00-\x09\x0b-\x1f\x7f-\x9f\ufff9-\ufffb\p{Default_Ignorable_Code_Point}]/gu, "");

export const deepClean = (value: unknown): unknown =>
  typeof value === "string" ? clean(value) : Array.isArray(value) ? value.map(deepClean) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deepClean(v)])) : value;

const HOSPITAL = "Medicines dispensed by a hospital are not shown in La Meva Salut.";
const SOURCE = "Some appointments may be missing without any warning: La Meva Salut hides a source that fails to load. If your health centre (CAP) does not use its new booking system, visits there can be missing too.";
const TITLE = "La Meva Salut picks some titles itself, and a title can name another speciality than the visit has. Trust the service more.";
const DIAGNOSES = "Only the name and one date are read. The centre, the professional and related reports are on the page of each one, in the Chrome window. Only a health professional can say what a diagnosis means for you now.";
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
  reports: ["OLDER REPORTS MAY BE MISSING. La Meva Salut lists only the period above. For older ones, ask for an earlier first day."],
  notifications: ["The tool opened no notification. As far as La Meva Salut's public page code shows, listing them marks none as read. Some may have a link that the list does not show."],
  diagnoses: ["These are the ones that La Meva Salut calls active. The inactive ones are a list of their own.", DIAGNOSES],
  "past-diagnoses": ["These are the ones that La Meva Salut calls inactive. It writes \"inactive since\" on them, but its page code puts the first day of the diagnosis there. So do not take that date for the day it ended.", DIAGNOSES],
  "waiting-lists": ["Only operations: a visit or a test that you are waiting for is not here. La Meva Salut says that a new one takes some time to appear.", "The guide date is not an appointment. The longest wait is a general rule and the average is of that centre: neither says when it is your turn."],
};
const KINDS: Record<Screen, [json: string, words: string]> = {
  meds: ["activePrescriptions", "active prescriptions"], "previous-meds": ["previousPrescriptions", "finished prescriptions"],
  appointments: ["upcomingAppointments", "upcoming appointments"], "past-appointments": ["pastAppointments", "past appointments"], reports: ["reports", "reports"],
  notifications: ["notifications", "notifications"], diagnoses: ["activeDiagnoses", "active diagnoses"], "past-diagnoses": ["inactiveDiagnoses", "inactive diagnoses"], "waiting-lists": ["surgeryWaitingLists", "surgery waiting lists"],
};
const MORE = "Where moreInWindow is true, La Meva Salut shows more on that item than is given here, for example an attached document or further notes. It can matter, such as how to prepare for a visit. See it in the Chrome window.";
const EMPTY = "If you expected something here, look at the Chrome window before you rely on this.";
/** Without past visits, LMS's agenda leaves out their section. It gives no reason. */
const NO_PAST = "La Meva Salut shows the same when they did not load, or when all of them were by video.";
const ifEmpty = (screen: Screen) => (screen === "past-appointments" ? [NO_PAST, EMPTY] : [EMPTY]);
const PARTIAL = "This list has more pages than the tool can read. It is PARTIAL. See the rest in the Chrome window.";
const MISCOUNT = "The number of items read does not match La Meva Salut's own count, or it gave none. This list may be PARTIAL. Check it in the Chrome window.";
const partial = (screen: Screen) => (["reports", "notifications", "diagnoses", "past-diagnoses"].includes(screen) ? MISCOUNT : PARTIAL);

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
  out.push(items.length ? `${items.length} ${items.length === 1 ? what.replace(/es$|s$/, (end) => (end === "es" ? "is" : "")) : what}` : `La Meva Salut shows no ${what}${period ? ` between ${period.from} and ${period.to}` : ""}.${screen === "past-appointments" ? " This does NOT mean that you have had none." : ""}`, "");
  for (const [i, item] of items.entries()) out.push(...("asNeeded" in item ? medication(item, i + 1) : "number" in item ? report(item) : "active" in item ? diagnosis(item, i + 1) : "guideDate" in item ? waiting(item, i + 1) : "endDate" in item ? finished(item, i + 1) : "lines" in item ? pastVisit(item, i + 1) : "unread" in item ? notification(item, i + 1) : appointment(item, i + 1)), "");
  for (const notice of lmsNotices) out.push(`La Meva Salut says: ${block(notice, 4)}`);
  for (const limit of [...(items.length ? [] : ifEmpty(screen)), ...LIMITS[screen]]) out.push(`Note: ${limit}`);
  return out.join("\n");
}

export const heading = (person: Person, readAt?: string) =>
  `Person: ${line(person.name)}${person.representedBy === null ? "" : ` (opened from the account of ${line(person.representedBy)})`}${readAt ? `\nRead:   ${new Date(readAt).toLocaleString("en-GB")}` : ""}`;

export const inWindow = ({ person, readAt, report: r }: OpenedReport) => [
  heading(person, readAt), "", ...report(r), "",
  "This report is open in a new tab of the Chrome window. Close that tab when you finish. The tool saves no file.",
  "It also closes when the session does: at salud logout, or after 24 hours.",
].join("\n");

/** Breaks a line that starts at the margin and has no columns to keep, so that the terminal does not break it at its own first column. */
const fold = (text: string, columns: number) => (/^ |\S {2}/.test(text) ? [text] : text.match(new RegExp(`.{1,${Math.max(20, columns - 3)}}(?= |$)|.{${Math.max(20, columns - 3)}}`, "gu")) ?? [text]).map((l) => `   ${l.trimEnd()}`.trimEnd());

export const REPORT_NOTES = [
  "this is the text of the report as it is written. Colours, drawings and marks are not shown. Text that is hidden on the page, for example white on white, is printed too.",
  "before you rely on a value, compare it with the original: repeat the command with --window at the end.", "only a health professional can interpret the results.",
];

/** The text of one report. Every line of the page is set in, so it can never look like a line of this tool. */
export const opened = ({ person, readAt, report: r }: OpenedReport, pages: PdfPage[], columns: number): string => [heading(person, readAt), "", ...report(r), "", document(pages, columns)].join("\n");

/** The text of a PDF, as it is written. */
export function document(pages: PdfPage[], columns: number): string {
  const out: string[] = [];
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
const BY_LMS = "press «Accedir» («Acceder») on La Meva Salut's page in the Chrome window";
/** One sentence for each answer, so that none can be taken for another. */
const OUTCOMES: Record<Outcome, string> = {
  reasons: "Reasons for a primary care visit that La Meva Salut lists",
  slots: "La Meva Salut proposes a free slot. Nothing is reserved or booked.",
  none_online: `La Meva Salut says it has no appointments online for this reason now. Your centre may still have some: call it. ${SAID_OR_FAILED}`,
  professional_unavailable: `La Meva Salut says that your professional is not available, so it proposes nothing online. ${SAID_OR_FAILED} Try later, or call your centre.`,
  callback_or_request_only: "There are no slots to choose for this reason. La Meva Salut only takes a written request, and your centre then contacts you. The tool writes and sends nothing: go on in the Chrome window yourself.",
  document_request: "This reason is a request for a document, not an appointment. The tool sends nothing: go on in the Chrome window yourself.",
  too_many_pending: "La Meva Salut takes no new request now, because you already have too many appointments or requests waiting. Its page code sets the limit at 7.",
  has_visit: `The booking site shows no hours for this, because you already have a visit of this kind. It takes only one at a time with each professional. To see the free hours, that visit must be cancelled first, and its own hour is then gone, also if no better one is free: salud cancel. Or call your centre, or ${BY_LMS}.`,
  asks_questions_first: `La Meva Salut asks you questions before it proposes anything for this reason, and the tool never answers for you. ${BY_HAND}`,
  other_list: `This reason opens another list of reasons, which this tool does not open. ${BY_HAND}`,
  ready: "Nothing is booked yet.",
  unknown_reason: `The tool does not know what this reason opens. ${BY_HAND}`,
};
/** The same where the older booking site needs other words. */
const OLDER_OUTCOMES: Partial<Record<Outcome, string>> = {
  reasons: "Visits with a day and an hour on the booking site of your centre",
  slots: "Free days and hours on the booking site of your centre. Nothing is reserved or booked.",
  none_online: `The calendar of the booking site shows no day from Monday to Friday that can be chosen in the next months. This is not certain. Call your centre, or ${BY_LMS} to look yourself.`,
};
const meaningOf = ({ outcome, older }: Pick<Booking, "outcome" | "older">) => (older && OLDER_OUTCOMES[outcome]) || OUTCOMES[outcome];
export const EMERGENCY = "This is not for emergencies. If you need help now, call 112, or 061 Salut Respon.";
const REASON_NOTES = [
  "These are the reasons that La Meva Salut's page lists, not what your centre offers. Only asking for one reason shows whether it has a free slot.",
  "Asking for one sends the reason to La Meva Salut, which may record it. What is marked \"only in the window\" you must do yourself in the Chrome window. The tool never opens La Meva Salut's AI assistant, which can book by itself.",
];
const SLOT_NOTES = [
  "A slot shown here is not reserved. It can be gone a minute later.",
  "Some hours may be later than professionals recommend for this reason. La Meva Salut marks them only after you choose one, so the tool cannot tell which.",
];
const OLDER_SLOT_NOTES = ["A slot shown here is not reserved. It can be gone a minute later.", "To see the free days of another month, type any day of that month."];
const olderNotes = ({ others = [] }: NonNullable<Booking["older"]>) => [
  "Your centre still uses La Meva Salut's older booking site. The tool opens it in a second tab, and closes that tab when it has finished there.",
  `That site has more: ${others.map(line).join("; ") || "vaccines, phone calls, sick leave, the medication plan"}. The tool leaves these out: they send a request at once, or ask you something first. For those, use the Chrome window.`,
];
const NO_LIST = "The tool did not find that site's list of your visits. So it can show free hours, but it books nothing there: it could not check the result.";
/** Before the lines of an error or a list that say what was on that site. */
export const REPORT = "Nothing in them is about you: only yes or no, and words of a fixed list.";
const DAY = {
  hours: "",
  none: "Full. La Meva Salut says that there are no hours on this day.",
  closed: "Full. La Meva Salut offers no hours on this day.",
  outside: "The tool did not look at this day. It looks from the first day that La Meva Salut proposes up to four weeks after that week. For other days, use the Chrome window.",
};

const OLDER_DAY: Partial<typeof DAY> = {
  none: "The booking site marks this day as free, but showed no hours for it. Somebody may just have taken the last one, or the site is slow. Try again, or try another day.",
  closed: "Full. The booking site offers no hours on this day.",
  outside: `The tool did not get to this day. It goes at most two months past the month of the first free day, and the site's calendar can end before that. For other days, ${BY_LMS}.`,
};
const dayText = (shown: keyof typeof DAY, older: Booking["older"]) => (older && OLDER_DAY[shown]) || DAY[shown];
const weekday = (day: string) => new Date(day).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });

const bookingLimits = ({ outcome, left, older }: Pick<Booking, "outcome" | "left" | "older">) => {
  const goesOn = ["callback_or_request_only", "document_request", "asks_questions_first", "other_list", "unknown_reason"].includes(outcome);
  return [EMERGENCY, ...(outcome === "reasons" ? (older ? olderNotes(older) : REASON_NOTES) : []), ...(outcome === "slots" ? (older ? OLDER_SLOT_NOTES : SLOT_NOTES) : []), ...(older?.link === false ? [NO_LIST] : []), ...(left || goesOn || outcome === "ready" ? [] : ["The tool could not leave the booking page by itself. It sent nothing. Leave it in the Chrome window with \"Sortir\" or \"Salir\"."])];
};

/** In place of the visits on the older booking site, if an earlier booking was there. */
export const SITE = {
  empty: "The tool found no visit there. That is not certain: look at that list, which is now open in the Chrome window.",
  unread: `The tool could not read the list there now. That is where you started the booking, so the visit can be booked even if you do not see it above. To look yourself, ${BY_LMS}, if that button is still there, and then «Veure les teves cites» or «Consulta o anul·la les teves cites» («Ver tus citas» in Spanish).`,
};

/** What became of the tool's press when the agenda does not show the visit. */
export const PAGES = {
  confirmed: "La Meva Salut opened its page for a confirmed visit, so do not send it again. Only the agenda is still missing it.",
  refused: "La Meva Salut opened its error page after the booking was sent.",
  waits: "NOT BOOKED YET. The tool pressed nothing: the box for why you want the visit is still empty, holds other words or is too short for these, or the site does not let its last button be pressed.",
  "no box": "NOT BOOKED YET. The tool pressed nothing: that page has no box for the reason in your own words, so nobody there would read them.",
  asks: "The last button was pressed, but the booking site still shows that page, or a question or a message. Look at the Chrome window. If it asks you something, only you can answer it.",
  other: "The tool did NOT press the last button, because that page had changed, or another tab of that site is open. So the visit is booked only if somebody pressed that button in the Chrome window. Look there.",
};

/** Everything about free slots but the person. */
export const bookingData = ({ readAt, outcome, reasons, reason, proposal, day, lmsNotices, left, older }: Omit<Booking, "person">) =>
  deepClean({
    schemaVersion: 1, source: "La Meva Salut", kind: outcome === "reasons" ? "bookingReasons" : "freeSlots", readAt, outcome, meaning: meaningOf({ outcome, older }), lmsNotices, limits: bookingLimits({ outcome, left, older }),
    ...(outcome === "reasons" ? { items: reasons } : { reason, proposal, day: day && { ...day, ...(DAY[day.shown] ? { meaning: dayText(day.shown, older) } : {}) }, ...(older ? { freeDays: older.days } : {}) }),
  }) as { meaning: string; items?: Reason[] };

export function booking(result: Booking, asJson: boolean): string {
  const { readAt, person, outcome, reasons, reason, proposal, day, lmsNotices, older } = result;
  if (asJson) return JSON.stringify({ ...bookingData(result), ...(deepClean({ person: person.name, representedBy: person.representedBy }) as object) }, null, 2);
  const out = [heading(person, readAt), ""];
  if (reason) out.push(`Reason ${reason.number}: ${line(reason.title)}`, "");
  if (outcome !== "ready") out.push(meaningOf(result), ""); // Then "book" says it, right before its question.
  let section = "";
  for (const r of reasons) {
    if (r.section !== section) out.push(line(section = r.section));
    const why = r.kind ? REASON_KINDS[r.kind] : "not known to this tool";
    out.push(`   ${String(r.number).padStart(2)}. ${line(r.title)}${why && `  [only in the window: ${why}]`}`);
  }
  if (reasons.length) out.push("");
  // The older site's first free day is the one whose hours follow.
  if (proposal && !(older && outcome === "slots")) {
    const known = (name: string, key: "modality" | "professional" | "service" | "place") => (proposal[key] || (proposal.notFound.includes(key)) ? [field(name, proposal[key])] : []);
    out.push(
      outcome === "ready" ? "Ready to book" : "First free slot", field("Date", `${proposal.date} (${line(proposal.dateText) || weekday(proposal.date)})`), field("Time", proposal.time), ...known("How", "modality"), ...(older ? [field("Professional", "this site gives the name only after booking")] : known("Professional", "professional")),
      ...known("Service", "service"), field("Centre", proposal.centre), ...known("Place", "place"), "",
    );
  }
  if (day) out.push(`${day.hours.length ? "Free hours" : "Hours"} on ${day.date}${older ? ` (${weekday(day.date)})` : ""}`, `   ${day.hours.length ? day.hours.map(line).join("  ") : dayText(day.shown, older)}`, "");
  const others = older?.days.filter((d) => d !== day?.date) ?? [];
  if (others.length) out.push(`Other free days in ${new Date(others[0]!).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}`, ...(others.map((d) => `${weekday(d).slice(0, 3)} ${d}`).join("  ").match(/.{1,70}(?=  |$)/g) ?? []).map((l) => `   ${l.trim()}`), "");
  for (const notice of lmsNotices) out.push(`${older ? "The booking site" : "La Meva Salut"} says: ${block(notice, 4)}`);
  for (const limit of bookingLimits(result).slice(1)) out.push(`Note: ${limit}`);
  if (older?.seen) out.push(`To help to fix that, report the lines below. ${REPORT}`, older.seen);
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

const diagnosis = (d: Diagnosis, n: number) => [`${n}. ${line(d.name ?? "(name not found on the page)")}`, field(d.active ? "Active since" : "Date shown", d.date)];

const waiting = (w: Waiting, n: number) => [
  `${n}. ${line(w.name ?? "(name not found on the page)")}`,
  field("State", w.status), ...(w.about.length ? [...w.about, ...(w.about.length === 1 ? ["(La Meva Salut shows only one of the two)"] : [])] : [null]).map((l, i) => field(i ? "" : "Kind and centre", l)), ...(w.sentFrom === null && !w.notFound.includes("sentFrom") ? [] : [field("Sent from", w.sentFrom)]), field("On the list since", w.includedOn), field("Operation", w.intervention),
  ...(w.guideDate === null ? [] : [field("Guide date", `${w.guideDate} (not an appointment)`)]), field("Longest wait set", w.longestWait), field("Average wait there", w.averageWait),
];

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

/** What must always be said about a page of another region's portal. Fixed texts only. */
export const pageNotes = (view: PageView, { sections, warn }: Region): string[] => [
  ...(view.missing ? ["THE TOOL DID NOT FIND THE WAY to that part. This is only the page that is open now. This does NOT mean that there is nothing: look for its entry among the numbered buttons."] : []),
  ...(view.loading ? ["THE PAGE WAS STILL LOADING when the tool stopped waiting. What is missing here can still come: read the page again."] : []),
  ...(view.changed ? ["A button that can change something was pressed. Only what the site itself writes above says what happened. If it does not clearly say that the visit is booked or cancelled, this is UNKNOWN: look at the list of the visits, and do not press it again."] : []),
  ...(view.away ? ["The button opened another site in a tab of its own. The tool does not read it. The patient can see it in the Chrome window."] : []),
  ...(view.late ? ["THIS DOCUMENT CAN BE ANOTHER ONE: it is the same as the last one, or something that was asked for before was still on its way. Compare its title and date with the one you wanted."] : []),
  ...(view.question ? ["The site waits for an answer to this question. 1 says yes to it, 2 says no."] : []),
  ...(view.more ? ["There seem to be more pages, or more than is shown: this is only what is on screen now."] : []),
  ...(view.pictures ? ["This page also shows a picture or a document that the tool does not read. The patient can see it in the Chrome window."] : []),
  ...(view.elsewhere.length ? ["A part of this page comes from another site, and the tool does not read it. The patient can see it in the Chrome window."] : []),
  ...(view.pdf === "other" ? ["A file came that the tool cannot read. The patient can see it in the Chrome window, or in its downloads."] : []),
  ...(warn ?? []).filter(([words]) => plainWords(view.lines.join(" ")).includes(plainWords(words))).map(([, warning]) => `IMPORTANT: ${warning}`),
  "Colours are not shown, and a sign can be missing. Some sites mark a value that is too high or too low only with them.",
  ...(view.section && sections[view.section]?.note ? [sections[view.section]!.note!] : []),
];

export const sectionList = ({ sections }: Region): string => Object.entries(SECTIONS).filter(([name]) => Object.hasOwn(sections, name)).map(([name, what]) => `   ${name.padEnd(20)}${what}`).join("\n");

export const pageText = (view: PageView, region: Region): string => [
  `${region.portal} (${region.name})`, `Read: ${new Date(view.readAt).toLocaleString("en-GB")}`, "",
  ...(view.lines.length ? view.lines.map((l) => `  ${line(l)}`) : ["(the page shows no text)"]), "",
  ...pageNotes(view, region).map((n) => `Note: ${n}`),
  "Note: this is the text of the page as the site writes it. Compare it with the Chrome window before you rely on it.",
].join("\n");
