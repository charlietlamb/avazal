import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { chatConversation, chatMembership } from "@avazal/db/schema";
import type { SidebarPage, SidebarScope } from "@avazal/schema/chat/api/read";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { and, eq, sql } from "drizzle-orm";
import { Effect, Option } from "effect";
import { forViewer } from "../db/read-viewer";
import { conversationFromRow, workspaceFromRow } from "../db/rows";
import {
  mentionTargetsFor,
  personalTargets,
  type Viewer,
  viewerIn,
} from "../db/viewer";
import { loadMembers } from "../hydrate/hydrate";
import { channelOrgIds } from "../members/channel-orgs";
import { groupMemberIds } from "../members/group-members";
import { titleGroups } from "../members/group-titles";
import { joinedMembership } from "../members/membership";
import type { WorkspaceOrgs } from "../members/workspace-orgs";
import { ChatConversations, ChatWorkspaces } from "../sealing/sealed-tables";
import { sidebarSectionsOf } from "./sidebar-sections";
import { laterOf, slackSidebarOf } from "./sidebar-slack";
import { sidebarThreads } from "./sidebar-threads";
import { activeOf, mentionedIn, sinceRead, unreadOf } from "./sidebar-unread";

export const sidebarRead = (
  db: typeof Database.Service,
  sealed: typeof SealedTables.Service,
  orgs: typeof WorkspaceOrgs.Service
) => {
  const membershipRows = (
    viewer: Viewer,
    scope: SidebarScope,
    targets: readonly string[]
  ) => {
    const active = activeOf(db, viewer);
    return db
      .select({
        conversation: chatConversation,
        muted: chatMembership.muted,
        closed: chatMembership.closed,
        unread: sinceRead(active.at, unreadOf(viewer)),
        mentioned: sinceRead(
          active.at,
          sql`case when ${chatMembership.muted}
            then ${unreadOf(viewer, mentionedIn(personalTargets(targets)))}
            else ${unreadOf(viewer, mentionedIn(targets))} end`
        ),
        activeAt: active.at,
      })
      .from(chatMembership)
      .innerJoin(
        chatConversation,
        eq(chatConversation.id, chatMembership.conversationId)
      )
      .crossJoinLateral(active)
      .where(
        and(
          eq(chatMembership.accountId, viewer.accountId),
          joinedMembership,
          scope === "imported" && viewer.workspace.importMode === "selected"
            ? eq(chatConversation.importEnabled, true)
            : undefined
        )
      )
      .orderBy(sql`${chatConversation.latestMessageAt} desc nulls last`);
  };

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
          const {
            rows,
            threadSidebar: { threads, slack },
            workspaceOrgs,
          } = yield* Effect.all(
            {
              rows: Effect.promise(() =>
                membershipRows(viewer, scope, targets)
              ),
              threadSidebar: Effect.gen(function* () {
                const view = yield* slackSidebarOf(
                  db,
                  sealed,
                  viewer.accountId
                );
                return yield* Effect.all(
                  {
                    threads: Effect.promise(() =>
                      sidebarThreads(db, viewer, targets, view.followAll)
                    ),
                    slack: sidebarSectionsOf(
                      db,
                      sealed,
                      viewer.accountId,
                      view.settingsOf
                    ).pipe(Effect.map((sections) => ({ ...view, sections }))),
                  },
                  { concurrency: "unbounded" }
                );
              }),
              workspaceOrgs: orgs.of(workspaceId),
            },
            { concurrency: "unbounded" }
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
          const [groupMembers, channelOrgs] = yield* Effect.all(
            [
              groupMemberIds(db, conversations),
              channelOrgIds(db, conversations),
            ],
            { concurrency: "unbounded" }
          );
          const members = yield* loadMembers(db, sealed, workspaceId, [
            ...conversations.flatMap((conversation) =>
              conversation.dmMemberId === null ? [] : [conversation.dmMemberId]
            ),
            ...[...groupMembers.values()].flat(),
          ]);
          return Option.some<SidebarPage>({
            workspace: workspaceFromRow(workspace),
            threads,
            slackSidebar: slack.prefs,
            slackNotifications: slack.notifications,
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
                  externalOrgIds: channelOrgs.get(conversation.id),
                  activeAt: laterOf(
                    membership.activeAt,
                    slack.latestAt(conversation.externalId)
                  ),
                },
              ];
            }),
            sections: slack.sections,
            members,
            orgs: workspaceOrgs,
          });
        })
    );
  return sidebar;
};
