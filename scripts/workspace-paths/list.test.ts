import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const workflowFile = /\.ya?ml$/i;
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
    const checkout = "actions/checkout";
    const setup = "oven-sh/setup-bun";
    const aws = "aws-actions/configure-aws-credentials";
    const workflows = {
      "deploy-server.yml": {
        job: "deploy",
        steps: [checkout, setup, aws, "bash infra/deploy-server.sh"],
      },
      "desktop-release.yml": {
        job: "release",
        steps: [
          checkout,
          setup,
          "bun install --frozen-lockfile",
          aws,
          "bash apps/desktop/scripts/release.sh $VERSION",
        ],
      },
    };
    expect(
      readdirSync(directory)
        .filter((name) => workflowFile.test(name))
        .sort()
    ).toEqual(Object.keys(workflows).sort());
    for (const [name, { job, steps }] of Object.entries(workflows)) {
      const workflow = Bun.YAML.parse(
        readFileSync(`${directory}/${name}`, "utf8")
      ) as {
        jobs: Record<string, { steps: { run?: string; uses?: string }[] }>;
      };
      expect(Object.keys(workflow.jobs)).toEqual([job]);
      expect(
        workflow.jobs[job]?.steps.map(({ run, uses }) =>
          uses ? uses.split("@")[0] : run?.trim()
        )
      ).toEqual(steps);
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
