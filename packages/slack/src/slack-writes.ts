import type {
  ChatSession,
  ScheduledSend,
  SendRequest,
  SentMessage,
} from "@avazal/chat/chat-provider";
import {
  type ChatWriteError,
  OutcomeUnknown,
  Rejected,
} from "@avazal/chat/errors";
import { Transient } from "@avazal/google-sync/errors";
import { ExternalId } from "@avazal/schema/chat-ids";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { type HttpClient, HttpClientRequest } from "@effect/platform";
import { Clock, Effect, Option, Ref, Schedule, Schema, Stream } from "effect";
import { fallbackText } from "./mapping/fallback-text";
import { messageChanges } from "./mapping/from-history";
import { mrkdwnToRichText } from "./mapping/mrkdwn";
import { toRichTextBlock } from "./mapping/to-rich-text-block";
import type { SlackFile } from "./schemas/file";
import { SlackMessage } from "./schemas/message";
import {
  CompletedUpload,
  Empty,
  FileInfo,
  PostedMessage,
  ScheduledList,
  ScheduledPost,
  UpdatedMessage,
  UploadTarget,
} from "./schemas/responses";
import type { SlackMethod } from "./tiers";
import { nextCursor, type Params, type WireError } from "./wire";

const decodeMessage = Schema.decodeUnknownSync(SlackMessage);

const SHARE_LOOKUPS = 6;
const SHARE_DELAY = "400 millis";
const SCHEDULED_PAGE = 100;

type WriteCall = <A, I>(
  method: SlackMethod,
  params: Params,
  schema: Schema.Schema<A, I>
) => Effect.Effect<
  { readonly result: A; readonly self: ExternalId },
  ChatWriteError
>;

export interface WriteDeps {
  readonly call: WriteCall;
  readonly http: HttpClient.HttpClient;
  readonly titles: Ref.Ref<ReadonlyMap<string, string>>;
}

const REASONS: Readonly<Record<string, string>> = {
  not_in_channel: "You're not in this conversation in Slack",
  channel_not_found: "This conversation no longer exists in Slack",
  message_not_found: "This message no longer exists in Slack",
  is_archived: "This channel is archived",
  restricted_action: "Your Slack workspace doesn't allow this",
  restricted_action_read_only_channel: "Only some people can post here",
  restricted_action_thread_only_channel: "Replies are turned off here",
  cant_update_message: "You can't edit this message",
  cant_delete_message: "You can't delete this message",
  edit_window_closed: "It's too late to edit this message",
  msg_too_long: "This message is too long",
  too_many_attachments: "Too many files on one message",
  too_many_pins: "This conversation has too many pins",
  time_in_past: "Pick a time in the future",
  time_too_far: "Pick a time within 120 days",
  invalid_scheduled_message_id:
    "This scheduled message was already sent or deleted",
  bad_image: "Slack could not read this image. Choose another PNG, JPEG or GIF",
  too_large: "Choose an image no larger than 1024 pixels",
  too_many_frames: "Choose a still image or a shorter GIF",
  missing_scope: "Avazal needs more Slack permissions. Reconnect Slack",
  file_not_found: "This file is no longer available",
  name_taken: "That name is already taken",
  invalid_name: "Use lowercase letters, numbers, hyphens and underscores",
  invalid_name_specials:
    "Use lowercase letters, numbers, hyphens and underscores",
  invalid_name_required: "Give it a name",
  invalid_name_maxlength: "Names can be up to 80 characters",
  cant_archive_general: "The general channel can't be archived",
  cant_leave_general: "Everyone stays in the general channel",
  cant_kick_from_general: "Everyone stays in the general channel",
  cant_kick_self: "Leave the channel instead",
  cant_invite_self: "You're already here",
  not_authorized: "Your Slack role doesn't allow this",
  user_is_restricted: "Guests can't do this",
  method_not_supported_for_channel_type:
    "This conversation doesn't support that",
  channel_is_archived: "This channel is archived",
  not_allowed: "Your Slack plan doesn't include this",
  not_allowed_token_type: "Your Slack plan doesn't include this",
  feature_not_enabled: "This Slack feature is off for your workspace",
  team_not_allowed: "Your Slack plan doesn't include this",
  paid_teams_only: "Your Slack plan doesn't include this",
  unknown_method: "Slack doesn't offer this to Avazal yet",
  not_found: "This is no longer available in Slack",
  list_not_found: "This list is no longer available",
  canvas_not_found: "This canvas is no longer available",
  invalid_link: "Use a full link starting with https://",
  bookmark_not_found: "This bookmark no longer exists",
  too_many_bookmarks: "This conversation has too many bookmarks",
  access_denied: "You don't have access to this in Slack",
  no_permission: "You don't have permission to do this in Slack",
  team_access_not_granted: "Avazal doesn't have access to this Slack workspace",
  org_login_required: "Your Slack workspace is being migrated. Try again later",
};

