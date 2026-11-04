import { ChatLookups } from "@avazal/chat/chat-lookups";
import type { SentMessage } from "@avazal/chat/chat-provider";
import { ChatScheduledMetadata } from "@avazal/chat/chat-scheduled-metadata";
import { ChatStore } from "@avazal/chat/chat-store";
import { Rejected } from "@avazal/chat/errors";
import type {
  ForwardRequest,
  MessageActionRequest,
  ReadRequest,
  RecordSentRequest,
  ScheduledMessage,
  ScheduleMessageRequest,
  SendMessageRequest,
  UploadedFile,
} from "@avazal/schema/chat-api";
import {
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import type { Session } from "@avazal/schema/principal";
import { Clock, Context, Duration, Effect, Layer, Option } from "effect";
import { CLOCK_SKEW } from "../domain/message-trust";
import { contentUpdate } from "./content-update";
import {
  type ConversationWriter,
  requireOperation,
  WriteContext,
  type WriteError,
  WriteNotFound,
} from "./write-context";

export interface UploadInput {
  readonly bytes: Uint8Array;
  readonly mimeType: string;
  readonly name: string;
  readonly snippetType?: string;
  readonly title?: string;
}

interface MessageTarget {
  readonly conversationId: ConversationId;
  readonly messageId: ExternalId;
}

type Write<A> = Effect.Effect<A, WriteError>;

export interface ChatWritesShape {
  readonly act: (
    session: Session,
    target: MessageTarget,
    action: MessageActionRequest
  ) => Write<void>;
  readonly edit: (
    session: Session,
    target: MessageTarget,
    content: RichText
  ) => Write<ChatMessage>;
  readonly forward: (
    session: Session,
    target: MessageTarget,
    request: typeof ForwardRequest.Type
  ) => Write<ChatMessage>;
  readonly link: (session: Session, target: MessageTarget) => Write<string>;
  readonly pin: (
    session: Session,
    target: MessageTarget,
    pinned: boolean
  ) => Write<void>;
  readonly react: (
    session: Session,
    target: MessageTarget,
    emoji: string,
    on: boolean
  ) => Write<void>;
  readonly read: (session: Session, request: ReadRequest) => Write<void>;
  readonly recordSent: (
    session: Session,
    conversationId: ConversationId,
    request: RecordSentRequest
  ) => Write<ChatMessage>;
  readonly remove: (session: Session, target: MessageTarget) => Write<void>;
  readonly schedule: (
    session: Session,
    conversationId: ConversationId,
    request: ScheduleMessageRequest
  ) => Write<ScheduledMessage>;
  readonly scheduled: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Write<readonly ScheduledMessage[]>;
  readonly send: (
    session: Session,
    conversationId: ConversationId,
    request: SendMessageRequest
  ) => Write<ChatMessage>;
  readonly unschedule: (
    session: Session,
    conversationId: ConversationId,
    scheduledId: ExternalId
  ) => Write<void>;
  readonly upload: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    input: UploadInput
  ) => Write<UploadedFile>;
}

export class ChatWrites extends Context.Tag("@avazal/chat-sync/ChatWrites")<
  ChatWrites,
  ChatWritesShape
>() {}

const ownedBy = (message: ChatMessage, writer: ConversationWriter) =>
  message.author._tag === "Member" &&
  message.author.memberId === writer.viewer.memberId;

const forwardContent = (note: RichText | null, url: string): RichText => ({
  blocks: [
    ...(note?.blocks ?? []),
    { _tag: "Section", inlines: [{ _tag: "Link", url }] },
  ],
});

const appBlocks = (message: ChatMessage) =>
  Option.fromNullable(
    message.attachments.find(
      (attachment) => attachment._tag === "ProviderBlocks"
    )
  ).pipe(Option.map((attachment) => attachment.payload));

