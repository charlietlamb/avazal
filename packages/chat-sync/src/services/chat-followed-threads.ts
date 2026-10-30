import type { ChatChange } from "@avazal/chat/changes";
import { ChatLookups } from "@avazal/chat/chat-lookups";
import { ChatStore } from "@avazal/chat/chat-store";
import { Rejected } from "@avazal/chat/errors";
import type {
  FollowedThreadsImported,
  FollowedThreadsSnapshot,
} from "@avazal/schema/chat-followed-threads";
import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Schema } from "effect";
import { ChatJobs } from "./chat-jobs";
import { WriteContext, type WriteError } from "./write-context";

const toExternalId = Schema.decodeSync(ExternalId);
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
    const context = yield* WriteContext;
    const lookups = yield* ChatLookups;
    const store = yield* ChatStore;
    const jobs = yield* ChatJobs;
    return ChatFollowedThreads.of({
      importSnapshot: (session, workspaceId, snapshot) =>
        Effect.gen(function* () {
          const writer = yield* context.inWorkspace(session, workspaceId);
          const { accountId, memberId } = writer.viewer;
          if (snapshot.memberId !== memberId) {
            return yield* new Rejected({
              reason: "This browser is signed in to a different Slack account",
            });
          }
          const known = yield* lookups.conversationIds(accountId, [
            ...new Set(snapshot.threads.map((thread) => thread.conversationId)),
          ]);
          const threads = snapshot.threads.filter((thread) =>
            known.has(thread.conversationId)
          );
          const wanted = new Set(threads.map(keyOf));
          const previous = yield* lookups.providerFollowed(accountId);
          const before = new Set(previous.map(keyOf));
          const dropped = previous.filter(
            (thread) => !wanted.has(keyOf(thread))
          );
          const changes: ChatChange[] = [
            ...threads.map(
              (thread): ChatChange => ({
                _tag: "ThreadStateSet",
                conversationId: thread.conversationId,
                rootId: thread.rootId,
                memberId,
                following: true,
                lastReadMessageId: thread.lastReadId,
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
                lastReadMessageId: null,
                source: "provider",
              })
            ),
          ];
          if (changes.length > 0) {
            yield* store.apply(writer.workspaceId, changes);
          }
          const added = threads.filter((thread) => !before.has(keyOf(thread)));
          yield* Effect.forEach(
            added,
            (thread) =>
              jobs.enqueue({
                _tag: "ChatFetchReplies",
                workspaceId: writer.workspaceId,
                conversationId: thread.conversationId,
                rootId: thread.rootId,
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
            fetching: added.length,
            skipped: snapshot.threads.length - threads.length,
          };
        }).pipe(
          Effect.withSpan("ChatFollowedThreads.importSnapshot", {
            attributes: { workspaceId, count: snapshot.threads.length },
          })
        ),
    });
  })
);
