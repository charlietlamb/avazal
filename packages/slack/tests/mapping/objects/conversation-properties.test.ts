import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { conversationProperties } from "../../../src/mapping/conversations/conversation-properties";

const id = (value: string) => ExternalId.make(value);

const tabsOf = (tabs: readonly unknown[]) =>
  conversationProperties({ tabs }).tabs;

describe("conversation tabs", () => {
  test("canvas and list tabs without a Slack label stay unlabelled", () => {
    expect(
      tabsOf([
        { type: "canvas", data: { file_id: "F0CANVAS" } },
        { type: "channel_canvas", label: "  ", data: { file_id: "F0CHANNEL" } },
        { type: "list", label: "", data: { file_id: "F0LIST" } },
      ])
    ).toEqual([
      { kind: "canvas", label: "", fileId: id("F0CANVAS") },
      { kind: "canvas", label: "", fileId: id("F0CHANNEL") },
      { kind: "list", label: "", fileId: id("F0LIST") },
    ]);
  });

  test("a Slack label is kept", () => {
    expect(
      tabsOf([{ type: "canvas", label: "Todo", data: { file_id: "F0TODO" } }])
    ).toEqual([{ kind: "canvas", label: "Todo", fileId: id("F0TODO") }]);
  });

  test("files and pins fall back to their names and keep Slack's order", () => {
    expect(
      tabsOf([
        { type: "canvas", label: "Plan", data: { file_id: "F0PLAN" } },
        { type: "pins" },
        { type: "workflows", label: "Workflows" },
        { type: "files", label: "" },
      ])
    ).toEqual([
      { kind: "canvas", label: "Plan", fileId: id("F0PLAN") },
      { kind: "pins", label: "Pins", fileId: null },
      { kind: "files", label: "Files", fileId: null },
    ]);
  });
});
