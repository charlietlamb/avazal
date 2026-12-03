import { describe, expect, test } from "bun:test";
import type { Inline, RichText } from "@avazal/schema/chat/messages/rich-text";
import {
  broadcastConfirmTitle,
  broadcastsOf,
  slashCommandOf,
  widestBroadcast,
} from "@/chat/composer/sending/send-checks";

const section = (...inlines: Inline[]): RichText => ({
  blocks: [{ _tag: "Section", inlines }],
});

const text = (value: string): Inline => ({ _tag: "Text", text: value });

describe("slashCommandOf", () => {
  test.each([
    ["/remind me to ship at 3pm", "/remind"],
    ["/shrug", "/shrug"],
    ["/giphy-search cats", "/giphy-search"],
  ])("%s is a command", (message, command) => {
    expect(slashCommandOf(section(text(message)))).toBe(command);
  });

  test.each([
    " /remind me to ship",
    "/ shrug",
    "/Users/charlie/notes.txt",
    "//comment",
    "see /remind",
    "",
  ])("%p sends as text", (message) => {
    expect(slashCommandOf(section(text(message)))).toBe(null);
  });

  test("code blocks never run a command", () => {
    expect(
      slashCommandOf({
        blocks: [
          { _tag: "Code", inlines: [{ _tag: "Text", text: "/remind" }] },
        ],
      })
    ).toBe(null);
  });
});

describe("broadcastsOf", () => {
  test("lists each broadcast once, wherever it sits", () => {
    expect(
      broadcastsOf({
        blocks: [
          { _tag: "Section", inlines: [{ _tag: "Broadcast", range: "here" }] },
          {
            _tag: "List",
            style: "bullet",
            indent: 0,
            items: [
              [{ _tag: "Broadcast", range: "channel" }],
              [{ _tag: "Broadcast", range: "here" }],
            ],
          },
        ],
      })
    ).toEqual(["here", "channel"]);
  });

  test("typed text is not a broadcast", () => {
    expect(broadcastsOf(section(text("@channel")))).toEqual([]);
  });
});

describe("broadcast confirm", () => {
  test("names the widest broadcast", () => {
    expect(widestBroadcast(["here", "everyone"])).toBe("everyone");
    expect(widestBroadcast(["here"])).toBe("here");
    expect(widestBroadcast([])).toBe(null);
  });

  test("counts people when the channel size is known", () => {
    expect(broadcastConfirmTitle("channel", 24, "#design", false)).toBe(
      "Send @channel to up to 24 people?"
    );
  });

  test("does not promise a channel-wide notification for @here or a reply", () => {
    expect(broadcastConfirmTitle("here", 24, "#design", false)).toBe(
      "Send @here to active members in #design?"
    );
    expect(broadcastConfirmTitle("channel", 24, "#design", true)).toBe(
      "Send reply with @channel?"
    );
  });
});
