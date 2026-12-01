import type { Filter } from "@avazal/schema/filters/filter";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";

export interface Clause {
  readonly connector: string | null;
  readonly fieldIds: readonly string[];
  readonly filters: readonly Filter[];
  readonly key: string;
}

const CLAUSES = [
  { key: "kind", connector: null, fieldIds: ["priority", "type"] },
  { key: "label", connector: null, fieldIds: ["label"] },
  { key: "about", connector: "about", fieldIds: ["about"] },
  { key: "from", connector: "from", fieldIds: ["from"] },
  { key: "where", connector: "in", fieldIds: ["where"] },
  { key: "item", connector: "about an open item in", fieldIds: ["item"] },
] as const;

export const clausesOf = (when: readonly Filter[]): readonly Clause[] =>
  CLAUSES.flatMap((clause) => {
    const filters = clause.fieldIds.flatMap((id) =>
      when.filter((filter) => filter.fieldId === id)
    );
    return filters.length === 0 ? [] : [{ ...clause, filters }];
  });

export const valuesOf = ({ op }: Filter): readonly string[] => {
  if (op._tag === "Is") {
    return op.values;
  }
  return op._tag === "Contains" && op.text.trim() !== "" ? [op.text] : [];
};

export const clauseLabel = (
  clause: Clause,
  fields: ReadonlyMap<string, FilterField>
) =>
  clause.filters
    .map((filter) =>
      valuesOf(filter)
        .map((value) => fields.get(filter.fieldId)?.valueLabel(value) ?? value)
        .join(" or ")
    )
    .filter((label) => label !== "")
    .join(" ");

export const isComplete = (filter: Filter) => valuesOf(filter).length > 0;
