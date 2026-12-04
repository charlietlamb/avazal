import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { releaseLock, tryLock } from "./file-lock";

const RACE = join(import.meta.dir, "file-lock.race.ts");
const lockIn = () => join(mkdtempSync(join(tmpdir(), "lock-")), "run.lock");
const dead = () => Bun.spawnSync(["true"]).pid;

const race = async (lock: string, mode: string, workers: number) => {
  const log = `${lock}.log`;
  writeFileSync(log, "");
  const exits = await Promise.all(
    Array.from(
      { length: workers },
      () =>
        Bun.spawn(["bun", RACE, lock, log, mode, "10"], {
          stdout: "ignore",
          stderr: "inherit",
        }).exited
    )
  );
  expect(exits.every((code) => code === 0)).toBe(true);
  return readFileSync(log, "utf8").split("\n").filter(Boolean);
};

test("a live holder keeps the lock until it releases it", () => {
  const path = lockIn();
  expect(tryLock(path, 60_000)).toBe(true);
  expect(tryLock(path, 60_000)).toBe(false);
  releaseLock(path);
  expect(tryLock(path, 60_000)).toBe(true);
});

test("a lock left by a crashed process or past its ttl is reclaimed", () => {
  const crashed = lockIn();
  writeFileSync(
    `${crashed}.1`,
    JSON.stringify({ pid: dead(), at: Date.now() })
  );
  expect(tryLock(crashed, 60_000)).toBe(true);

  const expired = lockIn();
  writeFileSync(
    `${expired}.1`,
    JSON.stringify({ pid: process.pid, at: Date.now() - 120_000 })
  );
  expect(tryLock(expired, 60_000)).toBe(true);
});

test("racing reclaimers of one crashed lock leave exactly one holder", async () => {
  for (let trial = 0; trial < 5; trial++) {
    const lock = lockIn();
    writeFileSync(`${lock}.7`, JSON.stringify({ pid: dead(), at: Date.now() }));
    const outcomes = await race(lock, "once", 8);
    expect(outcomes.filter((line) => line === "won")).toHaveLength(1);
  }
}, 30_000);

test("processes contending through crashes and releases never overlap", async () => {
  const lock = lockIn();
  writeFileSync(`${lock}.1`, JSON.stringify({ pid: dead(), at: Date.now() }));
  const lines = await race(lock, "loop", 6);
  expect(lines).toHaveLength(6 * 10 * 2);
  for (let i = 0; i < lines.length; i += 2) {
    const pid = lines[i]?.split(" ")[1];
    expect([lines[i], lines[i + 1]]).toEqual([`enter ${pid}`, `exit ${pid}`]);
  }
});
