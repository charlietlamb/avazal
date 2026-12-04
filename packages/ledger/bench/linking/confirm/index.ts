import { fileURLToPath } from "node:url";
import type { Corpus } from "../corpus";
import { readAttempts, recordAttempt } from "./attempts";
import { buildConfirm } from "./build";
import { corpusHash } from "./seal";
import seal from "./seal.json";

const ATTEMPTS = fileURLToPath(new URL("attempts.jsonl", import.meta.url));

const gitHead = () =>
  new TextDecoder()
    .decode(Bun.spawnSync(["git", "rev-parse", "HEAD"]).stdout)
    .trim();

export interface UnsealOptions {
  readonly attemptsPath?: string;
  readonly head?: string;
  readonly now?: () => string;
  readonly reason: string;
  readonly unseal: boolean;
  readonly who?: string;
}

export const loadConfirm = ({
  unseal,
  reason,
  attemptsPath = ATTEMPTS,
  head = gitHead(),
  now = () => new Date().toISOString(),
  who = Bun.env.USER ?? "unknown",
}: UnsealOptions): Corpus => {
  if (unseal !== true) {
    throw new Error("confirm is sealed: pass unseal: true with a reason");
  }
  if (!reason.trim()) {
    throw new Error("confirm unseal needs a reason");
  }
  const corpus = buildConfirm();
  const sha256 = corpusHash(corpus);
  if (sha256 !== seal.sha256) {
    throw new Error("confirm corpus does not match seal.json");
  }
  if (readAttempts(attemptsPath).some((past) => past.sealSha256 === sha256)) {
    throw new Error("confirm seal already opened: cut a new seal first");
  }
  recordAttempt(attemptsPath, {
    at: now(),
    head,
    reason,
    sealSha256: sha256,
    who,
  });
  return corpus;
};
