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
  test("empty or unknown pin counts do not add a Pins tab", () => {
    expect(labels([tab("pins", "Pins")], true, 0)).toEqual([
      "Messages",
      "Files",
    ]);
    expect(labels([], true, null)).toEqual(["Messages", "Files"]);
  });

  test("Avazal order: messages, files, pins, canvases, lists", () => {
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
      "Files",
      "Pins 3",
      "Pilot plan",
      "Q4 launch tracker",
    ]);
  });

  test("pins hide without the capability and duplicates collapse", () => {
    expect(
      labels(
        [tab("canvas", "Plan", "F1"), tab("canvas", "Plan again", "F1")],
        false
      )
    ).toEqual(["Messages", "Files", "Plan"]);
  });

  test("file tabs carry their panel", () => {
    const [, , canvas] = conversationTabs([tab("canvas", "Plan", "F1")], null);
    expect(canvas?.panel).toEqual({
      kind: "canvas",
      fileId: ExternalId.make("F1"),
    });
    expect(panelKey({ kind: "list", fileId: ExternalId.make("F2") })).toBe(
      "list:F2"
    );
  });
});
