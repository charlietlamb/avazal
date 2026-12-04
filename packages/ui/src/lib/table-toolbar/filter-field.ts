import type { FilterOpTag } from "@avazal/ui/lib/table-toolbar/filter-op";
import type { ReactNode } from "react";

export interface FilterValue {
  readonly aliases?: readonly string[];
  readonly count?: number;
  readonly depth?: number;
  readonly detail?: string;
  readonly icon?: ReactNode;
  readonly id: string;
  readonly label: string;
}

export interface FilterField {
  readonly hidden?: boolean;
  readonly icon: ReactNode;
  readonly id: string;
  readonly label: string;
  readonly ops: readonly FilterOpTag[];
  readonly valueLabel: (id: string) => string;
  readonly values: (query: string) => readonly FilterValue[];
}

export interface FilterDates {
  readonly label: (iso: string) => string;
  readonly shift: (iso: string, days: number) => string;
  readonly today: string;
}

export const matchesQuery = (query: string) => {
  const needle = query.trim().toLowerCase();
  return (text: string) => text.toLowerCase().includes(needle);
};

export const takesValues = (field: FilterField) => field.ops.includes("Is");
