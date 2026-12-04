import { appendFileSync, existsSync, readFileSync } from "node:fs";

export interface Attempt {
  readonly at: string;
  readonly head: string;
  readonly reason: string;
  readonly sealSha256: string;
  readonly who: string;
}

export const readAttempts = (path: string): Attempt[] =>
  existsSync(path)
    ? readFileSync(path, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Attempt)
    : [];

export const recordAttempt = (path: string, attempt: Attempt) => {
  appendFileSync(path, `${JSON.stringify(attempt)}\n`);
};
