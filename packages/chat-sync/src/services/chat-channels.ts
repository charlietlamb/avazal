import type { ChatChange, ChatChangeOf } from "@avazal/chat/changes";
import { ChatDirectory } from "@avazal/chat/chat-directory";
import type { ChangePage } from "@avazal/chat/chat-provider";
import { ChatReads } from "@avazal/chat/chat-reads";
import { ChatStore } from "@avazal/chat/chat-store";
import { Rejected } from "@avazal/chat/errors";
import { type Conversation, ConversationKind } from "@avazal/schema/chat";
import type { ConversationDetail } from "@avazal/schema/chat-api";
import type {
  ChannelDirectory,
  ConversationAction,
  ConversationMembers,
  CreateChannelRequest,
  UpdateConversationRequest,
} from "@avazal/schema/chat-channels-api";
import {
  ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option, Schema, Stream } from "effect";
import { changePages } from "../domain/change-pages";
import { ChatImportSettings } from "./import-settings";
import {
  type ConversationWriter,
  requireOperation,
  WriteContext,
  type WriteError,
  WriteNotFound,
  type Writer,
} from "./write-context";

const DIRECTORY_PAGES = 5;
const toExternalId = Schema.decodeSync(ExternalId);
const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);

type Write<A> = Effect.Effect<A, WriteError>;

export interface ChatChannelsShape {
  readonly act: (
    session: Session,
    conversationId: ConversationId,
    action: ConversationAction
  ) => Write<void>;
  readonly create: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    request: CreateChannelRequest
  ) => Write<Conversation>;
  readonly directory: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    query: string
  ) => Write<ChannelDirectory>;
  readonly invite: (
    session: Session,
    conversationId: ConversationId,
    memberIds: readonly ExternalId[]
  ) => Write<ConversationMembers>;
  readonly kick: (
    session: Session,
    conversationId: ConversationId,
    memberId: ExternalId
  ) => Write<ConversationMembers>;
  readonly members: (
    session: Session,
    conversationId: ConversationId
  ) => Write<ConversationMembers>;
  readonly openDm: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    memberIds: readonly ExternalId[]
  ) => Write<Conversation>;
  readonly update: (
    session: Session,
    conversationId: ConversationId,
    patch: UpdateConversationRequest
  ) => Write<ConversationDetail>;
}

export class ChatChannels extends Context.Tag("@avazal/chat-sync/ChatChannels")<
  ChatChannels,
  ChatChannelsShape
>() {}

const CHANNEL_KINDS: ReadonlySet<string> = new Set(["channel", "private"]);
const DIRECT_KINDS: ReadonlySet<string> = new Set(["dm", "group"]);

const isUpserted = (
  change: ChatChange
): change is ChatChangeOf<"ConversationUpserted"> =>
  change._tag === "ConversationUpserted";

const upsertedId = (changes: readonly ChatChange[]) =>
  Option.map(
    Option.fromNullable(changes.find(isUpserted)),
    (change) => change.conversation.externalId
  );

const matchesQuery = (query: string) => {
  const needle = query.trim().toLowerCase();
  return (conversation: Conversation) =>
    needle === "" ||
    [conversation.name, conversation.topic, conversation.purpose].some(
      (value) => value?.toLowerCase().includes(needle) ?? false
    );
};

