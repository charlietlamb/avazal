import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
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
  test("GitHub Actions only runs deployment and release workflows", () => {
    const directory = `${root}/.github/workflows`;
    const workflows = {
      "deploy-server.yml": "deploy",
      "desktop-release.yml": "release",
    };
    expect(
      readdirSync(directory)
        .filter((name) => /\.ya?ml$/i.test(name))
        .sort()
    ).toEqual(Object.keys(workflows).sort());
    for (const [name, job] of Object.entries(workflows)) {
      const workflow = Bun.YAML.parse(
        readFileSync(`${directory}/${name}`, "utf8")
      ) as { jobs: Record<string, { steps: { run?: string }[] }> };
      expect(Object.keys(workflow.jobs)).toEqual([job]);
      for (const { run } of workflow.jobs[job]?.steps ?? []) {
        expect(run ?? "").not.toMatch(
          /\bbun(?:\s+run)?\s+(?:check|lint|knip|typecheck|test|audit)\b|\bbunx\s+ultracite\b/
        );
      }
    }
  });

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
});
