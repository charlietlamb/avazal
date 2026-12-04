import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { priorWeights } from "../../src/links/scorer";
import { decision, inputsOf, judgeLayer, link } from "./inputs";

const titles = [
  "Fix invoice export timeout",
  "Fix invoice export retries",
  "Fix invoice email copy",
];

const orgDrafts = (org: string, owner: string, offset: number) => [
  ...titles.map((title, i) => ({
    organizationId: org,
    type: "github.pull_request.opened",
    subject: `github:${owner}/api/pull/${i + 1}`,
    title,
    minute: offset + i,
  })),
  ...titles.map((_, i) => ({
    organizationId: org,
    type: "slack.message.posted",
    subject: `slack:T${owner}/C1/${200 + i}.000`,
    text: "invoice export timeout and retries keep failing",
    data: { ts: `${200 + i}.000` },
    minute: offset + 10 + i * 2,
  })),
];

const interleaved = inputsOf(
  [...orgDrafts("org_a", "alpha", 0), ...orgDrafts("org_b", "beta", 1)].sort(
    (a, b) => a.minute - b.minute
  )
);

const ownersIn = (state: unknown) =>
  new Set(
    [...JSON.stringify(state).matchAll(/"subject":"([a-z]+)\//gu)].map(
      ([, owner]) => owner
    )
  );

describe("cascade", () => {
  test("judge batches never mix organizations", async () => {
    const seen: Set<string>[] = [];
    const judge = judgeLayer("recording", (state, questions) => {
      seen.push(ownersIn(state));
      return Effect.succeed(
        decision(Object.fromEntries(questions.map((q) => [q.name, 0.6])))
      );
    });
    const result = await link(interleaved, { groupsPerCall: 4 }, judge);
    expect(seen.length).toBeGreaterThan(1);
    for (const owners of seen) {
      expect(owners.size).toBe(1);
    }
    expect(new Set(result.calls.map((call) => call.orgId))).toEqual(
      new Set(["org_a", "org_b"])
    );
    const ownerOf = (row: (typeof result.assertions)[number]) => {
      if (
        row.to.startsWith("github:alpha") ||
        row.from.startsWith("slack:Talpha")
      ) {
        return "org_a";
      }
      if (
        row.to.startsWith("github:beta") ||
        row.from.startsWith("slack:Tbeta")
      ) {
        return "org_b";
      }
      return row.organizationId;
    };
    for (const row of result.assertions) {
      expect(row.organizationId).toBe(ownerOf(row));
    }
  });

  test("a partial judge answer never chooses an unanswered candidate", async () => {
    const lastOnly = judgeLayer("partial", (_, questions) =>
      Effect.succeed(decision({ [questions.at(-1)?.name ?? ""]: 0.05 }))
    );
    const partial = await link(
      interleaved,
      { weights: { ...priorWeights, bias: -1.5 } },
      lastOnly
    );
    const incomplete = partial.decisions.filter(
      (d) => d.stage === "judge-failed"
    );
    expect(incomplete.some((d) => d.feature >= 0.5)).toBe(true);
    expect(incomplete.every((d) => d.judge === undefined)).toBe(true);
    expect(partial.decisions.filter((d) => d.chosen)).toEqual([]);
    expect(partial.refuted.size).toBe(0);
    const invalid = judgeLayer("invalid", (_, questions) =>
      Effect.succeed(
        decision(Object.fromEntries(questions.map((q) => [q.name, 1.7])))
      )
    );
    const rejected = await link(interleaved, {}, invalid);
    expect(
      rejected.decisions.filter((d) => d.chosen && d.stage !== "accept")
    ).toEqual([]);
  });
});
