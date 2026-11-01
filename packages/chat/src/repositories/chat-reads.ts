import { sealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatEmoji,
  chatMembership,
  chatMessage,
  chatSyncState,
  chatThreadState,
  chatWorkspace,
} from "@avazal/db/schema";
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
import type { ChatFile } from "@avazal/schema/chat-message";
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
  ne,
  or,
  sql,
} from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { operationsOf } from "../domain/operation-availability";
import { newRepliesAfter } from "../domain/thread-unread";
import { activityHits } from "./activity";
import { conversationDetail, workspaceOrgs } from "./conversation-detail";
import { findMember, searchMembers, visibleFile } from "./directory";
import { titleGroup, titleGroups } from "./group-titles";
import { hydrateMessages, loadMembers, membersOf } from "./hydrate";
import { MemberNames, MemberNamesLive } from "./member-names";
import {
  type ConversationRow,
  conversationFromRow,
  type MessageRow,
  workspaceFromRow,
} from "./rows";
import { ChatConversations, ChatWorkspaces } from "./sealed-tables";
import { sidebarSectionsOf } from "./sidebar-sections";
import type { Db } from "./tx";
import {
  type ConversationViewer,
  mentionTargetsFor,
  type Viewer,
  viewerIn,
  viewerOf,
} from "./viewer";

const PAGE = 50;
const THREADS = 20;
const THREAD_PREVIEW = 3;
const toAccountId = Schema.decodeUnknownSync(ChatAccountId);
const toExternalId = Schema.decodeSync(ExternalId);
const toAccountStatus = Schema.decodeUnknownSync(ChatAccountStatus);
const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);

const keyOf = (conversationId: string, messageId: string) =>
  `${conversationId}\u0000${messageId}`;

export interface StreamCursor {
  readonly after?: ExternalId;
  readonly around?: ExternalId;
  readonly before?: ExternalId;
  readonly limit?: number;
}

const inStream = and(
  or(
    isNull(chatMessage.threadRootId),
    eq(chatMessage.threadRootId, chatMessage.externalId),
    eq(chatMessage.isBroadcast, true)
  ),
  or(isNull(chatMessage.deletedAt), gt(chatMessage.replyCount, 0))
);

export const UNREAD_CAP = 100;

const unreadOf = (
  viewer: { readonly memberId: string },
  extra = sql`true`
) => sql<number>`(
  select count(*)::int from (
    select 1 from ${chatMessage}
    where ${chatMessage.conversationId} = ${chatConversation.id}
      and ${chatMessage.sentAt} > coalesce(${chatMembership.lastReadAt}, '-infinity'::timestamptz)
      and ${chatMessage.authorExternalId} is distinct from ${viewer.memberId}
      and ${chatMessage.deletedAt} is null
      and (${chatMessage.threadRootId} is null or ${chatMessage.threadRootId} = ${chatMessage.externalId} or ${chatMessage.isBroadcast})
      and ${extra}
    limit ${UNREAD_CAP}
  ) capped
)`;

const mentionedIn = (targets: readonly string[]) =>
  sql`exists (
    select 1 from chat_mentions mn
    where mn.conversation_id = ${chatMessage.conversationId}
      and mn.message_id = ${chatMessage.externalId}
      and mn.target in (${sql.join(
        targets.map((target) => sql`${target}`),
        sql`, `
      )})
  )`;

const anchorOf = async (db: Db, conversationId: string, messageId: string) => {
  const [anchor] = await db
    .select({ sentAt: chatMessage.sentAt, externalId: chatMessage.externalId })
    .from(chatMessage)
    .where(
      and(
        eq(chatMessage.conversationId, conversationId),
        eq(chatMessage.externalId, messageId)
      )
    );
  return anchor;
};

type Anchor = NonNullable<Awaited<ReturnType<typeof anchorOf>>>;

const pageFrom = async (
  db: Db,
  conversationId: string,
  direction: "older" | "newer",
  anchor: Anchor | undefined,
  inclusive: boolean,
  limit: number
) => {
  const comparison = direction === "older" ? sql`<` : sql`>`;
  const bound =
    anchor === undefined
      ? undefined
      : sql`(${chatMessage.sentAt}, ${chatMessage.externalId}) ${comparison}${inclusive ? sql`=` : sql``} (${anchor.sentAt}::timestamptz, ${anchor.externalId})`;
  const order =
    direction === "older"
      ? [desc(chatMessage.sentAt), desc(chatMessage.externalId)]
      : [asc(chatMessage.sentAt), asc(chatMessage.externalId)];
  const rows = await db
    .select()
    .from(chatMessage)
    .where(and(eq(chatMessage.conversationId, conversationId), inStream, bound))
    .orderBy(...order)
    .limit(limit + 1);
  const more = rows.length > limit;
  const page = rows.slice(0, limit);
  return {
    rows: direction === "older" ? page.reverse() : page,
    more,
  };
};

