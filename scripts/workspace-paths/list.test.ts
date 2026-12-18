import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const workflowPath = `${root}/.github/workflows/deploy-server.yml`;

const paths = (target: string) =>
  Bun.spawnSync(["bun", "scripts/workspace-paths/list.mjs", target], {
    cwd: root,
  })
    .stdout.toString()
    .trim()
    .split("\n");

describe("workspace paths", () => {
  test.skipIf(!(existsSync(`${root}/.git`) || existsSync(workflowPath)))(
    "the deploy workflow triggers on exactly the server runtime paths",
    () => {
      const workflow = readFileSync(workflowPath, "utf8");
      const listed = [...workflow.matchAll(/^ {6}- "(.+)"$/gm)].map(
        ([, glob]) => glob
      );
      expect(listed).toEqual(paths("server"));
    }
  );

  test("server paths follow its runtime dependencies only", () => {
    const server = paths("server");
    expect(server).toContain("packages/db/**");
    expect(server).toContain("packages/agents/**");
    expect(server).not.toContain("packages/testing/**");
    expect(server).not.toContain("apps/web/**");
  });
});
