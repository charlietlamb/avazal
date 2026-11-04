import { type Opened, SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatConversationMember,
  chatMember,
  chatMembership,
  chatPresence,
  chatUsergroup,
  chatWorkspace,
} from "@avazal/db/schema";
import type { Conversation, Member, Usergroup } from "@avazal/schema/chat";
import type { MemberProfile, UsergroupPage } from "@avazal/schema/chat-api";
import {
  ChatAccountId,
  ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import type { FileHit, SearchCounts } from "@avazal/schema/chat-search-api";
import type { Session as AuthSession } from "@avazal/schema/principal";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";
import type { SearchPlan } from "../domain/search-plan";
import { findMember } from "./directory";
import { titleGroups } from "./group-titles";
import { hydrateMessages, loadMembers, membersOf } from "./hydrate";
import { MemberNames, MemberNamesLive } from "./member-names";
import {
  messageCounts,
  messageSearch,
  searchMessageRows,
} from "./message-search";
import { presenceFromRow } from "./presence";
import { type ConversationRow, conversationFromRow } from "./rows";
import { ChatConversations, ChatUsergroups } from "./sealed-tables";
import {
  emptyCounts,
  searchChannels,
  searchFiles,
  searchPeople,
} from "./search";
import { tracedQuery } from "./traced-query";
import { type Viewer, viewerIn } from "./viewer";

const toAccountId = Schema.decodeUnknownSync(ChatAccountId);
const toExternalId = Schema.decodeUnknownSync(ExternalId);
const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);

export interface ReachableConversation {
  readonly conversation: ConversationRow;
  readonly joined: boolean;
  readonly viewer: Viewer;
}

export interface DirectoryEntry {
  readonly conversation: Conversation;
  readonly joined: boolean;
}

export interface LocalSearch {
  readonly channels: readonly Conversation[];
  readonly conversations: readonly Conversation[];
  readonly counts: SearchCounts;
  readonly files: readonly FileHit[];
  readonly members: readonly Member[];
  readonly messages: readonly ChatMessage[];
  readonly people: readonly Member[];
}

export interface ChannelEntry extends DirectoryEntry {
  readonly memberCount: number;
}

