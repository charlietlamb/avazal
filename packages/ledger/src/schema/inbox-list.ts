import { Schema } from "effect";
import { InboxItem, Stage } from "./inbox";
import { Cursor, Page, PageLimit } from "./page";

export const InboxQuery = Schema.Struct({
  group: Stage,
  cursor: Schema.optional(Cursor),
  limit: PageLimit,
});
export type InboxQuery = typeof InboxQuery.Type;

export const InboxPage = Page(InboxItem);
export type InboxPage = typeof InboxPage.Type;

export const InboxCounts = Schema.Struct({
  needsYou: Schema.NonNegativeInt,
  waiting: Schema.NonNegativeInt,
  hidden: Schema.NonNegativeInt,
});
export type InboxCounts = typeof InboxCounts.Type;

export const InboxListed = Schema.Struct({
  ...InboxPage.fields,
  counts: InboxCounts,
});
export type InboxListed = typeof InboxListed.Type;
