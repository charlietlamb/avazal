import { List } from "@avazal/ui/components/list/list";
import { PlaceholderThreadRow } from "@/components/mail/list/rows/placeholder-thread-row";
import { ThreadListHeading } from "@/components/mail/list/thread-list-heading";
import type { ListHeading } from "@/mail/list/list-items";
import { PLACEHOLDER_ROWS } from "@/mail/list/placeholder-rows";

const GROUP_SIZE = 3;

const GROUPS: readonly ListHeading[] = [
  {
    kind: "heading",
    id: "placeholder-today",
    label: "Today",
  },
  {
    kind: "heading",
    id: "placeholder-yesterday",
    label: "Yesterday",
  },
];

export function ThreadRowSkeletons() {
  return (
    <List.Skeleton className="p-2" density="compact" label="Loading threads">
      {GROUPS.flatMap((group, groupIndex) => [
        <ThreadListHeading
          first={groupIndex === 0}
          heading={group}
          key={group.id}
        />,
        ...PLACEHOLDER_ROWS.slice(
          groupIndex * GROUP_SIZE,
          (groupIndex + 1) * GROUP_SIZE
        ).map((thread) => (
          <PlaceholderThreadRow key={thread.id} thread={thread} />
        )),
      ])}
    </List.Skeleton>
  );
}
