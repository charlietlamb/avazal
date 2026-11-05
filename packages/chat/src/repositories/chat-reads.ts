import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatEmoji,
  chatMembership,
  chatMessage,
  chatThreadState,
  chatWorkspace,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import {
  ChatAccountStatus,
  type ChatEmoji,
  type Member,
} from "@avazal/schema/chat";
import type {
  ActivityPage,
  ActivityTab,
  ConversationDetail,
  MemberProfile,
  MessagePage,
  SidebarPage,
  SidebarScope,
  ThreadPage,
  ThreadsPage,
  WorkspaceConnection,
} from "@avazal/schema/chat-api";
import {
  ChatAccountId,
  ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { Session } from "@avazal/schema/principal";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  sql,
} from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { messageKey } from "../domain/message-key";
import { operationsOf } from "../domain/operation-availability";
import { newRepliesAfter } from "../domain/thread-unread";
import type { StoredFile } from "../ports/chat-provider";
import { activityHits } from "./activity";
import { conversationDetail, workspaceOrgs } from "./conversation-detail";
import { findMember, searchMembers, visibleFile } from "./directory";
import { groupMemberIds } from "./group-members";
import { titleGroup, titleGroups } from "./group-titles";
import {
  hydrateMessages,
  loadMembers,
  membersOf,
  referencedMembers,
} from "./hydrate";
import { MemberNames, MemberNamesLive } from "./member-names";
import { joinedMembership } from "./membership";
import {
  anchorRow,
  historyState,
  type StreamCursor,
  streamPage,
  threadRepliesOf,
  threadRows,
} from "./message-stream";
import {
  type ConversationRow,
  conversationFromRow,
  type MessageRow,
  workspaceFromRow,
} from "./rows";
import { ChatConversations, ChatWorkspaces } from "./sealed-tables";
import { sidebarSectionsOf } from "./sidebar-sections";
import { laterOf, slackSidebarOf } from "./sidebar-slack";
import { activeAtOf, mentionedIn, unreadOf } from "./sidebar-unread";
import { syncProgress } from "./sync-progress";
import {
  type ConversationViewer,
  mentionTargetsFor,
  type Viewer,
  viewerIn,
  viewerOf,
} from "./viewer";