export const mapWriteError = (error: WireError): ChatWriteError =>
  error._tag === "SlackApiError"
    ? new Rejected({ reason: REASONS[error.error] ?? error.error })
    : error;

const messageParams = (content: RichText) => ({
  text: fallbackText(content),
  blocks:
    content.blocks.length === 0
      ? undefined
      : JSON.stringify([toRichTextBlock(content)]),
});

const threadParams = (request: SendRequest) => ({
  thread_ts: request.threadRootId,
  reply_broadcast:
    request.threadRootId !== undefined && request.broadcast ? true : undefined,
});

const nowTs = Effect.map(Clock.currentTimeMillis, (millis) =>
  (millis / 1000).toFixed(6)
);

const shareTs = (
  file: SlackFile,
  conversationId: ExternalId,
  threadRootId: ExternalId | undefined
) =>
  Option.fromNullable(
    [
      ...(file.shares?.public?.[conversationId] ?? []),
      ...(file.shares?.private?.[conversationId] ?? []),
    ]
      .filter((share) =>
        threadRootId === undefined
          ? share.thread_ts === undefined || share.thread_ts === share.ts
          : share.thread_ts === threadRootId
      )
      .map((share) => share.ts)
      .sort()
      .at(-1)
  );

export const makeWrites = (
  deps: WriteDeps
): Pick<
  ChatSession,
  "send" | "edit" | "schedule" | "scheduled" | "unschedule" | "upload"
