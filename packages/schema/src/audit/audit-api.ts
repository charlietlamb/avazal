import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../principal";
import { InvalidCursor, Page } from "../public/page";
import { AuditEntry, AuditKind } from "./audit-event";

export const AuditQuery = Schema.Struct({
  limit: Schema.optional(
    Schema.NumberFromString.pipe(Schema.int(), Schema.between(1, 100))
  ),
  cursor: Schema.optional(Schema.String.pipe(Schema.maxLength(2048))),
  kind: Schema.optional(AuditKind),
  actorUserId: Schema.optional(Schema.String.pipe(Schema.maxLength(256))),
  since: Schema.optional(Schema.Date),
  until: Schema.optional(Schema.Date),
});
export type AuditQuery = typeof AuditQuery.Type;

export class AuditApi extends HttpApiGroup.make("audit")
  .add(
    HttpApiEndpoint.get("list", "/v1/settings/audit")
      .setUrlParams(AuditQuery)
      .addSuccess(Page(AuditEntry))
      .addError(InvalidCursor)
      .addError(HttpApiError.Forbidden)
  )
  .middleware(Authentication) {}
