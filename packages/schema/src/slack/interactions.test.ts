import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { Interaction } from "./interactions";

const decode = Schema.decodeUnknownEither(Interaction);

const base = { user: { id: "U1" }, team: { id: "T1" } };

describe("Interaction", () => {
  test("decodes a block_actions click", () => {
    const decoded = decode({
      ...base,
      type: "block_actions",
      trigger_id: "13345224609.738474920.8088930838d88f008e0",
      actions: [{ action_id: "Call:claim", block_id: "b1", value: "{}" }],
    });
    expect(Either.getOrThrow(decoded).type).toBe("block_actions");
  });

  test("decodes a view_submission with its state", () => {
    const decoded = decode({
      ...base,
      type: "view_submission",
      view: {
        id: "V1",
        callback_id: "edit_draft",
        private_metadata: "{}",
        state: {
          values: { body: { text: { type: "plain_text_input", value: "Hi" } } },
        },
      },
    });
    expect(Either.getOrThrow(decoded).type).toBe("view_submission");
  });

  test("decodes a view_closed and a message_action", () => {
    expect(
      Either.isRight(
        decode({
          ...base,
          type: "view_closed",
          view: { id: "V1", callback_id: "x", private_metadata: "" },
        })
      )
    ).toBe(true);
    expect(
      Either.isRight(
        decode({
          ...base,
          type: "message_action",
          trigger_id: "t",
          callback_id: "avazal_actions",
          channel: { id: "C1" },
          message: { ts: "1700000000.000100", text: "ship it" },
        })
      )
    ).toBe(true);
  });

  test("rejects an unknown type", () => {
    expect(Either.isLeft(decode({ ...base, type: "shortcut" }))).toBe(true);
  });
});