export const ChatChannelsLive = Layer.effect(
  ChatChannels,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const directoryReads = yield* ChatDirectory;
    const importSettings = yield* ChatImportSettings;
    const reads = yield* ChatReads;
    const store = yield* ChatStore;

    const doneNotStored = () =>
      new Rejected({
        reason: "Done, but not stored yet",
        outcome: "delivered",
      });

    const conversationOf = (writer: Writer, externalId: string) =>
      Effect.flatMap(
        directoryReads.conversations(writer.viewer, [externalId]),
        (entries) => {
          const entry = entries.get(externalId);
          return entry === undefined
            ? Effect.fail(doneNotStored())
            : Effect.succeed(entry.conversation);
        }
      );

    const storedFrom = (writer: Writer, page: ChangePage) =>
      Effect.gen(function* () {
        yield* store.apply(writer.workspaceId, page.changes);
        const externalId = upsertedId(page.changes);
        if (Option.isNone(externalId)) {
          return yield* doneNotStored();
        }
        return yield* conversationOf(writer, externalId.value);
      });

    const directory: ChatChannelsShape["directory"] = (
      session,
      workspaceId,
      query
    ) =>
      Effect.gen(function* () {
        const writer = yield* context.inWorkspace(session, workspaceId);
        const counts = new Map<string, number>();
        yield* changePages((cursor) =>
          writer.run((chat) => chat.listChannels(cursor))
        ).pipe(
          Stream.take(DIRECTORY_PAGES),
          Stream.runForEach((page) =>
            Effect.sync(() => {
              for (const [id, total] of page.memberCounts) {
                counts.set(id, total);
              }
            }).pipe(
              Effect.zipRight(store.apply(writer.workspaceId, page.changes))
            )
          )
        );
        const keep = matchesQuery(query);
        const entries = yield* directoryReads.channels(writer.viewer);
        return {
          channels: entries
            .filter((entry) => keep(entry.conversation))
            .map((entry) => ({
              conversation: entry.conversation,
              joined: entry.joined,
              memberCount:
                counts.get(entry.conversation.externalId) ?? entry.memberCount,
            })),
        };
      }).pipe(Effect.withSpan("ChatChannels.directory"));

    const create: ChatChannelsShape["create"] = (
      session,
      workspaceId,
      request
    ) =>
      Effect.gen(function* () {
        const writer = yield* context.inWorkspace(session, workspaceId);
        const page = yield* writer.run((chat) =>
          chat.createConversation({
            name: request.name,
            private: request.private,
            ...(request.purpose === undefined
              ? {}
              : { purpose: request.purpose }),
          })
        );
        return yield* storedFrom(writer, page);
      }).pipe(Effect.withSpan("ChatChannels.create"));

    const editable = (writer: ConversationWriter) =>
      CHANNEL_KINDS.has(writer.viewer.conversation.kind)
        ? Effect.void
        : Effect.fail(
            new Rejected({ reason: "Only channels have a name and topic" })
          );

    const update: ChatChannelsShape["update"] = (
      session,
      conversationId,
      patch
    ) =>
      Effect.gen(function* () {
        const writer = yield* context.inConversation(session, conversationId);
        yield* editable(writer);
        const page = yield* writer.run((chat) =>
          chat.updateConversation(writer.conversationExternalId, patch)
        );
        yield* store.apply(writer.workspaceId, page.changes);
        return yield* reads.conversation(session, conversationId).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.fail(new WriteNotFound()),
              onSome: Effect.succeed,
            })
          )
        );
      }).pipe(Effect.withSpan("ChatChannels.update"));

    const join = (session: Session, conversationId: ConversationId) =>
      Effect.gen(function* () {
        const reachable = yield* directoryReads
          .reachable(session, conversationId)
          .pipe(
            Effect.flatMap(
              Option.match({
                onNone: () => Effect.fail(new WriteNotFound()),
                onSome: Effect.succeed,
              })
            )
          );
        if (reachable.joined) {
          return;
        }
        const writer = yield* context.forViewer(reachable.viewer);
        const changes = yield* writer.run((chat) =>
          chat.lifecycle(
            toExternalId(reachable.conversation.externalId),
            "join"
          )
        );
        yield* store.apply(writer.workspaceId, changes);
        yield* importSettings
          .setChannel(
            toWorkspaceId(reachable.conversation.workspaceId),
            conversationId,
            true,
            reachable.viewer.accountId
          )
          .pipe(
            Effect.catchTag("ChatImportTargetMissing", () =>
              Effect.logWarning("joined channel missing from import settings")
            )
          );
      });

    const act: ChatChannelsShape["act"] = (session, conversationId, action) =>
      (action === "join"
        ? join(session, conversationId)
        : Effect.gen(function* () {
            const writer = yield* context.inConversation(
              session,
              conversationId
            );
            const kind = writer.viewer.conversation.kind;
            if (action === "close" && !DIRECT_KINDS.has(kind)) {
              return yield* new Rejected({
                reason: "Only direct messages can be closed",
              });
            }
            if (action !== "close" && !CHANNEL_KINDS.has(kind)) {
              return yield* new Rejected({
                reason: "Direct messages can only be closed",
              });
            }
            const changes = yield* writer.run((chat) =>
              chat.lifecycle(writer.conversationExternalId, action)
            );
            yield* store.apply(writer.workspaceId, changes);
          })
      ).pipe(
        Effect.withSpan("ChatChannels.act"),
        Effect.annotateLogs({ conversationId, action })
      );

    const refreshMembers = (writer: ConversationWriter) =>
      Effect.gen(function* () {
        const page = yield* writer.run((chat) =>
          chat.conversationMembers(writer.conversationExternalId)
        );
        yield* store.apply(writer.workspaceId, page.changes);
        return {
          members: yield* directoryReads.conversationMembers(
            writer.viewer,
            writer.conversationId
          ),
        };
      });

    const members: ChatChannelsShape["members"] = (session, conversationId) =>
      Effect.flatMap(
        context.inConversation(session, conversationId),
        refreshMembers
      ).pipe(Effect.withSpan("ChatChannels.members"));

    const invite: ChatChannelsShape["invite"] = (
      session,
      conversationId,
      memberIds
    ) =>
      Effect.gen(function* () {
        const writer = yield* context.inConversation(session, conversationId);
        yield* requireOperation(
          writer,
          "invite",
          Schema.decodeUnknownSync(ConversationKind)(
            writer.viewer.conversation.kind
          )
        );
        if (writer.viewer.conversation.isArchived) {
          return yield* new Rejected({
            reason: "Archived channels cannot receive invitations",
          });
        }
        const before = yield* refreshMembers(writer);
        const current = new Set(
          before.members.map((member) => member.externalId)
        );
        const missing = [...new Set(memberIds)].filter(
          (id) => !current.has(id)
        );
        if (missing.length === 0) {
          return before;
        }
        yield* writer.run((chat) =>
          chat.invite(writer.conversationExternalId, missing)
        );
        return yield* refreshMembers(writer).pipe(
          Effect.flatMap((after) =>
            memberIds.every((id) =>
              after.members.some((member) => member.externalId === id)
            )
              ? Effect.succeed(after)
              : Effect.fail(
                  new Rejected({
                    reason:
                      "Slack accepted the invitation but not all members are visible yet. Refresh before trying again.",
                    outcome: "delivered",
                  })
                )
          ),
          Effect.mapError(
            (error) =>
              new Rejected({
                reason:
                  error._tag === "Rejected"
                    ? error.reason
                    : "Slack accepted the invitation. Refresh to see the updated members.",
                outcome: "delivered",
              })
          )
        );
      }).pipe(Effect.withSpan("ChatChannels.invite"));

    const kick: ChatChannelsShape["kick"] = (
      session,
      conversationId,
      memberId
    ) =>
      Effect.gen(function* () {
        const writer = yield* context.inConversation(session, conversationId);
        yield* writer.run((chat) =>
          chat.kick(writer.conversationExternalId, memberId)
        );
        return yield* refreshMembers(writer);
      }).pipe(Effect.withSpan("ChatChannels.kick"));

    const openDm: ChatChannelsShape["openDm"] = (
      session,
      workspaceId,
      memberIds
    ) =>
      Effect.gen(function* () {
        const writer = yield* context.inWorkspace(session, workspaceId);
        const others = memberIds.filter((id) => id !== writer.viewer.memberId);
        const page = yield* writer.run((chat) =>
          chat.openDm(others.length === 0 ? [writer.viewer.memberId] : others)
        );
        const opened = yield* storedFrom(writer, page);
        if (opened.kind !== "group") {
          return opened;
        }
        const members = yield* writer.run((chat) =>
          chat.conversationMembers(opened.externalId)
        );
        yield* store.apply(writer.workspaceId, members.changes);
        return yield* conversationOf(writer, opened.externalId);
      }).pipe(Effect.withSpan("ChatChannels.openDm"));

    return ChatChannels.of({
      act,
      create,
      directory,
      invite,
      kick,
      members,
      openDm,
      update,
    });
  })
);