export interface ChatDirectoryShape {
  readonly channels: (viewer: Viewer) => Effect.Effect<readonly ChannelEntry[]>;
  readonly conversationMembers: (
    viewer: Viewer,
    conversationId: ConversationId
  ) => Effect.Effect<readonly Member[]>;
  readonly conversations: (
    viewer: Viewer,
    externalIds: readonly string[]
  ) => Effect.Effect<ReadonlyMap<string, DirectoryEntry>>;
  readonly hydrate: (
    viewer: Viewer,
    conversationIds: readonly ConversationId[],
    messages: readonly ChatMessage[]
  ) => Effect.Effect<{
    readonly conversations: readonly Conversation[];
    readonly members: readonly Member[];
  }>;
  readonly profile: (
    viewer: Viewer,
    memberId: ExternalId
  ) => Effect.Effect<Option.Option<MemberProfile>>;
  readonly reachable: (
    session: AuthSession,
    conversationId: ConversationId
  ) => Effect.Effect<Option.Option<ReachableConversation>>;
  readonly search: (
    viewer: Viewer,
    plan: SearchPlan
  ) => Effect.Effect<LocalSearch>;
  readonly usergroups: (
    session: AuthSession,
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<Option.Option<UsergroupPage>>;
}

export class ChatDirectory extends Context.Tag("@avazal/chat/ChatDirectory")<
  ChatDirectory,
  ChatDirectoryShape
>() {}

const traced = tracedQuery("ChatDirectory");

const usergroupOf = (
  row: Opened<typeof ChatUsergroups.cells, typeof chatUsergroup.$inferSelect>
): Usergroup => ({
  externalId: toExternalId(row.externalId),
  handle: row.handle,
  name: row.name,
  description: row.description,
  memberIds: row.memberExternalIds.map((id) => toExternalId(id)),
  disabled: row.disabled,
});

const byConversationName = (
  left: { readonly conversation: Conversation },
  right: { readonly conversation: Conversation }
) =>
  (left.conversation.name ?? "").localeCompare(right.conversation.name ?? "");

export const ChatDirectoryLive = Layer.effect(
  ChatDirectory,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const memberNames = yield* MemberNames;

    const reachable = (session: AuthSession, conversationId: ConversationId) =>
      traced("reachable")(async () => {
        const [row] = await db
          .select({
            accountId: chatAccount.id,
            memberId: chatAccount.memberExternalId,
            workspace: chatWorkspace,
            conversation: chatConversation,
            membershipLeftAt: chatMembership.leftAt,
            membershipAccount: chatMembership.accountId,
            membershipPreview: chatMembership.preview,
          })
          .from(chatConversation)
          .innerJoin(
            chatWorkspace,
            eq(chatWorkspace.id, chatConversation.workspaceId)
          )
          .innerJoin(
            chatAccount,
            and(
              eq(chatAccount.workspaceId, chatWorkspace.id),
              eq(chatAccount.userId, session.userId),
              eq(chatAccount.organizationId, session.organizationId),
              eq(chatAccount.status, "active")
            )
          )
          .leftJoin(
            chatMembership,
            and(
              eq(chatMembership.conversationId, chatConversation.id),
              eq(chatMembership.accountId, chatAccount.id)
            )
          )
          .where(eq(chatConversation.id, conversationId))
          .limit(1);
        if (row === undefined) {
          return Option.none<ReachableConversation>();
        }
        const joined =
          row.membershipAccount !== null &&
          row.membershipLeftAt === null &&
          row.membershipPreview !== true;
        const visible = joined || row.conversation.kind === "channel";
        return visible
          ? Option.some<ReachableConversation>({
              viewer: {
                accountId: toAccountId(row.accountId),
                memberId: toExternalId(row.memberId),
                workspace: row.workspace,
              },
              conversation: row.conversation,
              joined,
            })
          : Option.none<ReachableConversation>();
      });

    const conversations = (viewer: Viewer, externalIds: readonly string[]) =>
      Effect.gen(function* () {
        if (externalIds.length === 0) {
          return new Map<string, DirectoryEntry>();
        }
        const rows = yield* Effect.promise(() =>
          db
            .select({
              conversation: chatConversation,
              leftAt: chatMembership.leftAt,
              accountId: chatMembership.accountId,
              preview: chatMembership.preview,
            })
            .from(chatConversation)
            .leftJoin(
              chatMembership,
              and(
                eq(chatMembership.conversationId, chatConversation.id),
                eq(chatMembership.accountId, viewer.accountId)
              )
            )
            .where(
              and(
                eq(chatConversation.workspaceId, viewer.workspace.id),
                inArray(chatConversation.externalId, [...externalIds])
              )
            )
        );
        const opened = yield* sealed.open(
          ChatConversations,
          rows.map(({ conversation, ...membership }) => ({
            ...conversation,
            membership,
          }))
        );
        const titled = yield* titleGroups(
          db,
          sealed,
          viewer.memberId,
          opened.map(conversationFromRow)
        );
        return new Map(
          opened.flatMap(({ externalId, membership }, index) => {
            const conversation = titled[index];
            return conversation === undefined
              ? []
              : [
                  [
                    externalId,
                    {
                      conversation,
                      joined:
                        membership.accountId !== null &&
                        membership.leftAt === null &&
                        membership.preview !== true,
                    },
                  ] as const,
                ];
          })
        );
      }).pipe(Effect.withSpan("ChatDirectory.conversations"));

    const channels = (viewer: Viewer) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db
            .select({
              conversation: chatConversation,
              leftAt: chatMembership.leftAt,
              accountId: chatMembership.accountId,
              preview: chatMembership.preview,
              memberCount: sql<number>`(select count(*)::int from ${chatConversationMember} where ${chatConversationMember.conversationId} = ${chatConversation.id} and not exists (select 1 from ${chatMember} where ${chatMember.workspaceId} = ${chatConversationMember.workspaceId} and ${chatMember.externalId} = ${chatConversationMember.memberExternalId} and ${chatMember.kind} in ('bot', 'app', 'system')))`,
            })
            .from(chatConversation)
            .leftJoin(
              chatMembership,
              and(
                eq(chatMembership.conversationId, chatConversation.id),
                eq(chatMembership.accountId, viewer.accountId)
              )
            )
            .where(
              and(
                eq(chatConversation.workspaceId, viewer.workspace.id),
                inArray(chatConversation.kind, ["channel", "private"])
              )
            )
        );
        const opened = yield* sealed.open(
          ChatConversations,
          rows.map(({ conversation, ...membership }) => ({
            ...conversation,
            membership,
          }))
        );
        return opened
          .flatMap(({ membership, ...conversation }): ChannelEntry[] => {
            const joined =
              membership.accountId !== null &&
              membership.leftAt === null &&
              membership.preview !== true;
            return joined || conversation.kind === "channel"
              ? [
                  {
                    conversation: conversationFromRow(conversation),
                    joined,
                    memberCount: membership.memberCount,
                  },
                ]
              : [];
          })
          .toSorted(byConversationName);
      }).pipe(Effect.withSpan("ChatDirectory.channels"));

    const conversationMembers = (
      viewer: Viewer,
      conversationId: ConversationId
    ) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db
            .select({ externalId: chatConversationMember.memberExternalId })
            .from(chatConversationMember)
            .where(eq(chatConversationMember.conversationId, conversationId))
        );
        const members = yield* loadMembers(
          db,
          sealed,
          toWorkspaceId(viewer.workspace.id),
          rows.map((row) => row.externalId)
        );
        return members.toSorted((left, right) =>
          left.name.localeCompare(right.name)
        );
      }).pipe(Effect.withSpan("ChatDirectory.conversationMembers"));

    const profile = (viewer: Viewer, memberId: ExternalId) =>
      Effect.flatMap(Clock.currentTimeMillis, (millis) =>
        Effect.gen(function* () {
          const workspaceId = toWorkspaceId(viewer.workspace.id);
          const member = yield* findMember(db, sealed, workspaceId, memberId);
          if (member === undefined) {
            return Option.none<MemberProfile>();
          }
          const [row] = yield* Effect.promise(() =>
            db
              .select()
              .from(chatPresence)
              .where(
                and(
                  eq(chatPresence.workspaceId, workspaceId),
                  eq(chatPresence.memberExternalId, memberId)
                )
              )
          );
          return Option.some<MemberProfile>({
            member,
            presence:
              row === undefined ? null : presenceFromRow(row, new Date(millis)),
          });
        }).pipe(Effect.withSpan("ChatDirectory.profile"))
      );

    const usergroups = (session: AuthSession, workspaceId: ChatWorkspaceId) =>
      Effect.gen(function* () {
        const viewer = yield* Effect.promise(() =>
          viewerIn(db, session, workspaceId)
        );
        if (viewer === undefined) {
          return Option.none<UsergroupPage>();
        }
        return yield* Effect.gen(function* () {
          const rows = yield* Effect.promise(() =>
            db
              .select()
              .from(chatUsergroup)
              .where(eq(chatUsergroup.workspaceId, workspaceId))
          );
          const opened = yield* sealed.open(ChatUsergroups, rows);
          const groups = opened
            .map(usergroupOf)
            .toSorted((left, right) => left.name.localeCompare(right.name));
          const members = yield* loadMembers(
            db,
            sealed,
            workspaceId,
            groups.flatMap((group) => group.memberIds)
          );
          return Option.some<UsergroupPage>({ usergroups: groups, members });
        }).pipe(Effect.withSpan("ChatDirectory.usergroups"));
      });

    const related = (
      viewer: Viewer,
      conversationIds: readonly ConversationId[],
      messages: readonly ChatMessage[]
    ) =>
      Effect.gen(function* () {
        const ids = [...new Set(conversationIds)];
        const rows =
          ids.length === 0
            ? []
            : yield* Effect.promise(() =>
                db
                  .select()
                  .from(chatConversation)
                  .where(inArray(chatConversation.id, ids))
              );
        const opened = yield* sealed.open(ChatConversations, rows);
        return {
          conversations: yield* titleGroups(
            db,
            sealed,
            viewer.memberId,
            opened.map(conversationFromRow)
          ),
          members: yield* membersOf(
            db,
            sealed,
            toWorkspaceId(viewer.workspace.id),
            messages
          ),
        };
      });

    const hydrate = (
      viewer: Viewer,
      conversationIds: readonly ConversationId[],
      messages: readonly ChatMessage[]
    ) =>
      related(viewer, conversationIds, messages).pipe(
        Effect.withSpan("ChatDirectory.hydrate")
      );

    const namesFor = (viewer: Viewer, plan: SearchPlan) =>
      plan.text === ""
        ? Effect.succeed([])
        : memberNames.of(toWorkspaceId(viewer.workspace.id));

    const search = (viewer: Viewer, plan: SearchPlan) =>
      Effect.flatMap(namesFor(viewer, plan), (names) =>
        Effect.gen(function* () {
          const query = messageSearch(plan);
          const [rows, counts, files, people, channels] = yield* Effect.all(
            [
              searchMessageRows(db, sealed, viewer, query),
              messageCounts(db, sealed, viewer, query),
              searchFiles(db, sealed, viewer, plan.text),
              searchPeople(db, sealed, viewer, names, plan.text),
              searchChannels(db, sealed, viewer, plan.text),
            ],
            { concurrency: "unbounded" }
          );
          const messages = yield* hydrateMessages(
            db,
            sealed,
            viewer.accountId,
            [...rows]
          );
          const around = yield* related(
            viewer,
            [
              ...messages.map((message) => message.conversationId),
              ...files.flatMap((hit) =>
                hit.conversationId === null ? [] : [hit.conversationId]
              ),
            ],
            messages
          );
          const canvases = files.filter((hit) => hit.file.mode === "canvas");
          return {
            messages,
            files: files.filter((hit) => hit.file.mode !== "canvas"),
            people,
            channels,
            conversations: around.conversations,
            members: around.members,
            counts: {
              ...emptyCounts,
              ...counts,
              files: files.length - canvases.length,
              canvases: canvases.length,
              people: people.length,
              channels: channels.length,
            },
          } satisfies LocalSearch;
        }).pipe(Effect.withSpan("ChatDirectory.search"))
      );

    return ChatDirectory.of({
      channels,
      conversationMembers,
      conversations,
      hydrate,
      profile,
      reachable,
      search,
      usergroups,
    });
  })
).pipe(Layer.provide(MemberNamesLive));
