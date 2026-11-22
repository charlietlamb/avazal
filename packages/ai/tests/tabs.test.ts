import { describe, expect, test } from "bun:test";
import { Probability } from "@avazal/schema/ai/probability";
import { Arbitrary, FastCheck } from "effect";
import {
  AUTOMATED_AT_MOST,
  NEEDS_REPLY_THRESHOLD,
  tabOf,
} from "../src/domain/tabs";

const p = Probability.make;
const probability = Arbitrary.make(Probability);

const answered = (fromPerson: number | null, needsReply: number | null) =>
  tabOf({
    automated: false,
    fromPerson: fromPerson === null ? null : p(fromPerson),
    needsReply: needsReply === null ? null : p(needsReply),
  });

describe("tabOf", () => {
  test("a confident person asking for a reply needs a reply", () => {
    expect(answered(0.9, 0.65)).toBe("needs_reply");
    expect(answered(0.31, 0.99)).toBe("needs_reply");
  });

  test("from_person at or below 0.3 is automated", () => {
    expect(answered(0.3, 0.99)).toBe("updates");
    expect(answered(0.05, null)).toBe("updates");
  });

  test("uncertain mail falls back to other", () => {
    expect(answered(0.5, 0.64)).toBe("other");
    expect(answered(0.9, null)).toBe("other");
    expect(answered(null, null)).toBe("other");
  });

  test("a rule hit is automated whatever the answers", () => {
    expect(tabOf({ automated: true, fromPerson: p(1), needsReply: p(1) })).toBe(
      "updates"
    );
  });

  test("only a confident person with an open question needs a reply", () => {
    FastCheck.assert(
      FastCheck.property(probability, probability, (fromPerson, needsReply) => {
        const tab = answered(fromPerson, needsReply);
        expect(tab === "updates").toBe(fromPerson <= AUTOMATED_AT_MOST);
        expect(tab === "needs_reply").toBe(
          fromPerson > AUTOMATED_AT_MOST && needsReply >= NEEDS_REPLY_THRESHOLD
        );
      })
    );
  });
});
