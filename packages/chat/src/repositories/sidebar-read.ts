import type { SealedTables } from "@avazal/crypto/sealed-tables";
import type { Database } from "@avazal/db/client";
import { chatConversation, chatMembership } from "@avazal/db/schema";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type { SidebarPage, SidebarScope } from "@avazal/schema/chat-read-api";
import type { Session } from "@avazal/schema/principal";
import { and, eq, sql } from "drizzle-orm";
import { Effect, Option } from "effect";
import { workspaceOrgs } from "./conversation-detail";
import { groupMemberIds } from "./group-members";
import { titleGroups } from "./group-titles";
import { loadMembers } from "./hydrate";
import { joinedMembership } from "./membership";
import { forViewer } from "./read-viewer";
import { conversationFromRow, workspaceFromRow } from "./rows";
import { ChatConversations, ChatWorkspaces } from "./sealed-tables";
import { sidebarSectionsOf } from "./sidebar-sections";
import { laterOf, slackSidebarOf } from "./sidebar-slack";
import { activeAtOf, mentionedIn, unreadOf } from "./sidebar-unread";
import { mentionTargetsFor, viewerIn } from "./viewer";

export const sidebarRead = (
  db: typeof Database.Service,
  sealed: typeof SealedTables.Service
) => {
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
              .orderBy(sql`${chatConversation.latestMessageAt} desc nulls last`)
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
              conversation.dmMemberId === null ? [] : [conversation.dmMemberId]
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
            sections: yield* sidebarSectionsOf(
              db,
              sealed,
              viewer.accountId,
              slack.settingsOf
            ),
            members,
            orgs: yield* workspaceOrgs(db, sealed, workspaceId),
          });
        })
    );
  return sidebar;
};
