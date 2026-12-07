import { HttpServerResponse } from "@effect/platform";
import { Effect, Either, Schema } from "effect";

const MAX_ISSUES = 5;
const MAX_MESSAGE = 200;
const HINT =
  "Fix the fields named in issues. Each operation's schema is in /v1/openapi.json.";

const DecodeError = Schema.parseJson(
  Schema.Struct({
    _tag: Schema.Literal("HttpApiDecodeError"),
    issues: Schema.Array(
      Schema.Struct({
        _tag: Schema.String,
        path: Schema.Array(Schema.Union(Schema.String, Schema.Number)),
        message: Schema.String,
      })
    ),
  })
);
const decode = Schema.decodeUnknownEither(DecodeError);

const clip = (text: string) =>
  text.length > MAX_MESSAGE ? `${text.slice(0, MAX_MESSAGE)}…` : text;

export const compactDecodeError = (
  response: HttpServerResponse.HttpServerResponse
) => {
  if (response.status !== 400 || response.body._tag !== "Uint8Array") {
    return Effect.succeed(response);
  }
  const found = decode(new TextDecoder().decode(response.body.body));
  if (Either.isLeft(found)) {
    return Effect.succeed(response);
  }
  const issues = found.right.issues
    .slice(0, MAX_ISSUES)
    .map((issue) => ({ ...issue, message: clip(issue.message) }));
  return HttpServerResponse.json(
    {
      _tag: found.right._tag,
      issues,
      message: issues[0]?.message ?? "The body doesn't match this operation",
      hint: HINT,
    },
    { status: 400 }
  ).pipe(Effect.orDie);
};
