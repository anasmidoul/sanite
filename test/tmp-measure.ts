import { execFileSync } from "node:child_process";
import { read, sleep } from "./harness.ts";
import { Phone, Remote } from "./remote.ts";
const r = await Remote.create({}, process.argv[2] === "window" ? { chromeArgs: ["--use-mock-keychain"] } : {}), { w } = r, phone = await Phone.open(w);
const rss = (label: string) => {
  const all = execFileSync("/bin/ps", ["-axww", "-o", "pid=,rss=,time=,command="], { encoding: "utf8", maxBuffer: 64 << 20 }).split("\n").map((l) => /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)/.exec(l)).filter(Boolean) as RegExpExecArray[];
  const sum = (test: (c: string) => boolean) => Math.round(all.filter((m) => test(m[4]!)).reduce((n, m) => n + Number(m[2]), 0) / 1024);
  const chrome = (c: string) => c.includes(`${w.base}/session`);
  console.log(label, "chrome MB", sum(chrome), "in", all.filter((m) => chrome(m[4]!)).length, "processes; session process MB", sum((c) => c.includes("daemon-entry")), "; server+test MB", Math.round(process.memoryUsage().rss / 1048576));
};
try {
  const ai = await r.connect(phone);
  let t = Date.now(); const { link } = read(await ai.call("log_in")); console.log("log_in answers with the link after", Date.now() - t, "ms");
  t = Date.now(); await r.logIn(phone, link); console.log("typing the whole login", Date.now() - t, "ms");
  t = Date.now(); console.log(read(await ai.call("log_in")).outcome, "after", Date.now() - t, "ms"); rss("open:");
  t = Date.now(); read(await ai.call("list_appointments")); console.log("list_appointments", Date.now() - t, "ms"); await sleep(1000); rss("after reading:");
  t = Date.now(); read(await ai.call("log_out")); console.log("log_out", Date.now() - t, "ms");
  await ai.close();
} finally { await phone.close(); await r.close(); }
