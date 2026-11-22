import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { useTasks } from "@/components/tasks/tasks-context";
import { describeFilter } from "@/tasks/filters/filter-choices";
import { isComplete } from "@/tasks/filters/filter-parts";
import { sortLabel } from "@/tasks/views/sort-label";

const TRIGGER = cn(
  buttonVariants({ variant: "ghost", size: "compact-md" }),
  "mr-1 shrink-0 px-2.5 font-normal text-ink-muted hover:text-ink data-popup-open:bg-alpha-4 data-popup-open:text-ink"
);

const PASS_THROUGH: ReadonlySet<string> = new Set([
  "ArrowDown",
  "ArrowUp",
  "Escape",
  "Tab",
]);

const MAX_NAME = 60;

function useSuggestedName() {
  const { nameOf, source, tab, today, view } = useTasks();
  const byId = new Map(source.fields.map((field) => [field.id, field]));
  const parts = [
    ...view.filters.filter(isComplete).flatMap((filter) => {
      const field = byId.get(filter.fieldId);
      return field === undefined
        ? []
        : [
            `${field.name} ${describeFilter(filter, field, source, today, nameOf)}`,
          ];
    }),
    ...view.sorts.flatMap((sort) => {
      const field = byId.get(sort.fieldId);
      return field === undefined ? [] : [sortLabel(field, sort)];
    }),
  ];
  const name = parts.length === 0 ? `${tab.label} copy` : parts.join(" · ");
  return name.length > MAX_NAME ? `${name.slice(0, MAX_NAME - 1)}…` : name;
}

/* Shown once the view on screen differs from Slack's: saves it into the Slack view, as a new one, or drops the changes. */
export function ViewSave() {
  const { slackView, tab } = useTasks();
  const suggested = useSuggestedName();
  const [name, setName] = useState("");
  if (!(slackView.writable && slackView.changed)) {
    return null;
  }
  const create = () => slackView.saveAsNew(name.trim() || suggested);
  return (
    <DropdownMenu modal={false} onOpenChange={() => setName("")}>
      <DropdownMenuTrigger
        className={TRIGGER}
        data-design="todo-view-save"
        disabled={slackView.saving}
      >
        Save view
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Save to Slack</DropdownMenuLabel>
          {slackView.saveToTab === null ? null : (
            <DropdownMenuItem onClick={slackView.saveToTab}>
              Update “{tab.label}”
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <label className="mx-1 my-0.5 flex h-7 items-center rounded-sm bg-alpha-4 px-2">
            <input
              aria-label="New view name"
              className="w-full min-w-0 bg-transparent text-ink text-label leading-4.5 outline-none placeholder:text-ink-subtle"
              maxLength={MAX_NAME}
              onChange={(event) => setName(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  create();
                  return;
                }
                if (!PASS_THROUGH.has(event.key)) {
                  event.stopPropagation();
                }
              }}
              placeholder={suggested}
              value={name}
            />
          </label>
          <DropdownMenuItem onClick={create}>Save as new view</DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={slackView.discard}>
          Discard changes
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
