import { Schema } from "effect";

const GmailCursor = Schema.TaggedStruct("Gmail", {
  historyId: Schema.BigInt,
});

const SandboxCursor = Schema.TaggedStruct("Sandbox", {
  historyId: Schema.BigInt,
});

export const SyncCursor = Schema.Union(GmailCursor, SandboxCursor);
export type SyncCursor = typeof SyncCursor.Type;

export const cursorAfter = (
  next: SyncCursor,
  current: SyncCursor | undefined
) => current === undefined || next.historyId > current.historyId;
