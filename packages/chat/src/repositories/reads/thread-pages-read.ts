import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import type { ThreadPage, ThreadRef } from "@avazal/schema/chat/api/read";
import {
  type ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { Session } from "@avazal/schema/principal";
import { Effect, Option } from "effect";
import { messageKey } from "../../domain/messages/message-key";
import { forViewer } from "../db/read-viewer";
import { viewerOf } from "../db/viewer";
import {
  hydrateMessages,
  type MemberLoader,
  memberIdsOf,
  sharedMemberLoader,
} from "../hydrate/hydrate";
import {
  anchorRow,
  messagesAt,
  threadRows,
  threadRowsOf,
} from "../messages/message-stream";
import { batchHydration, requestedSpan } from "./batch-hydration";

const threadPageOf = (
  load: MemberLoader,
  workspaceId: ChatWorkspaceId,
  root: ChatMessage | undefined,
  replies: readonly ChatMessage[]
) =>
  root === undefined
    ? Effect.succeed(Option.none<ThreadPage>())
    : Effect.map(
        load(workspaceId, memberIdsOf([root, ...replies])),
        (members) =>
          Option.some<ThreadPage>({
            root,
            replies,
            members,
            missingReplies: (root.thread?.replyCount ?? 0) > replies.length,
          })
      );

export const threadPagesRead = (
  db: typeof Database.Service,
  sealed: typeof SealedTables.Service
) => {
  const { directMembers, viewersIn, hydrateByKey, hydratedIn } = batchHydration(
    db,
    sealed
  );

  const replies = (
    session: Session,
    conversationId: ConversationId,
    rootId: ExternalId
  ) =>
    forViewer("replies")(
      () => viewerOf(db, session, conversationId),
      (viewer) =>
        Effect.gen(function* () {
          const root = yield* Effect.promise(() =>
            anchorRow(db, conversationId, rootId)
          );
          if (root === undefined) {
            return Option.none<ThreadPage>();
          }
          const [hydratedRoot, ...hydratedReplies] = yield* hydrateMessages(
            db,
            sealed,
            viewer.accountId,
            [
              root,
              ...(yield* Effect.promise(() =>
                threadRows(db, conversationId, rootId)
              )),
            ]
          );
          return yield* threadPageOf(
            directMembers,
            toWorkspaceId(viewer.workspace.id),
            hydratedRoot?.id === root.externalId ? hydratedRoot : undefined,
            hydratedReplies
          );
        })
    );

  const threadPages = (
    session: Session,
    workspaceId: ChatWorkspaceId,
    threads: readonly ThreadRef[]
  ) =>
    Effect.gen(function* () {
      const viewers = yield* viewersIn(
        session,
        workspaceId,
        threads.map((thread) => thread.conversationId)
      );
      const [viewer] = viewers.values();
      const refs = threads
        .filter((thread) => viewers.has(thread.conversationId))
        .map((thread) => ({
          conversationId: thread.conversationId,
          externalId: thread.rootId,
        }));
      const [roots, replyRows, load] = yield* Effect.all(
        [
          Effect.promise(() => messagesAt(db, refs)),
          Effect.promise(() => threadRowsOf(db, refs)),
          sharedMemberLoader(db, sealed),
        ],
        { concurrency: "unbounded" }
      );
      const hydrated = yield* hydrateByKey(viewer, [
        ...roots,
        ...[...replyRows.values()].flat(),
      ]);
      const entries = refs.flatMap((ref) => {
        const key = messageKey(ref.conversationId, ref.externalId);
        const root = hydrated.get(key);
        return root === undefined
          ? []
          : [{ root, replies: hydratedIn(hydrated, replyRows.get(key) ?? []) }];
      });
      yield* load(
        workspaceId,
        entries.flatMap((entry) => memberIdsOf([entry.root, ...entry.replies]))
      );
      return (yield* Effect.forEach(entries, (entry) =>
        threadPageOf(load, workspaceId, entry.root, entry.replies)
      )).flatMap(Option.toArray);
    }).pipe(requestedSpan("threadPages", threads.length));

  return { replies, threadPages };
};
