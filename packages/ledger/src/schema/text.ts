import { Schema } from "effect";

const BIDI_CONTROLS = /[\u202A-\u202E\u2066-\u2069]/;

export const Text = (max: number) =>
  Schema.String.pipe(Schema.minLength(1), Schema.maxLength(max));

export const TypedName = (max: number) =>
  Text(max).pipe(
    Schema.filter((name) => {
      if (name.trim() === "") {
        return "Give it a name with some visible text";
      }
      return (
        !BIDI_CONTROLS.test(name) ||
        "Leave out bidirectional control characters"
      );
    })
  );
