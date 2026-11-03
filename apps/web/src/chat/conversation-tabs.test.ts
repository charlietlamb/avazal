import { describe, expect, test } from "bun:test";
import type { ConversationTab } from "@avazal/schema/chat";
import { ExternalId } from "@avazal/schema/chat-ids";
import {
  conversationTabs,
  fileTabIds,
  fitTabRow,
  panelKey,
  type TabEntry,
  type TabFit,
  tabRow,
  untitledFileIds,
} from "@/chat/conversation-tabs";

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

  test("Slack order: messages, then the channel's own tab order", () => {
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
      "Q4 launch tracker",
      "Pins 3",
      "Pilot plan",
      "Files",
    ]);
  });

  test("files and pins Slack does not list sit right after messages", () => {
    expect(
      labels([tab("canvas", "Plan", "F1"), tab("files", "Files")], true, 2)
    ).toEqual(["Messages", "Pins 2", "Plan", "Files"]);
    expect(labels([tab("canvas", "Plan", "F1")], true, 2)).toEqual([
      "Messages",
      "Files",
      "Pins 2",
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
      conversationTabs(tabs, null, { F1: "Todo", F2: null }).map(
        (entry) => entry.label
      )
    ).toEqual(["Messages", "Files", "Todo", "Canvas", "List", "Named"]);
    expect(untitledFileIds(tabs)).toEqual(
      ["F1", "F2", "F3"].map((fileId) => ExternalId.make(fileId))
    );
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

const entries = (count: number): readonly TabEntry[] =>
  conversationTabs(
    Array.from({ length: count - 2 }, (_, index) =>
      tab("canvas", `Canvas ${index + 1}`, `F${index + 1}`)
    ),
    null
  );

const keys = (row: readonly TabEntry[]) => row.map((entry) => entry.key);

describe("tabRow", () => {
  test("ten tabs or fewer stay inline", () => {
    const row = tabRow(entries(10), "messages");
    expect(row.inline).toHaveLength(10);
    expect(row.overflow).toEqual([]);
  });

  test("tabs past ten go under More in order", () => {
    const row = tabRow(entries(13), "messages");
    expect(keys(row.inline)).toEqual(keys(entries(13).slice(0, 10)));
    expect(keys(row.overflow)).toEqual([
      "canvas:F9",
      "canvas:F10",
      "canvas:F11",
    ]);
  });

  test("an active overflow tab swaps into the last inline slot", () => {
    const row = tabRow(entries(13), "canvas:F10");
    expect(row.inline).toHaveLength(10);
    expect(keys(row.inline).at(-1)).toBe("canvas:F10");
    expect(keys(row.overflow)).toEqual([
      "canvas:F8",
      "canvas:F9",
      "canvas:F11",
    ]);
  });
});

const fit = (
  row: readonly TabEntry[],
  available: number,
  width = 100
): TabFit => ({
  available,
  gap: 20,
  more: 60,
  widths: new Map(row.map((entry) => [entry.key, width])),
});

describe("fitTabRow", () => {
  test("everything inline when the row fits, without a More slot", () => {
    const row = fitTabRow(entries(4), "messages", fit(entries(4), 460));
    expect(row.inline).toHaveLength(4);
    expect(row.overflow).toEqual([]);
  });

  test("tabs that do not fit go under More, leaving room for the trigger", () => {
    const row = fitTabRow(entries(6), "messages", fit(entries(6), 459));
    expect(keys(row.inline)).toEqual(keys(entries(6).slice(0, 3)));
    expect(row.overflow).toHaveLength(3);
  });

  test("never more than ten inline however wide the row", () => {
    const row = fitTabRow(entries(13), "messages", fit(entries(13), 10_000));
    expect(row.inline).toHaveLength(10);
    expect(row.overflow).toHaveLength(3);
  });

  test("the active tab swaps into the last visible slot", () => {
    const row = fitTabRow(entries(8), "canvas:F6", fit(entries(8), 459));
    expect(keys(row.inline)).toEqual(["messages", "files", "canvas:F6"]);
    expect(keys(row.overflow)).toContain("canvas:F1");
  });

  test("uses each tab's own width", () => {
    const widths = new Map(
      entries(5).map((entry, index) => [entry.key, index === 1 ? 300 : 50])
    );
    const row = fitTabRow(entries(5), "messages", {
      available: 300,
      gap: 10,
      more: 40,
      widths,
    });
    expect(keys(row.inline)).toEqual(["messages"]);
  });

  test("a row too narrow for anything still shows the active tab", () => {
    const row = fitTabRow(entries(5), "canvas:F3", fit(entries(5), 0));
    expect(keys(row.inline)).toEqual(["canvas:F3"]);
    expect(row.overflow).toHaveLength(4);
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
