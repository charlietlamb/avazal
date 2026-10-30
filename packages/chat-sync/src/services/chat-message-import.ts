import { ChatLookups } from "@avazal/chat/chat-lookups";
import { ChatStore } from "@avazal/chat/chat-store";
import { Rejected } from "@avazal/chat/errors";
import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import type {
  MessageImportBatch,
  MessageImported,
} from "@avazal/schema/chat-message-import";
import type { Session } from "@avazal/schema/principal";
import { historyChanges } from "@avazal/slack/from-history";
import { SlackMessage } from "@avazal/slack/message";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { ChatJobs } from "./chat-jobs";
import { WriteContext, type WriteError } from "./write-context";

const decodeMessage = Schema.decodeUnknownOption(SlackMessage);
const toExternalId = Schema.decodeSync(ExternalId);

export class ChatMessageImport extends Context.Tag(
  "@avazal/chat-sync/ChatMessageImport"
)<
  ChatMessageImport,
  {
    readonly importBatch: (
      session: Session,
      workspaceId: ChatWorkspaceId,
      batch: MessageImportBatch
    ) => Effect.Effect<MessageImported, WriteError>;
  }
>() {}

export const ChatMessageImportLive = Layer.effect(
  ChatMessageImport,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const lookups = yield* ChatLookups;
    const store = yield* ChatStore;
    const jobs = yield* ChatJobs;
    return ChatMessageImport.of({
      importBatch: (session, workspaceId, batch) =>
        Effect.gen(function* () {
          const writer = yield* context.inWorkspace(session, workspaceId);
          if (batch.memberId !== writer.viewer.memberId) {
            return yield* new Rejected({
              reason: "This browser is signed in to a different Slack account",
            });
          }
          const known = yield* lookups.conversationIds(
            writer.viewer.accountId,
            [batch.conversationId]
          );
          if (!known.has(batch.conversationId)) {
            return yield* new Rejected({
              reason: "You are not a member of that channel",
            });
          }
          const messages = batch.messages.flatMap((raw) =>
            Option.match(decodeMessage(raw), {
              onNone: () => [],
              onSome: (message) => [message],
            })
          );
          const changes = historyChanges(batch.conversationId, messages);
          if (changes.length > 0) {
            yield* store.apply(writer.workspaceId, changes);
          }
          const authors = [
            ...new Set(
              messages.flatMap((message) =>
                typeof message.user === "string" ? [message.user] : []
              )
            ),
          ];
          if (authors.length > 0) {
            yield* jobs
              .enqueue({
                _tag: "ChatResolveMembers",
                workspaceId: writer.workspaceId,
                memberIds: authors.map((author) => toExternalId(author)),
              })
              .pipe(Effect.ignoreLogged);
          }
          return {
            applied: messages.length,
            skipped: batch.messages.length - messages.length,
          };
        }).pipe(
          Effect.withSpan("ChatMessageImport.importBatch", {
            attributes: { workspaceId, count: batch.messages.length },
          })
        ),
    });
  })
);
