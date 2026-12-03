import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  type ActivityItem,
  groupItems,
  shownItems,
} from "@/chat/activity/activity-groups";
import {
  type ActivityOpen,
  itemOpen,
  openKey,
} from "@/chat/activity/activity-open";
import type { ActivityList } from "@/chat/activity/use-activity-list";
import type { ReadTarget } from "@/chat/messages/use-read-mutation";
import { sidebarAttention } from "@/chat/sidebar/sidebar-unread";
import type { ChatView, ShownActivityTab } from "@/chat/view/chat-view";

type ActivityView = Extract<ChatView, { kind: "activity" }>;

export interface ActivityStop {
  readonly conversationId: ActivityOpen["conversationId"];
  readonly id: string;
  readonly read: ReadTarget | null;
  readonly view: ActivityView;
}

export interface ActivityStops {
  readonly open: ActivityStop | null;
  readonly stops: readonly ActivityStop[];
  readonly unread: readonly ActivityStop[];
}

const activityView = (
  tab: ShownActivityTab,
  open: ActivityOpen
): ActivityView => ({ kind: "activity", tab, ...open });

// A conversation stop reads the conversation; a thread stop reads only the thread.
const stopOf = (
  tab: ShownActivityTab,
  open: ActivityOpen,
  latest: ExternalId | undefined = open.threadId
): ActivityStop => ({
  conversationId: open.conversationId,
  id: openKey(open),
  read:
    open.threadId === undefined || latest === undefined
      ? null
      : {
          conversationId: open.conversationId,
          messageId: latest,
          threadRootId: open.threadId,
        },
  view: activityView(tab, open),
});

const itemStop = (tab: ShownActivityTab, item: ActivityItem) =>
  stopOf(
    tab,
    itemOpen(item),
    item.kind === "thread" ? item.row.latest.id : undefined
  );

const isUnread = (item: ActivityItem) => {
  if (item.kind === "thread") {
    return item.row.newReplies > 0;
  }
  const { closed, muted, unread } = item.row;
  return sidebarAttention(item.row) > 0 || (unread > 0 && !(muted || closed));
};

export const activityStops = ({
  list,
  tab,
}: {
  readonly list: Pick<ActivityList, "folded" | "groups" | "open">;
  readonly tab: ShownActivityTab;
}): ActivityStops => {
  const stops = shownItems(list.groups, list.folded).map((item) =>
    itemStop(tab, item)
  );
  const key = list.open === null ? null : openKey(list.open);
  return {
    open:
      stops.find((stop) => stop.id === key) ??
      (list.open === null ? null : stopOf(tab, list.open)),
    stops,
    unread: list.groups
      .flatMap(groupItems)
      .filter(isUnread)
      .map((item) => itemStop(tab, item)),
  };
};
