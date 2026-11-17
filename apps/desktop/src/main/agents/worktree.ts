import { mkdir, realpath } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { exec } from "./detect";

const RUN_ID = /^arun_[a-zA-Z0-9_-]+$/;

export const createWorktree = async (
  folder: string,
  runId: string,
  signal: AbortSignal
) => {
  if (!RUN_ID.test(runId)) {
    throw new Error("Invalid run id.");
  }
  const root = await realpath(folder);
  const { stdout } = await exec(
    "git",
    ["-C", root, "rev-parse", "--show-toplevel"],
    { signal }
  );
  if ((await realpath(stdout.trim())) !== root) {
    throw new Error("The shared folder is no longer a git checkout.");
  }
  const parent = join(root, ".avazal", "worktrees");
  await mkdir(parent, { recursive: true });
  const actual = await realpath(parent);
  const within = relative(root, actual);
  if (within.startsWith("..") || isAbsolute(within)) {
    throw new Error("Worktrees must stay inside the shared folder.");
  }
  const cwd = join(actual, runId);
  await exec(
    "git",
    ["-C", root, "worktree", "add", "-b", `avazal/${runId}`, cwd, "HEAD"],
    { signal }
  );
  return cwd;
};
