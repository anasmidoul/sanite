#!/usr/bin/env node
import { main } from "./cli.ts";
import { PRODUCTION } from "./config.ts";

process.exitCode = await main(process.argv.slice(2), PRODUCTION);
