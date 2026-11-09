import { ExternalId } from "@avazal/schema/chat/ids";
import type { LaterState } from "@avazal/schema/chat/messages/saved";
import {
  SLACK_SAVED_MAX,
  type SlackSavedItem,
} from "@avazal/schema/chat/messages/slack-saved";
import { paged } from "@avazal/slack/schemas/responses";
import { nextCursor } from "@avazal/slack/transport/cursor-stream";
import { Duration, Effect, Option, Schema } from "effect";
import { ImportApi } from "../import/import-api";
import { snapshotTask } from "../import/sync/snapshot-sync";
import { SlackCallFailed } from "../transport/slack-errors";
import { collectPages } from "../transport/slack-pages";
import { SlackWeb } from "../transport/web-api";

const PAGE_SIZE = 50;
const MAX_PAGES = SLACK_SAVED_MAX / PAGE_SIZE;
/* No single filter lists everything: completed and archived items only appear under their own. */
const FILTERS = ["saved", "completed", "archived"] as const;

export const WireSaved = Schema.Struct({
  item_id: Schema.String,
  item_type: Schema.String,
  ts: Schema.optional(Schema.String),
  state: Schema.optional(Schema.String),
  is_archived: Schema.optional(Schema.Boolean),
  date_due: Schema.optionalWith(Schema.Number, { default: () => 0 }),
  date_created: Schema.optionalWith(Schema.Number, { default: () => 0 }),
});
export type WireSaved = typeof WireSaved.Type;

const SavedPage = Schema.Struct({
  saved_items: Schema.optionalWith(Schema.Array(WireSaved), {
    default: () => [],
  }),
  ...paged,
});

export const savedState = (item: WireSaved): LaterState => {
  if (item.is_archived === true || item.state === "archived") {
    return "archived";
  }
  return item.state === "completed" ? "completed" : "in_progress";
};

/* Slack sets date_due to 1 on archived items; only a real time is a reminder. */
const savedRemindAt = (item: WireSaved) =>
  item.date_due > 1 ? new Date(item.date_due * 1000) : null;

const toItem = (item: WireSaved): SlackSavedItem[] =>
  item.item_type === "message" && item.ts !== undefined
    ? [
        {
          conversationId: ExternalId.make(item.item_id),
          messageId: ExternalId.make(item.ts),
          state: savedState(item),
          remindAt: savedRemindAt(item),
          savedAt: new Date(item.date_created * 1000),
        },
      ]
    : [];

const listFilter = (teamId: string, filter: string) =>
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const { items, complete } = yield* collectPages(
      Option.none(),
      (cursor) =>
        Effect.map(
          web.call(
            teamId,
            "saved.list",
            {
              limit: String(PAGE_SIZE),
              filter,
              ...Option.match(cursor, {
                onNone: () => ({}),
                onSome: (next) => ({ cursor: next }),
              }),
            },
            SavedPage
          ),
          (page) => ({ items: page.saved_items, next: nextCursor(page) })
        ),
      MAX_PAGES
    );
    if (!complete) {
      return yield* new SlackCallFailed({
        method: "saved.list",
        error: "too_many_saved_items",
        transient: false,
      });
    }
    return items;
  });

const slackSaved = (teamId: string) =>
  Effect.forEach(FILTERS, (filter) => listFilter(teamId, filter)).pipe(
    Effect.map((lists) => {
      const unique = new Map(
        lists
          .flat()
          .flatMap(toItem)
          .map((item) => [`${item.conversationId}:${item.messageId}`, item])
      );
      return [...unique.values()];
    }),
    Effect.withSpan("SlackSaved.read")
  );

export const slackSavedTask = snapshotTask({
  name: "savedItems",
  every: Duration.minutes(15),
  read: slackSaved,
  push: (workspaceId, memberId, items) =>
    Effect.flatMap(ImportApi, (api) =>
      api.importSaved(workspaceId, {
        memberId: ExternalId.make(memberId),
        items,
      })
    ),
});
