import type { SidebarRow, SidebarThreads } from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import {
  type ActivityGroup,
  type ActivityGroupKind,
  activityGroups,
  FOLDED_BY_DEFAULT,
  isConversationTab,
  openConversationId,
  shownRows,
  tabCount,
} from "@/chat/activity/activity-groups";
import { placeHeld } from "@/chat/sidebar/held-place";
import { useHeldRow } from "@/chat/sidebar/use-held-row";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useStoredValue } from "@/lib/storage/use-stored-value";

export interface ActivityList {
  readonly countOf: (tab: ShownActivityTab) => number | null;
  readonly folded: ReadonlySet<ActivityGroupKind>;
  readonly groups: readonly ActivityGroup[];
  readonly openId: ConversationId | null;
  readonly shown: readonly SidebarRow[];
  readonly threaded: ReadonlySet<ConversationId>;
  readonly toggle: (kind: ActivityGroupKind) => void;
}

const parseFolded = (value: string | null): ReadonlySet<ActivityGroupKind> =>
  value === null
    ? FOLDED_BY_DEFAULT
    : new Set(JSON.parse(value) as ActivityGroupKind[]);

/* The sidebar list and the main panel read the same list, so folding a group
   in one changes what J / K step through in the other. */
export function useActivityList({
  requested,
  rows,
  tab,
  threads,
}: {
  readonly requested: ConversationId | undefined;
  readonly rows: readonly SidebarRow[];
  readonly tab: ShownActivityTab;
  readonly threads: SidebarThreads;
}): ActivityList {
  const { members } = useChatDirectory();
  const { value, store } = useStoredValue("avazal:activity-folded", null);
  const folded = parseFolded(value);
  const scope = { members, threaded: new Set(threads.conversations) };
  const listed = isConversationTab(tab);
  const openId = listed
    ? openConversationId(tab, requested, rows, scope)
    : null;
  const held = useHeldRow(rows, openId);
  const groups = listed
    ? placeHeld(rows, held, (placed) => activityGroups(tab, placed, scope))
    : [];
  const toggle = (kind: ActivityGroupKind) => {
    const next = new Set(folded);
    if (!next.delete(kind)) {
      next.add(kind);
    }
    store(JSON.stringify([...next]));
  };
  return {
    countOf: (shown) =>
      isConversationTab(shown)
        ? tabCount(shown, rows, scope)
        : threads.withReplies,
    folded,
    groups,
    openId,
    shown: shownRows(groups, folded),
    threaded: scope.threaded,
    toggle,
  };
}
