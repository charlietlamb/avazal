import type { Filter } from "@avazal/ui/lib/table-toolbar/filter";

type Filters = readonly Filter[];

export const addFilter = (filters: Filters, filter: Filter): Filters => [
  ...filters.filter((entry) => entry.fieldId !== filter.fieldId),
  filter,
];

export const replaceFilter = (
  filters: Filters,
  fieldId: string,
  filter: Filter
): Filters =>
  filters
    .filter(
      (entry) => entry.fieldId === fieldId || entry.fieldId !== filter.fieldId
    )
    .map((entry) => (entry.fieldId === fieldId ? filter : entry));

export const removeFilter = (filters: Filters, fieldId: string): Filters =>
  filters.filter((entry) => entry.fieldId !== fieldId);
