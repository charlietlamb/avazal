import { describe, expect, test } from "bun:test";
import { Duration, Effect, Layer } from "effect";
import { budgetedJudge } from "../../src/links/budget";
import { fakeAnswers } from "../../src/links/fake-judge";
import { LinkJudge } from "../../src/links/judge";
import { type LinkAssertion, linkKey } from "../../src/links/link";
import {
  currentView,
  type LogRow,
  live,
  revise,
  viewKey,
} from "../../src/links/revise";
import { decision, inputsOf, judgeLayer, link } from "./inputs";

const org = "org_a";

const assertion = (fields: Partial<LinkAssertion> = {}): LinkAssertion => ({
  organizationId: org,
  op: "assert",
  from: "slack:T1/C1/100.000",
  to: "github:alpha/api/pull/7",
  rel: "discusses",
  tier: "inferred",
  confidence: 0.8,
  method: "judge",
  linkerVersion: "linker@1/scorer@aaaa/judge:jev-1.13.0",
  evidence: [],
  ...fields,
});

const logRow = (seq: number, fields: Partial<LinkAssertion> = {}): LogRow => {
  const value = assertion(fields);
  return { seq, key: linkKey(value), assertion: value };
};

const thread = inputsOf([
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
    text: "Invoice export timeout for large accounts is back, see pull 7",
    data: { ts: "100.000" },
    minute: 0,
  },
  {
    organizationId: org,
    type: "slack.message.replied",
    subject: "slack:T1/C1/100.001",
    text: "on it",
    data: { ts: "100.001", threadTs: "100.000" },
    minute: 5,
  },
]);

describe("revisions", () => {
  test("a human decision is sticky whatever order the log arrives in", () => {
    const rows = [
      logRow(5),
      logRow(3, {
        tier: "rejected",
        confidence: 0,
        method: "human",
        decidedBy: "per_charlie",
      }),
      logRow(7, { confidence: 0.9 }),
    ];
    for (const order of [rows, [...rows].reverse()]) {
      const view = currentView(order);
      expect(view.get(viewKey(org, rows[0]?.key ?? ""))?.assertion.tier).toBe(
        "rejected"
      );
      expect(live(view)).toEqual([]);
      expect(
        currentView(order, 4).get(viewKey(org, rows[0]?.key ?? ""))?.seq
      ).toBe(3);
    }
  });

  test("revise records changed evidence and versions, and never retracts on silence", () => {
    const previous = currentView([logRow(1)]);
    const key = viewKey(org, logRow(1).key);
    expect(revise(previous, [assertion()], new Set(), "v2")).toEqual([]);
    expect(
      revise(
        previous,
        [assertion({ evidence: [{ quote: "new evidence" }] })],
        new Set(),
        "v2"
      )
    ).toHaveLength(1);
    expect(
      revise(
        previous,
        [assertion({ linkerVersion: "linker@2" })],
        new Set(),
        "v2"
      )
    ).toHaveLength(1);
    expect(revise(previous, [], new Set(), "v2")).toEqual([]);
    expect(revise(previous, [], new Set([key]), "v2")).toEqual([
      { ...assertion(), op: "retract", linkerVersion: "v2", evidence: [] },
    ]);
    const human = currentView([
      logRow(2, { tier: "confirmed", confidence: 1, method: "human" }),
    ]);
    expect(revise(human, [], new Set([key]), "v2")).toEqual([]);
  });

  test("work-item membership follows human decisions, never raw proposals", async () => {
    const root = "slack:T1/C1/100.000";
    const member = (
      result: Awaited<ReturnType<typeof link>>,
      subject: string
    ) =>
      result.rows.some(
        (row) =>
          row.assertion.rel === "part_of" && row.assertion.from === subject
      );
    const proposed = await link(thread);
    expect(
      proposed.rows.some(
        (row) =>
          row.assertion.tier === "inferred" && row.assertion.from === root
      )
    ).toBe(true);
    expect(member(proposed, root)).toBe(false);
    const confirmed = logRow(1, {
      tier: "confirmed",
      confidence: 1,
      method: "human",
      decidedBy: "per_charlie",
    });
    const rejected = logRow(2, {
      tier: "rejected",
      confidence: 0,
      method: "human",
      decidedBy: "per_charlie",
    });
    const accepted = await link(thread, { prior: currentView([confirmed]) });
    expect(member(accepted, root)).toBe(true);
    expect(member(accepted, "slack:T1/C1/100.001")).toBe(true);
    const after = await link(thread, {
      prior: currentView([confirmed, rejected]),
    });
    expect(member(after, root)).toBe(false);
    const reply = accepted.rows.find((row) => row.assertion.rel === "reply_to");
    expect(reply).toBeDefined();
    const detached = await link(thread, {
      prior: currentView([
        confirmed,
        {
          seq: 3,
          key: reply?.key ?? "",
          assertion: {
            ...(reply?.assertion ?? assertion()),
            tier: "rejected",
            confidence: 0,
            method: "human",
            decidedBy: "per_charlie",
          },
        },
      ]),
    });
    expect(member(detached, "slack:T1/C1/100.001")).toBe(false);
  });

  test("the budget reserves before each call, so concurrency cannot overspend", async () => {
    const slow = judgeLayer("slow", (state, questions) =>
      Effect.sleep(Duration.millis(5)).pipe(
        Effect.as(
          decision(
            fakeAnswers(
              state,
              questions.map((q) => q.name)
            ),
            0.03
          )
        )
      )
    );
    const budget = budgetedJudge({
      maxCalls: 100,
      maxUsd: 0.1,
      estimateUsd: () => 0.03,
    });
    const spent = await Effect.runPromise(
      Effect.gen(function* () {
        const judge = yield* LinkJudge;
        const results = yield* Effect.forEach(
          Array.from({ length: 10 }, () => 0),
          () => judge.decide({}, []).pipe(Effect.either),
          { concurrency: 10 }
        );
        return results.filter((r) => r._tag === "Right").length * 0.03;
      }).pipe(Effect.provide(budget.pipe(Layer.provide(slow))))
    );
    expect(spent).toBeLessThanOrEqual(0.1);
    expect(spent).toBeCloseTo(0.09);
  });
});
