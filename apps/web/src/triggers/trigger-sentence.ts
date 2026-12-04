import type { Filter } from "@avazal/contracts/filters/filter";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";

export interface Clause {
  readonly connector: string | null;
  readonly fieldIds: readonly string[];
  readonly filters: readonly Filter[];
  readonly key: string;
}

const CLAUSES = [
  { key: "kind", connector: null, fieldIds: ["priority", "type"] },
  { key: "about", connector: "about", fieldIds: ["about"] },
  { key: "from", connector: "from", fieldIds: ["from"] },
  { key: "where", connector: "in", fieldIds: ["where"] },
  { key: "item", connector: "about an open item in", fieldIds: ["item"] },
  { key: "prompt", connector: "that fit", fieldIds: ["prompt"] },
] as const;

const isExclusion = ({ op }: Filter) => op._tag === "IsNot";

export const clausesOf = (when: readonly Filter[]): readonly Clause[] =>
  CLAUSES.flatMap((clause) => {
    const filters = clause.fieldIds.flatMap((id) =>
      when.filter((filter) => filter.fieldId === id)
    );
    if (filters.length === 0) {
      return [];
    }
    const excluded = clause.connector !== null && filters.every(isExclusion);
    return [
      {
        ...clause,
        connector: excluded ? `not ${clause.connector}` : clause.connector,
        filters,
      },
    ];
  });

export const valuesOf = ({ op }: Filter): readonly string[] => {
  if (op._tag === "Is" || op._tag === "IsNot") {
    return op.values;
  }
  if (op._tag === "NotEmpty") {
    return [op._tag];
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
