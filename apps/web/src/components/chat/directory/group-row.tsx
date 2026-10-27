import type { Usergroup } from "@avazal/schema/chat";
import { List } from "@avazal/ui/components/list";
import { plural } from "@avazal/ui/lib/plural";

export function GroupRow({ group }: { readonly group: Usergroup }) {
  const count = group.memberIds.length;
  return (
    <List.Row className="h-14 gap-3 border-border-subtle border-b last:border-b-0 hover:border-transparent">
      <List.Content>
        <span className="flex min-w-0 gap-2 text-label leading-5">
          <List.Title>{group.name}</List.Title>
          <span className="shrink-0 text-ink-faint">@{group.handle}</span>
        </span>
        <List.Description className="h-4">
          {group.description ?? ""}
        </List.Description>
      </List.Content>
      <List.Meta className="w-30 text-ink-muted leading-5">
        {plural(count, "member")}
      </List.Meta>
    </List.Row>
  );
}
