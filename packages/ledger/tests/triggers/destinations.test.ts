import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { LedgerTriggerDraft } from "../../src/schema/trigger";
import { destinationsOf, ME } from "../../src/triggers/destinations";

const PROMPT = "Tell #team and #eng it's live.";
const TEAM = {
  kind: "channel",
  id: "C1",
  label: "team",
  start: 5,
  end: 10,
} as const;
const ENG = {
  kind: "channel",
  id: "C2",
  label: "eng",
  start: 15,
  end: 19,
} as const;

const decode = (refs: readonly object[], prompt = PROMPT) =>
  Schema.decodeUnknownEither(LedgerTriggerDraft)({
    name: "Shipped",
    scope: "personal",
    when: {
      sources: [
        {
          _tag: "Github",
          deployments: { _tag: "Only", values: ["production"] },
          repositories: { _tag: "Any" },
          branches: { _tag: "Any" },
        },
      ],
    },
    prompt,
    refs,
    routes: [{ _tag: "Me" }],
  });

describe("destinationsOf", () => {
  test("a note with no mention DMs its owner", () =>
    expect(destinationsOf({})).toEqual([ME]));

  test("each mentioned channel once, in order", () =>
    expect(destinationsOf({ refs: [TEAM, ENG, { ...TEAM }] })).toEqual([
      "C1",
      "C2",
    ]));
});

describe("LedgerTriggerDraft refs", () => {
  test("channels that point at their words decode", () =>
    expect(Either.isRight(decode([TEAM, ENG]))).toBe(true));

  test.each([
    ["a person", [{ ...TEAM, kind: "person", label: "team" }]],
    ["a place", [{ ...TEAM, id: "@dms" }]],
    ["a misplaced channel", [{ ...TEAM, start: 4, end: 9 }]],
  ])("%s is refused", (_, refs) =>
    expect(Either.isLeft(decode(refs))).toBe(true));
});
