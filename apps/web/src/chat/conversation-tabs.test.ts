import { describe, expect, test } from "bun:test";
import type { ConversationTab } from "@avazal/schema/chat";
import { ExternalId } from "@avazal/schema/chat-ids";
import { conversationTabs, panelKey } from "@/chat/conversation-tabs";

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
  test("Avazal order: messages, files, canvases, lists; pins never show", () => {
    expect(
      labels([
        tab("list", "Q4 launch tracker", "F0LIST"),
        tab("pins", "Pins"),
        tab("canvas", "Pilot plan", "F0CANVAS"),
        tab("files", "Files"),
      ])
    ).toEqual(["Messages", "Files", "Pilot plan", "Q4 launch tracker"]);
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
