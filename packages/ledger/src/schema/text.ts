import { Schema } from "effect";

const BLANK = /^[\s\p{Cf}\p{M}\u115F\u1160\u2800\u3164\uFFA0]*$/u;
const BIDI_CONTROLS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/;

export const Text = (max: number) =>
  Schema.String.pipe(Schema.minLength(1), Schema.maxLength(max));

export const TypedName = (max: number) =>
  Text(max).pipe(
    Schema.filter(
      (name) => !BLANK.test(name) || "Give it a name with some visible text"
    ),
    Schema.filter(
      (name) =>
        !BIDI_CONTROLS.test(name) ||
        "Leave out bidirectional control characters"
    )
  );
