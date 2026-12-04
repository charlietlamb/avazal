import { describe, expect, test } from "bun:test";
import { inputsOf, link } from "./inputs";

const pr = (repo: string, n: number, title: string, opened: number) => [
  {
    organizationId: "org_a",
    type: "github.pull_request.opened",
    subject: `github:alpha/${repo}/pull/${n}`,
    title,
    minute: opened,
  },
  {
    organizationId: "org_a",
    type: "github.pull_request.merged",
    subject: `github:alpha/${repo}/pull/${n}`,
    title,
    minute: opened + 5,
  },
];

const shipped = [
  "Retry invoice export when the warehouse times out",
  "Add dark mode toggle to account settings",
  "Rewrite onboarding checklist reminder emails",
  "Throttle webhook retries for slow partner endpoints",
];

const abandoned = (repo: string, n: number, title: string, opened: number) => [
  {
    organizationId: "org_a",
    type: "github.pull_request.opened",
    subject: `github:alpha/${repo}/pull/${n}`,
    title,
    minute: opened,
  },
  {
    organizationId: "org_a",
    type: "github.pull_request.closed",
    subject: `github:alpha/${repo}/pull/${n}`,
    title,
    data: { state: "closed", merged: false },
    minute: opened + 5,
  },
];

const inputs = inputsOf(
  [
    ...pr("api", 1, shipped[0] as string, 0),
    ...pr("api", 2, shipped[1] as string, 1),
    ...pr("api", 3, shipped[2] as string, 30),
    ...pr("web", 4, shipped[0] as string, 2),
    ...abandoned("api", 5, shipped[3] as string, 3),
    {
      organizationId: "org_a",
      type: "github.deployment.succeeded",
      subject: "github:alpha/api/deployments/7",
      title: "Production deploy: api",
      text: shipped.join("\n"),
      minute: 20,
    },
  ].sort((a, b) => a.minute - b.minute)
);

const touched = (result: Awaited<ReturnType<typeof link>>) =>
  result.decisions
    .filter((d) => d.chosen && d.sourceKind === "deploy")
    .map((d) => d.target)
    .sort();

describe("deploy manifests", () => {
  test("a deploy touches the PRs its manifest lists that merged before it in its repo", async () => {
    const result = await link(inputs);
    expect(touched(result)).toEqual([
      "github:alpha/api/pull/1",
      "github:alpha/api/pull/2",
    ]);
    expect(
      result.decisions
        .filter((d) => d.sourceKind === "deploy")
        .every((d) => d.rel === "touches")
    ).toBe(true);
  });

  test("a PR closed without merging is never a manifest candidate", async () => {
    const result = await link(inputs);
    expect(
      result.decisions.some(
        (d) =>
          d.sourceKind === "deploy" && d.target === "github:alpha/api/pull/5"
      )
    ).toBe(false);
  });

  test("ablating manifests removes deploy candidates", async () => {
    const result = await link(inputs, { ablate: { manifest: true } });
    expect(touched(result)).toEqual([]);
  });
});
