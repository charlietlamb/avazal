import { expect, test } from "bun:test";
import { pushModeOf } from "@avazal/ledger/inbox/push/push-plan";
import { DIGEST_LINES } from "@avazal/ledger/inbox/push/push-text";
import { PUSH_CASES } from "./push-cases";
import { runPush, scorePush } from "./push-run";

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

test("a digest shows at most eight lines and a link to the rest", () => {
  const twelve = afterRuns.find(
    ({ pushCase }) => pushCase.id === "digest-of-twelve-at-nine"
  );
  const text = twelve?.sent[0]?.text.split("\n") ?? [];
  expect(text).toHaveLength(DIGEST_LINES + 2);
  expect(text.at(-1)).toContain("4 more in Avazal");
});
