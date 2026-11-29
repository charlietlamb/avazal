import { describe, expect, test } from "bun:test";
import {
  DEFAULT_REACTION_SIGNALS,
  DEFAULT_REACTION_TRIGGERS,
} from "@avazal/schema/assistant/reactions";
import type { ChatPreferences } from "@avazal/schema/chat/messages/saved";
import { DEFAULT_NOTICE_SETTINGS } from "@avazal/schema/chat/notices/notice-settings";
import { resolvePreferences } from "./preference-merge";

const DEFAULTS: ChatPreferences = {
  desktopNotifications: true,
  notifyAbout: "mentions",
  threadReplies: true,
  keywords: [],
  reminderTime: "09:00",
  showPreview: true,
  density: "comfortable",
  names: "display",
  sort: "alphabetical",
  dmsTab: false,
  dmAvatars: true,
  hideMuted: false,
  sidebarShow: "all",
  sidebarFilter: "slack",
  sidebarSort: "slack",
  showTabs: true,
  conversationWidth: "wide",
  keybindings: {},
  singleKeyShortcuts: true,
  homeChannel: null,
  notices: DEFAULT_NOTICE_SETTINGS,
  reactionSignals: DEFAULT_REACTION_SIGNALS,
  reactionTriggers: DEFAULT_REACTION_TRIGGERS,
  defaultAgent: null,
};

describe("resolvePreferences", () => {
  test("nothing stored resolves to the defaults", () => {
    expect(resolvePreferences(undefined)).toEqual(DEFAULTS);
  });

  test("stored keys win over defaults and the patch wins over both", () => {
    expect(
      resolvePreferences(
        { density: "compact", sort: "recent", retired: "x" },
        { sort: "alphabetical", keywords: ["harbor"] }
      )
    ).toEqual({
      ...DEFAULTS,
      density: "compact",
      keywords: ["harbor"],
      sidebarSort: "recent",
    });
  });

  test("a stored value that no longer validates falls back to defaults", () => {
    expect(
      resolvePreferences({ density: "huge", dmsTab: true }, { hideMuted: true })
    ).toEqual({ ...DEFAULTS, hideMuted: true });
  });

  test("the sidebar follows Slack unless an earlier explicit filter was saved", () => {
    expect(
      [
        { sidebarShow: "all" },
        { sidebarShow: "unreads" },
        { sidebarShow: "active", sidebarFilter: "all" },
      ].map((stored) => resolvePreferences(stored).sidebarFilter)
    ).toEqual(["slack", "unreads", "all"]);
  });

  test("the sidebar sorts like Slack unless most recent was saved before", () => {
    expect(
      [
        { sort: "alphabetical" },
        { sort: "recent" },
        { sort: "recent", sidebarSort: "alphabetical" },
      ].map((stored) => resolvePreferences(stored).sidebarSort)
    ).toEqual(["slack", "recent", "alphabetical"]);
  });
});
