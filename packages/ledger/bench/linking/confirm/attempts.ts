import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

export interface Attempt {
  readonly at: string;
  readonly head: string;
  readonly nonce: string;
  readonly reason: string;
  readonly sealSha256: string;
  readonly who: string;
}

export interface ClaimStore {
  readonly attemptsDir: string;
  readonly bases: readonly string[];
  readonly claimsDir: string;
  readonly remote: string;
}

const git = (dir: string, ...args: string[]) => {
  const result = Bun.spawnSync(["git", "-C", dir, ...args]);
  return result.exitCode === 0 ? result.stdout.toString() : undefined;
};

const exclusive = (path: string, text: string) => {
  try {
    writeFileSync(path, text, { flag: "wx" });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      return false;
    }
    throw error;
  }
};

const recordOf = (store: ClaimStore, sha: string) =>
  join(store.attemptsDir, `${sha}.json`);

export const publishedAttempt = (store: ClaimStore, sha: string) => {
  const top = git(store.attemptsDir, "rev-parse", "--show-toplevel")?.trim();
  if (!top) {
    throw new Error(`${store.attemptsDir} is not inside a git checkout`);
  }
  const path = relative(top, recordOf(store, sha));
  const fetched = store.bases.filter(
    (base) => git(top, "fetch", "-q", store.remote, base) !== undefined
  );
  if (fetched.length === 0) {
    throw new Error(
      `cannot fetch ${store.bases.join(" or ")} from ${store.remote} to check confirm claims`
    );
  }
  for (const base of fetched) {
    const text = git(top, "show", `${store.remote}/${base}:${path}`);
    if (text) {
      return JSON.parse(text) as Attempt;
    }
  }
  return;
};

export const claimAttempt = (
  store: ClaimStore,
  attempt: Omit<Attempt, "nonce">
) => {
  const record = recordOf(store, attempt.sealSha256);
  const nonce = randomUUID();
  mkdirSync(store.claimsDir, { recursive: true });
  if (
    !(
      exclusive(
        record,
        `${JSON.stringify({ ...attempt, nonce }, null, 2)}\n`
      ) &&
      exclusive(join(store.claimsDir, `${attempt.sealSha256}.nonce`), nonce)
    )
  ) {
    throw new Error("confirm seal already claimed: cut a new seal first");
  }
  return record;
};

export const localNonce = (store: ClaimStore, sha: string) => {
  const path = join(store.claimsDir, `${sha}.nonce`);
  return existsSync(path) ? readFileSync(path, "utf8").trim() : undefined;
};

export const markOpened = (claimsDir: string, sha: string) => {
  mkdirSync(claimsDir, { recursive: true });
  if (!exclusive(join(claimsDir, `${sha}.opened`), new Date().toISOString())) {
    throw new Error("confirm seal already opened: cut a new seal first");
  }
};