> => {
  const { call } = deps;

  const info = (file: ExternalId) =>
    Effect.map(
      call("files.info", { file }, FileInfo),
      ({ result }) => result.file
    );

  const postedShare = (
    conversationId: ExternalId,
    request: SendRequest,
    self: ExternalId,
    fileIds: readonly [ExternalId, ...ExternalId[]]
  ): Effect.Effect<SentMessage, OutcomeUnknown> =>
    Effect.gen(function* () {
      const [first, ...rest] = fileIds;
      const located = yield* Effect.gen(function* () {
        const file = yield* info(first);
        const share = shareTs(file, conversationId, request.threadRootId);
        if (Option.isNone(share)) {
          return yield* new Transient({ reason: "file share not visible yet" });
        }
        return { file, ts: share.value };
      }).pipe(
        Effect.retry({
          schedule: Schedule.spaced(SHARE_DELAY),
          times: SHARE_LOOKUPS,
          while: (error) => error._tag === "Transient",
        })
      );
      const files = [located.file, ...(yield* Effect.forEach(rest, info))];
      const { ts } = located;
      const params = messageParams(request.content);
      const message = decodeMessage({
        type: "message",
        ts,
        user: self,
        text: params.text,
        blocks: params.blocks === undefined ? [] : JSON.parse(params.blocks),
        files,
        upload: true,
        ...(request.threadRootId === undefined
          ? {}
          : { thread_ts: request.threadRootId }),
      });
      return {
        messageId: ExternalId.make(ts),
        changes: messageChanges(conversationId, message),
      };
    }).pipe(
      Effect.mapError(
        () =>
          new OutcomeUnknown({
            reason: "Slack posted the files but has not shown the message yet",
          })
      )
    );

  const sharedFiles = (
    conversationId: ExternalId,
    request: SendRequest,
    fileIds: readonly [ExternalId, ...ExternalId[]]
  ): Effect.Effect<SentMessage, ChatWriteError> =>
    Effect.gen(function* () {
      const titles = yield* Ref.get(deps.titles);
      const { self } = yield* call(
        "files.completeUploadExternal",
        {
          files: JSON.stringify(
            fileIds.map((id) => {
              const title = titles.get(id);
              return title === undefined ? { id } : { id, title };
            })
          ),
          channel_id: conversationId,
          thread_ts: request.threadRootId,
          blocks: messageParams(request.content).blocks,
        },
        CompletedUpload
      );
      yield* Ref.update(deps.titles, (known) => {
        const next = new Map(known);
        for (const id of fileIds) {
          next.delete(id);
        }
        return next;
      });
      return yield* postedShare(conversationId, request, self, fileIds);
    });

  const send = (conversationId: ExternalId, request: SendRequest) => {
    const [first, ...rest] = request.fileIds;
    return first === undefined
      ? Effect.map(
          call(
            "chat.postMessage",
            {
              channel: conversationId,
              ...messageParams(request.content),
              ...threadParams(request),
            },
            PostedMessage
          ),
          ({ result }): SentMessage => ({
            messageId: ExternalId.make(result.ts),
            changes: messageChanges(conversationId, result.message),
          })
        )
      : sharedFiles(conversationId, request, [first, ...rest]);
  };

  const edit = (
    conversationId: ExternalId,
    messageId: ExternalId,
    content: RichText
  ) =>
    Effect.gen(function* () {
      const params = messageParams(content);
      const { result, self } = yield* call(
        "chat.update",
        { channel: conversationId, ts: messageId, ...params },
        UpdatedMessage
      );
      const returned =
        result.message ??
        decodeMessage({
          type: "message",
          ts: messageId,
          user: self,
          text: params.text,
          blocks: params.blocks === undefined ? [] : JSON.parse(params.blocks),
        });
      const message =
        returned.edited === undefined
          ? { ...returned, edited: { user: self, ts: yield* nowTs } }
          : returned;
      return messageChanges(conversationId, message);
    });

  const schedule: ChatSession["schedule"] = (conversationId, request) =>
    Effect.gen(function* () {
      if (request.fileIds.length > 0) {
        return yield* new Rejected({ reason: "files cannot be scheduled" });
      }
      const { result } = yield* call(
        "chat.scheduleMessage",
        {
          channel: conversationId,
          post_at: Math.floor(request.sendAt.getTime() / 1000),
          ...messageParams(request.content),
          ...threadParams(request),
        },
        ScheduledPost
      );
      return {
        id: ExternalId.make(result.scheduled_message_id),
        conversationId,
        threadRootId: request.threadRootId ?? null,
        sendAt: new Date(result.post_at * 1000),
        content: request.content,
      } satisfies ScheduledSend;
    });

  const scheduled = () =>
    Effect.gen(function* () {
      const seen = new Set<string>();
      const pages = Stream.paginateEffect(Option.none<string>(), (cursor) =>
        Effect.gen(function* () {
          const { result } = yield* call(
            "chat.scheduledMessages.list",
            { limit: SCHEDULED_PAGE, cursor: Option.getOrUndefined(cursor) },
            ScheduledList
          );
          const next = nextCursor(result);
          if (Option.isSome(next)) {
            if (seen.has(next.value)) {
              return yield* new Transient({
                reason: "Slack repeated a scheduled messages cursor",
              });
            }
            seen.add(next.value);
          }
          return [result.scheduled_messages, Option.map(next, Option.some)];
        })
      );
      const entries = yield* pages.pipe(
        Stream.mapConcat((page) => page),
        Stream.runFold(new Map<string, ScheduledSend>(), (all, entry) =>
          all.set(entry.id, {
            id: ExternalId.make(entry.id),
            conversationId: ExternalId.make(entry.channel_id),
            threadRootId: null,
            sendAt: new Date(entry.post_at * 1000),
            content: mrkdwnToRichText(entry.text),
          })
        )
      );
      return [...entries.values()];
    }).pipe(Effect.withSpan("SlackWrites.scheduled"));

  const unschedule = (conversationId: ExternalId, scheduledId: ExternalId) =>
    Effect.asVoid(
      call(
        "chat.deleteScheduledMessage",
        { channel: conversationId, scheduled_message_id: scheduledId },
        Empty
      )
    );

  const upload: ChatSession["upload"] = (request) =>
    Effect.gen(function* () {
      const { result } = yield* call(
        "files.getUploadURLExternal",
        {
          filename: request.name,
          length: request.bytes.byteLength,
          snippet_type: request.snippetType,
        },
        UploadTarget
      );
      const response = yield* deps.http
        .execute(
          HttpClientRequest.post(result.upload_url).pipe(
            HttpClientRequest.bodyUint8Array(request.bytes, request.mimeType)
          )
        )
        .pipe(
          Effect.mapError(
            () => new Transient({ reason: "slack upload unreachable" })
          )
        );
      if (response.status >= 300) {
        return yield* new Transient({
          reason: `slack upload ${response.status}`,
        });
      }
      const { title } = request;
      if (title !== undefined) {
        yield* Ref.update(deps.titles, (known) => {
          const next = new Map(known);
          next.set(result.file_id, title);
          while (next.size > 256) {
            const oldest = next.keys().next().value;
            if (oldest === undefined) {
              break;
            }
            next.delete(oldest);
          }
          return next;
        });
      }
      return ExternalId.make(result.file_id);
    });

  return { send, edit, schedule, scheduled, unschedule, upload };
};
