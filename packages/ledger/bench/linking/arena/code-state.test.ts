import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { codeState } from "./code-state";

const repo = () => {
  const cwd = mkdtempSync(join(tmpdir(), "code-state-"));
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      ["-c", "user.name=t", "-c", "user.email=t@t", ...args],
      { cwd, encoding: "utf8" }
    ).trim();
  git("init", "-q");
  writeFileSync(join(cwd, "linker.ts"), "export const a = 1;\n");
  git("add", ".");
  git("commit", "-qm", "init", "--no-verify");
  return { cwd, head: git("rev-parse", "HEAD") };
};

test("a clean tree records its commit and no worktree hash", () => {
  const { cwd, head } = repo();
  expect(codeState(cwd, "results")).toEqual({ head, dirty: false });
});

test("run output under the ignored path leaves the tree clean", () => {
  const { cwd, head } = repo();
  mkdirSync(join(cwd, "results"));
  writeFileSync(join(cwd, "results", "run.json"), "{}");
  expect(codeState(cwd, "results")).toEqual({ head, dirty: false });
});

test("an uncommitted edit marks the tree dirty and the hash follows its content", () => {
  const { cwd, head } = repo();
  writeFileSync(join(cwd, "linker.ts"), "export const a = 2;\n");
  const first = codeState(cwd, "results");
  writeFileSync(join(cwd, "linker.ts"), "export const a = 3;\n");
  const second = codeState(cwd, "results");
  expect(first).toMatchObject({ head, dirty: true });
  expect(second).toMatchObject({ head, dirty: true });
  expect(first.worktreeSha256).not.toBe(second.worktreeSha256);
});

test("an untracked source file marks the tree dirty", () => {
  const { cwd } = repo();
  writeFileSync(join(cwd, "rule.ts"), "export const b = 1;\n");
  expect(codeState(cwd, "results").dirty).toBe(true);
});
