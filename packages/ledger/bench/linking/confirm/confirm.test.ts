import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { orgId } from "../../fixtures/fixture-event";
import { corpusNamed } from "../corpora";
import { makeHoldoutScenarioCorpus } from "../corpora/synthetic/holdout-scenarios";
import { orgNumber, SPLITS } from "../corpora/synthetic/splits";
import { buildConfirm, GENERATOR_VERSION } from "./build";
import { loadConfirm } from "./index";
import { corpusHash, relationCounts } from "./seal";
import seal from "./seal.json";

const corpus = buildConfirm();
const sealedOrgs = new Set(
  SPLITS.sealed.names.map((_, index) => orgId(orgNumber("sealed", index)))
);
const folders: string[] = [];
const attemptsDir = () => {
  const folder = mkdtempSync(join(tmpdir(), "confirm-"));
  folders.push(folder);
  return folder;
};
const options = (dir: string, reason = "gate run") => ({
  unseal: true,
  reason,
  attemptsDir: dir,
  head: "head",
  now: () => "2026-01-01T00:00:00.000Z",
  who: "tester",
});

afterEach(() => {
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

describe("confirm seal", () => {
  test("has at least 200 gold links for every main relation", () => {
    const counts = relationCounts(corpus);
    for (const rel of ["discusses", "implements", "touches", "refs"]) {
      expect(counts[rel] ?? 0).toBeGreaterThanOrEqual(200);
    }
  });

  test("matches the committed seal", () => {
    expect(corpusHash(corpus)).toBe(seal.sha256);
    expect(seal.generator).toBe(GENERATOR_VERSION);
    expect(seal.counts.links).toBe(corpus.links.length);
    expect(seal.counts.events).toBe(corpus.events.length);
    expect(seal.counts.relations as Record<string, number>).toEqual(
      relationCounts(corpus)
    );
    expect(buildConfirm()).toEqual(corpus);
  });

  test("the hash covers people and actors", () => {
    expect(corpusHash({ ...corpus, people: corpus.people.slice(1) })).not.toBe(
      seal.sha256
    );
    expect(corpusHash({ ...corpus, actors: corpus.actors.slice(1) })).not.toBe(
      seal.sha256
    );
  });

  test("builds only fresh sealed organizations, never spent, dev, test or paired holdout ones", () => {
    const orgs = new Set(corpus.events.map(({ orgId: id }) => id));
    expect(orgs).toEqual(sealedOrgs);
    const used = (["dev", "test", "confirm"] as const).flatMap((split) =>
      SPLITS[split].names.map((_, index) => orgId(orgNumber(split, index)))
    );
    expect(used.filter((id) => orgs.has(id))).toEqual([]);
    expect(
      makeHoldoutScenarioCorpus().events.filter(({ orgId: id }) =>
        orgs.has(id)
      )
    ).toEqual([]);
    expect(corpus.workItems.every(({ orgId: id }) => orgs.has(id))).toBe(true);
  });

  test.each([
    "synthetic",
    "confirm-spent",
  ])("the %s corpus route never yields a sealed organization", async (name) => {
    const opened = await corpusNamed(name);
    expect(opened.events.filter(({ orgId: id }) => sealedOrgs.has(id))).toEqual(
      []
    );
  });

  test("only confirm/build.ts generates the sealed split", async () => {
    const root = join(import.meta.dir, "..");
    const allowed = new Set(["confirm/build.ts", "corpora/synthetic/splits.ts"]);
    const offenders: string[] = [];
    for await (const file of new Bun.Glob("**/*.ts").scan(root)) {
      if (
        allowed.has(file) ||
        file.endsWith(".test.ts") ||
        relative(root, join(root, file)).startsWith("results/")
      ) {
        continue;
      }
      if (/["']sealed["']/u.test(readFileSync(join(root, file), "utf8"))) {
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

  test("refuses without the unseal flag and writes nothing", () => {
    const dir = attemptsDir();
    expect(() => loadConfirm({ ...options(dir), unseal: false })).toThrow();
    expect(() => loadConfirm({ ...options(dir), reason: " " })).toThrow();
    expect(readdirSync(dir)).toEqual([]);
  });

  test("records the attempt before returning data and refuses a second unseal", () => {
    const dir = attemptsDir();
    const opened = loadConfirm(options(dir));
    expect(readdirSync(dir)).toEqual([`${seal.sha256}.json`]);
    expect(
      JSON.parse(readFileSync(join(dir, `${seal.sha256}.json`), "utf8"))
    ).toEqual({
      at: "2026-01-01T00:00:00.000Z",
      head: "head",
      reason: "gate run",
      sealSha256: seal.sha256,
      who: "tester",
    });
    expect(opened.links.length).toBe(corpus.links.length);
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