const NO_PAGE = { rows: [], hasOlder: false, hasNewer: false } as const;

const streamPage = async (
  db: Db,
  viewer: ConversationViewer,
  cursor: StreamCursor
) => {
  const limit = cursor.limit ?? PAGE;
  const conversationId = viewer.conversation.id;
  const messageId = cursor.after ?? cursor.around ?? cursor.before;
  if (messageId === undefined) {
    const latest = await pageFrom(
      db,
      conversationId,
      "older",
      undefined,
      false,
      limit
    );
    return { rows: latest.rows, hasOlder: latest.more, hasNewer: false };
  }
  const anchor = await anchorOf(db, conversationId, messageId);
  if (anchor === undefined) {
    return NO_PAGE;
  }
  if (cursor.after !== undefined) {
    const newer = await pageFrom(
      db,
      conversationId,
      "newer",
      anchor,
      false,
      limit
    );
    return { rows: newer.rows, hasOlder: true, hasNewer: newer.more };
  }
  if (cursor.around !== undefined) {
    const half = Math.floor(limit / 2);
    const older = await pageFrom(
      db,
      conversationId,
      "older",
      anchor,
      true,
      half
    );
    const newer = await pageFrom(
      db,
      conversationId,
      "newer",
      anchor,
      false,
      half
    );
    return {
      rows: [...older.rows, ...newer.rows],
      hasOlder: older.more,
      hasNewer: newer.more,
    };
  }
  const older = await pageFrom(
    db,
    conversationId,
    "older",
    anchor,
    false,
    limit
  );
  return { rows: older.rows, hasOlder: older.more, hasNewer: true };
};

const historyState = async (
  db: Db,
  conversation: {
    readonly id: string;
    readonly workspaceId: string;
    readonly latestMessageAt: Date | null;
  }
) => {
  const [state] = await db
    .select({
      progressAt: chatSyncState.backfillProgressAt,
      completedAt: chatSyncState.backfillCompletedAt,
      pageToken: chatSyncState.backfillPageToken,
    })
    .from(chatSyncState)
    .where(
      and(
        eq(chatSyncState.workspaceId, conversation.workspaceId),
        eq(chatSyncState.resource, `conversation:${conversation.id}`)
      )
    )
    .limit(1);
  if (state?.completedAt) {
    return { importing: false, cut: state.pageToken !== null };
  }
  if (state?.pageToken) {
    return { importing: true, cut: false };
  }
  const reached =
    state?.progressAt != null || conversation.latestMessageAt !== null;
  return { importing: !reached, cut: false };
};

const threadRows = async (db: Db, conversationId: string, rootId: string) =>
  db
    .select()
    .from(chatMessage)
    .where(
      and(
        eq(chatMessage.conversationId, conversationId),
        eq(chatMessage.threadRootId, rootId),
        ne(chatMessage.externalId, rootId)
      )
    )
    .orderBy(asc(chatMessage.sentAt), asc(chatMessage.externalId));

const anchorRow = async (db: Db, conversationId: string, messageId: string) => {
  const [row] = await db
    .select()
    .from(chatMessage)
    .where(
      and(
        eq(chatMessage.conversationId, conversationId),
        eq(chatMessage.externalId, messageId)
      )
    );
  return row;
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
  ) => Effect.Effect<Option.Option<ChatFile>>;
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

const syncProgress = async (db: Db, accountIds: readonly string[]) => {
  const progress = await db
    .select({
      accountId: chatMembership.accountId,
      conversations: sql<number>`count(*)::int`,
      backfilled: sql<number>`count(*) filter (where ${or(
        isNotNull(chatSyncState.backfillProgressAt),
        isNotNull(chatConversation.latestMessageAt)
      )})::int`,
      complete: sql<number>`count(*) filter (where ${or(
        isNotNull(chatSyncState.backfillCompletedAt),
        and(
          isNull(chatSyncState.backfillPageToken),
          or(
            isNotNull(chatSyncState.backfillProgressAt),
            isNotNull(chatConversation.latestMessageAt)
          )
        )
      )})::int`,
    })
    .from(chatMembership)
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMembership.conversationId)
    )
    .leftJoin(
      chatSyncState,
      and(
        eq(chatSyncState.workspaceId, chatConversation.workspaceId),
        eq(
          chatSyncState.resource,
          sql`'conversation:' || ${chatConversation.id}`
        )
      )
    )
    .where(
      and(
        inArray(chatMembership.accountId, [...accountIds]),
        isNull(chatMembership.leftAt)
      )
    )
    .groupBy(chatMembership.accountId);
  return new Map(
    progress.map(
      (row) =>
        [
          row.accountId,
          {
            conversations: row.conversations,
            backfilled: row.backfilled,
            complete: row.complete,
          },
        ] as const
    )
  );
};

