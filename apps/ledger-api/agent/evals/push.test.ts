import { expect, test } from "bun:test";
import { UNAVAILABLE_REPLY } from "@avazal/ledger/agent/agent-host";
import { turnMessage } from "@avazal/ledger/agent/agent-message";
import { PUSH_ITEMS } from "@avazal/ledger/inbox/push/push-message";
import { ANSWERED_PRIVATELY } from "../../src/agent/slack-agent-live";
import { PUSH_CASES } from "./push-cases";
import { planned, runPush, scorePush } from "./push-run";
import { voiceNoise } from "./voice";

const plans = PUSH_CASES.map((pushCase) => ({
  pushCase,
  planned: planned(pushCase),
}));

const echo = (_: string, turn: string) =>
  Promise.resolve(
    [...turn.matchAll(/"(LINK\d+)"/g)].map(([, key]) => `<${key}|x>`).join(" ")
  );

test("muted asks are never pushed", async () => {
  for (const pushCase of PUSH_CASES) {
    const { noise } = scorePush(
      pushCase,
      await runPush("after", pushCase, echo)
    );
    expect(noise.mutedPushes).toBe(0);
  }
});

test("Slack asks are never pushed because Slack already notified them", () => {
  const pushed = plans.flatMap(({ planned: messages }) =>
    messages.flatMap(({ items }) => items.map(({ place }) => place.source))
  );
  expect(pushed.length).toBeGreaterThan(0);
  expect(pushed).not.toContain("slack");
});

test("the agent sees facts and link keys, never raw urls or fixed copy", () => {
  for (const { planned: messages } of plans) {
    for (const { message } of messages) {
      const turn = turnMessage(message.instruction, message.event);
      expect(turn).not.toContain("https://");
      expect(turn).toContain('"LINK1"');
    }
  }
});

test("each scenario pushes the expected items", () => {
  for (const { planned: messages, pushCase } of plans) {
    expect({
      id: pushCase.id,
      sent: messages[0]?.items.length ?? 0,
    }).toEqual({ id: pushCase.id, sent: pushCase.sent });
  }
});

test("a push gives the agent at most eight items and a link to the rest", () => {
  const twelve = plans.find(({ pushCase }) => pushCase.id === "twelve-at-once");
  const event = twelve?.planned[0]?.message.event;
  expect(event?.items).toHaveLength(PUSH_ITEMS);
  expect(event?.more).toBe(4);
});

test("the only fixed bot copy has no voice noise", () => {
  for (const text of [UNAVAILABLE_REPLY, ANSWERED_PRIVATELY]) {
    expect({ text, ...voiceNoise(text) }).toEqual({
      text,
      botOpeners: 0,
      botClosers: 0,
      capabilityLists: 0,
      hedges: 0,
      aiTells: 0,
      exclamations: 0,
      emoji: 0,
      emDashes: 0,
    });
  }
});
