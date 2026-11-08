import { describe, expect, test } from "bun:test";
import { ConversationId } from "@avazal/schema/chat/ids";
import {
  channelDescription,
  channelMatches,
  emptyChannelsMessage,
} from "@/settings/slack-import/channel-import-view";
import type { ChannelRow } from "@/settings/slack-import/slack-import-rows";

const row = (overrides: Partial<ChannelRow> = {}): ChannelRow => ({
  conversationId: ConversationId.make("chcv_general"),
  enabled: true,
  joined: true,
  history: "complete",
  messages: 1200,
  external: false,
  title: "#general",
  ...overrides,
});

describe("channelDescription", () => {
  test("counts imported messages with the right plural", () => {
    expect(channelDescription(row(), true)).toBe(
      `${(1200).toLocaleString()} messages imported`
    );
    expect(channelDescription(row({ messages: 1 }), true)).toBe(
      "1 message imported"
    );
    expect(
      channelDescription(row({ history: "importing", messages: 3 }), true)
    ).toBe("Importing… 3 messages");
    expect(channelDescription(row({ history: "waiting" }), true)).toBe(
      "Waiting to import"
    );
  });

  test("leads with external and not joined, and says when history is off", () => {
    expect(
      channelDescription(row({ external: true, joined: false }), false)
    ).toBe("External · Not joined · History not imported");
  });
});

describe("channelMatches", () => {
  test("matches the trimmed query in any case and the chosen filter", () => {
    expect(channelMatches(row(), true, "all", " GEN ")).toBe(true);
    expect(channelMatches(row(), true, "all", "random")).toBe(false);
    expect(channelMatches(row(), true, "on", "")).toBe(true);
    expect(channelMatches(row(), true, "off", "")).toBe(false);
    expect(channelMatches(row(), false, "off", "")).toBe(true);
    expect(channelMatches(row(), true, "external", "")).toBe(false);
    expect(channelMatches(row({ external: true }), true, "external", "")).toBe(
      true
    );
  });
});

describe("emptyChannelsMessage", () => {
  test("says the workspace is empty only when nothing is filtered", () => {
    expect(emptyChannelsMessage(0, " ", "all")).toBe(
      "No channels in this workspace yet."
    );
    expect(emptyChannelsMessage(0, "x", "all")).toBe("No channels match.");
    expect(emptyChannelsMessage(0, "", "on")).toBe("No channels match.");
    expect(emptyChannelsMessage(4, "", "all")).toBe("No channels match.");
  });
});
