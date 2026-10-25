import type { Usergroup } from "@avazal/schema/chat";

export function GroupRow({ group }: { readonly group: Usergroup }) {
  const count = group.memberIds.length;
  return (
    <li className="flex h-14 shrink-0 items-center gap-3 rounded-lg border-border-subtle border-b px-3 last:border-b-0 hover:bg-alpha-4">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 gap-2 text-label">
          <span className="truncate font-medium text-ink">{group.name}</span>
          <span className="shrink-0 text-ink-faint">@{group.handle}</span>
        </span>
        <span className="h-4 truncate text-ink-faint text-xs">
          {group.description ?? ""}
        </span>
      </span>
      <span className="w-30 shrink-0 text-right text-ink-muted text-xs tabular-nums leading-5">
        {count === 1 ? "1 member" : `${count} members`}
      </span>
    </li>
  );
}
