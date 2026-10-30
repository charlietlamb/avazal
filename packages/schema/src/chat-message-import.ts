import { Schema } from "effect";
import { ExternalId } from "./chat-ids";

export const MESSAGE_IMPORT_MAX = 1000;

export const MessageImportBatch = Schema.Struct({
  memberId: ExternalId,
  conversationId: ExternalId,
  messages: Schema.Array(Schema.Unknown).pipe(
    Schema.maxItems(MESSAGE_IMPORT_MAX)
  ),
  backfill: Schema.optional(
    Schema.Struct({
      hasMore: Schema.Boolean,
      takeOver: Schema.optional(Schema.Boolean),
    })
  ),
});
export type MessageImportBatch = typeof MessageImportBatch.Type;

export const MessageImported = Schema.Struct({
  applied: Schema.NonNegativeInt,
  skipped: Schema.NonNegativeInt,
  next: Schema.NullOr(ExternalId),
});
export type MessageImported = typeof MessageImported.Type;

export const ImportBackfill = Schema.Literal(
  "fresh",
  "partial",
  "claimed",
  "complete"
);
export type ImportBackfill = typeof ImportBackfill.Type;

export const ImportPlanConversation = Schema.Struct({
  conversationId: ExternalId,
  direct: Schema.Boolean,
  backfill: ImportBackfill,
  before: Schema.NullOr(ExternalId),
  latest: Schema.NullOr(ExternalId),
});
export type ImportPlanConversation = typeof ImportPlanConversation.Type;

export const ImportPlan = Schema.Struct({
  memberId: ExternalId,
  conversations: Schema.Array(ImportPlanConversation),
});
export type ImportPlan = typeof ImportPlan.Type;
