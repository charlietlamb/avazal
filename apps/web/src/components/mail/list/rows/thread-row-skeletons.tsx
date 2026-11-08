import { List } from "@avazal/ui/components/list/list";
import { PlaceholderThreadRow } from "@/components/mail/list/rows/placeholder-thread-row";
import { ThreadListHeading } from "@/components/mail/list/thread-list-heading";
import { itemHeight, type ListHeading } from "@/mail/list/list-items";
import { PLACEHOLDER_ROWS } from "@/mail/list/placeholder-rows";
import type { MailView } from "@/mail/state/mail-view";

const GROUP_SIZE = 3;

const GROUPS: readonly ListHeading[] = [
  {
    kind: "heading",
    id: "placeholder-today",
    label: "Today",
    note: null,
    tone: "plain",
  },
  {
    kind: "heading",
    id: "placeholder-yesterday",
    label: "Yesterday",
    note: null,
    tone: "plain",
  },
];

export function ThreadRowSkeletons({ view }: { readonly view: MailView }) {
  return (
    <List.Skeleton className="px-1.5" label="Loading threads">
      {GROUPS.flatMap((group, groupIndex) => [
        <ThreadListHeading
          heading={group}
          height={itemHeight(view)(group, groupIndex)}
          key={group.id}
        />,
        ...PLACEHOLDER_ROWS.slice(
          groupIndex * GROUP_SIZE,
          (groupIndex + 1) * GROUP_SIZE
        ).map((thread) => (
          <PlaceholderThreadRow key={thread.id} thread={thread} view={view} />
        )),
      ])}
    </List.Skeleton>
  );
}
