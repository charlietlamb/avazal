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
  readonly claimsDir: string;
  readonly publication: string;
  readonly remote: string;
  readonly watched: readonly string[];
}

export interface Published {
  readonly others: readonly Attempt[];
  readonly record?: Attempt;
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

export const publishedAttempts = (
  store: ClaimStore,
  sha: string
): Published => {
  const top = git(store.attemptsDir, "rev-parse", "--show-toplevel")?.trim();
  if (!top) {
    throw new Error(`${store.attemptsDir} is not inside a git checkout`);
  }
  const refs = [store.publication, ...store.watched];
  const fetched = git(
    top,
    "fetch",
    "-q",
    store.remote,
    ...refs.map(
      (ref) => `+refs/heads/${ref}:refs/remotes/${store.remote}/${ref}`
    )
  );
  if (fetched === undefined) {
    throw new Error(
      `cannot fetch ${refs.join(", ")} from ${store.remote}: refusing to open confirm`
    );
  }
  const path = relative(top, recordOf(store, sha));
  const [record, ...others] = refs.map((ref) => {
    const text = git(top, "show", `${store.remote}/${ref}:${path}`);
    return text ? (JSON.parse(text) as Attempt) : undefined;
  });
  return {
    record,
    others: others.filter((other) => other !== undefined),
  };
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
