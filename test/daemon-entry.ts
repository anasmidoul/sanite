import { readFileSync } from "node:fs";
import { runDaemon } from "../src/daemon.ts";

await runDaemon(JSON.parse(readFileSync(process.argv[2]!, "utf8")));
