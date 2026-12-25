#!/usr/bin/env node
// Stands in for Chrome where a test must see every byte the tool sends. It writes them to pipe.log.
import { appendFileSync, createReadStream, existsSync, readFileSync, writeFileSync, writeSync } from "node:fs";

const profile = process.argv.find((a) => a.startsWith("--user-data-dir=")).split("=")[1];
const log = `${profile}/../../../pipe.log`;
writeFileSync(log, "");
createReadStream(null, { fd: 3 })
  .on("data", (chunk) => {
    appendFileSync(log, chunk);
    for (const text of chunk.toString().split("\0").filter(Boolean)) {
      const { id, method } = JSON.parse(text);
      const tabs = existsSync(`${log}.tabs`) ? JSON.parse(readFileSync(`${log}.tabs`, "utf8")) : ["https://acces.example/login?code=SECRET"];
      const result = method === "Target.getTargets" ? { targetInfos: tabs.map((url, i) => ({ targetId: `T${i}`, type: "page", url })) } : {};
      writeSync(4, `${JSON.stringify({ id, result })}\0`);
    }
  })
  .on("close", () => process.exit(0));
