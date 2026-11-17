import { Option, Schema } from "effect";

const decodeTag = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.Struct({ _tag: Schema.String }))
);

export const jobLogTag = (body: string): string =>
  Option.match(decodeTag(body), {
    onNone: () => "unknown",
    onSome: (job) => job._tag,
  });
