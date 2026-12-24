import { PRODUCTION } from "./config.ts";
import { runDaemon } from "./daemon.ts";

await runDaemon(PRODUCTION);
