import { expect, test } from "bun:test";
import { UNAVAILABLE_REPLY } from "@avazal/ledger/agent/agent-host";
import {
  commandReply,
  type PushCommand,
} from "@avazal/ledger/inbox/push/push-commands";
import { pushModeOf } from "@avazal/ledger/inbox/push/push-plan";
import { DIGEST_LINES } from "@avazal/ledger/inbox/push/push-text";
import {
  ANSWERED_PRIVATELY,
  STRANGER_REPLY,
} from "../../src/agent/slack-agent-live";
import { PUSH_CASES } from "./push-cases";
import { runPush, scorePush } from "./push-run";
import { voiceNoise } from "./voice";

const COMMANDS: readonly PushCommand[] = [
  { _tag: "mute" },
  { _tag: "unmute" },
  { _tag: "resume" },
  { _tag: "quiet", hours: 4 },
];

const afterRuns = PUSH_CASES.map((pushCase) => ({
  pushCase,
  sent: runPush("after", pushCase),
}));

test("no realtime push carries a digest-worthy item", () => {
  for (const { sent, pushCase } of afterRuns) {
    const noise = scorePush(pushCase, sent).noise;
    expect(noise.realtimeForDigestItems).toBe(0);
  }
});

test("muted asks are never pushed", () => {
  for (const { sent, pushCase } of afterRuns) {
    expect(scorePush(pushCase, sent).noise.mutedPushes).toBe(0);
  }
});

test("every Slack-sourced push links its app_redirect permalink", () => {
  const slackItems = afterRuns.flatMap(({ sent }) =>
    sent.flatMap(({ items, text }) =>
      items
        .filter(({ place }) => place.source === "slack")
        .map(({ openUrl }) => ({ openUrl, text }))
    )
  );
  expect(slackItems.length).toBeGreaterThan(0);
  for (const { openUrl, text } of slackItems) {
    expect(openUrl).toStartWith("https://slack.com/app_redirect?team=");
    expect(text).toContain(openUrl ?? "");
  }
});

test("each scenario sends the expected realtime and digest messages", () => {
  for (const { sent, pushCase } of afterRuns) {
    const realtime = sent.find(({ kind }) => kind === "realtime");
    const digest = sent.find(({ kind }) => kind === "digest");
    expect({
      id: pushCase.id,
      realtime: realtime?.items.length ?? 0,
      digest: digest?.items.length ?? 0,
    }).toEqual({ id: pushCase.id, ...pushCase.expect });
    expect(
      realtime?.items.every((item) => pushModeOf(item) === "realtime") ?? true
    ).toBe(true);
  }
});

test("fixed bot copy has no voice noise", () => {
  const copy = [
    STRANGER_REPLY,
    UNAVAILABLE_REPLY,
    ANSWERED_PRIVATELY,
    ...afterRuns.flatMap(({ sent }) => sent.map(({ text }) => text)),
    ...[true, false].flatMap((found) =>
      COMMANDS.map((command) => commandReply(command, found))
    ),
  ];
  for (const text of copy) {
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

test("a digest shows at most eight lines and a link to the rest", () => {
  const twelve = afterRuns.find(
    ({ pushCase }) => pushCase.id === "digest-of-twelve-at-nine"
  );
  const text = twelve?.sent[0]?.text.split("\n") ?? [];
  expect(text).toHaveLength(DIGEST_LINES + 2);
  expect(text.at(-1)).toContain("4 more in Avazal");
});
