import type { ChatChange } from "@avazal/chat/domain/changes";
import { Rejected } from "@avazal/chat/domain/errors";
import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { type ChatWorkspaceId, toExternalId } from "@avazal/schema/chat/ids";
import type {
  FollowedThreadsImported,
  FollowedThreadsSnapshot,
} from "@avazal/schema/chat/sidebar/followed-threads";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
import { ChatJobs } from "../chat-jobs";
import { snapshotScopeIn } from "../ingest/snapshot-scope";
import { WriteContext, type WriteError } from "../writes/write-context";

const keyOf = (thread: { conversationId: string; rootId: string }) =>
  `${thread.conversationId}:${thread.rootId}`;

export class ChatFollowedThreads extends Context.Tag(
  "@avazal/chat-sync/ChatFollowedThreads"
)<
  ChatFollowedThreads,
  {
    readonly importSnapshot: (
      session: Session,
      workspaceId: ChatWorkspaceId,
      snapshot: FollowedThreadsSnapshot
    ) => Effect.Effect<FollowedThreadsImported, WriteError>;
  }
>() {}

export const ChatFollowedThreadsLive = Layer.effect(
  ChatFollowedThreads,
  Effect.gen(function* () {
    const lookups = yield* ChatLookups;
    const store = yield* ChatStore;
    const jobs = yield* ChatJobs;
    const snapshotScope = snapshotScopeIn(yield* WriteContext, lookups);
    const importSnapshot = Effect.fn("ChatFollowedThreads.importSnapshot")(
      function* (
        session: Session,
        workspaceId: ChatWorkspaceId,
        snapshot: FollowedThreadsSnapshot
      ) {
        yield* Effect.annotateCurrentSpan({
          workspaceId,
          count: snapshot.threads.length,
        });
        const unique = [
          ...new Map(
            snapshot.threads.map((thread) => [keyOf(thread), thread])
          ).values(),
        ];
        const { writer, known } = yield* snapshotScope(
          session,
          workspaceId,
          snapshot.memberId,
          unique.map((thread) => thread.conversationId)
        );
        const { accountId, memberId } = writer.viewer;
        const threads = unique.filter((thread) =>
          known.has(thread.conversationId)
        );
        const wanted = new Set(threads.map(keyOf));
        const previous = yield* lookups.providerFollowed(accountId);
        const previousByThread = new Map(
          previous.map((thread) => [keyOf(thread), thread])
        );
        const dropped = previous.filter((thread) => !wanted.has(keyOf(thread)));
        const changed = threads.filter((thread) => {
          const stored = previousByThread.get(keyOf(thread));
          if (stored === undefined) {
            return true;
          }
          if (thread.lastRead === null) {
            return false;
          }
          const nextAt = thread.lastRead.at.getTime();
          const storedAt = stored.lastReadAt?.getTime();
          return (
            storedAt === undefined ||
            nextAt > storedAt ||
            (nextAt === storedAt &&
              thread.lastRead.messageId > (stored.lastReadMessageId ?? ""))
          );
        });
        const changes: ChatChange[] = [
          ...changed.map(
            (thread): ChatChange => ({
              _tag: "ThreadStateSet",
              conversationId: thread.conversationId,
              rootId: thread.rootId,
              memberId,
              following: true,
              lastRead: thread.lastRead,
              rewind: false,
              source: "provider",
            })
          ),
          ...dropped.map(
            (thread): ChatChange => ({
              _tag: "ThreadStateSet",
              conversationId: toExternalId(thread.conversationId),
              rootId: toExternalId(thread.rootId),
              memberId,
              following: false,
              lastRead: null,
              rewind: false,
              source: "provider",
            })
          ),
        ];
        if (changes.length > 0) {
          yield* store.apply(writer.workspaceId, changes);
        }
        const behind = (yield* lookups.providerFollowed(accountId)).flatMap(
          (thread) =>
            thread.missingReplies
              ? [
                  {
                    conversationId: toExternalId(thread.conversationId),
                    rootId: toExternalId(thread.rootId),
                  },
                ]
              : []
        );
        yield* Effect.forEach(
          behind,
          (thread) =>
            jobs.enqueue({
              _tag: "ChatFetchReplies",
              workspaceId: writer.workspaceId,
              ...thread,
            }),
          { concurrency: 8, discard: true }
        ).pipe(
          Effect.mapError(
            () => new Rejected({ reason: "Thread replies not queued" })
          )
        );
        return {
          following: threads.length,
          unfollowed: dropped.length,
          behind,
          skipped: unique.length - threads.length,
        };
      }
    );

    return ChatFollowedThreads.of({ importSnapshot });
  })
);
