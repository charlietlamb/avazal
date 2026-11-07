import { describe, expect, test } from "bun:test";
import { commitTyped } from "@/mail/compose/compose-send";
import { REPLY_ROWS } from "@/mail/compose/recipients/use-reply-recipients";

const known = [{ name: "Maya Chen", email: "maya@northbeam.vc" }];

describe("reply recipients at send", () => {
  test("sends exactly the chips the user kept, plus an address still typed", () => {
    expect(
      commitTyped(
        REPLY_ROWS,
        { to: ["sam@ortiz.test"], cc: [] },
        { to: "", cc: "maya" },
        known
      )
    ).toEqual({
      kind: "ready",
      lists: { to: ["sam@ortiz.test"], cc: ["Maya Chen <maya@northbeam.vc>"] },
    });
  });

  test("a reply with every To removed does not send", () => {
    expect(
      commitTyped(
        REPLY_ROWS,
        { to: [], cc: ["sam@ortiz.test"] },
        { to: "", cc: "" },
        known
      )
    ).toEqual({
      kind: "blocked",
      message: "Add a recipient in To.",
      row: "to",
    });
  });

  test("an unknown name typed in Cc blocks the send on that row", () => {
    expect(
      commitTyped(
        REPLY_ROWS,
        { to: ["sam@ortiz.test"], cc: [] },
        { to: "", cc: "Nobody" },
        known
      )
    ).toMatchObject({ kind: "blocked", row: "cc" });
  });
});
