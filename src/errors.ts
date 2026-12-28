// Every failure the user can see. Messages are fixed text: they never carry page text, names or addresses.
export const ERRORS = {
  internal: [1, "Something went wrong inside the tool. Nothing was read."],
  usage: [2, "The tool does not know this command, or the day or hour in it is not right. Write a day like 2020-01-31 or 31/01/2020, and an hour like 09:30. For a visit: a day from Monday to Friday, from today on. For reports: a day from 1990-01-01 to today. To see all commands: sanite help"],
  not_logged_in: [3, "No session is open. Run: sanite login"],
  session_expired: [4, "La Meva Salut ended the session. The window was closed. Run: sanite login"],
  person_unclear: [5, "Could not tell whose record is open. Choose a person in the La Meva Salut window, then try again. If you have already finished sanite login, run sanite logout and then sanite login."],
  person_changed: [6, "The record now open is not the person you confirmed at login. Nothing is shown. Choose that person again in the Chrome window, or run sanite logout and then sanite login."],
  blocked: [7, "The site is showing something that needs you, so the tool stopped. Look at the Chrome window. It can be a waiting room, a check, a notice, a refusal, or a page that is not in Catalan or Spanish or that Chrome has translated. The tool will not work around it. If you see a visit there that you did not choose, do not send it: leave that page."],
  page_changed: [8, "The page does not look as expected, so nothing is shown (check {count}). This does NOT mean that there is nothing. See it in the Chrome window."],
  old_screen: [9, "Your account has the older version of this page, which this tool cannot read yet. This does NOT mean that it is empty."],
  temporary: [10, "The site did not answer properly. This does NOT mean that there is nothing. Try again in a few minutes."],
  busy: [11, "Another sanite command is still running. Wait for it to finish. If it is asking you something in another terminal window, answer it there."],
  unsafe_session: [12, "The session folder does not belong to you or is open to others. The tool will not use it."],
  already_open: [13, "You already have a session open, so you can go on. To start again, run sanite logout first."],
  chrome_missing: [14, "Google Chrome could not be started. Install it in /Applications."],
  cancelled: [15, "Stopped before finishing. Nothing is shown."],
  login_unfinished: [16, "The login does not look finished. Go to your own page of the site in the Chrome window, then try again."],
  several_tabs: [17, "More than one tab is open in the login window. Keep only the tab of your health portal, then try again."],
  session_closed: [18, "The Chrome window was closed or the time limit passed, so the session ended. Run: sanite login"],
  no_report: [20, "There is no report with that number. La Meva Salut lists {count}, numbered from 1. To see them, run sanite reports, with --from if you used it"],
  no_pdf: [21, "La Meva Salut offers no document for that report, only what the list shows. An image can only be opened in the Chrome window: sanite window shows it."],
  list_changed: [22, "The tool cannot be sure what this number means now: you have not seen the list since you logged in, or the list has changed. Nothing is shown. See the list first, then use its number. For reports: sanite reports (with --from if you used it). For visits: sanite slots"],
  pdf_picture: [23, "This report is a picture, not text, so no values are shown."],
  pdf_unclear: [24, "The tool is not certain how to read this report, and a wrong value would be worse than none, so no values are shown (check {count})."],
  pdf_broken: [25, "This report is damaged, locked or larger than 20 MB, so no values are shown."],
  no_link: [26, "The tool found no way to that page in La Meva Salut now. Your centre or your record may not have it, or something did not load: try once more. This does NOT mean that there is nothing to see."],
  ai_off: [27, "AI access is off for this session. Only the person at the terminal can allow it: sanite logout, then sanite login --ai"],
  too_long: [28, "This is too long to hand to an AI safely, so nothing is shown. The patient can read it with sanite in the terminal."],
  telling_page: [29, "The structure of this page alone could give away the reason for your visit, so it is not shown."],
  no_reason: [30, "There is no reason with that number. La Meva Salut lists {count}, numbered from 1. To see them, run sanite slots"],
  slot_gone: [31, "Nothing is booked. That day and hour is not shown as free now, or the day is too far away for this tool, or something failed. To see the free hours, run sanite slots with the number of the reason and the day"],
  booking_open: [32, "It is not known whether an earlier booking went through, so no new one is started. Look at the list of your visits, or call your centre. When you know, run: sanite book"],
  visit_exists: [33, "You already have a visit on that day at that hour. No booking was started."],
  booking_unknown: [34, "UNKNOWN: the tool cannot tell whether the visit is booked. This does NOT mean that it is not. Do not book it again before you know, and if the Chrome window (sanite window) still shows it, do not press its last button. The list of your visits can be out of date for about five minutes. After that, run sanite book: it shows your visits and asks you what became of this one. Or call your centre."],
  booking_waiting: [35, "A booking is on screen in the Chrome window. It waits for the patient, who sends it or not."],
  no_booking: [36, "No prepared booking is open."],
  still_sending: [37, "La Meva Salut may still be sending a booking or a request, so the tool leaves that page alone. Wait a little and try again. If you see that nothing is being sent, leave that page yourself in the Chrome window, or close it if it is in a second tab."],
  not_deleted: [38, "The temporary data could not all be deleted. It is still in ~/Library/Caches/sanite and can hold your login and pages you saw. If your disk is full, free some space. Then run: sanite status"],
  other_site: [39, "La Meva Salut opened your centre's booking page in a new tab, but this tool does not know that page, or it did not load. You can go on there yourself in the Chrome window. To help to add it here, report only the name of that site, which stands at the start of its address, never the whole address."],
  no_list: [40, "The tool did not find the list of your visits on your centre's older booking site. So it books nothing there: it could not check the result. You can book that visit there yourself, in the Chrome window. If that site is not open there, press «Accedir» («Acceder») on La Meva Salut's page."],
  cancel_unknown: [41, "UNKNOWN: the tool pressed the button to cancel that visit, but cannot tell whether La Meva Salut did it. If the Chrome window (sanite window) asks you something, answer it there. Then look at the list: sanite cancel. If the visit is still there, it is not cancelled. If it is not, only your centre can tell for certain."],
  no_cancel: [42, "The tool finds no button that certainly cancels that visit, or there is no visit with that number. Nothing was cancelled. Do it yourself on the booking site, or call your centre."],
  cancel_elsewhere: [43, "Nothing was cancelled. Your centre uses La Meva Salut's new booking pages, and this tool cannot cancel there yet. In the Chrome window (sanite window), open the visit in your agenda and press «Anul·lar la cita» («Anular la cita» in Spanish)."],
  portal_login: [44, "The site asks for a login there. Log in yourself in the Chrome window, and then repeat this. Some portals end the login after a few minutes without use."],
  no_section: [45, "This tool does not know a way to that part of this region's portal. To see the page that is open and its numbered buttons: sanite page"],
  never_pressed: [46, "The tool does not press that one: it changes something other than a visit, or leads to another site. You can do it yourself in the Chrome window: sanite window"],
  needs_yes: [47, "That button can change something, so it needs the patient's yes first. Nothing was pressed."],
  pressed_before: [48, "That button was already pressed on this very page, and the tool never presses twice something that can book or cancel. Look at the list of your visits first: sanite appointments"],
  not_pressed: [49, "Nothing was pressed: that button is off, or something lies over it, or that is not one of its choices. To see the page as it is now: sanite page"],
  view_changed: [50, "The page has changed since you saw it, so that number can mean something else now. Nothing was pressed. To see it as it is now: sanite page"],
  other_region: [51, "That command does not work at the portal of this session. For La Meva Salut, see: sanite help. For another region: sanite open"],
  pressed_unknown: [53, "THE BUTTON WAS PRESSED, and then something went wrong, so nobody knows what became of it: the visit can be booked or cancelled, or not. Do not press it again. First look at the list of your visits, or at the Chrome window: sanite window"],
  no_region: [52, "The tool does not know that region. To see the ones it knows: sanite regions"],
  unsupported: [19, "This version only works on macOS. On Linux, only sanite serve works."],
} as const satisfies Record<string, readonly [number, string]>;

