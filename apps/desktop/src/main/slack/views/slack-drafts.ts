import { randomUUID } from "node:crypto";
import { ExternalId } from "@avazal/schema/chat/ids";
import { isBlankRichText } from "@avazal/schema/chat/messages/rich-text";
import {
  SLACK_DRAFTS_MAX,
  type SlackDraftItem,
} from "@avazal/schema/chat/messages/slack-drafts";
import type { SlackActionRequest } from "@avazal/schema/desktop/slack-actions";
import { messageBlocks } from "@avazal/slack/mapping/messages/post-params";
import { fromRichTextBlocks } from "@avazal/slack/mapping/rich-text/rich-text";
import { Clock, Duration, Effect, Option, Schema } from "effect";
import { ImportApi } from "../import/import-api";
import { snapshotTask } from "../import/sync/snapshot-sync";
import { SlackCallFailed, type SlackWebError } from "../transport/slack-errors";
import { SlackWeb } from "../transport/web-api";

type SetDraft = Extract<SlackActionRequest, { _tag: "SetDraft" }>;

const Destination = Schema.Struct({
  channel_id: Schema.optional(Schema.String),
  thread_ts: Schema.optional(Schema.String),
  broadcast: Schema.optional(Schema.Boolean),
  user_ids: Schema.optional(Schema.Array(Schema.String)),
});

const WireDraft = Schema.Struct({
  id: Schema.String,
  last_updated_ts: Schema.Union(Schema.String, Schema.Number),
  blocks: Schema.optionalWith(Schema.Array(Schema.Unknown), {
    default: () => [],
  }),
  file_ids: Schema.optionalWith(Schema.Array(Schema.String), {
    default: () => [],
  }),
  destinations: Schema.optionalWith(Schema.Array(Destination), {
    default: () => [],
  }),
  is_deleted: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  is_sent: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  date_scheduled: Schema.optionalWith(Schema.Number, { default: () => 0 }),
});
type WireDraft = typeof WireDraft.Type;

const DraftList = Schema.Struct({
  drafts: Schema.optionalWith(Schema.Array(WireDraft), { default: () => [] }),
  has_more: Schema.optionalWith(Schema.Boolean, { default: () => false }),
});
const Written = Schema.Struct({ draft: WireDraft });
const Acknowledged = Schema.Struct({});

interface DraftTarget {
  readonly channelId: string;
  readonly threadTs: string | null;
}

/* Only live, unscheduled drafts attached to one channel or thread map onto an Avazal draft. */
const draftTarget = (draft: WireDraft): DraftTarget | null => {
  const [destination, ...rest] = draft.destinations;
  if (
    draft.is_deleted ||
    draft.is_sent ||
    draft.date_scheduled > 0 ||
    destination?.channel_id === undefined ||
    rest.length > 0
  ) {
    return null;
  }
  return {
    channelId: destination.channel_id,
    threadTs: destination.thread_ts ?? null,
  };
};

const updatedMs = (draft: WireDraft) =>
  Math.round(Number(draft.last_updated_ts) * 1000);

/* Slack wants the draft's last update in milliseconds; rounding down reads as stale. */
const clientUpdatedTs = (draft: WireDraft) =>
  String(Math.ceil(Number(draft.last_updated_ts) * 1000));

/* drafts.list has no cursor (deleted drafts stay listed), so one page must be everything. */
const listDrafts = (teamId: string) =>
  Effect.flatMap(SlackWeb, (web) =>
    web.call(
      teamId,
      "drafts.list",
      { limit: String(SLACK_DRAFTS_MAX) },
      DraftList
    )
  ).pipe(
    Effect.flatMap(({ drafts, has_more }) =>
      has_more
        ? Effect.fail(
            new SlackCallFailed({
              method: "drafts.list",
              error: "too_many_drafts",
              transient: false,
            })
          )
        : Effect.succeed(drafts)
    )
  );

const toItem = (draft: WireDraft): SlackDraftItem[] => {
  const target = draftTarget(draft);
  if (target === null) {
    return [];
  }
  return Option.match(fromRichTextBlocks(draft.blocks), {
    onNone: () => [],
    onSome: (content) => [
      {
        conversationId: ExternalId.make(target.channelId),
        threadRootId:
          target.threadTs === null ? null : ExternalId.make(target.threadTs),
        content,
        updatedAt: new Date(updatedMs(draft)),
      },
    ],
  });
};

const slackDrafts = (teamId: string) =>
  Effect.gen(function* () {
    const readAt = new Date(yield* Clock.currentTimeMillis);
    const drafts = yield* listDrafts(teamId);
    return { readAt, drafts: drafts.flatMap(toItem) };
  }).pipe(Effect.withSpan("SlackDrafts.read"));

export const slackDraftsTask = snapshotTask({
  name: "drafts",
  every: Duration.minutes(15),
  read: slackDrafts,
  push: (workspaceId, memberId, { readAt, drafts }) =>
    Effect.flatMap(ImportApi, (api) =>
      api.importDrafts(workspaceId, {
        memberId: ExternalId.make(memberId),
        readAt,
        drafts,
      })
    ),
});

const failedWith = (codes: ReadonlySet<string>) => (error: SlackWebError) =>
  error._tag === "SlackCallFailed" && codes.has(error.error);

/* Another client can create, edit or delete the same draft between our list and write. */
const RACED = new Set([
  "attached_draft_exists",
  "draft_has_conflict",
  "draft_update_invalid",
]);
const ALREADY_GONE = new Set(["draft_delete_invalid"]);

const writeOnce = (teamId: string, request: SetDraft) =>
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const current = (yield* listDrafts(teamId)).find((draft) => {
      const target = draftTarget(draft);
      return (
        target !== null &&
        target.channelId === request.conversationId &&
        target.threadTs === request.threadRootId
      );
    });
    if (request.content === null || isBlankRichText(request.content)) {
      if (current === undefined) {
        return;
      }
      yield* web
        .call(
          teamId,
          "drafts.delete",
          {
            draft_id: current.id,
            client_last_updated_ts: clientUpdatedTs(current),
          },
          Acknowledged
        )
        .pipe(Effect.catchIf(failedWith(ALREADY_GONE), () => Effect.void));
      return;
    }
    const blocks = JSON.stringify(messageBlocks(request.content));
    if (current === undefined) {
      yield* web.call(
        teamId,
        "drafts.create",
        {
          blocks,
          client_msg_id: randomUUID(),
          destinations: JSON.stringify([
            request.threadRootId === null
              ? { channel_id: request.conversationId }
              : {
                  channel_id: request.conversationId,
                  thread_ts: request.threadRootId,
                  broadcast: false,
                },
          ]),
          file_ids: "[]",
          is_from_composer: "false",
        },
        Written
      );
      return;
    }
    /* Keep Slack's destination (including broadcast) and any attached files. */
    yield* web.call(
      teamId,
      "drafts.update",
      {
        draft_id: current.id,
        client_last_updated_ts: clientUpdatedTs(current),
        blocks,
        destinations: JSON.stringify(current.destinations),
        file_ids: JSON.stringify(current.file_ids),
        is_from_composer: "false",
      },
      Written
    );
  });

export const writeDraft = (teamId: string, request: SetDraft) =>
  writeOnce(teamId, request).pipe(
    Effect.retry({ times: 1, while: failedWith(RACED) }),
    Effect.withSpan("SlackDrafts.write")
  );
