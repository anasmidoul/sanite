import { readFileSync } from "node:fs";
import { forPerson, forRegion } from "../src/config.ts";
import { runDaemon } from "../src/daemon.ts";

await runDaemon(forPerson(forRegion(JSON.parse(readFileSync(process.argv[2]!, "utf8")), process.argv[3] || undefined), process.argv[4]));
