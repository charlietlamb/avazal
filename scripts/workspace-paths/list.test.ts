import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));

const paths = (target: string) =>
  Bun.spawnSync(["bun", "scripts/workspace-paths/list.mjs", target], {
    cwd: root,
  })
    .stdout.toString()
    .trim()
    .split("\n");

describe("workspace paths", () => {
  test("the deploy workflow triggers on exactly the server runtime paths", () => {
    const workflow = readFileSync(
      `${root}/.github/workflows/deploy-server.yml`,
      "utf8"
    );
    const listed = [...workflow.matchAll(/^ {6}- "(.+)"$/gm)].map(
      ([, glob]) => glob
    );
    expect(listed).toEqual(paths("server"));
  });

  test("server paths follow its runtime dependencies only", () => {
    const server = paths("server");
    expect(server).toContain("packages/db/**");
    expect(server).toContain("packages/agents/**");
    expect(server).not.toContain("packages/ui/**");
    expect(server).not.toContain("packages/testing/**");
    expect(server).not.toContain("apps/web/**");
  });

  test("web paths follow the packages its shipped code imports", () => {
    const web = paths("web");
    expect(web).toContain("apps/web/**");
    expect(web).toContain("packages/ui/**");
    expect(web).toContain("packages/schema/**");
    expect(web).not.toContain("apps/server/**");
    expect(web).not.toContain("packages/agents/**");
    expect(web).not.toContain("packages/db/**");
    expect(web).not.toContain("packages/mail/**");
  });
});
