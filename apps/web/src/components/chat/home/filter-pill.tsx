import { TableToolbar } from "@avazal/ui/components/table-toolbar/table-toolbar";
import { pillClass } from "@avazal/ui/lib/pill";
import type { ReactNode } from "react";
import type { FilterOption } from "@/chat/directory/filter-option";

export function FilterPill<Value extends string | null>({
  on = false,
  ...props
}: {
  readonly children?: ReactNode;
  readonly label: string;
  readonly on?: boolean;
  readonly onChange: (value: Value) => void;
  readonly options: readonly FilterOption<Value>[];
  readonly value: Value;
}) {
  return (
    <TableToolbar.Choice
      {...props}
      className={pillClass({ on, variant: "filter" })}
    />
  );
}
