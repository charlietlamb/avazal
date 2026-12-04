import { Either, Schema } from "effect";

const decodeJson = Schema.decodeUnknownEither(Schema.parseJson());

export const parseJsonOrText = (text: string): unknown =>
  Either.getOrElse(decodeJson(text), () => text);
