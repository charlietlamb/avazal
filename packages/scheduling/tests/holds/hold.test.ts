import { describe, expect, test } from "bun:test";
import type { HoldStateTag } from "@avazal/schema/calendar/holds";
import { Either } from "effect";
import {
  canMove,
  holdEventId,
  holdTitle,
  moveHold,
} from "../../src/domain/hold";

const GOOGLE_EVENT_ID = /^[a-v0-9]{26,}$/;

const STATES: readonly HoldStateTag[] = [
  "Requested",
  "Held",
  "Failed",
  "Confirmed",
  "Released",
  "Expired",
];

describe("hold transitions", () => {
  test("follow the table exactly and reject every other move", () => {
    const allowed = STATES.flatMap((from) =>
      STATES.filter((to) => canMove(from, to)).map((to) => `${from}->${to}`)
    );
    expect(allowed).toEqual([
      "Requested->Held",
      "Requested->Failed",
      "Held->Confirmed",
      "Held->Released",
      "Held->Expired",
    ]);
  });

  test("moveHold names the rejected move", () => {
    expect(Either.isRight(moveHold("Requested", "Held"))).toBe(true);
    const rejected = moveHold("Released", "Held");
    expect(Either.isLeft(rejected) && rejected.left).toMatchObject({
      _tag: "HoldMoveRejected",
      from: "Released",
      to: "Held",
    });
  });
});

describe("hold events", () => {
  test("derive a stable Google event id from the hold id", () => {
    const id = holdEventId("hold_abc");
    expect(id).toBe(holdEventId("hold_abc"));
    expect(id).not.toBe(holdEventId("hold_abd"));
    expect(id).toMatch(GOOGLE_EVENT_ID);
  });

  test("title holds after the thread subject", () => {
    expect(holdTitle("Intro call")).toBe("Hold. Intro call");
  });
});
