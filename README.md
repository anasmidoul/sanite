# salud

English | [Català](README.ca.md) | [Castellano](README.es.md)

A command-line tool for macOS that shows you **your own** prescriptions, appointments,
reports, diagnoses, waiting lists for an operation, notifications and free appointment slots from [La Meva Salut](https://lamevasalut.gencat.cat), the Catalan public health portal.
It also opens the portals of [other regions of Spain](#other-regions-of-spain), in a simpler way that nobody has tried with a real patient yet.

You log in yourself, in a normal Chrome window. The tool then reads what the site shows on screen and prints it
in your terminal. It never asks for your password. It can **book a primary care visit, and cancel one**:
in the terminal only after you type yes, and through an AI program only if you gave it access.

> **Unofficial.** This project is not made, approved or supported by the Generalitat de Catalunya, the
> Departament de Salut or CatSalut. It gives no medical advice. If something here and La Meva Salut disagree,
> La Meva Salut is right.

## Read this before you use it

- **Your access could be suspended.** The [terms of La Meva Salut](https://lamevasalut.gencat.cat/v2/avis-legal)
  say nothing about automation. They do restrict copying the site's content, and they let the service suspend
  your access if you break the terms. That risk falls on you, the patient. Read them and decide for yourself.
- **Don't run it inside an AI assistant unless you mean to share the result.** If you run `salud` from Claude Code,
  Cursor, Codex or a similar tool, everything it prints is sent to that AI provider. Use a separate terminal app.
  To let an AI read on purpose, see [Use with an AI assistant](#use-with-an-ai-assistant).
- **Use it only for a record you are allowed to see**: your own, or one La Meva Salut lets you open as a representative.
- **It has only been tried briefly on a real account.** No real prescription, appointment or report has been checked
  field by field yet. See [What was tested](#what-was-tested).

## Install

You need macOS, [Node.js](https://nodejs.org) 24 or later, and Google Chrome in `/Applications`.

Type these lines in the Terminal app:

```sh
git clone https://github.com/anasmidoul/salud-cli.git
cd salud-cli
npm ci
npm link
```

`npm ci` installs the build tools and builds the tool. `npm link` makes `salud` available in every terminal. To undo it: `npm rm -g salud-cli`.

Without `git`: on GitHub, choose Code > Download ZIP and unpack it. Type `cd ` with a space, drag the folder into the Terminal window, press Enter, and go on with `npm ci`.

If you skip `npm link`, or it ends with `EACCES` (usual with the installer from nodejs.org), don't use `sudo`: write `node dist/main.js` wherever this page says `salud`.
This works only inside the salud-cli folder: in every new Terminal window, first type `cd ` with a space, drag the folder into the window and press Enter.

To update: run `salud logout`, then `git pull` and `npm ci` in the salud-cli folder. `git pull` alone changes nothing. With a ZIP, unpack the new one and
repeat all the install steps in the new folder, also `npm link`. If an AI program uses `salud`, restart it afterwards.

## Use

```sh
salud login
salud meds
salud reports
salud reports 1
salud slots
salud book
salud logout
```

1. `salud login` opens a Chrome window. Log in there, wait for the home page, come back and press Enter.
2. Then type one command at a time. Each prints its answer in the terminal. `salud help` shows all of them.
3. `salud logout` when you finish.

La Meva Salut must be in **Catalan or Spanish**. If it shows its cookie notice, answer it before you press Enter: Chrome
starts empty, so the notice comes back at every login.

After you press Enter, `login` shows the name of the person whose record is open and asks if it is the right one.
If you can open several people's records, choose the person in the Chrome window first.

| Command | What it does |
|---|---|
| `salud login` | Opens a new Chrome window, where you log in yourself. Everything else needs this first |
| `salud window` | Shows the Chrome window, which is hidden otherwise. Your next command hides it again |
| `salud status` | Says whether you are logged in, and for how many more minutes. Shows no health data |
| `salud logout` | Presses La Meva Salut's own "Tancar sessió" and accepts its question, closes Chrome and deletes its data |
| `salud meds` | The medicines you have prescribed now: name, active ingredient, dose, route, duration, validity, comments, who prescribed them, last dispensing, availability |
| `salud meds --previous` | The prescriptions that have ended: only their name and end date. It opens none of them |
| `salud appointments` | Your next visits: date, time, type, centre, place, service, professional, notes |
| `salud appointments --past` | The visits you have already had, as the list shows them: date, time, title, kind of visit, and the lines below it, such as service and place. It opens none of them |
| `salud reports` | The list of your reports and lab results of the last two years: date, title, centre and service, and whether each has a PDF or an image. **Each one has a number in front: 1, 2, 3...** It opens none of them |
| `salud reports 1` | Prints the text of report number 1 of that list. For another one, type its number instead of 1. If the tool is not certain how to read it, it shows no values, says why and opens the original in the Chrome window |
| `salud reports 1 --window` | Shows the original of report number 1 in a new tab of the Chrome window |
| `salud reports --from 2020-01-31` | The same list, but from that day on: any day from 1990-01-01 up to today. `31/01/2020` is fine too. The numbers can change, so use the ones of the last list you saw |
| `salud diagnoses` | The diagnoses that La Meva Salut calls active: only their name and since when. It opens none of them |
| `salud diagnoses --past` | The ones it calls inactive: their name and one date |
| `salud waiting-lists` | The waiting lists for an operation that you are on: state, centre, dates and the usual waiting times |
| `salud notifications` | The messages that La Meva Salut has sent you: date, title, whole text, whether it shows them as unread, and the text of their link. It opens none of them |
| `salud notifications --window` | Shows the page with those messages in the Chrome window. On an account with La Meva Salut's older page, nobody knows whether that marks them as read |
| `salud slots` | **Looks for free hours. It never books.** It lists what a visit can be for, and you type a number. It shows the first free slot and the free hours of that day, and you can type another day. Under the hours it prints the command that books one of them. See [below](#free-slots) |
| `salud slots 4` | Without questions: the first free slot for reason number 4 of that list, and the free hours of its day. With a day at the end, such as `salud slots 4 2033-01-05`, it shows the free hours of that day instead, from Monday to Friday. First run `salud slots` once after each login, to see the list. It reserves nothing. See [below](#free-slots) |
| `salud book 4 2033-01-05 09:30` | Without the first questions: shows you exactly that slot, and books it if you type yes |
| `salud book` | **Books a visit step by step.** You choose what the visit is for, the day and the hour. Then it shows exactly that visit, and you type yes or no. If the tool could not tell whether an earlier visit was booked, it first shows your next visits and asks you about it. See [below](#booking) |
| `salud cancel` | **Cancels a visit.** It shows the visits on your centre's booking site and asks which one, and you type yes or no. See [below](#cancelling-a-visit) |
| `salud login --ai` | The same as `login`, and for this session an AI program may read your record and book a visit. See [below](#use-with-an-ai-assistant) |
| `salud regions` | The portals of the [other regions of Spain](#other-regions-of-spain). `salud login` with one of those names opens it, and `salud open` shows its parts |
| `salud inspect meds` | The structure of a page without your data, to [report a problem](#reporting-a-problem). Also for `previous-meds`, `appointments`, `past-appointments`, `reports`, `notifications` and `booking` |
| `salud inspect page` | The same for the La Meva Salut page you have open, such as eConsulta. It presses nothing |

Put `--json` at the end of a command that prints a list, or of `salud slots 4`, for a form that other programs can read. `salud slots` asks its questions only
at a terminal: with `--json`, or in a script, it prints the list of reasons and ends.

After login the tool hides that Chrome, not your own one. While it reads a page, it tells Chrome to go on as if the page were in sight: otherwise Chrome would nearly stop it. When the older booking site opens, an edge of the window can flash up in the corner of the screen. Chrome comes back when La Meva Salut needs you, or with `salud window`. Its icon stays in the Dock: don't quit it.

While a command runs, leave the Chrome window alone. The session stays open until `salud logout`, for up to
24 hours. It ends sooner if La Meva Salut ends it or you close the window. Then you log in again. The tool never logs in for you, and asks La Meva Salut for nothing just to stay logged in. Until then, whoever can use your Mac account can read your record with it: lock your Mac when you leave it.

Medical text is printed exactly as La Meva Salut shows it, in Catalan or Spanish. The tool does not translate or
interpret it. It only removes characters that could control your terminal. Chrome's own translation is switched off in that window. If you
translate a page there anyway, the tool stops (exit code 7), because the words are no longer those of La Meva Salut.

### Reading a report

`salud reports 1` presses La Meva Salut's own "Descarregar" for that report. That button normally saves a file. The tool takes
the PDF from the page's memory instead and stops the saving, so there is no file to download, find or delete.

The text is printed as it is written. Nothing is converted, corrected or explained. Each value stays on the line of its
name, unit and range, or between the lines of a name that covers several. The columns are set so that the heading nearest
to a value on the page is the nearest one here too, and can be wider than on the page. A missing unit stays missing. The
tool shows **no values at all** when

- the report is a scan or mostly a picture (exit code 23),
- a value cannot be tied to one row for certain, texts overlap, or the file does not say which characters its shapes stand for (24),
- two cells may look like one, or one like two (24): two texts touch, or are closer than about 0.4 of the letter size without a
  space or a table line between them, or a smaller text beside a larger one may be an exponent or a cell of its own. So most
  reports whose columns nearly touch are refused, and most that leave out the spaces between words and only set the words apart,
- the columns do not fit a terminal in a way that keeps each value nearest to its own heading (24),
- some text runs over the edge of the paper, where part of it is cut off, or lies outside it (24),
- something was added on top of the text or is kept out of sight: a stamp or a note added to the finished file, a crossing-out, a
  filled-in form field, a hidden layer or invisible text (24),
- the file is damaged, cut short, locked with a password or larger than 20 MB (25).

The original then opens in the Chrome window. With exit code 24, the message ends with the number of the check that stopped the tool, such as `(check 12)`. It says
nothing about your report: write it when you report the problem.

`salud reports 1 --window` opens the original at once. Do that too before you rely on a value: colours, drawings, ticked boxes and
pictures are not printed. Text that the page hides behind a shape or a picture, in white or by cutting it off **is** printed in full,
and so is a report with a stamp that is a picture or slanted writing, such as "cancelled". The tool cannot tell.

### Free slots

`salud slots` lists the reasons that La Meva Salut's page shows. They are not a list of what your centre offers: whether there is a free slot is
only known after asking for one reason.

- For most reasons La Meva Salut proposes a day and an hour. They have no mark in the list.
- The others are marked `[only in the window: ...]`, because La Meva Salut asks you questions first, only takes a written request, or opens another list. The tool opens none of them. It
  brings the Chrome window forward and you go on yourself. It never answers a question or writes a text for you.

What to know before you ask for a reason:

- **La Meva Salut receives the reason**, together with what it already knows about you, such as your age and sex. Its page also records the name of the reason you press.
- Each reason, day or hour that you type makes one new search, and La Meva Salut receives the reason again. The tool never searches by itself. Afterwards it leaves the page with La Meva Salut's own buttons.
  If a search fails or you stop it, the tool opens your agenda instead, so that no slot stays on screen that you did not choose. After exit code 7 the page stays, because
  it needs you: do not send a slot from there that you did not choose.
- **A slot that is shown is not reserved.** No reservation was found in La Meva Salut's public page code. The slot can be gone a minute later.
- You can ask for a working day from the first one proposed up to four weeks after that week. For each week La Meva Salut asks its server about every day,
  so the tool goes no further.
- **No hours is not the same as full.** La Meva Salut shows the same when its own request fails, and the tool says so each time.
- A question, a medical warning or a message that the tool does not know stops it (exit code 7, or 8 on the [older booking site](#the-older-booking-site)).

This is not for emergencies. Call 112, or 061 Salut Respon.

### Booking

`salud book` takes you there step by step: what the visit is for, then the day and the hour, then yes or no. If you already know the first two, for example from `salud slots`, `salud book 4 2033-01-05 09:30` goes
straight to the last step. It uses the numbers of the last list of reasons.
You can type a day as `2033-01-05` or `5/1/2033`, and an hour as `09:30` or `9:30`.

In that last step the tool looks for the slot again, chooses exactly that day and hour, checks that La Meva Salut
now proposes the same, and prints the person, professional, service, centre, place and kind of visit. **Nothing is booked at that moment.** Check it, and type `yes` to book it.
The tool then presses La Meva Salut's last button, "Enviar sol·licitud" ("Enviar solicitud"). You can also press it yourself in the Chrome window (`salud window` shows it, from another terminal), for example to add a comment first, and then press Enter in the terminal.
If you type `no`, press Ctrl-C, or press Enter without having pressed that button, the tool says **NOT BOOKED** (exit code 15) and leaves that page.

- **This really books the visit.** It presses that button once at most, and never again by itself. Right before, it checks that the same person's record
  is open and that the page still shows exactly what it printed. If not, it does not press. If you already pressed it yourself, the tool sees that and does not press it again.
- While it books, the code that presses things refuses every other control that could send, book, cancel, mark as read or upload. A test asks it to in every way it can. It writes nothing but the reason in your own words on the [older booking site](#the-older-booking-site), and answers no question. If La Meva Salut asks one, the tool stops.
- Then it reads your agenda again. It says **BOOKED** only if a visit with that day and hour is there now and was not there before.
- Otherwise it says **UNKNOWN** (exit code 34), never "not booked". La Meva Salut can keep an older copy of the agenda for about five minutes, so a new booking may
  not show at once. Look again later, or call your centre. The tool never tries again by itself.
- NOT BOOKED is said only if that slot is still on screen and the page has noted no press of the last button since the tool chose the reason. After NOT BOOKED, that button does nothing on that page. If you have
  gone to another page of La Meva Salut meanwhile, or have it open in a second tab, the result is UNKNOWN. A second tab that you have already closed, or that shows another site by now, goes unnoticed.
- After UNKNOWN, or if you close the terminal before the answer, the next `salud book`, also without a slot, first shows your upcoming appointments and when the earlier booking was prepared.
  Once you know what became of it, type `settled`. If it was for another person, open that person's record first. To remember this, the tool
  keeps one small file, `~/Library/Caches/salud-cli/booking`. It holds only when the booking was prepared, until when it can have been sent, and whether it was on the older booking site. It stays after logout, until the question is settled.
- If you press the button yourself, do it only after the tool has said that the slot is ready. If the command stops before that, the tool opens your agenda, unless you have already pressed. After exit code 7 the page stays too.
- After you press the button, leave the page open until La Meva Salut has answered. The tool waits for that too, and after a minute and a half it stops and leaves that page alone. It notes in the page that the button was pressed, whoever did it.
  In a booking page that you opened yourself it cannot note that, and how the real page looks while it sends is not known: if it showed no change for more than six seconds, the tool could leave too early.
- A later `salud` command that opens a page takes away a slot that you have not sent, or a request that you are writing in that window.
- While it waits for your yes or no, other commands are refused, except `salud status`, `salud window` and `salud logout`. If the session ends meanwhile, the
  result is UNKNOWN.
- If there is already a visit on that day at that hour, or the slot is gone, it starts nothing (33, 31).

To cancel a visit, see [below](#cancelling-a-visit). No site lets you change one: cancel it and book another.

### Cancelling a visit

`salud cancel` shows the upcoming visits on your centre's booking site, asks which one, shows it once more, and cancels it only after you type `yes`. An AI program can do the same if you ask it to and say yes.

- **It cannot be undone.** The hour goes to somebody else.
- For now this works only on the [older booking site](#the-older-booking-site). On La Meva Salut's new pages, open the visit in your agenda and use "Anul·lar la cita" ("Anular la cita") there. Visits of other centres, such as a hospital, are not in this list either.
- It cancels only a visit that looks exactly as in the site's public manual: what it is for, the day, the centre, the phone and below them its own button. For any other form it refuses, and you do it on the site.
- The tool presses the site's button to cancel once, and says yes to the site's own question only if it is a plain "are you sure that you want to cancel this visit?". Anything more, such as a reason or a whole series of visits, you read and answer in the Chrome window.
- Then it opens the list again. It says CANCELLED only if that visit is gone and all the others are still there. If the list is empty, it says so only if the site itself wrote that the visit was cancelled. If it cannot tell, it says so (exit code 41).
- To move a visit, you may have to cancel it first: the site shows no hours for a kind of visit that you already have. Your own hour is then gone, also if no better one is free. Your centre can move it by phone.
- The public manual shows the button and the message after it, but not what comes between, and nobody has tried this on the real site yet. Never cancel a visit just to test it.

### The older booking site

Some health centres do not use La Meva Salut's new booking page yet. For them, La Meva Salut opens another site of the Generalitat, `citasalut.gencat.cat`. The commands are the same, and the tool
finds out by itself which one your centre uses. What is different there:

- **It works in a second tab.** The tool opens it with La Meva Salut's own button "Accedir" ("Acceder"), which also logs you in there. It closes that tab when it has finished, unless something there needs you, and opens a new one
  for the next step. When it opens, Chrome can take the keyboard for a moment, and your terminal then gets it back. The tool reads no other tab than these two.
- The list has only the reasons that the tool knows to have a day and an hour: a visit with your doctor, nurse, paediatrician, dentist or social worker, a check of a long-term illness, wound care and injections.
  The site offers more, such as vaccines, phone calls, sick leave and the medication plan. The tool only names these. They send a request at once or ask something first, so do that yourself in the Chrome window.
- If the tool does not find that site's list of your visits, it says so with the reasons and with the free hours. Then it books nothing there, because it could not check the result (exit code 40).
- It shows the free hours of one day and the other free days of that month, from Monday to Friday, up to two months after the month of the first free day.
- **It takes longer.** Nothing on that site shows when the hours of a day have arrived. So the tool believes them only once the page has stayed the same for 18 seconds, and it waits again after each other day or month.
- **For most visits that site asks why you want it.** The tool asks you the same, in the terminal. Type it in your own words, on one line of up to 250 characters. It shows them once more before your yes, and only after that yes it writes them in the site's box and presses the button. It never adds or changes a word. If the box already holds other words, or takes fewer, the tool presses nothing, says NOT BOOKED YET and asks you again.
- That site gives the professional's name only after booking, so the tool cannot show it before you say yes.
- The last button there is "Sol·licitar" ("Solicitar"). The tool presses it once at most, after your yes, and only if the page still shows exactly that visit and the same person's name.
  If you type `no`, it says NOT BOOKED as long as that page is still open and nobody has pressed that button in it, also if you have chosen another hour there or used La Meva Salut's own tab meanwhile. With La Meva Salut open in a third tab, the result is UNKNOWN.
- Then the tool looks at that site's own list of your visits, not at your agenda, which can leave such a visit out. It says BOOKED only if the visit is in that list now. Otherwise the result is UNKNOWN, and the list stays open for you.
  The next `salud book` shows that list too, also after a new login. If the tool cannot read it then, it says so.
- That site takes one visit of each kind with the same professional. If you already have one, it shows no hours, and the tool prints the site's own sentence about it (`has_visit`).
- An AI program can use it too, if you allowed it at the login.
- If La Meva Salut opens a site that the tool does not know, the tool stops and leaves that tab to you (exit code 39).

This part was written from that site's public manual, and tested only on an invented copy. On the real one it has so far shown the reasons and the free hours. Booking there has not been tried yet. If a page there looks different, the tool stops (exit code 8) and leaves the tab open, so that you can go on yourself.
It then prints what it saw there, for you to report: the number of its check, `yes` or `no` for each thing that it looks for and, if it stopped at that first page, those lines of it that have only words of a fixed list in the tool's own code, and roughly how many other lines there are. This text holds no name and no date. It does not say which reason you chose, or whether you have a visit.
Two things it cannot notice there: an hour written in a way that it does not know, beside others that it can read, and another person with the same name.

### When something goes wrong

"No active prescriptions" and the like are printed **only** when La Meva Salut itself says so. The one exception is "no past appointments": see [Known limits](#known-limits).
Every failure has its own message on the error output and its own exit code, and prints no list.

| Exit code | Meaning |
|---|---|
| 0 | Done |
| 3 | No session is open |
| 4 | La Meva Salut ended the session |
| 5 / 6 | It is not clear whose record is open / the record changed to another person |
| 7 | A waiting room, a check, a notice, a refusal, another language or a page translated by Chrome. The tool stops and leaves it to you |
| 8 | The page looks different from what the tool knows. The message has the number of the check that stopped it |
| 9 | Your account has the older version of that page, which the tool cannot read yet |
| 10 | A temporary fault, or the page was too slow |
| 11 / 13 | Another command is running / a session is already open |
| 15 | Stopped before finishing, or you said no to a booking |
| 16 / 17 | The login is not finished / more than one tab is open |
| 18 | The Chrome window was closed, or the time limit passed |
| 20 / 21 / 22 | No report with that number / it has no document / the list of reports or reasons is not the one you last saw, so the number may mean something else |
| 23 / 24 / 25 | The report is a picture / cannot be read for certain / is damaged, locked or too large. No values are shown, and the original opens in the Chrome window |
| 26 | The tool found no way to that page. It does not mean there is nothing to see. For `slots`, your centre may not offer online booking |
| 27 / 28 | Only for AI programs: you have not allowed access in this session / the answer is too long |
| 29 | `inspect page` only: the structure of this page could give away the reason for your visit |
| 30 | No reason with that number |
| 31 | The slot you asked for is not shown as free (any more), or La Meva Salut gave another answer, which is printed. Nothing was prepared |
| 32 | It is still open whether an earlier booking went through |
| 33 | You already have a visit on that day at that hour |
| 34 | UNKNOWN whether the visit is booked. It does not mean that it is not |
| 35 | Only for AI programs: a booking is on screen and waits for you |
| 37 | La Meva Salut may still be sending a booking or a request. Wait, or leave that page yourself in the Chrome window, or close it if it is in a second tab |
| 38 | The temporary data could not all be deleted. Free some disk space, then run `salud status` |
| 39 | La Meva Salut opened a booking site that the tool does not know, in a new tab. You can go on there yourself |
| 40 | The tool did not find the list of your visits on the older booking site, so it books nothing there |
| 41 | UNKNOWN: it is not known whether the visit was cancelled, or the site still lists it or asks something |
| 42 | The tool finds no button that certainly cancels that visit, or there is no visit with that number |
| 43 | The tool cannot cancel on La Meva Salut's new booking pages |
| 44 | Another region: the portal shows a login, its terms or an expired session. Log in there in the Chrome window, then repeat |
| 45 | Another region: the tool knows no way to that part of the portal |
| 46 / 47 | Another region: the tool does not press that button / it can change something and needs your yes. Nothing was pressed |
| 48 | Only for AI programs: that button was already pressed on this very page |
| 49 / 50 | Another region: that button is off or covered, or the choice does not exist / the page has changed since you saw it. Nothing was pressed |
| 51 / 52 | That command does not work at the portal of this session / the tool does not know that region |
| 53 | Another region: THE BUTTON WAS PRESSED, and then something went wrong. It is not known what became of it. Do not press it again |
| 1, 2, 12, 14, 19 | Internal fault, wrong command, unsafe session folder, Chrome missing, not macOS |

`(not found on the page)` beside a field means the page did not show it, or showed it in a way the tool does not
recognise. `WARNING: ... PARTIAL` means the list has more pages than the tool read or, for reports, diagnoses and notifications, that the count did not match.

### JSON

`--json` prints one object: `schemaVersion`, `source`, `kind`, `readAt`, `person`, `representedBy`
(the account holder, when the record is somebody else's), `status` (`ok` or `empty`), `allPagesRead`, `lmsNotices`,
`limits` and `items`. For reports there is also `period`, with `from` and `to` as La Meva Salut writes them. `kind` is `activePrescriptions`, `previousPrescriptions`, `upcomingAppointments`, `pastAppointments`, `reports`, `activeDiagnoses`, `inactiveDiagnoses`, `surgeryWaitingLists` or `notifications`. A notification has
`date`, `title`, `body`, `unread` (true or false), `linkText` (`null` if La Meva Salut shows no link) and `notFound`. A field that was not found is `null`, and its name is listed in
that item's `notFound`.

`salud slots` has `kind` `bookingReasons` and `items` with `number`, `section`, `title` and `kind` (`null` if the tool does not know it). With a number, `kind` is
`freeSlots`, with `reason`, `proposal` and `day`. Both have `outcome` and `meaning`, a short text that explains it, in place of `status`. `outcome` is `reasons`, `slots`, `none_online`, `professional_unavailable`,
`callback_or_request_only`, `document_request`, `too_many_pending`, `asks_questions_first`, `other_list` or `unknown_reason`, and on the older booking site also `has_visit`. All of them end with exit code 0. In `day`, `shown` is `hours`, `none`,
`closed` (the day cannot be chosen, so it is told as full) or `outside` (the tool did not look). On the older booking site there is also `freeDays`, the free days of the last month it looked at. If the command fails, nothing is printed on the standard output, so check the exit code.

## Other regions of Spain

`salud` was made for Catalonia. It also opens the public health portals of other regions, in a simpler way: it reads the page of
that portal as it is, prints its text, and puts a number on every button. You say which button to press.

> **Nobody has tried this part with a real patient yet, in any region.** It was made from the public pages, manuals and texts of each
> portal, and tested on invented pages. After the login the real pages can look different. Then a part is not found, and the tool says so.

```sh
salud regions
salud login andalucia
salud open meds
salud logout
```

1. `salud regions` lists the portals that it knows. `salud login` with one of those names opens it. Log in by hand, choose the person if you can open several records, and press Enter.
2. `salud open` lists the parts of that portal. `salud open meds` opens one, prints the page and asks what to press. Type a number, a number and words to write in a field, another part, or only Enter to stop.
3. `salud meds`, `salud appointments`, `salud book` and the like work there too: they open that part.

| Region | Command | Portal | Parts |
|---|---|---|---|
| All of Spain | `salud login nacional` | Historia Clínica Digital del Sistema Nacional de Salud | reports, labs, summary |
| Andalucía | `salud login andalucia` | ClicSalud+ | meds, appointments, past-appointments, reports, labs, summary, vaccines, waiting-lists, book, cancel |
| Aragón | `salud login aragon` | Salud Informa / Carpeta de Salud | meds, appointments, past-appointments, reports, summary, waiting-lists, book, cancel |
| Asturias | `salud login asturias` | Mi asturSalud | meds, appointments, reports, labs, summary, vaccines, book, cancel |
| Illes Balears | `salud login illes-balears` | EspaiSalut | meds, appointments, past-appointments, reports, labs, waiting-lists, book, cancel |
| Canarias | `salud login canarias` | miSCS | meds, appointments, past-appointments, reports, labs, summary, vaccines, waiting-lists, book, cancel |
| Castilla-La Mancha | `salud login castilla-la-mancha` | Mi Salud Digital | meds, appointments, past-appointments, reports, labs, vaccines, book, cancel |
| Castilla y León | `salud login castilla-y-leon` | Carpeta del Paciente | meds, appointments, reports, summary, vaccines |
| Castilla y León, booking | `salud login castilla-y-leon-citas` | Cita previa Sacyl | appointments, book, cancel |
| Ceuta and Melilla | `salud login ceuta-melilla` | Historia Clínica Digital, INGESA | reports, labs, summary |
| Ceuta and Melilla, booking | `salud login ceuta-melilla-citas` | Cita previa INGESA | appointments, book, cancel |
| Comunitat Valenciana | `salud login comunitat-valenciana` | Historia de Salud Electrónica | reports, labs, summary |
| Extremadura | `salud login extremadura` | Centro de Salud Online | meds, appointments, reports, labs, summary, vaccines, book, cancel |
| Galicia | `salud login galicia` | É-Saúde | meds, appointments, past-appointments, reports, waiting-lists |
| Comunidad de Madrid | `salud login madrid` | Mi Carpeta de Salud | meds, appointments, reports, labs, summary, vaccines |
| País Vasco | `salud login pais-vasco` | Osakidetza, Carpeta de Salud | meds, appointments, reports, labs, vaccines, waiting-lists, book, cancel |
| La Rioja | `salud login la-rioja` | Carpeta del Ciudadano | meds, appointments, reports, labs, summary, vaccines, book, cancel |
| La Rioja, booking | `salud login la-rioja-citas` | Cita previa Rioja Salud | appointments, book, cancel |

A name that ends in `-citas` is the booking site of that region, if that is another site with a login of its own.

**What it does not do there**

- It does not know what a value or a button means. It never says by itself that there is nothing, or that a visit is booked or cancelled: only the site's own words count.
- It cannot tell whose record is open. Look at the name in the Chrome window.
- A button that can change something, or that it does not know, needs your `yes` each time. Some it never presses, such as hiding a report, or changing your doctor or your data. You can do that yourself in the Chrome window.
- If a page is a login, the terms of the portal or another site, it reads nothing there and leaves it to you. It solves no check that asks whether you are a person.
- A PDF is read with the same strict rules as in Catalonia. It shows no values if it is not certain.
- Colours are not shown, and a sign beside a value can be missing. Some sites mark a value that is too high or too low only with them: look at it in the Chrome window.

**Not included:** Navarra, whose terms forbid access by any “unauthorised means”, which can include a tool like this one. Cantabria and Murcia, whose sites refuse or
may refuse a tool like this one, and it does not get around that. For their patients, `salud login nacional` can still show the documents
that those regions share.

Read the terms of your region's portal and decide for yourself. Those of Extremadura restrict copying what the service shows, and those of Asturias forbid extracting its code.

## Use with an AI assistant

`salud mcp` lets an AI program on your Mac read your record through the [Model Context Protocol](https://modelcontextprotocol.io).
You need no terminal for it. Ask your AI program for something: it opens a Chrome window, **you log in there by hand**, the window hides by itself, and the AI goes on. Ask it to log out when you have finished.

With that login you let every AI program that you connected to `salud mcp` read the record that is open then, and book visits for you, until the session ends. A session that you opened yourself with `salud login` stays **closed** to them. To open one in the terminal for both, and to confirm the person yourself:

```sh
salud login --ai
```

- **What the AI reads leaves your Mac.** It goes to the company that runs the AI, under that company's terms. The AI program
  may also keep the conversation on your disk. `salud` cannot take anything back.
- The AI can ask for the session status, any list that `salud` can show you, the text of a report, and free slots.
- **It can really book a primary care visit for you**, in two steps: it chooses the slot, and then it presses the last button. On the [older booking site](#the-older-booking-site) it also gives the reason, which must be in your own words. It can also **cancel a visit**. Before each of the two it has to show you exactly that visit, ask you "are you sure?" and wait for your yes, but the tool cannot check that it really did.
  AI programs normally ask you before such a step: read that question, and never choose to always allow `send_booking` or `cancel_visit`. An AI program can only send what an AI program prepared, once, and only if it names exactly that reason, day and hour again. It can also leave that one unsent, if you change your mind. It can never send or drop a booking that you prepared. While a booking or a
  request that you write is on screen, the tool refuses the AI everything else, until it is sent or you left that page with "Sortir" ("Salir") and, if you used `salud book`, pressed Enter in the terminal. It does not notice other
  pages on which you go on by hand, such as La Meva Salut's questions about a reason: ask the AI nothing until you are done there. After UNKNOWN, the AI shows you what the lists say and asks you whether that visit was booked. Only then can it start a new booking.
- An AI program gets at most about three minutes for one answer. With about 20 or more upcoming visits, fewer if La Meva Salut is slow, the list does not finish and
  the AI gets an error. `salud appointments` in the terminal has no such limit.
- Looking for a free slot sends La Meva Salut the reason for the visit. The AI is told to do that only for a reason you chose, but the tool cannot check it.
- It cannot log in for you, see your password or your code, choose the person, get into a session that you opened for yourself, show a report in the window, or write a message. If La Meva
  Salut asks for you while the AI reads, the Chrome window comes to the front.
- The session process checks this, not the AI program: in a session that is not open to it, it tells an AI only whether a session is open, since when, and how many minutes are left.
- The lists leave out your name and the name of the person you represent. **The text of a report can hold your name and
  identity numbers**, and notes, comments and notifications can too.
- Every answer carries today's date, the warnings, the period and whether anything is missing. An AI can still leave them
  out or get a value wrong. Compare anything important with La Meva Salut.
- Text on the site could try to give the AI orders. The tool marks it as data, and booking and cancelling a visit are the only things it offers that change your record. It
  cannot control what the AI does with its other tools. An AI that can use your mouse could press anything in that window.
- **An AI that can use your terminal does not need this switch.** Claude Code or Codex, for example, could run `salud meds` in any
  open session, just like you. Their own permission question is what stops them, so read it before you accept. It could also type yes to a booking for you, or that an earlier one is settled.

Add it once to your AI program. If `which salud` prints nothing, run `npm link`, or write `node /full/path/to/salud-cli/dist/main.js mcp` in place of `salud mcp`.

**Claude Code**

```sh
claude mcp add --transport stdio --scope user salud -- salud mcp
```

**Claude Desktop**: open Settings > Developer > Edit Config, add this, then quit and reopen the app. It does not know your terminal's
folders, so write the full paths that `which node` prints and where this folder is.

```json
{ "mcpServers": { "salud": { "command": "/full/path/to/node", "args": ["/full/path/to/salud-cli/dist/main.js", "mcp"] } } }
```

**Codex**: add this to `~/.codex/config.toml`. It asks you before each reading, and waits long enough.

```toml
[mcp_servers.salud]
command = "salud"
args = ["mcp"]
tool_timeout_sec = 300
default_tools_approval_mode = "prompt"
```

Without `npm link`, write these two lines instead: `command = "/full/path/to/node"` and `args = ["/full/path/to/salud-cli/dist/main.js", "mcp"]`.

## Known limits

- La Meva Salut may not show everything. Some centres are not connected to its agenda, and it can hide a
  source of appointments, past or upcoming, that fails to load without saying so. If your health centre (CAP) does not use its new booking system, visits there can be missing too.
  Medicines dispensed by a hospital are not listed.
- La Meva Salut can show its "nothing prescribed" message while prescriptions are still loading. The tool believes it
  only after the page has stopped loading and the message has stayed for 30 seconds. If the page never settles, you
  get a temporary fault (exit code 10), not an empty list. Still, if you expected something, check the window.
- **Older reports may be missing.** La Meva Salut starts with the reports of the last two years. `--from` sets the first day in
  La Meva Salut's own calendar. That calendar has no weekends, so for a Saturday or a Sunday the tool takes the Friday before. The
  period La Meva Salut states is printed every time. How far back its server really has reports is not known.
- **Finished prescriptions**: only name and end date. When it has none to show, La Meva Salut speaks of the last 3 years only.
- **Past appointments**: how far back they go is not known, except that La Meva Salut asks for video visits of the last year only.
  An eConsulta is not in the list, and a visit from earlier today is still among the upcoming ones. The tool opens none, because La Meva Salut would fetch the attached
  document at once. Service and place have no label in the list, and either can be missing. For a video visit, La Meva Salut puts the
  professional there instead of the service. So these lines are printed as they stand.
- La Meva Salut picks the titles of some visits itself, past and upcoming, and a title can name another speciality than the visit has: trust the service line more.
- **Upcoming appointments**: the tool opens each one to read it. Attached documents, other people taking part and further text are not printed: a line tells
  you that there is more in the Chrome window (`moreInWindow` in the JSON). La Meva Salut may fetch the document when the visit is opened.
- La Meva Salut may add some things to an opened visit or prescription a moment later, such as the address, an attached document or the last dispensing. The tool waits
  about six seconds for them, on every visit, so a long agenda takes a while. "Not found", "-" or no line about a document can therefore also mean that La Meva Salut was slower than that, or could not load it.
- An unknown block or row of an opened prescription, and an extra line on its card or on the card of a visit, are not printed: a line tells you that there is more in the
  Chrome window (`moreInWindow`). Text that La Meva Salut might put elsewhere on an opened prescription or on a card would go unnoticed. So would one extra line on the card of a visit that shows no place there.
- **Never read**: the format, type of treatment and number of a prescription, the group and code of the professional, how to contact the centre of a visit, and what can be done with a visit, such as changing it.
- Finished prescriptions and past appointments are reached through La Meva Salut's own links. Without past appointments to show, La Meva Salut leaves their section out of the agenda and says nothing. The tool
  then says that it shows none. The same happens when they did not load, or when all of them were by video, so a note under the answer says that each time.
- La Meva Salut writes the centre and the service of a report as one text, and calls the report by its description or, if
  it has none, by its type. The tool prints both as they are and does not split or sort them.
- **eConsulta messages are not read.** La Meva Salut shows them inside a frame that belongs to another application. According to its public code, a failed
  load leaves that frame blank, without an error, so the tool could not tell a failure from "no messages". Whether opening it marks something as read is not known. Read them in La Meva Salut.
- Old screens shown inside a frame and the Aranese version of the site are not read. If prescriptions
  or appointments come on several pages, only the first is read, with a warning. All pages of reports, of diagnoses and of notifications are read, and counted
  against La Meva Salut's own total.
- A number means the report at that place in the list you last saw, with or without `--from`. The tool sets the same first day again before it opens one. If the list has changed, the tool opens nothing. Two
  reports with the same date, title and centre can only be told apart by their place.
- `salud reports 1` has no `--json`. A name that covers several lines, with its value at half height between two of them, is
  only shown if the space or the table lines around it make clear that it is one row. The value then stands on a line of its own
  between the lines of its name, with a blank line before and after the row. Otherwise the report is refused, even if a person
  would understand it.
- In tests with invented reports, about one in 12 with one simple table is refused, one in six with several tables below each
  other, and more than half of those with tables side by side. Results in larger or smaller letters than the rest also make a
  refusal more likely.
- The tool cannot tell two cells apart if the file writes them as one text, or if one instruction of the file writes them
  with hardly any room between them. The tests use invented reports, so a layout that none of them has could still come
  out wrong. A value about halfway between two headings, or between the lines of two names, stays about halfway: look at
  the original. Dates, times and small whole numbers are known as headings. With other numbers as headings, such as "1/10", "0.5" or "2000", the value stays in its order but can
  come out nearer to the heading beside its own.
- A PDF that unpacks to hundreds of megabytes can end the command with an error of Node.js instead of a clear message. No values are shown then.
- La Meva Salut's page has nothing that marks a report as read. Whether its server notes that you opened one is not known; assume it does.
- **Free slots**: only reasons that lead straight to a day and an hour. The page can be slow: a search may take two minutes or more, and on the [older booking site](#the-older-booking-site) the tool opens a page several times for one visit.
  La Meva Salut's AI assistant is never opened, because it can book by itself.
- **Notifications**: listing them marks nothing as read, as far as La Meva Salut's public page code shows. There, a notification
  is marked only when it is pressed, or with the button that marks them all. The tool presses neither: in the content of that page its code can press only the button for
  the next page. What La Meva Salut's server notes of the visit, beyond its usual access log, is not known.
- **Diagnoses and waiting lists**: on an inactive diagnosis La Meva Salut writes "inactive since", but its public page code puts the first day of the diagnosis there. Do not take it for the day it ended. The guide date of a waiting list is not an appointment.
  An account that has La Meva Salut's older pages for these gets exit code 9.
- The list of notifications gives the day but not the hour. It shows a link only if it leads outside La Meva Salut, and
  prints what La Meva Salut writes for it, not where it leads.
  How far back it goes is not known. The tool opens your agenda first and goes on from there with the bell, so La Meva Salut may
  record a visit to your agenda too. Some accounts have an older page of notifications, and a line in the profile menu instead of the bell. The tool cannot read that page (exit code 9) and
  does not open it by itself, because it is not known what it marks as read. `salud notifications --window` opens it for you.
- What you read is recorded by La Meva Salut as your own visit, like any other.

## Your privacy

- Chrome starts with a new, empty, temporary profile. Your everyday Chrome is not touched.
- Until you press Enter in the terminal, the tool sends **nothing** to that Chrome window, so it cannot see your
  login. A test checks that not one byte is sent. If your AI program opened the window, nobody presses Enter: then the tool asks Chrome once a second which kind of page is open, and touches none until La Meva Salut's login is behind you.
- It never reads cookies, storage, tokens or browsing history. It never calls the site's private interface. After you
  press Enter it asks Chrome for the addresses of the open tabs, and keeps only what kind of page each one is, such as "login page".
- To read a report, a small piece of the tool's code runs in the page itself while the report arrives ([`catchFile`](src/agent.ts)):
  usually a few seconds, at most 40. It only takes the PDF from memory, or opens it in a new tab, and stops it from being saved. From the first report on, that Chrome window saves no file at
  all, not even one you ask for yourself, until the session ends. A file that you saved from it before is in the temporary folder and is **deleted with it**: move it out first.
- The tool writes no health data to disk and sends nothing to anybody but La Meva Salut and, if your centre uses it, the older booking site. It has no telemetry and no log.
  La Meva Salut's own pages also start an outside analytics service (Piwik PRO), according to their public code, as they do in any browser. What it
  records is not known and may depend on your answer to the cookie notice. Chrome itself
  keeps a cache inside the temporary profile, in `~/Library/Caches/salud-cli`, which is deleted when the session
  ends. After a crash or power cut, the next `salud` command deletes it. If it cannot be deleted, the tool says so (exit code 38).
- Your terminal may keep what was printed in its scrollback.
  It also saves the commands you type, in `~/.zsh_history` and `~/.zsh_sessions`. If you type them in the command, as in
  `salud book 4 2033-01-05 09:30`, that includes the number of the reason, the day and the hour. `salud logout` does not delete that.
- If the session ends by timeout or by closing Chrome, the tool does not press "Tancar sessió". The login data is deleted
  with the profile, but it is not known when La Meva Salut ends the login on its side. Use `salud logout` when you can.
- **Other programs running as your macOS user can use an open session.** They could ask the tool for the same
  lists you can, or read the temporary profile. macOS does not separate programs of the same user. Log out when
  you finish, and don't use the tool on a computer you don't trust.

## Reporting a problem

`salud inspect meds` prints only tag names, roles, counts and labels from a fixed list in the tool's own code. All
other text becomes `(text hidden)`. Counts can still show how many prescriptions, appointments or reports you have,
whether the first one has notes or a last dispensing, and which reports have an image. Read the output before you share it, and never share the output of
`meds`, `appointments`, `reports`, `notifications`, `slots` or `book`. The one exception are the lines at the end of `slots` and `book` that the tool itself asks you to report. They begin with `check` and a number.

For `previous-meds`, `past-appointments`, `notifications` and `booking` the tool presses La Meva Salut's own link to that
page, and opens nothing on it: pressing a notification, for example, would mark it as read. `salud inspect page` presses
nothing at all: open the page yourself first. A page that belongs to another site shows only as a frame that cannot be read.
After you choose a reason for a visit, every booking page except the calendar is refused, because its structure alone could
tell the reason. If the older booking site is open in a second tab, `salud inspect page` shows that one, without the first step of its form.

If the Chrome window stays blank for more than half a minute, close it and run `salud login` again.

If `login` stops at a La Meva Salut page and offers it, type `inspect` instead of only pressing Enter. The window then stays open
for `salud inspect` alone; the commands that read your record refuse to work.

## What was tested

| | Invented portal (automated, real Chrome) | Real site |
|---|---|---|
| Login by hand, then finding the tab and the person | yes | yes, 24 December 2026, one account, in Catalan |
| Opening prescriptions and appointments, and `inspect` | yes | yes, same day. That account has the new version of both |
| Reading a prescription or an appointment, field by field | yes | **not yet** |
| Finished prescriptions and past appointments | yes | **not yet** |
| `inspect reports` | yes | yes, same day |
| `inspect` for the other pages, and `inspect page` | yes | **not yet** |
| The list of reports, and reading one | yes, with invented PDFs | **not yet** |
| Reports from an earlier day (`--from`) | yes | **not yet** |
| The list of notifications | yes | **not yet** |
| Diagnoses, and waiting lists for an operation | yes | **not yet** |
| Free slots | yes | **not yet** |
| Booking a visit, and finding it in the agenda | yes, sent by the tool, by an AI program and by an invented person | **not yet**. Never make a booking just to test it |
| `salud mcp`, with a real MCP client | yes | **not yet**, and not tried inside Claude Code, Claude Desktop or Codex |
| Logout, including the site's own question | yes | yes, same day |
| The portals of the other regions | yes, on invented pages made from their public texts | **not yet**, in none of them. Never book or cancel a visit just to test it |
| Session expiry, waiting room, Spanish | yes | **not yet** |
| Accounts that still have La Meva Salut's older pages (agenda, notifications) | yes | **not yet** |
| The older booking site: free slots, and booking a visit | yes, on an invented copy made from its public manual | **not yet**. Never make a booking just to test it |
| The older booking site: cancelling a visit | yes, on the same invented copy, with three guesses of how it asks "are you sure?" | **not yet**. Never cancel a visit just to test it |

The parts that read a single prescription or appointment, the reports, the diagnoses, the waiting lists, the notifications, the free slots and booking were written from La Meva Salut's public page
code. Until somebody has compared them with a real record, check what the tool prints against the site.

## Development

```sh
npm run check
```

It checks types and lint and runs the tests. It needs Chrome and takes about a quarter of an hour.

The tests run the real commands and real Chrome against an invented portal with invented people
([test/portal.ts](test/portal.ts)). Never develop against your own record with an AI assistant watching.

- [src/cli.ts](src/cli.ts): commands and messages
- [src/daemon.ts](src/daemon.ts): the background process that owns Chrome and the private socket
- [src/lms.ts](src/lms.ts): steps through the site; [src/agent.ts](src/agent.ts): the only code that runs inside its pages. Its `press` is the one place
  where something is pressed. [src/older.ts](src/older.ts) is the same for the older booking site. Both refuse every control that could send, book, cancel, mark as read or upload, but for the last button of a prepared booking and the two that cancel the visit you chose ([test/guard.test.ts](test/guard.test.ts))
- [src/portal.ts](src/portal.ts): the same steps for every other region; [src/page.ts](src/page.ts): reads and presses inside its pages;
  [src/regions.ts](src/regions.ts): which buttons need a yes; [src/regions/](src/regions): one small file of facts for each portal
- [src/pdf.ts](src/pdf.ts): turns a PDF into lines of text, or refuses. It uses [pdf.js](https://github.com/mozilla/pdf.js) by
  Mozilla, at one exact version. The tool changes it in memory while loading it, so that it stops where it would guess or skip
  something (`PATCHES`)
- [src/mcp.ts](src/mcp.ts): what an AI program can ask for. It uses the official
  [MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk), at one exact version. These two are the only packages the tool needs to run
- [src/labels.ts](src/labels.ts): every Catalan and Spanish text the tool looks for

See [CONTRIBUTING.md](CONTRIBUTING.md) before you change something, and [SECURITY.md](SECURITY.md) to report a weakness.

## Licence

[MIT](LICENSE). Other people's work is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). La Meva Salut and its texts belong to the Generalitat de Catalunya and CatSalut, which have nothing to do with this tool.
