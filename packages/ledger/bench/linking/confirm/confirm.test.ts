import { afterEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { orgId } from "../../fixtures/fixture-event";
import { corpusNamed } from "../corpora";
import { syntheticCorpus } from "../corpora/synthetic/corpus";
import { makeHoldoutScenarioCorpus } from "../corpora/synthetic/holdout-scenarios";
import { orgNumber, SPLITS } from "../corpora/synthetic/splits";
import type { ClaimStore } from "./attempts";
import { buildConfirm, GENERATOR_VERSION } from "./build";
import { loadConfirm } from "./index";
import { CONFIRM_OPT_IN, confirmOptedIn } from "./opt-in";
import { corpusHash, relationCounts } from "./seal";
import seal from "./seal.json";

const SEALED_LITERAL = /["']sealed["']/u;
const MAIN_RELATIONS = ["discusses", "implements", "touches", "refs"];
const sealedOrgs = new Set(
  SPLITS.sealed.names.map((_, index) => orgId(orgNumber("sealed", index)))
);
const sample = syntheticCorpus({ scale: 0.02 });
const sampleSha = corpusHash(sample);
const folders: string[] = [];
const tempDir = () => {
  const folder = mkdtempSync(join(tmpdir(), "confirm-"));
  folders.push(folder);
  return folder;
};
const git = (cwd: string, ...args: string[]) => {
  const result = Bun.spawnSync(
    [
      "git",
      "-c",
      "user.name=tester",
      "-c",
      "user.email=tester@example.com",
      "-c",
      "core.hooksPath=/dev/null",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ],
    { cwd }
  );
  if (result.exitCode !== 0) {
    throw new Error(result.stderr.toString());
  }
};
const remote = () => {
  const root = tempDir();
  git(root, "init", "-q", "--bare", "-b", "main", "origin.git");
  git(root, "clone", "-q", "origin.git", "seed");
  writeFileSync(join(root, "seed", "README"), "seed\n");
  git(join(root, "seed"), "add", "README");
  git(join(root, "seed"), "commit", "-qm", "seed");
  git(join(root, "seed"), "push", "-q", "origin", "HEAD:main", "HEAD:ledger");
  return (name: string): ClaimStore => {
    git(root, "clone", "-q", "origin.git", name);
    const attempts = join(root, name, "attempts");
    mkdirSync(attempts, { recursive: true });
    return {
      attemptsDir: attempts,
      claimsDir: join(root, name, ".claims"),
      remote: "origin",
      publication: "ledger",
      watched: ["main"],
    };
  };
};
const publish = ({ attemptsDir }: ClaimStore, branch = "ledger") => {
  git(attemptsDir, "add", ".");
  git(attemptsDir, "commit", "-qm", "claim confirm");
  git(attemptsDir, "push", "-q", "origin", `HEAD:${branch}`);
};
const options = (store: ClaimStore) => {
  const calls = { built: 0 };
  return {
    calls,
    unseal: true,
    reason: "gate run",
    store,
    build: () => {
      calls.built += 1;
      return sample;
    },
    sealSha256: sampleSha,
    head: "head",
    now: () => "2026-01-01T00:00:00.000Z",
    who: "tester",
  };
};

afterEach(() => {
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

describe("confirm seal without opening it", () => {
  test("the committed seal records at least 200 gold links per main relation", () => {
    expect(seal.generator).toBe(GENERATOR_VERSION);
    const counts = seal.counts.relations as Record<string, number>;
    for (const rel of MAIN_RELATIONS) {
      expect(counts[rel] ?? 0).toBeGreaterThanOrEqual(200);
    }
  });

  test("the hash covers people and actors", () => {
    expect(sample.people.length).toBeGreaterThan(0);
    expect(sample.actors.length).toBeGreaterThan(0);
    expect(corpusHash({ ...sample, people: sample.people.slice(1) })).not.toBe(
      sampleSha
    );
    expect(corpusHash({ ...sample, actors: sample.actors.slice(1) })).not.toBe(
      sampleSha
    );
  });

  test("sealed organizations are disjoint from spent, dev, test and paired holdout ones", () => {
    const used = (["dev", "test", "confirm"] as const).flatMap((split) =>
      SPLITS[split].names.map((_, index) => orgId(orgNumber(split, index)))
    );
    expect(used.filter((id) => sealedOrgs.has(id))).toEqual([]);
    expect(
      makeHoldoutScenarioCorpus().events.filter(({ orgId: id }) =>
        sealedOrgs.has(id)
      )
    ).toEqual([]);
  });

  test("the synthetic corpus route never yields a sealed organization", async () => {
    const opened = await corpusNamed("synthetic");
    expect(opened.events.filter(({ orgId: id }) => sealedOrgs.has(id))).toEqual(
      []
    );
  });

  test.if(!confirmOptedIn())(
    `the spent confirm route refuses to load without ${CONFIRM_OPT_IN}=1`,
    async () => {
      await expect(corpusNamed("confirm-spent")).rejects.toThrow(
        CONFIRM_OPT_IN
      );
    }
  );

  test.if(!confirmOptedIn())(
    `building the sealed split refuses without ${CONFIRM_OPT_IN}=1`,
    () => {
      expect(() => buildConfirm()).toThrow(CONFIRM_OPT_IN);
    }
  );

  test("only confirm/build.ts generates the sealed split", async () => {
    const root = join(import.meta.dir, "..");
    const allowed = new Set([
      "confirm/build.ts",
      "corpora/synthetic/splits.ts",
      "corpora/synthetic/corpus.ts",
    ]);
    const offenders: string[] = [];
    for await (const file of new Bun.Glob("**/*.ts").scan(root)) {
      if (
        allowed.has(file) ||
        file.endsWith(".test.ts") ||
        file.startsWith("results/")
      ) {
        continue;
      }
      if (SEALED_LITERAL.test(readFileSync(join(root, file), "utf8"))) {
        offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });

  test("the attempt directory is committed so every checkout sees past unseals", () => {
    const tracked = Bun.spawnSync([
      "git",
      "ls-files",
      "--error-unmatch",
      join(import.meta.dir, "attempts", ".gitkeep"),
    ]);
    expect(tracked.exitCode).toBe(0);
  });

  test.if(!confirmOptedIn())(
    `the corpus constructor itself refuses both held-out splits without ${CONFIRM_OPT_IN}=1`,
    () => {
      for (const split of ["sealed", "confirm"] as const) {
        expect(() => syntheticCorpus({ splits: [split] })).toThrow(
          CONFIRM_OPT_IN
        );
        expect(() =>
          syntheticCorpus({ scale: 0.01, splits: ["dev", split] })
        ).toThrow(CONFIRM_OPT_IN);
      }
    }
  );

  test("refuses without the unseal flag or a reason and writes nothing", () => {
    const store = remote()("a");
    const run = options(store);
    expect(() => loadConfirm({ ...run, unseal: false })).toThrow();
    expect(() => loadConfirm({ ...run, reason: " " })).toThrow();
    expect(run.calls.built).toBe(0);
    expect(readdirSync(store.attemptsDir)).toEqual([]);
  });

  test("an unpublished claim never builds; it writes the record to commit and push", () => {
    const store = remote()("a");
    const run = options(store);
    expect(() => loadConfirm(run)).toThrow("commit and push");
    expect(() => loadConfirm(run)).toThrow("not on origin/ledger");
    expect(run.calls.built).toBe(0);
    const record = JSON.parse(
      readFileSync(join(store.attemptsDir, `${sampleSha}.json`), "utf8")
    );
    expect(record).toMatchObject({
      at: "2026-01-01T00:00:00.000Z",
      head: "head",
      reason: "gate run",
      sealSha256: sampleSha,
      who: "tester",
    });
    expect(record.nonce).toBeString();
  });

  test("one claim pushed to the remote base opens the seal once, in its own checkout only", () => {
    const clone = remote();
    const first = clone("first");
    const second = clone("second");
    expect(() => loadConfirm(options(first))).toThrow("commit and push");
    expect(() => loadConfirm(options(second))).toThrow("commit and push");
    publish(first);

    const rival = options(second);
    expect(() => loadConfirm(rival)).toThrow("another checkout");
    expect(rival.calls.built).toBe(0);

    const late = clone("late");
    const fresh = options(late);
    expect(() => loadConfirm(fresh)).toThrow("already claimed");
    expect(fresh.calls.built).toBe(0);
    expect(existsSync(late.claimsDir)).toBe(false);

    expect(loadConfirm(options(first))).toBe(sample);
    expect(() => loadConfirm(options(first))).toThrow("already opened");
  });

  test("a rival claim on another branch blocks both claimants", () => {
    const clone = remote();
    const first = clone("first");
    const second = clone("second");
    expect(() => loadConfirm(options(first))).toThrow("commit and push");
    expect(() => loadConfirm(options(second))).toThrow("commit and push");
    publish(first, "ledger");
    publish(second, "main");
    const runs = [options(first), options(second)];
    expect(() => loadConfirm(runs[0])).toThrow("conflicting confirm claim");
    expect(() => loadConfirm(runs[1])).toThrow("another checkout");
    expect(runs.map(({ calls }) => calls.built)).toEqual([0, 0]);
  });

  test("a claim published only off the publication branch never opens", () => {
    const store = remote()("a");
    const run = options(store);
    expect(() => loadConfirm(run)).toThrow("commit and push");
    publish(store, "main");
    expect(() => loadConfirm(run)).toThrow("not on origin/ledger");
    expect(run.calls.built).toBe(0);
  });

  test("fails closed when the remote cannot be fetched after a published claim", () => {
    const store = remote()("a");
    const run = options(store);
    expect(() => loadConfirm(run)).toThrow("commit and push");
    publish(store);
    git(store.attemptsDir, "remote", "set-url", "origin", "/nonexistent");
    expect(() => loadConfirm(run)).toThrow("cannot fetch");
    expect(run.calls.built).toBe(0);
  });

  test("fails closed without claiming when the publication branch is missing", () => {
    const store = { ...remote()("a"), publication: "absent" };
    const run = options(store);
    expect(() => loadConfirm(run)).toThrow("cannot fetch");
    expect(readdirSync(store.attemptsDir)).toEqual([]);
    expect(run.calls.built).toBe(0);
  });

  test("a published claim still refuses a corpus that does not match the seal", () => {
    const store = remote()("a");
    const run = { ...options(store), sealSha256: "other" };
    expect(() => loadConfirm(run)).toThrow("commit and push");
    publish(store);
    expect(() => loadConfirm(run)).toThrow("does not match");
  });

  test("concurrent authorized opens in one checkout build exactly once", async () => {
    const store = remote()("a");
    expect(() => loadConfirm(options(store))).toThrow("commit and push");
    publish(store);
    const log = join(tempDir(), "outcomes.log");
    await Promise.all(
      Array.from(
        { length: 8 },
        () =>
          Bun.spawn([
            process.execPath,
            join(import.meta.dir, "attempts.race.ts"),
            store.attemptsDir,
            store.claimsDir,
            sampleSha,
            log,
          ]).exited
      )
    );
    const lines = readFileSync(log, "utf8").trim().split("\n");
    const count = (prefix: string) =>
      lines.filter((line) => line.startsWith(prefix)).length;
    expect(count("built")).toBe(1);
    expect(count("won")).toBe(1);
    expect(count("lost: confirm seal already opened")).toBe(7);
  }, 60_000);
});

describe.if(confirmOptedIn())(
  "confirm seal integrity (opens the split)",
  () => {
    test("the built corpus matches the committed seal on fresh organizations only", () => {
      const corpus = buildConfirm();
      expect(corpusHash(corpus)).toBe(seal.sha256);
      expect(seal.counts.links).toBe(corpus.links.length);
      expect(seal.counts.events).toBe(corpus.events.length);
      expect(seal.counts.relations as Record<string, number>).toEqual(
        relationCounts(corpus)
      );
      expect(new Set(corpus.events.map(({ orgId: id }) => id))).toEqual(
        sealedOrgs
      );
      expect(
        corpus.workItems.every(({ orgId: id }) => sealedOrgs.has(id))
      ).toBe(true);
    });
  }
);
