import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { orgId } from "../../fixtures/fixture-event";
import { corpusNamed } from "../corpora";
import { syntheticCorpus } from "../corpora/synthetic/corpus";
import { makeHoldoutScenarioCorpus } from "../corpora/synthetic/holdout-scenarios";
import { orgNumber, SPLITS } from "../corpora/synthetic/splits";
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
const attemptsDir = () => {
  const folder = mkdtempSync(join(tmpdir(), "confirm-"));
  folders.push(folder);
  return folder;
};
const options = (dir: string) => ({
  unseal: true,
  reason: "gate run",
  attemptsDir: dir,
  build: () => sample,
  sealSha256: sampleSha,
  head: "head",
  now: () => "2026-01-01T00:00:00.000Z",
  who: "tester",
});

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

  test("refuses without the unseal flag or a reason and writes nothing", () => {
    const dir = attemptsDir();
    let built = 0;
    const counted = {
      ...options(dir),
      build: () => {
        built += 1;
        return sample;
      },
    };
    expect(() => loadConfirm({ ...counted, unseal: false })).toThrow();
    expect(() => loadConfirm({ ...counted, reason: " " })).toThrow();
    expect(built).toBe(0);
    expect(readdirSync(dir)).toEqual([]);
  });

  test("refuses a corpus that does not match the seal and writes nothing", () => {
    const dir = attemptsDir();
    expect(() => loadConfirm({ ...options(dir), sealSha256: "other" })).toThrow(
      "does not match"
    );
    expect(readdirSync(dir)).toEqual([]);
  });

  test("records the attempt before returning data and refuses a second unseal", () => {
    const dir = attemptsDir();
    const opened = loadConfirm(options(dir));
    expect(readdirSync(dir)).toEqual([`${sampleSha}.json`]);
    expect(
      JSON.parse(readFileSync(join(dir, `${sampleSha}.json`), "utf8"))
    ).toEqual({
      at: "2026-01-01T00:00:00.000Z",
      head: "head",
      reason: "gate run",
      sealSha256: sampleSha,
      who: "tester",
    });
    expect(opened).toBe(sample);
    expect(() => loadConfirm(options(dir))).toThrow("already opened");
    expect(readdirSync(dir)).toHaveLength(1);
  });

  test("concurrent unseals across processes let exactly one through", async () => {
    const dir = attemptsDir();
    const log = join(dir, "outcomes.log");
    await Promise.all(
      Array.from(
        { length: 8 },
        () =>
          Bun.spawn([
            process.execPath,
            join(import.meta.dir, "attempts.race.ts"),
            dir,
            log,
          ]).exited
      )
    );
    const outcomes = readFileSync(log, "utf8").trim().split("\n");
    expect(outcomes).toHaveLength(8);
    expect(outcomes.filter((outcome) => outcome === "won")).toHaveLength(1);
  });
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
