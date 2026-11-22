import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatEmoji,
  chatMember,
  chatWorkspace,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import type {
  ActivityPage,
  ActivityTab,
  ConversationDetail,
  MemberProfile,
  MessagePage,
  SidebarPage,
  SidebarScope,
  ThreadPage,
  ThreadRef,
  ThreadsPage,
} from "@avazal/schema/chat/api/read";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import type { ChatEmoji, Member } from "@avazal/schema/chat/chat";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
  toAccountId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import type { ChatArrived } from "@avazal/schema/chat/live-events";
import type { ChatRole } from "@avazal/schema/chat/operations/operations";
import type { Session } from "@avazal/schema/principal";
import { and, asc, eq } from "drizzle-orm";
import { Context, Effect, Layer, Option } from "effect";
import { operationsOf } from "../domain/operation-availability";
import type { StoredFile } from "../ports/chat-provider-types";
import { activityRead } from "./activity/activity-read";
import { forViewer, openConversations } from "./db/read-viewer";
import { type MessageRow, workspaceFromRow } from "./db/rows";
import { type ConversationViewer, viewerIn, viewerOf } from "./db/viewer";
import {
  hydrateMessages,
  loadMembers,
  type MemberLoader,
  memberIdsOf,
  membersOf,
  sharedMemberLoader,
} from "./hydrate/hydrate";
import { findMember, searchMembers, visibleFile } from "./members/directory";
import { titleGroup } from "./members/group-titles";
import { MemberNames, MemberNamesLive } from "./members/member-names";
import { WorkspaceOrgs, WorkspaceOrgsLive } from "./members/workspace-orgs";
import { conversationDetail } from "./messages/conversation-detail";
import {
  anchorRow,
  arrivedRows,
  historyState,
  type StreamCursor,
  streamPage,
  threadRows,
} from "./messages/message-stream";
import { threadsRead } from "./messages/threads-read";
import { ChatWorkspaces } from "./sealing/sealed-tables";
import { sidebarRead } from "./sidebar/sidebar-read";
import { syncProgress } from "./sync-progress";

const readCursorOf = (
  viewer: ConversationViewer,
  conversationId: ConversationId
): MessagePage["readCursor"] =>
  viewer.lastReadMessageId === null || viewer.lastReadAt === null
    ? null
    : {
        conversationId,
        messageId: toExternalId(viewer.lastReadMessageId),
        at: viewer.lastReadAt,
      };

export interface ChatReadsShape {
  readonly activity: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    tab: ActivityTab
  ) => Effect.Effect<Option.Option<ActivityPage>>;
  readonly arrived: (
    session: Session,
    conversationId: ConversationId,
    messageIds: readonly ExternalId[]
  ) => Effect.Effect<Option.Option<ChatArrived>>;
  readonly conversation: (
    session: Session,
    conversationId: ConversationId
  ) => Effect.Effect<Option.Option<ConversationDetail>>;
  readonly emoji: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<Option.Option<readonly ChatEmoji[]>>;
  readonly file: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    fileId: ExternalId
  ) => Effect.Effect<Option.Option<StoredFile>>;
  readonly member: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    memberId: ExternalId
  ) => Effect.Effect<Option.Option<MemberProfile>>;
  readonly members: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    query: string,
    limit?: number
  ) => Effect.Effect<Option.Option<readonly Member[]>>;
  readonly messages: (
    session: Session,
    conversationId: ConversationId,
    cursor: StreamCursor
  ) => Effect.Effect<Option.Option<MessagePage>>;
  readonly pages: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    conversationIds: readonly ConversationId[]
  ) => Effect.Effect<readonly MessagePage[]>;
  readonly replies: (
    session: Session,
    conversationId: ConversationId,
    rootId: ExternalId
  ) => Effect.Effect<Option.Option<ThreadPage>>;
  readonly sidebar: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    scope?: SidebarScope
  ) => Effect.Effect<Option.Option<SidebarPage>>;
  readonly threadPages: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    threads: readonly ThreadRef[]
  ) => Effect.Effect<readonly ThreadPage[]>;
  readonly threads: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    limit?: number
  ) => Effect.Effect<Option.Option<ThreadsPage>>;
  readonly workspaces: (
    session: Session
  ) => Effect.Effect<readonly WorkspaceConnection[]>;
}

export class ChatReads extends Context.Tag("@avazal/chat/ChatReads")<
  ChatReads,
  ChatReadsShape
>() {}

const traced = tracedQuery("ChatReads");

const PAGES_CONCURRENCY = 4;

const roleOf = (member: {
  readonly isAdmin: boolean | null;
  readonly isGuest: boolean | null;
}): ChatRole => {
  if (member.isAdmin === true) {
    return "admin";
  }
  return member.isGuest === true ? "guest" : "member";
};

