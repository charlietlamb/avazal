import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { AskBlockRef, withAskRef } from "./intent";

const mark = (input: Record<string, unknown>) => ({
  tool: "owed_mark",
  input,
});

const BLOCK = "ask:chcv_support:1764319260.000100";

describe("AskBlockRef", () => {
  test("round-trips the ask ref a menu's block_id carries", () => {
    const ref = Schema.decodeSync(AskBlockRef)(BLOCK);
    expect([String(ref.conversationId), String(ref.messageId)]).toEqual([
      "chcv_support",
      "1764319260.000100",
    ]);
    expect(Schema.encodeSync(AskBlockRef)(ref)).toBe(BLOCK);
  });

  test.each([
    "ask:support:1",
    "ask:chcv_a",
    "ask:chcv_a:1:2",
    "owed:chcv_a:1",
    "",
  ])("rejects %p", (blockId) => {
    expect(Either.isLeft(Schema.decodeEither(AskBlockRef)(blockId))).toBe(true);
  });
});

describe("withAskRef", () => {
  test("fills the ref from block_id when the input has neither field", () => {
    expect(
      Either.getOrThrow(withAskRef(mark({ mark: "done" }), BLOCK)).input
    ).toEqual({
      mark: "done",
      conversationId: "chcv_support",
      messageId: "1764319260.000100",
    });
  });

  test("keeps a complete ref from the value over the block_id", () => {
    const action = mark({
      mark: "done",
      conversationId: "chcv_other",
      messageId: "1.2",
    });
    expect(Either.getOrThrow(withAskRef(action, BLOCK))).toEqual(action);
  });

  test("rejects a partial ref instead of merging it", () => {
    expect(withAskRef(mark({ mark: "done", messageId: "9.9" }), BLOCK)).toEqual(
      Either.left({ _tag: "AskRefRejected", reason: "partial_ref" })
    );
  });

  test("rejects a block_id that is not an ask ref", () => {
    expect(withAskRef(mark({ mark: "done" }), "owed-yours")).toEqual(
      Either.left({ _tag: "AskRefRejected", reason: "bad_block_id" })
    );
  });

  test("a snooze intent plus its ref fits Slack's 150-character option value", () => {
    const value = JSON.stringify({
      _tag: "Call",
      action: mark({ mark: "snoozed", until: "2026-12-01T09:00:00.000Z" }),
    });
    expect(value.length).toBeLessThanOrEqual(150);
  });
});
