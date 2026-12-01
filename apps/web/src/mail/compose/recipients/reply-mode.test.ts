import { describe, expect, test } from "bun:test";
import {
  hasReplyChoice,
  recipientsFor,
  replyModeOf,
} from "@/mail/compose/recipients/reply-mode";

const everyone = {
  to: ["Daniel <daniel@northbeam.vc>", "sam@ortiz.test"],
  cc: ["lena@halcyon.io"],
};

describe("reply mode", () => {
  test("a single recipient offers no choice", () => {
    expect(hasReplyChoice({ to: ["daniel@northbeam.vc"], cc: [] })).toBe(false);
    expect(hasReplyChoice(everyone)).toBe(true);
  });

  test("reply keeps only the first recipient", () => {
    expect(recipientsFor("reply", everyone)).toEqual({
      to: ["Daniel <daniel@northbeam.vc>"],
      cc: [],
    });
    expect(recipientsFor("all", everyone)).toBe(everyone);
  });

  test("the mode follows how many people are addressed", () => {
    expect(replyModeOf(everyone)).toBe("all");
    expect(replyModeOf(recipientsFor("reply", everyone))).toBe("reply");
  });

  test("a Cc-only list still replies to someone", () => {
    expect(
      recipientsFor("reply", { to: [], cc: ["a@b.test", "c@d.test"] })
    ).toEqual({
      to: ["a@b.test"],
      cc: [],
    });
  });
});
