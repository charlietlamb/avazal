import { expect, test } from "bun:test";
import { UNAVAILABLE_REPLY } from "@avazal/ledger/agent/agent-host";
import { turnMessage } from "@avazal/ledger/agent/agent-message";
import { PUSH_ITEMS } from "@avazal/ledger/inbox/push/push-message";
import { pushModeOf } from "@avazal/ledger/inbox/push/push-plan";
import { ANSWERED_PRIVATELY } from "../../src/agent/slack-agent-live";
import { PUSH_CASES } from "./push-cases";
import { permalinkOf, planned, runPush, scorePush } from "./push-run";
import { voiceNoise } from "./voice";

const plans = PUSH_CASES.map((pushCase) => ({
  pushCase,
  planned: planned(pushCase),
}));

const echo = (_: string, turn: string) =>
  Promise.resolve(
    [...turn.matchAll(/"(LINK\d+)"/g)].map(([, key]) => `<${key}|x>`).join(" ")
  );

test("no realtime push carries a digest-worthy item and muted asks are never pushed", async () => {
  for (const pushCase of PUSH_CASES) {
    const { noise } = scorePush(
      pushCase,
      await runPush("after", pushCase, echo)
    );
    expect(noise.realtimeForDigestItems).toBe(0);
    expect(noise.mutedPushes).toBe(0);
  }
});

test("every Slack-sourced push hands the agent its workspace permalink, never app_redirect", () => {
  const slackItems = plans.flatMap(({ planned: messages }) =>
    messages.flatMap(({ items, message }) =>
      items
        .slice(0, PUSH_ITEMS)
        .filter(({ place }) => place.source === "slack")
        .map(({ openUrl }) => ({ openUrl, links: message.links }))
    )
  );
  expect(slackItems.length).toBeGreaterThan(0);
  for (const { openUrl, links } of slackItems) {
    expect(links.map(({ url }) => url)).toContain(permalinkOf(openUrl ?? ""));
    expect(links.some(({ url }) => url.includes("app_redirect"))).toBe(false);
  }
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

test("each scenario sends the expected realtime and digest messages", () => {
  for (const { planned: messages, pushCase } of plans) {
    const realtime = messages.find(({ kind }) => kind === "realtime");
    const digest = messages.find(({ kind }) => kind === "digest");
    expect({
      id: pushCase.id,
      realtime: realtime?.items.length ?? 0,
      digest: Math.min(digest?.items.length ?? 0, PUSH_ITEMS),
    }).toEqual({ id: pushCase.id, ...pushCase.expect });
    expect(
      realtime?.items.every((item) => pushModeOf(item) === "realtime") ?? true
    ).toBe(true);
  }
});

test("a digest gives the agent at most eight items and a link to the rest", () => {
  const twelve = plans.find(
    ({ pushCase }) => pushCase.id === "digest-of-twelve-at-nine"
  );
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
