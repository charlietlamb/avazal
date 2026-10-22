import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { ListHeading } from "@/components/mail/list-heading";
import { ThreadRow } from "@/components/mail/thread-row";
import { itemHeight } from "@/mail/list-items";
import type { MailView } from "@/mail/mail-view";
import { PLACEHOLDER_ROWS } from "@/mail/placeholder-rows";

const PLACEHOLDER_NOW = new Date(0);
const GROUP_SIZE = 3;

const GROUPS = [
  { id: "placeholder-today", label: "Today" },
  { id: "placeholder-yesterday", label: "Yesterday" },
] as const;

export function ThreadRowSkeletons({ view }: { readonly view: MailView }) {
  return (
    <SkeletonScope>
      <ul
        aria-label="Loading threads"
        className="flex flex-col px-1.5"
        role="status"
      >
        {GROUPS.flatMap((group, groupIndex) => [
          <ListHeading
            heading={{
              kind: "heading",
              id: group.id,
              label: group.label,
              note: null,
              tone: "plain",
            }}
            height={itemHeight(view)(
              {
                kind: "heading",
                id: group.id,
                label: "",
                note: null,
                tone: "plain",
              },
              groupIndex
            )}
            key={group.id}
          />,
          ...PLACEHOLDER_ROWS.slice(
            groupIndex * GROUP_SIZE,
            (groupIndex + 1) * GROUP_SIZE
          ).map((thread) => (
            <ThreadRow
              cursorShown={false}
              key={thread.id}
              labels={[]}
              now={PLACEHOLDER_NOW}
              placeholder
              selected={false}
              thread={thread}
              view={view}
            />
          )),
        ])}
      </ul>
    </SkeletonScope>
  );
}