export const ChatWritesLive = Layer.effect(
  ChatWrites,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const metadata = yield* ChatScheduledMetadata;
    const lookups = yield* ChatLookups;
    const store = yield* ChatStore;
    const now = Effect.map(
      Clock.currentTimeMillis,
      (millis) => new Date(millis)
    );

    const stored = (writer: ConversationWriter, messageId: ExternalId) =>
      lookups
        .message(writer.viewer.accountId, writer.conversationId, messageId)
        .pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.fail(new WriteNotFound()),
              onSome: Effect.succeed,
            })
          )
        );

    const live = (writer: ConversationWriter, messageId: ExternalId) =>
      Effect.flatMap(stored(writer, messageId), (message) =>
        message.deletedAt === null
          ? Effect.succeed(message)
          : Effect.fail(new WriteNotFound())
      );

    const own = (
      writer: ConversationWriter,
      messageId: ExternalId,
      verb: string
    ) =>
      Effect.flatMap(live(writer, messageId), (message) =>
        ownedBy(message, writer)
          ? Effect.succeed(message)
          : Effect.fail(
              new Rejected({ reason: `You can only ${verb} your own messages` })
            )
      );

    const landed = (writer: ConversationWriter, sent: SentMessage) =>
      Effect.gen(function* () {
        yield* store.apply(writer.workspaceId, sent.changes);
        return yield* stored(writer, sent.messageId).pipe(
          Effect.orElseFail(
            () =>
              new Rejected({
                reason: "Sent, but not stored yet",
                outcome: "delivered",
              })
          )
        );
      });

    const sendIn = (writer: ConversationWriter, request: SendMessageRequest) =>
      Effect.flatMap(
        writer.run((session) =>
          session.send(writer.conversationExternalId, {
            content: request.content,
            broadcast: request.broadcast,
            fileIds: request.fileIds,
            ...(request.threadRootId === undefined
              ? {}
              : { threadRootId: request.threadRootId }),
          })
        ),
        (sent) => landed(writer, sent)
      );

    const sentBy = (writer: ConversationWriter, sent: SentMessage) =>
      Effect.gen(function* () {
        const latest =
          (yield* Clock.currentTimeMillis) + Duration.toMillis(CLOCK_SKEW);
        const own = sent.changes.some(
          (change) =>
            change._tag === "MessageUpserted" &&
            change.message.id === sent.messageId &&
            change.message.author._tag === "Member" &&
            change.message.author.memberId === writer.viewer.memberId &&
            change.message.sentAt.getTime() <= latest
        );
        return own
          ? sent
          : yield* new Rejected({ reason: "That message wasn't sent by you" });
      });

    const recordSent: ChatWritesShape["recordSent"] = (
      session,
      conversationId,
      request
    ) =>
      Effect.gen(function* () {
        const writer = yield* context.inConversation(session, conversationId);
        const sent = yield* writer.run((chat) =>
          chat.sentMessage(writer.conversationExternalId, request.message)
        );
        return yield* landed(writer, yield* sentBy(writer, sent));
      }).pipe(
        Effect.withSpan("ChatWrites.recordSent"),
        Effect.annotateLogs({ conversationId })
      );

    const send: ChatWritesShape["send"] = (session, conversationId, request) =>
      Effect.flatMap(
        context.inConversation(session, conversationId),
        (writer) => sendIn(writer, request)
      ).pipe(Effect.withSpan("ChatWrites.send"));

    const edit: ChatWritesShape["edit"] = (session, target, content) =>
      Effect.gen(function* () {
        const writer = yield* context.inConversation(
          session,
          target.conversationId
        );
        const message = yield* own(writer, target.messageId, "edit");
        const changes = yield* writer.run((chat) =>
          chat.edit(writer.conversationExternalId, target.messageId, content)
        );
        yield* store.apply(
          writer.workspaceId,
          contentUpdate(
            message,
            writer.conversationExternalId,
            changes,
            yield* now
          )
        );
        return yield* stored(writer, target.messageId);
      }).pipe(Effect.withSpan("ChatWrites.edit"));

    const remove: ChatWritesShape["remove"] = (session, target) =>
      Effect.gen(function* () {
        const writer = yield* context.inConversation(
          session,
          target.conversationId
        );
        yield* own(writer, target.messageId, "delete");
        yield* writer.run((chat) =>
          chat.remove(writer.conversationExternalId, target.messageId)
        );
        yield* store.apply(writer.workspaceId, [
          {
            _tag: "MessageDeleted",
            conversationId: writer.conversationExternalId,
            messageId: target.messageId,
            deletedAt: yield* now,
          },
        ]);
      }).pipe(Effect.withSpan("ChatWrites.remove"));

    const react: ChatWritesShape["react"] = (session, target, emoji, on) =>
      Effect.gen(function* () {
        const writer = yield* context.inConversation(
          session,
          target.conversationId
        );
        yield* live(writer, target.messageId);
        yield* writer.run((chat) =>
          on
            ? chat.react(writer.conversationExternalId, target.messageId, emoji)
            : chat.unreact(
                writer.conversationExternalId,
                target.messageId,
                emoji
              )
        );
        yield* store.apply(writer.workspaceId, [
          {
            _tag: on ? "ReactionAdded" : "ReactionRemoved",
            conversationId: writer.conversationExternalId,
            messageId: target.messageId,
            emoji,
            memberId: writer.viewer.memberId,
          },
        ]);
      }).pipe(Effect.withSpan("ChatWrites.react"));

    const pin: ChatWritesShape["pin"] = (session, target, pinned) =>
      Effect.gen(function* () {
        const writer = yield* context.inConversation(
          session,
          target.conversationId
        );
        if (!writer.capabilities.pins) {
          return yield* new Rejected({ reason: "Pins are not available here" });
        }
        yield* live(writer, target.messageId);
        yield* writer.run((chat) =>
          pinned
            ? chat.pin(writer.conversationExternalId, target.messageId)
            : chat.unpin(writer.conversationExternalId, target.messageId)
        );
        yield* store.apply(writer.workspaceId, [
          {
            _tag: "MessagePinned",
            conversationId: writer.conversationExternalId,
            messageId: target.messageId,
            pinned,
          },
        ]);
      }).pipe(Effect.withSpan("ChatWrites.pin"));

    const permalinkOf = (writer: ConversationWriter, messageId: ExternalId) =>
      Effect.zipRight(
        live(writer, messageId),
        writer.run((chat) =>
          chat.permalink(writer.conversationExternalId, messageId)
        )
      );

    const link: ChatWritesShape["link"] = (session, target) =>
      Effect.flatMap(
        context.inConversation(session, target.conversationId),
        (writer) => permalinkOf(writer, target.messageId)
      ).pipe(Effect.withSpan("ChatWrites.link"));

    const forward: ChatWritesShape["forward"] = (session, target, request) =>
      Effect.gen(function* () {
        const source = yield* context.inConversation(
          session,
          target.conversationId
        );
        const destination = yield* context.inConversation(
          session,
          request.conversationId
        );
        if (destination.workspaceId !== source.workspaceId) {
          return yield* new WriteNotFound();
        }
        const url = yield* permalinkOf(source, target.messageId);
        return yield* sendIn(destination, {
          content: forwardContent(request.note, url),
          broadcast: false,
          fileIds: [],
        });
      }).pipe(Effect.withSpan("ChatWrites.forward"));

    const act: ChatWritesShape["act"] = (session, target, action) =>
      Effect.gen(function* () {
        const writer = yield* context.inConversation(
          session,
          target.conversationId
        );
        const message = yield* live(writer, target.messageId);
        const ownApp = writer.viewer.workspace.ownAppId;
        if (
          message.author._tag !== "App" ||
          ownApp === null ||
          message.author.appId !== ownApp
        ) {
          return yield* new Rejected({
            reason: "Only Avazal's own app acts here",
          });
        }
        const changes = yield* writer.guard(
          writer.provider.act({
            conversationId: writer.conversationExternalId,
            messageId: target.messageId,
            actorMemberId: writer.viewer.memberId,
            actionId: action.actionId,
            blockId: action.blockId,
            value: action.value,
            payload: Option.getOrNull(appBlocks(message)),
            workspaceExternalId: ExternalId.make(
              writer.viewer.workspace.externalId
            ),
          })
        );
        yield* store.apply(
          writer.workspaceId,
          contentUpdate(message, writer.conversationExternalId, changes, null)
        );
      }).pipe(Effect.withSpan("ChatWrites.act"));

    const schedule: ChatWritesShape["schedule"] = (
      session,
      conversationId,
      request
    ) =>
      Effect.gen(function* () {
        const writer = yield* context.inConversation(session, conversationId);
        if (!writer.capabilities.scheduleSend) {
          return yield* new Rejected({
            reason: "Scheduled messages are not available here",
          });
        }
        yield* requireOperation(writer, "schedule");
        const scheduledSend = yield* writer.run((chat) =>
          chat.schedule(writer.conversationExternalId, {
            content: request.content,
            broadcast: request.broadcast,
            fileIds: request.fileIds,
            sendAt: request.sendAt,
            ...(request.threadRootId === undefined
              ? {}
              : { threadRootId: request.threadRootId }),
          })
        );
        const message = {
          id: scheduledSend.id,
          conversationId,
          threadRootId: scheduledSend.threadRootId,
          sendAt: scheduledSend.sendAt,
          content: scheduledSend.content,
        } satisfies ScheduledMessage;
        yield* metadata.save(writer.viewer, message, request).pipe(
          Effect.catchAllCause(() =>
            Effect.fail(
              new Rejected({
                reason:
                  "Scheduled in Slack. Refresh before making another change.",
                outcome: "delivered",
              })
            )
          )
        );
        return message;
      }).pipe(Effect.withSpan("ChatWrites.schedule"));

    const scheduled: ChatWritesShape["scheduled"] = (session, workspaceId) =>
      Effect.gen(function* () {
        const writer = yield* context.inWorkspace(session, workspaceId);
        if (!writer.capabilities.scheduleSend) {
          return [];
        }
        const snapshot = yield* metadata.snapshot(writer.viewer);
        const sends = yield* writer.run((chat) => chat.scheduled());
        yield* metadata.prune(
          writer.viewer,
          snapshot,
          sends.map((entry) => entry.id)
        );
        const ids = yield* lookups.conversationIds(
          writer.viewer.accountId,
          sends.map((entry) => entry.conversationId)
        );
        const messages = sends.flatMap((entry): readonly ScheduledMessage[] => {
          const conversationId = ids.get(entry.conversationId);
          return conversationId === undefined
            ? []
            : [
                {
                  id: entry.id,
                  conversationId,
                  threadRootId: entry.threadRootId,
                  threadUnknown: entry.threadRootId === null,
                  sendAt: entry.sendAt,
                  content: entry.content,
                },
              ];
        });
        return yield* metadata.merge(writer.viewer, messages);
      }).pipe(Effect.withSpan("ChatWrites.scheduled"));

    const unschedule: ChatWritesShape["unschedule"] = (
      session,
      conversationId,
      scheduledId
    ) =>
      Effect.gen(function* () {
        const writer = yield* context.inConversation(session, conversationId);
        yield* requireOperation(writer, "schedule");
        yield* writer.run((chat) =>
          chat.unschedule(writer.conversationExternalId, scheduledId)
        );
        yield* metadata.remove(writer.viewer, conversationId, scheduledId).pipe(
          Effect.catchAllCause(() =>
            Effect.fail(
              new Rejected({
                reason:
                  "Canceled in Slack. Refresh to update the local schedule.",
                outcome: "delivered",
              })
            )
          )
        );
      }).pipe(Effect.withSpan("ChatWrites.unschedule"));

    const upload: ChatWritesShape["upload"] = (session, workspaceId, input) =>
      Effect.gen(function* () {
        const writer = yield* context.inWorkspace(session, workspaceId);
        const fileId = yield* writer.run((chat) => chat.upload(input));
        return {
          fileId,
          name: input.name,
          mimeType: input.mimeType,
          size: input.bytes.byteLength,
        } satisfies UploadedFile;
      }).pipe(Effect.withSpan("ChatWrites.upload"));

    const read: ChatWritesShape["read"] = (session, request) =>
      Effect.gen(function* () {
        const writer = yield* context.inConversation(
          session,
          request.conversationId
        );
        const message = yield* stored(writer, request.messageId);
        const { threadRootId } = request;
        if (threadRootId !== undefined) {
          const following = yield* lookups.following(
            writer.viewer.accountId,
            writer.conversationId,
            threadRootId
          );
          return yield* store.apply(writer.workspaceId, [
            {
              _tag: "ThreadStateSet",
              conversationId: writer.conversationExternalId,
              rootId: threadRootId,
              memberId: writer.viewer.memberId,
              following: Option.getOrElse(following, () => false),
              lastReadMessageId: request.messageId,
              source: "avazal",
            },
          ]);
        }
        yield* store.apply(writer.workspaceId, [
          {
            _tag: "ReadCursorSet",
            conversationId: writer.conversationExternalId,
            memberId: writer.viewer.memberId,
            messageId: request.messageId,
            at: message.sentAt,
            rewind: request.unread,
          },
        ]);
        if (writer.capabilities.readState === "write+poll") {
          yield* writer
            .run((chat) =>
              chat.markRead(writer.conversationExternalId, request.messageId)
            )
            .pipe(
              Effect.catchTag("Rejected", (error) =>
                Effect.logWarning("provider read cursor not moved").pipe(
                  Effect.annotateLogs({ reason: error.reason })
                )
              )
            );
        }
      }).pipe(Effect.withSpan("ChatWrites.read"));

    return ChatWrites.of({
      send,
      recordSent,
      edit,
      remove,
      react,
      pin,
      link,
      forward,
      act,
      schedule,
      scheduled,
      unschedule,
      upload,
      read,
    });
  })
);
