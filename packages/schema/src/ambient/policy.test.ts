import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import {
  SensitivityTable,
  TRIGGER_SENSITIVITY,
  TriggerSensitivity,
} from "./policy";

const decode = Schema.decodeUnknownEither(SensitivityTable);

const encoded = Schema.encodeSync(SensitivityTable)(TRIGGER_SENSITIVITY);

describe("trigger sensitivity policy", () => {
  test("precision targets are 98, 95 and 90 percent", () => {
    const targets: readonly number[] = TriggerSensitivity.literals.map(
      (level) => TRIGGER_SENSITIVITY[level].precision
    );
    expect(targets).toEqual([0.98, 0.95, 0.9]);
  });

  test("a level looser than the next one is rejected", () => {
    expect(
      Either.isLeft(
        decode({
          ...encoded,
          standard: {
            ...encoded.standard,
            about: encoded.relaxed.about - 0.01,
          },
        })
      )
    ).toBe(true);
  });

  test("no bar may sit at or below an even chance", () => {
    expect(
      Either.isLeft(
        decode({
          ...encoded,
          relaxed: {
            ...encoded.relaxed,
            type: 0.5,
          },
        })
      )
    ).toBe(true);
  });

  test("the shipped table decodes", () => {
    expect(Either.isRight(decode(encoded))).toBe(true);
  });
});
