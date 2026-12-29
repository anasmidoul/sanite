# Contributing

Thank you. Two rules come before everything else.

1. **No health data, ever.** Not in issues, pull requests, tests, commits or screenshots: no output of `sanite`, no real names, dates,
   centres or medicines, no real report. Tests use an invented portal with invented people. `sanite inspect` prints structure without
   your data, but read it before you share it.
2. **The tool changes a record only when the person says yes to exactly that.** It reads, and it can book or cancel one visit, with one press and never again by itself. It does not hide that it is a program, get around a
   block, store a login, keep a session alive or call the site's private interface. A change that needs one of these is refused.

## Before you write code

Open an issue first for anything bigger than a small fix. The project stays small on purpose: few features, few dependencies.

A failure must never look like an empty list, and a medical value is never guessed. When in doubt, refuse and say why.

## Working on it

You need macOS, Node.js 24 and Google Chrome.

```sh
npm ci
npm run build
npm run check
```

`npm link` makes this copy the `sanite` of every terminal.

`npm run extension` builds the two files of a release in `extension/out`: `sanite.mcpb`, which the Claude app opens, and `install.sh`, which puts the same file in the terminal.

`npm run check` checks types and lint and runs all tests, with real Chrome windows that you do not see. It takes about a quarter of an hour.

- `src/agent.ts` runs inside La Meva Salut's pages, and `src/older.ts` inside the older booking site. `src/lms.ts` decides what to open and when to trust it. `src/daemon.ts` owns the session.
- `src/portal.ts` and `src/page.ts` drive the portals of the other regions. `src/regions.ts` decides which buttons need a yes, and each file in `src/regions/` holds the facts of one portal, from its public pages only. If you use one of these portals yourself, say which part was not found: never what it showed.
- `test/portal.ts` is the invented site, and `test/ppm.ts` the invented older booking site. Copy the structure of the real one, never its content.
- A new check needs a test that fails without it. Try it: remove the check and see.
- Labels come from the site's public Catalan and Spanish texts. Find things by role and visible label, not by class name.

Do not test against the real site in an automated way. If you try something there with your own record, say only yes or no about
what worked.

By contributing you agree that your work is under the [MIT licence](LICENSE).
