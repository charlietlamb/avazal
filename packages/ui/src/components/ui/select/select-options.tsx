import { SelectItem } from "@avazal/ui/components/ui/select/select";
import type { ReactNode } from "react";

export function SelectOptions<Value extends string | number>({
  options,
}: {
  readonly options: readonly {
    readonly label: ReactNode;
    readonly value: Value;
  }[];
}) {
  return options.map(({ label, value }) => (
    <SelectItem key={value} value={value}>
      {label}
    </SelectItem>
  ));
}
