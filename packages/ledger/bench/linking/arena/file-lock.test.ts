import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { releaseLock, tryLock } from "./file-lock";

const lockIn = () => join(mkdtempSync(join(tmpdir(), "lock-")), "run.lock");

test("a live holder keeps the lock until it releases it", () => {
  const path = lockIn();
  expect(tryLock(path, 60_000)).toBe(true);
  expect(tryLock(path, 60_000)).toBe(false);
  releaseLock(path);
  expect(tryLock(path, 60_000)).toBe(true);
});

test("a lock left by a crashed process or past its ttl is reclaimed", () => {
  const crashed = lockIn();
  const dead = Bun.spawnSync(["true"]).pid;
  writeFileSync(crashed, JSON.stringify({ pid: dead, at: Date.now() }));
  expect(tryLock(crashed, 60_000)).toBe(true);

  const expired = lockIn();
  writeFileSync(
    expired,
    JSON.stringify({ pid: process.pid, at: Date.now() - 120_000 })
  );
  expect(tryLock(expired, 60_000)).toBe(true);
});
