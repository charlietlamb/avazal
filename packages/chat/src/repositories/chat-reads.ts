import { chatScope } from "@avazal/crypto/scope";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import { scopedKeyring } from "@avazal/crypto/scoped-keyring";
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
import type { Session } from "@avazal/schema/mail";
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
import { activityHits } from "./activity";
import { conversationDetail, workspaceOrgs } from "./conversation-detail";
import { findMember, searchMembers, visibleFile } from "./directory";
import { titleGroup, titleGroups } from "./group-titles";
import { hydrateMessages, loadMembers, membersOf } from "./hydrate";
import { MemberNames, MemberNamesLive } from "./member-names";
import { conversationFromRow, type MessageRow, workspaceFromRow } from "./rows";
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

const streamPage = async (
  db: Db,
  viewer: ConversationViewer,
  cursor: StreamCursor
) => {
  const limit = cursor.limit ?? PAGE;
  const conversationId = viewer.conversation.id;
  if (cursor.after !== undefined) {
    const anchor = await anchorOf(db, conversationId, cursor.after);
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
    const anchor = await anchorOf(db, conversationId, cursor.around);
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
  const anchor =
    cursor.before === undefined
      ? undefined
      : await anchorOf(db, conversationId, cursor.before);
  const older = await pageFrom(
    db,
    conversationId,
    "older",
    anchor,
    false,
    limit
  );
  return {
    rows: older.rows,
    hasOlder: older.more,
    hasNewer: cursor.before !== undefined,
  };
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
    workspaceId: ChatWorkspaceId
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
          { conversations: row.conversations, backfilled: row.backfilled },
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
    const keyring = yield* scopedKeyring(chatScope);
    const memberNames = yield* MemberNames;

    const forViewer =
      (name: string) =>
      <V extends Viewer, A>(
        find: () => Promise<V | undefined>,
        run: (viewer: V, keys: ScopeKeys) => Promise<Option.Option<A>>
      ) =>
        Effect.promise(find).pipe(
          Effect.flatMap((viewer) =>
            viewer === undefined
              ? Effect.succeed(Option.none<A>())
              : keyring
                  .one(viewer.workspace.id)
                  .pipe(
                    Effect.flatMap((keys) =>
                      Effect.promise(() => run(viewer, keys))
                    )
                  )
          ),
          Effect.withSpan(`ChatReads.${name}`)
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
        const opened = yield* Effect.forEach(rows, (row) =>
          Effect.map(keyring.one(row.workspace.id), (keys) => ({
            account: row.account,
            workspace: workspaceFromRow(keys, row.workspace),
          }))
        );
        const progress = yield* Effect.promise(() =>
          syncProgress(
            db,
            rows.map((row) => row.account.id)
          )
        );
        return opened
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
              },
              sync: progress.get(row.account.id) ?? null,
            })
          );
      }).pipe(Effect.withSpan("ChatReads.workspaces"));

    const sidebar = (session: Session, workspaceId: ChatWorkspaceId) =>
      forViewer("sidebar")(
        () => viewerIn(db, session, workspaceId),
        async (viewer, keys) => {
          const targets = await mentionTargetsFor(db, viewer);
          const rows = await db
            .select({
              conversation: chatConversation,
              muted: chatMembership.muted,
              closed: chatMembership.closed,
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
                isNull(chatMembership.leftAt)
              )
            )
            .orderBy(sql`${chatConversation.latestMessageAt} desc nulls last`);
          const conversations = await titleGroups(
            db,
            keys,
            viewer.memberId,
            rows.map((row) => conversationFromRow(keys, row.conversation))
          );
          const members = await loadMembers(
            db,
            keys,
            workspaceId,
            conversations.flatMap((conversation) =>
              conversation.dmMemberId === null ? [] : [conversation.dmMemberId]
            )
          );
          return Option.some<SidebarPage>({
            workspace: workspaceFromRow(keys, viewer.workspace),
            rows: rows.flatMap((row, index) => {
              const conversation = conversations[index];
              if (conversation === undefined) {
                return [];
              }
              const direct =
                conversation.kind === "dm" || conversation.kind === "group";
              return [
                {
                  conversation,
                  unread: row.unread,
                  mentions: direct ? row.unread : row.mentioned,
                  muted: row.muted,
                  closed: row.closed,
                },
              ];
            }),
            members,
            orgs: await workspaceOrgs(db, keys, workspaceId),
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
        async (viewer, keys) => {
          const page = await streamPage(db, viewer, cursor);
          const hydrated = await hydrateMessages(
            db,
            keys,
            viewer.accountId,
            page.rows
          );
          const conversation = await titleGroup(
            db,
            keys,
            viewer.memberId,
            conversationFromRow(keys, viewer.conversation)
          );
          return Option.some<MessagePage>({
            conversation,
            messages: hydrated,
            members: await membersOf(
              db,
              keys,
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
            hasOlder: page.hasOlder,
            hasNewer: page.hasNewer,
          });
        }
      );

    const threadPage = async (
      keys: ScopeKeys,
      accountId: ChatAccountId,
      workspaceId: ChatWorkspaceId,
      root: MessageRow,
      replyRows: readonly MessageRow[]
    ) => {
      const [hydratedRoot, ...hydratedReplies] = await hydrateMessages(
        db,
        keys,
        accountId,
        [root, ...replyRows]
      );
      if (hydratedRoot === undefined) {
        return;
      }
      return {
        root: hydratedRoot,
        replies: hydratedReplies,
        members: await membersOf(db, keys, workspaceId, [
          hydratedRoot,
          ...hydratedReplies,
        ]),
      } satisfies ThreadPage;
    };

    const replies = (
      session: Session,
      conversationId: ConversationId,
      rootId: ExternalId
    ) =>
      forViewer("replies")(
        () => viewerOf(db, session, conversationId),
        async (viewer, keys) => {
          const root = await anchorRow(db, conversationId, rootId);
          if (root === undefined) {
            return Option.none<ThreadPage>();
          }
          const page = await threadPage(
            keys,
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
        async (viewer, keys) => {
          const hits = await activityHits(
            db,
            viewer,
            await mentionTargetsFor(db, viewer),
            tab
          );
          const hydrated = await hydrateMessages(
            db,
            keys,
            viewer.accountId,
            hits.map((entry) => entry.row)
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
            items: hits.flatMap((entry, index) => {
              const message = hydrated[index];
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
              keys,
              viewer.memberId,
              conversations.map((row) => conversationFromRow(keys, row))
            ),
            members: await membersOf(
              db,
              keys,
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
        async (viewer, keys) => {
          const roots = await db
            .select({ message: chatMessage, conversation: chatConversation })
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
              return threadPage(
                keys,
                viewer.accountId,
                workspaceId,
                root.message,
                all.slice(-THREAD_PREVIEW)
              );
            })
          );
          const conversations = new Map(
            roots.map((root) => [
              root.conversation.id,
              conversationFromRow(keys, root.conversation),
            ])
          );
          return Option.some<ThreadsPage>({
            threads: pages.flatMap((page) =>
              page === undefined ? [] : [page]
            ),
            conversations: await titleGroups(db, keys, viewer.memberId, [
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
        async (viewer, keys) =>
          Option.some<ConversationDetail>(
            await conversationDetail(db, keys, viewer)
          )
      );

    const member = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      memberId: ExternalId
    ) =>
      forViewer("member")(
        () => viewerIn(db, session, workspaceId),
        async (_viewer, keys) => {
          const found = await findMember(db, keys, workspaceId, memberId);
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
        const keys = yield* keyring.one(workspaceId);
        const names = yield* memberNames.of(workspaceId);
        return Option.some(
          yield* Effect.promise(() =>
            searchMembers(db, keys, workspaceId, names, query, limit)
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
        async (viewer, keys) =>
          Option.fromNullable(await visibleFile(db, keys, viewer, fileId))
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
