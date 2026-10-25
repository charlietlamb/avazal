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

const labels = (
  tabs: readonly ConversationTab[],
  pins: boolean,
  count: number | null = null
) =>
  conversationTabs(tabs, pins ? { count } : null).map((entry) =>
    entry.count === null ? entry.label : `${entry.label} ${entry.count}`
  );

describe("conversationTabs", () => {
  test("Slack order: messages, canvases, lists, files, pins", () => {
    expect(
      labels(
        [
          tab("list", "Q4 launch tracker", "F0LIST"),
          tab("pins", "Pins"),
          tab("canvas", "Pilot plan", "F0CANVAS"),
          tab("files", "Files"),
        ],
        true,
        3
      )
    ).toEqual([
      "Messages",
      "Pilot plan",
      "Q4 launch tracker",
      "Files",
      "Pins 3",
    ]);
  });

  test("pins hide without the capability and duplicates collapse", () => {
    expect(
      labels(
        [tab("canvas", "Plan", "F1"), tab("canvas", "Plan again", "F1")],
        false
      )
    ).toEqual(["Messages", "Plan", "Files"]);
  });

  test("file tabs carry their panel", () => {
    const [, canvas] = conversationTabs([tab("canvas", "Plan", "F1")], null);
    expect(canvas?.panel).toEqual({
      kind: "canvas",
      fileId: ExternalId.make("F1"),
    });
    expect(panelKey({ kind: "list", fileId: ExternalId.make("F2") })).toBe(
      "list:F2"
    );
  });
});
