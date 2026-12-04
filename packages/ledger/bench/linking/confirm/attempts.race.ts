import { appendFileSync } from "node:fs";
import { claimAttempt } from "./attempts";

const [dir = "", log = ""] = process.argv.slice(2);

try {
  claimAttempt(dir, {
    at: new Date().toISOString(),
    head: "race",
    reason: "race",
    sealSha256: "race",
    who: String(process.pid),
  });
  appendFileSync(log, "won\n");
} catch {
  appendFileSync(log, "lost\n");
}
