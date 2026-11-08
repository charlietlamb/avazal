import type { TaskField } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useTasks } from "@/components/tasks/tasks-context";
import { showColumn, toggleHidden } from "@/tasks/views/view-edits";

export function ColumnsMenu({
  dropped,
  hidden,
  shown,
}: {
  readonly dropped: readonly TaskField[];
  readonly hidden: readonly TaskField[];
  readonly shown: readonly TaskField[];
}) {
  const { edit } = useTasks();
  const count = dropped.length + hidden.length;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`${count} more fields`}
        className="flex h-4 shrink-0 items-center rounded-item bg-chip px-1.25 font-medium text-2xs text-ink-muted leading-3.5 outline-none hover:text-ink-secondary focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
        data-design="todo-more"
      >
        +{count}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52.5">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Fields</DropdownMenuLabel>
          {shown.map((field) => (
            <DropdownMenuCheckboxItem
              checked
              closeOnClick={false}
              key={field.id}
              onCheckedChange={() => edit(toggleHidden(field.id))}
            >
              {field.name}
            </DropdownMenuCheckboxItem>
          ))}
          {hidden.map((field) => (
            <DropdownMenuCheckboxItem
              checked={false}
              closeOnClick={false}
              key={field.id}
              onCheckedChange={() => edit(showColumn(field.id))}
            >
              {field.name}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
        {dropped.length === 0 ? null : (
          <DropdownMenuGroup>
            <DropdownMenuLabel>No room</DropdownMenuLabel>
            {dropped.map((field) => (
              <DropdownMenuItem disabled key={field.id}>
                {field.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
