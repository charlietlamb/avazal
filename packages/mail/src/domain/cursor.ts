import { Schema } from "effect";

export const GmailCursor = Schema.TaggedStruct("Gmail", {
  historyId: Schema.BigInt,
});

export const SandboxCursor = Schema.TaggedStruct("Sandbox", {
  historyId: Schema.BigInt,
});

export const SyncCursor = Schema.Union(GmailCursor, SandboxCursor);
export type SyncCursor = typeof SyncCursor.Type;
