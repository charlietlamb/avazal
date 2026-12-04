import { Schema } from "effect";

export const Text = (max: number) =>
  Schema.String.pipe(Schema.minLength(1), Schema.maxLength(max));