export const ChatReadsLive = Layer.effect(
  ChatReads,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const memberNames = yield* MemberNames;

    const conversationsOf = openConversations(sealed);

    const workspaces = (session: Session) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db
            .select({
              account: chatAccount,
              workspace: chatWorkspace,
              isAdmin: chatMember.isAdmin,
              isGuest: chatMember.isGuest,
            })
            .from(chatAccount)
            .innerJoin(
              chatWorkspace,
              eq(chatWorkspace.id, chatAccount.workspaceId)
            )
            .leftJoin(
              chatMember,
              and(
                eq(chatMember.workspaceId, chatAccount.workspaceId),
                eq(chatMember.externalId, chatAccount.memberExternalId)
              )
            )
            .where(
              and(
                eq(chatAccount.userId, session.userId),
                eq(chatAccount.organizationId, session.organizationId)
              )
            )
        );
        if (rows.length === 0) {
          return [];
        }
        const opened = yield* sealed.open(
          ChatWorkspaces,
          rows.map((row) => ({
            ...row.workspace,
            account: row.account,
            role: roleOf(row),
          }))
        );
        const progress = yield* Effect.promise(() =>
          syncProgress(
            db,
            rows.map((row) => row.account.id)
          )
        );
        return opened
          .map(({ account, role, ...workspace }) => ({
            account,
            role,
            workspace: workspaceFromRow(workspace),
          }))
          .toSorted((left, right) =>
            left.workspace.name.localeCompare(right.workspace.name)
          )
          .map(
            (row): WorkspaceConnection => ({
              workspace: row.workspace,
              account: {
                id: toAccountId(row.account.id),
                workspaceId: row.workspace.id,
                memberId: toExternalId(row.account.memberExternalId),
                status: row.account.status,
                operations: operationsOf({
                  provider: row.workspace.provider,
                  status: row.account.status,
                  scope: row.account.scope,
                  role: row.role,
                }),
              },
              sync: progress.get(row.account.id) ?? null,
            })
          );
      }).pipe(Effect.withSpan("ChatReads.workspaces"));

    const sidebar = sidebarRead(db, sealed, yield* WorkspaceOrgs);

    const directMembers: MemberLoader = (workspaceId, memberIds) =>
      loadMembers(db, sealed, workspaceId, memberIds);

    const messagePage = (
      load: MemberLoader,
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
            const importable =
              viewer.workspace.importMode === "all" ||
              viewer.conversation.importEnabled;
            const history =
              page.hasOlder || !importable
                ? { importing: false, cut: false }
                : historyState(viewer.conversation);
            const backfilling = history.importing;
            const hydrated = yield* hydrateMessages(
              db,
              sealed,
              viewer.accountId,
              page.rows
            );
            const titled = yield* titleGroup(
              db,
              sealed,
              viewer.memberId,
              opened
            );
            const conversation = viewer.preview
              ? { ...titled, preview: true }
              : titled;
            return Option.some<MessagePage>({
              conversation,
              messages: hydrated,
              members: yield* load(
                conversation.workspaceId,
                memberIdsOf(
                  hydrated,
                  conversation.dmMemberId === null
                    ? []
                    : [conversation.dmMemberId]
                )
              ),
              readCursor: readCursorOf(viewer, conversation.id),
              hasOlder: page.hasOlder || backfilling,
              hasNewer: page.hasNewer,
              backfilling,
              historyCut: history.cut,
            });
          })
      );

    const messages = (
      session: Session,
      conversationId: ConversationId,
      cursor: StreamCursor
    ) => messagePage(directMembers, session, conversationId, cursor);

    const pages = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      conversationIds: readonly ConversationId[]
    ) =>
      Effect.flatMap(sharedMemberLoader(db, sealed), (load) =>
        Effect.forEach(
          conversationIds,
          (conversationId) => messagePage(load, session, conversationId, {}),
          { concurrency: PAGES_CONCURRENCY }
        )
      ).pipe(
        Effect.map((found) =>
          found
            .flatMap(Option.toArray)
            .filter((page) => page.conversation.workspaceId === workspaceId)
        ),
        Effect.withSpan("ChatReads.pages", {
          attributes: { requested: conversationIds.length },
        })
      );

    const arrived = (
      session: Session,
      conversationId: ConversationId,
      messageIds: readonly ExternalId[]
    ) =>
      forViewer("arrived")(
        () => viewerOf(db, session, conversationId),
        (viewer) =>
          Effect.gen(function* () {
            const messages = yield* hydrateMessages(
              db,
              sealed,
              viewer.accountId,
              yield* Effect.promise(() =>
                arrivedRows(db, conversationId, messageIds)
              )
            );
            return Option.some({
              conversationId,
              messages,
              members: yield* membersOf(
                db,
                sealed,
                toWorkspaceId(viewer.workspace.id),
                messages
              ),
            });
          })
      );

    const threadPage = (
      load: MemberLoader,
      accountId: ChatAccountId,
      workspaceId: ChatWorkspaceId,
      root: MessageRow,
      replyRows: readonly MessageRow[]
    ) =>
      Effect.gen(function* () {
        const [hydratedRoot, ...hydratedReplies] = yield* hydrateMessages(
          db,
          sealed,
          accountId,
          [root, ...replyRows]
        );
        if (hydratedRoot?.id !== root.externalId) {
          return;
        }
        return {
          root: hydratedRoot,
          replies: hydratedReplies,
          members: yield* load(
            workspaceId,
            memberIdsOf([hydratedRoot, ...hydratedReplies])
          ),
          missingReplies:
            (hydratedRoot.thread?.replyCount ?? 0) > hydratedReplies.length,
        } satisfies ThreadPage;
      });

    const replyPage = (
      load: MemberLoader,
      session: Session,
      { conversationId, rootId }: ThreadRef,
      onlyIn?: ChatWorkspaceId
    ) =>
      forViewer("replies")(
        () => viewerOf(db, session, conversationId),
        (viewer) =>
          Effect.gen(function* () {
            const workspaceId = toWorkspaceId(viewer.workspace.id);
            const root =
              onlyIn === undefined || onlyIn === workspaceId
                ? yield* Effect.promise(() =>
                    anchorRow(db, conversationId, rootId)
                  )
                : undefined;
            if (root === undefined) {
              return Option.none<ThreadPage>();
            }
            const page = yield* threadPage(
              load,
              viewer.accountId,
              workspaceId,
              root,
              yield* Effect.promise(() =>
                threadRows(db, conversationId, rootId)
              )
            );
            return Option.fromNullable(page);
          })
      );

    const replies = (
      session: Session,
      conversationId: ConversationId,
      rootId: ExternalId
    ) => replyPage(directMembers, session, { conversationId, rootId });

    const threadPages = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      threads: readonly ThreadRef[]
    ) =>
      Effect.flatMap(sharedMemberLoader(db, sealed), (load) =>
        Effect.forEach(
          threads,
          (thread) => replyPage(load, session, thread, workspaceId),
          { concurrency: PAGES_CONCURRENCY }
        )
      ).pipe(
        Effect.map((found) => found.flatMap(Option.toArray)),
        Effect.withSpan("ChatReads.threadPages", {
          attributes: { requested: threads.length },
        })
      );

    const activity = activityRead(db, sealed);

    const threads = threadsRead(db, sealed);

    const emoji = (session: Session, workspaceId: ChatWorkspaceId) =>
      traced("emoji")(async () => {
        const viewer = await viewerIn(db, session, workspaceId);
        if (viewer === undefined) {
          return Option.none<readonly ChatEmoji[]>();
        }
        const rows = await db
          .select({
            name: chatEmoji.name,
            url: chatEmoji.url,
            aliasFor: chatEmoji.aliasFor,
          })
          .from(chatEmoji)
          .where(eq(chatEmoji.workspaceId, workspaceId))
          .orderBy(asc(chatEmoji.name));
        return Option.some<readonly ChatEmoji[]>(rows);
      });

    const conversation = (session: Session, conversationId: ConversationId) =>
      forViewer("conversation")(
        () => viewerOf(db, session, conversationId),
        (viewer) =>
          Effect.map(
            conversationDetail(db, sealed, viewer),
            Option.fromNullable
          )
      );

    const member = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      memberId: ExternalId
    ) =>
      forViewer("member")(
        () => viewerIn(db, session, workspaceId),
        () =>
          Effect.map(findMember(db, sealed, workspaceId, memberId), (found) =>
            Option.map(
              Option.fromNullable(found),
              (profile): MemberProfile => ({
                member: profile,
                presence: null,
              })
            )
          )
      );

    const members = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      query: string,
      limit?: number
    ) =>
      forViewer("members")(
        () => viewerIn(db, session, workspaceId),
        () =>
          Effect.gen(function* () {
            const names = yield* memberNames.of(workspaceId);
            return Option.some(
              yield* searchMembers(db, sealed, workspaceId, names, query, limit)
            );
          })
      );

    const file = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      fileId: ExternalId
    ) =>
      forViewer("file")(
        () => viewerIn(db, session, workspaceId),
        (viewer) =>
          Effect.map(
            visibleFile(db, sealed, viewer, fileId),
            Option.fromNullable
          )
      );

    return ChatReads.of({
      workspaces,
      sidebar,
      conversation,
      messages,
      pages,
      arrived,
      replies,
      threadPages,
      activity,
      threads,
      emoji,
      member,
      members,
      file,
    });
  })
).pipe(Layer.provide(Layer.merge(MemberNamesLive, WorkspaceOrgsLive)));
