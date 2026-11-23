import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import type { MemberKind } from "@avazal/schema/chat/chat";
import type { SidebarSection } from "@avazal/schema/chat/sidebar/sections";
import type { SlackSidebarPrefs } from "@avazal/schema/chat/sidebar/slack-sidebar";
import { useState } from "react";
import { conversationTitle } from "@/chat/directory/chat-directory";
import { placeHeld } from "@/chat/sidebar/held-place";
import {
  jumpKey,
  newestUnreadId,
  sidebarGroups,
} from "@/chat/sidebar/sidebar-groups";
import { useHeldRow } from "@/chat/sidebar/use-held-row";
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
  openId,
  rows,
  sections,
  slackSidebar,
}: {
  readonly activeId: string | null;
  readonly connection: WorkspaceConnection | null;
  readonly openId: string | null;
  readonly rows: readonly SidebarRow[];
  readonly sections: readonly SidebarSection[];
  readonly slackSidebar: SlackSidebarPrefs | null;
}) {
  const { members, now } = useChatDirectory();
  const { preferences } = useChatPreferences();
  const paneHrefs = usePaneHrefs();
  const onScreenId = useShownBlankTab() === null ? activeId : null;
  const state = connection === null ? null : workspaceState(connection);
  const held = useHeldRow(rows, openId);
  const [visited, setVisited] = useState<ReadonlySet<string>>(new Set());
  const groups = placeHeld(rows, held, (placed) =>
    sidebarGroups(sections, placed, activeId, {
      hideMuted: preferences.hideMuted,
      isApp: (conversation) => {
        const memberId = conversation.dmMemberId ?? "";
        const kind = members.get(memberId)?.kind;
        return (
          kind !== undefined &&
          APP_KINDS.has(kind) &&
          (slackSidebar?.agentsInApps === true ||
            !(slackSidebar?.agents ?? []).includes(memberId))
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
    shownConversations(onScreenId, paneHrefs),
    visited
  );
  const visit = (id: string) => {
    const still = ordered
      .filter((row) => row.unread > 0 && row.conversation.id !== id)
      .map(jumpKey)
      .filter((key) => visited.has(key));
    const target = ordered.find((row) => row.conversation.id === id);
    setVisited(
      new Set(target === undefined ? still : [...still, jumpKey(target)])
    );
  };
  return { groups, newestId, state, syncOf, visit };
}
