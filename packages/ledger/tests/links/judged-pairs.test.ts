import { describe, expect, test } from "bun:test";
import { strongestJudged } from "../../src/links/judge/judged-pairs";

const EVENT = "evt_message";
const PR = "github:acme/app/pull/6";
const OTHER_PR = "github:acme/app/pull/7";

const judged = (rel: string, confidence: number, to = PR) => ({
  from: EVENT,
  to,
  rel,
  confidence,
});

describe("one judged relation per event and target", () => {
  test("a stronger fresh judgement retracts the weaker standing relation", () => {
    const fresh = judged("discusses", 0.91);
    const standing = judged("touches", 0.64);
    expect(strongestJudged([fresh], [standing])).toEqual({
      kept: [fresh],
      retracted: [standing],
    });
  });

  test("a weaker fresh judgement yields to the stronger standing relation", () => {
    const fresh = judged("touches", 0.64);
    const standing = judged("discusses", 0.91);
    expect(strongestJudged([fresh], [standing])).toEqual({
      kept: [],
      retracted: [],
    });
  });

  test("a tie keeps the fresh judgement", () => {
    const fresh = judged("touches", 0.8);
    const standing = judged("discusses", 0.8);
    expect(strongestJudged([fresh], [standing])).toEqual({
      kept: [fresh],
      retracted: [standing],
    });
  });

  test("the strongest of several fresh judgements wins whatever their order", () => {
    const discusses = judged("discusses", 0.75);
    const touches = judged("touches", 0.65);
    for (const found of [
      [discusses, touches],
      [touches, discusses],
    ]) {
      expect(strongestJudged(found, [])).toEqual({
        kept: [discusses],
        retracted: [],
      });
    }
  });

  test("relations to other targets are left alone", () => {
    const fresh = judged("discusses", 0.91);
    const elsewhere = judged("touches", 0.54, OTHER_PR);
    expect(strongestJudged([fresh], [elsewhere])).toEqual({
      kept: [fresh],
      retracted: [],
    });
  });
});
