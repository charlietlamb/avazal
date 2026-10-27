import { PILL, PILL_CARET, PILL_ON } from "@avazal/ui/lib/pill";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { FilterOption } from "@/chat/filter-option";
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
    <FilterMenu {...props} trigger={cn(PILL, PILL_CARET, on && PILL_ON)} />
  );
}
