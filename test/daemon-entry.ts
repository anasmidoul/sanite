import { readFileSync } from "node:fs";
import { forRegion, forServer } from "../src/config.ts";
import { runDaemon } from "../src/daemon.ts";

const [, , file, region, serves] = process.argv;
const options = forRegion(JSON.parse(readFileSync(file!, "utf8")), region || undefined);
await runDaemon(serves ? forServer(options) : options);
