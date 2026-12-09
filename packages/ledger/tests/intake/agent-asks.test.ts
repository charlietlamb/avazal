import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import { agentAskOf } from "../../src/sources/slack/door/agent-asks";
import type { SlackEvent } from "../../src/sources/slack/events/slack-events";

const mention = {
  type: "app_mention",
  channel: "C1",
  user: "U1",
  ts: "1.000001",
  text: "<@UBOT> what changed?",
} as SlackEvent;

const dm = (fields: Record<string, unknown>) =>
  ({
    type: "message",
    channel: "D1",
    channel_type: "im",
    user: "U1",
    ts: "1.000002",
    text: "hi",
    ...fields,
  }) as SlackEvent;

describe("agentAskOf", () => {
  test("hands a person's mention and DM to the agent", () => {
    expect(agentAskOf(mention)).toEqual(
      Option.some({
        channel: "C1",
        direct: false,
        text: "<@UBOT> what changed?",
        ts: "1.000001",
        user: "U1",
      })
    );
    expect(Option.map(agentAskOf(dm({})), (ask) => ask.direct)).toEqual(
      Option.some(true)
    );
  });

  test("ignores bots, edits, deletions and anonymous events", () => {
    for (const event of [
      { ...mention, bot_id: "B1" } as SlackEvent,
      { ...mention, user: undefined } as SlackEvent,
      { ...mention, subtype: "bot_message" } as SlackEvent,
      dm({ bot_id: "B1" }),
      dm({ subtype: "message_changed" }),
      dm({ subtype: "message_deleted" }),
      dm({ channel_type: "channel" }),
    ]) {
      expect(agentAskOf(event)).toEqual(Option.none());
    }
  });
});
