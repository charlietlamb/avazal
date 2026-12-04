import type { FilterOp } from "@avazal/ui/lib/table-toolbar/filter-op";

export interface Filter {
  readonly fieldId: string;
  readonly op: FilterOp;
}
