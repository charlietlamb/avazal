import { describe, expect, test } from "bun:test";
import { shownConversations } from "@/chat/view/shown-conversations";

describe("shownConversations", () => {
  test("takes the main conversation and every pane showing a stream", () => {
    expect(
      shownConversations("chcv_main", [
        "/chat?conversation=chcv_side",
        "/chat?conversation=chcv_root&thread=1731.0001",
        "/inbox?conversation=chcv_mail",
        "/chat?view=later",
      ])
    ).toEqual(new Set(["chcv_main", "chcv_side"]));
  });

  test("is empty with nothing open", () => {
    expect(shownConversations(null, [])).toEqual(new Set());
  });
});
