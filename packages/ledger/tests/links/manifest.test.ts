import { describe, expect, test } from "bun:test";
import { consensusOf } from "../../src/links/route";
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
];

const inputs = inputsOf(
  [
    ...pr("api", 1, shipped[0] as string, 0),
    ...pr("api", 2, shipped[1] as string, 1),
    ...pr("api", 3, shipped[2] as string, 30),
    ...pr("web", 4, shipped[0] as string, 2),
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

  test("ablating manifests removes deploy candidates", async () => {
    const result = await link(inputs, { ablate: { manifest: true } });
    expect(touched(result)).toEqual([]);
  });
});

describe("consensus", () => {
  test("auto-accept needs the score and the judge to agree", () => {
    expect(consensusOf({ feature: 0.9, judge: undefined })).toBe(0.9);
    expect(consensusOf({ feature: 0.9, judge: 0.9 })).toBeCloseTo(0.9);
    expect(consensusOf({ feature: 0.2, judge: 0.95 })).toBeLessThan(0.7);
  });
});