const THREADS = 20;
const THREAD_PREVIEW = 3;
const toAccountId = Schema.decodeUnknownSync(ChatAccountId);
const toExternalId = Schema.decodeSync(ExternalId);
const toAccountStatus = Schema.decodeUnknownSync(ChatAccountStatus);
const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);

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
  readonly threads: (
    session: Session,
    workspaceId: ChatWorkspaceId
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

export const ChatReadsLive = Layer.effect(
  ChatReads,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const memberNames = yield* MemberNames;

    const forViewer =
      (name: string) =>
      <V extends Viewer, A>(
        find: () => Promise<V | undefined>,
        run: (viewer: V) => Effect.Effect<Option.Option<A>>
      ) =>
        Effect.gen(function* () {
          const viewer = yield* Effect.promise(find);
          return viewer === undefined ? Option.none<A>() : yield* run(viewer);
        }).pipe(Effect.withSpan(`ChatReads.${name}`));

    const conversationsOf = (rows: readonly ConversationRow[]) =>
      Effect.map(sealed.open(ChatConversations, rows), (opened) =>
        opened.map(conversationFromRow)
      );

    const workspaces = (session: Session) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db
            .select({ account: chatAccount, workspace: chatWorkspace })
            .from(chatAccount)
            .innerJoin(
              chatWorkspace,
              eq(chatWorkspace.id, chatAccount.workspaceId)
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
          rows.map((row) => ({ ...row.workspace, account: row.account }))
        );
        const progress = yield* Effect.promise(() =>
          syncProgress(
            db,
            rows.map((row) => row.account.id)
          )
        );
        return opened
          .map(({ account, ...workspace }) => ({
            account,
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
                status: toAccountStatus(row.account.status),
                operations: operationsOf({
                  provider: row.workspace.provider,
                  status: toAccountStatus(row.account.status),
                  scope: row.account.scope,
                }),
              },
              sync: progress.get(row.account.id) ?? null,
            })
          );
      }).pipe(Effect.withSpan("ChatReads.workspaces"));

    const sidebar = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      scope: SidebarScope = "imported"
    ) =>
      forViewer("sidebar")(
        () => viewerIn(db, session, workspaceId),
        (viewer) =>
          Effect.gen(function* () {
            const [workspace] = yield* sealed.open(ChatWorkspaces, [
              viewer.workspace,
            ]);
            if (workspace === undefined) {
              return Option.none<SidebarPage>();
            }
            const targets = yield* Effect.promise(() =>
              mentionTargetsFor(db, viewer)
            );
            const rows = yield* Effect.promise(() =>
              db
                .select({
                  conversation: chatConversation,
                  muted: chatMembership.muted,
                  closed: chatMembership.closed,
                  unread: unreadOf(viewer),
                  mentioned: unreadOf(viewer, mentionedIn(targets)),
                  activeAt: activeAtOf(viewer),
                })
                .from(chatMembership)
                .innerJoin(
                  chatConversation,
                  eq(chatConversation.id, chatMembership.conversationId)
                )
                .where(
                  and(
                    eq(chatMembership.accountId, viewer.accountId),
                    joinedMembership,
                    scope === "imported" &&
                      viewer.workspace.importMode === "selected"
                      ? eq(chatConversation.importEnabled, true)
                      : undefined
                  )
                )
                .orderBy(
                  sql`${chatConversation.latestMessageAt} desc nulls last`
                )
            );
            const opened = yield* sealed.open(
              ChatConversations,
              rows.map(({ conversation, ...membership }) => ({
                ...conversation,
                membership,
              }))
            );
            const conversations = yield* titleGroups(
              db,
              sealed,
              viewer.memberId,
              opened.map(conversationFromRow)
            );
            const groupMembers = yield* groupMemberIds(db, conversations);
            const members = yield* loadMembers(db, sealed, workspaceId, [
              ...conversations.flatMap((conversation) =>
                conversation.dmMemberId === null
                  ? []
                  : [conversation.dmMemberId]
              ),
              ...[...groupMembers.values()].flat(),
            ]);
            const slack = yield* slackSidebarOf(db, sealed, viewer.accountId);
            return Option.some<SidebarPage>({
              workspace: workspaceFromRow(workspace),
              slackSidebar: slack.prefs,
              rows: opened.flatMap(({ membership }, index) => {
                const conversation = conversations[index];
                if (conversation === undefined) {
                  return [];
                }
                const direct =
                  conversation.kind === "dm" || conversation.kind === "group";
                return [
                  {
                    conversation,
                    unread: membership.unread,
                    mentions: direct ? membership.unread : membership.mentioned,
                    muted: membership.muted,
                    closed: membership.closed,
                    groupMemberIds: groupMembers.get(conversation.id),
                    activeAt: laterOf(
                      membership.activeAt,
                      slack.latestAt(conversation.externalId)
                    ),
                  },
                ];
              }),
              sections: yield* sidebarSectionsOf(db, sealed, viewer.accountId),
              members,
              orgs: yield* workspaceOrgs(db, sealed, workspaceId),
            });
          })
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
              members: yield* membersOf(
                db,
                sealed,
                conversation.workspaceId,
                hydrated,
                [
                  ...(conversation.dmMemberId === null
                    ? []
                    : [conversation.dmMemberId]),
                ]
              ),
              readCursor: readCursorOf(viewer, conversation.id),
              hasOlder: page.hasOlder || backfilling,
              hasNewer: page.hasNewer,
              backfilling,
              historyCut: history.cut,
            });
          })
      );

    const threadPage = (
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
          members: yield* membersOf(db, sealed, workspaceId, [
            hydratedRoot,
            ...hydratedReplies,
          ]),
          missingReplies:
            (hydratedRoot.thread?.replyCount ?? 0) > hydratedReplies.length,
        } satisfies ThreadPage;
      });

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
            const page = yield* threadPage(
              viewer.accountId,
              toWorkspaceId(viewer.workspace.id),
              root,
              yield* Effect.promise(() =>
                threadRows(db, conversationId, rootId)
              )
            );
            return Option.fromNullable(page);
          })
      );

    const activity = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      tab: ActivityTab
    ) =>
      forViewer("activity")(
        () => viewerIn(db, session, workspaceId),
        (viewer) =>
          Effect.gen(function* () {
            const { counts, hits } = yield* Effect.promise(async () =>
              activityHits(db, viewer, await mentionTargetsFor(db, viewer), tab)
            );
            const hydrated = yield* hydrateMessages(
              db,
              sealed,
              viewer.accountId,
              hits.map((entry) => entry.row)
            );
            const byKey = new Map(
              hydrated.map((item) => [
                messageKey(item.conversationId, item.id),
                item,
              ])
            );
            const conversationIds = [
              ...new Set(hits.map((entry) => entry.row.conversationId)),
            ];
            const conversations =
              conversationIds.length === 0
                ? []
                : yield* Effect.promise(() =>
                    db
                      .select()
                      .from(chatConversation)
                      .where(inArray(chatConversation.id, conversationIds))
                  );
            return Option.some<ActivityPage>({
              counts,
              items: hits.flatMap((entry) => {
                const message = byKey.get(
                  messageKey(entry.row.conversationId, entry.row.externalId)
                );
                return message === undefined
                  ? []
                  : [
                      {
                        kind: entry.kind,
                        at: entry.at,
                        message,
                        actorId: entry.actorId,
                        emoji: entry.emoji,
                      },
                    ];
              }),
              conversations: yield* titleGroups(
                db,
                sealed,
                viewer.memberId,
                yield* conversationsOf(conversations)
              ),
              members: yield* membersOf(
                db,
                sealed,
                workspaceId,
                hydrated,
                hits.flatMap((entry) =>
                  entry.actorId === null ? [] : [entry.actorId]
                )
              ),
            });
          })
      );

    const threads = (session: Session, workspaceId: ChatWorkspaceId) =>
      forViewer("threads")(
        () => viewerIn(db, session, workspaceId),
        (viewer) =>
          Effect.gen(function* () {
            const roots = yield* Effect.promise(() =>
              db
                .select({
                  message: chatMessage,
                  conversation: chatConversation,
                  lastReadId: chatThreadState.lastReadMessageId,
                })
                .from(chatThreadState)
                .innerJoin(
                  chatMessage,
                  and(
                    eq(
                      chatMessage.conversationId,
                      chatThreadState.conversationId
                    ),
                    eq(chatMessage.externalId, chatThreadState.rootMessageId)
                  )
                )
                .innerJoin(
                  chatConversation,
                  eq(chatConversation.id, chatThreadState.conversationId)
                )
                .innerJoin(
                  chatMembership,
                  and(
                    eq(
                      chatMembership.conversationId,
                      chatThreadState.conversationId
                    ),
                    eq(chatMembership.accountId, chatThreadState.accountId),
                    isNull(chatMembership.leftAt)
                  )
                )
                .where(
                  and(
                    eq(chatThreadState.accountId, viewer.accountId),
                    eq(chatThreadState.following, true),
                    gt(chatMessage.replyCount, 0),
                    isNotNull(chatMessage.latestReplyAt)
                  )
                )
                .orderBy(desc(chatMessage.latestReplyAt))
                .limit(THREADS)
            );
            const replies = yield* Effect.promise(() =>
              threadRepliesOf(
                db,
                roots.map((root) => root.message)
              )
            );
            const previews = roots.map((root) => {
              const all =
                replies.get(
                  messageKey(
                    root.message.conversationId,
                    root.message.externalId
                  )
                ) ?? [];
              return { root, all, shown: all.slice(-THREAD_PREVIEW) };
            });
            const hydrated = new Map(
              (yield* hydrateMessages(
                db,
                sealed,
                viewer.accountId,
                previews.flatMap(({ root, shown }) => [root.message, ...shown])
              )).map((message) => [
                messageKey(message.conversationId, message.id),
                message,
              ])
            );
            const hydratedOf = (row: MessageRow) =>
              hydrated.get(messageKey(row.conversationId, row.externalId));
            const memberById = new Map(
              (yield* loadMembers(
                db,
                sealed,
                workspaceId,
                [...hydrated.values()].flatMap(referencedMembers)
              )).map((found) => [found.externalId, found])
            );
            const pages = previews.flatMap(({ root, all, shown }) => {
              const hydratedRoot = hydratedOf(root.message);
              if (hydratedRoot === undefined) {
                return [];
              }
              const hydratedReplies = shown.flatMap(
                (row) => hydratedOf(row) ?? []
              );
              const referenced = new Set(
                [hydratedRoot, ...hydratedReplies].flatMap(referencedMembers)
              );
              return [
                {
                  root: hydratedRoot,
                  replies: hydratedReplies,
                  members: [...memberById.values()].filter((found) =>
                    referenced.has(found.externalId)
                  ),
                  missingReplies:
                    (hydratedRoot.thread?.replyCount ?? 0) >
                    hydratedReplies.length,
                  newReplies: newRepliesAfter(
                    all,
                    root.message.externalId,
                    root.lastReadId,
                    viewer.memberId
                  ),
                },
              ];
            });
            const conversations = new Map(
              (yield* conversationsOf(
                roots.map((root) => root.conversation)
              )).map((conversation) => [conversation.id, conversation])
            );
            return Option.some<ThreadsPage>({
              threads: pages,
              conversations: yield* titleGroups(db, sealed, viewer.memberId, [
                ...conversations.values(),
              ]),
            });
          })
      );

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
      Effect.gen(function* () {
        const viewer = yield* Effect.promise(() =>
          viewerIn(db, session, workspaceId)
        );
        if (viewer === undefined) {
          return Option.none<readonly Member[]>();
        }
        const names = yield* memberNames.of(workspaceId);
        return Option.some(
          yield* searchMembers(db, sealed, workspaceId, names, query, limit)
        );
      }).pipe(Effect.withSpan("ChatReads.members"));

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

    return {
      workspaces,
      sidebar,
      conversation,
      messages,
      replies,
      activity,
      threads,
      emoji,
      member,
      members,
      file,
    };
  })
).pipe(Layer.provide(MemberNamesLive));
