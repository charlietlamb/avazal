import { describe, expect, test } from "bun:test";
import type { SlackMessage } from "../../schemas/messages/message";
import { messageAuthor } from "./author";

const metadata = {
  event_type: "avazal_identity",
  event_payload: { identity_id: "agid_claude" },
};

const persona = (name: string, extra: Partial<SlackMessage> = {}) =>
  ({
    type: "message",
    ts: "1700000000.000100",
    text: "on it",
    user: "U0AVAZALBOT",
    bot_id: "B0AVAZAL",
    app_id: "A0AVAZAL",
    username: name,
    bot_profile: { id: "B0AVAZAL", app_id: "A0AVAZAL", name: "Avazal" },
    ...extra,
  }) as unknown as SlackMessage;

describe("messageAuthor identity metadata", () => {
  test("a persona post is authored by its identity whatever it is called", () => {
    const before = messageAuthor(persona("Claude", { metadata }));
    const renamed = messageAuthor(persona("Claude Opus", { metadata }));
    expect(before).toMatchObject({ _tag: "App", identityId: "agid_claude" });
    expect(renamed).toMatchObject({ _tag: "App", identityId: "agid_claude" });
  });

  test("a customised bot post keeps the bot id Slack lists it under", () => {
    expect(
      messageAuthor(
        persona("waguri", { subtype: "bot_message", user: undefined })
      )
    ).toMatchObject({ _tag: "App", botId: "B0AVAZAL", memberId: null });
  });

  test("two apps with the same name are told apart by metadata", () => {
    expect(messageAuthor(persona("Claude"))).not.toHaveProperty("identityId");
  });

  test("a post as the owner keeps the member and names the identity", () => {
    expect(
      messageAuthor({
        type: "message",
        ts: "1700000000.000100",
        text: "drafted for you",
        user: "U0ALICE",
        metadata,
      } as unknown as SlackMessage)
    ).toMatchObject({
      _tag: "Member",
      memberId: "U0ALICE",
      identityId: "agid_claude",
    });
  });

  test("foreign or malformed metadata is ignored", () => {
    for (const other of [
      { event_type: "deploy", event_payload: { identity_id: "agid_claude" } },
      { event_type: "avazal_identity", event_payload: { identity_id: "x" } },
    ]) {
      expect(
        messageAuthor(persona("Claude", { metadata: other }))
      ).not.toHaveProperty("identityId");
    }
  });
});
