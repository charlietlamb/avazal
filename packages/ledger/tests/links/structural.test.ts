import { describe, expect, test } from "bun:test";
import { Effect, Schema } from "effect";
import { fakeAnswers } from "../../src/links/fake-judge";
import { LinkAssertion } from "../../src/links/link";
import { decision, inputsOf, judgeLayer, link } from "./inputs";

const sha = "a".repeat(40);
const org = "org_a";

const branchClash = inputsOf([
  {
    organizationId: org,
    type: "github.pull_request.opened",
    subject: "github:alpha/api/pull/10",
    data: { headRef: "fix-x" },
    minute: 0,
  },
  {
    organizationId: org,
    type: "github.pull_request.opened",
    subject: "github:alpha/web/pull/20",
    data: { headRef: "fix-x" },
    minute: 1,
  },
  {
    organizationId: org,
    type: "agent.session.completed",
    subject: "agent:codex-1",
    data: { branch: "fix-x", prUrl: "https://github.com/alpha/web/pull/20" },
    minute: 5,
  },
  {
    organizationId: org,
    type: "github.commit.pushed",
    subject: `github:alpha/api/commit/${sha}`,
    data: { sha, branch: "fix-x" },
    minute: 6,
  },
]);

const itemOf = (
  items: readonly { subjects: readonly string[]; id: string }[],
  subject: string
) => items.find((item) => item.subjects.includes(subject))?.id;

describe("structural joins", () => {
  test("an explicit session PR URL wins and branch names are scoped by repo", async () => {
    const result = await link(branchClash, { ablate: { inference: true } });
    const fromSession = result.assertions.filter(
      (row) => row.from === branchClash[2]?.id && row.rel !== "part_of"
    );
    expect(fromSession.map((row) => [row.to, row.method])).toEqual([
      ["github:alpha/web/pull/20", "session-payload"],
    ]);
    const fromCommit = result.assertions.filter(
      (row) => row.from === branchClash[3]?.id && row.rel !== "part_of"
    );
    expect(fromCommit.map((row) => row.to)).toEqual([
      "github:alpha/api/pull/10",
    ]);
    expect(itemOf(result.workItems, "github:alpha/api/pull/10")).not.toBe(
      itemOf(result.workItems, "github:alpha/web/pull/20")
    );
    expect(itemOf(result.workItems, "agent:codex-1")).toBe(
      itemOf(result.workItems, "github:alpha/web/pull/20")
    );
  });

  test("a deploy that ships two PRs never merges their work items", async () => {
    const inputs = inputsOf([
      {
        organizationId: org,
        type: "github.pull_request.opened",
        subject: "github:alpha/api/pull/1",
        minute: 0,
      },
      {
        organizationId: org,
        type: "github.pull_request.opened",
        subject: "github:alpha/api/pull/2",
        minute: 1,
      },
      {
        organizationId: org,
        type: "github.deployment.succeeded",
        subject: "github:alpha/api/deployments/9",
        refs: [
          { to: "github:alpha/api/pull/1", rel: "ships" },
          { to: "github:alpha/api/pull/2", rel: "contains" },
        ],
        minute: 9,
      },
    ]);
    const result = await link(inputs, { ablate: { inference: true } });
    const first = itemOf(result.workItems, "github:alpha/api/pull/1");
    const second = itemOf(result.workItems, "github:alpha/api/pull/2");
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(first).not.toBe(second);
    expect(
      itemOf(result.workItems, "github:alpha/api/deployments/9")
    ).toBeUndefined();
  });

  test("an incremental reply re-links its thread root, rows decode with a live version, and carry their org", async () => {
    const [pr, root, reply] = inputsOf([
      {
        organizationId: org,
        type: "github.pull_request.opened",
        subject: "github:alpha/api/pull/7",
        title: "Fix invoice export timeout for large accounts",
        minute: -10,
      },
      {
        organizationId: org,
        type: "slack.message.posted",
        subject: "slack:T1/C1/100.000",
        text: "Invoice export is timing out for large accounts again",
        data: { ts: "100.000" },
        minute: 0,
      },
      {
        organizationId: org,
        type: "slack.message.replied",
        subject: "slack:T1/C1/100.001",
        text: "the export timeout fix looks close",
        data: { ts: "100.001", threadTs: "100.000" },
        minute: 5,
      },
    ]);
    if (!(pr && root && reply)) {
      throw new Error("fixture");
    }
    const judge = judgeLayer("jev-1.13.0", (state, questions) =>
      Effect.succeed(
        decision(
          fakeAnswers(
            state,
            questions.map((q) => q.name)
          )
        )
      )
    );
    const result = await link([reply], { context: [pr, root] }, judge);
    expect(result.decisions.some((d) => d.source === root.subject)).toBe(true);
    expect(result.linkerVersion.length).toBeGreaterThan(40);
    expect(result.linkerVersion).toContain("jev-1.13.0");
    for (const row of result.assertions) {
      expect(() => Schema.decodeUnknownSync(LinkAssertion)(row)).not.toThrow();
      expect(row.organizationId).toBe(org);
    }
  });
});
