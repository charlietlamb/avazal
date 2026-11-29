import { Schema } from "effect";
import { MessageBlocks } from "./blocks";

export const SharedLink = Schema.Struct({
  domain: Schema.String,
  url: Schema.String,
});
export type SharedLink = typeof SharedLink.Type;

export const LinksShared = Schema.Struct({
  channel: Schema.String,
  messageTs: Schema.propertySignature(Schema.String).pipe(
    Schema.fromKey("message_ts")
  ),
  unfurlId: Schema.optional(Schema.String).pipe(Schema.fromKey("unfurl_id")),
  source: Schema.optional(Schema.String),
  links: Schema.Array(SharedLink),
});
export type LinksShared = typeof LinksShared.Type;

export const Unfurls = Schema.Record({
  key: Schema.String,
  value: Schema.Struct({ blocks: MessageBlocks }),
});
export type Unfurls = typeof Unfurls.Type;
