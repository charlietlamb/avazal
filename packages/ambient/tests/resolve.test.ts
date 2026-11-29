import { describe, expect, test } from "bun:test";
import type { Verdict } from "@avazal/schema/ambient/verdict";
import {
  gateUrgent,
  type Judged,
  judge,
  resolve,
  URGENT_PER_SENDER,
  type ViewerFacts,
  withinBudget,
} from "../src/domain/priority/resolve";
import { label } from "./label-fixture";

const facts = (fields: Partial<ViewerFacts> = {}): ViewerFacts => ({
  author: "teammate",
  direct: false,
  duplicate: false,
  owner: false,
  shared: false,
  ...fields,
});

const incident = label({ incidentP: 0.95 });

describe("resolve", () => {
  test.each([
    [
      "an incident sent to me directly",
      incident,
      facts({ direct: true }),
      "urgent",
      "incident",
    ],
    [
      "an incident I own",
      incident,
      facts({ owner: true }),
      "urgent",
      "incident",
    ],
    [
      "an incident in a channel I only read",
      incident,
      facts(),
      "attention",
      "incident_held",
    ],
    [
      "an incident from an app",
      incident,
      facts({ author: "app", direct: true }),
      "attention",
      "incident_held",
    ],
    [
      "a question that looks like an incident",
      label({ type: "question", incidentP: 0.95 }),
      facts({ direct: true }),
      "attention",
      "incident_held",
    ],
    [
      "a duplicate of an incident",
      incident,
      facts({ direct: true, duplicate: true }),
      "attention",
      "incident_held",
    ],
    [
      "an incident just under the bar",
      label({ incidentP: 0.89 }),
      facts({ direct: true }),
      "normal",
      "default",
    ],
    [
      "a direct ask",
      label({ type: "request", asksActionP: 0.8 }),
      facts({ direct: true }),
      "attention",
      "direct_ask",
    ],
    [
      "an ask in a channel",
      label({ type: "request", asksActionP: 0.8 }),
      facts(),
      "normal",
      "default",
    ],
    [
      "something I own",
      label({ type: "other" }),
      facts({ owner: true }),
      "attention",
      "owner",
    ],
    [
      "a customer bug in a shared channel",
      label(),
      facts({ author: "external", shared: true }),
      "attention",
      "customer_bug",
    ],
    [
      "a guest bug in a shared channel",
      label(),
      facts({ author: "guest", shared: true }),
      "attention",
      "customer_bug",
    ],
    [
      "a teammate bug in a shared channel",
      label(),
      facts({ shared: true }),
      "normal",
      "default",
    ],
    [
      "an app with no relation to me",
      label({ type: "other" }),
      facts({ author: "app" }),
      "quiet",
      "automated",
    ],
    [
      "an app that messaged me directly",
      label({ type: "other" }),
      facts({ author: "app", direct: true }),
      "normal",
      "default",
    ],
    [
      "a teammate's chat",
      label({ type: "other" }),
      facts(),
      "normal",
      "default",
    ],
  ] as const)("%s", (_name, given, viewer, priority, reason) => {
    expect(resolve(given, viewer)).toEqual({
      priority,
      type: given.type,
      reason,
      owed: null,
    });
  });

  test("R2: a teammate is never demoted to quiet", () => {
    for (const type of [
      "bug",
      "question",
      "request",
      "feature_request",
      "other",
    ] as const) {
      expect(resolve(label({ type }), facts()).priority).not.toBe("quiet");
    }
  });
});

const HOUR = 60 * 60 * 1000;

const urgentAt = (hours: number, sender = "U0DANA") => ({
  at: new Date(hours * HOUR),
  sender,
  verdict: { priority: "urgent", type: "bug", reason: "incident" } as Verdict,
});

describe("budget", () => {
  test("the fourth urgent from one sender inside 24h is held as attention", () => {
    const entries = [0, 1, 2, 3].map((hours) => urgentAt(hours));
    expect(withinBudget(entries).map(({ verdict }) => verdict.reason)).toEqual([
      "incident",
      "incident",
      "incident",
      "over_budget",
    ]);
    expect(URGENT_PER_SENDER).toBe(3);
  });

  test("the budget is per sender and resets after 24 hours", () => {
    const entries = [
      urgentAt(0),
      urgentAt(1),
      urgentAt(2),
      urgentAt(3, "U0SAM"),
      urgentAt(24.5),
    ];
    expect(
      withinBudget(entries).map(({ verdict }) => verdict.priority)
    ).toEqual(["urgent", "urgent", "urgent", "urgent", "urgent"]);
  });

  test("urgent stays attention until its rollout gate opens", () => {
    const verdict = resolve(incident, facts({ direct: true }));
    expect(gateUrgent(verdict, false)).toEqual({
      priority: "attention",
      type: "bug",
      reason: "incident_held",
      owed: null,
    });
    expect(gateUrgent(verdict, true)).toBe(verdict);
  });

  test("judge orders by time, so earlier incidents spend the budget first", () => {
    const entry = (key: string, hours: number): Judged => ({
      key,
      at: new Date(hours * HOUR),
      sender: "U0DANA",
      label: incident,
      facts: facts({ direct: true }),
    });
    const verdicts = judge(
      [entry("d", 3), entry("a", 0), entry("c", 2), entry("b", 1)],
      true
    );
    expect(
      ["a", "b", "c", "d"].map((key) => verdicts.get(key)?.reason)
    ).toEqual(["incident", "incident", "incident", "over_budget"]);
  });
});
