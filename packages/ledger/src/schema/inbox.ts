import { Schema } from "effect";
import { SourceKind } from "../sources/source-kind";
import { ActorKey } from "./envelope";
import { AskId, PersonId, WorkId } from "./ids";
import { LedgerEvent } from "./ledger-event";
import { Text } from "./text";
import { WorkHeadline } from "./work";

export const AskKind = Schema.Literal("reply", "decide");
export type AskKind = typeof AskKind.Type;

export const AskReason = Schema.Literal("mention", "thread", "review");
export type AskReason = typeof AskReason.Type;

export const Stage = Schema.Literal("needsYou", "waiting", "done");
export type Stage = typeof Stage.Type;

export const ShownAs = Schema.Literal("decide", "tell", "reply");
export type ShownAs = typeof ShownAs.Type;

export const Resolution = Schema.Literal("answered", "teammate", "withdrawn");
export type Resolution = typeof Resolution.Type;

export const News = Schema.Literal("live", "rollingOut", "wontShip");
export type News = typeof News.Type;

export const Exit = Schema.Literal(
  "reply",
  "replyOrShip",
  "comesBack",
  "tell",
  "review"
);
export type Exit = typeof Exit.Type;

export const AskActor = Schema.Struct({
  actor: ActorKey,
  person: Schema.optional(PersonId),
});
export type AskActor = typeof AskActor.Type;

export const AskChain = Schema.Struct({
  id: WorkId,
  key: WorkHeadline.fields.key,
  title: WorkHeadline.fields.title,
});
export type AskChain = typeof AskChain.Type;

export const Place = Schema.Struct({ source: SourceKind, name: Text(300) });
export type Place = typeof Place.Type;

export const Cause = Schema.Union(
  Schema.TaggedStruct("asked", { event: LedgerEvent }),
  Schema.TaggedStruct("resolved", { event: LedgerEvent, by: Resolution }),
  Schema.TaggedStruct("finished", { event: LedgerEvent, news: News }),
  Schema.TaggedStruct("reopened", { event: LedgerEvent }),
  Schema.TaggedStruct("unlinked", { from: AskChain })
);
export type Cause = typeof Cause.Type;

export const AskView = Schema.Struct({
  ask: AskId,
  kind: AskKind,
  reason: AskReason,
  stage: Stage,
  shownAs: Schema.optional(ShownAs),
  title: Text(300),
  asker: AskActor,
  cause: Schema.optional(Cause),
  lastAskedAt: Schema.DateTimeUtc,
});
export type AskView = typeof AskView.Type;

export const InboxItem = Schema.Struct({
  ...AskView.fields,
  place: Place,
  chain: Schema.optional(AskChain),
  exit: Schema.optional(Exit),
  openUrl: Schema.optional(Text(2048)),
  unread: Schema.Boolean,
});
export type InboxItem = typeof InboxItem.Type;

export const WaitingRow = Schema.Struct({
  ...AskView.fields,
  addressee: AskActor,
});
export type WaitingRow = typeof WaitingRow.Type;
