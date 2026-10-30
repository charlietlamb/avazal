import { ChatWrites, type UploadInput } from "@avazal/chat-sync/chat-writes";
import {
  ChatRejected,
  type ForwardRequest,
  type MessageActionRequest,
  ScheduledMessage,
  ScheduleMessageRequest,
  type SendMessageRequest,
} from "@avazal/schema/chat-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { OperationHeaders } from "@avazal/schema/chat-operation-result";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { CurrentMember } from "@avazal/schema/principal";
import type { Multipart } from "@effect/platform";
import { Effect, Schema, Stream } from "effect";
import { answeredIn } from "./answered";
import { journaled } from "./operation";

interface MessagePath {
  readonly path: {
    readonly conversationId: ConversationId;
    readonly messageId: ExternalId;
  };
}

interface ConversationPath {
  readonly path: { readonly conversationId: ConversationId };
}

interface WorkspacePath {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
}

const answered = answeredIn("ChatWriteApi");

const writes = Effect.zip(ChatWrites, CurrentMember);

export const chatSend = ({
  path,
  payload,
}: ConversationPath & { readonly payload: SendMessageRequest }) =>
  answered(
    "send",
    Effect.flatMap(writes, ([chat, session]) =>
      chat.send(session, path.conversationId, payload)
    )
  ).pipe(Effect.annotateLogs({ conversationId: path.conversationId }));

export const chatEdit = ({
  path,
  payload,
}: MessagePath & { readonly payload: { readonly content: RichText } }) =>
  answered(
    "edit",
    Effect.flatMap(writes, ([chat, session]) =>
      chat.edit(session, path, payload.content)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatRemove = ({ path }: MessagePath) =>
  answered(
    "remove",
    Effect.flatMap(writes, ([chat, session]) => chat.remove(session, path))
  ).pipe(Effect.annotateLogs(path));

interface ReactionPath {
  readonly path: MessagePath["path"] & { readonly emoji: string };
}

export const chatReact = ({ path }: ReactionPath) =>
  answered(
    "react",
    Effect.flatMap(writes, ([chat, session]) =>
      chat.react(session, path, path.emoji, true)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatUnreact = ({ path }: ReactionPath) =>
  answered(
    "unreact",
    Effect.flatMap(writes, ([chat, session]) =>
      chat.react(session, path, path.emoji, false)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatPin = ({ path }: MessagePath) =>
  answered(
    "pin",
    Effect.flatMap(writes, ([chat, session]) => chat.pin(session, path, true))
  ).pipe(Effect.annotateLogs(path));

export const chatUnpin = ({ path }: MessagePath) =>
  answered(
    "unpin",
    Effect.flatMap(writes, ([chat, session]) => chat.pin(session, path, false))
  ).pipe(Effect.annotateLogs(path));

export const chatLink = ({ path }: MessagePath) =>
  answered(
    "link",
    Effect.flatMap(writes, ([chat, session]) =>
      Effect.map(chat.link(session, path), (url) => ({ url }))
    )
  ).pipe(Effect.annotateLogs(path));

export const chatForward = ({
  path,
  payload,
}: MessagePath & { readonly payload: typeof ForwardRequest.Type }) =>
  answered(
    "forward",
    Effect.flatMap(writes, ([chat, session]) =>
      chat.forward(session, path, payload)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatAction = ({
  path,
  payload,
}: MessagePath & { readonly payload: MessageActionRequest }) =>
  answered(
    "action",
    Effect.flatMap(writes, ([chat, session]) =>
      chat.act(session, path, payload)
    )
  ).pipe(Effect.annotateLogs({ ...path, actionId: payload.actionId }));

export const chatSchedule = ({
  path,
  payload,
  headers,
}: ConversationPath & {
  readonly payload: ScheduleMessageRequest;
  readonly headers?: OperationHeaders;
}) =>
  answered(
    "schedule",
    Effect.flatMap(writes, ([chat, session]) =>
      journaled(
        session,
        path,
        headers,
        "schedule",
        Schema.encodeSync(ScheduleMessageRequest)(payload),
        ScheduledMessage,
        chat.schedule(session, path.conversationId, payload)
      )
    )
  ).pipe(Effect.annotateLogs({ conversationId: path.conversationId }));

export const chatScheduled = ({ path }: WorkspacePath) =>
  answered(
    "scheduled",
    Effect.flatMap(writes, ([chat, session]) =>
      chat.scheduled(session, path.workspaceId)
    )
  ).pipe(Effect.annotateLogs({ workspaceId: path.workspaceId }));

export const chatUnschedule = ({
  path,
  headers,
}: {
  readonly headers?: OperationHeaders;
  readonly path: ConversationPath["path"] & {
    readonly scheduledId: ExternalId;
  };
}) =>
  answered(
    "unschedule",
    Effect.flatMap(writes, ([chat, session]) =>
      journaled(
        session,
        path,
        headers,
        "unschedule",
        { scheduledId: path.scheduledId },
        Schema.Struct({}),
        chat
          .unschedule(session, path.conversationId, path.scheduledId)
          .pipe(Effect.as({}))
      ).pipe(Effect.asVoid)
    )
  ).pipe(Effect.annotateLogs(path));

interface UploadParts {
  readonly file?: Omit<UploadInput, "title" | "snippetType">;
  readonly snippetType?: string;
  readonly title?: string;
}

const FIELDS = new Set(["title", "snippetType"]);
const NO_PARTS: UploadParts = {};

const collectUpload = (
  parts: Stream.Stream<Multipart.Part, Multipart.MultipartError>
) =>
  Stream.runFoldEffect(
    parts,
    NO_PARTS,
    (collected, part): Effect.Effect<UploadParts, Multipart.MultipartError> => {
      if (part._tag === "File" && part.key === "file") {
        return Effect.map(part.contentEffect, (bytes) => ({
          ...collected,
          file: {
            bytes,
            name: part.name,
            mimeType: part.contentType || "application/octet-stream",
          },
        }));
      }
      if (part._tag === "Field" && FIELDS.has(part.key) && part.value !== "") {
        return Effect.succeed({ ...collected, [part.key]: part.value });
      }
      return Effect.succeed(collected);
    }
  );

export const chatUpload = ({
  path,
  payload,
}: WorkspacePath & {
  readonly payload: Stream.Stream<Multipart.Part, Multipart.MultipartError>;
}) =>
  Effect.gen(function* () {
    const parts = yield* collectUpload(payload).pipe(
      Effect.mapError(
        () => new ChatRejected({ reason: "The upload could not be read" })
      )
    );
    if (parts.file === undefined || parts.file.bytes.byteLength === 0) {
      return yield* new ChatRejected({ reason: "Choose a file to upload" });
    }
    const input: UploadInput = {
      ...parts.file,
      ...(parts.title === undefined ? {} : { title: parts.title }),
      ...(parts.snippetType === undefined
        ? {}
        : { snippetType: parts.snippetType }),
    };
    const [chat, session] = yield* writes;
    return yield* answered(
      "upload",
      chat.upload(session, path.workspaceId, input)
    );
  }).pipe(Effect.annotateLogs({ workspaceId: path.workspaceId }));
