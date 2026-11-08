import { pillClass } from "@avazal/ui/lib/pill";
import type { ReactNode } from "react";
import type { FilterOption } from "@/chat/directory/filter-option";
import { FilterMenu } from "@/components/chat/home/filter-menu";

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
    <FilterMenu {...props} trigger={pillClass({ on, variant: "filter" })} />
  );
}
