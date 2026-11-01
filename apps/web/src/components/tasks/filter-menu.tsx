import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { FunnelSimpleIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { FieldIcon } from "@/components/tasks/field-icon";
import { useTasks } from "@/components/tasks/tasks-context";
import { TOOL } from "@/components/tasks/tool-class";
import { filterChoices } from "@/tasks/filter-choices";
import { addFilter } from "@/tasks/view-edits";

export function FilterMenu({ trigger }: { readonly trigger?: ReactNode }) {
  const { edit, nameOf, source, today, view } = useTasks();
  const count = view.filters.length;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className={TOOL}
        data-active={count > 0 ? "" : undefined}
      >
        {trigger ?? (
          <>
            <FunnelSimpleIcon />
            Filter
            {count > 0 ? <span className="text-ink-faint">{count}</span> : null}
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52">
        {source.fields.map((field) => (
          <DropdownMenuSub key={field.id}>
            <DropdownMenuSubTrigger>
              <FieldIcon field={field} />
              {field.name}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-80 overflow-y-auto">
              {filterChoices(field, source, today, nameOf).map((choice) => (
                <DropdownMenuItem
                  key={JSON.stringify(choice.op)}
                  onClick={() =>
                    edit(addFilter({ fieldId: field.id, op: choice.op }))
                  }
                >
                  {choice.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
