import { Schema } from "effect";

export const GmailCursor = Schema.TaggedStruct("Gmail", {
  historyId: Schema.BigInt,
});

export const SyncCursor = Schema.Union(GmailCursor);
export type SyncCursor = typeof SyncCursor.Type;