const traced =
  (name: string) =>
  <A>(run: () => Promise<A>) =>
    Effect.promise(run).pipe(Effect.withSpan(`ChatReads.${name}`));

export const ChatReadsLive = Layer.effect(
  ChatReads,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* sealedTablesAsync;
    const memberNames = yield* MemberNames;

    const forViewer =
      (name: string) =>
      <V extends Viewer, A>(
        find: () => Promise<V | undefined>,
        run: (viewer: V) => Promise<Option.Option<A>>
      ) =>
        traced(name)(async () => {
          const viewer = await find();
          return viewer === undefined ? Option.none<A>() : run(viewer);
        });

    const conversationsOf = async (rows: readonly ConversationRow[]) =>
      (await sealed.open(ChatConversations, rows)).map(conversationFromRow);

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
        const opened = yield* Effect.promise(() =>
          sealed.open(
            ChatWorkspaces,
            rows.map((row) => ({ ...row.workspace, account: row.account }))
          )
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
        async (viewer) => {
          const [workspace] = await sealed.open(ChatWorkspaces, [
            viewer.workspace,
          ]);
          if (workspace === undefined) {
            return Option.none<SidebarPage>();
          }
          const targets = await mentionTargetsFor(db, viewer);
          const rows = await db
            .select({
              conversation: chatConversation,
              muted: chatMembership.muted,
              closed: chatMembership.closed,
              preview: chatMembership.preview,
              unread: unreadOf(viewer),
              mentioned: unreadOf(viewer, mentionedIn(targets)),
            })
            .from(chatMembership)
            .innerJoin(
              chatConversation,
              eq(chatConversation.id, chatMembership.conversationId)
            )
            .where(
              and(
                eq(chatMembership.accountId, viewer.accountId),
                isNull(chatMembership.leftAt),
                scope === "imported" &&
                  viewer.workspace.importMode === "selected"
                  ? eq(chatConversation.importEnabled, true)
                  : undefined
              )
            )
            .orderBy(sql`${chatConversation.latestMessageAt} desc nulls last`);
          const opened = await sealed.open(
            ChatConversations,
            rows.map(({ conversation, ...membership }) => ({
              ...conversation,
              membership,
            }))
          );
          const previewed = new Set(
            rows.flatMap((row) => (row.preview ? [row.conversation.id] : []))
          );
          const conversations = (
            await titleGroups(
              db,
              sealed,
              viewer.memberId,
              opened.map(conversationFromRow)
            )
          ).map((conversation) =>
            previewed.has(conversation.id)
              ? { ...conversation, preview: true }
              : conversation
          );
          const members = await loadMembers(
            db,
            sealed,
            workspaceId,
            conversations.flatMap((conversation) =>
              conversation.dmMemberId === null ? [] : [conversation.dmMemberId]
            )
          );
          return Option.some<SidebarPage>({
            workspace: workspaceFromRow(workspace),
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
                },
              ];
            }),
            sections: await sidebarSectionsOf(db, sealed, viewer.accountId),
            members,
            orgs: await workspaceOrgs(db, sealed, workspaceId),
          });
        }
      );

    const messages = (
      session: Session,
      conversationId: ConversationId,
      cursor: StreamCursor
    ) =>
      forViewer("messages")(
        () => viewerOf(db, session, conversationId),
        async (viewer) => {
          const [opened] = await conversationsOf([viewer.conversation]);
          if (opened === undefined) {
            return Option.none<MessagePage>();
          }
          const page = await streamPage(db, viewer, cursor);
          const importable =
            viewer.workspace.importMode === "all" ||
            viewer.conversation.importEnabled;
          const history =
            page.hasOlder || !importable
              ? { importing: false, cut: false }
              : await historyState(db, viewer.conversation);
          const backfilling = history.importing;
          const hydrated = await hydrateMessages(
            db,
            sealed,
            viewer.accountId,
            page.rows
          );
          const titled = await titleGroup(db, sealed, viewer.memberId, opened);
          const conversation = viewer.preview
            ? { ...titled, preview: true }
            : titled;
          return Option.some<MessagePage>({
            conversation,
            messages: hydrated,
            members: await membersOf(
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
            readCursor:
              viewer.lastReadMessageId === null || viewer.lastReadAt === null
                ? null
                : {
                    conversationId: conversation.id,
                    messageId: toExternalId(viewer.lastReadMessageId),
                    at: viewer.lastReadAt,
                  },
            hasOlder: page.hasOlder || backfilling,
            hasNewer: page.hasNewer,
            backfilling,
            historyCut: history.cut,
          });
        }
      );

    const threadPage = async (
      accountId: ChatAccountId,
      workspaceId: ChatWorkspaceId,
      root: MessageRow,
      replyRows: readonly MessageRow[]
    ) => {
      const [hydratedRoot, ...hydratedReplies] = await hydrateMessages(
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
        members: await membersOf(db, sealed, workspaceId, [
          hydratedRoot,
          ...hydratedReplies,
        ]),
        missingReplies:
          (hydratedRoot.thread?.replyCount ?? 0) > hydratedReplies.length,
      } satisfies ThreadPage;
    };

    const replies = (
      session: Session,
      conversationId: ConversationId,
      rootId: ExternalId
    ) =>
      forViewer("replies")(
        () => viewerOf(db, session, conversationId),
        async (viewer) => {
          const root = await anchorRow(db, conversationId, rootId);
          if (root === undefined) {
            return Option.none<ThreadPage>();
          }
          const page = await threadPage(
            viewer.accountId,
            toWorkspaceId(viewer.workspace.id),
            root,
            await threadRows(db, conversationId, rootId)
          );
          return Option.fromNullable(page);
        }
      );

    const activity = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      tab: ActivityTab
    ) =>
      forViewer("activity")(
        () => viewerIn(db, session, workspaceId),
        async (viewer) => {
          const hits = await activityHits(
            db,
            viewer,
            await mentionTargetsFor(db, viewer),
            tab
          );
          const hydrated = await hydrateMessages(
            db,
            sealed,
            viewer.accountId,
            hits.map((entry) => entry.row)
          );
          const byKey = new Map(
            hydrated.map((item) => [keyOf(item.conversationId, item.id), item])
          );
          const conversationIds = [
            ...new Set(hits.map((entry) => entry.row.conversationId)),
          ];
          const conversations =
            conversationIds.length === 0
              ? []
              : await db
                  .select()
                  .from(chatConversation)
                  .where(inArray(chatConversation.id, conversationIds));
          return Option.some<ActivityPage>({
            items: hits.flatMap((entry) => {
              const message = byKey.get(
                keyOf(entry.row.conversationId, entry.row.externalId)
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
            conversations: await titleGroups(
              db,
              sealed,
              viewer.memberId,
              await conversationsOf(conversations)
            ),
            members: await membersOf(
              db,
              sealed,
              workspaceId,
              hydrated,
              hits.flatMap((entry) =>
                entry.actorId === null ? [] : [entry.actorId]
              )
            ),
          });
        }
      );

    const threads = (session: Session, workspaceId: ChatWorkspaceId) =>
      forViewer("threads")(
        () => viewerIn(db, session, workspaceId),
        async (viewer) => {
          const roots = await db
            .select({
              message: chatMessage,
              conversation: chatConversation,
              lastReadId: chatThreadState.lastReadMessageId,
            })
            .from(chatThreadState)
            .innerJoin(
              chatMessage,
              and(
                eq(chatMessage.conversationId, chatThreadState.conversationId),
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
            .limit(THREADS);
          const pages = await Promise.all(
            roots.map(async (root) => {
              const all = await threadRows(
                db,
                root.message.conversationId,
                root.message.externalId
              );
              const page = await threadPage(
                viewer.accountId,
                workspaceId,
                root.message,
                all.slice(-THREAD_PREVIEW)
              );
              return (
                page && {
                  ...page,
                  newReplies: newRepliesAfter(
                    all,
                    root.message.externalId,
                    root.lastReadId,
                    viewer.memberId
                  ),
                }
              );
            })
          );
          const conversations = new Map(
            (await conversationsOf(roots.map((root) => root.conversation))).map(
              (conversation) => [conversation.id, conversation]
            )
          );
          return Option.some<ThreadsPage>({
            threads: pages.flatMap((page) =>
              page === undefined ? [] : [page]
            ),
            conversations: await titleGroups(db, sealed, viewer.memberId, [
              ...conversations.values(),
            ]),
          });
        }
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
        async (viewer) =>
          Option.fromNullable(await conversationDetail(db, sealed, viewer))
      );

    const member = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      memberId: ExternalId
    ) =>
      forViewer("member")(
        () => viewerIn(db, session, workspaceId),
        async () => {
          const found = await findMember(db, sealed, workspaceId, memberId);
          return Option.map(
            Option.fromNullable(found),
            (profile): MemberProfile => ({ member: profile, presence: null })
          );
        }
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
          yield* Effect.promise(() =>
            searchMembers(db, sealed, workspaceId, names, query, limit)
          )
        );
      }).pipe(Effect.withSpan("ChatReads.members"));

    const file = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      fileId: ExternalId
    ) =>
      forViewer("file")(
        () => viewerIn(db, session, workspaceId),
        async (viewer) =>
          Option.fromNullable(await visibleFile(db, sealed, viewer, fileId))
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
