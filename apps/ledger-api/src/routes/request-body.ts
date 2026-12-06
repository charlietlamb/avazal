import { BodyRejected } from "@avazal/ledger/schema/api-errors";
import { HttpServerRequest, HttpServerResponse } from "@effect/platform";
import { Effect, Either, Option, Schema } from "effect";
import { boundedText, MAX_BODY_BYTES, withText } from "./bounded-body";

const MAX_DEPTH = 32;

const rejected = (hint: string) =>
  HttpServerResponse.json(
    Schema.encodeSync(BodyRejected)(new BodyRejected({ hint })),
    { status: 400 }
  ).pipe(Effect.orDie, Effect.map(Either.left));

const problemOf = (value: unknown, depth: number): string | undefined => {
  if (typeof value === "string") {
    return value.includes("\u0000")
      ? "Text can't contain NUL characters."
      : undefined;
  }
  if (value === null || typeof value !== "object") {
    return;
  }
  if (depth > MAX_DEPTH) {
    return `Nest the body at most ${MAX_DEPTH} levels deep.`;
  }
  for (const item of Object.values(value)) {
    const problem = problemOf(item, depth + 1);
    if (problem !== undefined) {
      return problem;
    }
  }
};

const parsed = (text: string) => {
  try {
    return Option.some<unknown>(JSON.parse(text));
  } catch {
    return Option.none();
  }
};

const isJson = (type: string | undefined) =>
  type === undefined ||
  type.split(";")[0]?.trim().toLowerCase() === "application/json";

export const checkBody = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  if (!isJson(request.headers["content-type"])) {
    return yield* rejected("Send the body as application/json.");
  }
  if (Number(request.headers["content-length"] ?? 0) > MAX_BODY_BYTES) {
    return yield* rejected(`Send at most ${MAX_BODY_BYTES} bytes of JSON.`);
  }
  const text = yield* boundedText(request);
  if (Option.isNone(text)) {
    return yield* rejected(`Send at most ${MAX_BODY_BYTES} bytes of JSON.`);
  }
  const body = parsed(text.value);
  if (Option.isNone(body)) {
    return yield* rejected(
      "Send one JSON object, `{}` when there's nothing to pass."
    );
  }
  const problem = problemOf(body.value, 0);
  return problem === undefined
    ? Either.right(withText(request, text.value))
    : yield* rejected(problem);
}).pipe(Effect.withSpan("LedgerApi.checkBody"));
