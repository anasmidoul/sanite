import { forRegion, forServer, PRODUCTION } from "./config.ts";
import { runDaemon } from "./daemon.ts";

const [, , region, serves] = process.argv;
const options = forRegion(PRODUCTION, region || undefined);
await runDaemon(serves ? forServer(options) : options);
