import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../api/authentication";
import { ConversationKind } from "../chat/chat";
import { ConversationId } from "../chat/ids";
import { RateLimited } from "../errors";
import { UserId } from "../principal";
import { GrantId } from "./ids";
import { Level } from "./level";
import { Grantee, ShareableRef } from "./object-ref";

export const ShareableKind = Schema.Literal(
  "MailThread",
  "Contact",
  "CalendarEvent"
);
export type ShareableKind = typeof ShareableKind.Type;

export const ObjectAccess = Schema.Struct({
  level: Level,
  canShare: Schema.Boolean,
});
export type ObjectAccess = typeof ObjectAccess.Type;

export const ShareInput = Schema.Struct({
  ref: ShareableRef,
  to: Grantee,
  level: Level,
  card: Schema.Boolean,
});
export type ShareInput = typeof ShareInput.Type;

export const GrantsQuery = Schema.transform(
  Schema.Struct({ kind: ShareableKind, id: Schema.String }),
  ShareableRef,
  {
    strict: false,
    decode: ({ kind, id }) => ({ _tag: kind, id }),
    encode: ({ _tag, id }) => ({ kind: _tag, id }),
  }
);

export const GrantAudience = Schema.Union(
  Schema.TaggedStruct("Person", {
    userId: UserId,
    name: Schema.String,
    email: Schema.String,
    image: Schema.NullOr(Schema.String),
  }),
  Schema.TaggedStruct("Conversation", {
    conversationId: ConversationId,
    name: Schema.String,
    kind: ConversationKind,
    memberCount: Schema.Number,
  }),
  Schema.TaggedStruct("Organization", {
    name: Schema.String,
    memberCount: Schema.Number,
  })
);
export type GrantAudience = typeof GrantAudience.Type;

export const Grant = Schema.Struct({
  id: GrantId,
  ref: ShareableRef,
  to: GrantAudience,
  level: Level,
  sharedBy: Schema.NullOr(
    Schema.Struct({ userId: UserId, name: Schema.String })
  ),
  createdAt: Schema.DateTimeUtc,
  card: Schema.NullOr(Schema.Struct({ url: Schema.String })),
});
export type Grant = typeof Grant.Type;

export const GrantList = Schema.Struct({
  access: ObjectAccess,
  grants: Schema.Array(Grant),
});
export type GrantList = typeof GrantList.Type;

export const GRANTS_PATH = "/v1/access/grants";

export class AccessApi extends HttpApiGroup.make("access")
  .add(
    HttpApiEndpoint.post("share", GRANTS_PATH)
      .setPayload(ShareInput)
      .addSuccess(Grant)
      .addError(HttpApiError.BadRequest)
      .addError(HttpApiError.Forbidden)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.Conflict)
      .addError(RateLimited)
  )
  .add(
    HttpApiEndpoint.get("grants", GRANTS_PATH)
      .setUrlParams(GrantsQuery)
      .addSuccess(GrantList)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.del("revoke", `${GRANTS_PATH}/:id`)
      .setPath(Schema.Struct({ id: GrantId }))
      .addError(HttpApiError.Forbidden)
      .addError(HttpApiError.NotFound)
      .addError(RateLimited)
  )
  .middleware(Authentication) {}
