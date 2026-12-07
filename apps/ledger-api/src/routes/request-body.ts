import { BodyRejected } from "@avazal/ledger/schema/api-errors";
import { HttpServerRequest, HttpServerResponse } from "@effect/platform";
import { Effect, Either, Option, Schema } from "effect";
import { boundedText, MAX_BODY_BYTES, withText } from "./bounded-body";
import { duplicateKey } from "./duplicate-key";

const MAX_DEPTH = 32;

export interface BodyProblem {
  readonly hint: string;
  readonly kind: "size" | "syntax" | "content";
}

const problem = (kind: BodyProblem["kind"], hint: string) =>
  Effect.succeed(Either.left<BodyProblem>({ kind, hint }));

const tooLarge = () =>
  problem("size", `Send at most ${MAX_BODY_BYTES} bytes of JSON.`);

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
    const found = problemOf(item, depth + 1);
    if (found !== undefined) {
      return found;
    }
  }
};

const contentProblem = (value: unknown, text: string) => {
  const repeated = duplicateKey(text);
  return repeated === undefined
    ? problemOf(value, 0)
    : `Send each key once; "${repeated.slice(0, 64)}" repeats.`;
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

export const guardBody: Effect.Effect<
  Either.Either<HttpServerRequest.HttpServerRequest, BodyProblem>,
  never,
  HttpServerRequest.HttpServerRequest
> = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  if (!isJson(request.headers["content-type"])) {
    return yield* problem("content", "Send the body as application/json.");
  }
  if (Number(request.headers["content-length"] ?? 0) > MAX_BODY_BYTES) {
    return yield* tooLarge();
  }
  const text = yield* boundedText(request);
  if (Option.isNone(text)) {
    return yield* tooLarge();
  }
  const body = parsed(text.value);
  if (Option.isNone(body)) {
    return yield* problem(
      "syntax",
      "Send one JSON object, `{}` when there's nothing to pass."
    );
  }
  const found = contentProblem(body.value, text.value);
  return found === undefined
    ? Either.right(withText(request, text.value))
    : yield* problem("content", found);
}).pipe(Effect.withSpan("LedgerApi.guardBody"));

export const checkBody = Effect.map(
  guardBody,
  Either.mapLeft(({ hint }) =>
    HttpServerResponse.unsafeJson(
      Schema.encodeSync(BodyRejected)(new BodyRejected({ hint })),
      { status: 400 }
    )
  )
);
