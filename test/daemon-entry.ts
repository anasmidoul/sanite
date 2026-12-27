import { readFileSync } from "node:fs";
import { forRegion } from "../src/config.ts";
import { runDaemon } from "../src/daemon.ts";

await runDaemon(forRegion(JSON.parse(readFileSync(process.argv[2]!, "utf8")), process.argv[3]));
