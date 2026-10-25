import { describe, expect, test } from "bun:test";
import { ConversationId } from "@avazal/schema/chat-ids";
import {
  MAX_CHAT_TABS,
  neighbourOf,
  parseTabs,
  withTab,
} from "@/chat/chat-tabs";

const id = (value: string) => ConversationId.make(`chcv_${value}`);

describe("chat tabs", () => {
  test("adds a tab once, at the end, and caps the list", () => {
    const full = Array.from({ length: MAX_CHAT_TABS }, (_, index) =>
      id(String(index))
    );
    expect(withTab([id("a")], id("a"))).toEqual([id("a")]);
    expect(withTab(full, id("new")).at(-1)).toBe(id("new"));
    expect(withTab(full, id("new"))).toHaveLength(MAX_CHAT_TABS);
  });

  test("closing picks the right neighbour, then the left", () => {
    expect(neighbourOf([id("a"), id("b"), id("c")], id("b"))).toBe(id("c"));
    expect(neighbourOf([id("a"), id("b")], id("b"))).toBe(id("a"));
    expect(neighbourOf([id("a")], id("a"))).toBeNull();
  });

  test("bad storage falls back", () => {
    expect(parseTabs("not json", [id("x")])).toEqual([id("x")]);
    expect(parseTabs('["chcv_a"]', [])).toEqual([id("a")]);
  });
});
