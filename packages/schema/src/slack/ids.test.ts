import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { EmojiName } from "./ids";

const decode = Schema.decodeUnknownEither(EmojiName);

describe("EmojiName", () => {
  test("accepts short names, plus, minus and skin tones", () => {
    for (const name of ["eyes", "+1", "thumbsup::skin-tone-2", "a-b_c"]) {
      expect(Either.isRight(decode(name))).toBe(true);
    }
  });

  test("rejects colons, spaces, capitals and a bad skin tone", () => {
    for (const name of [
      ":x:",
      "",
      "two words",
      "Eyes",
      "wave::skin-tone-9",
      "wave::skin-tone-2::skin-tone-3",
    ]) {
      expect(Either.isLeft(decode(name))).toBe(true);
    }
  });
});
