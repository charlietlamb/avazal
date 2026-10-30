import { Schema } from "effect";
import { ExternalId } from "./chat-ids";

export const MESSAGE_IMPORT_MAX = 1000;

// A page of raw Slack `conversations.history` messages, fetched by the desktop
// through the web session. Messages stay opaque here; the chat-sync service
// decodes them against the Slack message schema.
export const MessageImportBatch = Schema.Struct({
  memberId: ExternalId,
  conversationId: ExternalId,
  messages: Schema.Array(Schema.Unknown).pipe(
    Schema.maxItems(MESSAGE_IMPORT_MAX)
  ),
});
export type MessageImportBatch = typeof MessageImportBatch.Type;

export const MessageImported = Schema.Struct({
  applied: Schema.NonNegativeInt,
  skipped: Schema.NonNegativeInt,
});
export type MessageImported = typeof MessageImported.Type;
