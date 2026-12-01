import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import type { MessagePage } from "@avazal/schema/chat/api/read";
import {
  type ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { Effect, Option } from "effect";
import { forViewer, openConversations } from "../db/read-viewer";
import { viewerOf } from "../db/viewer";
import {
  hydrateMessages,
  membersOf,
  sharedMemberLoader,
} from "../hydrate/hydrate";
import { titleGroup, titleGroups } from "../members/group-titles";
import {
  arrivedRows,
  latestPages,
  type StreamCursor,
  streamPage,
} from "../messages/message-stream";
import { batchHydration, requestedSpan } from "./batch-hydration";
import { messagePageOf, pageMemberIds } from "./message-page";

export const messagesRead = (
  db: typeof Database.Service,
  sealed: typeof SealedTables.Service
) => {
  const conversationsOf = openConversations(sealed);
  const { directMembers, viewersIn, hydrateByKey, hydratedIn } = batchHydration(
    db,
    sealed
  );

  const messages = (
    session: Session,
    conversationId: ConversationId,
    cursor: StreamCursor
  ) =>
    forViewer("messages")(
      () => viewerOf(db, session, conversationId),
      (viewer) =>
        Effect.gen(function* () {
          const [opened] = yield* conversationsOf([viewer.conversation]);
          if (opened === undefined) {
            return Option.none<MessagePage>();
          }
          const page = yield* Effect.promise(() =>
            streamPage(db, viewer, cursor)
          );
          const hydrated = yield* hydrateMessages(
            db,
            sealed,
            viewer.accountId,
            page.rows
          );
          const titled = yield* titleGroup(db, sealed, viewer.memberId, opened);
          return Option.some(
            yield* messagePageOf(
              directMembers,
              viewer,
              titled,
              page,
              hydrated,
              pageMemberIds(titled, hydrated)
            )
          );
        })
    );

  const pages = (
    session: Session,
    workspaceId: ChatWorkspaceId,
    conversationIds: readonly ConversationId[]
  ) =>
    Effect.gen(function* () {
      const viewers = yield* viewersIn(session, workspaceId, conversationIds);
      const [viewer] = viewers.values();
      const opened = yield* conversationsOf(
        [...viewers.values()].map((found) => found.conversation)
      );
      const latest = yield* Effect.promise(() =>
        latestPages(
          db,
          opened.map((conversation) => conversation.id)
        )
      );
      const [hydrated, titled, load] = yield* Effect.all(
        [
          hydrateByKey(
            viewer,
            [...latest.values()].flatMap((page) => page.rows)
          ),
          viewer === undefined
            ? Effect.succeed([])
            : titleGroups(db, sealed, viewer.memberId, opened),
          sharedMemberLoader(db, sealed),
        ],
        { concurrency: "unbounded" }
      );
      const entries = titled.flatMap((conversation) => {
        const page = latest.get(conversation.id);
        const owner = viewers.get(conversation.id);
        if (page === undefined || owner === undefined) {
          return [];
        }
        const pageMessages = hydratedIn(hydrated, page.rows);
        return [
          {
            owner,
            conversation,
            page,
            messages: pageMessages,
            memberIds: pageMemberIds(conversation, pageMessages),
          },
        ];
      });
      yield* load(
        workspaceId,
        entries.flatMap((entry) => entry.memberIds)
      );
      const found = new Map(
        entries.map((entry) => [entry.conversation.id as string, entry])
      );
      return yield* Effect.forEach(
        conversationIds.flatMap((id) => found.get(id) ?? []),
        (entry) =>
          messagePageOf(
            load,
            entry.owner,
            entry.conversation,
            entry.page,
            entry.messages,
            entry.memberIds
          )
      );
    }).pipe(requestedSpan("pages", conversationIds.length));

  const arrived = (
    session: Session,
    conversationId: ConversationId,
    messageIds: readonly ExternalId[]
  ) =>
    forViewer("arrived")(
      () => viewerOf(db, session, conversationId),
      (viewer) =>
        Effect.gen(function* () {
          const arrivedMessages = yield* hydrateMessages(
            db,
            sealed,
            viewer.accountId,
            yield* Effect.promise(() =>
              arrivedRows(db, conversationId, messageIds)
            )
          );
          return Option.some({
            conversationId,
            messages: arrivedMessages,
            members: yield* membersOf(
              db,
              sealed,
              toWorkspaceId(viewer.workspace.id),
              arrivedMessages
            ),
          });
        })
    );

  return { messages, pages, arrived };
};