export type ErrorCode = keyof typeof ERRORS;

export class SaniteError extends Error {
  readonly code: ErrorCode;
  /** Takes the place of {count} in the message, or says which check of the tool failed. */
  readonly count: number | undefined;
  /** What was on the page instead, in the tool's own words only. */
  readonly seen: string | undefined;
  constructor(code: ErrorCode, count?: number, seen?: string) {
    super(code);
    this.code = code;
    this.count = count;
    this.seen = seen;
  }
}

/** Without an answer from the session process nobody knows how far it got. */
/** After these nobody has looked at the visits, and the page of a booking can still be there. */
export const NO_LOOK: ErrorCode[] = ["cancelled", "person_changed", "person_unclear", "session_expired", "session_closed", "still_sending"];
/** A command to a region's portal that can change something. */
export const CHANGING = /^(ai )?(press \d+ \S+ yes$|fill-yes )/;
export const CUT_OFF: ErrorCode[] = ["cancelled", "session_closed", "session_expired", "internal"];

/** Unknown failures become "internal": their own message could hold page text. */
export const codeOf = (error: unknown): ErrorCode => (error instanceof SaniteError ? error.code : "internal");

export const messageOf = (error: unknown): string => {
  const text: string = ERRORS[codeOf(error)][1];
  const count = error instanceof SaniteError ? error.count : undefined;
  return text.includes("{count}") || count === undefined ? text.replace("{count}", String(count)) : `${text} (check ${count})`;
};
