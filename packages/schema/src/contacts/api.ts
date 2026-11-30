import { Schema } from "effect";

export const ContactSearchParams = Schema.Struct({
  q: Schema.String.pipe(Schema.maxLength(200)),
});
