import { describe, expect, test } from "bun:test";
import { Option, Schema } from "effect";
import { itemOf } from "../../src/inbox/item-of";
import { stageOf } from "../../src/inbox/stage";
import { InboxItem } from "../../src/schema/inbox";
import { answer, asked, NOW } from "./inbox-facts";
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

  test("Undo keeps the observed answer open until another clearing event", () => {
    const facts = { ...asked(), answer: answer("teammate") };
    const kept = { keptSeq: 20 };
    expect(stageOf(facts, kept, NOW).stage).toBe("needsYou");
    expect(stageOf(facts, { ...kept, doneSeq: 20 }, NOW).stage).toBe("done");
    expect(stageOf(facts, { ...kept, snoozedUntil: NOW + 1 }, NOW).stage).toBe(
      "hidden"
    );
    const laterAnswer = answer("withdrawn", 21);
    expect(
      stageOf({ ...facts, laterAnswers: [laterAnswer] }, kept, NOW)
    ).toEqual({
      stage: "done",
      cause: { _tag: "resolved", ...laterAnswer },
    });
  });

  test("finished linked work is a certain clear even after a teammate answers", () => {
    const teammate = answer("teammate");
    const finish = {
      event: answer("answered", 21).event,
      news: "live",
    } as const;
    const facts = { ...asked(), answer: teammate, finish };
    const verdict = {
      stage: "done",
      cause: { _tag: "finished", ...finish },
    } as const;
    expect(stageOf(facts, undefined, NOW)).toEqual(verdict);
    expect(stageOf(facts, { keptSeq: teammate.event.seq }, NOW)).toEqual(
      verdict
    );
  });

  test("a bump after done brings the item back", () => {
    expect(stageOf(asked(), { doneSeq: 9 }, NOW).stage).toBe("needsYou");
  });

  test("an ended snooze shows the item again", () => {
    expect(stageOf(asked(), { snoozedUntil: NOW }, NOW).stage).toBe("needsYou");
  });
});
