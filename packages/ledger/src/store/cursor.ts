import { createHash, createHmac } from "node:crypto";
import { constantTimeEqual } from "@avazal/crypto/constant-time";
import { Effect, Either, Encoding, Redacted, Schema } from "effect";
import { CursorRejected } from "../schema/errors";
import { Seq } from "../schema/ids";
import type { ViewerShape } from "./viewer";

export const Position = Schema.Struct({
  micros: Schema.Int,
  id: Schema.String,
  rank: Schema.optional(Schema.Int),
  blocker: Schema.optional(Schema.Boolean),
});
export type Position = typeof Position.Type;

const CursorState = Schema.Struct({
  orgId: Schema.String,
  principal: Schema.String,
  filter: Schema.String,
  asOfSeq: Seq,
  position: Schema.optional(Position),
  approvalBefore: Schema.optional(Schema.NonNegativeInt),
  windowDays: Schema.optional(Schema.Int.pipe(Schema.positive())),
});
type CursorState = typeof CursorState.Type;

export type Resume = Omit<CursorState, "orgId" | "principal" | "filter">;

const StateJson = Schema.parseJson(CursorState);

const rejected = new CursorRejected({
  hint: "Start again without the cursor",
});

export const filterOf = (query: object) =>
  createHash("sha256")
    .update(
      JSON.stringify(
        Object.entries(query)
          .filter(([key]) => key !== "cursor" && key !== "limit")
          .toSorted(([left], [right]) => (left < right ? -1 : 1))
      )
    )
    .digest("base64url");

export const makeCursors = (key: Redacted.Redacted) => {
  const signature = (body: string) =>
    createHmac("sha256", Redacted.value(key)).update(body).digest("base64url");

  const sign = (viewer: ViewerShape, filter: string, resume: Resume) => {
    const state = {
      ...resume,
      orgId: viewer.orgId,
      principal: viewer.principal,
      filter,
    };
    const body = Encoding.encodeBase64Url(Schema.encodeSync(StateJson)(state));
    return `${body}.${signature(body)}`;
  };

  const open = (raw: string, viewer: ViewerShape, filter: string) => {
    const [body = "", mac = ""] = raw.split(".");
    const state = constantTimeEqual(mac, signature(body))
      ? Encoding.decodeBase64UrlString(body).pipe(
          Either.flatMap(Schema.decodeUnknownEither(StateJson)),
          Either.mapLeft(() => rejected)
        )
      : Either.left(rejected);
    return Either.match(state, {
      onLeft: () => Effect.fail(rejected),
      onRight: (opened): Effect.Effect<Resume, CursorRejected> =>
        opened.orgId === viewer.orgId &&
        opened.principal === viewer.principal &&
        opened.filter === filter
          ? Effect.succeed(opened)
          : Effect.fail(rejected),
    });
  };

  return { sign, open };
};
