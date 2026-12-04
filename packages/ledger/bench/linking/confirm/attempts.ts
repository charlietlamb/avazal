import { writeFileSync } from "node:fs";
import { join } from "node:path";

export interface Attempt {
  readonly at: string;
  readonly head: string;
  readonly reason: string;
  readonly sealSha256: string;
  readonly who: string;
}

export const claimAttempt = (dir: string, attempt: Attempt) => {
  try {
    writeFileSync(
      join(dir, `${attempt.sealSha256}.json`),
      `${JSON.stringify(attempt, null, 2)}\n`,
      { flag: "wx" }
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new Error("confirm seal already opened: cut a new seal first");
    }
    throw error;
  }
};
