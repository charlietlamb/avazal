import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { ConversationId } from "@avazal/schema/chat/ids";
import type {
  ActivityGroup,
  ActivityGroupKind,
} from "@/chat/activity/activity-groups";
import type { ActivityList } from "@/chat/activity/use-activity-list";
import { PLACEHOLDER_CONVERSATION } from "@/chat/view/placeholders";

const GROUPS: readonly (readonly [ActivityGroupKind, readonly string[]])[] = [
  ["direct", ["placeholder-person", "placeholder-group-dm"]],
  ["channels", ["placeholder-channel", "design-review", "launch-plan-team"]],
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

const groups: readonly ActivityGroup[] = GROUPS.map(([kind, names]) => ({
  kind,
  rows: names.map(row),
}));

export const PLACEHOLDER_ACTIVITY_LIST: ActivityList = {
  countOf: () => null,
  folded: new Set(),
  groups,
  openId: null,
  shown: groups.flatMap((group) => group.rows),
  threaded: new Set(),
  toggle: () => undefined,
};
