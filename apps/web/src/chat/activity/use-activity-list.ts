import type { SidebarRow, ThreadsPage } from "@avazal/schema/chat/api/read";
import {
  type ActivityGroup,
  type ActivityGroupKind,
  activityGroups,
  type ConversationGroup,
  conversationGroups,
  FOLDED_BY_DEFAULT,
} from "@/chat/activity/activity-groups";
import { type ActivityOpen, firstOpen } from "@/chat/activity/activity-open";
import { threadRows } from "@/chat/messages/thread-rows";
import { placeHeld } from "@/chat/sidebar/held-place";
import { useHeldRow } from "@/chat/sidebar/use-held-row";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useStoredValue } from "@/lib/storage/use-stored-value";

export interface ActivityList {
  readonly folded: ReadonlySet<ActivityGroupKind>;
  readonly groups: readonly ActivityGroup[];
  readonly open: ActivityOpen | null;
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
  readonly requested: ActivityOpen | undefined;
  readonly rows: readonly SidebarRow[];
  readonly tab: ShownActivityTab;
  readonly threads: ThreadsPage | null;
}): ActivityList {
  const { members } = useChatDirectory();
  const { value, store } = useStoredValue("avazal:activity-folded", null);
  const folded = parseFolded(value);
  const listed = (conversations: readonly ConversationGroup[]) =>
    activityGroups({
      conversations,
      members,
      rows,
      tab,
      threads: threads === null ? [] : threadRows(threads),
    });
  const open =
    requested ?? firstOpen(listed(conversationGroups(tab, rows, members)));
  const held = useHeldRow(
    rows,
    open?.threadId === undefined ? (open?.conversationId ?? null) : null
  );
  const groups = listed(
    placeHeld(rows, held, (placed) => conversationGroups(tab, placed, members))
  );
  const toggle = (kind: ActivityGroupKind) => {
    const next = new Set(folded);
    if (!next.delete(kind)) {
      next.add(kind);
    }
    store(JSON.stringify([...next]));
  };
  return { folded, groups, open, toggle };
}
