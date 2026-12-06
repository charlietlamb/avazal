import { Schema } from "effect";
import { AskId } from "./ids";
import { InboxItem } from "./inbox";
import { LedgerEvent } from "./ledger-event";
import { Text } from "./text";

export const MAX_THREAD_EVENTS = 100;

export const MAX_THREAD_FILES = 100;

export const InboxRef = Schema.Struct({ ask: AskId });
export type InboxRef = typeof InboxRef.Type;

export const InboxFile = Schema.Struct({
  name: Text(300),
  link: Schema.optional(Text(2048)),
});
export type InboxFile = typeof InboxFile.Type;

export const InboxDetail = Schema.Struct({
  item: InboxItem,
  thread: Schema.Array(LedgerEvent).pipe(Schema.maxItems(MAX_THREAD_EVENTS)),
  files: Schema.Array(InboxFile).pipe(Schema.maxItems(MAX_THREAD_FILES)),
});
export type InboxDetail = typeof InboxDetail.Type;
