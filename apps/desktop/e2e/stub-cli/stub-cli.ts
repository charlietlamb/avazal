import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { delimiter, join } from "node:path";

export const STUB_BIN = import.meta.dirname;

export const fixture = (name: string) =>
  readFileSync(
    join(import.meta.dirname, "../../src/main/agents/fixtures", name),
    "utf8"
  );

export const stubEnv = (log: string, home: string) => ({
  ...process.env,
  HOME: home,
  AVAZAL_STUB_LOG: log,
  PATH: `${STUB_BIN}${delimiter}${process.env.PATH ?? ""}`,
});

export interface StubCall {
  readonly args: string;
  readonly cli: string;
  readonly cwd: string;
}

export const stubCalls = (log: string): readonly StubCall[] =>
  readFileSync(log, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => {
      const [cli = "", cwd = "", args = ""] = line.split("\t");
      return { cli, cwd, args };
    });

const git = (args: readonly string[]) =>
  execFileSync(
    "git",
    ["-c", "user.name=Avazal", "-c", "user.email=e2e@avazal.test", ...args],
    { stdio: "ignore" }
  );

export const makeCheckout = (root: string, repo: string) => {
  const path = join(root, repo.replace("/", "-"));
  mkdirSync(path, { recursive: true });
  git(["init", "-q", "-b", "main", path]);
  git(["-C", path, "commit", "-q", "--allow-empty", "-m", "init"]);
  git(["-C", path, "remote", "add", "origin", `git@github.com:${repo}.git`]);
  git(["-C", path, "update-ref", "refs/remotes/origin/main", "HEAD"]);
  git([
    "-C",
    path,
    "symbolic-ref",
    "refs/remotes/origin/HEAD",
    "refs/remotes/origin/main",
  ]);
  return path;
};
