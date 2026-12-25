// Every failure the user can see. Messages are fixed text: they never carry page text, names or addresses.
export const ERRORS = {
  internal: [1, "Something went wrong inside the tool. Nothing was read."],
  usage: [2, "Unknown command, or a day that is not accepted. Write a day as YYYY-MM-DD: Monday to Friday from today on for slots and book, 1990-01-01 up to today for reports. Run: salud help"],
  not_logged_in: [3, "No session is open. Run: salud login"],
  session_expired: [4, "La Meva Salut ended the session. The window was closed. Run: salud login"],
  person_unclear: [5, "Could not tell whose record is open. Choose a person in the La Meva Salut window, then try again."],
  person_changed: [6, "The record now open is not the person you confirmed at login. Nothing is shown. Choose that person again in the Chrome window, or run salud logout and then salud login."],
  blocked: [7, "La Meva Salut is showing a page that needs you: a waiting room, a check, a notice, a refusal, or the site in a language other than Catalan or Spanish or translated by Chrome. Look at the Chrome window. The tool stopped and will not work around it. If a slot is on screen that you did not choose, do not send it: leave that page."],
  page_changed: [8, "The page does not look as expected, so nothing is shown. This does NOT mean the list is empty. Check it in the Chrome window."],
  old_screen: [9, "Your account has the old version of this screen, which this tool cannot read yet. This does NOT mean the list is empty. You can run: salud inspect meds (or appointments, or reports)"],
  temporary: [10, "La Meva Salut did not answer properly. This does NOT mean the list is empty. Try again in a few minutes."],
  busy: [11, "Another salud command is still running. Wait for it to finish."],
  unsafe_session: [12, "The session folder does not belong to you or is open to others. The tool will not use it."],
  already_open: [13, "A session is already open. Run: salud logout first."],
  chrome_missing: [14, "Google Chrome could not be started. Install it in /Applications."],
  cancelled: [15, "Stopped before finishing. Nothing is shown."],
  login_unfinished: [16, "The login does not look finished. Go to the La Meva Salut home page in the Chrome window, then try again."],
  several_tabs: [17, "More than one tab is open in the login window. Keep only the La Meva Salut tab, then try again."],
  session_closed: [18, "The Chrome window was closed or the time limit passed, so the session ended. Run: salud login"],
  no_report: [20, "There is no report with that number. La Meva Salut lists {count}, numbered from 1. To see them, run salud reports, with --from if you used it"],
  no_pdf: [21, "La Meva Salut offers no document for that report, only what the list shows. An image can only be opened in the Chrome window."],
  list_changed: [22, "This number belongs to a list that is not the one you last saw in this session, so it may mean something else now. Nothing is shown. Ask for the list again: salud reports, with --from if you used it, or salud slots"],
  pdf_picture: [23, "This report is a picture, not text, so no values are shown. To see the original in the Chrome window, repeat the command with --window at the end."],
  pdf_unclear: [24, "The text of this report cannot be read for certain, so no values are shown. To see the original in the Chrome window, repeat the command with --window at the end."],
  pdf_broken: [25, "This report is damaged, locked or larger than 20 MB, so no values are shown. To try the original in the Chrome window, repeat the command with --window at the end."],
  no_link: [26, "There is no link to that page here. Your centre or your record may not have it, the screen may be the old version, or La Meva Salut did not load it: try again. This does NOT mean there is nothing to see."],
  ai_off: [27, "AI access is off for this session. Only the person at the terminal can allow it: salud logout, then salud login --ai"],
  too_long: [28, "This is too long to hand to an AI safely, so nothing is shown. The patient can read it with salud in the terminal."],
  telling_page: [29, "The structure of this page alone could give away the reason for your visit, so it is not shown."],
  no_reason: [30, "There is no reason with that number. La Meva Salut lists {count}, numbered from 1. To see them, run salud slots"],
  slot_gone: [31, "La Meva Salut does not show that day and hour as free now, or proposes another one, or the day is out of the tool's reach: it looks from the first day proposed up to four weeks after that week. La Meva Salut shows the same when something fails on its side. Nothing is booked, and nothing is ready to send. To see the free hours, run salud slots with the number of the reason and the day"],
  booking_open: [32, "It is still not known what became of an earlier booking, so no new one is started. Look at your appointments first."],
  visit_exists: [33, "Your agenda already has a visit on that day at that hour. No booking was started."],
  booking_unknown: [34, "UNKNOWN: the tool cannot tell whether the visit is booked. This does NOT mean that it is not. The agenda does not show it, or could not be read. La Meva Salut can go on showing an older copy of the agenda for about five minutes. Do not send it again before you know. Wait five minutes, look at the agenda in the Chrome window or with salud appointments, or call your centre."],
  booking_waiting: [35, "A booking is on screen in the Chrome window. It waits for the patient, who sends it or not."],
  no_booking: [36, "No prepared booking is open."],
  still_sending: [37, "La Meva Salut may still be sending a booking or a request, so the tool leaves that page alone. Wait a little and try again. If you see that nothing is being sent, leave that page yourself in the Chrome window."],
  not_deleted: [38, "The temporary data could not all be deleted. It is still in ~/Library/Caches/salud-cli and can hold your login and pages you saw. If your disk is full, free some space. Then run: salud status"],
  unsupported: [19, "This version only works on macOS."],
} as const satisfies Record<string, readonly [number, string]>;

export type ErrorCode = keyof typeof ERRORS;

export class SaludError extends Error {
  readonly code: ErrorCode;
  /** Takes the place of {count} in the message. */
  readonly count: number | undefined;
  constructor(code: ErrorCode, count?: number) {
    super(code);
    this.code = code;
    this.count = count;
  }
}

/** Unknown failures become "internal": their own message could hold page text. */
export const codeOf = (error: unknown): ErrorCode => (error instanceof SaludError ? error.code : "internal");

export const messageOf = (error: unknown): string => ERRORS[codeOf(error)][1].replace("{count}", String(error instanceof SaludError ? error.count : ""));
