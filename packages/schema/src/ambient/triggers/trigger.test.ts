import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { Trigger, TriggerDraft } from "./trigger";

const draft = (scope: string, where: string) => ({
  name: "  Bugs  ",
  scope,
  when: [{ fieldId: "where", op: { _tag: "Is", values: [where] } }],
  agent: { connectionId: "acred_a", targetId: null },
  prompt: "Find the cause",
});

const decode = Schema.decodeUnknownEither(TriggerDraft);

describe("TriggerDraft", () => {
  test("lets a personal trigger watch DMs and email", () => {
    expect(Either.isRight(decode(draft("personal", "@dms")))).toBe(true);
    expect(Either.isRight(decode(draft("personal", "@email")))).toBe(true);
  });

  test("keeps team triggers out of DMs and email", () => {
    expect(Either.isLeft(decode(draft("team", "@dms")))).toBe(true);
    expect(Either.isLeft(decode(draft("team", "@email")))).toBe(true);
    expect(Either.isRight(decode(draft("team", "C_support")))).toBe(true);
  });

  test("trims the name and rejects unknown fields and empty conditions", () => {
    const decoded = decode(draft("team", "C_support"));
    expect(Either.getOrThrow(decoded).name).toBe("Bugs");
    expect(
      Either.isLeft(decode({ ...draft("team", "C_support"), when: [] }))
    ).toBe(true);
    expect(
      Either.isLeft(
        decode({
          ...draft("team", "C_support"),
          when: [{ fieldId: "status", op: { _tag: "Empty" } }],
        })
      )
    ).toBe(true);
  });

  test("has no mode: triggers always run while on", () => {
    expect(Object.keys(Trigger.fields)).not.toContain("mode");
  });
});
