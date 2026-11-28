import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { ConversationId } from "@avazal/schema/chat/ids";
import type { ConversationGroupKind } from "@/chat/activity/activity-groups";
import type { ActivityList } from "@/chat/activity/use-activity-list";
import { PLACEHOLDER_CONVERSATION } from "@/chat/view/placeholders";

const GROUPS: readonly (readonly [ConversationGroupKind, readonly string[]])[] =
  [
    ["mentions", ["placeholder-channel"]],
    ["direct", ["placeholder-person", "placeholder-group-dm"]],
    ["channels", ["design-review", "launch-plan-team"]],
    ["external", ["placeholder-partner"]],
  ];

const row = (name: string): SidebarRow => ({
  conversation: {
    ...PLACEHOLDER_CONVERSATION,
    id: ConversationId.make(`chcv_placeholder_${name}`),
    name,
  },
  unread: 1,
  mentions: 0,
  muted: false,
  closed: false,
});

export const PLACEHOLDER_ACTIVITY_LIST: ActivityList = {
  folded: new Set(),
  groups: GROUPS.map(([kind, names]) => ({ kind, rows: names.map(row) })),
  open: null,
  toggle: () => undefined,
};
