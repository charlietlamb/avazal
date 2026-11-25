import { TableToolbar } from "@avazal/ui/components/table-toolbar/table-toolbar";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import type { ReactNode } from "react";
import type { FilterOption } from "@/chat/directory/filter-option";

const SORT_TRIGGER = `flex items-center gap-1.5 rounded-tile font-medium text-ink outline-none ${FOCUS_RING}`;

export function SortMenu<Value extends string>({
  label = "Sort",
  onChange,
  options,
  value,
}: {
  readonly label?: ReactNode;
  readonly onChange: (value: Value) => void;
  readonly options: readonly FilterOption<Value>[];
  readonly value: Value;
}) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-xs leading-4">
      <span className="text-ink-muted tabular-nums">{label}</span>
      <TableToolbar.Choice
        className={SORT_TRIGGER}
        label="Sort"
        onChange={onChange}
        options={options}
        value={value}
      />
    </span>
  );
}
