import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { MessageType } from "./classification";
import {
  SensitivityTable,
  TRIGGER_SENSITIVITY,
  TriggerSensitivity,
} from "./policy";

const PRE_SENSITIVITY = { type: 0.6, about: 0.8 };

const decode = Schema.decodeUnknownEither(SensitivityTable);

const encoded = Schema.encodeSync(SensitivityTable)(TRIGGER_SENSITIVITY);

describe("trigger sensitivity policy", () => {
  test("relaxed, the loosest level, is never looser than the thresholds it replaced", () => {
    const { relaxed } = TRIGGER_SENSITIVITY;
    expect(relaxed.about).toBeGreaterThanOrEqual(PRE_SENSITIVITY.about);
    for (const type of MessageType.literals) {
      expect(relaxed.type[type]).toBeGreaterThanOrEqual(PRE_SENSITIVITY.type);
    }
  });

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
            type: { ...encoded.relaxed.type, other: 0.5 },
          },
        })
      )
    ).toBe(true);
  });

  test("the shipped table decodes", () => {
    expect(Either.isRight(decode(encoded))).toBe(true);
  });
});
