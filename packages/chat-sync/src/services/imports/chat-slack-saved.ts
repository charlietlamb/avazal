import { Rejected } from "@avazal/chat/domain/errors";
import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import {
  ChatLater,
  type SlackLaterRow,
} from "@avazal/chat/repositories/messages/chat-later";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type {
  SlackSavedImported,
  SlackSavedSnapshot,
} from "@avazal/schema/chat/messages/slack-saved";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
import { ChatJobs } from "../chat-jobs";
import { snapshotScopeIn } from "../ingest/snapshot-scope";
import { WriteContext, type WriteError } from "../writes/write-context";

const keyOf = (item: { conversationId: string; messageId: string }) =>
  `${item.conversationId}:${item.messageId}`;

export class ChatSlackSaved extends Context.Tag(
  "@avazal/chat-sync/ChatSlackSaved"
)<
  ChatSlackSaved,
  {
    readonly importSnapshot: (
      session: Session,
      workspaceId: ChatWorkspaceId,
      snapshot: SlackSavedSnapshot
    ) => Effect.Effect<SlackSavedImported, WriteError>;
  }
>() {}

export const ChatSlackSavedLive = Layer.effect(
  ChatSlackSaved,
  Effect.gen(function* () {
    const lookups = yield* ChatLookups;
    const later = yield* ChatLater;
    const jobs = yield* ChatJobs;
    const snapshotScope = snapshotScopeIn(yield* WriteContext, lookups);

    const importSnapshot = Effect.fn("ChatSlackSaved.importSnapshot")(
      function* (
        session: Session,
        workspaceId: ChatWorkspaceId,
        snapshot: SlackSavedSnapshot
      ) {
        yield* Effect.annotateCurrentSpan({
          workspaceId,
          count: snapshot.items.length,
        });
        const unique = [
          ...new Map(
            snapshot.items.map((item) => [keyOf(item), item])
          ).values(),
        ];
        const { writer, known } = yield* snapshotScope(
          session,
          workspaceId,
          snapshot.memberId,
          unique.map((item) => item.conversationId)
        );
        const matched = unique.flatMap((item) => {
          const conversationId = known.get(item.conversationId);
          return conversationId === undefined
            ? []
            : [{ item, row: { ...item, conversationId } }];
        });
        const rows: SlackLaterRow[] = matched.map(({ row }) => row);
        const { removed } = yield* later.replaceSlack(
          {
            accountId: writer.viewer.accountId,
            organizationId: writer.scope.organizationId,
          },
          rows
        );
        const missing = yield* Effect.forEach(
          Map.groupBy(matched, ({ row }) => row.conversationId),
          ([conversationId, group]) =>
            Effect.map(
              lookups.storedMessageIds(
                conversationId,
                group.map(({ row }) => row.messageId)
              ),
              (stored) =>
                group
                  .filter(({ row }) => !stored.has(row.messageId))
                  .map(({ item }) => item)
            )
        ).pipe(Effect.map((groups) => groups.flat()));
        /* Fetching the message as a thread root also stores a top-level message. */
        yield* Effect.forEach(
          missing,
          (target) =>
            jobs.enqueue({
              _tag: "ChatFetchReplies",
              workspaceId: writer.workspaceId,
              conversationId: target.conversationId,
              rootId: target.messageId,
            }),
          { concurrency: 8, discard: true }
        ).pipe(
          Effect.mapError(
            () => new Rejected({ reason: "Saved messages not queued" })
          )
        );
        return {
          saved: rows.length,
          removed,
          fetching: missing.length,
          skipped: unique.length - rows.length,
        };
      }
    );

    return ChatSlackSaved.of({ importSnapshot });
  })
);
