import { forPerson, forRegion, PRODUCTION } from "./config.ts";
import { runDaemon } from "./daemon.ts";

const [, , region, base] = process.argv;
await runDaemon(forPerson(forRegion(PRODUCTION, region || undefined), base));
