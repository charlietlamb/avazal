import { describe, expect, test } from "bun:test";
import { Option, Schema } from "effect";
import { itemOf } from "../../src/inbox/item-of";
import { stageOf } from "../../src/inbox/stage";
import { InboxItem } from "../../src/schema/inbox";
import { asked, NOW } from "./inbox-facts";
import { OPEN_CASES } from "./stage-rows";
import { ANSWERED_CASES } from "./stage-rows-answered";

const STAGE_CASES = [...OPEN_CASES, ...ANSWERED_CASES];

describe("stageOf, first matching row wins", () => {
  test.each(STAGE_CASES)("%s", (_, facts, mark, verdict) => {
    expect(stageOf(facts, mark, NOW)).toEqual(verdict);
  });

  test.each(STAGE_CASES)("%s makes a valid item", (_, facts, mark) => {
    Option.map(itemOf(facts, mark, NOW), (item) =>
      expect(Schema.is(InboxItem)(item)).toBe(true)
    );
  });

  test("a bump after done brings the item back", () => {
    expect(stageOf(asked(), { doneSeq: 9 }, NOW).stage).toBe("needsYou");
  });

  test("an ended snooze shows the item again", () => {
    expect(stageOf(asked(), { snoozedUntil: NOW }, NOW).stage).toBe("needsYou");
  });
});
