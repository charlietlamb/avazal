import { appendFileSync } from "node:fs";
import { releaseLock, tryLock } from "./file-lock";

const [lock = "", log = "", mode = "once", rounds = "1"] =
  process.argv.slice(2);

if (mode === "once") {
  appendFileSync(log, `${tryLock(lock, 60_000) ? "won" : "lost"}\n`);
  Bun.sleepSync(1000);
} else {
  for (let round = 0; round < Number(rounds); round++) {
    while (!tryLock(lock, 60_000)) {
      Bun.sleepSync(1);
    }
    appendFileSync(log, `enter ${process.pid}\n`);
    Bun.sleepSync(1);
    appendFileSync(log, `exit ${process.pid}\n`);
    releaseLock(lock);
  }
}
