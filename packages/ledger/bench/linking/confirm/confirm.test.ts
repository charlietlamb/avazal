import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { orgId } from "../../fixtures/fixture-event";
import { buildConfirm, GENERATOR_VERSION } from "./build";
import { loadConfirm } from "./index";
import { corpusHash, relationCounts } from "./seal";
import seal from "./seal.json";

const corpus = buildConfirm();
const folders: string[] = [];
const attemptsPath = () => {
  const folder = mkdtempSync(join(tmpdir(), "confirm-"));
  folders.push(folder);
  return join(folder, "attempts.jsonl");
};
const options = (path: string, reason = "gate run") => ({
  unseal: true,
  reason,
  attemptsPath: path,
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

  test("builds only confirm and holdout organizations", () => {
    const dev = new Set(
      Array.from({ length: 3 }, (_, index) => orgId(300 + index))
    );
    const test = new Set(
      Array.from({ length: 5 }, (_, index) => orgId(303 + index))
    );
    const orgs = new Set(corpus.events.map(({ orgId: id }) => id));
    expect(orgs.intersection(dev).size).toBe(0);
    expect(orgs.intersection(test).size).toBe(0);
    expect(corpus.workItems.every(({ orgId: id }) => orgs.has(id))).toBe(true);
  });

  test("refuses without the unseal flag and writes nothing", () => {
    const path = attemptsPath();
    expect(() => loadConfirm({ ...options(path), unseal: false })).toThrow();
    expect(() => loadConfirm({ ...options(path), reason: " " })).toThrow();
    expect(existsSync(path)).toBe(false);
  });

  test("records the attempt before returning data and refuses a second unseal", () => {
    const path = attemptsPath();
    const opened = loadConfirm(options(path));
    const [line] = readFileSync(path, "utf8").trim().split("\n");
    expect(JSON.parse(line ?? "")).toEqual({
      at: "2026-01-01T00:00:00.000Z",
      head: "head",
      reason: "gate run",
      sealSha256: seal.sha256,
      who: "tester",
    });
    expect(opened.links.length).toBe(corpus.links.length);
    expect(() => loadConfirm(options(path))).toThrow();
    expect(readFileSync(path, "utf8").trim().split("\n")).toHaveLength(1);
  });
});
