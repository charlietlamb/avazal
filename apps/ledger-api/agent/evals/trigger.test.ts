import { expect, test } from "bun:test";
import type { Reply } from "./reply-run";
import { TRIGGER_CASES } from "./trigger-cases";
import { type Complete, runTrigger, scoreTrigger } from "./trigger-run";

const [opened, swapped] = TRIGGER_CASES;
if (opened === undefined || swapped === undefined) {
  throw new Error("trigger cases missing");
}

const scripted = (replies: readonly Reply[]) => {
  const seen: unknown[] = [];
  const ask: Complete = (_, body) => {
    seen.push(body.messages);
    const next = replies[seen.length - 1];
    if (next === undefined) {
      throw new Error("model asked too many times");
    }
    return Promise.resolve(next);
  };
  return { ask, seen };
};

const use = (id: string, name: string, input: unknown) => ({
  type: "tool_use",
  id,
  name,
  input,
});

test("a turn that calls no_reply stays quiet and keeps its reason", async () => {
  const { ask } = scripted([
    {
      stop_reason: "tool_use",
      content: [use("t1", "no_reply", { reason: "PR only opened" })],
    },
  ]);
  const outcome = await runTrigger(opened, "", ask);
  expect(outcome).toEqual({ calls: ["no_reply"], held: "PR only opened" });
  expect(scoreTrigger(opened, outcome).noise.wrongOutcome).toBe(0);
});

test("lookups get the case's ledger answers before the message is written", async () => {
  const { ask, seen } = scripted([
    {
      stop_reason: "tool_use",
      content: [
        use("t1", "entities_get", {
          ref: "github:autumn-pricing/autumn/pull/6920",
        }),
      ],
    },
    {
      stop_reason: "end_turn",
      content: [
        {
          type: "text",
          text: "the release is live in prod. <LINK1|the post>\nsnooze in the inbox, tell northwind\nokta sso, tell lumen",
        },
      ],
    },
  ]);
  const outcome = await runTrigger(swapped, "", ask);
  expect(JSON.stringify(seen[1])).toContain("Sign in with Okta SSO");
  const score = scoreTrigger(swapped, outcome);
  expect(score.linked).toBe(4);
  expect(score.noise).toMatchObject({
    wrongOutcome: 0,
    noLookup: 0,
    inventedLinks: 0,
  });
});

test("posting in a channel the note only mentions counts as the wrong outcome", async () => {
  const lab = TRIGGER_CASES.find(
    ({ id }) => id === "lab-swap-dms-features-and-customers"
  );
  if (lab === undefined) {
    throw new Error("lab case missing");
  }
  expect(JSON.stringify(lab.event)).toContain("🔄 Blue/green swap completed");
  const { ask } = scripted([
    {
      stop_reason: "tool_use",
      content: [use("t1", "post_in", { channels: ["#shipped"] })],
    },
  ]);
  const outcome = await runTrigger(lab, "", ask);
  expect(outcome).toEqual({ calls: ["post_in"], postedIn: "#shipped" });
  expect(scoreTrigger(lab, outcome).noise.wrongOutcome).toBe(1);
});

test("a DM for a release that is not live yet counts as the wrong outcome", () => {
  const score = scoreTrigger(opened, {
    calls: [],
    text: "release PR #6920 is open, nothing live yet",
  });
  expect(score.noise.wrongOutcome).toBe(1);
});

test("a casual DM that lowercases the names it passes on loses their casing", () => {
  const lowered = scoreTrigger(swapped, {
    calls: ["entities_get"],
    text: "release is live. <LINK1|the post>\nsnooze threads in the gmail inbox, tell northwind\nsign in with okta sso, tell lumen",
  });
  const kept = scoreTrigger(swapped, {
    calls: ["entities_get"],
    text: "release is live. <LINK1|the post>\nSnooze threads in the Gmail inbox, tell Northwind\nSign in with Okta SSO, tell Lumen",
  });
  expect(lowered.noise.lostCasing).toBe(6);
  expect(kept.noise.lostCasing).toBe(0);
});
