import { describe, expect, test } from "bun:test";
import { ConversationId } from "@avazal/schema/chat-ids";
import { neighbourOf } from "@/chat/chat-tabs";

const id = (value: string) => ConversationId.make(`chcv_${value}`);

describe("chat tabs", () => {
  test("closing picks the right neighbour, then the left", () => {
    expect(neighbourOf([id("a"), id("b"), id("c")], id("b"))).toBe(id("c"));
    expect(neighbourOf([id("a"), id("b")], id("b"))).toBe(id("a"));
    expect(neighbourOf([id("a")], id("a"))).toBeNull();
  });
});
