import { describe, expect, test } from "bun:test";
import { heldSendNote } from "@/mail/sending/held-send";

describe("heldSendNote", () => {
  test("explains why a scheduled reply did not go out, and says nothing otherwise", () => {
    expect([heldSendNote("ownerReplied"), heldSendNote(null)]).toEqual([
      "Not sent: you replied in this thread after scheduling it.",
      null,
    ]);
  });
});
