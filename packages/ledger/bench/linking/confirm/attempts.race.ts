import { appendFileSync } from "node:fs";
import { markOpened } from "./attempts";

const [dir = "", log = ""] = process.argv.slice(2);

try {
  markOpened(dir, "race");
  appendFileSync(log, "won\n");
} catch {
  appendFileSync(log, "lost\n");
}
