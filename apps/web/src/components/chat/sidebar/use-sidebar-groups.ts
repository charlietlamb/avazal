import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import type { MemberKind } from "@avazal/schema/chat/chat";
import type { SidebarSection } from "@avazal/schema/chat/sidebar/sections";
import type { SlackSidebarPrefs } from "@avazal/schema/chat/sidebar/slack-sidebar";
import { conversationTitle } from "@/chat/directory/chat-directory";
import { newestUnreadId, sidebarGroups } from "@/chat/sidebar/sidebar-groups";
import { useUnreadWalk } from "@/chat/sidebar/use-unread-walk";
import type { ChatView } from "@/chat/view/chat-view";
import { shownConversations } from "@/chat/view/shown-conversations";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import {
  isUnsynced,
  type RowSync,
  type WorkspaceState,
  workspaceState,
} from "@/chat/workspace/workspace-state";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { usePaneHrefs } from "@/panes/pane-store";
import { useShownBlankTab } from "@/tabs/store/tab-store";

const READY = (): RowSync => "ready";

const APP_KINDS: ReadonlySet<MemberKind> = new Set(["bot", "app", "system"]);

const syncOfRows = (
  state: WorkspaceState | null,
  ordered: readonly SidebarRow[]
): ((row: SidebarRow) => RowSync) => {
  if (state !== "connecting" && state !== "syncing") {
    return READY;
  }
  const activeId = ordered.find(isUnsynced)?.conversation.id;
  return (row) => {
    if (!isUnsynced(row)) {
      return "ready";
    }
    return row.conversation.id === activeId ? "active" : "waiting";
  };
};

export function useSidebarGroups({
  activeId,
  connection,
  view,
  rows,
  sections,
  slackSidebar,
}: {
  readonly activeId: string | null;
  readonly connection: WorkspaceConnection | null;
  readonly view: ChatView;
  readonly rows: readonly SidebarRow[];
  readonly sections: readonly SidebarSection[];
  readonly slackSidebar: SlackSidebarPrefs | null;
}) {
  const { members, now } = useChatDirectory();
  const { preferences } = useChatPreferences();
  const paneHrefs = usePaneHrefs();
  const blank = useShownBlankTab() !== null;
  const state = connection === null ? null : workspaceState(connection);
  const { place, holdJump, jumpBack, origin } = useUnreadWalk(
    blank ? null : view,
    sections,
    rows
  );
  const agents = new Set(slackSidebar?.agents);
  const groups = place((placed) =>
    sidebarGroups(sections, placed, origin === undefined ? activeId : origin, {
      hideMuted: preferences.hideMuted,
      isApp: (conversation) => {
        const memberId = conversation.dmMemberId ?? "";
        const kind = members.get(memberId)?.kind;
        return (
          kind !== undefined &&
          APP_KINDS.has(kind) &&
          (slackSidebar?.agentsInApps === true || !agents.has(memberId))
        );
      },
      now: now.getTime(),
      show: preferences.sidebarFilter,
      slack: slackSidebar,
      sort: preferences.sidebarSort,
      title: (conversation) => conversationTitle(conversation, members),
    })
  ).filter(
    (group) => !(preferences.dmsTab && group.section.type === "direct_messages")
  );
  const ordered = groups.flatMap((group) => group.rows);
  const syncOf = syncOfRows(state, ordered);
  const newestId = newestUnreadId(
    ordered,
    shownConversations(blank ? null : activeId, paneHrefs)
  );
  return { groups, holdJump, jumpBack, newestId, state, syncOf };
}
