import type { Usergroup } from "@avazal/schema/chat";
import { ListRow, RowMeta } from "@avazal/ui/components/list-row";

export function GroupRow({ group }: { readonly group: Usergroup }) {
  const count = group.memberIds.length;
  return (
    <ListRow className="h-14 gap-3 border-border-subtle border-b last:border-b-0 hover:border-transparent">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 gap-2 text-label leading-5">
          <span className="truncate font-medium text-ink">{group.name}</span>
          <span className="shrink-0 text-ink-faint">@{group.handle}</span>
        </span>
        <span className="h-4 truncate text-ink-faint text-xs leading-4">
          {group.description ?? ""}
        </span>
      </span>
      <RowMeta className="w-30 text-ink-muted leading-5">
        {count === 1 ? "1 member" : `${count} members`}
      </RowMeta>
    </ListRow>
  );
}
