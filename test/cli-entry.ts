// Test-only entry: like src/main.ts, but with options from a file. The published tool has no way to change them.
import { readFileSync } from "node:fs";
import { main } from "../src/cli.ts";

process.exitCode = await main(process.argv.slice(3), JSON.parse(readFileSync(process.argv[2]!, "utf8")));
