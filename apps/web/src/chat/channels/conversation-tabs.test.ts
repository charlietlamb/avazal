import { describe, expect, test } from "bun:test";
import type { ConversationTab } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  conversationTabs,
  fileTabIds,
  panelKey,
  untitledFileIds,
} from "@/chat/channels/conversation-tabs";

const tab = (
  kind: ConversationTab["kind"],
  label: string,
  fileId: string | null = null
): ConversationTab => ({
  kind,
  label,
  fileId: fileId === null ? null : ExternalId.make(fileId),
});

const labels = (tabs: readonly ConversationTab[]) =>
  conversationTabs(tabs).map((entry) => entry.label);

describe("conversationTabs", () => {
  test("Slack order: messages, then the channel's own tab order", () => {
    expect(
      labels([
        tab("list", "Q4 launch tracker", "F0LIST"),
        tab("pins", "Pins"),
        tab("canvas", "Pilot plan", "F0CANVAS"),
        tab("files", "Files"),
      ])
    ).toEqual(["Messages", "Q4 launch tracker", "Pilot plan", "Files"]);
  });

  test("files Slack does not list sits right after messages", () => {
    expect(labels([tab("canvas", "Plan", "F1")])).toEqual([
      "Messages",
      "Files",
      "Plan",
    ]);
  });

  test("unlabelled tabs use the file title, then the kind", () => {
    const tabs = [
      tab("canvas", "", "F1"),
      tab("canvas", " ", "F2"),
      tab("list", "", "F3"),
      tab("canvas", "Named", "F4"),
    ];
    expect(
      conversationTabs(tabs, { F1: "Todo", F2: null }).map(
        (entry) => entry.label
      )
    ).toEqual(["Messages", "Files", "Todo", "Canvas", "List", "Named"]);
    expect(untitledFileIds(tabs)).toEqual(
      ["F1", "F2", "F3"].map((fileId) => ExternalId.make(fileId))
    );
  });

  test("duplicate file tabs collapse", () => {
    expect(
      labels([tab("canvas", "Plan", "F1"), tab("canvas", "Plan again", "F1")])
    ).toEqual(["Messages", "Files", "Plan"]);
  });

  test("file tabs carry their panel", () => {
    const [, , canvas] = conversationTabs([tab("canvas", "Plan", "F1")]);
    expect(canvas?.panel).toEqual({
      kind: "canvas",
      fileId: ExternalId.make("F1"),
    });
    expect(panelKey({ kind: "list", fileId: ExternalId.make("F2") })).toBe(
      "list:F2"
    );
  });
});

describe("fileTabIds", () => {
  const tabs = [
    tab("canvas", "Plan", "F1"),
    tab("list", "Tracker", "F2"),
    tab("canvas", "Plan again", "F1"),
    tab("canvas", "Missing"),
    tab("canvas", "Notes", "F3"),
  ];
  test("keeps each canvas file once and skips lists and empty tabs", () => {
    expect(fileTabIds(tabs, "canvas") as readonly string[]).toEqual([
      "F1",
      "F3",
    ]);
  });
  test("picks list files the same way", () => {
    expect(fileTabIds(tabs, "list") as readonly string[]).toEqual(["F2"]);
  });
});
