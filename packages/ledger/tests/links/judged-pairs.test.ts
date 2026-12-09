import { describe, expect, test } from "bun:test";
import {
  pairKey,
  settledJudged,
  standingGone,
} from "../../src/links/judge/judged-pairs";

const EVENT = "evt_message";
const REPLY = "evt_reply";
const PR = "github:acme/app/pull/6";
const OTHER_PR = "github:acme/app/pull/7";
const MINE = EVENT;
const THEIRS = "evt_pull_opened";

const judged = (rel: string, confidence: number, to = PR, from = EVENT) => ({
  from,
  to,
  rel,
  confidence,
});

const standing = (
  rel: string,
  confidence: number,
  decider: string,
  to = PR,
  from = EVENT
) => ({ ...judged(rel, confidence, to, from), decider });

const asked = (
  pairs: readonly { from: string; to: string }[],
  gone: readonly string[] = []
) => ({
  decider: MINE,
  asked: new Set(pairs.map(pairKey)),
  gone: new Set(gone),
});

describe("one judged decision per event and target", () => {
  test("the other side's weaker relabel leaves the standing relation alone", () => {
    const fresh = judged("touches", 0.7);
    const held = standing("discusses", 0.8, THEIRS);
    expect(settledJudged([fresh], [held], asked([fresh]))).toEqual({
      kept: [],
      retracted: [],
    });
  });

  test("a relabel that is only slightly stronger does not flip the pair", () => {
    const fresh = judged("discusses", 0.85);
    const held = standing("touches", 0.75, THEIRS);
    expect(settledJudged([fresh], [held], asked([fresh]))).toEqual({
      kept: [],
      retracted: [],
    });
  });

  test("a materially stronger relabel from the other side replaces the relation", () => {
    const fresh = judged("discusses", 0.95);
    const held = standing("touches", 0.6, THEIRS);
    expect(settledJudged([fresh], [held], asked([fresh]))).toEqual({
      kept: [fresh],
      retracted: [held],
    });
  });

  test("the side that decided a pair may revise it", () => {
    const fresh = judged("touches", 0.6);
    const held = standing("discusses", 0.9, MINE);
    expect(settledJudged([fresh], [held], asked([fresh]))).toEqual({
      kept: [fresh],
      retracted: [held],
    });
  });

  test("the other side's weaker verdict on the same relation is not rewritten", () => {
    const fresh = judged("discusses", 0.7);
    const held = standing("discusses", 0.9, THEIRS);
    expect(settledJudged([fresh], [held], asked([fresh]))).toEqual({
      kept: [],
      retracted: [],
    });
  });

  test("a fresh pair with no standing verdict is written", () => {
    const fresh = judged("discusses", 0.7);
    expect(settledJudged([fresh], [], asked([fresh]))).toEqual({
      kept: [fresh],
      retracted: [],
    });
  });

  test("the strongest of several fresh judgements wins whatever their order", () => {
    const discusses = judged("discusses", 0.75);
    const touches = judged("touches", 0.65);
    for (const found of [
      [discusses, touches],
      [touches, discusses],
    ]) {
      expect(settledJudged(found, [], asked(found))).toEqual({
        kept: [discusses],
        retracted: [],
      });
    }
  });

  test("an answer below the bar retracts only the side's own verdict", () => {
    const own = standing("discusses", 0.9, MINE);
    const theirs = standing("discusses", 0.9, THEIRS, OTHER_PR);
    expect(settledJudged([], [own, theirs], asked([own, theirs]))).toEqual({
      kept: [],
      retracted: [own],
    });
  });

  test("asking about a target leaves other events' links to it alone", () => {
    const reply = standing("discusses", 0.98, REPLY, PR, REPLY);
    expect(
      settledJudged([], [reply], asked([judged("discusses", 0, PR)]))
    ).toEqual({ kept: [], retracted: [] });
  });

  test("a pair whose target is gone is retracted whoever decided it", () => {
    const theirs = standing("discusses", 0.58, THEIRS);
    expect(settledJudged([], [theirs], asked([], [pairKey(theirs)]))).toEqual({
      kept: [],
      retracted: [theirs],
    });
  });
});

describe("gone standing pairs", () => {
  test("a standing pair whose target is no longer a candidate is gone", () => {
    const gone = "linear:ENG-1";
    expect([
      ...standingGone(
        [
          { from: EVENT, to: PR },
          { from: EVENT, to: gone },
        ],
        new Set([PR])
      ),
    ]).toEqual([pairKey({ from: EVENT, to: gone })]);
  });
});
