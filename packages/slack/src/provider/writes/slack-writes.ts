import {
  type ChatWriteError,
  OutcomeUnknown,
  Rejected,
} from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type {
  SendRequest,
  SentMessage,
} from "@avazal/chat/ports/chat-provider-types";
import type { PostingPlan } from "@avazal/schema/agents/identity-posting";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { Transient } from "@avazal/schema/providers/errors";
import { type HttpClient, HttpClientRequest } from "@effect/platform";
import { Clock, Effect, Option, Ref, Schedule, Schema } from "effect";
import { messageChanges } from "../../mapping/history/from-history";
import {
  identityParams,
  messageBlocks,
  messageParams,
  threadParams,
  unfurlParams,
} from "../../mapping/messages/post-params";
import { fallbackText } from "../../mapping/mrkdwn/fallback-text";
import type { SlackFile } from "../../schemas/messages/file";
import { SlackMessage } from "../../schemas/messages/message";
import {
  CompletedUpload,
  Empty,
  FileInfo,
  PostedMessage,
  UpdatedMessage,
  UploadTarget,
} from "../../schemas/responses";
import { REQUEST_TIMEOUT, type SessionCall } from "../../transport/wire";
import { makeScheduled } from "./slack-scheduled";

const decodeSent = Schema.decodeUnknownOption(SlackMessage);

const SHARE_LOOKUPS = 24;
const SHARE_DELAY = "100 millis";

export interface WriteDeps {
  readonly call: SessionCall<ChatWriteError>;
  readonly http: HttpClient.HttpClient;
  readonly plan?: PostingPlan | undefined;
  readonly titles: Ref.Ref<ReadonlyMap<string, string>>;
}

type LocalMessage = Pick<SlackMessage, "ts" | "user"> &
  Partial<Pick<SlackMessage, "files" | "upload" | "thread_ts">> & {
    readonly content: RichText;
  };

const localMessage = ({ content, ...fields }: LocalMessage): SlackMessage => ({
  type: "message",
  text: fallbackText(content),
  blocks: messageBlocks(content),
  attachments: [],
  files: [],
  reactions: [],
  ...fields,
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
  | "send"
  | "sentMessage"
  | "edit"
  | "schedule"
  | "scheduled"
  | "unschedule"
  | "upload"
> &
  Required<Pick<ChatSession, "uploadTarget" | "ephemeral">> => {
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
      const files = [
        located.file,
        ...(yield* Effect.forEach(rest, info, { concurrency: "unbounded" })),
      ];
      const { ts } = located;
      const message = localMessage({
        ts,
        user: self,
        content: request.content,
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
              client_msg_id: request.clientMessageId,
              ...messageParams(request.content, deps.plan),
              ...threadParams(request),
              ...unfurlParams(request),
              ...identityParams(deps.plan),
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

  const sentMessage = (conversationId: ExternalId, raw: unknown) =>
    Option.match(decodeSent(raw), {
      onNone: () =>
        Effect.fail(
          new Rejected({ reason: "Slack's copy of the message can't be read" })
        ),
      onSome: (message) =>
        Effect.succeed<SentMessage>({
          messageId: ExternalId.make(message.ts),
          changes: messageChanges(conversationId, message),
        }),
    }).pipe(
      Effect.withSpan("SlackWrites.sentMessage", {
        attributes: { conversationId },
      })
    );

  const edit = (
    conversationId: ExternalId,
    messageId: ExternalId,
    content: RichText
  ) =>
    Effect.gen(function* () {
      const params = {
        ...messageParams(content, deps.plan),
        ...identityParams(deps.plan),
      };
      const { result, self } = yield* call(
        "chat.update",
        { channel: conversationId, ts: messageId, ...params },
        UpdatedMessage
      );
      const returned =
        result.message === undefined
          ? localMessage({ ts: messageId, user: self, content })
          : { ...result.message, ts: messageId };
      const message =
        returned.edited === undefined
          ? { ...returned, edited: { user: self, ts: yield* nowTs } }
          : returned;
      return messageChanges(conversationId, message);
    });

  const target = (
    name: string,
    length: number,
    snippetType: string | undefined
  ) =>
    Effect.map(
      call(
        "files.getUploadURLExternal",
        { filename: name, length, snippet_type: snippetType },
        UploadTarget
      ),
      ({ result }) => result
    );

  const uploadTarget: NonNullable<ChatSession["uploadTarget"]> = (request) =>
    Effect.map(target(request.name, request.length, undefined), (result) => ({
      fileId: ExternalId.make(result.file_id),
      uploadUrl: result.upload_url,
    }));

  const upload: ChatSession["upload"] = (request) =>
    Effect.gen(function* () {
      const result = yield* target(
        request.name,
        request.bytes.byteLength,
        request.snippetType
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
          ),
          Effect.timeoutFail({
            duration: REQUEST_TIMEOUT,
            onTimeout: () =>
              new Transient({ reason: "slack upload timed out" }),
          })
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

  const ephemeral = (
    conversationId: ExternalId,
    memberId: ExternalId,
    content: RichText,
    threadRootId?: ExternalId
  ) =>
    call(
      "chat.postEphemeral",
      {
        channel: conversationId,
        user: memberId,
        thread_ts: threadRootId,
        ...messageParams(content),
      },
      Empty
    ).pipe(Effect.asVoid);

  return {
    send,
    ephemeral,
    sentMessage,
    edit,
    upload,
    uploadTarget,
    ...makeScheduled(call),
  };
};
