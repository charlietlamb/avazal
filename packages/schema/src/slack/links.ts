import { IsoDay } from "@avazal/contracts/time/iso-day";
import { Schema } from "effect";
import { MessageBlocks } from "./blocks";

export const SharedLink = Schema.Struct({
  domain: Schema.String,
  url: Schema.String,
});
export type SharedLink = typeof SharedLink.Type;

export const LinksShared = Schema.Struct({
  channel: Schema.String,
  user: Schema.optional(Schema.String),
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

export const UnfurlLine = Schema.Struct({
  title: Schema.String,
  owner: Schema.optional(Schema.String),
  due: Schema.optional(IsoDay),
});
export type UnfurlLine = typeof UnfurlLine.Type;

export const UnfurlContent = Schema.Union(
  Schema.TaggedStruct("List", {
    title: Schema.String,
    conversationName: Schema.String,
    open: Schema.NonNegativeInt,
    done: Schema.NonNegativeInt,
    top: Schema.Array(UnfurlLine).pipe(Schema.maxItems(3)),
  }),
  Schema.TaggedStruct("Item", {
    title: Schema.String,
    listTitle: Schema.String,
    owner: Schema.optional(Schema.String),
    status: Schema.String,
    due: Schema.optional(IsoDay),
  })
);
export type UnfurlContent = typeof UnfurlContent.Type;

export const UnfurlSubject = Schema.Struct({
  url: Schema.String,
  sharerName: Schema.optional(Schema.String),
  workspaceName: Schema.String,
  content: UnfurlContent,
});
export type UnfurlSubject = typeof UnfurlSubject.Type;

export const UnfurlView = Schema.Literal("full", "private_source", "generic");
export type UnfurlView = typeof UnfurlView.Type;
