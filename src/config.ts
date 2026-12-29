import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import type { Screen } from "./labels.ts";
import { type Region, REGIONS } from "./regions.ts";

export interface Options {
  /** The only site the tool may attach to. */
  origin: string;
  loginHosts: string[];
  /** Hosts (and their subdomains) of the waiting room. */
  queueHosts: string[];
  /** The older booking site of primary care, which LMS opens in a tab of its own for some centres. The tool only goes there through LMS. */
  bookingSite: string;
  startUrl: string;
  /** The other regions, by the name typed after "sanite login". */
  regions: Record<string, Region>;
  /** The one of this session. None: La Meva Salut, in Catalonia. */
  region?: Region;
  /** Private folder that holds the session. */
  base: string;
  /** Only for "sanite serve", on a Mac: the folder of the other commands, which can be in use too. A booking that may have been sent is remembered for both. */
  localBase?: string;
  /** The same for "sanite serve". It also keeps there which AI programs may come in. */
  serveBase: string;
  chrome: string[];
  chromeArgs: string[];
  /** Arguments for node that start the background process. */
  daemon: string[];
  /** How long an unfinished login waits. */ idleMs: number;
  /** The longest a session stays open. La Meva Salut can end it sooner. */ totalMs: number;
  /** For how long the site can go on showing an older copy of the visits. About five minutes, says its code. */ copyMs: number;
  /** Longest wait for a page to become readable. */
  loadMs: number;
  /** The same for LMS's agenda and booking, which can ask their server again up to 29 times, a second apart, before they show anything. */
  agendaMs: number;
  /** How long the tab may pass through a login or unknown page before the tool gives up on it. */
  detourMs: number;
  /** How long a page must stay unchanged when nothing else shows that it has loaded. */
  settleMs: number;
  /** How long a page of another region's portal must stand still, with nothing on its way, before the tool believes that it is finished. */
  quietMs: number;
  /** After how long the tool no longer waits for one answer that the page asked for, and says that it still can come. */
  slowMs: number;
  /** The program of macOS that draws a page of a report, and the longest it may take for one. */
  osascript: string;
  /** The program of Linux for that. Undefined: macOS does it. */
  pdftoppm?: string;
  /** Only for "sanite serve": its owner is somewhere else and sees Chrome as pictures, and no page of it reaches what is near this computer. "near": what it may reach there all the same, and "far": whether it reaches the internet. Only the tests and the demo change them. */
  remote?: { near: string[]; far: boolean };
  drawMs: number;
  /** How long LMS must keep saying "nothing here" before the tool believes it. */
  emptyMs: Record<Screen, number>;
}

// There is deliberately no flag or environment variable for any of this. Tests build their own Options.
export const PRODUCTION: Options = {
  origin: "https://lamevasalut.gencat.cat",
  loginHosts: ["acces.lamevasalut.gencat.cat"],
  queueHosts: ["queue-it.net"],
  bookingSite: "https://citasalut.gencat.cat/PPM/",
  startUrl: "https://lamevasalut.gencat.cat/v2",
  regions: REGIONS,
  base: `${homedir()}/Library/Caches/sanite`,
  serveBase: `${homedir()}/${process.platform === "darwin" ? "Library/Caches" : ".cache"}/sanite-serve`,
  chrome: [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    `${homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
    "/opt/google/chrome/chrome",
    "/usr/lib/chromium/chromium",
  ],
  chromeArgs: [],
  daemon: [fileURLToPath(import.meta.resolve("./daemon-main.js"))],
  idleMs: 15 * 60_000,
  totalMs: 24 * 60 * 60_000,
  copyMs: 6 * 60_000,
  loadMs: 45_000,
  agendaMs: 90_000,
  detourMs: 8_000,
  settleMs: 6_000,
  quietMs: 1_500,
  slowMs: 20_000,
  osascript: "/usr/bin/osascript",
  ...(process.platform === "darwin" ? {} : { pdftoppm: "/usr/bin/pdftoppm" }),
  drawMs: 20_000,
  // LMS's medication page can show its "nothing prescribed" text while the list is still loading. The others do not.
  emptyMs: { meds: 30_000, "previous-meds": 3_000, appointments: 3_000, "past-appointments": 3_000, reports: 3_000, notifications: 3_000, diagnoses: 3_000, "past-diagnoses": 3_000, "waiting-lists": 3_000 },
};

/** The same tool for the portal of another region. */
export const forRegion = (options: Options, id: string | undefined): Options => (id === undefined ? options : { ...options, region: options.regions[id]!, startUrl: options.regions[id]!.start });

/** What "sanite serve" uses: a session of its own, beside the one of the other commands, that never lasts longer than the portals keep one. */
export const forServer = (options: Options): Options => ({ ...options, base: options.serveBase, localBase: process.platform === "darwin" ? (options.localBase ?? options.base) : options.serveBase, remote: options.remote ?? { near: [], far: true }, totalMs: Math.min(options.totalMs, 60 * 60_000) });
