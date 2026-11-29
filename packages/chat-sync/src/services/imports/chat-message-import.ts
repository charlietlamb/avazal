import { Rejected } from "@avazal/chat/domain/errors";
import type {
  ImportedHistory,
  ImportedMessage,
} from "@avazal/chat/ports/chat-provider-types";
import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type {
  MessageImportBatch,
  MessageImported,
} from "@avazal/schema/chat/messages/import";
import type { Session } from "@avazal/schema/principal";
import { Clock, Context, Duration, Effect, Layer, Option } from "effect";
import {
  CLOCK_SKEW,
  notAfter,
  oldestId,
  trustedImport,
} from "../../domain/message-trust";
import { historyCutoff, pastCutoff } from "../backfill/backfill";
import { BackfillStore } from "../backfill/backfill-store";
import { MemberResolve } from "../directory/member-resolve";
import { snapshotScopeIn } from "../ingest/snapshot-scope";
import { SyncStore } from "../sync-store";
import { taskSnapshots } from "../tasks/task-snapshots";
import {
  WriteContext,
  type WriteError,
  type Writer,
} from "../writes/write-context";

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
    const lookups = yield* ChatLookups;
    const store = yield* ChatStore;
    const members = yield* MemberResolve;
    const tasks = yield* taskSnapshots;
    const backfills = yield* BackfillStore;
    const syncStore = yield* SyncStore;
    const snapshotScope = snapshotScopeIn(yield* WriteContext, lookups);

    const recordPage = (
      writer: Writer,
      conversationId: ConversationId,
      batch: MessageImportBatch,
      backfill: NonNullable<MessageImportBatch["backfill"]>,
      history: ImportedHistory,
      messages: readonly ImportedMessage[]
    ) =>
      Effect.gen(function* () {
        const cutoff = yield* historyCutoff(writer.viewer.workspace);
        const boundary = backfill.hasMore
          ? oldestId(history.compare, messages)
          : Option.none<ExternalId>();
        if (backfill.hasMore && Option.isNone(boundary)) {
          yield* Effect.logWarning(
            "chat import batch without readable messages left the backfill open"
          ).pipe(Effect.annotateLogs({ count: batch.messages.length }));
          return Option.none<ExternalId>();
        }
        return yield* backfills.record({
          conversation: {
            id: conversationId,
            externalId: batch.conversationId,
            workspaceId: writer.workspaceId,
            accountId: writer.viewer.accountId,
          },
          next: boundary,
          cutoff:
            Option.isSome(boundary) &&
            pastCutoff(history.changes(messages), cutoff),
          takeOver: backfill.takeOver === true,
        });
      });

    const importBatch = Effect.fn("ChatMessageImport.importBatch")(function* (
      session: Session,
      workspaceId: ChatWorkspaceId,
      batch: MessageImportBatch
    ) {
      yield* Effect.annotateCurrentSpan({
        workspaceId,
        count: batch.messages.length,
      });
      const { writer, known } = yield* snapshotScope(
        session,
        workspaceId,
        batch.memberId,
        [batch.conversationId]
      );
      yield* backfills.heartbeat(writer.viewer.accountId);
      const conversationId = known.get(batch.conversationId);
      if (conversationId === undefined) {
        return yield* new Rejected({
          reason: "You are not a member of that channel",
        });
      }
      if (
        !(yield* syncStore.importable(writer.workspaceId, batch.conversationId))
      ) {
        return yield* new Rejected({
          reason: "History import is off for that channel",
        });
      }
      const latestAllowed =
        (yield* Clock.currentTimeMillis) + Duration.toMillis(CLOCK_SKEW);
      const history = writer.provider.importedHistory(
        batch.conversationId,
        batch.messages
      );
      const messages = history.messages.filter((message) =>
        notAfter(message, latestAllowed)
      );
      const liveSince = yield* lookups.liveSince(conversationId);
      const trusted = messages.filter((message) =>
        trustedImport(message, writer.viewer.memberId, liveSince)
      );
      const stored = yield* lookups.storedMessageIds(
        conversationId,
        trusted.map((message) => message.id)
      );
      const unseen = trusted.filter((message) => !stored.has(message.id));
      const changes = history.changes(unseen);
      if (changes.length > 0) {
        yield* store.apply(writer.workspaceId, changes);
      }
      const next =
        batch.backfill === undefined
          ? Option.none<ExternalId>()
          : yield* recordPage(
              writer,
              conversationId,
              batch,
              batch.backfill,
              history,
              messages
            );
      yield* members.afterApply(writer.workspaceId, changes);
      yield* tasks.seen(writer.workspaceId, changes);
      return {
        applied: unseen.length,
        skipped: batch.messages.length - unseen.length,
        next: Option.getOrNull(next),
      };
    });

    return ChatMessageImport.of({ importBatch });
  })
);
