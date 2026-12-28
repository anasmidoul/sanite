# Security

`sanite` handles health data on your own Mac. It has no server, no account and no telemetry, so nobody but you can see your data,
and nobody but you can send us any. Please keep it that way when you report a problem.

## Report a weakness

Use **[Report a vulnerability](https://github.com/anasmidoul/sanite/security/advisories/new)** on GitHub. It is private. If that
button is missing, open an issue with the form "An idea" that says only that you found a weakness, without details, and wait for an answer.

Describe the steps with invented data. **Never send your own health data**: no output of `sanite`, no screenshot, no report, no
name, no address of a La Meva Salut page and no file from the temporary profile.

This is a small volunteer project. Expect a first answer within a week or two, not hours. There is no reward.

Found something wrong in La Meva Salut itself? That is not our site. Tell its operators, not this project.

## What counts

Anything that lets health data, the login or the open session reach somebody it should not. For example:

- another macOS user, a web page or a document that can read the session, or make the tool do something;
- the tool sending a booking without the `yes` in the terminal or the AI's own request to send it, twice, or for another person, day, hour or reason than it showed; or cancelling a visit without that `yes` or that request, or another visit than the one chosen; or pressing anything else that changes data. In the portals of the other regions: pressing a button that can change something without that `yes`, another button than the one chosen, or one that it says it never presses;
- the tool reading a page before you press Enter at login or, when an AI program opened the window, before you are past the login pages, or say that you are in;
- page text that reaches an error message, a log, a file or the output of `sanite inspect`;
- an AI program that reads the record in a session that neither came from its own `log_in` nor from a `yes` at `sanite login --ai`, or gets more than the tools it is offered;
- a booking called "booked" when it is not, or a slot shown for another day, hour or reason;
- a wrong, missing or misplaced medical value shown as if it were right. We treat this as seriously as a leak.

## Known and accepted

- Programs that run as **your own** macOS user can use an open session, for up to 24 hours. macOS does not separate them.
- What an AI program reads, it can keep and send. `sanite` warns first and cannot take it back.
- An AI program that you gave access can book a visit. The tool cannot check that you asked for it.
- In the portals of the other regions the tool prints the page as it is and cannot check what it means. A page can hold any text, also text that tries to give orders to an AI program. The tool gives its own numbers only to real buttons and fields, and tells the AI program that the text is data.
- The text of a report can contain your name and identity numbers.
- An AI program that can use your mouse or your terminal can do there what you can.

Only the newest version gets fixes.
