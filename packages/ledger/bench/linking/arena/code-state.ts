import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, encoding: "utf8" });

export const codeState = (cwd: string, ignored: string) => {
  const scope = ["--", ".", `:(exclude)${ignored}`];
  const status = git(cwd, "status", "--porcelain", ...scope);
  const head = git(cwd, "rev-parse", "HEAD").trim();
  if (!status) {
    return { head, dirty: false };
  }
  const untracked = git(
    cwd,
    "ls-files",
    "--others",
    "--exclude-standard",
    "-z",
    ...scope
  )
    .split("\0")
    .filter(Boolean);
  const worktree = createHash("sha256")
    .update(git(cwd, "diff", "HEAD", "--binary", ...scope))
    .update(untracked.length ? git(cwd, "hash-object", "--", ...untracked) : "")
    .update(untracked.join("\0"))
    .digest("hex");
  return { head, dirty: true, worktreeSha256: worktree };
};
