import { forRegion, PRODUCTION } from "./config.ts";
import { runDaemon } from "./daemon.ts";

await runDaemon(forRegion(PRODUCTION, process.argv[2]));
